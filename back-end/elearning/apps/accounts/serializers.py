from rest_framework import serializers
from django.contrib.auth.password_validation import validate_password
from django.core.validators import EmailValidator, RegexValidator
from .models import CustomUser, UserRole, EnglishLevel


class UserResponseSerializer(serializers.ModelSerializer):
    """
    Serializer định dạng thông tin người dùng trả về cho Client.
    Tuyệt đối không chứa password_hash để bảo vệ an toàn thông tin.
    """
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    level_display = serializers.CharField(source='get_level_display', read_only=True)

    class Meta:
        model = CustomUser
        fields = [
            'id',
            'email',
            'full_name',
            'role',
            'role_display',
            'level',
            'level_display',
            'avatar_url',
            'phone_number',
            'bio',
            'is_email_verified',
            'is_active',
            'created_at',
            'updated_at'
        ]
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận và kiểm tra tính hợp lệ của dữ liệu đăng ký tài khoản.
    """
    email = serializers.EmailField(
        required=True,
        validators=[EmailValidator(message="Định dạng email không hợp lệ.")],
        help_text="Địa chỉ email hợp lệ và duy nhất"
    )
    full_name = serializers.CharField(
        required=True,
        max_length=255,
        min_length=2,
        help_text="Họ và tên của người dùng (tối thiểu 2 ký tự)"
    )
    password = serializers.CharField(
        required=True,
        write_only=True,
        min_length=8,
        style={'input_type': 'password'},
        help_text="Mật khẩu bảo mật tối thiểu 8 ký tự"
    )
    confirm_password = serializers.CharField(
        required=True,
        write_only=True,
        style={'input_type': 'password'},
        help_text="Xác nhận lại mật khẩu vừa nhập"
    )
    role = serializers.ChoiceField(
        choices=[UserRole.STUDENT],
        default=UserRole.STUDENT,
        required=False,
        help_text="Vai trò đăng ký: Mặc định là STUDENT (Học viên). Tài khoản Giảng viên do Admin tạo."
    )
    level = serializers.ChoiceField(
        choices=EnglishLevel.choices,
        default=EnglishLevel.A1,
        help_text="Trình độ tiếng Anh ban đầu (A1 - C2)"
    )
    phone_number = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=20,
        default="",
        help_text="Số điện thoại liên hệ"
    )
    bio = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        help_text="Mục tiêu học tập hoặc giới thiệu bản thân"
    )
    avatar_url = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        help_text="Đường dẫn ảnh đại diện hoặc avatar base64"
    )

    def validate_email(self, value):
        normalized_email = value.lower().strip()
        if CustomUser.objects.filter(email=normalized_email, is_email_verified=True).exists():
            raise serializers.ValidationError("Địa chỉ email này đã được đăng ký. Vui lòng đăng nhập hoặc chọn email khác.")
        return normalized_email

    def validate(self, attrs):
        role = attrs.get('role', UserRole.STUDENT)
        if role and role != UserRole.STUDENT:
            raise serializers.ValidationError({
                "role": "Hệ thống không cho phép tự đăng ký tài khoản Giảng viên hoặc Quản trị viên. Tài khoản Giảng viên do Quản trị viên trực tiếp khởi tạo và cấp phát."
            })
        attrs['role'] = UserRole.STUDENT

        password = attrs.get('password')
        confirm_password = attrs.get('confirm_password')

        if password != confirm_password:
            raise serializers.ValidationError({"confirm_password": "Mật khẩu xác nhận không trùng khớp."})

        validate_password(password)
        return attrs


class LoginSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận và kiểm tra định dạng thông tin đăng nhập (Email & Password).
    Logic xác thực, khóa tạm thời và kiểm tra xác thực email được xử lý tại AuthService.authenticate_user.
    """
    email = serializers.EmailField(
        required=True,
        help_text="Địa chỉ email đã đăng ký tài khoản"
    )
    password = serializers.CharField(
        required=True,
        write_only=True,
        style={'input_type': 'password'},
        help_text="Mật khẩu tài khoản"
    )

    def validate_email(self, value):
        return value.lower().strip()


class VerifyOTPSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận và kiểm tra định dạng yêu cầu xác thực mã OTP 6 chữ số.
    """
    email = serializers.EmailField(
        required=True,
        validators=[EmailValidator(message="Định dạng email không hợp lệ.")],
        help_text="Địa chỉ email cần xác thực"
    )
    otp_code = serializers.CharField(
        required=True,
        max_length=6,
        min_length=6,
        validators=[RegexValidator(regex=r'^\d{6}$', message="Mã OTP phải gồm đúng 6 chữ số.")],
        help_text="Mã OTP 6 chữ số đã gửi về email"
    )

    def validate_email(self, value):
        return value.lower().strip()

    def validate_otp_code(self, value):
        return value.strip()


class ResendOTPSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu gửi lại mã OTP 6 chữ số.
    """
    email = serializers.EmailField(
        required=True,
        validators=[EmailValidator(message="Định dạng email không hợp lệ.")],
        help_text="Địa chỉ email nhận lại mã OTP"
    )

    def validate_email(self, value):
        return value.lower().strip()


class ForgotPasswordRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu gửi mã OTP đặt lại mật khẩu qua Email.
    """
    email = serializers.EmailField(
        required=True,
        validators=[EmailValidator(message="Định dạng email không hợp lệ.")],
        help_text="Địa chỉ email đã đăng ký tài khoản"
    )

    def validate_email(self, value):
        return value.lower().strip()


class ResetPasswordSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận reset_token (sau khi xác thực OTP) và mật khẩu mới.
    """
    reset_token = serializers.CharField(
        required=True,
        write_only=True,
        help_text="Token đặt lại mật khẩu nhận được sau bước xác thực OTP"
    )
    new_password = serializers.CharField(
        required=True,
        write_only=True,
        min_length=8,
        style={'input_type': 'password'},
        help_text="Mật khẩu mới tối thiểu 8 ký tự"
    )
    confirm_new_password = serializers.CharField(
        required=True,
        write_only=True,
        style={'input_type': 'password'},
        help_text="Xác nhận lại mật khẩu mới"
    )

    def validate(self, attrs):
        new_password = attrs.get('new_password')
        confirm_new_password = attrs.get('confirm_new_password')

        if new_password != confirm_new_password:
            raise serializers.ValidationError({
                "confirm_new_password": "Mật khẩu xác nhận không trùng khớp."
            })

        validate_password(new_password)
        return attrs


class UpdateProfileSerializer(serializers.ModelSerializer):
    """
    Serializer cập nhật thông tin hồ sơ cá nhân của người dùng hiện tại.
    """
    class Meta:
        model = CustomUser
        fields = ['full_name', 'level', 'avatar_url', 'phone_number', 'bio']
        extra_kwargs = {
            'full_name': {'required': False},
            'level': {'required': False},
            'avatar_url': {'required': False},
            'phone_number': {'required': False},
            'bio': {'required': False},
        }

    def validate_full_name(self, value):
        if value and len(value.strip()) < 2:
            raise serializers.ValidationError("Họ và tên phải có tối thiểu 2 ký tự.")
        return value.strip() if value else value


class AdminUserCreateSerializer(serializers.Serializer):
    """
    Serializer dành cho Quản trị viên (Admin) tạo mới người dùng với mọi vai trò:
    STUDENT, TEACHER, REVIEWER (Thẩm định viên), ADMIN.
    """
    email = serializers.EmailField(
        required=True,
        validators=[EmailValidator(message="Định dạng email không hợp lệ.")],
        help_text="Email đăng nhập của tài khoản mới"
    )
    full_name = serializers.CharField(
        required=True,
        max_length=255,
        min_length=2,
        help_text="Họ và tên người dùng"
    )
    password = serializers.CharField(
        required=True,
        write_only=True,
        min_length=8,
        style={'input_type': 'password'},
        help_text="Mật khẩu bảo mật tối thiểu 8 ký tự"
    )
    role = serializers.ChoiceField(
        choices=UserRole.choices,
        default=UserRole.STUDENT,
        help_text="Vai trò: STUDENT, TEACHER, REVIEWER, ADMIN"
    )
    level = serializers.ChoiceField(
        choices=EnglishLevel.choices,
        default=EnglishLevel.B1,
        help_text="Trình độ CEFR: A1 - C2"
    )
    phone_number = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=20,
        default="",
        help_text="Số điện thoại"
    )
    bio = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        help_text="Giới thiệu hoặc ghi chú chuyên môn"
    )

    def validate_email(self, value):
        normalized_email = value.lower().strip()
        if CustomUser.objects.filter(email=normalized_email).exists():
            raise serializers.ValidationError("Địa chỉ email này đã được sử dụng trong hệ thống.")
        return normalized_email

    def validate(self, attrs):
        validate_password(attrs['password'])
        return attrs


class AdminUserUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer dành cho Quản trị viên (Admin) cập nhật vai trò, trạng thái khóa/mở và thông tin của người dùng.
    """
    class Meta:
        model = CustomUser
        fields = ['role', 'level', 'is_active', 'full_name', 'phone_number']
        extra_kwargs = {
            'role': {'required': False},
            'level': {'required': False},
            'is_active': {'required': False},
            'full_name': {'required': False},
            'phone_number': {'required': False},
        }

    def validate_is_active(self, value):
        # Tránh việc Admin tự vô hiệu hóa tài khoản của chính mình
        current_admin = self.context.get('current_admin')
        target_user = self.instance
        if target_user and current_admin and target_user.id == current_admin.id and value is False:
            raise serializers.ValidationError("Quản trị viên không thể tự khóa tài khoản của chính mình.")
        return value

    def validate_role(self, value):
        # Tránh việc Admin tự hạ quyền quản trị của chính mình
        current_admin = self.context.get('current_admin')
        target_user = self.instance
        if target_user and current_admin and target_user.id == current_admin.id and value != UserRole.ADMIN:
            raise serializers.ValidationError("Quản trị viên không thể tự hạ quyền ADMIN của chính mình.")
        return value


class AdminResetPasswordSerializer(serializers.Serializer):
    """
    Serializer dành cho Quản trị viên (Admin) cấp lại / đặt lại mật khẩu mới cho tài khoản
    (đặc biệt khi Giảng viên quên mật khẩu và liên hệ Quản trị viên hỗ trợ).
    """
    new_password = serializers.CharField(
        required=True,
        write_only=True,
        min_length=8,
        style={'input_type': 'password'},
        help_text="Mật khẩu mới tối thiểu 8 ký tự"
    )
    confirm_password = serializers.CharField(
        required=False,
        allow_blank=True,
        write_only=True,
        style={'input_type': 'password'},
        help_text="Xác nhận lại mật khẩu mới"
    )

    def validate(self, attrs):
        new_password = attrs.get('new_password')
        confirm_password = attrs.get('confirm_password')
        if confirm_password and new_password != confirm_password:
            raise serializers.ValidationError({"confirm_password": "Mật khẩu xác nhận không trùng khớp."})
        target_user = self.context.get('target_user')
        validate_password(new_password, user=target_user)
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận và thẩm định yêu cầu đổi mật khẩu.
    """
    old_password = serializers.CharField(
        required=True,
        write_only=True,
        style={'input_type': 'password'},
        help_text="Mật khẩu hiện tại đang dùng"
    )
    new_password = serializers.CharField(
        required=True,
        write_only=True,
        min_length=8,
        style={'input_type': 'password'},
        help_text="Mật khẩu mới tối thiểu 8 ký tự"
    )
    confirm_new_password = serializers.CharField(
        required=True,
        write_only=True,
        style={'input_type': 'password'},
        help_text="Xác nhận lại mật khẩu mới"
    )

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError("Mật khẩu hiện tại không chính xác.")
        return value

    def validate(self, attrs):
        old_password = attrs.get('old_password')
        new_password = attrs.get('new_password')
        confirm_new_password = attrs.get('confirm_new_password')

        if new_password != confirm_new_password:
            raise serializers.ValidationError({"confirm_new_password": "Mật khẩu xác nhận mới không trùng khớp."})

        if old_password == new_password:
            raise serializers.ValidationError({"new_password": "Mật khẩu mới không được trùng với mật khẩu cũ."})

        user = self.context['request'].user
        validate_password(new_password, user=user)

        return attrs


class TokenResponseSerializer(serializers.Serializer):
    """
    Serializer mô tả cấu trúc trả về của JWT Tokens (phục vụ Swagger Docs).
    """
    access = serializers.CharField(help_text="JWT Access Token có thời hạn ngắn (dùng để xác thực API)")
    refresh = serializers.CharField(help_text="JWT Refresh Token có thời hạn dài (dùng để cấp lại Access Token)")


class AuthResponseSerializer(serializers.Serializer):
    """
    Serializer mô tả cấu trúc trả về đầy đủ sau khi Xác thực OTP / Đăng nhập thành công.
    """
    user = UserResponseSerializer()
    tokens = TokenResponseSerializer()


class RegisterPendingResponseSerializer(serializers.Serializer):
    """
    Serializer mô tả cấu trúc trả về sau khi Đăng ký (đang chờ nhập mã OTP 6 số).
    """
    email = serializers.EmailField()
    requires_verification = serializers.BooleanField()
    otp_expires_in = serializers.IntegerField(help_text="Thời hạn mã OTP tính bằng giây")
    resend_cooldown = serializers.IntegerField(help_text="Thời gian chờ gửi lại mã tính bằng giây")


class ResetPasswordVerifyResponseSerializer(serializers.Serializer):
    """
    Serializer mô tả cấu trúc trả về sau khi xác thực OTP quên mật khẩu thành công.
    """
    email = serializers.EmailField()
    reset_token = serializers.CharField(help_text="Token ký số ngắn hạn dùng 1 lần để đặt mật khẩu mới")
    expires_in = serializers.IntegerField(help_text="Thời hạn hiệu lực của reset_token tính bằng giây")
