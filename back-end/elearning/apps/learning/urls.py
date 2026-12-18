from django.urls import path
from .views import (
    EnrollCourseAPIView,
    MyEnrollmentsAPIView,
    MyEnrollmentDetailAPIView,
    TrackLessonProgressAPIView,
    CompleteLessonAPIView,
    MyCertificatesAPIView,
    CertificateVerificationAPIView,
    StudyStreakAPIView,
    CreatePaymentOrderAPIView,
    PaymentOrderStatusAPIView,
    VNPayVerifyReturnAPIView,
    VNPayIPNWebhookAPIView,
    SePayWebhookAPIView,
    PayOSWebhookAPIView,
    SimulatePaymentAPIView,
    MyPaymentOrdersAPIView,
    AdminPaymentOrdersAPIView,
    AdminPaymentOrderActionAPIView,
)

app_name = 'learning'

urlpatterns = [
    # 1. Ghi danh khóa học (Enrollment)
    path('enroll/<uuid:course_id>/', EnrollCourseAPIView.as_view(), name='enroll_course'),

    # 2. Khóa học của tôi (My Courses & Progress)
    path('my-courses/', MyEnrollmentsAPIView.as_view(), name='my_courses'),
    path('my-courses/<str:course_identifier>/', MyEnrollmentDetailAPIView.as_view(), name='my_course_detail'),

    # 3. Theo dõi & Hoàn thành bài học (Lesson Progress)
    path('lessons/<uuid:lesson_id>/track-progress/', TrackLessonProgressAPIView.as_view(), name='track_lesson_progress'),
    path('lessons/<uuid:lesson_id>/complete/', CompleteLessonAPIView.as_view(), name='complete_lesson'),

    # 4. Chứng chỉ (Certificates)
    path('certificates/', MyCertificatesAPIView.as_view(), name='my_certificates'),
    path('certificates/<str:certificate_code>/', CertificateVerificationAPIView.as_view(), name='verify_certificate'),

    # 5. Chuỗi ngày học liên tục thực tế (Daily Study Streak)
    path('study-streak/', StudyStreakAPIView.as_view(), name='study_streak'),

    # 6. Thanh toán tự động 100% qua Cổng thanh toán & Webhook (VNPay Sandbox / SePay / PayOS)
    path('payments/create/', CreatePaymentOrderAPIView.as_view(), name='payment_create'),
    path('payments/my-orders/', MyPaymentOrdersAPIView.as_view(), name='payment_my_orders'),
    path('payments/admin-orders/', AdminPaymentOrdersAPIView.as_view(), name='payment_admin_orders'),
    path('payments/admin-orders/<str:order_code>/action/', AdminPaymentOrderActionAPIView.as_view(), name='payment_admin_order_action'),
    path('payments/vnpay-verify/', VNPayVerifyReturnAPIView.as_view(), name='payment_vnpay_verify'),
    path('payments/vnpay-ipn/', VNPayIPNWebhookAPIView.as_view(), name='payment_vnpay_ipn'),
    path('payments/webhook/sepay/', SePayWebhookAPIView.as_view(), name='payment_webhook_sepay'),
    path('payments/webhook/payos/', PayOSWebhookAPIView.as_view(), name='payment_webhook_payos'),
    path('payments/<str:order_code>/status/', PaymentOrderStatusAPIView.as_view(), name='payment_order_status'),
    path('payments/<str:order_code>/simulate/', SimulatePaymentAPIView.as_view(), name='payment_simulate'),
]
