from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from django.db.models import Sum

from common.responses import success_response, error_response
from common.pagination import StandardResultsSetPagination
from common.permissions import IsAdminUserRole
from .models import PaymentOrder, PaymentStatus
from .serializers import (
    EnrollmentListSerializer,
    EnrollmentDetailSerializer,
    TrackLessonProgressSerializer,
    LessonProgressSimpleSerializer,
    CompleteLessonResponseSerializer,
    CertificateDetailSerializer,
    CreatePaymentOrderSerializer,
    PaymentOrderSerializer,
)
from .services import EnrollmentService, ProgressService, CertificateService, StudyStreakService
from .payment_services import PaymentService
from .schemas import (
    enroll_course_schema,
    my_enrollments_schema,
    my_enrollment_detail_schema,
    track_video_progress_schema,
    complete_lesson_schema,
    my_certificates_schema,
    verify_certificate_schema
)


# ==================== ENROLLMENT VIEWS ====================

class EnrollCourseAPIView(APIView):
    """
    API Endpoint cho phép học viên ghi danh vào một khóa học.
    """
    permission_classes = [IsAuthenticated]

    @enroll_course_schema
    def post(self, request, course_id):
        success, message, enrollment = EnrollmentService.enroll_course(
            student=request.user,
            course_id=str(course_id)
        )

        if not success:
            return error_response(
                message=message,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        return success_response(
            data=EnrollmentDetailSerializer(enrollment).data,
            message=message,
            status_code=status.HTTP_201_CREATED
        )


class MyEnrollmentsAPIView(APIView):
    """
    API Endpoint lấy danh sách các khóa học mà học viên đã ghi danh (My Courses).
    """
    permission_classes = [IsAuthenticated]

    @my_enrollments_schema
    def get(self, request):
        filters = {
            'status': request.query_params.get('status'),
            'search': request.query_params.get('search'),
        }

        enrollments = EnrollmentService.list_student_enrollments(
            student=request.user,
            filters=filters
        )

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(enrollments, request)
        serializer = EnrollmentListSerializer(page, many=True)

        return paginator.get_paginated_response(serializer.data)


class MyEnrollmentDetailAPIView(APIView):
    """
    API Endpoint xem chi tiết tiến độ học tập của một khóa học đã ghi danh.
    """
    permission_classes = [IsAuthenticated]

    @my_enrollment_detail_schema
    def get(self, request, course_identifier):
        enrollment = EnrollmentService.get_student_enrollment_detail(
            student=request.user,
            course_identifier=str(course_identifier)
        )

        if not enrollment:
            return error_response(
                message="Bạn chưa ghi danh vào khóa học này hoặc khóa học không tồn tại.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        return success_response(
            data=EnrollmentDetailSerializer(enrollment).data,
            message="Lấy chi tiết tiến độ học tập thành công!",
            status_code=status.HTTP_200_OK
        )


# ==================== PROGRESS & CERTIFICATE VIEWS ====================

class TrackLessonProgressAPIView(APIView):
    """
    API Endpoint lưu vị trí giây dừng của video bài học (Resume Playback).
    """
    permission_classes = [IsAuthenticated]

    @track_video_progress_schema
    def post(self, request, lesson_id):
        serializer = TrackLessonProgressSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu thời lượng video không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        success, message, progress = ProgressService.track_video_progress(
            student=request.user,
            lesson_id=str(lesson_id),
            last_watched_second=serializer.validated_data['last_watched_second']
        )

        if not success:
            return error_response(
                message=message,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        return success_response(
            data=LessonProgressSimpleSerializer(progress).data,
            message=message,
            status_code=status.HTTP_200_OK
        )


class CompleteLessonAPIView(APIView):
    """
    API Endpoint đánh dấu hoàn thành bài học, tự động tính lại % tiến độ và cấp chứng chỉ nếu đạt 100%.
    """
    permission_classes = [IsAuthenticated]

    @complete_lesson_schema
    def post(self, request, lesson_id):
        success, message, progress, enrollment, certificate = ProgressService.complete_lesson(
            student=request.user,
            lesson_id=str(lesson_id)
        )

        if not success:
            return error_response(
                message=message,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        response_data = {
            'lesson_progress': LessonProgressSimpleSerializer(progress).data,
            'progress_percent': enrollment.progress_percent,
            'is_course_completed': bool(enrollment.progress_percent >= 100.0),
            'certificate': CertificateDetailSerializer(certificate).data if certificate else None
        }

        return success_response(
            data=response_data,
            message=message,
            status_code=status.HTTP_200_OK
        )


class MyCertificatesAPIView(APIView):
    """
    API Endpoint lấy danh sách chứng chỉ mà học viên đã đạt được.
    """
    permission_classes = [IsAuthenticated]

    @my_certificates_schema
    def get(self, request):
        certificates = CertificateService.list_student_certificates(student=request.user)
        serializer = CertificateDetailSerializer(certificates, many=True)

        return success_response(
            data=serializer.data,
            message="Lấy danh sách chứng chỉ thành công!",
            status_code=status.HTTP_200_OK
        )


class CertificateVerificationAPIView(APIView):
    """
    API Endpoint công khai để Tra cứu & Xác thực Chứng chỉ số theo mã certificate_code.
    """
    permission_classes = [AllowAny]

    @verify_certificate_schema
    def get(self, request, certificate_code):
        certificate = CertificateService.get_certificate_by_code(certificate_code=certificate_code)

        if not certificate:
            return error_response(
                message=f"Mã chứng chỉ '{certificate_code}' không tồn tại trong cơ sở dữ liệu hệ thống hoặc chưa từng được cấp!",
                status_code=status.HTTP_404_NOT_FOUND
            )

        return success_response(
            data=CertificateDetailSerializer(certificate).data,
            message="Chứng chỉ hợp lệ!",
            status_code=status.HTTP_200_OK
        )


class StudyStreakAPIView(APIView):
    """
    API Endpoint lấy dữ liệu chuỗi ngày học liên tục (Daily Study Streak) thực tế.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        streak_data = StudyStreakService.get_user_streak(student=request.user)
        return success_response(
            data=streak_data,
            message="Lấy thông tin chuỗi ngày học thành công!",
            status_code=status.HTTP_200_OK
        )


# ==================== AUTOMATED PAYMENT GATEWAY & WEBHOOK VIEWS ====================

def _get_client_ip(request) -> str:
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    if xff:
        return xff.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR') or '127.0.0.1'


class CreatePaymentOrderAPIView(APIView):
    """
    Khởi tạo đơn hàng thanh toán tự động 100% (VNPay Sandbox hoặc VietQR SePay Webhook).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = CreatePaymentOrderSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu khởi tạo đơn thanh toán không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        ok, msg, payload = PaymentService.create_order(
            student=request.user,
            course_id=str(serializer.validated_data['course_id']),
            gateway=serializer.validated_data['gateway'],
            client_ip=_get_client_ip(request),
            return_url=serializer.validated_data.get('return_url', ''),
        )
        if not ok or not payload:
            return error_response(message=msg, status_code=status.HTTP_400_BAD_REQUEST)

        order = payload['order']
        return success_response(
            data={
                'order': PaymentOrderSerializer(order).data,
                'qr_url': payload['qr_url'],
                'bank_config': payload['bank_config'],
                'gateway_config': payload['gateway_config'],
            },
            message=msg,
            status_code=status.HTTP_201_CREATED
        )


class PaymentOrderStatusAPIView(APIView):
    """
    Kiểm tra trạng thái giao dịch (Polling tự động mỗi 3s khi chờ Webhook ngân hàng).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, order_code):
        order = PaymentOrder.objects.select_related('student', 'course', 'enrollment').filter(
            order_code=order_code
        ).first()
        if not order:
            return error_response(message="Không tìm thấy đơn thanh toán.", status_code=status.HTTP_404_NOT_FOUND)

        if order.student_id != request.user.id and request.user.role != 'ADMIN':
            return error_response(message="Bạn không có quyền xem đơn thanh toán này.", status_code=status.HTTP_403_FORBIDDEN)

        return success_response(
            data=PaymentOrderSerializer(order).data,
            message="Lấy trạng thái đơn hàng thành công!",
            status_code=status.HTTP_200_OK
        )


class VNPayVerifyReturnAPIView(APIView):
    """
    Xác thực chữ ký HMAC-SHA512 và kết quả VNPay Sandbox khi cổng chuyển hướng về Frontend Return URL.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        params = request.data.get('params') if isinstance(request.data.get('params'), dict) else request.data
        ok, msg, order, _ = PaymentService.verify_vnpay_params(
            params=params,
            is_ipn=False,
            expected_student=request.user,
        )
        order_data = PaymentOrderSerializer(order).data if order else None
        if not ok:
            return error_response(
                message=msg,
                errors={'order': order_data} if order_data else None,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        return success_response(
            data=order_data,
            message=msg,
            status_code=status.HTTP_200_OK
        )


class VNPayIPNWebhookAPIView(APIView):
    """
    Endpoint IPN Webhook chính thức cho VNPay Server-to-Server (GET /api/v1/learning/payments/vnpay-ipn/).
    Trả về định dạng chuẩn RspCode / Message theo đặc tả VNPay.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        ok, msg, _, rsp_code = PaymentService.verify_vnpay_params(
            params=request.query_params.dict(),
            is_ipn=True,
            expected_student=None,
        )
        if rsp_code == '00' and ok:
            return Response({'RspCode': '00', 'Message': 'Confirm Success'}, status=status.HTTP_200_OK)
        if rsp_code == '02':
            return Response({'RspCode': '02', 'Message': 'Order already confirmed'}, status=status.HTTP_200_OK)
        if rsp_code == '01':
            return Response({'RspCode': '01', 'Message': 'Order not found'}, status=status.HTTP_200_OK)
        if rsp_code == '04':
            return Response({'RspCode': '04', 'Message': 'Invalid amount'}, status=status.HTTP_200_OK)
        if rsp_code == '97':
            return Response({'RspCode': '97', 'Message': 'Invalid signature'}, status=status.HTTP_200_OK)
        return Response({'RspCode': rsp_code or '99', 'Message': msg}, status=status.HTTP_200_OK)


class SePayWebhookAPIView(APIView):
    """
    Webhook chính thức nhận thông báo biến động số dư tự động từ SePay (POST).
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        ok, msg, order = PaymentService.process_sepay_webhook(
            payload=request.data if isinstance(request.data, dict) else {},
            auth_header=auth_header,
        )
        if not ok:
            return Response({'success': False, 'message': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                'success': True,
                'message': msg,
                'order_code': order.order_code if order else None,
            },
            status=status.HTTP_200_OK
        )


class PayOSWebhookAPIView(APIView):
    """
    Webhook chính thức nhận thông báo giao dịch tự động từ PayOS (POST).
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        ok, msg, order = PaymentService.process_payos_webhook(
            payload=request.data if isinstance(request.data, dict) else {},
        )
        if not ok:
            return Response({'error': -1, 'message': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                'error': 0,
                'message': msg,
                'order_code': order.order_code if order else None,
            },
            status=status.HTTP_200_OK
        )


class SimulatePaymentAPIView(APIView):
    """
    Endpoint mô phỏng Webhook / Cổng VNPay Sandbox dành riêng cho chạy thử trên Localhost Demo.
    Chỉ hoạt động khi ALLOW_PAYMENT_SIMULATOR=True.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, order_code):
        outcome = str(request.data.get('outcome') or 'PAID').upper().strip()
        return_url = str(request.data.get('return_url') or '').strip()

        ok, msg, result = PaymentService.simulate_payment_completion(
            order_code=order_code,
            student=request.user,
            outcome=outcome,
            return_url=return_url,
        )
        if not ok:
            return error_response(message=msg, status_code=status.HTTP_400_BAD_REQUEST)

        order = result.get('order')
        return success_response(
            data={
                'order': PaymentOrderSerializer(order).data if order else None,
                'redirect_url': result.get('redirect_url'),
            },
            message=msg,
            status_code=status.HTTP_200_OK
        )


class MyPaymentOrdersAPIView(APIView):
    """
    Danh sách lịch sử giao dịch thanh toán của học viên hiện tại.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        orders = PaymentOrder.objects.filter(student=request.user).select_related(
            'course', 'enrollment'
        ).order_by('-created_at')
        return success_response(
            data=PaymentOrderSerializer(orders, many=True).data,
            message="Lấy lịch sử thanh toán thành công!",
            status_code=status.HTTP_200_OK
        )


class AdminPaymentOrdersAPIView(APIView):
    """
    Quản trị viên xem toàn bộ giao dịch thanh toán qua cổng tự động & thống kê doanh thu thực tế.
    """
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        status_filter = (request.query_params.get('status') or '').upper().strip()
        gateway_filter = (request.query_params.get('gateway') or '').upper().strip()
        search_q = (request.query_params.get('search') or '').strip()

        queryset = PaymentOrder.objects.select_related('student', 'course', 'enrollment').all().order_by('-created_at')

        if status_filter and status_filter != 'ALL':
            queryset = queryset.filter(status=status_filter)
        if gateway_filter and gateway_filter != 'ALL':
            queryset = queryset.filter(gateway=gateway_filter)
        if search_q:
            from django.db.models import Q
            queryset = queryset.filter(
                Q(order_code__icontains=search_q) |
                Q(student__full_name__icontains=search_q) |
                Q(student__email__icontains=search_q) |
                Q(course__title__icontains=search_q) |
                Q(gateway_transaction_id__icontains=search_q)
            )

        all_orders = PaymentOrder.objects.all()
        paid_qs = all_orders.filter(status=PaymentStatus.PAID)
        total_revenue = paid_qs.aggregate(total=Sum('amount'))['total'] or 0

        summary = {
            'total_orders': all_orders.count(),
            'paid_count': paid_qs.count(),
            'pending_count': all_orders.filter(status=PaymentStatus.PENDING).count(),
            'failed_count': all_orders.filter(status__in=[PaymentStatus.FAILED, PaymentStatus.CANCELLED, PaymentStatus.EXPIRED]).count(),
            'total_revenue': float(total_revenue),
        }

        return success_response(
            data={
                'summary': summary,
                'orders': PaymentOrderSerializer(queryset[:200], many=True).data,
            },
            message="Lấy thống kê giao dịch thanh toán thành công!",
            status_code=status.HTTP_200_OK
        )


class AdminPaymentOrderActionAPIView(APIView):
    """
    Quản trị viên xử lý đối soát thủ công các đơn thanh toán Đang chờ (PENDING):
    - action='CONFIRM': Xác nhận đã nhận tiền & tự động mở khóa học cho học viên.
    - action='CANCEL': Hủy đơn hàng chờ thanh toán.
    """
    permission_classes = [IsAdminUserRole]

    def post(self, request, order_code):
        action_val = str(request.data.get('action') or '').upper().strip()
        ok, msg, order = PaymentService.admin_resolve_order(
            order_code=order_code,
            action=action_val,
            admin_user=request.user,
        )
        if not ok:
            return error_response(message=msg, status_code=status.HTTP_400_BAD_REQUEST)

        return success_response(
            data=PaymentOrderSerializer(order).data if order else None,
            message=msg,
            status_code=status.HTTP_200_OK
        )

