from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import status
from rest_framework_simplejwt.views import TokenRefreshView

from common.responses import success_response, error_response
from common.permissions import IsAdminUserRole
from common.pagination import StandardResultsSetPagination
from .serializers import (
    RegisterSerializer,
    LoginSerializer,
    VerifyOTPSerializer,
    ResendOTPSerializer,
    ForgotPasswordRequestSerializer,
    ResetPasswordSerializer,
    UpdateProfileSerializer,
    ChangePasswordSerializer,
    UserResponseSerializer,
    AdminUserCreateSerializer,
    AdminUserUpdateSerializer,
    AdminResetPasswordSerializer
)
from .services import AuthFlowError, AuthService, OTPService, UserService
from .schemas import (
    register_schema,
    verify_otp_schema,
    resend_otp_schema,
    forgot_password_request_schema,
    forgot_password_verify_otp_schema,
    reset_password_schema,
    login_schema,
    token_refresh_schema,
    get_profile_schema,
    update_profile_schema,
    change_password_schema,
    admin_list_users_schema,
    admin_get_user_schema,
    admin_update_user_schema,
    admin_delete_user_schema
)


class RegisterAPIView(APIView):
    """
    API Endpoint đăng ký tài khoản mới và gửi mã OTP 6 chữ số về email để xác thực.
    """
    permission_classes = [AllowAny]

    @register_schema
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu đăng ký không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            _, otp_meta = AuthService.register_user(serializer.validated_data)
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        return success_response(
            data=otp_meta,
            message="Đăng ký thành công! Mã xác thực OTP 6 số đã được gửi đến email của bạn.",
            status_code=status.HTTP_201_CREATED
        )


class VerifyOTPAPIView(APIView):
    """
    API Endpoint xác thực mã OTP 6 chữ số sau khi đăng ký.
    Khi xác thực thành công sẽ kích hoạt tài khoản và cấp cặp JWT Token.
    """
    permission_classes = [AllowAny]

    @verify_otp_schema
    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Mã OTP phải gồm đúng 6 chữ số.",
                errors={
                    'error_code': 'INVALID_OTP_FORMAT',
                    **serializer.errors,
                },
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = OTPService.verify_otp(
                email=serializer.validated_data['email'],
                otp_code=serializer.validated_data['otp_code'],
            )
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        tokens = AuthService.generate_tokens_for_user(user)
        user_data = UserResponseSerializer(user).data
        return success_response(
            data={
                'user': user_data,
                'tokens': tokens
            },
            message="Xác thực email thành công! Chào mừng bạn đến với E-Learning AI.",
            status_code=status.HTTP_200_OK
        )


class ResendOTPAPIView(APIView):
    """
    API Endpoint gửi lại mã OTP 6 chữ số đến email chưa xác thực (có giới hạn cooldown & rate limit).
    """
    permission_classes = [AllowAny]

    @resend_otp_schema
    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Địa chỉ email không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            otp_meta = OTPService.resend_otp(email=serializer.validated_data['email'])
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        return success_response(
            data=otp_meta,
            message="Đã gửi lại mã OTP 6 số mới đến email của bạn.",
            status_code=status.HTTP_200_OK
        )


class ForgotPasswordRequestAPIView(APIView):
    """
    Bước 1 Quên mật khẩu: nhận email và gửi mã OTP 6 số qua Gmail (cũng dùng để gửi lại mã).
    """
    permission_classes = [AllowAny]

    @forgot_password_request_schema
    def post(self, request):
        serializer = ForgotPasswordRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Địa chỉ email không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            otp_meta = OTPService.request_password_reset_otp(
                email=serializer.validated_data['email']
            )
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        return success_response(
            data=otp_meta,
            message="Nếu địa chỉ email tồn tại trong hệ thống, mã OTP 6 số đặt lại mật khẩu đã được gửi về hộp thư của bạn.",
            status_code=status.HTTP_200_OK
        )


