import React, { useEffect, useRef, useState } from 'react';
import { authAPI } from '../../services/api';

function maskEmail(email = '') {
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) return email;
  if (localPart.length <= 2) {
    return `${localPart[0] || '*'}***@${domain}`;
  }
  return `${localPart.slice(0, 2)}***${localPart.slice(-1)}@${domain}`;
}

function formatSeconds(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function OtpVerificationStep({
  email,
  initialExpiresIn = 300,
  initialCooldown = 60,
  initialNotice = '',
  title = 'Xác Thực Email Bằng Mã OTP',
  submitLabel = 'Xác Thực Tài Khoản',
  verifyingLabel = 'Đang xác thực mã OTP...',
  backLabel = 'Quay lại / Dùng email khác',
  verifyHandler = authAPI.verifyOtp,
  resendHandler = authAPI.resendOtp,
  onVerified,
  onBack,
  onGoToLogin,
  compact = false,
}) {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [expiresLeft, setExpiresLeft] = useState(initialExpiresIn);
  const [cooldownLeft, setCooldownLeft] = useState(initialCooldown);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState(initialNotice);
  const [remainingAttempts, setRemainingAttempts] = useState(null);
  const [isInvalidated, setIsInvalidated] = useState(false);
  const [shakeTrigger, setShakeTrigger] = useState(false);
  const [alreadyVerified, setAlreadyVerified] = useState(false);

  const inputRefs = useRef([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (expiresLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresLeft]);

  useEffect(() => {
    if (cooldownLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const triggerShake = () => {
    setShakeTrigger(false);
    setTimeout(() => setShakeTrigger(true), 10);
    setTimeout(() => setShakeTrigger(false), 450);
  };

  const submitOtpCode = async (otpCode) => {
    if (isVerifying) return;
    if (!/^\d{6}$/.test(otpCode)) {
      setErrorMsg('Vui lòng nhập đầy đủ 6 chữ số của mã OTP.');
      triggerShake();
      return;
    }

    setIsVerifying(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const res = await verifyHandler({
        email: email.trim().toLowerCase(),
        otp_code: otpCode,
      });
      const responseData = res.data?.data || res.data;
      const tokens = responseData?.tokens || responseData;
      const userObj = responseData?.user || responseData;
      onVerified(userObj, tokens, responseData);
    } catch (err) {
      const errData = err.response?.data;
      const errDetail = errData?.errors || {};
      const errCode = errDetail?.error_code;
      const message =
        errData?.message ||
        (!err.response
          ? 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng!'
          : 'Mã OTP không hợp lệ. Vui lòng thử lại.');

      setErrorMsg(message);
      triggerShake();

      if (typeof errDetail?.remaining_attempts === 'number') {
        setRemainingAttempts(errDetail.remaining_attempts);
      }

      if (errCode === 'OTP_MAX_ATTEMPTS' || errCode === 'OTP_EXPIRED') {
        setIsInvalidated(true);
        setDigits(['', '', '', '', '', '']);
        if (errCode === 'OTP_EXPIRED') {
          setExpiresLeft(0);
        }
      } else if (errCode === 'ALREADY_VERIFIED') {
        setAlreadyVerified(true);
      } else {
        // Cho người dùng dễ sửa lại ngay ô cuối hoặc nhập lại
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 30);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDigitChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      const updated = [...digits];
      updated[index] = '';
      setDigits(updated);
      return;
    }

    // Trường hợp autofill hoặc dán nhiều số vào 1 ô
    if (cleaned.length > 1) {
      const updated = [...digits];
      for (let i = 0; i < 6 && i < cleaned.length; i += 1) {
        const targetIdx = Math.min(5, index + i);
        updated[targetIdx] = cleaned[i];
      }
      setDigits(updated);
      setErrorMsg('');
      const joined = updated.join('');
      if (joined.length === 6) {
        inputRefs.current[5]?.focus();
        submitOtpCode(joined);
      } else {
        inputRefs.current[Math.min(5, index + cleaned.length)]?.focus();
      }
      return;
    }

    const updated = [...digits];
    updated[index] = cleaned;
    setDigits(updated);
    setErrorMsg('');

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    const joined = updated.join('');
    if (joined.length === 6) {
      submitOtpCode(joined);
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const updated = [...digits];
        updated[index] = '';
        setDigits(updated);
      } else if (index > 0) {
        const updated = [...digits];
        updated[index - 1] = '';
        setDigits(updated);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const updated = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      updated[i] = pasted[i];
    }
    setDigits(updated);
    setErrorMsg('');
    if (pasted.length === 6) {
      inputRefs.current[5]?.focus();
      submitOtpCode(pasted);
    } else {
      inputRefs.current[Math.min(5, pasted.length)]?.focus();
    }
  };

  const handleResend = async () => {
    if (isResending || cooldownLeft > 0) return;

    setIsResending(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const res = await resendHandler({ email: email.trim().toLowerCase() });
      const data = res.data?.data || {};
      setExpiresLeft(data.otp_expires_in ?? 300);
      setCooldownLeft(data.resend_cooldown ?? 60);
      setDigits(['', '', '', '', '', '']);
      setRemainingAttempts(null);
      setIsInvalidated(false);
      setInfoMsg(res.data?.message || 'Mã OTP 6 số mới đã được gửi đến email của bạn.');
      setTimeout(() => inputRefs.current[0]?.focus(), 30);
    } catch (err) {
      const errData = err.response?.data;
      const errDetail = errData?.errors || {};
      if (errDetail?.error_code === 'OTP_COOLDOWN' && typeof errDetail?.retry_after === 'number') {
        setCooldownLeft(errDetail.retry_after);
      }
      if (errDetail?.error_code === 'ALREADY_VERIFIED') {
        setAlreadyVerified(true);
      }
      setErrorMsg(
        errData?.message ||
          'Không thể gửi lại mã OTP lúc này. Vui lòng thử lại sau ít phút.'
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitOtpCode(digits.join(''));
  };

  const isExpired = expiresLeft <= 0;
  const otpValue = digits.join('');

  return (
    <div className={`otp-step-wrapper ${compact ? 'otp-step-compact' : ''}`}>
      {/* Header icon & email info */}
      <div className="otp-header-box">
        <div className="otp-mail-icon">
          <i className="fa-solid fa-envelope-circle-check"></i>
        </div>
        <h3 className="otp-title">{title}</h3>
        <p className="otp-subtitle">
          Chúng tôi đã gửi mã xác thực gồm <strong>6 chữ số</strong> đến hộp thư{' '}
          <strong className="otp-email-badge">{maskEmail(email)}</strong>.
          <br />
          <span>Vui lòng kiểm tra cả hộp thư đến và thư mục Spam/Quảng cáo.</span>
        </p>
      </div>

      {/* Feedback alerts */}
      {errorMsg && (
        <div className="auth-alert-box error" style={{ marginBottom: '14px' }}>
          <i className="fa-solid fa-triangle-exclamation"></i>
          <div>
            <span>{errorMsg}</span>
            {typeof remainingAttempts === 'number' && remainingAttempts > 0 && !isInvalidated && (
              <div style={{ fontSize: '0.78rem', marginTop: '3px', opacity: 0.9 }}>
                Số lần thử còn lại cho mã hiện tại: <strong>{remainingAttempts}</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {infoMsg && (
        <div className="auth-alert-box success" style={{ marginBottom: '14px' }}>
          <i className="fa-solid fa-circle-info"></i>
          <span>{infoMsg}</span>
        </div>
      )}

      {/* OTP 6-box form */}
      <form onSubmit={handleFormSubmit} className="otp-form">
        <div
          className={`otp-inputs-row ${shakeTrigger ? 'otp-shake' : ''}`}
          onPaste={handlePaste}
        >
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              value={digit}
              disabled={isVerifying || alreadyVerified}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              aria-label={`Chữ số OTP thứ ${idx + 1}`}
              className={`otp-digit-input ${errorMsg ? 'has-error' : ''} ${digit ? 'is-filled' : ''}`}
            />
          ))}
        </div>

        {/* Countdown status */}
        <div className="otp-timer-row">
          {isInvalidated || isExpired ? (
            <span className="otp-timer-expired">
              <i className="fa-regular fa-clock"></i>{' '}
              {isExpired ? 'Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.' : 'Mã OTP hiện tại đã bị vô hiệu hóa.'}
            </span>
          ) : (
            <span className={`otp-timer-active ${expiresLeft <= 60 ? 'warning' : ''}`}>
              <i className="fa-regular fa-clock"></i> Mã có hiệu lực trong:{' '}
              <strong>{formatSeconds(expiresLeft)}</strong>
            </span>
          )}
        </div>

        {alreadyVerified ? (
          <button
            type="button"
            className="btn-auth-submit"
            onClick={onGoToLogin || onBack}
            style={{ width: '100%' }}
          >
            <span>Chuyển Đến Trang Đăng Nhập</span>
            <i className="fa-solid fa-arrow-right"></i>
          </button>
        ) : (
          <button
            type="submit"
            className="btn-auth-submit"
            disabled={isVerifying || otpValue.length < 6 || isExpired || isInvalidated}
            style={{ width: '100%' }}
          >
            {isVerifying ? (
              <>
                <i className="fa-solid fa-spinner fa-spin"></i>
                <span>{verifyingLabel}</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-shield-check"></i>
                <span>{submitLabel}</span>
              </>
            )}
          </button>
        )}
      </form>

      {/* Resend & Back actions */}
      <div className="otp-actions-footer">
        <div className="otp-resend-line">
          <span>Chưa nhận được mã? </span>
          <button
            type="button"
            onClick={handleResend}
            disabled={isResending || cooldownLeft > 0 || alreadyVerified}
            className={`otp-resend-btn ${isExpired || isInvalidated ? 'highlight' : ''}`}
          >
            {isResending ? (
              'Đang gửi lại...'
            ) : cooldownLeft > 0 ? (
              `Gửi lại mã sau ${cooldownLeft}s`
            ) : (
              'Gửi lại mã OTP mới'
            )}
          </button>
        </div>

        {onBack && (
          <button type="button" onClick={onBack} className="otp-back-btn">
            <i className="fa-solid fa-arrow-left"></i>
            <span>{backLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
