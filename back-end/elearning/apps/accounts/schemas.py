from drf_spectacular.utils import extend_schema, OpenApiResponse, OpenApiParameter
from drf_spectacular.types import OpenApiTypes
from .serializers import (
    RegisterSerializer,
    LoginSerializer,
    VerifyOTPSerializer,
    ResendOTPSerializer,
    ForgotPasswordRequestSerializer,
    ResetPasswordSerializer,
    UpdateProfileSerializer,
    ChangePasswordSerializer,
    AuthResponseSerializer,
    RegisterPendingResponseSerializer,
    ResetPasswordVerifyResponseSerializer,
    UserResponseSerializer,
    TokenResponseSerializer,
    AdminUserUpdateSerializer
)

# Schema Đăng ký
register_schema = extend_schema(
    tags=['Authentication'],
    summary='Đăng ký tài khoản mới và gửi mã OTP 6 số',
    description='Đăng ký tài khoản Học viên (STUDENT) ở trạng thái chờ xác thực và gửi mã OTP 6 chữ số về email.',
    request=RegisterSerializer,
    responses={
        201: OpenApiResponse(description='Đăng ký thành công, đã gửi OTP', response=RegisterPendingResponseSerializer),
        400: OpenApiResponse(description='Dữ liệu không hợp lệ hoặc Email đã được đăng ký'),
        429: OpenApiResponse(description='Yêu cầu gửi OTP quá nhanh'),
        503: OpenApiResponse(description='Lỗi hệ thống gửi email')
    }
)

# Schema Xác thực OTP
verify_otp_schema = extend_schema(
    tags=['Authentication'],
    summary='Xác thực mã OTP 6 chữ số',
    description='Xác thực mã OTP đã gửi về email sau khi đăng ký. Thành công sẽ kích hoạt tài khoản và trả về JWT Tokens.',
    request=VerifyOTPSerializer,
    responses={
        200: OpenApiResponse(description='Xác thực OTP thành công', response=AuthResponseSerializer),
        400: OpenApiResponse(description='Mã OTP sai, sai định dạng hoặc đã hết hạn'),
        429: OpenApiResponse(description='Nhập sai mã OTP vượt quá số lần cho phép')
    }
)

# Schema Gửi lại OTP
resend_otp_schema = extend_schema(
    tags=['Authentication'],
    summary='Gửi lại mã OTP 6 chữ số',
    description='Gửi lại mã OTP mới về email chưa xác thực (cooldown 60 giây, tối đa 5 lần/giờ).',
    request=ResendOTPSerializer,
    responses={
        200: OpenApiResponse(description='Gửi lại mã OTP thành công', response=RegisterPendingResponseSerializer),
        400: OpenApiResponse(description='Email không hợp lệ hoặc đã xác thực trước đó'),
        429: OpenApiResponse(description='Chưa hết thời gian chờ hoặc vượt giới hạn gửi lại'),
        503: OpenApiResponse(description='Lỗi hệ thống gửi email')
    }
)

# Schema Quên mật khẩu - Bước 1: Yêu cầu gửi OTP
forgot_password_request_schema = extend_schema(
    tags=['Authentication'],
    summary='Quên mật khẩu - Gửi mã OTP 6 số về Gmail',
    description='Gửi mã OTP 6 chữ số (hiệu lực 5 phút) về email để đặt lại mật khẩu. Có cooldown 60 giây và chống dò email.',
    request=ForgotPasswordRequestSerializer,
    responses={
        200: OpenApiResponse(description='Yêu cầu đã được tiếp nhận'),
        400: OpenApiResponse(description='Định dạng email không hợp lệ'),
        429: OpenApiResponse(description='Yêu cầu gửi OTP quá nhanh hoặc vượt giới hạn theo giờ'),
        503: OpenApiResponse(description='Lỗi hệ thống gửi email')
    }
)

