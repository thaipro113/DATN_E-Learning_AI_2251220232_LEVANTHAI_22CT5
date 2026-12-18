from django.urls import path
from .views import (
    RegisterAPIView,
    VerifyOTPAPIView,
    ResendOTPAPIView,
    ForgotPasswordRequestAPIView,
    ForgotPasswordVerifyOTPAPIView,
    ResetPasswordAPIView,
    LoginAPIView,
    CustomTokenRefreshView,
    UserProfileView,
    ChangePasswordView,
    AdminUserListAPIView,
    AdminUserDetailAPIView,
    AdminUserResetPasswordAPIView
)

app_name = 'accounts'

urlpatterns = [
    # Xác thực & Phiên đăng nhập
    path('register/', RegisterAPIView.as_view(), name='register'),
    path('verify-otp/', VerifyOTPAPIView.as_view(), name='verify_otp'),
    path('resend-otp/', ResendOTPAPIView.as_view(), name='resend_otp'),
    path('forgot-password/', ForgotPasswordRequestAPIView.as_view(), name='forgot_password'),
    path('forgot-password/verify-otp/', ForgotPasswordVerifyOTPAPIView.as_view(), name='forgot_password_verify_otp'),
    path('forgot-password/reset/', ResetPasswordAPIView.as_view(), name='reset_password'),
    path('login/', LoginAPIView.as_view(), name='login'),
    path('refresh/', CustomTokenRefreshView.as_view(), name='token_refresh'),

    # Hồ sơ cá nhân & Đổi mật khẩu
    path('me/', UserProfileView.as_view(), name='user_profile'),
    path('change-password/', ChangePasswordView.as_view(), name='change_password'),

    # Quản trị người dùng (Admin User Management)
    path('users/', AdminUserListAPIView.as_view(), name='admin_user_list'),
    path('users/<uuid:user_id>/', AdminUserDetailAPIView.as_view(), name='admin_user_detail'),
    path('users/<uuid:user_id>/reset-password/', AdminUserResetPasswordAPIView.as_view(), name='admin_user_reset_password'),
]
