import React, { useEffect, useState } from 'react';
import { learningAPI } from '../../../services/api';

/**
 * PaymentResultView - Trang tiếp nhận Return URL từ VNPay Sandbox (#/payment-result?vnp_...)
 * Tự động gửi toàn bộ tham số về Backend kiểm chứng chữ ký HMAC-SHA512 và mở khóa học ngay lập tức.
 */
export default function PaymentResultView({ onStartCourse, onBackToCourses }) {
  const [statusState, setStatusState] = useState('verifying'); // 'verifying' | 'success' | 'failed'
  const [message, setMessage] = useState('Đang xác thực chữ ký giao dịch từ cổng thanh toán VNPay...');
  const [order, setOrder] = useState(null);

  useEffect(() => {
    const extractParams = () => {
      const merged = {};
      // Đọc query từ search (?vnp_...) hoặc sau hash (#/payment-result?vnp_...)
      const sources = [];
      if (window.location.search) {
        sources.push(window.location.search.replace(/^\?/, ''));
      }
      const hash = window.location.hash || '';
      const qIdx = hash.indexOf('?');
      if (qIdx !== -1) {
        sources.push(hash.slice(qIdx + 1));
      }

      sources.forEach((raw) => {
        const sp = new URLSearchParams(raw);
        for (const [k, v] of sp.entries()) {
          if (k.startsWith('vnp_')) merged[k] = v;
        }
      });
      return merged;
    };

    const verifyPayment = async () => {
      const vnpParams = extractParams();
      if (!vnpParams.vnp_TxnRef || !vnpParams.vnp_SecureHash) {
        setStatusState('failed');
        setMessage('Không tìm thấy thông tin chữ ký giao dịch VNPay trong đường dẫn.');
        return;
      }

      try {
        const res = await learningAPI.verifyVNPayReturn(vnpParams);
        const verifiedOrder = res.data?.data || res.data || null;
        setOrder(verifiedOrder);
        setStatusState('success');
        setMessage(res.data?.message || 'Thanh toán thành công! Khóa học đã được mở khóa.');
      } catch (err) {
        const errData = err.response?.data;
        if (errData?.errors?.order) {
          setOrder(errData.errors.order);
        }
        setStatusState('failed');
        setMessage(errData?.message || 'Xác thực thanh toán chưa thành công hoặc giao dịch đã bị hủy.');
      }
    };

    verifyPayment();
  }, []);

  return (
    <div style={{ maxWidth: '620px', margin: '36px auto', padding: '0 16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '32px 28px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        {statusState === 'verifying' && (
          <>
            <div style={{ width: '72px', height: '72px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem' }}>
              <i className="fa-solid fa-circle-notch fa-spin"></i>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: '900', color: '#0f172a' }}>
              Đang Xác Thực Thanh Toán
            </h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b' }}>{message}</p>
          </>
        )}

        {statusState === 'success' && (
          <>
            <div style={{ width: '76px', height: '76px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.3rem' }}>
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900', color: '#065f46' }}>
              Thanh Toán Thành Công!
            </h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: '1.55' }}>{message}</p>
          </>
        )}

        {statusState === 'failed' && (
          <>
            <div style={{ width: '76px', height: '76px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.3rem' }}>
              <i className="fa-solid fa-circle-xmark"></i>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900', color: '#991b1b' }}>
              Thanh Toán Chưa Hoàn Tất
            </h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b', lineHeight: '1.55' }}>{message}</p>
          </>
        )}

        {order && (
          <div
            style={{
              width: '100%',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              fontSize: '0.84rem',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: '#64748b' }}>Mã đơn hàng:</span>
              <strong style={{ color: '#0f172a' }}>{order.order_code}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: '#64748b' }}>Khóa học:</span>
              <strong style={{ color: '#0f172a', textAlign: 'right' }}>{order.course_title}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: '#64748b' }}>Số tiền:</span>
              <strong style={{ color: '#ea580c' }}>{Number(order.amount || 0).toLocaleString('vi-VN')} đ</strong>
            </div>
            {order.gateway_transaction_id && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Mã giao dịch cổng:</span>
                <strong style={{ color: '#0284c7' }}>{order.gateway_transaction_id}</strong>
              </div>
            )}
            {order.bank_code && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Ngân hàng:</span>
                <strong>{order.bank_code}</strong>
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '6px' }}>
          {statusState === 'success' && order?.course_id && (
            <button
              type="button"
              onClick={() =>
                onStartCourse &&
                onStartCourse({
                  id: order.course_id,
                  title: order.course_title,
                  slug: order.course_slug,
                })
              }
              style={{
                padding: '11px 22px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#059669',
                color: '#ffffff',
                fontWeight: '800',
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <i className="fa-solid fa-play"></i>
              <span>Vào Học Ngay</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBackToCourses}
            style={{
              padding: '11px 20px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            Về Danh Mục Khóa Học
          </button>
        </div>
      </div>
    </div>
  );
}
