import hashlib
import hmac
import logging
import secrets
import uuid
from datetime import timedelta
from typing import Any, Dict, Optional, Tuple

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken

from .models import CustomUser, EmailOTP, OTPPurpose, UserRole

logger = logging.getLogger(__name__)


class AuthFlowError(Exception):
    """
    Ngoại lệ nghiệp vụ cho luồng Xác thực / OTP, mang theo HTTP status và error_code chuẩn cho Frontend.
    """

    def __init__(
        self,
        message: str,
        error_code: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        extra: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(message)
        self.message = message
        self.error_code = error_code
        self.status_code = status_code
        self.extra = extra or {}

    def to_errors_payload(self) -> Dict[str, Any]:
        payload = {'error_code': self.error_code}
        payload.update(self.extra)
        return payload


class OTPService:
    """
    Tầng xử lý nghiệp vụ sinh, băm, gửi Gmail và kiểm tra mã OTP 6 chữ số.
    """

    @staticmethod
    def generate_otp_code() -> str:
        """Sinh mã OTP 6 chữ số ngẫu nhiên an toàn mật mã học."""
        return f"{secrets.randbelow(1_000_000):06d}"

    @staticmethod
    def hash_otp(user_id: uuid.UUID, purpose: str, otp_code: str) -> str:
        """Băm mã OTP bằng HMAC-SHA256 kèm SECRET_KEY (không lưu plaintext trong DB)."""
        raw_message = f"{user_id}:{purpose}:{otp_code}".encode('utf-8')
        secret_key = settings.SECRET_KEY.encode('utf-8')
        return hmac.new(secret_key, raw_message, hashlib.sha256).hexdigest()

    @staticmethod
    def check_resend_limits(user: CustomUser, purpose: str = OTPPurpose.REGISTER) -> None:
        """
        Kiểm tra giới hạn chống spam gửi lại mã OTP:
        - Cooldown giữa 2 lần gửi liên tiếp (mặc định 60 giây).
        - Tối đa số lần gửi trong 1 giờ (mặc định 5 lần/giờ).
        """
        now = timezone.now()
        cooldown_seconds = getattr(settings, 'OTP_RESEND_COOLDOWN', 60)
        max_per_hour = getattr(settings, 'OTP_MAX_RESENDS_PER_HOUR', 5)

        latest_otp = (
            EmailOTP.objects.filter(user=user, purpose=purpose)
            .order_by('-created_at')
            .first()
        )
        if latest_otp:
            elapsed = (now - latest_otp.created_at).total_seconds()
            if elapsed < cooldown_seconds:
                retry_after = max(1, int(cooldown_seconds - elapsed))
                raise AuthFlowError(
                    message=f"Vui lòng đợi {retry_after} giây trước khi yêu cầu gửi lại mã OTP.",
                    error_code='OTP_COOLDOWN',
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    extra={'retry_after': retry_after},
                )

        one_hour_ago = now - timedelta(hours=1)
        sent_last_hour = EmailOTP.objects.filter(
            user=user,
            purpose=purpose,
            created_at__gte=one_hour_ago,
        ).count()
        if sent_last_hour >= max_per_hour:
            raise AuthFlowError(
                message="Bạn đã yêu cầu gửi mã OTP quá nhiều lần trong 1 giờ qua. Vui lòng thử lại sau.",
                error_code='OTP_RATE_LIMITED',
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                extra={'retry_after': 3600},
            )

    @staticmethod
    def send_otp_email(user: CustomUser, otp_code: str, purpose: str = OTPPurpose.REGISTER) -> None:
        """Gửi email chứa mã OTP 6 số với cả nội dung text và giao diện HTML đẹp theo từng mục đích."""
        expire_minutes = max(1, getattr(settings, 'OTP_EXPIRE_SECONDS', 300) // 60)
        max_attempts = getattr(settings, 'OTP_MAX_ATTEMPTS', 5)

        if purpose == OTPPurpose.RESET_PASSWORD:
            subject = f"[E-Learning AI] Mã OTP đặt lại mật khẩu của bạn: {otp_code}"
            header_subtitle = "Yêu cầu đặt lại mật khẩu tài khoản"
            intro_html = (
                "Chúng tôi vừa nhận được yêu cầu <strong>đặt lại mật khẩu</strong> cho tài khoản "
                "<strong>E-Learning AI</strong> của bạn. Vui lòng nhập mã xác thực 6 chữ số dưới đây "
                "để tiếp tục tạo mật khẩu mới:"
            )
            intro_text = (
                f"Mã xác thực OTP 6 số để đặt lại mật khẩu tài khoản E-Learning AI của bạn là: {otp_code}\n"
            )
            footer_note = "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu của bạn vẫn an toàn."
        else:
            subject = f"[E-Learning AI] Mã xác thực tài khoản của bạn: {otp_code}"
            header_subtitle = "Xác thực địa chỉ Email đăng ký tài khoản"
            intro_html = (
                "Cảm ơn bạn đã đăng ký tài khoản trên hệ thống <strong>E-Learning AI</strong>. "
                "Vui lòng nhập mã xác thực 6 chữ số dưới đây để kích hoạt tài khoản của bạn:"
            )
            intro_text = (
                f"Mã xác thực OTP 6 số để hoàn tất đăng ký tài khoản E-Learning AI của bạn là: {otp_code}\n"
            )
            footer_note = "Nếu bạn không yêu cầu đăng ký tài khoản, hãy bỏ qua email này."

        text_content = (
            f"Xin chào {user.full_name},\n\n"
            f"{intro_text}"
            f"Mã có hiệu lực trong vòng {expire_minutes} phút và chỉ sử dụng được một lần.\n\n"
            f"Vì lý do bảo mật, tuyệt đối không chia sẻ mã này cho bất kỳ ai.\n"
            f"{footer_note}\n\n"
            f"Trân trọng,\nĐội ngũ E-Learning AI Platform"
        )

        html_content = f"""
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: linear-gradient(135deg, #0284c7, #2563eb); padding: 24px 28px; color: #ffffff;">
            <h2 style="margin: 0; font-size: 20px; font-weight: 700;">E-Learning AI Platform</h2>
            <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.92;">{header_subtitle}</p>
          </div>
          <div style="padding: 28px; color: #0f172a; line-height: 1.6;">
            <p style="margin: 0 0 12px; font-size: 15px;">Xin chào <strong>{user.full_name}</strong>,</p>
            <p style="margin: 0 0 20px; font-size: 14px; color: #334155;">
              {intro_html}
            </p>
            <div style="text-align: center; margin: 24px 0;">
              <div style="display: inline-block; padding: 14px 32px; background: #f0f9ff; border: 2px dashed #0284c7; border-radius: 10px; font-size: 32px; font-weight: 800; letter-spacing: 10px; color: #0369a1;">
                {otp_code}
              </div>
            </div>
            <p style="margin: 0 0 10px; font-size: 13px; color: #475569;">
              • Mã OTP có hiệu lực trong vòng <strong>{expire_minutes} phút</strong>.<br/>
              • Mã sẽ tự động bị hủy nếu nhập sai quá <strong>{max_attempts} lần</strong>.<br/>
              • Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
            </p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 22px 0;" />
            <p style="margin: 0; font-size: 12px; color: #94a3b8;">
              {footer_note}
            </p>
          </div>
        </div>
        """

        email_msg = EmailMultiAlternatives(
            subject=subject,
            body=text_content,
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[user.email],
        )
        email_msg.attach_alternative(html_content, 'text/html')
        email_msg.send(fail_silently=False)

    @staticmethod
    def create_and_send_otp(
        user: CustomUser,
        purpose: str = OTPPurpose.REGISTER,
        enforce_limits: bool = True,
    ) -> Dict[str, Any]:
        """
        Vô hiệu hóa OTP cũ, tạo mã OTP 6 số mới, lưu bản băm vào DB và gửi email.
        """
        if enforce_limits:
            OTPService.check_resend_limits(user, purpose=purpose)

        expire_seconds = getattr(settings, 'OTP_EXPIRE_SECONDS', 300)
        cooldown_seconds = getattr(settings, 'OTP_RESEND_COOLDOWN', 60)
        max_attempts = getattr(settings, 'OTP_MAX_ATTEMPTS', 5)

        otp_code = OTPService.generate_otp_code()
        code_hash = OTPService.hash_otp(user.id, purpose, otp_code)
        expires_at = timezone.now() + timedelta(seconds=expire_seconds)

        # Vô hiệu hóa tất cả mã OTP cũ chưa dùng của user này
        EmailOTP.objects.filter(
            user=user,
            purpose=purpose,
            is_used=False,
        ).update(is_used=True, updated_at=timezone.now())

        otp_record = EmailOTP.objects.create(
            user=user,
            code_hash=code_hash,
            purpose=purpose,
            expires_at=expires_at,
            max_attempts=max_attempts,
        )

        try:
            OTPService.send_otp_email(user, otp_code, purpose=purpose)
        except Exception as exc:
            logger.exception("Failed to send OTP email to %s: %s", user.email, exc)
            # Xóa bản ghi OTP vừa tạo để người dùng không bị dính cooldown khi SMTP lỗi
            otp_record.delete()
            raise AuthFlowError(
                message="Không thể gửi email xác thực lúc này. Vui lòng kiểm tra kết nối mạng hoặc thử lại sau ít phút.",
                error_code='EMAIL_SEND_FAILED',
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            ) from exc

        return {
            'email': user.email,
            'requires_verification': True,
            'otp_expires_in': expire_seconds,
            'resend_cooldown': cooldown_seconds,
        }

    @staticmethod
    def verify_otp(
        email: str,
        otp_code: str,
        purpose: str = OTPPurpose.REGISTER,
    ) -> CustomUser:
        """
        Kiểm tra mã OTP 6 số (an toàn concurrency với select_for_update, chống timing attack bằng compare_digest).
        """
        normalized_email = email.lower().strip()
        cleaned_code = otp_code.strip()
        error_to_raise: Optional[AuthFlowError] = None
        verified_user: Optional[CustomUser] = None

        with transaction.atomic():
            user = CustomUser.objects.select_for_update().filter(email=normalized_email).first()
            if not user:
                error_to_raise = AuthFlowError(
                    message="Mã OTP không hợp lệ hoặc đã hết hạn.",
                    error_code='OTP_INVALID',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            elif purpose == OTPPurpose.REGISTER and user.is_email_verified:
                error_to_raise = AuthFlowError(
                    message="Tài khoản này đã được xác thực trước đó. Vui lòng đăng nhập.",
                    error_code='ALREADY_VERIFIED',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            else:
                otp_record = (
                    EmailOTP.objects.select_for_update()
                    .filter(user=user, purpose=purpose, is_used=False)
                    .order_by('-created_at')
                    .first()
                )

                if not otp_record:
                    error_to_raise = AuthFlowError(
                        message="Mã OTP không hợp lệ hoặc đã bị vô hiệu hóa. Vui lòng yêu cầu gửi lại mã mới.",
                        error_code='OTP_INVALID',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
                else:
                    now = timezone.now()
                    if otp_record.expires_at < now:
                        otp_record.is_used = True
                        otp_record.save(update_fields=['is_used', 'updated_at'])
                        error_to_raise = AuthFlowError(
                            message="Mã OTP đã hết hạn. Vui lòng bấm 'Gửi lại mã' để nhận mã mới.",
                            error_code='OTP_EXPIRED',
                            status_code=status.HTTP_400_BAD_REQUEST,
                        )
                    else:
                        expected_hash = OTPService.hash_otp(user.id, purpose, cleaned_code)
                        if not hmac.compare_digest(otp_record.code_hash, expected_hash):
                            otp_record.attempt_count += 1
                            if otp_record.attempt_count >= otp_record.max_attempts:
                                otp_record.is_used = True
                                otp_record.save(update_fields=['attempt_count', 'is_used', 'updated_at'])
                                error_to_raise = AuthFlowError(
                                    message=(
                                        f"Bạn đã nhập sai mã OTP quá {otp_record.max_attempts} lần. "
                                        "Mã hiện tại đã bị vô hiệu hóa, vui lòng yêu cầu gửi lại mã mới."
                                    ),
                                    error_code='OTP_MAX_ATTEMPTS',
                                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                                    extra={'remaining_attempts': 0},
                                )
                            else:
                                otp_record.save(update_fields=['attempt_count', 'updated_at'])
                                remaining = otp_record.max_attempts - otp_record.attempt_count
                                error_to_raise = AuthFlowError(
                                    message=f"Mã OTP không chính xác. Bạn còn {remaining} lần thử.",
                                    error_code='OTP_INVALID',
                                    status_code=status.HTTP_400_BAD_REQUEST,
                                    extra={'remaining_attempts': remaining},
                                )
                        else:
                            # Mã OTP chính xác -> đánh dấu đã dùng và kích hoạt xác thực email
                            otp_record.is_used = True
                            otp_record.save(update_fields=['is_used', 'updated_at'])

                            if purpose == OTPPurpose.REGISTER:
                                user.is_email_verified = True
                                user.last_login = now
                                user.failed_login_attempts = 0
                                user.locked_until = None
                                user.save(
                                    update_fields=[
                                        'is_email_verified',
                                        'last_login',
                                        'failed_login_attempts',
                                        'locked_until',
                                        'updated_at',
                                    ]
                                )
                            verified_user = user

        if error_to_raise is not None:
            raise error_to_raise

        return verified_user

    @staticmethod
    def resend_otp(email: str, purpose: str = OTPPurpose.REGISTER) -> Dict[str, Any]:
        """
        Gửi lại mã OTP 6 số cho tài khoản chưa xác thực hoặc đặt lại mật khẩu (có chống user enumeration & chống spam).
        """
        normalized_email = email.lower().strip()
        expire_seconds = getattr(settings, 'OTP_EXPIRE_SECONDS', 300)
        cooldown_seconds = getattr(settings, 'OTP_RESEND_COOLDOWN', 60)

        user = CustomUser.objects.filter(email=normalized_email).first()
        if not user:
            # Không tiết lộ email có tồn tại hay không
            return {
                'email': normalized_email,
                'requires_verification': True,
                'otp_expires_in': expire_seconds,
                'resend_cooldown': cooldown_seconds,
            }

        if purpose == OTPPurpose.REGISTER and user.is_email_verified:
            raise AuthFlowError(
                message="Tài khoản này đã được xác thực. Bạn có thể đăng nhập ngay.",
                error_code='ALREADY_VERIFIED',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if purpose == OTPPurpose.RESET_PASSWORD and not user.is_active:
            # Không tiết lộ tài khoản bị khóa hay không tồn tại ở luồng quên mật khẩu
            return {
                'email': normalized_email,
                'otp_expires_in': expire_seconds,
                'resend_cooldown': cooldown_seconds,
            }

        return OTPService.create_and_send_otp(user, purpose=purpose, enforce_limits=True)

    @staticmethod
    def _password_fingerprint(password_hash: str) -> str:
        """Tạo dấu vân tay ngắn từ hash mật khẩu hiện tại để reset_token chỉ dùng được đúng 1 lần."""
        return hashlib.sha256(password_hash.encode('utf-8')).hexdigest()[:16]

    @staticmethod
    def request_password_reset_otp(email: str) -> Dict[str, Any]:
        """
        Bước 1 Quên mật khẩu: gửi mã OTP 6 số đặt lại mật khẩu về email nếu tài khoản tồn tại & đang hoạt động.
        Chống User Enumeration: luôn trả cùng cấu trúc response khi email không tồn tại.
        """
        normalized_email = email.lower().strip()
        expire_seconds = getattr(settings, 'OTP_EXPIRE_SECONDS', 300)
        cooldown_seconds = getattr(settings, 'OTP_RESEND_COOLDOWN', 60)

        user = CustomUser.objects.filter(email=normalized_email).first()
        if not user or not user.is_active:
            return {
                'email': normalized_email,
                'otp_expires_in': expire_seconds,
                'resend_cooldown': cooldown_seconds,
            }

        meta = OTPService.create_and_send_otp(
            user,
            purpose=OTPPurpose.RESET_PASSWORD,
            enforce_limits=True,
        )
        return {
            'email': meta['email'],
            'otp_expires_in': meta['otp_expires_in'],
            'resend_cooldown': meta['resend_cooldown'],
        }

    @staticmethod
    def verify_password_reset_otp(email: str, otp_code: str) -> Dict[str, Any]:
        """
        Bước 2 Quên mật khẩu: kiểm tra mã OTP 6 số và cấp reset_token ký số ngắn hạn (10 phút, dùng 1 lần).
        """
        user = OTPService.verify_otp(
            email=email,
            otp_code=otp_code,
            purpose=OTPPurpose.RESET_PASSWORD,
        )
        reset_ttl = getattr(settings, 'PASSWORD_RESET_TOKEN_EXPIRE_SECONDS', 600)
        signer = TimestampSigner(salt='accounts.password_reset')
        payload = f"{user.id}|{OTPService._password_fingerprint(user.password)}"
        reset_token = signer.sign(payload)
        return {
            'email': user.email,
            'reset_token': reset_token,
            'expires_in': reset_ttl,
        }

    @staticmethod
    def reset_password_with_token(reset_token: str, new_password: str) -> CustomUser:
        """
        Bước 3 Quên mật khẩu: kiểm tra chữ ký & thời hạn reset_token, đặt mật khẩu mới và mở khóa tài khoản.
        """
        reset_ttl = getattr(settings, 'PASSWORD_RESET_TOKEN_EXPIRE_SECONDS', 600)
        signer = TimestampSigner(salt='accounts.password_reset')

        try:
            unsigned = signer.unsign(reset_token, max_age=reset_ttl)
            user_id_str, token_fingerprint = unsigned.split('|', 1)
            user_uuid = uuid.UUID(user_id_str)
        except SignatureExpired as exc:
            raise AuthFlowError(
                message="Phiên đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu mã OTP mới.",
                error_code='RESET_TOKEN_EXPIRED',
                status_code=status.HTTP_400_BAD_REQUEST,
            ) from exc
        except (BadSignature, ValueError) as exc:
            raise AuthFlowError(
                message="Phiên đặt lại mật khẩu không hợp lệ. Vui lòng thực hiện lại từ đầu.",
                error_code='RESET_TOKEN_INVALID',
                status_code=status.HTTP_400_BAD_REQUEST,
            ) from exc

        user = CustomUser.objects.filter(id=user_uuid).first()
        if not user or not user.is_active:
            raise AuthFlowError(
                message="Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.",
                error_code='RESET_TOKEN_INVALID',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        current_fingerprint = OTPService._password_fingerprint(user.password)
        if not hmac.compare_digest(current_fingerprint, token_fingerprint):
            raise AuthFlowError(
                message="Liên kết/phiên đặt lại mật khẩu này đã được sử dụng. Vui lòng đăng nhập bằng mật khẩu mới.",
                error_code='RESET_TOKEN_USED',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.is_email_verified = True
        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(
            update_fields=[
                'password',
                'is_email_verified',
                'failed_login_attempts',
                'locked_until',
                'updated_at',
            ]
        )
        return user


class AuthService:
    """
    Tầng xử lý nghiệp vụ cho Xác thực (Authentication) và Quản lý Người dùng.
    """

    @staticmethod
    def register_user(validated_data: Dict[str, Any]) -> Tuple[CustomUser, Dict[str, Any]]:
        """
        Đăng ký người dùng mới ở trạng thái chưa xác thực email (is_email_verified=False)
        và gửi mã OTP 6 số qua Gmail để xác thực.
        Nếu email từng đăng ký dở (chưa xác thực), cập nhật lại thông tin mới và gửi lại OTP.
        """
        data = dict(validated_data)
        data.pop('confirm_password', None)
        password = data.pop('password')
        email = data.pop('email').lower().strip()
        data['role'] = UserRole.STUDENT

        with transaction.atomic():
            existing_user = CustomUser.objects.select_for_update().filter(email=email).first()

            if existing_user:
                if existing_user.is_email_verified:
                    raise AuthFlowError(
                        message="Địa chỉ email này đã được đăng ký. Vui lòng đăng nhập.",
                        error_code='EMAIL_ALREADY_EXISTS',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )

                # Kiểm tra giới hạn gửi lại mã trước khi ghi đè thông tin
                OTPService.check_resend_limits(existing_user, purpose=OTPPurpose.REGISTER)

                for attr, value in data.items():
                    setattr(existing_user, attr, value)
                existing_user.set_password(password)
                existing_user.is_email_verified = False
                existing_user.save()
                user = existing_user
            else:
                user = CustomUser.objects.create_user(
                    email=email,
                    password=password,
                    is_email_verified=False,
                    **data,
                )

            otp_meta = OTPService.create_and_send_otp(
                user,
                purpose=OTPPurpose.REGISTER,
                enforce_limits=False,
            )

        return user, otp_meta

    @staticmethod
    def authenticate_user(email: str, password: str) -> CustomUser:
        """
        Xác thực thông tin đăng nhập kèm chống brute-force (tạm khóa 15p sau 5 lần sai),
        kiểm tra khóa bởi Admin (is_active) và trạng thái xác thực OTP (is_email_verified).
        """
        normalized_email = email.lower().strip()
        now = timezone.now()
        max_failed = getattr(settings, 'LOGIN_MAX_FAILED_ATTEMPTS', 5)
        lockout_minutes = getattr(settings, 'LOGIN_LOCKOUT_MINUTES', 15)

        user = CustomUser.objects.filter(email=normalized_email).first()
        if user is None:
            raise AuthFlowError(
                message="Email hoặc mật khẩu không chính xác.",
                error_code='INVALID_CREDENTIALS',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        # Kiểm tra tạm khóa do nhập sai mật khẩu quá nhiều lần
        if user.locked_until and user.locked_until > now:
            remaining_seconds = max(1, int((user.locked_until - now).total_seconds()))
            remaining_minutes = max(1, (remaining_seconds + 59) // 60)
            raise AuthFlowError(
                message=(
                    f"Tài khoản tạm thời bị khóa do nhập sai mật khẩu quá nhiều lần. "
                    f"Vui lòng thử lại sau {remaining_minutes} phút."
                ),
                error_code='ACCOUNT_LOCKED',
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                extra={'retry_after': remaining_seconds},
            )

        if not user.check_password(password):
            # Nếu mốc khóa cũ đã hết hạn, reset bộ đếm trước khi cộng lần sai mới
            if user.locked_until and user.locked_until <= now:
                user.failed_login_attempts = 0
                user.locked_until = None

            user.failed_login_attempts += 1
            if user.failed_login_attempts >= max_failed:
                user.locked_until = now + timedelta(minutes=lockout_minutes)
                user.save(update_fields=['failed_login_attempts', 'locked_until', 'updated_at'])
                raise AuthFlowError(
                    message=(
                        f"Bạn đã nhập sai mật khẩu {max_failed} lần liên tiếp. "
                        f"Tài khoản tạm thời bị khóa {lockout_minutes} phút để bảo mật."
                    ),
                    error_code='ACCOUNT_LOCKED',
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    extra={'retry_after': lockout_minutes * 60},
                )

            user.save(update_fields=['failed_login_attempts', 'locked_until', 'updated_at'])
            raise AuthFlowError(
                message="Email hoặc mật khẩu không chính xác.",
                error_code='INVALID_CREDENTIALS',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        # Đúng mật khẩu -> xóa bộ đếm sai
        if user.failed_login_attempts > 0 or user.locked_until is not None:
            user.failed_login_attempts = 0
            user.locked_until = None
            user.save(update_fields=['failed_login_attempts', 'locked_until', 'updated_at'])

        if not user.is_active:
            raise AuthFlowError(
                message="Tài khoản của bạn đã bị Quản trị viên vô hiệu hóa. Vui lòng liên hệ hỗ trợ.",
                error_code='ACCOUNT_DISABLED',
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if not user.is_email_verified:
            raise AuthFlowError(
                message="Tài khoản chưa được xác thực email. Vui lòng nhập mã OTP 6 số đã gửi về hộp thư của bạn.",
                error_code='EMAIL_NOT_VERIFIED',
                status_code=status.HTTP_403_FORBIDDEN,
                extra={'email': user.email},
            )

        return user

    @staticmethod
    def login_user(user: CustomUser) -> Tuple[CustomUser, Dict[str, str]]:
        """
        Đăng nhập người dùng, cập nhật mốc thời gian last_login và cấp Token JWT mới.
        """
        user.last_login = timezone.now()
        user.save(update_fields=['last_login', 'updated_at'])

        tokens = AuthService.generate_tokens_for_user(user)
        return user, tokens

    @staticmethod
    def generate_tokens_for_user(user: CustomUser) -> Dict[str, str]:
        """
        Sinh cặp JWT Access Token và Refresh Token cho người dùng kèm Custom Claims.
        """
        refresh = RefreshToken.for_user(user)
        refresh['email'] = user.email
        refresh['role'] = user.role
        refresh['full_name'] = user.full_name

        return {
            'refresh': str(refresh),
            'access': str(refresh.access_token)
        }

    @staticmethod
    def update_profile(user: CustomUser, validated_data: Dict[str, Any]) -> CustomUser:
        """
        Cập nhật thông tin hồ sơ cá nhân của người dùng.
        """
        for attr, value in validated_data.items():
            setattr(user, attr, value)
        user.save()
        return user

    @staticmethod
    def change_password(user: CustomUser, new_password: str) -> CustomUser:
        """
        Đổi mật khẩu mới cho người dùng (tự động băm và lưu).
        """
        user.set_password(new_password)
        user.save(update_fields=['password', 'updated_at'])
        return user


class UserService:
    """
    Tầng xử lý nghiệp vụ Quản trị Người dùng dành riêng cho Admin.
    """

    @staticmethod
    def list_users(filters: Dict[str, Any] = None):
        """
        Lấy danh sách tất cả tài khoản với bộ lọc nâng cao dành cho Admin.
        """
        filters = filters or {}
        queryset = CustomUser.objects.all()

        role = filters.get('role')
        if role:
            queryset = queryset.filter(role=role.upper())

        level = filters.get('level')
        if level:
            queryset = queryset.filter(level=level.upper())

        is_active = filters.get('is_active')
        if is_active is not None:
            if str(is_active).lower() in ['true', '1']:
                queryset = queryset.filter(is_active=True)
            elif str(is_active).lower() in ['false', '0']:
                queryset = queryset.filter(is_active=False)

        search = filters.get('search')
        if search:
            queryset = queryset.filter(
                Q(email__icontains=search) |
                Q(full_name__icontains=search) |
                Q(phone_number__icontains=search)
            )

        ordering = filters.get('ordering', '-created_at')
        allowed_orderings = ['created_at', '-created_at', 'email', '-email', 'full_name', '-full_name', 'role']
        if ordering in allowed_orderings:
            queryset = queryset.order_by(ordering)
        else:
            queryset = queryset.order_by('-created_at')

        return queryset

    @staticmethod
    def get_user_by_id(user_id: str) -> CustomUser | None:
        """
        Tìm người dùng theo UUID ID.
        """
        try:
            uuid_obj = uuid.UUID(str(user_id))
            return CustomUser.objects.filter(id=uuid_obj).first()
        except (ValueError, TypeError):
            return None

    @staticmethod
    def admin_update_user(target_user: CustomUser, validated_data: Dict[str, Any]) -> CustomUser:
        """
        Admin cập nhật vai trò, trạng thái khóa tài khoản hoặc thông tin của user.
        """
        for attr, value in validated_data.items():
            setattr(target_user, attr, value)
        target_user.save()
        return target_user

    @staticmethod
    def admin_create_user(validated_data: Dict[str, Any]) -> CustomUser:
        """
        Admin tạo tài khoản người dùng mới trực tiếp với mọi vai trò (STUDENT, TEACHER, REVIEWER, ADMIN).
        Tài khoản do Admin cấp mặc định được đánh dấu đã xác thực email.
        """
        data = dict(validated_data)
        password = data.pop('password')
        data.setdefault('is_email_verified', True)
        return CustomUser.objects.create_user(password=password, **data)

    @staticmethod
    def admin_delete_user(target_user: CustomUser) -> None:
        """
        Admin xóa vĩnh viễn tài khoản người dùng khỏi hệ thống.
        """
        target_user.delete()

    @staticmethod
    def admin_reset_password(target_user: CustomUser, new_password: str) -> CustomUser:
        """
        Admin đặt lại mật khẩu mới cho tài khoản (hỗ trợ Giảng viên / Người dùng quên mật khẩu).
        Đồng thời mở khóa tạm thời nếu trước đó bị khóa do nhập sai nhiều lần.
        """
        target_user.set_password(new_password)
        target_user.failed_login_attempts = 0
        target_user.locked_until = None
        target_user.is_email_verified = True
        target_user.save(
            update_fields=[
                'password',
                'failed_login_attempts',
                'locked_until',
                'is_email_verified',
                'updated_at',
            ]
        )
        return target_user
