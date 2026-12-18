import React, { useState, useEffect } from 'react';
import { learningAPI } from '../../services/api';

export default function AdminPaymentsView() {
  const [summary, setSummary] = useState({
    total_orders: 0,
    paid_count: 0,
    pending_count: 0,
    failed_count: 0,
    total_revenue: 0,
  });
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [gatewayFilter, setGatewayFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [resolvingCode, setResolvingCode] = useState(null);
  const [actionToast, setActionToast] = useState(null);

  const showNotice = (type, text) => {
    setActionToast({ type, text });
    setTimeout(() => setActionToast(null), 4000);
  };

  const handleResolvePendingOrder = async (ord, actionType) => {
    const confirmText =
      actionType === 'CONFIRM'
        ? `Xác nhận đã nhận đủ ${Number(ord.amount || 0).toLocaleString('vi-VN')} đ cho đơn ${ord.order_code} (${ord.student_email}) và TỰ ĐỘNG MỞ KHÓA HỌC "${ord.course_title}"?`
        : `Bạn chắc chắn muốn HỦY đơn hàng đang chờ ${ord.order_code} (${ord.student_email})?`;
    if (!window.confirm(confirmText)) return;

    setResolvingCode(ord.order_code);
    try {
      const res = await learningAPI.adminPaymentOrderAction(ord.order_code, actionType);
      const msg = res.data?.message || (actionType === 'CONFIRM' ? 'Đã xác nhận thanh toán & mở khóa học!' : 'Đã hủy đơn hàng!');
      showNotice('success', msg);
      await fetchOrders();
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể xử lý đơn hàng. Vui lòng thử lại.';
      showNotice('error', msg);
    } finally {
      setResolvingCode(null);
    }
  };

  const fetchOrders = async () => {
    setIsLoading(true);
    try {
      const res = await learningAPI.getAdminPaymentOrders({
        status: statusFilter,
        gateway: gatewayFilter,
        search: searchQuery.trim(),
      });
      const data = res.data?.data || res.data || {};
      if (data.summary) setSummary(data.summary);
      if (Array.isArray(data.orders)) setOrders(data.orders);
    } catch (err) {
      console.warn('Could not load admin payment orders:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [statusFilter, gatewayFilter]);

  const statusBadge = (st) => {
    if (st === 'PAID') return { label: 'Đã thanh toán', bg: '#dcfce7', color: '#15803d' };
    if (st === 'PENDING') return { label: 'Đang chờ', bg: '#fef3c7', color: '#b45309' };
    if (st === 'CANCELLED') return { label: 'Đã hủy', bg: '#f1f5f9', color: '#475569' };
    return { label: st || 'Thất bại', bg: '#fee2e2', color: '#b91c1c' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)' }}>
            <i className="fa-solid fa-money-bill-transfer" style={{ color: '#059669', marginRight: '8px' }}></i>
            Giao Dịch Thanh Toán Tự Động & Doanh Thu
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Đối soát tự động qua Webhook SePay / PayOS và VNPay Sandbox (HMAC-SHA512).
          </p>
        </div>

        <button
          type="button"
          className="btn-outline"
          onClick={fetchOrders}
          disabled={isLoading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <i className={`fa-solid ${isLoading ? 'fa-circle-notch fa-spin' : 'fa-rotate'}`}></i>
          <span>Làm mới</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
        <div className="stat-counter-card">
          <div className="stat-counter-icon emerald">
            <i className="fa-solid fa-sack-dollar"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">TỔNG DOANH THU</span>
            <span className="stat-counter-val" style={{ fontSize: '1.25rem', color: '#059669' }}>
              {Number(summary.total_revenue || 0).toLocaleString('vi-VN')} đ
            </span>
            <span className="stat-counter-sub">Đã xác nhận tự động</span>
          </div>
        </div>

        <div className="stat-counter-card">
          <div className="stat-counter-icon sky">
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">GIAO DỊCH THÀNH CÔNG</span>
            <span className="stat-counter-val">{summary.paid_count}</span>
            <span className="stat-counter-sub">Trên tổng {summary.total_orders} đơn</span>
          </div>
        </div>

        <div className="stat-counter-card">
          <div className="stat-counter-icon orange">
            <i className="fa-solid fa-hourglass-half"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">ĐANG CHỜ WEBHOOK</span>
            <span className="stat-counter-val">{summary.pending_count}</span>
            <span className="stat-counter-sub">Chưa nhận biến động</span>
          </div>
        </div>

        <div className="stat-counter-card">
          <div className="stat-counter-icon purple">
            <i className="fa-solid fa-ban"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">THẤT BẠI / HỦY</span>
            <span className="stat-counter-val">{summary.failed_count}</span>
            <span className="stat-counter-sub">Hủy tại cổng / Lỗi</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && fetchOrders()}
          placeholder="Tìm theo mã đơn (TL...), email học viên, tên khóa học..."
          style={{
            flex: 1,
            minWidth: '220px',
            padding: '9px 12px',
            borderRadius: '8px',
            border: '1px solid var(--border-color)',
            fontSize: '0.85rem',
          }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.84rem' }}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="PAID">Đã thanh toán</option>
          <option value="PENDING">Đang chờ</option>
          <option value="CANCELLED">Đã hủy</option>
          <option value="FAILED">Thất bại</option>
        </select>
        <select
          value={gatewayFilter}
          onChange={(e) => setGatewayFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.84rem' }}
        >
          <option value="ALL">Mọi cổng thanh toán</option>
          <option value="SEPAY_VIETQR">VietQR (SePay)</option>
          <option value="VNPAY">VNPay Sandbox</option>
          <option value="PAYOS">PayOS</option>
        </select>
        <button type="button" className="btn-primary" onClick={fetchOrders} style={{ padding: '9px 16px' }}>
          Tìm kiếm
        </button>
      </div>

      {/* Giải thích nhanh về trạng thái Đang chờ (PENDING) */}
      <div
        style={{
          padding: '12px 16px',
          borderRadius: '10px',
          backgroundColor: '#fffbeb',
          border: '1px solid #fde68a',
          color: '#92400e',
          fontSize: '0.82rem',
          lineHeight: 1.55,
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
        }}
      >
        <i className="fa-solid fa-circle-info" style={{ color: '#d97706', marginTop: '3px', flexShrink: 0 }}></i>
        <div>
          <strong>Về trạng thái "Đang chờ (PENDING)":</strong> Xuất hiện khi học viên vừa bấm tạo mã QR / mở cổng VNPay nhưng <em>chưa hoàn tất chuyển khoản</em>, thoát giữa chừng, hoặc đã chuyển khoản nhưng ghi sai mã đơn hàng nên Webhook chưa khớp tự động. Khi tiền về đúng mã đơn, Webhook tự động đổi sang <strong>Đã thanh toán</strong> và mở khóa học. Trường hợp cần xử lý thủ công (học viên đã chuyển tiền nhưng sai cú pháp, hoặc bỏ đơn), Admin có thể bấm <strong>Xác nhận đã thu</strong> hoặc <strong>Hủy đơn</strong> ngay tại dòng tương ứng.
        </div>
      </div>

      {actionToast && (
        <div
          style={{
            padding: '10px 16px',
            borderRadius: '8px',
            backgroundColor: actionToast.type === 'error' ? '#fee2e2' : '#dcfce7',
            color: actionToast.type === 'error' ? '#b91c1c' : '#15803d',
            border: `1px solid ${actionToast.type === 'error' ? '#fca5a5' : '#86efac'}`,
            fontWeight: '700',
            fontSize: '0.84rem',
          }}
        >
          {actionToast.text}
        </div>
      )}

      {/* Orders Table */}
      <div style={{ overflowX: 'auto', backgroundColor: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: '#475569' }}>
              <th style={{ padding: '12px 14px' }}>Mã đơn</th>
              <th style={{ padding: '12px 14px' }}>Học viên</th>
              <th style={{ padding: '12px 14px' }}>Khóa học</th>
              <th style={{ padding: '12px 14px' }}>Cổng TT</th>
              <th style={{ padding: '12px 14px' }}>Số tiền</th>
              <th style={{ padding: '12px 14px' }}>Mã GD / NH</th>
              <th style={{ padding: '12px 14px' }}>Trạng thái</th>
              <th style={{ padding: '12px 14px' }}>Thời gian</th>
              <th style={{ padding: '12px 14px', textAlign: 'right' }}>Xử lý</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {isLoading ? 'Đang tải danh sách giao dịch...' : 'Chưa có giao dịch thanh toán nào.'}
                </td>
              </tr>
            ) : (
              orders.map((ord) => {
                const badge = statusBadge(ord.status);
                const isPending = ord.status === 'PENDING' || ord.status === 'EXPIRED';
                const isBusy = resolvingCode === ord.order_code;
                return (
                  <tr key={ord.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '11px 14px', fontWeight: '800', color: '#0284c7' }}>{ord.order_code}</td>
                    <td style={{ padding: '11px 14px' }}>
                      <div style={{ fontWeight: '700', color: '#0f172a' }}>{ord.student_name}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{ord.student_email}</div>
                    </td>
                    <td style={{ padding: '11px 14px', fontWeight: '600', maxWidth: '220px' }}>{ord.course_title}</td>
                    <td style={{ padding: '11px 14px', fontSize: '0.78rem' }}>
                      {ord.gateway === 'VNPAY' ? 'VNPay Sandbox' : ord.gateway === 'PAYOS' ? 'PayOS' : 'VietQR (SePay)'}
                    </td>
                    <td style={{ padding: '11px 14px', fontWeight: '800', color: '#ea580c' }}>
                      {Number(ord.amount || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td style={{ padding: '11px 14px', fontSize: '0.76rem', color: '#475569' }}>
                      <div>{ord.gateway_transaction_id || '--'}</div>
                      {ord.bank_code && <div style={{ color: '#0284c7' }}>{ord.bank_code}</div>}
                    </td>
                    <td style={{ padding: '11px 14px' }}>
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: '999px',
                          backgroundColor: badge.bg,
                          color: badge.color,
                          fontSize: '0.74rem',
                          fontWeight: '800',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td style={{ padding: '11px 14px', fontSize: '0.76rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                      {new Date(ord.paid_at || ord.created_at).toLocaleString('vi-VN')}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {isPending ? (
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleResolvePendingOrder(ord, 'CONFIRM')}
                            style={{
                              padding: '4px 9px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: '#16a34a',
                              color: '#ffffff',
                              fontSize: '0.74rem',
                              fontWeight: '700',
                              cursor: isBusy ? 'wait' : 'pointer',
                            }}
                            title="Xác nhận đã nhận tiền và mở khóa học cho học viên"
                          >
                            ✓ Xác nhận
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleResolvePendingOrder(ord, 'CANCEL')}
                            style={{
                              padding: '4px 9px',
                              borderRadius: '6px',
                              border: '1px solid #fca5a5',
                              backgroundColor: '#ffffff',
                              color: '#dc2626',
                              fontSize: '0.74rem',
                              fontWeight: '700',
                              cursor: isBusy ? 'wait' : 'pointer',
                            }}
                            title="Hủy đơn hàng đang chờ"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
