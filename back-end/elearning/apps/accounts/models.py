from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models
from django.utils.translation import gettext_lazy as _
from common.models import BaseModel
from .managers import CustomUserManager


class UserRole(models.TextChoices):
    STUDENT = 'STUDENT', _('Học viên')
    TEACHER = 'TEACHER', _('Giáo viên')
    REVIEWER = 'REVIEWER', _('Người phản biện / Thẩm định bài giảng')
    ADMIN = 'ADMIN', _('Quản trị viên')


class EnglishLevel(models.TextChoices):
    A1 = 'A1', _('A1 - Beginner (Mới bắt đầu)')
    A2 = 'A2', _('A2 - Elementary (Sơ cấp)')
    B1 = 'B1', _('B1 - Intermediate (Trung cấp)')
    B2 = 'B2', _('B2 - Upper-Intermediate (Trung cao cấp)')
    C1 = 'C1', _('C1 - Advanced (Cao cấp)')
    C2 = 'C2', _('C2 - Proficiency (Thành thạo)')


class CustomUser(AbstractBaseUser, PermissionsMixin, BaseModel):
    """
    Custom User Model supporting Role-Based Access Control and English Proficiency Levels.
    Inherits UUID 'id', 'created_at', and 'updated_at' from BaseModel.
    """
    email = models.EmailField(
        _('Địa chỉ email'),
        unique=True,
        max_length=255,
        help_text=_('Dùng làm tên đăng nhập')
    )
    full_name = models.CharField(
        _('Họ và tên'),
        max_length=255,
        help_text=_('Họ tên đầy đủ của người dùng')
    )
    role = models.CharField(
        _('Vai trò'),
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.STUDENT,
        help_text=_('Phân quyền trong hệ thống')
    )
    level = models.CharField(
        _('Trình độ tiếng Anh'),
        max_length=10,
        choices=EnglishLevel.choices,
        default=EnglishLevel.A1,
        help_text=_('Trình độ hiện tại theo khung CEFR')
    )
    avatar_url = models.TextField(
        _('Ảnh đại diện'),
        blank=True,
        null=True,
        help_text=_('Đường dẫn ảnh đại diện hoặc dữ liệu Base64')
    )
    phone_number = models.CharField(
        _('Số điện thoại'),
        max_length=20,
        blank=True,
        null=True
    )
    bio = models.TextField(
        _('Tiểu sử ngắn'),
        blank=True,
        null=True
    )
    is_active = models.BooleanField(
        _('Trạng thái hoạt động'),
        default=True,
        help_text=_('Chỉ định xem tài khoản này có được phép đăng nhập hay không.')
    )
    is_email_verified = models.BooleanField(
        _('Đã xác thực email'),
        default=False,
        help_text=_('Chỉ định xem người dùng đã xác thực email bằng mã OTP hay chưa.')
    )
    failed_login_attempts = models.PositiveSmallIntegerField(
        _('Số lần đăng nhập sai liên tiếp'),
        default=0,
        help_text=_('Đếm số lần nhập sai mật khẩu liên tiếp để chống dò mật khẩu.')
    )
    locked_until = models.DateTimeField(
        _('Khóa đăng nhập đến'),
        blank=True,
        null=True,
        help_text=_('Thời điểm hết tạm khóa đăng nhập do nhập sai mật khẩu quá nhiều lần.')
    )
    is_staff = models.BooleanField(
        _('Quyền truy cập Admin'),
        default=False,
        help_text=_('Chỉ định xem người dùng có thể đăng nhập vào trang admin hay không.')
    )

    objects = CustomUserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['full_name']

    class Meta:
        db_table = 'users'
        verbose_name = _('Người dùng')
        verbose_name_plural = _('Danh sách người dùng')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.full_name} ({self.email}) - {self.get_role_display()}"

    @property
    def is_teacher(self):
        return self.role == UserRole.TEACHER

    @property
    def is_student(self):
        return self.role == UserRole.STUDENT

    @property
    def is_admin_role(self):
        return self.role == UserRole.ADMIN


class OTPPurpose(models.TextChoices):
    REGISTER = 'REGISTER', _('Xác thực đăng ký tài khoản')
    RESET_PASSWORD = 'RESET_PASSWORD', _('Đặt lại mật khẩu')


class EmailOTP(BaseModel):
    """
    Lưu trữ mã OTP 6 chữ số (dạng đã băm HMAC-SHA256) phục vụ xác thực email và chống brute-force.
    """
    user = models.ForeignKey(
        CustomUser,
        on_delete=models.CASCADE,
        related_name='email_otps',
        verbose_name=_('Người dùng')
    )
    code_hash = models.CharField(
        _('Mã OTP đã băm'),
        max_length=128
    )
    purpose = models.CharField(
        _('Mục đích OTP'),
        max_length=20,
        choices=OTPPurpose.choices,
        default=OTPPurpose.REGISTER
    )
    expires_at = models.DateTimeField(
        _('Thời điểm hết hạn')
    )
    attempt_count = models.PositiveSmallIntegerField(
        _('Số lần nhập sai'),
        default=0
    )
    max_attempts = models.PositiveSmallIntegerField(
        _('Số lần nhập sai tối đa'),
        default=5
    )
    is_used = models.BooleanField(
        _('Đã sử dụng / vô hiệu hóa'),
        default=False
    )

    class Meta:
        db_table = 'email_otps'
        verbose_name = _('Mã OTP Email')
        verbose_name_plural = _('Danh sách mã OTP Email')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', 'purpose', 'is_used', '-created_at'], name='idx_otp_user_purpose_active'),
        ]

    def __str__(self):
        return f"OTP({self.purpose}) for {self.user.email} - used={self.is_used}"
