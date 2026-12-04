from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.utils.translation import gettext_lazy as _
from .models import CustomUser, EmailOTP


@admin.register(CustomUser)
class CustomUserAdmin(BaseUserAdmin):
    list_display = ('email', 'full_name', 'role', 'level', 'is_email_verified', 'is_active', 'is_staff', 'created_at')
    list_filter = ('role', 'level', 'is_email_verified', 'is_active', 'is_staff', 'created_at')
    search_fields = ('email', 'full_name', 'phone_number')
    ordering = ('-created_at',)
    
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        (_('Thông tin cá nhân'), {'fields': ('full_name', 'avatar_url', 'phone_number', 'bio')}),
        (_('Phân quyền & Cấp độ'), {'fields': ('role', 'level')}),
        (_('Trạng thái & Bảo mật'), {'fields': ('is_email_verified', 'is_active', 'failed_login_attempts', 'locked_until', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
        (_('Mốc thời gian'), {'fields': ('last_login', 'created_at', 'updated_at')}),
    )
    
    readonly_fields = ('created_at', 'updated_at', 'last_login')

    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('email', 'full_name', 'role', 'level', 'password', 'is_email_verified', 'is_active', 'is_staff'),
        }),
    )


@admin.register(EmailOTP)
class EmailOTPAdmin(admin.ModelAdmin):
    list_display = ('user', 'purpose', 'attempt_count', 'max_attempts', 'is_used', 'expires_at', 'created_at')
    list_filter = ('purpose', 'is_used', 'created_at')
    search_fields = ('user__email', 'user__full_name')
    readonly_fields = ('user', 'code_hash', 'purpose', 'expires_at', 'attempt_count', 'max_attempts', 'created_at', 'updated_at')
    ordering = ('-created_at',)