# Schema Quên mật khẩu - Bước 2: Xác thực OTP
forgot_password_verify_otp_schema = extend_schema(
    tags=['Authentication'],
    summary='Quên mật khẩu - Xác thực mã OTP 6 số',
    description='Kiểm tra mã OTP đặt lại mật khẩu và trả về reset_token dùng 1 lần (hiệu lực 10 phút).',
    request=VerifyOTPSerializer,
    responses={
        200: OpenApiResponse(description='Xác thực OTP thành công', response=ResetPasswordVerifyResponseSerializer),
        400: OpenApiResponse(description='Mã OTP không đúng hoặc đã hết hạn'),
        429: OpenApiResponse(description='Nhập sai mã OTP vượt quá số lần cho phép')
    }
)

# Schema Quên mật khẩu - Bước 3: Đặt lại mật khẩu mới
reset_password_schema = extend_schema(
    tags=['Authentication'],
    summary='Quên mật khẩu - Đặt mật khẩu mới',
    description='Sử dụng reset_token sau khi xác thực OTP để đặt mật khẩu mới và tự động mở khóa tài khoản nếu đang bị khóa tạm thời.',
    request=ResetPasswordSerializer,
    responses={
        200: OpenApiResponse(description='Đặt lại mật khẩu thành công'),
        400: OpenApiResponse(description='Token không hợp lệ/hết hạn/đã dùng hoặc mật khẩu mới không hợp lệ')
    }
)

# Schema Đăng nhập
login_schema = extend_schema(
    tags=['Authentication'],
    summary='Đăng nhập tài khoản',
    description='Xác thực qua Email và Password. Có chống brute-force và kiểm tra xác thực email.',
    request=LoginSerializer,
    responses={
        200: OpenApiResponse(description='Đăng nhập thành công', response=AuthResponseSerializer),
        400: OpenApiResponse(description='Sai email hoặc mật khẩu'),
        403: OpenApiResponse(description='Email chưa xác thực OTP hoặc tài khoản bị Admin khóa'),
        429: OpenApiResponse(description='Tài khoản tạm khóa do nhập sai mật khẩu quá nhiều lần')
    }
)

# Schema Làm mới Token
token_refresh_schema = extend_schema(
    tags=['Authentication'],
    summary='Làm mới Access Token',
    description='Gửi Refresh Token còn hạn để nhận lại một Access Token mới mà không cần đăng nhập lại.',
    responses={
        200: OpenApiResponse(description='Cấp lại Access Token thành công', response=TokenResponseSerializer),
        401: OpenApiResponse(description='Refresh Token không hợp lệ hoặc đã hết hạn')
    }
)

# Schema Lấy thông tin cá nhân
get_profile_schema = extend_schema(
    tags=['User Profile'],
    summary='Xem thông tin cá nhân hiện tại',
    description='Yêu cầu Header Authorization: Bearer <access_token>. Trả về hồ sơ của user đang đăng nhập.',
    responses={
        200: OpenApiResponse(description='Lấy thông tin thành công', response=UserResponseSerializer),
        401: OpenApiResponse(description='Chưa xác thực hoặc token hết hạn')
    }
)

# Schema Cập nhật thông tin cá nhân
update_profile_schema = extend_schema(
    tags=['User Profile'],
    summary='Cập nhật thông tin cá nhân',
    description='Yêu cầu Bearer Token. Cho phép cập nhật họ tên, trình độ, avatar, số điện thoại, tiểu sử.',
    request=UpdateProfileSerializer,
    responses={
        200: OpenApiResponse(description='Cập nhật thành công', response=UserResponseSerializer),
        400: OpenApiResponse(description='Dữ liệu cập nhật không hợp lệ'),
        401: OpenApiResponse(description='Chưa xác thực')
    }
)

# Schema Đổi mật khẩu
change_password_schema = extend_schema(
    tags=['User Profile'],
    summary='Đổi mật khẩu',
    description='Yêu cầu Bearer Token. Yêu cầu nhập mật khẩu cũ, mật khẩu mới và xác nhận mật khẩu mới.',
    request=ChangePasswordSerializer,
    responses={
        200: OpenApiResponse(description='Đổi mật khẩu thành công'),
        400: OpenApiResponse(description='Sai mật khẩu cũ hoặc mật khẩu mới không hợp lệ'),
        401: OpenApiResponse(description='Chưa xác thực')
    }
)

