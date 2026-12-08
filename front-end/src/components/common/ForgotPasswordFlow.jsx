import React, { useState } from 'react';
import { authAPI } from '../../services/api';
import OtpVerificationStep from './OtpVerificationStep';

export default function ForgotPasswordFlow({
  initialEmail = '',
  onBackToLogin,
  onResetSuccess,
  compact = false,
}) {
  // step: 'email' | 'otp' | 'new_password' | 'done'
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail);
  const [otpMeta, setOtpMeta] = useState({ expiresIn: 300, cooldown: 60, notice: '' });
  const [resetToken, setResetToken] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMsg('Vui lòng nhập địa chỉ email đã đăng ký tài khoản.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await authAPI.forgotPasswordRequest({ email: normalizedEmail });
      const data = res.data?.data || {};
      setEmail(normalizedEmail);
      setOtpMeta({
        expiresIn: data.otp_expires_in ?? 300,
        cooldown: data.resend_cooldown ?? 60,
        notice:
          res.data?.message ||
          'Mã OTP 6 số đặt lại mật khẩu đã được gửi về email của bạn.',
      });
      setStep('otp');
    } catch (err) {
      const errData = err.response?.data;
      const errDetail = errData?.errors || {};
      if (errDetail?.error_code === 'OTP_COOLDOWN' && typeof errDetail?.retry_after === 'number') {
        setEmail(normalizedEmail);
        setOtpMeta({
          expiresIn: 300,
          cooldown: errDetail.retry_after,
          notice: errData?.message || 'Mã OTP trước đó vẫn còn hiệu lực. Vui lòng nhập mã đã gửi về hộp thư.',
        });
        setStep('otp');
        return;
      }
      setErrorMsg(
        errData?.message ||
          (!err.response
            ? 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng!'
            : 'Không thể gửi mã OTP lúc này. Vui lòng thử lại sau.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpVerified = (_userObj, _tokens, responseData) => {
    const token = responseData?.reset_token;
    if (!token) {
      setErrorMsg('Không nhận được phiên đặt lại mật khẩu hợp lệ. Vui lòng thử lại.');
      return;
    }
    setResetToken(token);
    setErrorMsg('');
    setStep('new_password');
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 8) {
      setErrorMsg('Mật khẩu mới phải có tối thiểu 8 ký tự.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await authAPI.resetPassword({
        reset_token: resetToken,
        new_password: newPassword,
        confirm_new_password: confirmNewPassword,
      });
      const msg =
        res.data?.message ||
        'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.';
      setSuccessMsg(msg);
      setStep('done');
    } catch (err) {
      const errData = err.response?.data;
      const errDetail = errData?.errors || {};
      if (errDetail?.error_code === 'RESET_TOKEN_EXPIRED' || errDetail?.error_code === 'RESET_TOKEN_INVALID') {
        setErrorMsg(errData?.message || 'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng thực hiện lại.');
        setStep('email');
        return;
      }
      if (errDetail && typeof errDetail === 'object' && !errDetail.error_code) {
        const list = Object.values(errDetail).flat().filter(Boolean).join('\n');
        setErrorMsg(list || errData?.message || 'Mật khẩu mới không hợp lệ.');
      } else {
        setErrorMsg(errData?.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const stepIndex = step === 'email' ? 1 : step === 'otp' ? 2 : 3;

  return (
    <div className={`otp-step-wrapper ${compact ? 'otp-step-compact' : ''}`}>
      {/* 3-step indicator */}
      {step !== 'done' && (
        <div className="reset-stepper">
          <div className={`reset-step-pill ${stepIndex >= 1 ? 'active' : ''}`}>
            <span>1</span> Email
          </div>
          <div className="reset-step-line" />
          <div className={`reset-step-pill ${stepIndex >= 2 ? 'active' : ''}`}>
            <span>2</span> Mã OTP
          </div>
          <div className="reset-step-line" />
          <div className={`reset-step-pill ${stepIndex >= 3 ? 'active' : ''}`}>
            <span>3</span> Mật khẩu mới
          </div>
        </div>
      )}

      {/* STEP 1: Enter Email */}
      {step === 'email' && (
        <>
          <div className="otp-header-box">
            <div className="otp-mail-icon">
              <i className="fa-solid fa-key"></i>
            </div>
            <h3 className="otp-title">Quên Mật Khẩu?</h3>
            <p className="otp-subtitle">
              Nhập địa chỉ Gmail đã đăng ký tài khoản. Hệ thống sẽ gửi <strong>mã OTP 6 chữ số</strong>{' '}
              để bạn xác thực và tạo mật khẩu mới.
            </p>
          </div>

          {errorMsg && (
            <div className="auth-alert-box error" style={{ marginBottom: '12px' }}>
              <i className="fa-solid fa-triangle-exclamation"></i>
              <span style={{ whiteSpace: 'pre-line' }}>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleRequestOtp} className="auth-form-content" style={{ gap: '14px' }}>
            <div className="form-group">
              <label className="form-label">
                Địa chỉ Email tài khoản <span className="req-star">*</span>
              </label>
              <div className="input-icon-wrapper">
                <i className="fa-regular fa-envelope input-icon"></i>
                <input
                  type="email"
                  className="form-input"
                  placeholder="example@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>
            </div>

            <button type="submit" className="btn-auth-submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i>
                  <span>Đang gửi mã OTP...</span>
                </>
              ) : (
                <>
                  <span>Gửi Mã OTP 6 Số</span>
                  <i className="fa-solid fa-paper-plane"></i>
                </>
              )}
            </button>
          </form>

          <div className="otp-actions-footer">
            <button type="button" onClick={onBackToLogin} className="otp-back-btn">
              <i className="fa-solid fa-arrow-left"></i>
              <span>Quay lại đăng nhập</span>
            </button>
          </div>
        </>
      )}

      {/* STEP 2: Verify 6-digit OTP */}
      {step === 'otp' && (
        <OtpVerificationStep
          email={email}
          initialExpiresIn={otpMeta.expiresIn}
          initialCooldown={otpMeta.cooldown}
          initialNotice={otpMeta.notice}
          title="Nhập Mã OTP Đặt Lại Mật Khẩu"
          submitLabel="Xác Nhận Mã OTP"
          verifyingLabel="Đang kiểm tra mã OTP..."
          backLabel="Đổi địa chỉ email khác"
          verifyHandler={authAPI.forgotPasswordVerifyOtp}
          resendHandler={authAPI.forgotPasswordRequest}
          onVerified={handleOtpVerified}
          onBack={() => {
            setErrorMsg('');
            setStep('email');
          }}
          onGoToLogin={onBackToLogin}
          compact={compact}
        />
      )}

      {/* STEP 3: Create New Password */}
      {step === 'new_password' && (
        <>
          <div className="otp-header-box">
            <div className="otp-mail-icon" style={{ background: 'linear-gradient(135deg, #dcfce7, #bbf7d0)', color: '#15803d' }}>
              <i className="fa-solid fa-lock-open"></i>
            </div>
            <h3 className="otp-title">Thiết Lập Mật Khẩu Mới</h3>
            <p className="otp-subtitle">
              Mã OTP đã được xác thực cho <strong className="otp-email-badge">{email}</strong>.
              <br />
              <span>Hãy nhập mật khẩu mới có ít nhất 8 ký tự.</span>
            </p>
          </div>

          {errorMsg && (
            <div className="auth-alert-box error" style={{ marginBottom: '12px' }}>
              <i className="fa-solid fa-triangle-exclamation"></i>
              <span style={{ whiteSpace: 'pre-line' }}>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleResetPassword} className="auth-form-content" style={{ gap: '14px' }}>
            <div className="form-group">
              <label className="form-label">
                Mật khẩu mới (tối thiểu 8 ký tự) <span className="req-star">*</span>
              </label>
              <div className="input-icon-wrapper">
                <i className="fa-solid fa-lock input-icon"></i>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Nhập mật khẩu mới"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-toggle-eye"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  title={showNewPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                >
                  <i className={`fa-regular ${showNewPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                Xác nhận mật khẩu mới <span className="req-star">*</span>
              </label>
              <div className="input-icon-wrapper">
                <i className="fa-solid fa-shield-halved input-icon"></i>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Nhập lại mật khẩu mới"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn-toggle-eye"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  title={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                >
                  <i className={`fa-regular ${showConfirmPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                </button>
              </div>
            </div>

            <button type="submit" className="btn-auth-submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i>
                  <span>Đang cập nhật mật khẩu...</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check-double"></i>
                  <span>Lưu Mật Khẩu Mới</span>
                </>
              )}
            </button>
          </form>
        </>
      )}

      {/* STEP 4: Success */}
      {step === 'done' && (
        <div className="otp-header-box" style={{ padding: '12px 0' }}>
          <div className="otp-mail-icon" style={{ background: 'linear-gradient(135deg, #dcfce7, #86efac)', color: '#15803d' }}>
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <h3 className="otp-title">Đặt Lại Mật Khẩu Thành Công!</h3>
          <p className="otp-subtitle" style={{ marginBottom: '20px' }}>
            {successMsg}
          </p>
          <button
            type="button"
            className="btn-auth-submit"
            style={{ width: '100%' }}
            onClick={() => {
              if (onResetSuccess) {
                onResetSuccess(email);
              } else if (onBackToLogin) {
                onBackToLogin();
              }
            }}
          >
            <span>Đăng Nhập Ngay</span>
            <i className="fa-solid fa-arrow-right"></i>
          </button>
        </div>
      )}
    </div>
  );
}
