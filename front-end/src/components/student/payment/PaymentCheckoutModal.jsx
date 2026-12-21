import React, { useState, useEffect, useRef } from 'react';
import { learningAPI } from '../../../services/api';

/**
 * PaymentCheckoutModal - Cổng Thanh Toán Tự Động 100% (SePay/PayOS VietQR Webhook & VNPay Sandbox HMAC-SHA512)
 * - SEPAY_VIETQR: Sinh mã đơn hàng duy nhất (TL...), hiển thị QR VietQR và tự động Polling trạng thái mỗi 3s.
 * - VNPAY: Sinh URL ký số HMAC-SHA512 chuyển hướng sang cổng VNPay Sandbox (hoặc Demo Simulator nếu chưa cấu hình Merchant Key).
 */
export default function PaymentCheckoutModal({ isOpen, onClose, course, user, onPaymentSuccess }) {
  const [paymentMethod, setPaymentMethod] = useState('SEPAY_VIETQR'); // 'SEPAY_VIETQR' | 'VNPAY'
  const [orderInfo, setOrderInfo] = useState(null);
  const [qrUrl, setQrUrl] = useState('');
  const [bankConfig, setBankConfig] = useState({
    bank_id: 'MB',
    bank_name: 'MB Bank (Ngân hàng TMCP Quân Đội)',
    account_no: '0898165109',
    account_name: 'LE VAN THAI',
  });
  const [gatewayConfig, setGatewayConfig] = useState({
    vnpay_configured: false,
    sepay_configured: false,
    payos_configured: false,
    simulator_enabled: true,
  });

  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedField, setCopiedField] = useState(null);
  const [qrLoaded, setQrLoaded] = useState(false);
  const [qrError, setQrError] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(900);

  const pollTimerRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const hasTriggeredSuccessRef = useRef(false);

  const stopTimers = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  };

  // Khởi tạo đơn hàng thanh toán trên Backend mỗi khi mở modal hoặc đổi cổng thanh toán
  const initOrder = async (gateway) => {
    if (!course?.id) return;
    stopTimers();
    setIsCreatingOrder(true);
    setErrorMsg('');
    setIsPaid(false);
    setQrLoaded(false);
    setQrError(false);
    hasTriggeredSuccessRef.current = false;

    const returnUrl = `${window.location.origin}/#/payment-result`;
    try {
      const res = await learningAPI.createPaymentOrder(course.id, gateway, returnUrl);
      const data = res.data?.data || res.data || {};
      const order = data.order || null;
      setOrderInfo(order);
      if (data.qr_url) setQrUrl(data.qr_url);
      if (data.bank_config) setBankConfig(data.bank_config);
      if (data.gateway_config) setGatewayConfig(data.gateway_config);

      if (order?.expires_at) {
        const diffSec = Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000));
        setSecondsLeft(diffSec || 900);
      } else {
        setSecondsLeft(900);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.detail ||
        'Không thể khởi tạo đơn hàng thanh toán. Vui lòng thử lại.';
      setErrorMsg(msg);
      setOrderInfo(null);
    } finally {
      setIsCreatingOrder(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !course) {
      stopTimers();
      setOrderInfo(null);
      setIsPaid(false);
      setErrorMsg('');
      hasTriggeredSuccessRef.current = false;
      return;
    }
    initOrder(paymentMethod);
    return () => stopTimers();
  }, [isOpen, course?.id, paymentMethod]);

  // Tự động Polling trạng thái đơn hàng mỗi 3 giây khi đang chờ Webhook tiền về (SePay / PayOS)
  useEffect(() => {
    if (!isOpen || !orderInfo?.order_code || isPaid || paymentMethod !== 'SEPAY_VIETQR') {
      return;
    }

    const checkOrderStatus = async () => {
      try {
        const res = await learningAPI.getPaymentStatus(orderInfo.order_code);
        const liveOrder = res.data?.data || res.data;
        if (liveOrder?.status === 'PAID' && !hasTriggeredSuccessRef.current) {
          hasTriggeredSuccessRef.current = true;
          stopTimers();
          setOrderInfo(liveOrder);
          setIsPaid(true);
          setTimeout(() => {
            if (onPaymentSuccess) onPaymentSuccess(course, liveOrder);
            onClose();
          }, 1500);
        }
      } catch (e) {
        // Bỏ qua lỗi mạng tạm thời giữa các lần polling
      }
    };

    pollTimerRef.current = setInterval(checkOrderStatus, 3000);
    countdownTimerRef.current = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => stopTimers();
  }, [isOpen, orderInfo?.order_code, isPaid, paymentMethod]);

  if (!isOpen || !course) return null;

  const priceNum = Math.max(0, Number(orderInfo?.amount ?? course.price ?? 299000));
  const formattedPrice = priceNum.toLocaleString('vi-VN') + ' đ';

  const formatCountdown = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    }
  };

  // Chuyển hướng sang Cổng VNPay Sandbox thật
  const handleRedirectVNPay = () => {
    if (!orderInfo?.payment_url) return;
    window.location.href = orderInfo.payment_url;
  };

  // Mô phỏng Webhook / Kết quả VNPay Sandbox trên môi trường Localhost Demo
  const handleSimulateGateway = async (outcome = 'PAID') => {
    if (!orderInfo?.order_code || isSimulating) return;
    setIsSimulating(true);
    setErrorMsg('');
    try {
      const returnUrl = `${window.location.origin}/#/payment-result`;
      const res = await learningAPI.simulatePayment(orderInfo.order_code, outcome, returnUrl);
      const data = res.data?.data || res.data || {};

      if (paymentMethod === 'VNPAY' && data.redirect_url) {
        // Điều hướng sang đúng URL trả về của VNPay chứa vnp_SecureHash HMAC-SHA512 để kiểm chứng chữ ký
        onClose();
        window.location.href = data.redirect_url;
        return;
      }

      if (data.order?.status === 'PAID' && !hasTriggeredSuccessRef.current) {
        hasTriggeredSuccessRef.current = true;
        stopTimers();
        setOrderInfo(data.order);
        setIsPaid(true);
        setTimeout(() => {
          if (onPaymentSuccess) onPaymentSuccess(course, data.order);
          onClose();
        }, 1400);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể mô phỏng phản hồi cổng thanh toán.');
    } finally {
      setIsSimulating(false);
    }
  };

  // Kiểm tra trạng thái thủ công ngay lập tức
  const handleManualCheckNow = async () => {
    if (!orderInfo?.order_code) return;
    try {
      const res = await learningAPI.getPaymentStatus(orderInfo.order_code);
      const liveOrder = res.data?.data || res.data;
      if (liveOrder?.status === 'PAID' && !hasTriggeredSuccessRef.current) {
        hasTriggeredSuccessRef.current = true;
        stopTimers();
        setOrderInfo(liveOrder);
        setIsPaid(true);
        setTimeout(() => {
          if (onPaymentSuccess) onPaymentSuccess(course, liveOrder);
          onClose();
        }, 1200);
      } else {
        setErrorMsg('Hệ thống chưa nhận được tín hiệu Webhook tiền vào cho mã đơn này. Nếu vừa chuyển khoản, vui lòng đợi 3–5 giây.');
      }
    } catch (err) {
      setErrorMsg('Không thể kiểm tra trạng thái đơn hàng.');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 140,
        padding: '16px',
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface, #ffffff)',
          borderRadius: '18px',
          maxWidth: '560px',
          width: '100%',
          maxHeight: '93vh',
          overflowY: 'auto',
          padding: '22px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          border: '1px solid rgba(226, 232, 240, 0.85)',
        }}
      >
        {/* Top Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '11px',
                backgroundColor: isPaid ? '#10b981' : '#ecfdf5',
                color: isPaid ? '#ffffff' : '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.25rem',
                border: '1px solid #a7f3d0',
              }}
            >
              <i className={`fa-solid ${isPaid ? 'fa-circle-check' : 'fa-shield-halved'}`}></i>
            </div>
            <div>
              <h3 style={{ fontSize: '1.12rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                Thanh Toán Tự Động Khóa Học
              </h3>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                Xác thực Webhook / HMAC-SHA512 • Mở khóa tức thì 24/7
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopTimers();
              onClose();
            }}
            disabled={isSimulating}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#f1f5f9',
              color: '#64748b',
              fontSize: '1.1rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {/* Paid Celebration Banner */}
        {isPaid && (
          <div
            style={{
              padding: '20px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
              border: '2px solid #10b981',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <i className="fa-solid fa-circle-check" style={{ fontSize: '2.6rem', color: '#059669' }}></i>
            <div style={{ fontSize: '1.08rem', fontWeight: '900', color: '#065f46' }}>
              Thanh Toán Thành Công!
            </div>
            <div style={{ fontSize: '0.84rem', color: '#047857' }}>
              Hệ thống đã nhận xác nhận tự động cho đơn <strong>{orderInfo?.order_code}</strong> và đang mở khóa học ngay cho bạn...
            </div>
          </div>
        )}

        {/* Course Summary Card */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            display: 'flex',
            gap: '12px',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              width: '74px',
              height: '52px',
              borderRadius: '8px',
              overflow: 'hidden',
              backgroundColor: '#0284c7',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {course.thumbnail_url ? (
              <img src={course.thumbnail_url} alt="Thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <i className="fa-solid fa-graduation-cap" style={{ color: 'white', fontSize: '1.2rem' }}></i>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase' }}>
                CEFR {course.level || 'B1'}
              </span>
              {orderInfo?.order_code && (
                <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#6d28d9', backgroundColor: '#f3e8ff', padding: '1px 7px', borderRadius: '999px' }}>
                  Mã đơn: {orderInfo.order_code}
                </span>
              )}
            </div>
            <strong
              style={{
                display: 'block',
                fontSize: '0.88rem',
                color: '#0f172a',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {course.title}
            </strong>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '2px' }}>
              <span style={{ fontSize: '0.96rem', fontWeight: '900', color: '#ea580c' }}>{formattedPrice}</span>
              {course.original_price && Number(course.original_price) > priceNum && (
                <span style={{ fontSize: '0.78rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                  {Number(course.original_price).toLocaleString('vi-VN')} đ
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Gateway Selector */}
        {!isPaid && (
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: '800', display: 'block', marginBottom: '8px', color: '#334155' }}>
              Chọn cổng thanh toán tự động:
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {[
                {
                  id: 'SEPAY_VIETQR',
                  label: 'VietQR Webhook (SePay)',
                  sub: 'Quét QR tự động kích hoạt 3–5s',
                  icon: 'fa-qrcode',
                  color: '#059669',
                },
                {
                  id: 'VNPAY',
                  label: 'VNPay Sandbox',
                  sub: 'Thẻ ATM / QR / Ví VNPay (HMAC)',
                  icon: 'fa-credit-card',
                  color: '#0284c7',
                },
              ].map((pm) => {
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    disabled={isCreatingOrder || isSimulating}
                    onClick={() => setPaymentMethod(pm.id)}
                    style={{
                      padding: '11px 10px',
                      borderRadius: '10px',
                      border: '2px solid',
                      borderColor: active ? pm.color : '#e2e8f0',
                      backgroundColor: active ? (pm.id === 'VNPAY' ? '#f0f9ff' : '#ecfdf5') : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <i className={`fa-solid ${pm.icon}`} style={{ color: pm.color, fontSize: '1.15rem' }}></i>
                    <span style={{ fontSize: '0.84rem', fontWeight: active ? '800' : '600', color: '#0f172a' }}>
                      {pm.label}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', textAlign: 'center' }}>{pm.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {errorMsg && (
          <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: '0.8rem', fontWeight: '600' }}>
            <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '6px' }}></i>
            {errorMsg}
          </div>
        )}

        {isCreatingOrder && !isPaid && (
          <div style={{ padding: '28px 16px', textAlign: 'center', color: '#64748b', fontSize: '0.86rem' }}>
            <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: '1.8rem', color: '#0284c7', marginBottom: '8px', display: 'block' }}></i>
            Đang khởi tạo mã giao dịch bảo mật trên máy chủ...
          </div>
        )}

        {/* VIEW 1: SEPAY / PAYOS VIETQR WEBHOOK TỰ ĐỘNG */}
        {!isPaid && !isCreatingOrder && orderInfo && paymentMethod === 'SEPAY_VIETQR' && (
          <div
            style={{
              padding: '15px',
              backgroundColor: '#f8fafc',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            {/* Polling Live Indicator */}
            <div
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                flexWrap: 'wrap',
                padding: '8px 12px',
                borderRadius: '8px',
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                fontSize: '0.78rem',
                color: '#065f46',
                fontWeight: '700',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-circle-notch fa-spin" style={{ color: '#059669' }}></i>
                <span>Đang tự động đối soát Webhook ngân hàng...</span>
              </span>
              <span style={{ color: '#047857' }}>Hết hạn sau: {formatCountdown(secondsLeft)}</span>
            </div>

            {/* Khung ảnh QR */}
            <div
              style={{
                position: 'relative',
                width: '206px',
                height: '206px',
                backgroundColor: '#ffffff',
                padding: '8px',
                borderRadius: '12px',
                border: '2px solid #cbd5e1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {qrUrl && !qrError ? (
                <img
                  src={qrUrl}
                  alt="VietQR Payment Code"
                  onLoad={() => setQrLoaded(true)}
                  onError={() => setQrError(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: qrLoaded ? 'block' : 'none' }}
                />
              ) : null}
              {(!qrLoaded || qrError) && (
                <div style={{ textAlign: 'center', color: '#64748b' }}>
                  <i className="fa-solid fa-qrcode" style={{ fontSize: '2.8rem', color: '#059669', marginBottom: '6px' }}></i>
                  <div style={{ fontSize: '0.72rem' }}>{qrError ? 'Không tải được ảnh QR' : 'Đang tạo mã VietQR...'}</div>
                </div>
              )}
            </div>

            {/* Thông tin chuyển khoản chuẩn mã đơn duy nhất */}
            <div
              style={{
                width: '100%',
                backgroundColor: '#ffffff',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                padding: '10px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                fontSize: '0.8rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Ngân hàng:</span>
                <strong style={{ color: '#0f172a', textAlign: 'right' }}>{bankConfig.bank_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                <strong style={{ color: '#0f172a' }}>{bankConfig.account_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Số tài khoản:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong style={{ color: '#0284c7' }}>{bankConfig.account_no}</strong>
                  <button
                    type="button"
                    onClick={() => handleCopy(bankConfig.account_no, 'stk')}
                    style={{ padding: '2px 7px', fontSize: '0.7rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#f1f5f9', cursor: 'pointer' }}
                  >
                    {copiedField === 'stk' ? '✓ Đã chép' : 'Sao chép'}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Số tiền chính xác:</span>
                <strong style={{ color: '#ea580c', fontSize: '0.94rem' }}>{formattedPrice}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ color: '#64748b' }}>Nội dung CK (bắt buộc):</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong style={{ color: '#059669', backgroundColor: '#ecfdf5', padding: '3px 9px', borderRadius: '5px', letterSpacing: '0.6px' }}>
                    {orderInfo.transfer_content}
                  </strong>
                  <button
                    type="button"
                    onClick={() => handleCopy(orderInfo.transfer_content, 'nd')}
                    style={{ padding: '2px 7px', fontSize: '0.7rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#f1f5f9', cursor: 'pointer' }}
                  >
                    {copiedField === 'nd' ? '✓ Đã chép' : 'Sao chép'}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ width: '100%', fontSize: '0.74rem', color: '#475569', lineHeight: '1.5' }}>
              • Khi chuyển khoản đúng mã <strong>{orderInfo.transfer_content}</strong>, SePay/PayOS Webhook tự động kích hoạt khóa học sau 3–5 giây mà <strong>không cần Admin duyệt</strong>.
            </div>

            {gatewayConfig.simulator_enabled && (
              <div
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: '#eff6ff',
                  border: '1px dashed #93c5fd',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: '0.74rem', color: '#1e40af' }}>
                  <strong>Localhost Sandbox:</strong>{' '}
                  {gatewayConfig.sepay_configured ? 'SePay Key đã cấu hình.' : 'Chế độ giả lập Webhook (không cần chuyển tiền thật).'}
                </div>
                <button
                  type="button"
                  disabled={isSimulating}
                  onClick={() => handleSimulateGateway('PAID')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: '700',
                    cursor: isSimulating ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isSimulating ? 'Đang bắn Webhook...' : '⚡ Giả lập Webhook Tiền Về'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: CỔNG THANH TOÁN VNPAY SANDBOX (HMAC-SHA512) */}
        {!isPaid && !isCreatingOrder && orderInfo && paymentMethod === 'VNPAY' && (
          <div
            style={{
              padding: '16px',
              backgroundColor: '#f8fafc',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              fontSize: '0.82rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: '800' }}>
              <i className="fa-solid fa-shield-check"></i>
              <span>Cổng Thanh Toán Trực Tuyến VNPay Sandbox (v2.1.0 • HMAC-SHA512)</span>
            </div>

            <div style={{ padding: '12px 14px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Mã tham chiếu (vnp_TxnRef):</span>
                <strong style={{ color: '#0f172a' }}>{orderInfo.order_code}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Số tiền thanh toán:</span>
                <strong style={{ color: '#ea580c', fontSize: '0.96rem' }}>{formattedPrice}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Trạng thái cấu hình Merchant:</span>
                <span
                  style={{
                    fontWeight: '700',
                    color: gatewayConfig.vnpay_configured ? '#059669' : '#d97706',
                  }}
                >
                  {gatewayConfig.vnpay_configured ? '✓ Đã kết nối VNPay Sandbox' : 'Demo Local (Chưa điền TMN_CODE)'}
                </span>
              </div>
            </div>

            {gatewayConfig.vnpay_configured ? (
              <div style={{ fontSize: '0.76rem', color: '#475569', lineHeight: '1.5' }}>
                Hệ thống sẽ chuyển hướng bạn sang trang VNPay Sandbox (có thể dùng thẻ test <strong>NCB · 9704198526191432198 · NGUYEN VAN A · 07/15 · OTP 123456</strong>). Sau khi xác nhận, VNPay sẽ tự động trả về và mở khóa học ngay!
              </div>
            ) : (
              <div style={{ fontSize: '0.76rem', color: '#475569', lineHeight: '1.5' }}>
                Khi điền <code>VNPAY_TMN_CODE</code> và <code>VNPAY_HASH_SECRET</code> trong <code>.env</code>, nút bên dưới sẽ chuyển thẳng sang <code>sandbox.vnpayment.vn</code>. Hiện tại bạn có thể test trực tiếp luồng trả về có chữ ký <strong>HMAC-SHA512</strong> ngay tại đây:
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {gatewayConfig.vnpay_configured && (
                <button
                  type="button"
                  onClick={handleRedirectVNPay}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0284c7 0%, #1d4ed8 100%)',
                    color: '#ffffff',
                    fontWeight: '800',
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="fa-solid fa-up-right-from-square"></i>
                  <span>Thanh Toán Qua VNPay Sandbox ({formattedPrice})</span>
                </button>
              )}

              {gatewayConfig.simulator_enabled && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={isSimulating}
                    onClick={() => handleSimulateGateway('PAID')}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#059669',
                      color: '#ffffff',
                      fontWeight: '700',
                      fontSize: '0.8rem',
                      cursor: isSimulating ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <i className="fa-solid fa-circle-check" style={{ marginRight: '5px' }}></i>
                    Test VNPay Thành Công (00)
                  </button>
                  <button
                    type="button"
                    disabled={isSimulating}
                    onClick={() => handleSimulateGateway('CANCELLED')}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #fecaca',
                      backgroundColor: '#fef2f2',
                      color: '#dc2626',
                      fontWeight: '700',
                      fontSize: '0.8rem',
                      cursor: isSimulating ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <i className="fa-solid fa-ban" style={{ marginRight: '5px' }}></i>
                    Test Hủy Giao Dịch (24)
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        {!isPaid && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '2px' }}>
            <button
              type="button"
              onClick={() => {
                stopTimers();
                onClose();
              }}
              disabled={isSimulating}
              style={{
                padding: '9px 18px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Đóng
            </button>

            {paymentMethod === 'SEPAY_VIETQR' && orderInfo && (
              <button
                type="button"
                onClick={handleManualCheckNow}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  fontWeight: '700',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <i className="fa-solid fa-arrows-rotate"></i>
                <span>Kiểm tra giao dịch ngay</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
