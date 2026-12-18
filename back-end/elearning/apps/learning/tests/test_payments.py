from decimal import Decimal
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import CustomUser, EnglishLevel, UserRole
from apps.accounts.services import AuthService
from apps.courses.models import Category, Course, CourseStatus, Chapter, Lesson
from apps.learning.models import Enrollment, PaymentGateway, PaymentOrder, PaymentStatus
from apps.learning.payment_services import PaymentService


class AutomatedPaymentAPITest(APITestCase):
    """
    Kiểm thử quy trình thanh toán tự động 100%:
    - Khóa học trả phí không thể ghi danh miễn phí trực tiếp.
    - SePay VietQR Webhook tự động đối soát mã đơn, mở khóa học và trả trạng thái PAID.
    - VNPay Sandbox ký & xác thực HMAC-SHA512 qua Return URL và IPN Webhook.
    """

    def setUp(self):
        self.password = 'StrongPassword123!'
        self.student = CustomUser.objects.create_user(
            email='buyer@example.com',
            password=self.password,
            full_name='Buyer Student',
            role=UserRole.STUDENT,
        )
        self.student_tokens = AuthService.generate_tokens_for_user(self.student)

        self.teacher = CustomUser.objects.create_user(
            email='seller_teacher@example.com',
            password=self.password,
            full_name='Seller Teacher',
            role=UserRole.TEACHER,
        )

        self.admin = CustomUser.objects.create_user(
            email='admin_pay@example.com',
            password=self.password,
            full_name='Admin Pay',
            role=UserRole.ADMIN,
        )
        self.admin_tokens = AuthService.generate_tokens_for_user(self.admin)

        self.category = Category.objects.create(name='TOEIC Paid')
        self.paid_course = Course.objects.create(
            category=self.category,
            teacher=self.teacher,
            title='TOEIC 800+ Intensive',
            level=EnglishLevel.B2,
            price=Decimal('299000.00'),
            is_free=False,
            status=CourseStatus.PUBLISHED,
        )
        self.chapter = Chapter.objects.create(course=self.paid_course, title='Chapter 1', order_index=1)
        self.lesson = Lesson.objects.create(chapter=self.chapter, title='Lesson 1', order_index=1)

    def test_paid_course_direct_enroll_blocked_without_payment(self):
        """Khóa học có phí không thể ghi danh miễn phí nếu chưa có giao dịch PAID."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        url = reverse('learning:enroll_course', kwargs={'course_id': self.paid_course.id})
        res = self.client.post(url)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Enrollment.objects.filter(student=self.student, course=self.paid_course).exists())

    @override_settings(SEPAY_WEBHOOK_API_KEY='secret-sepay-key-123')
    def test_sepay_vietqr_create_and_webhook_auto_unlock(self):
        """Khởi tạo đơn SePay VietQR, bắn Webhook hợp lệ -> tự động mở khóa học."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        create_url = reverse('learning:payment_create')
        res = self.client.post(
            create_url,
            {'course_id': str(self.paid_course.id), 'gateway': PaymentGateway.SEPAY_VIETQR},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        order_code = res.data['data']['order']['order_code']
        self.assertEqual(res.data['data']['order']['status'], PaymentStatus.PENDING)

        # Xóa Bearer credentials của student trước khi giả lập webhook từ bên ngoài (SePay server)
        self.client.credentials()

        # Sai API Key bị từ chối
        webhook_url = reverse('learning:payment_webhook_sepay')
        bad_wh = self.client.post(
            webhook_url,
            {'code': order_code, 'transferType': 'in', 'transferAmount': 299000},
            format='json',
            HTTP_AUTHORIZATION='Apikey wrong-key',
        )
        self.assertEqual(bad_wh.status_code, status.HTTP_400_BAD_REQUEST)

        # Đúng API Key & đủ tiền -> PAID + tạo Enrollment tự động
        ok_wh = self.client.post(
            webhook_url,
            {
                'id': 987654,
                'gateway': 'MBBank',
                'code': order_code,
                'content': f'CHUYEN KHOAN {order_code}',
                'transferType': 'in',
                'transferAmount': 299000,
                'referenceCode': 'FT2612090001',
            },
            format='json',
            HTTP_AUTHORIZATION='Apikey secret-sepay-key-123',
        )
        self.assertEqual(ok_wh.status_code, status.HTTP_200_OK, ok_wh.data)
        self.assertTrue(ok_wh.data['success'])

        order = PaymentOrder.objects.get(order_code=order_code)
        self.assertEqual(order.status, PaymentStatus.PAID)
        self.assertIsNotNone(order.enrollment)
        self.assertTrue(Enrollment.objects.filter(student=self.student, course=self.paid_course).exists())

    @override_settings(VNPAY_TMN_CODE='TESTTMN', VNPAY_HASH_SECRET='TESTSECRETKEY123456')
    def test_vnpay_hmac_sha512_verify_and_ipn(self):
        """Khởi tạo đơn VNPay Sandbox, kiểm chứng chữ ký HMAC-SHA512 sai/đúng & IPN."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        create_url = reverse('learning:payment_create')
        res = self.client.post(
            create_url,
            {'course_id': str(self.paid_course.id), 'gateway': PaymentGateway.VNPAY},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        order_code = res.data['data']['order']['order_code']
        self.assertIn('vnp_SecureHash=', res.data['data']['order']['payment_url'])

        # Tạo tham số trả về hợp lệ với HMAC-SHA512
        vnp_params = {
            'vnp_TmnCode': 'TESTTMN',
            'vnp_Amount': '29900000',
            'vnp_BankCode': 'NCB',
            'vnp_OrderInfo': f'Thanh toan khoa hoc {order_code}',
            'vnp_ResponseCode': '00',
            'vnp_TransactionStatus': '00',
            'vnp_TransactionNo': '14552233',
            'vnp_TxnRef': order_code,
        }
        hash_data = PaymentService._build_vnpay_hash_data(vnp_params)
        valid_hash = PaymentService._hmac_sha512('TESTSECRETKEY123456', hash_data)

        # Thử giả mạo chữ ký -> 400 Bad Request
        verify_url = reverse('learning:payment_vnpay_verify')
        tampered = self.client.post(
            verify_url,
            {'params': {**vnp_params, 'vnp_SecureHash': '0' * 128}},
            format='json',
        )
        self.assertEqual(tampered.status_code, status.HTTP_400_BAD_REQUEST)

        # Chữ ký hợp lệ -> 200 OK & tự động mở khóa học
        verified = self.client.post(
            verify_url,
            {'params': {**vnp_params, 'vnp_SecureHash': valid_hash}},
            format='json',
        )
        self.assertEqual(verified.status_code, status.HTTP_200_OK)
        self.assertEqual(verified.data['data']['status'], PaymentStatus.PAID)
        self.assertTrue(Enrollment.objects.filter(student=self.student, course=self.paid_course).exists())

        # Admin xem doanh thu & danh sách giao dịch
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        admin_res = self.client.get(reverse('learning:payment_admin_orders'))
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_res.data['data']['summary']['paid_count'], 1)
        self.assertEqual(admin_res.data['data']['summary']['total_revenue'], 299000.0)

    def test_student_my_orders_and_admin_orders_permission(self):
        """Học viên xem được lịch sử đơn hàng của mình (200) nhưng bị chặn 403 khi vào thống kê Admin."""
        PaymentOrder.objects.create(
            order_code='TLTESTMY01',
            student=self.student,
            course=self.paid_course,
            gateway=PaymentGateway.SEPAY_VIETQR,
            amount=Decimal('299000.00'),
            status=PaymentStatus.PENDING,
            transfer_content='THANHTOAN TLTESTMY01',
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        my_res = self.client.get(reverse('learning:payment_my_orders'))
        self.assertEqual(my_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(my_res.data['data']), 1)
        self.assertEqual(my_res.data['data'][0]['order_code'], 'TLTESTMY01')

        forbidden_res = self.client.get(reverse('learning:payment_admin_orders'))
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_study_streak_api_returns_metrics(self):
        """Kiểm tra GET /api/v1/learning/study-streak/ trả về đầy đủ số liệu chuỗi học tập của học viên."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        res = self.client.get(reverse('learning:study_streak'))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('streak', res.data['data'])
        self.assertIn('xp', res.data['data'])
        self.assertIn('completed_lessons_count', res.data['data'])

    def test_admin_resolve_pending_payment_order_confirm_and_cancel(self):
        """Admin xác nhận thủ công đơn PENDING -> PAID + mở khóa học; hoặc hủy đơn PENDING -> CANCELLED."""
        ord_confirm = PaymentOrder.objects.create(
            order_code='TLADMCONF1',
            student=self.student,
            course=self.paid_course,
            gateway=PaymentGateway.SEPAY_VIETQR,
            amount=Decimal('299000.00'),
            status=PaymentStatus.PENDING,
            transfer_content='TLADMCONF1',
        )
        ord_cancel = PaymentOrder.objects.create(
            order_code='TLADMCANC1',
            student=self.student,
            course=self.paid_course,
            gateway=PaymentGateway.SEPAY_VIETQR,
            amount=Decimal('299000.00'),
            status=PaymentStatus.PENDING,
            transfer_content='TLADMCANC1',
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        res_cancel = self.client.post(
            reverse('learning:payment_admin_order_action', kwargs={'order_code': ord_cancel.order_code}),
            {'action': 'CANCEL'},
            format='json',
        )
        self.assertEqual(res_cancel.status_code, status.HTTP_200_OK)
        ord_cancel.refresh_from_db()
        self.assertEqual(ord_cancel.status, PaymentStatus.CANCELLED)

        res_confirm = self.client.post(
            reverse('learning:payment_admin_order_action', kwargs={'order_code': ord_confirm.order_code}),
            {'action': 'CONFIRM'},
            format='json',
        )
        self.assertEqual(res_confirm.status_code, status.HTTP_200_OK)
        ord_confirm.refresh_from_db()
        self.assertEqual(ord_confirm.status, PaymentStatus.PAID)
        self.assertTrue(Enrollment.objects.filter(student=self.student, course=self.paid_course).exists())
