import hashlib
import hmac
import re
import uuid
from datetime import timedelta
from decimal import Decimal
from typing import Any, Dict, Optional, Tuple
from urllib.parse import quote_plus, urlencode

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import CustomUser
from apps.courses.models import Course, CourseStatus
from .models import (
    Enrollment,
    EnrollmentStatus,
    PaymentGateway,
    PaymentOrder,
    PaymentStatus,
)
from .services import EnrollmentService


class PaymentService:
    """
    Dịch vụ Thanh toán Tự động 100% qua Cổng thanh toán & Webhook:
    - VNPay Sandbox (v2.1.0, chữ ký HMAC-SHA512, hỗ trợ cả Return URL & IPN Webhook).
    - VietQR Động kết hợp SePay Webhook / PayOS Webhook tự động đối soát biến động số dư.
    """

    VNPAY_DEV_SECRET = 'TL_ENGLISH_VNPAY_LOCAL_DEV_SECRET_2026'

    @staticmethod
    def _get_vnpay_credentials() -> Tuple[str, str, bool]:
        tmn_code = getattr(settings, 'VNPAY_TMN_CODE', '').strip()
        hash_secret = getattr(settings, 'VNPAY_HASH_SECRET', '').strip()
        is_configured = bool(tmn_code and hash_secret)
        return (
            tmn_code or 'TLENGSBX',
            hash_secret or PaymentService.VNPAY_DEV_SECRET,
            is_configured,
        )

    @staticmethod
    def _hmac_sha512(secret_key: str, data: str) -> str:
        return hmac.new(
            secret_key.encode('utf-8'),
            data.encode('utf-8'),
            hashlib.sha512,
        ).hexdigest()

    @staticmethod
    def _build_vnpay_hash_data(params: Dict[str, Any]) -> str:
        sorted_items = sorted(
            (str(k), str(v))
            for k, v in params.items()
            if v is not None and str(v) != '' and k not in ('vnp_SecureHash', 'vnp_SecureHashType')
        )
        return '&'.join(f"{k}={quote_plus(v)}" for k, v in sorted_items)

    @staticmethod
    def _build_vietqr_url(amount: int, transfer_content: str) -> Tuple[str, Dict[str, str]]:
        bank_id = getattr(settings, 'PAYMENT_BANK_ID', 'MB')
        bank_name = getattr(settings, 'PAYMENT_BANK_NAME', 'MB Bank (Ngân hàng TMCP Quân Đội)')
        account_no = getattr(settings, 'PAYMENT_ACCOUNT_NO', '0898165109')
        account_name = getattr(settings, 'PAYMENT_ACCOUNT_NAME', 'LE VAN THAI')

        qr_url = (
            f"https://img.vietqr.io/image/{bank_id}-{account_no}-compact2.png"
            f"?amount={int(amount)}&addInfo={quote_plus(transfer_content)}"
            f"&accountName={quote_plus(account_name)}"
        )
        bank_config = {
            'bank_id': bank_id,
            'bank_name': bank_name,
            'account_no': account_no,
            'account_name': account_name,
        }
        return qr_url, bank_config

    @classmethod
    def _build_vnpay_payment_url(
        cls,
        order: PaymentOrder,
        client_ip: str = '127.0.0.1',
        return_url: Optional[str] = None,
    ) -> Tuple[str, bool]:
        tmn_code, hash_secret, is_configured = cls._get_vnpay_credentials()
        now_local = timezone.localtime(timezone.now())
        expire_local = now_local + timedelta(minutes=15)

        resolved_return_url = (
            (return_url or '').strip()
            or getattr(settings, 'VNPAY_RETURN_URL', 'http://localhost:5173/#/payment-result')
        )

        vnp_params = {
            'vnp_Version': '2.1.0',
            'vnp_Command': 'pay',
            'vnp_TmnCode': tmn_code,
            'vnp_Amount': str(int(Decimal(order.amount) * 100)),
            'vnp_CurrCode': 'VND',
            'vnp_TxnRef': order.order_code,
            'vnp_OrderInfo': f"Thanh toan khoa hoc {order.order_code}",
            'vnp_OrderType': 'other',
            'vnp_Locale': 'vn',
            'vnp_ReturnUrl': resolved_return_url,
            'vnp_IpAddr': client_ip or '127.0.0.1',
            'vnp_CreateDate': now_local.strftime('%Y%m%d%H%M%S'),
            'vnp_ExpireDate': expire_local.strftime('%Y%m%d%H%M%S'),
        }

        hash_data = cls._build_vnpay_hash_data(vnp_params)
        secure_hash = cls._hmac_sha512(hash_secret, hash_data)
        base_url = getattr(settings, 'VNPAY_PAYMENT_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html')
        payment_url = f"{base_url}?{hash_data}&vnp_SecureHash={secure_hash}"
        return payment_url, is_configured

    @classmethod
    def create_order(
        cls,
        student: CustomUser,
        course_id: str,
        gateway: str = PaymentGateway.SEPAY_VIETQR,
        client_ip: str = '127.0.0.1',
        return_url: Optional[str] = None,
    ) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
        try:
            course_uuid = uuid.UUID(str(course_id))
            course = Course.objects.filter(id=course_uuid).first()
        except (ValueError, TypeError):
            return False, "Mã khóa học không hợp lệ.", None

        if not course:
            return False, "Không tìm thấy khóa học yêu cầu.", None

        if course.status != CourseStatus.PUBLISHED:
            return False, "Khóa học này hiện chưa mở đăng ký.", None

        if course.teacher == student:
            return False, "Giáo viên không cần mua khóa học do chính mình giảng dạy.", None

        existing_enrollment = Enrollment.objects.filter(student=student, course=course).exclude(
            status=EnrollmentStatus.CANCELLED
        ).first()
        if existing_enrollment:
            return False, "Bạn đã sở hữu khóa học này rồi.", None

        if course.is_free or Decimal(course.price or 0) <= 0:
            return False, "Khóa học này miễn phí, có thể ghi danh trực tiếp không cần thanh toán.", None

        if gateway not in (PaymentGateway.SEPAY_VIETQR, PaymentGateway.VNPAY, PaymentGateway.PAYOS):
            return False, "Phương thức thanh toán không được hỗ trợ.", None

        amount_int = int(Decimal(course.price))
        order_code = PaymentOrder.generate_unique_code()
        transfer_content = order_code
        expires_at = timezone.now() + timedelta(minutes=15)

        qr_url, bank_config = cls._build_vietqr_url(amount_int, transfer_content)

        order = PaymentOrder.objects.create(
            order_code=order_code,
            student=student,
            course=course,
            gateway=gateway,
            amount=Decimal(course.price),
            status=PaymentStatus.PENDING,
            transfer_content=transfer_content,
            expires_at=expires_at,
        )

        is_vnpay_configured = False
        if gateway == PaymentGateway.VNPAY:
            payment_url, is_vnpay_configured = cls._build_vnpay_payment_url(
                order=order,
                client_ip=client_ip,
                return_url=return_url,
            )
            order.payment_url = payment_url
            order.save(update_fields=['payment_url', 'updated_at'])
        else:
            order.payment_url = qr_url
            order.save(update_fields=['payment_url', 'updated_at'])

        sepay_configured = bool(getattr(settings, 'SEPAY_WEBHOOK_API_KEY', '').strip())
        payos_configured = bool(getattr(settings, 'PAYOS_CHECKSUM_KEY', '').strip())

        return True, "Khởi tạo đơn hàng thanh toán thành công!", {
            'order': order,
            'qr_url': qr_url,
            'bank_config': bank_config,
            'gateway_config': {
                'vnpay_configured': is_vnpay_configured,
                'sepay_configured': sepay_configured,
                'payos_configured': payos_configured,
                'simulator_enabled': bool(getattr(settings, 'ALLOW_PAYMENT_SIMULATOR', False)),
            },
        }

    @classmethod
    def _complete_order_and_enroll(
        cls,
        order_id: Any,
        transaction_id: str,
        response_code: str = '00',
        bank_code: str = '',
        raw_payload: Optional[Dict[str, Any]] = None,
    ) -> Tuple[bool, str, Optional[PaymentOrder]]:
        with transaction.atomic():
            order = PaymentOrder.objects.select_for_update().select_related('student', 'course').filter(id=order_id).first()
            if not order:
                return False, "Không tìm thấy đơn hàng.", None

            if order.status == PaymentStatus.PAID:
                # Bảo đảm vẫn có Enrollment nếu trước đó bị thiếu
                if not order.enrollment:
                    _, _, enrollment = EnrollmentService.enroll_course(
                        student=order.student,
                        course_id=str(order.course_id),
                        via_payment=True,
                    )
                    if enrollment:
                        order.enrollment = enrollment
                        order.save(update_fields=['enrollment', 'updated_at'])
                return True, "Đơn hàng đã được xác nhận thanh toán trước đó.", order

            order.status = PaymentStatus.PAID
            order.gateway_transaction_id = transaction_id or order.gateway_transaction_id
            order.gateway_response_code = response_code or '00'
            order.bank_code = bank_code or order.bank_code
            order.paid_at = timezone.now()
            if raw_payload is not None:
                order.raw_webhook_payload = raw_payload

            ok, enroll_msg, enrollment = EnrollmentService.enroll_course(
                student=order.student,
                course_id=str(order.course_id),
                via_payment=True,
            )
            if not ok and enrollment is None:
                return False, f"Thanh toán thành công nhưng không thể mở khóa học: {enroll_msg}", order

            order.enrollment = enrollment
            order.save(
                update_fields=[
                    'status',
                    'gateway_transaction_id',
                    'gateway_response_code',
                    'bank_code',
                    'paid_at',
                    'raw_webhook_payload',
                    'enrollment',
                    'updated_at',
                ]
            )
            return True, f"Thanh toán thành công! Khóa học '{order.course.title}' đã được mở khóa tự động.", order

    @classmethod
    def verify_vnpay_params(
        cls,
        params: Dict[str, Any],
        is_ipn: bool = False,
        expected_student: Optional[CustomUser] = None,
    ) -> Tuple[bool, str, Optional[PaymentOrder], str]:
        """
        Xác thực chữ ký HMAC-SHA512 từ VNPay Sandbox (dùng chung cho Return URL và IPN Webhook).
        Trả về: (success, message, order, vnp_rsp_code)
        """
        clean_params = {k: (v[0] if isinstance(v, list) else str(v)) for k, v in params.items()}
        received_hash = (clean_params.get('vnp_SecureHash') or '').strip().lower()
        if not received_hash:
            return False, "Thiếu chữ ký bảo mật vnp_SecureHash từ VNPay.", None, '97'

        _, hash_secret, _ = cls._get_vnpay_credentials()
        hash_data = cls._build_vnpay_hash_data(clean_params)
        expected_hash = cls._hmac_sha512(hash_secret, hash_data).lower()

        if not hmac.compare_digest(received_hash, expected_hash):
            return False, "Chữ ký bảo mật vnp_SecureHash không hợp lệ.", None, '97'

        txn_ref = (clean_params.get('vnp_TxnRef') or '').strip()
        if not txn_ref:
            return False, "Thiếu mã tham chiếu giao dịch vnp_TxnRef.", None, '01'

        order = PaymentOrder.objects.select_related('student', 'course', 'enrollment').filter(
            order_code=txn_ref
        ).first()
        if not order:
            return False, f"Không tìm thấy đơn hàng '{txn_ref}'.", None, '01'

        if expected_student and order.student_id != expected_student.id and expected_student.role != 'ADMIN':
            return False, "Bạn không có quyền xác thực đơn hàng của tài khoản khác.", None, '99'

        try:
            vnp_amount = int(clean_params.get('vnp_Amount') or 0)
        except (TypeError, ValueError):
            vnp_amount = -1

        expected_vnp_amount = int(Decimal(order.amount) * 100)
        if vnp_amount != expected_vnp_amount:
            return False, "Số tiền giao dịch từ VNPay không khớp với giá trị đơn hàng.", order, '04'

        if order.status == PaymentStatus.PAID:
            return True, "Đơn hàng đã được xác nhận thanh toán trước đó.", order, ('02' if is_ipn else '00')

        rsp_code = (clean_params.get('vnp_ResponseCode') or '').strip()
        txn_status = (clean_params.get('vnp_TransactionStatus') or '00').strip()
        vnp_txn_no = (clean_params.get('vnp_TransactionNo') or f"VNP{txn_ref}").strip()
        bank_code = (clean_params.get('vnp_BankCode') or 'NCB').strip()

        if rsp_code == '00' and txn_status == '00':
            ok, msg, updated_order = cls._complete_order_and_enroll(
                order_id=order.id,
                transaction_id=vnp_txn_no,
                response_code=rsp_code,
                bank_code=bank_code,
                raw_payload=clean_params,
            )
            return ok, msg, updated_order, ('00' if ok else '99')

        # Giao dịch thất bại hoặc người dùng hủy tại cổng VNPay
        order.status = PaymentStatus.CANCELLED if rsp_code == '24' else PaymentStatus.FAILED
        order.gateway_response_code = rsp_code or '99'
        order.gateway_transaction_id = vnp_txn_no
        order.bank_code = bank_code
        order.raw_webhook_payload = clean_params
        order.save(
            update_fields=[
                'status',
                'gateway_response_code',
                'gateway_transaction_id',
                'bank_code',
                'raw_webhook_payload',
                'updated_at',
            ]
        )
        fail_msg = (
            "Bạn đã hủy giao dịch thanh toán trên cổng VNPay."
            if rsp_code == '24'
            else f"Thanh toán VNPay chưa thành công (Mã phản hồi: {rsp_code or '99'})."
        )
        return False, fail_msg, order, '00'

    @classmethod
    def process_sepay_webhook(
        cls,
        payload: Dict[str, Any],
        auth_header: str = '',
        bypass_api_key: bool = False,
    ) -> Tuple[bool, str, Optional[PaymentOrder]]:
        """
        Xử lý Webhook tự động từ SePay khi có biến động số dư tiền vào tài khoản ngân hàng.
        Payload chuẩn SePay: { id, gateway, transactionDate, accountNumber, code, content,
        transferType: 'in', transferAmount, referenceCode, description }
        """
        configured_key = getattr(settings, 'SEPAY_WEBHOOK_API_KEY', '').strip()
        if configured_key and not bypass_api_key:
            token = (auth_header or '').strip()
            if token.lower().startswith('apikey '):
                token = token[7:].strip()
            elif token.lower().startswith('bearer '):
                token = token[7:].strip()
            if not token or not hmac.compare_digest(token, configured_key):
                return False, "SePay Webhook API Key không hợp lệ.", None

        transfer_type = str(payload.get('transferType') or 'in').lower().strip()
        if transfer_type != 'in':
            return True, "Bỏ qua giao dịch tiền ra (transferType != 'in').", None

        raw_code = str(payload.get('code') or '').strip()
        raw_content = f"{raw_code} {payload.get('content') or ''} {payload.get('description') or ''}".upper()
        match = re.search(r'\b(TL[A-Z0-9]{6,20})\b', raw_content)
        if not match:
            return False, "Không tìm thấy mã đơn hàng hợp lệ (TL...) trong nội dung chuyển khoản.", None

        order_code = match.group(1)
        order = PaymentOrder.objects.select_related('student', 'course').filter(
            order_code=order_code
        ).first()
        if not order:
            return False, f"Không tìm thấy đơn hàng '{order_code}' trong hệ thống.", None

        try:
            transfer_amount = Decimal(str(payload.get('transferAmount') or payload.get('amount') or 0))
        except Exception:
            transfer_amount = Decimal(0)

        if transfer_amount < order.amount:
            return (
                False,
                f"Số tiền chuyển ({int(transfer_amount):,}đ) nhỏ hơn học phí đơn hàng ({int(order.amount):,}đ).",
                order,
            )

        txn_id = str(payload.get('referenceCode') or payload.get('id') or f"SEPAY-{order_code}")
        bank_code = str(payload.get('gateway') or getattr(settings, 'PAYMENT_BANK_ID', 'MB'))

        return cls._complete_order_and_enroll(
            order_id=order.id,
            transaction_id=txn_id,
            response_code='00',
            bank_code=bank_code,
            raw_payload=payload,
        )

    @classmethod
    def process_payos_webhook(
        cls,
        payload: Dict[str, Any],
    ) -> Tuple[bool, str, Optional[PaymentOrder]]:
        """
        Xử lý Webhook tự động từ PayOS (hỗ trợ kiểm tra signature HMAC-SHA256 nếu có PAYOS_CHECKSUM_KEY).
        """
        data_obj = payload.get('data') if isinstance(payload.get('data'), dict) else payload
        checksum_key = getattr(settings, 'PAYOS_CHECKSUM_KEY', '').strip()
        received_sig = str(payload.get('signature') or '').strip().lower()

        if checksum_key and received_sig and isinstance(data_obj, dict):
            sorted_pairs = '&'.join(
                f"{k}={'' if data_obj[k] is None else data_obj[k]}"
                for k in sorted(data_obj.keys())
            )
            expected_sig = hmac.new(
                checksum_key.encode('utf-8'),
                sorted_pairs.encode('utf-8'),
                hashlib.sha256,
            ).hexdigest().lower()
            if not hmac.compare_digest(received_sig, expected_sig):
                return False, "Chữ ký PayOS webhook không hợp lệ.", None

        code_status = str(payload.get('code') or data_obj.get('code') or '00')
        if code_status != '00' or payload.get('success') is False:
            return False, "Giao dịch PayOS không ở trạng thái thành công.", None

        raw_text = f"{data_obj.get('description') or ''} {data_obj.get('orderCode') or ''}".upper()
        match = re.search(r'\b(TL[A-Z0-9]{6,20})\b', raw_text)
        if not match:
            return False, "Không tìm thấy mã đơn hàng (TL...) trong nội dung PayOS.", None

        order_code = match.group(1)
        order = PaymentOrder.objects.select_related('student', 'course').filter(
            order_code=order_code
        ).first()
        if not order:
            return False, f"Không tìm thấy đơn hàng '{order_code}'.", None

        try:
            paid_amount = Decimal(str(data_obj.get('amount') or 0))
        except Exception:
            paid_amount = Decimal(0)

        if paid_amount < order.amount:
            return False, "Số tiền PayOS chưa đủ để thanh toán đơn hàng.", order

        txn_id = str(data_obj.get('reference') or data_obj.get('paymentLinkId') or f"PAYOS-{order_code}")
        return cls._complete_order_and_enroll(
            order_id=order.id,
            transaction_id=txn_id,
            response_code='00',
            bank_code='PAYOS',
            raw_payload=payload,
        )

    @classmethod
    def simulate_payment_completion(
        cls,
        order_code: str,
        student: CustomUser,
        outcome: str = 'PAID',
        return_url: Optional[str] = None,
    ) -> Tuple[bool, str, Dict[str, Any]]:
        """
        Mô phỏng phản hồi cổng thanh toán trên môi trường Localhost Demo (chỉ chạy khi ALLOW_PAYMENT_SIMULATOR=True).
        - Nếu đơn hàng là VNPAY: trả về return_redirect_url chứa đầy đủ tham số & vnp_SecureHash HMAC-SHA512 hợp lệ.
        - Nếu đơn hàng là SEPAY_VIETQR / PAYOS: gọi trực tiếp process_sepay_webhook để test luồng Polling tự động.
        """
        if not getattr(settings, 'ALLOW_PAYMENT_SIMULATOR', False):
            return False, "Chế độ mô phỏng thanh toán đang bị tắt trên máy chủ Production.", {}

        order = PaymentOrder.objects.select_related('student', 'course').filter(order_code=order_code).first()
        if not order:
            return False, "Không tìm thấy đơn hàng thanh toán.", {}

        if order.student_id != student.id and student.role != 'ADMIN':
            return False, "Bạn không có quyền thao tác trên đơn hàng này.", {}

        if order.gateway == PaymentGateway.VNPAY:
            _, hash_secret, _ = cls._get_vnpay_credentials()
            now_local = timezone.localtime(timezone.now())
            rsp_code = '00' if outcome == 'PAID' else '24'
            vnp_params = {
                'vnp_TmnCode': cls._get_vnpay_credentials()[0],
                'vnp_Amount': str(int(Decimal(order.amount) * 100)),
                'vnp_BankCode': 'NCB',
                'vnp_BankTranNo': f"VNP{now_local.strftime('%H%M%S')}",
                'vnp_CardType': 'ATM',
                'vnp_OrderInfo': f"Thanh toan khoa hoc {order.order_code}",
                'vnp_PayDate': now_local.strftime('%Y%m%d%H%M%S'),
                'vnp_ResponseCode': rsp_code,
                'vnp_TransactionNo': str(int(now_local.timestamp())),
                'vnp_TransactionStatus': rsp_code,
                'vnp_TxnRef': order.order_code,
            }
            hash_data = cls._build_vnpay_hash_data(vnp_params)
            secure_hash = cls._hmac_sha512(hash_secret, hash_data)
            base_ret = (return_url or '').strip() or getattr(
                settings, 'VNPAY_RETURN_URL', 'http://localhost:5173/#/payment-result'
            )
            sep = '&' if '?' in base_ret else '?'
            redirect_url = f"{base_ret}{sep}{hash_data}&vnp_SecureHash={secure_hash}"
            return True, "Đã tạo phản hồi VNPay Sandbox (HMAC-SHA512).", {
                'redirect_url': redirect_url,
                'order': order,
            }

        # Mặc định mô phỏng SePay Webhook tiền vào
        if outcome != 'PAID':
            order.status = PaymentStatus.CANCELLED
            order.gateway_response_code = '24'
            order.save(update_fields=['status', 'gateway_response_code', 'updated_at'])
            return True, "Đã hủy giao dịch chờ thanh toán.", {'order': order}

        sim_payload = {
            'id': int(timezone.now().timestamp()),
            'gateway': getattr(settings, 'PAYMENT_BANK_ID', 'MBBank'),
            'transactionDate': timezone.localtime(timezone.now()).strftime('%Y-%m-%d %H:%M:%S'),
            'accountNumber': getattr(settings, 'PAYMENT_ACCOUNT_NO', '0898165109'),
            'code': order.order_code,
            'content': f"MBVCB.{order.order_code}.CHUYEN KHOAN HOC PHI",
            'transferType': 'in',
            'transferAmount': int(Decimal(order.amount)),
            'referenceCode': f"FT{timezone.now().strftime('%y%m%d%H%M%S')}",
            'description': f"Webhook demo {order.order_code}",
            'simulated': True,
        }
        ok, msg, updated_order = cls.process_sepay_webhook(sim_payload, bypass_api_key=True)
        return ok, msg, {'order': updated_order}

    @classmethod
    def admin_resolve_order(
        cls,
        order_code: str,
        action: str,
        admin_user: CustomUser,
    ) -> Tuple[bool, str, Optional[PaymentOrder]]:
        """
        Quản trị viên xử lý thủ công các đơn hàng đang chờ (PENDING) hoặc hết hạn (EXPIRED):
        - CONFIRM: Xác nhận đã nhận tiền (đối soát thủ công khi webhook sự cố/học viên ghi sai nội dung) -> PAID & mở khóa học.
        - CANCEL: Hủy đơn hàng chờ thanh toán quá lâu / học viên bỏ ngang.
        """
        order = PaymentOrder.objects.select_related('student', 'course', 'enrollment').filter(
            order_code=order_code
        ).first()
        if not order:
            return False, f"Không tìm thấy đơn hàng '{order_code}'.", None

        normalized_action = str(action or '').upper().strip()
        if normalized_action == 'CONFIRM':
            if order.status == PaymentStatus.PAID:
                return True, "Đơn hàng này đã được thanh toán trước đó.", order
            return cls._complete_order_and_enroll(
                order_id=order.id,
                transaction_id=f"ADMIN-{order.order_code}",
                response_code='00',
                bank_code='ADMIN_MANUAL',
                raw_payload={
                    'resolved_by': admin_user.email,
                    'action': 'CONFIRM',
                    'resolved_at': timezone.now().isoformat(),
                },
            )

        if normalized_action == 'CANCEL':
            if order.status == PaymentStatus.PAID:
                return False, "Không thể hủy đơn hàng đã thanh toán thành công.", order
            order.status = PaymentStatus.CANCELLED
            order.gateway_response_code = 'ADMIN_CANCELLED'
            order.raw_webhook_payload = {
                'resolved_by': admin_user.email,
                'action': 'CANCEL',
                'resolved_at': timezone.now().isoformat(),
            }
            order.save(update_fields=['status', 'gateway_response_code', 'raw_webhook_payload', 'updated_at'])
            return True, f"Đã hủy đơn hàng chờ thanh toán {order.order_code}.", order

        return False, "Hành động không hợp lệ. Chỉ chấp nhận 'CONFIRM' hoặc 'CANCEL'.", order
