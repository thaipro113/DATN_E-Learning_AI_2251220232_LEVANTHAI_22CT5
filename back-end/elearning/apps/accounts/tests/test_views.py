import re
from datetime import timedelta

from django.core import mail
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import CustomUser, EmailOTP, EnglishLevel, UserRole
from apps.accounts.services import AuthService


def _extract_otp_from_email(email_message) -> str:
    match = re.search(r'\b(\d{6})\b', email_message.body)
    assert match is not None
    return match.group(1)


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class AccountsAPITest(APITestCase):
    """
    Bộ kiểm thử tích hợp (API Integration Tests) cho toàn bộ Endpoints của module Accounts & OTP.
    """

    def setUp(self):
        self.register_url = reverse('accounts:register')
        self.verify_otp_url = reverse('accounts:verify_otp')
        self.resend_otp_url = reverse('accounts:resend_otp')
        self.forgot_password_url = reverse('accounts:forgot_password')
        self.forgot_password_verify_url = reverse('accounts:forgot_password_verify_otp')
        self.reset_password_url = reverse('accounts:reset_password')
        self.login_url = reverse('accounts:login')
        self.refresh_url = reverse('accounts:token_refresh')
        self.profile_url = reverse('accounts:user_profile')
        self.change_password_url = reverse('accounts:change_password')
        self.admin_users_url = reverse('accounts:admin_user_list')

        self.user_password = 'ValidPassword123!'
        self.user = CustomUser.objects.create_user(
            email='existing_user@example.com',
            password=self.user_password,
            full_name='Existing User',
            role=UserRole.STUDENT,
            level=EnglishLevel.A2,
            is_email_verified=True,
        )
        self.tokens = AuthService.generate_tokens_for_user(self.user)

        self.admin_user = CustomUser.objects.create_superuser(
            email='superadmin@example.com',
            password=self.user_password,
            full_name='Super Administrator'
        )
        self.admin_tokens = AuthService.generate_tokens_for_user(self.admin_user)

    # ------------------ 1. Test Register & OTP APIs ------------------
    def test_register_and_verify_otp_full_flow(self):
        """Đăng ký -> gửi OTP -> đăng nhập bị chặn EMAIL_NOT_VERIFIED -> nhập OTP -> nhận JWT."""
        payload = {
            'email': 'new_student@example.com',
            'full_name': 'New Student',
            'password': 'StrongPassword123!',
            'confirm_password': 'StrongPassword123!',
            'role': 'STUDENT',
            'level': 'B1'
        }
        response = self.client.post(self.register_url, payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertTrue(response.data['data']['requires_verification'])
        self.assertEqual(response.data['data']['email'], 'new_student@example.com')
        self.assertNotIn('tokens', response.data['data'])
        self.assertEqual(len(mail.outbox), 1)

        # Chưa xác thực OTP -> Login trả 403 EMAIL_NOT_VERIFIED
        unverified_login = self.client.post(self.login_url, {
            'email': 'new_student@example.com',
            'password': 'StrongPassword123!'
        })
        self.assertEqual(unverified_login.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(unverified_login.data['errors']['error_code'], 'EMAIL_NOT_VERIFIED')

        # Xác thực OTP 6 số -> thành công và cấp tokens
        otp_code = _extract_otp_from_email(mail.outbox[0])
        verify_res = self.client.post(self.verify_otp_url, {
            'email': 'new_student@example.com',
            'otp_code': otp_code
        })
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data['success'])
        self.assertIn('tokens', verify_res.data['data'])
        self.assertTrue(verify_res.data['data']['user']['is_email_verified'])

    def test_register_duplicate_verified_email_fails(self):
        """Đăng ký với email đã tồn tại và đã xác thực sẽ thất bại."""
        payload = {
            'email': 'existing_user@example.com',
            'full_name': 'Another User',
            'password': 'StrongPassword123!',
            'confirm_password': 'StrongPassword123!'
        }
        response = self.client.post(self.register_url, payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])

    def test_register_reuses_unverified_email_after_cooldown(self):
        """Đăng ký lại email từng tạo nhưng chưa xác thực sẽ cập nhật và gửi mã mới."""
        first_payload = {
            'email': 'pending@example.com',
            'full_name': 'Old Name',
            'password': 'StrongPassword123!',
            'confirm_password': 'StrongPassword123!'
        }
        res1 = self.client.post(self.register_url, first_payload)
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # Đưa thời điểm OTP cũ lùi về 70 giây trước để qua cooldown
        EmailOTP.objects.filter(user__email='pending@example.com').update(
            created_at=timezone.now() - timedelta(seconds=70)
        )

        second_payload = {
            'email': 'pending@example.com',
            'full_name': 'Updated Name',
            'password': 'NewStrongPassword456!',
            'confirm_password': 'NewStrongPassword456!'
        }
        res2 = self.client.post(self.register_url, second_payload)
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(CustomUser.objects.filter(email='pending@example.com').count(), 1)
        user = CustomUser.objects.get(email='pending@example.com')
        self.assertEqual(user.full_name, 'Updated Name')
        self.assertTrue(user.check_password('NewStrongPassword456!'))

    def test_verify_otp_invalid_format_and_wrong_code(self):
        """Kiểm tra lỗi sai định dạng OTP và nhập sai mã OTP."""
        self.client.post(self.register_url, {
            'email': 'otp_err@example.com',
            'full_name': 'OTP Err',
            'password': 'StrongPassword123!',
            'confirm_password': 'StrongPassword123!'
        })

        # Sai định dạng (không đủ 6 số)
        bad_format = self.client.post(self.verify_otp_url, {
            'email': 'otp_err@example.com',
            'otp_code': '12ab'
        })
        self.assertEqual(bad_format.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(bad_format.data['errors']['error_code'], 'INVALID_OTP_FORMAT')

        # Sai mã 6 số
        real_code = _extract_otp_from_email(mail.outbox[0])
        wrong_code = '111111' if real_code != '111111' else '222222'
        wrong_res = self.client.post(self.verify_otp_url, {
            'email': 'otp_err@example.com',
            'otp_code': wrong_code
        })
        self.assertEqual(wrong_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(wrong_res.data['errors']['error_code'], 'OTP_INVALID')
        self.assertEqual(wrong_res.data['errors']['remaining_attempts'], 4)

    def test_resend_otp_cooldown_and_success(self):
        """Gửi lại mã quá sớm trả 429 OTP_COOLDOWN, sau 60s gửi lại thành công."""
        self.client.post(self.register_url, {
            'email': 'resend_user@example.com',
            'full_name': 'Resend User',
            'password': 'StrongPassword123!',
            'confirm_password': 'StrongPassword123!'
        })

        too_fast = self.client.post(self.resend_otp_url, {'email': 'resend_user@example.com'})
        self.assertEqual(too_fast.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(too_fast.data['errors']['error_code'], 'OTP_COOLDOWN')

        EmailOTP.objects.filter(user__email='resend_user@example.com').update(
            created_at=timezone.now() - timedelta(seconds=65)
        )
        ok_res = self.client.post(self.resend_otp_url, {'email': 'resend_user@example.com'})
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)

    def test_register_mismatched_password_fails(self):
        """Đăng ký với mật khẩu xác nhận không khớp sẽ thất bại."""
        payload = {
            'email': 'mismatch@example.com',
            'full_name': 'Mismatch User',
            'password': 'StrongPassword123!',
            'confirm_password': 'DifferentPassword123!'
        }
        response = self.client.post(self.register_url, payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    # ------------------ 2. Test Login API ------------------
    def test_login_success(self):
        """Đăng nhập thành công với đúng email và mật khẩu."""
        payload = {
            'email': 'existing_user@example.com',
            'password': self.user_password
        }
        response = self.client.post(self.login_url, payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('tokens', response.data['data'])
        self.assertEqual(response.data['data']['user']['email'], 'existing_user@example.com')

    def test_login_wrong_password_and_lockout(self):
        """Nhập sai mật khẩu 4 lần báo INVALID_CREDENTIALS; lần thứ 5 tạm khóa 429 ACCOUNT_LOCKED."""
        payload = {
            'email': 'existing_user@example.com',
            'password': 'WrongPassword123!'
        }
        for _ in range(4):
            response = self.client.post(self.login_url, payload)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(response.data['errors']['error_code'], 'INVALID_CREDENTIALS')

        # Lần thứ 5 -> bị tạm khóa
        locked_res = self.client.post(self.login_url, payload)
        self.assertEqual(locked_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(locked_res.data['errors']['error_code'], 'ACCOUNT_LOCKED')

        # Kể cả nhập đúng mật khẩu trong lúc đang bị tạm khóa vẫn trả 429
        retry_res = self.client.post(self.login_url, {
            'email': 'existing_user@example.com',
            'password': self.user_password
        })
        self.assertEqual(retry_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_login_inactive_user_fails(self):
        """Đăng nhập với tài khoản bị Admin vô hiệu hóa trả 403 ACCOUNT_DISABLED."""
        self.user.is_active = False
        self.user.save()

        payload = {
            'email': 'existing_user@example.com',
            'password': self.user_password
        }
        response = self.client.post(self.login_url, payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data['errors']['error_code'], 'ACCOUNT_DISABLED')

    # ------------------ 2b. Test Forgot Password via OTP APIs ------------------
    def test_forgot_password_full_flow_unlocks_account_and_is_single_use(self):
        """Quên mật khẩu: gửi OTP -> sai OTP đếm lùi -> đúng OTP cấp reset_token -> đổi mật khẩu, mở khóa & vô hiệu token."""
        # Giả lập tài khoản đang bị khóa do nhập sai mật khẩu 5 lần
        self.user.failed_login_attempts = 5
        self.user.locked_until = timezone.now() + timedelta(minutes=15)
        self.user.save()

        # Bước 1: Yêu cầu gửi OTP quên mật khẩu
        req_res = self.client.post(self.forgot_password_url, {'email': self.user.email})
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('đặt lại mật khẩu', mail.outbox[0].subject.lower())

        real_code = _extract_otp_from_email(mail.outbox[0])
        wrong_code = '000000' if real_code != '000000' else '999999'

        # Bước 2a: Nhập sai OTP -> báo remaining_attempts = 4
        wrong_res = self.client.post(self.forgot_password_verify_url, {
            'email': self.user.email,
            'otp_code': wrong_code
        })
        self.assertEqual(wrong_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(wrong_res.data['errors']['error_code'], 'OTP_INVALID')
        self.assertEqual(wrong_res.data['errors']['remaining_attempts'], 4)

        # Bước 2b: Nhập đúng OTP -> nhận reset_token
        verify_res = self.client.post(self.forgot_password_verify_url, {
            'email': self.user.email,
            'otp_code': real_code
        })
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        reset_token = verify_res.data['data']['reset_token']
        self.assertTrue(len(reset_token) > 20)

        # Bước 3: Đặt mật khẩu mới
        reset_res = self.client.post(self.reset_password_url, {
            'reset_token': reset_token,
            'new_password': 'RecoveredPassword999!',
            'confirm_new_password': 'RecoveredPassword999!'
        })
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)

        # Đăng nhập bằng mật khẩu mới thành công ngay (đã tự mở khóa)
        login_res = self.client.post(self.login_url, {
            'email': self.user.email,
            'password': 'RecoveredPassword999!'
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # Dùng lại reset_token lần 2 bị chặn
        reuse_res = self.client.post(self.reset_password_url, {
            'reset_token': reset_token,
            'new_password': 'AnotherPassword999!',
            'confirm_new_password': 'AnotherPassword999!'
        })
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(reuse_res.data['errors']['error_code'], 'RESET_TOKEN_USED')

    def test_forgot_password_nonexistent_email_does_not_leak_or_send_mail(self):
        """Yêu cầu quên mật khẩu với email không tồn tại vẫn trả 200 chung chung và không gửi email."""
        res = self.client.post(self.forgot_password_url, {'email': 'ghost_user@example.com'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

    def test_forgot_password_resend_cooldown(self):
        """Yêu cầu gửi lại mã quên mật khẩu quá nhanh (<60s) bị chặn 429 OTP_COOLDOWN."""
        res1 = self.client.post(self.forgot_password_url, {'email': self.user.email})
        self.assertEqual(res1.status_code, status.HTTP_200_OK)

        res2 = self.client.post(self.forgot_password_url, {'email': self.user.email})
        self.assertEqual(res2.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(res2.data['errors']['error_code'], 'OTP_COOLDOWN')

    # ------------------ 3. Test Token Refresh API ------------------
    def test_token_refresh_success(self):
        """Làm mới token thành công với Refresh Token hợp lệ."""
        payload = {'refresh': self.tokens['refresh']}
        response = self.client.post(self.refresh_url, payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('access', response.data['data'])

    def test_token_refresh_invalid_token_fails(self):
        """Làm mới token thất bại khi gửi token rác."""
        payload = {'refresh': 'invalid.token.here'}
        response = self.client.post(self.refresh_url, payload)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data['success'])

    # ------------------ 4. Test User Profile API ------------------
    def test_get_profile_unauthenticated_fails(self):
        """Truy cập hồ sơ khi chưa đăng nhập sẽ bị từ chối 401."""
        response = self.client.get(self.profile_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_get_profile_authenticated_success(self):
        """Lấy thông tin hồ sơ của tài khoản đang đăng nhập."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.tokens['access']}")
        response = self.client.get(self.profile_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['email'], 'existing_user@example.com')

    def test_patch_profile_success(self):
        """Cập nhật thông tin cá nhân qua PATCH."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.tokens['access']}")
        payload = {
            'full_name': 'Nguyen Van Cap Nhat',
            'level': 'B2',
            'bio': 'Passionate about English'
        }
        response = self.client.patch(self.profile_url, payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['full_name'], 'Nguyen Van Cap Nhat')
        self.assertEqual(response.data['data']['level'], 'B2')

    # ------------------ 5. Test Change Password API ------------------
    def test_change_password_success(self):
        """Đổi mật khẩu thành công."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.tokens['access']}")
        payload = {
            'old_password': self.user_password,
            'new_password': 'BrandNewPassword789!',
            'confirm_new_password': 'BrandNewPassword789!'
        }
        response = self.client.post(self.change_password_url, payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

        login_response = self.client.post(self.login_url, {
            'email': 'existing_user@example.com',
            'password': 'BrandNewPassword789!'
        })
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)

    def test_change_password_wrong_old_password_fails(self):
        """Đổi mật khẩu thất bại khi nhập sai mật khẩu cũ."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.tokens['access']}")
        payload = {
            'old_password': 'WrongOldPassword!',
            'new_password': 'BrandNewPassword789!',
            'confirm_new_password': 'BrandNewPassword789!'
        }
        response = self.client.post(self.change_password_url, payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])

    # ------------------ 6. Test Admin User Management APIs ------------------
    def test_admin_list_users_as_student_forbidden(self):
        """Học viên bình thường không thể truy cập API danh sách users."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.tokens['access']}")
        response = self.client.get(self.admin_users_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_list_users_success(self):
        """Admin xem danh sách tất cả người dùng với phân trang."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        response = self.client.get(self.admin_users_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('results', response.data)
        self.assertGreaterEqual(response.data['count'], 2)

    def test_admin_list_users_filter_role(self):
        """Admin lọc danh sách người dùng theo vai trò."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        response = self.client.get(self.admin_users_url, {'role': 'STUDENT'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for u in response.data['results']:
            self.assertEqual(u['role'], 'STUDENT')

    def test_admin_get_user_detail_success(self):
        """Admin xem chi tiết một người dùng."""
        detail_url = reverse('accounts:admin_user_detail', kwargs={'user_id': self.user.id})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        response = self.client.get(detail_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['email'], self.user.email)

    def test_admin_update_user_role_and_status(self):
        """Admin cập nhật vai trò (nâng lên TEACHER) và khóa tài khoản."""
        detail_url = reverse('accounts:admin_user_detail', kwargs={'user_id': self.user.id})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        payload = {
            'role': 'TEACHER',
            'is_active': False
        }
        response = self.client.patch(detail_url, payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['role'], 'TEACHER')
        self.assertFalse(response.data['data']['is_active'])

    def test_admin_cannot_deactivate_self(self):
        """Admin không thể tự khóa tài khoản của chính mình."""
        detail_url = reverse('accounts:admin_user_detail', kwargs={'user_id': self.admin_user.id})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        payload = {'is_active': False}
        response = self.client.patch(detail_url, payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_reset_teacher_password_success_and_permission(self):
        """Admin đặt lại mật khẩu cho giảng viên quên mật khẩu; giảng viên đăng nhập được ngay; học viên bị chặn 403."""
        teacher = CustomUser.objects.create_user(
            email='forgot_teacher@example.com',
            password='OldPassword123!',
            full_name='Forgot Teacher',
            role=UserRole.TEACHER,
            is_email_verified=True,
        )
        reset_url = reverse('accounts:admin_user_reset_password', kwargs={'user_id': teacher.id})

        # Học viên không được phép -> 403
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.tokens['access']}")
        res_forbidden = self.client.post(reset_url, {'new_password': 'NewTeacherPass99!', 'confirm_password': 'NewTeacherPass99!'})
        self.assertEqual(res_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Admin đặt lại mật khẩu -> 200
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        res_ok = self.client.post(reset_url, {'new_password': 'NewTeacherPass99!', 'confirm_password': 'NewTeacherPass99!'})
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)

        # Giảng viên đăng nhập bằng mật khẩu mới thành công
        self.client.credentials()
        login_res = self.client.post(self.login_url, {'email': teacher.email, 'password': 'NewTeacherPass99!'})
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
