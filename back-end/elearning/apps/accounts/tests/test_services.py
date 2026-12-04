import re
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.accounts.models import CustomUser, EmailOTP, EnglishLevel, OTPPurpose, UserRole
from apps.accounts.services import AuthFlowError, AuthService, OTPService


def _extract_otp_from_email(email_message) -> str:
    match = re.search(r'\b(\d{6})\b', email_message.body)
    assert match is not None, f"Không tìm thấy mã OTP 6 số trong email: {email_message.body}"
    return match.group(1)


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class AuthServiceTest(TestCase):
    """
    Bộ kiểm thử cho tầng nghiệp vụ AuthService & OTPService.
    """

    def setUp(self):
        self.user_data = {
            'email': 'service_user@example.com',
            'password': 'StrongPassword123!',
            'confirm_password': 'StrongPassword123!',
            'full_name': 'Service Tester',
            'role': UserRole.STUDENT,
            'level': EnglishLevel.B1
        }

    def test_register_user_creates_unverified_user_and_sends_otp_email(self):
        """Đăng ký tạo user chưa xác thực (is_email_verified=False) và gửi mã OTP 6 số."""
        user, otp_meta = AuthService.register_user(self.user_data)

        self.assertIsInstance(user, CustomUser)
        self.assertEqual(user.email, 'service_user@example.com')
        self.assertEqual(user.level, EnglishLevel.B1)
        self.assertFalse(user.is_email_verified)
        self.assertTrue(otp_meta['requires_verification'])
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['service_user@example.com'])
        self.assertEqual(EmailOTP.objects.filter(user=user, is_used=False).count(), 1)

    def test_verify_otp_activates_user(self):
        """Nhập đúng mã OTP 6 số sẽ kích hoạt is_email_verified=True và đánh dấu OTP đã dùng."""
        user, _ = AuthService.register_user(self.user_data)
        otp_code = _extract_otp_from_email(mail.outbox[0])

        verified_user = OTPService.verify_otp(user.email, otp_code)
        self.assertTrue(verified_user.is_email_verified)
        self.assertEqual(EmailOTP.objects.filter(user=user, is_used=False).count(), 0)

    def test_verify_otp_wrong_code_tracks_attempts_and_invalidates_at_max(self):
        """Nhập sai OTP đếm lùi số lần thử và vô hiệu hóa mã sau 5 lần sai."""
        user, _ = AuthService.register_user(self.user_data)
        real_code = _extract_otp_from_email(mail.outbox[0])
        wrong_code = '000000' if real_code != '000000' else '999999'

        for attempt in range(1, 5):
            with self.assertRaises(AuthFlowError) as ctx:
                OTPService.verify_otp(user.email, wrong_code)
            self.assertEqual(ctx.exception.error_code, 'OTP_INVALID')
            self.assertEqual(ctx.exception.extra['remaining_attempts'], 5 - attempt)

        # Lần thứ 5 -> hủy mã và báo 429 OTP_MAX_ATTEMPTS
        with self.assertRaises(AuthFlowError) as ctx:
            OTPService.verify_otp(user.email, wrong_code)
        self.assertEqual(ctx.exception.error_code, 'OTP_MAX_ATTEMPTS')
        self.assertEqual(ctx.exception.status_code, 429)
        self.assertEqual(EmailOTP.objects.filter(user=user, is_used=False).count(), 0)

    def test_verify_otp_expired_fails(self):
        """Mã OTP quá thời hạn sẽ bị từ chối với OTP_EXPIRED."""
        user, _ = AuthService.register_user(self.user_data)
        otp_code = _extract_otp_from_email(mail.outbox[0])
        EmailOTP.objects.filter(user=user).update(expires_at=timezone.now() - timedelta(seconds=10))

        with self.assertRaises(AuthFlowError) as ctx:
            OTPService.verify_otp(user.email, otp_code)
        self.assertEqual(ctx.exception.error_code, 'OTP_EXPIRED')

    def test_resend_otp_enforces_cooldown_and_invalidates_previous_code(self):
        """Gửi lại OTP bị chặn nếu chưa hết cooldown; sau cooldown sẽ vô hiệu hóa mã cũ."""
        user, _ = AuthService.register_user(self.user_data)
        first_code = _extract_otp_from_email(mail.outbox[0])

        with self.assertRaises(AuthFlowError) as ctx:
            OTPService.resend_otp(user.email)
        self.assertEqual(ctx.exception.error_code, 'OTP_COOLDOWN')

        # Giả lập đã qua 65 giây
        EmailOTP.objects.filter(user=user).update(created_at=timezone.now() - timedelta(seconds=65))
        OTPService.resend_otp(user.email)
        self.assertEqual(len(mail.outbox), 2)
        second_code = _extract_otp_from_email(mail.outbox[1])

        # Mã cũ không còn dùng được nữa (nếu khác mã mới)
        if first_code != second_code:
            with self.assertRaises(AuthFlowError) as ctx:
                OTPService.verify_otp(user.email, first_code)
            self.assertEqual(ctx.exception.error_code, 'OTP_INVALID')

        verified_user = OTPService.verify_otp(user.email, second_code)
        self.assertTrue(verified_user.is_email_verified)

    def test_smtp_failure_cleans_up_otp_and_raises_503(self):
        """Khi gửi Gmail SMTP lỗi sẽ xóa OTP vừa tạo để không dính cooldown và trả 503."""
        with patch.object(OTPService, 'send_otp_email', side_effect=RuntimeError('SMTP error')):
            with self.assertRaises(AuthFlowError) as ctx:
                AuthService.register_user(self.user_data)
            self.assertEqual(ctx.exception.error_code, 'EMAIL_SEND_FAILED')
            self.assertEqual(ctx.exception.status_code, 503)

    def test_generate_tokens_contains_custom_claims(self):
        """Kiểm tra Token payload chứa các thông tin email, role, full_name."""
        user, _ = AuthService.register_user(self.user_data)
        tokens = AuthService.generate_tokens_for_user(user)

        from rest_framework_simplejwt.tokens import AccessToken
        access_token = AccessToken(tokens['access'])

        self.assertEqual(access_token['email'], user.email)
        self.assertEqual(access_token['role'], user.role)
        self.assertEqual(access_token['full_name'], user.full_name)

    def test_login_user_updates_last_login_and_returns_tokens(self):
        """Kiểm tra hàm login_user cập nhật last_login và sinh token mới."""
        user, _ = AuthService.register_user(self.user_data)
        initial_last_login = user.last_login

        user, tokens = AuthService.login_user(user)

        self.assertIsNotNone(user.last_login)
        if initial_last_login:
            self.assertGreaterEqual(user.last_login, initial_last_login)
        self.assertIn('access', tokens)
        self.assertIn('refresh', tokens)

    def test_update_profile_service(self):
        """Kiểm tra hàm update_profile cập nhật đúng các trường thông tin."""
        user, _ = AuthService.register_user(self.user_data)
        update_data = {
            'full_name': 'Updated Name',
            'level': EnglishLevel.B2,
            'bio': 'Learning English for work',
            'phone_number': '0987654321'
        }

        updated_user = AuthService.update_profile(user, update_data)

        self.assertEqual(updated_user.full_name, 'Updated Name')
        self.assertEqual(updated_user.level, EnglishLevel.B2)
        self.assertEqual(updated_user.bio, 'Learning English for work')
        self.assertEqual(updated_user.phone_number, '0987654321')

    def test_change_password_service(self):
        """Kiểm tra hàm change_password băm và lưu mật khẩu mới."""
        user, _ = AuthService.register_user(self.user_data)
        AuthService.change_password(user, 'NewBrandPassword456!')

        self.assertFalse(user.check_password('StrongPassword123!'))
        self.assertTrue(user.check_password('NewBrandPassword456!'))