class ForgotPasswordVerifyOTPAPIView(APIView):
    """
    Bước 2 Quên mật khẩu: xác thực mã OTP 6 số và cấp reset_token dùng 1 lần.
    """
    permission_classes = [AllowAny]

    @forgot_password_verify_otp_schema
    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Mã OTP phải gồm đúng 6 chữ số.",
                errors={
                    'error_code': 'INVALID_OTP_FORMAT',
                    **serializer.errors,
                },
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            reset_data = OTPService.verify_password_reset_otp(
                email=serializer.validated_data['email'],
                otp_code=serializer.validated_data['otp_code'],
            )
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        return success_response(
            data=reset_data,
            message="Xác thực mã OTP thành công! Vui lòng thiết lập mật khẩu mới.",
            status_code=status.HTTP_200_OK
        )


class ResetPasswordAPIView(APIView):
    """
    Bước 3 Quên mật khẩu: đặt lại mật khẩu mới bằng reset_token hợp lệ.
    """
    permission_classes = [AllowAny]

    @reset_password_schema
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Mật khẩu mới không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            OTPService.reset_password_with_token(
                reset_token=serializer.validated_data['reset_token'],
                new_password=serializer.validated_data['new_password'],
            )
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        return success_response(
            data=None,
            message="Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.",
            status_code=status.HTTP_200_OK
        )


class LoginAPIView(APIView):
    """
    API Endpoint đăng nhập hệ thống bằng Email và Mật khẩu.
    """
    permission_classes = [AllowAny]

    @login_schema
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Vui lòng nhập đầy đủ email và mật khẩu hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        try:
            user = AuthService.authenticate_user(
                email=serializer.validated_data['email'],
                password=serializer.validated_data['password'],
            )
        except AuthFlowError as exc:
            return error_response(
                message=exc.message,
                errors=exc.to_errors_payload(),
                status_code=exc.status_code
            )

        user, tokens = AuthService.login_user(user)

        user_data = UserResponseSerializer(user).data
        return success_response(
            data={
                'user': user_data,
                'tokens': tokens
            },
            message="Đăng nhập thành công!",
            status_code=status.HTTP_200_OK
        )


class CustomTokenRefreshView(TokenRefreshView):
    """
    API Endpoint cấp lại Access Token mới từ Refresh Token.
    """
    @token_refresh_schema
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            return success_response(
                data=response.data,
                message="Làm mới token thành công!",
                status_code=status.HTTP_200_OK
            )
        return error_response(
            message="Token không hợp lệ hoặc đã hết hạn.",
            errors=response.data,
            status_code=response.status_code
        )


class UserProfileView(APIView):
    """
    API Endpoint xem và cập nhật hồ sơ cá nhân của người dùng đang đăng nhập.
    """
    permission_classes = [IsAuthenticated]

    @get_profile_schema
    def get(self, request):
        user_data = UserResponseSerializer(request.user).data
        return success_response(
            data=user_data,
            message="Lấy thông tin hồ sơ thành công!",
            status_code=status.HTTP_200_OK
        )

    @update_profile_schema
    def patch(self, request):
        serializer = UpdateProfileSerializer(
            instance=request.user,
            data=request.data,
            partial=True
        )
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu cập nhật hồ sơ không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        updated_user = AuthService.update_profile(request.user, serializer.validated_data)
        user_data = UserResponseSerializer(updated_user).data

        return success_response(
            data=user_data,
            message="Cập nhật hồ sơ cá nhân thành công!",
            status_code=status.HTTP_200_OK
        )