# ==================== ADMIN USER MANAGEMENT SCHEMAS ====================

admin_list_users_schema = extend_schema(
    tags=['Admin - User Management'],
    summary='Lấy danh sách tất cả tài khoản người dùng (Admin only)',
    description='Yêu cầu quyền Quản trị viên (ADMIN). Hỗ trợ phân trang, lọc theo vai trò (STUDENT/TEACHER/ADMIN), trạng thái hoạt động, trình độ và tìm kiếm.',
    parameters=[
        OpenApiParameter(name='role', type=OpenApiTypes.STR, location=OpenApiParameter.QUERY, description='Lọc theo vai trò: STUDENT, TEACHER, ADMIN'),
        OpenApiParameter(name='level', type=OpenApiTypes.STR, location=OpenApiParameter.QUERY, description='Lọc theo trình độ: A1, A2, B1, B2, C1, C2'),
        OpenApiParameter(name='is_active', type=OpenApiTypes.BOOL, location=OpenApiParameter.QUERY, description='Lọc theo trạng thái tài khoản (true/false)'),
        OpenApiParameter(name='search', type=OpenApiTypes.STR, location=OpenApiParameter.QUERY, description='Tìm kiếm theo email, họ tên hoặc số điện thoại'),
        OpenApiParameter(name='ordering', type=OpenApiTypes.STR, location=OpenApiParameter.QUERY, description='Sắp xếp: created_at, -created_at, email, full_name'),
    ],
    responses={
        200: OpenApiResponse(description='Lấy danh sách người dùng thành công', response=UserResponseSerializer(many=True)),
        403: OpenApiResponse(description='Không có quyền thực hiện (Yêu cầu role ADMIN)')
    }
)

admin_get_user_schema = extend_schema(
    tags=['Admin - User Management'],
    summary='Xem chi tiết một tài khoản người dùng bất kỳ (Admin only)',
    description='Yêu cầu quyền Quản trị viên (ADMIN). Tìm kiếm theo ID người dùng (UUID).',
    responses={
        200: OpenApiResponse(description='Lấy chi tiết thành công', response=UserResponseSerializer),
        403: OpenApiResponse(description='Không có quyền thực hiện'),
        404: OpenApiResponse(description='Không tìm thấy người dùng')
    }
)

admin_update_user_schema = extend_schema(
    tags=['Admin - User Management'],
    summary='Cập nhật vai trò, trạng thái khóa tài khoản của người dùng (Admin only)',
    description='Yêu cầu quyền Quản trị viên (ADMIN). Cho phép đổi vai trò (STUDENT/TEACHER/ADMIN), khóa/mở tài khoản (`is_active=False/True`).',
    request=AdminUserUpdateSerializer,
    responses={
        200: OpenApiResponse(description='Cập nhật tài khoản thành công', response=UserResponseSerializer),
        400: OpenApiResponse(description='Dữ liệu không hợp lệ'),
        403: OpenApiResponse(description='Không có quyền thực hiện'),
        404: OpenApiResponse(description='Không tìm thấy người dùng')
    }
)

admin_delete_user_schema = extend_schema(
    tags=['Admin - User Management'],
    summary='Xóa vĩnh viễn tài khoản người dùng (Admin only)',
    description='Yêu cầu quyền Quản trị viên (ADMIN). Ngăn chặn tự xóa tài khoản của chính mình.',
    responses={
        200: OpenApiResponse(description='Xóa tài khoản thành công'),
        400: OpenApiResponse(description='Không thể tự xóa tài khoản của chính mình'),
        403: OpenApiResponse(description='Không có quyền thực hiện'),
        404: OpenApiResponse(description='Không tìm thấy người dùng')
    }
)