class ChangePasswordView(APIView):
    """
    API Endpoint đổi mật khẩu cho người dùng đã đăng nhập.
    """
    permission_classes = [IsAuthenticated]

    @change_password_schema
    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data,
            context={'request': request}
        )
        if not serializer.is_valid():
            return error_response(
                message="Đổi mật khẩu thất bại.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        new_password = serializer.validated_data['new_password']
        AuthService.change_password(request.user, new_password)

        return success_response(
            data=None,
            message="Đổi mật khẩu thành công! Vui lòng sử dụng mật khẩu mới cho lần đăng nhập tiếp theo.",
            status_code=status.HTTP_200_OK
        )


# ==================== ADMIN USER MANAGEMENT VIEWS ====================

class AdminUserListAPIView(APIView):
    """
    API Endpoint dành cho Quản trị viên (Admin) xem danh sách tất cả tài khoản.
    """
    permission_classes = [IsAdminUserRole]

    @admin_list_users_schema
    def get(self, request):
        filters = {
            'role': request.query_params.get('role'),
            'level': request.query_params.get('level'),
            'is_active': request.query_params.get('is_active'),
            'search': request.query_params.get('search'),
            'ordering': request.query_params.get('ordering'),
        }

        users = UserService.list_users(filters=filters)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(users, request)
        serializer = UserResponseSerializer(page, many=True)

        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        serializer = AdminUserCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu tạo tài khoản không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )
        user = UserService.admin_create_user(serializer.validated_data)
        return success_response(
            data=UserResponseSerializer(user).data,
            message=f"Tạo tài khoản người dùng {user.email} với vai trò {user.get_role_display()} thành công!",
            status_code=status.HTTP_201_CREATED
        )


class AdminUserDetailAPIView(APIView):
    """
    API Endpoint dành cho Quản trị viên (Admin) xem chi tiết hoặc cập nhật vai trò, trạng thái khóa của tài khoản.
    """
    permission_classes = [IsAdminUserRole]

    @admin_get_user_schema
    def get(self, request, user_id):
        target_user = UserService.get_user_by_id(user_id)
        if not target_user:
            return error_response(
                message="Không tìm thấy tài khoản người dùng yêu cầu.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        return success_response(
            data=UserResponseSerializer(target_user).data,
            message="Lấy thông tin tài khoản thành công!",
            status_code=status.HTTP_200_OK
        )

    @admin_update_user_schema
    def patch(self, request, user_id):
        target_user = UserService.get_user_by_id(user_id)
        if not target_user:
            return error_response(
                message="Không tìm thấy tài khoản người dùng để cập nhật.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        serializer = AdminUserUpdateSerializer(
            instance=target_user,
            data=request.data,
            partial=True,
            context={'current_admin': request.user}
        )
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu cập nhật tài khoản không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        updated_user = UserService.admin_update_user(target_user, serializer.validated_data)

        return success_response(
            data=UserResponseSerializer(updated_user).data,
            message="Cập nhật tài khoản người dùng thành công!",
            status_code=status.HTTP_200_OK
        )

    @admin_delete_user_schema
    def delete(self, request, user_id):
        target_user = UserService.get_user_by_id(user_id)
        if not target_user:
            return error_response(
                message="Không tìm thấy tài khoản người dùng để xóa.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        if str(target_user.id) == str(request.user.id):
            return error_response(
                message="Quản trị viên không thể tự xóa tài khoản của chính mình.",
                status_code=status.HTTP_400_BAD_REQUEST
            )

        UserService.admin_delete_user(target_user)

        return success_response(
            data=None,
            message=f"Đã xóa vĩnh viễn tài khoản {target_user.email} thành công!",
            status_code=status.HTTP_200_OK
        )


class AdminUserResetPasswordAPIView(APIView):
    """
    API Endpoint dành cho Quản trị viên (Admin) đặt lại mật khẩu mới cho tài khoản Giảng viên / Người dùng
    trong trường hợp quên mật khẩu.
    """
    permission_classes = [IsAdminUserRole]

    def post(self, request, user_id):
        target_user = UserService.get_user_by_id(user_id)
        if not target_user:
            return error_response(
                message="Không tìm thấy tài khoản người dùng yêu cầu.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        serializer = AdminResetPasswordSerializer(
            data=request.data,
            context={'target_user': target_user}
        )
        if not serializer.is_valid():
            return error_response(
                message="Mật khẩu mới không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        UserService.admin_reset_password(
            target_user=target_user,
            new_password=serializer.validated_data['new_password']
        )

        return success_response(
            data=UserResponseSerializer(target_user).data,
            message=f"Đã đặt lại mật khẩu mới cho tài khoản {target_user.email} thành công!",
            status_code=status.HTTP_200_OK
        )
