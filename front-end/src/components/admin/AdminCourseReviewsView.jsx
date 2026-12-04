import React, { useState, useEffect, useMemo } from 'react';
import { courseAPI } from '../../services/api';
import Pagination from '../common/Pagination';

const renderStars = (rating, size = '0.88rem') => {
  const num = Number(rating) || 0;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: size, color: '#f59e0b' }}>
      {[1, 2, 3, 4, 5].map((star) => {
        if (num >= star) return <i key={star} className="fa-solid fa-star"></i>;
        if (num >= star - 0.5) return <i key={star} className="fa-solid fa-star-half-stroke"></i>;
        return <i key={star} className="fa-regular fa-star" style={{ color: '#cbd5e1' }}></i>;
      })}
    </span>
  );
};

const getQualityBadge = (avg, totalReviews) => {
  if (!totalReviews || totalReviews === 0) {
    return { label: 'Chưa có đánh giá', bg: '#f1f5f9', color: '#64748b' };
  }
  if (avg >= 4.5) return { label: 'Xuất sắc', bg: '#dcfce7', color: '#15803d' };
  if (avg >= 3.8) return { label: 'Tốt', bg: '#e0f2fe', color: '#0369a1' };
  if (avg >= 3.0) return { label: 'Khá', bg: '#fef3c7', color: '#b45309' };
  return { label: 'Cần cải thiện', bg: '#fee2e2', color: '#b91c1c' };
};

export function CourseReviewsDetailModal({ isOpen, course, onClose, onReviewsChanged, onToast }) {
  const [loading, setLoading] = useState(false);
  const [reviewData, setReviewData] = useState(null);
  const [starFilter, setStarFilter] = useState('ALL');
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const loadReviews = async () => {
    if (!course?.id) return;
    setLoading(true);
    try {
      const res = await courseAPI.getCourseReviews(course.id);
      const data = res.data?.data || res.data;
      setReviewData(data);
    } catch (err) {
      console.error('Failed to load course reviews:', err);
      setReviewData({ average_rating: 0, total_reviews: 0, star_breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, reviews: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && course?.id) {
      setStarFilter('ALL');
      setConfirmDeleteId(null);
      loadReviews();
    }
  }, [isOpen, course?.id]);

  if (!isOpen || !course) return null;

  const reviewsList = reviewData?.reviews || [];
  const totalReviews = reviewData?.total_reviews ?? course.total_reviews ?? 0;
  const averageRating = totalReviews > 0 ? Number(reviewData?.average_rating ?? course.average_rating ?? 0) : 0;
  const breakdown = reviewData?.star_breakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  const filteredReviews = starFilter === 'ALL'
    ? reviewsList
    : reviewsList.filter((r) => Number(r.rating) === Number(starFilter));

  const handleDeleteReview = async (reviewId) => {
    setDeletingId(reviewId);
    try {
      await courseAPI.deleteCourseReview(course.id, reviewId);
      setConfirmDeleteId(null);
      await loadReviews();
      if (onReviewsChanged) onReviewsChanged();
      if (onToast) onToast({ type: 'success', text: 'Đã xóa đánh giá khóa học.' });
    } catch (err) {
      if (onToast) onToast({ type: 'error', text: 'Không thể xóa đánh giá. Vui lòng thử lại.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 160,
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderRadius: 'var(--radius-lg)',
          maxWidth: '760px',
          width: '100%',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-xl)',
          border: '1px solid var(--border-color)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            backgroundColor: '#fffbeb',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-star" style={{ color: '#f59e0b' }}></i>
              <span>Thống Kê & Chi Tiết Đánh Giá Khóa Học</span>
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#475569', fontWeight: '600' }}>
              {course.title} · <span style={{ color: '#0284c7' }}>CEFR {course.level || 'B1'}</span> · GV: {course.teacher?.full_name || course.teacher_name || 'Chưa gán'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', fontSize: '1.15rem', color: '#64748b', cursor: 'pointer', padding: '4px' }}
            title="Đóng"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '20px 22px', overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-muted)' }}>
              <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '1.5rem', color: '#f59e0b', marginBottom: '10px' }}></i>
              <div style={{ fontSize: '0.88rem', fontWeight: '600' }}>Đang tải thống kê đánh giá từ CSDL...</div>
            </div>
          ) : (
            <>
              {/* Rating Summary & Star Breakdown */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(180px, 210px) 1fr',
                  gap: '20px',
                  padding: '16px 18px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-subtle, #f8fafc)',
                  border: '1px solid var(--border-color)',
                  marginBottom: '18px',
                  alignItems: 'center',
                }}
              >
                <div style={{ textAlign: 'center', borderRight: '1px solid var(--border-color)', paddingRight: '16px' }}>
                  <div style={{ fontSize: '2.5rem', fontWeight: '900', color: totalReviews > 0 ? '#d97706' : '#94a3b8', lineHeight: 1 }}>
                    {totalReviews > 0 ? averageRating.toFixed(1) : '—'}
                  </div>
                  <div style={{ margin: '8px 0 6px' }}>{renderStars(averageRating, '1rem')}</div>
                  <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)' }}>
                    {totalReviews} lượt đánh giá
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = Number(breakdown[star] || breakdown[String(star)] || 0);
                    const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
                    return (
                      <div
                        key={star}
                        onClick={() => setStarFilter(String(starFilter) === String(star) ? 'ALL' : star)}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '48px 1fr 78px',
                          alignItems: 'center',
                          gap: '10px',
                          cursor: 'pointer',
                          padding: '2px 6px',
                          borderRadius: '6px',
                          backgroundColor: String(starFilter) === String(star) ? '#fef3c7' : 'transparent',
                        }}
                        title={`Lọc đánh giá ${star} sao`}
                      >
                        <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {star} <i className="fa-solid fa-star" style={{ color: '#f59e0b', fontSize: '0.72rem' }}></i>
                        </span>
                        <div style={{ height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              borderRadius: '999px',
                              backgroundColor: star >= 4 ? '#f59e0b' : star === 3 ? '#fb923c' : '#ef4444',
                              transition: 'width 0.3s ease',
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: '700', textAlign: 'right' }}>
                          {count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Filter Pills */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {['ALL', 5, 4, 3, 2, 1].map((s) => {
                    const active = String(starFilter) === String(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStarFilter(s)}
                        style={{
                          padding: '4px 11px',
                          borderRadius: '999px',
                          fontSize: '0.76rem',
                          fontWeight: '700',
                          border: active ? '1.5px solid #d97706' : '1px solid var(--border-color)',
                          backgroundColor: active ? '#fef3c7' : 'var(--bg-surface)',
                          color: active ? '#b45309' : 'var(--text-muted)',
                          cursor: 'pointer',
                        }}
                      >
                        {s === 'ALL' ? `Tất cả (${totalReviews})` : `${s} ★ (${breakdown[s] || breakdown[String(s)] || 0})`}
                      </button>
                    );
                  })}
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                  Hiển thị {filteredReviews.length} nhận xét
                </span>
              </div>

              {/* Reviews List */}
              {filteredReviews.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '34px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px dashed var(--border-color)',
                    color: 'var(--text-muted)',
                    fontSize: '0.86rem',
                  }}
                >
                  <i className="fa-regular fa-comment-dots" style={{ fontSize: '1.6rem', marginBottom: '8px', display: 'block', color: '#94a3b8' }}></i>
                  {totalReviews === 0
                    ? 'Khóa học này chưa có đánh giá nào từ học viên.'
                    : `Không có đánh giá ${starFilter} sao nào cho khóa học này.`}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {filteredReviews.map((rev) => (
                    <div
                      key={rev.id}
                      style={{
                        padding: '13px 15px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-color)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              backgroundColor: '#e0f2fe',
                              color: '#0369a1',
                              fontWeight: '800',
                              fontSize: '0.88rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                              flexShrink: 0,
                            }}
                          >
                            {rev.user_avatar ? (
                              <img src={rev.user_avatar} alt={rev.user_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              (rev.user_name || 'H').charAt(0).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div style={{ fontWeight: '700', fontSize: '0.88rem', color: 'var(--text-main)' }}>
                              {rev.user_name || 'Học viên'}
                              {rev.user_email && (
                                <span style={{ fontWeight: '500', fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: '6px' }}>
                                  ({rev.user_email})
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                              {renderStars(rev.rating, '0.78rem')}
                              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                {rev.created_at ? new Date(rev.created_at).toLocaleString('vi-VN') : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          {confirmDeleteId === rev.id ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                disabled={deletingId === rev.id}
                                onClick={() => handleDeleteReview(rev.id)}
                                style={{
                                  padding: '3px 9px',
                                  borderRadius: '4px',
                                  border: 'none',
                                  backgroundColor: '#dc2626',
                                  color: 'white',
                                  fontSize: '0.74rem',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                }}
                              >
                                {deletingId === rev.id ? 'Đang xóa...' : 'Xác nhận xóa'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: '4px',
                                  border: '1px solid var(--border-color)',
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-muted)',
                                  fontSize: '0.74rem',
                                  fontWeight: '600',
                                  cursor: 'pointer',
                                }}
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rev.id)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '4px',
                                border: '1px solid #fecaca',
                                backgroundColor: '#fff',
                                color: '#dc2626',
                                fontSize: '0.74rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                              }}
                              title="Xóa đánh giá không phù hợp"
                            >
                              <i className="fa-regular fa-trash-can"></i> Xóa
                            </button>
                          )}
                        </div>
                      </div>

                      <p
                        style={{
                          margin: '9px 0 0 46px',
                          fontSize: '0.84rem',
                          color: rev.comment ? 'var(--text-main)' : 'var(--text-muted)',
                          fontStyle: rev.comment ? 'normal' : 'italic',
                          lineHeight: 1.5,
                        }}
                      >
                        {rev.comment || '(Học viên chỉ chấm sao, không để lại bình luận)'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 22px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button type="button" className="btn-primary" onClick={onClose} style={{ padding: '8px 20px' }}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminCourseReviewsView({ courses = [], onOpenCourseReviews }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [ratingFilter, setRatingFilter] = useState('ALL'); // ALL | RATED | HIGH | LOW | UNRATED
  const [sortBy, setSortBy] = useState('rating_desc'); // rating_desc | rating_asc | reviews_desc | students_desc
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, ratingFilter, sortBy]);

  const stats = useMemo(() => {
    const ratedCourses = courses.filter((c) => (c.total_reviews || 0) > 0);
    const totalReviews = ratedCourses.reduce((sum, c) => sum + (c.total_reviews || 0), 0);
    const weightedSum = ratedCourses.reduce(
      (sum, c) => sum + (Number(c.average_rating) || 0) * (c.total_reviews || 0),
      0
    );
    const overallAvg = totalReviews > 0 ? weightedSum / totalReviews : 0;

    const topCourse = ratedCourses.length > 0
      ? [...ratedCourses].sort((a, b) => {
          if ((b.average_rating || 0) !== (a.average_rating || 0)) {
            return (b.average_rating || 0) - (a.average_rating || 0);
          }
          return (b.total_reviews || 0) - (a.total_reviews || 0);
        })[0]
      : null;

    const lowRatedCount = ratedCourses.filter((c) => Number(c.average_rating) < 4.0).length;

    return {
      totalCourses: courses.length,
      ratedCoursesCount: ratedCourses.length,
      totalReviews,
      overallAvg,
      topCourse,
      lowRatedCount,
    };
  }, [courses]);

  const filteredAndSortedCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = courses.filter((c) => {
      const reviews = c.total_reviews || 0;
      const avg = reviews > 0 ? Number(c.average_rating || 0) : 0;

      if (ratingFilter === 'RATED' && reviews === 0) return false;
      if (ratingFilter === 'UNRATED' && reviews > 0) return false;
      if (ratingFilter === 'HIGH' && !(reviews > 0 && avg >= 4.5)) return false;
      if (ratingFilter === 'LOW' && !(reviews > 0 && avg < 4.0)) return false;

      if (q) {
        const title = (c.title || '').toLowerCase();
        const teacher = (c.teacher?.full_name || c.teacher_name || '').toLowerCase();
        const cat = (c.category?.name || '').toLowerCase();
        const level = (c.level || '').toLowerCase();
        if (!title.includes(q) && !teacher.includes(q) && !cat.includes(q) && !level.includes(q)) {
          return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aReviews = a.total_reviews || 0;
      const bReviews = b.total_reviews || 0;
      const aAvg = aReviews > 0 ? Number(a.average_rating || 0) : -1;
      const bAvg = bReviews > 0 ? Number(b.average_rating || 0) : -1;

      if (sortBy === 'rating_desc') {
        if (bAvg !== aAvg) return bAvg - aAvg;
        return bReviews - aReviews;
      }
      if (sortBy === 'rating_asc') {
        const aVal = aReviews > 0 ? aAvg : 99;
        const bVal = bReviews > 0 ? bAvg : 99;
        if (aVal !== bVal) return aVal - bVal;
        return bReviews - aReviews;
      }
      if (sortBy === 'reviews_desc') {
        if (bReviews !== aReviews) return bReviews - aReviews;
        return bAvg - aAvg;
      }
      if (sortBy === 'students_desc') {
        return (b.total_students || 0) - (a.total_students || 0);
      }
      return 0;
    });
  }, [courses, searchTerm, ratingFilter, sortBy]);

  const paginatedCourses = filteredAndSortedCourses.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* 4 Summary KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px 20px',
            border: '1px solid var(--border-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              ĐIỂM TB TOÀN HỆ THỐNG
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: '900', color: '#d97706', marginTop: '4px', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
              <span>{stats.totalReviews > 0 ? stats.overallAvg.toFixed(1) : '—'}</span>
              {stats.totalReviews > 0 && <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>/ 5.0</span>}
            </div>
            <div style={{ marginTop: '4px' }}>{renderStars(stats.overallAvg, '0.8rem')}</div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
            <i className="fa-solid fa-star"></i>
          </div>
        </div>

        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px 20px',
            border: '1px solid var(--border-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              TỔNG LƯỢT ĐÁNH GIÁ
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: '900', color: '#0284c7', marginTop: '4px' }}>
              {stats.totalReviews} lượt
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px', fontWeight: '600' }}>
              Từ học viên đã tham gia khóa học
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
            <i className="fa-solid fa-comments"></i>
          </div>
        </div>

        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px 20px',
            border: '1px solid var(--border-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              KHÓA HỌC ĐÃ ĐÁNH GIÁ
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: '900', color: '#059669', marginTop: '4px' }}>
              {stats.ratedCoursesCount} / {stats.totalCourses}
            </div>
            <div style={{ fontSize: '0.76rem', color: stats.lowRatedCount > 0 ? '#dc2626' : '#059669', marginTop: '4px', fontWeight: '700' }}>
              {stats.lowRatedCount > 0 ? `${stats.lowRatedCount} khóa dưới 4.0★ cần lưu ý` : 'Không có khóa dưới 4.0★'}
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#dcfce7', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
            <i className="fa-solid fa-chart-simple"></i>
          </div>
        </div>

        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px 20px',
            border: '1px solid var(--border-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              KHÓA ĐÁNH GIÁ CAO NHẤT
            </div>
            <div
              style={{
                fontSize: '0.95rem',
                fontWeight: '800',
                color: 'var(--text-main)',
                marginTop: '6px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={stats.topCourse?.title || ''}
            >
              {stats.topCourse ? stats.topCourse.title : 'Chưa có dữ liệu'}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#d97706', marginTop: '4px', fontWeight: '800' }}>
              {stats.topCourse
                ? `★ ${Number(stats.topCourse.average_rating).toFixed(1)} (${stats.topCourse.total_reviews} đánh giá)`
                : 'Chờ học viên đánh giá'}
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#ede9fe', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 }}>
            <i className="fa-solid fa-trophy"></i>
          </div>
        </div>
      </div>

      {/* Main Ranking Table Card */}
      <div className="quiz-room-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.12rem', fontWeight: '800', margin: 0 }}>
              <i className="fa-solid fa-star-half-stroke" style={{ color: '#f59e0b', marginRight: '8px' }}></i>
              Thống Kê Trung Bình Đánh Giá Từng Khóa Học
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
              Theo dõi điểm sao trung bình, xếp loại chất lượng giảng dạy và kiểm duyệt nhận xét chi tiết của học viên.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                fontSize: '0.84rem',
                fontWeight: '600',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-main)',
              }}
            >
              <option value="rating_desc">Sắp xếp: Đánh giá cao nhất</option>
              <option value="rating_asc">Sắp xếp: Đánh giá thấp nhất</option>
              <option value="reviews_desc">Sắp xếp: Nhiều lượt đánh giá nhất</option>
              <option value="students_desc">Sắp xếp: Đông học viên nhất</option>
            </select>

            <div style={{ position: 'relative', minWidth: '230px' }}>
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.8rem' }}></i>
              <input
                type="text"
                placeholder="Tìm khóa học, giảng viên..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 32px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.84rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
          {[
            { key: 'ALL', label: `Tất cả (${courses.length})` },
            { key: 'RATED', label: `Đã có đánh giá (${stats.ratedCoursesCount})`, color: '#d97706' },
            {
              key: 'HIGH',
              label: `Xuất sắc ≥ 4.5★ (${courses.filter((c) => (c.total_reviews || 0) > 0 && Number(c.average_rating) >= 4.5).length})`,
              color: '#059669',
            },
            {
              key: 'LOW',
              label: `Cần cải thiện < 4.0★ (${stats.lowRatedCount})`,
              color: '#dc2626',
            },
            {
              key: 'UNRATED',
              label: `Chưa có đánh giá (${courses.length - stats.ratedCoursesCount})`,
              color: '#64748b',
            },
          ].map((pill) => {
            const selected = ratingFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setRatingFilter(pill.key)}
                style={{
                  padding: '6px 13px',
                  borderRadius: '20px',
                  fontSize: '0.79rem',
                  fontWeight: '700',
                  border: selected ? `1.5px solid ${pill.color || '#0284c7'}` : '1px solid var(--border-color)',
                  backgroundColor: selected ? `${pill.color || '#0284c7'}18` : 'var(--bg-surface)',
                  color: selected ? (pill.color || '#0284c7') : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '10px' }}>Khóa học</th>
                <th style={{ padding: '10px' }}>Giảng viên</th>
                <th style={{ padding: '10px' }}>Học viên</th>
                <th style={{ padding: '10px' }}>Đánh giá trung bình</th>
                <th style={{ padding: '10px' }}>Số lượt</th>
                <th style={{ padding: '10px' }}>Xếp loại</th>
                <th style={{ padding: '10px', textAlign: 'right' }}>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {paginatedCourses.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Không tìm thấy khóa học nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                paginatedCourses.map((c) => {
                  const totalReviews = c.total_reviews || 0;
                  const avg = totalReviews > 0 ? Number(c.average_rating || 0) : 0;
                  const badge = getQualityBadge(avg, totalReviews);

                  return (
                    <tr key={c.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '12px 10px' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{c.title}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px' }}>
                          <span style={{ fontSize: '0.72rem', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '800' }}>
                            {c.level || 'B1'}
                          </span>
                          {c.category?.name && (
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                              {c.category.name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 10px', color: 'var(--text-secondary)', fontWeight: '600' }}>
                        {c.teacher?.full_name || c.teacher_name || 'Chưa gán'}
                      </td>
                      <td style={{ padding: '12px 10px', fontWeight: '700', color: 'var(--text-main)' }}>
                        {c.total_students || 0} HV
                      </td>
                      <td style={{ padding: '12px 10px' }}>
                        {totalReviews > 0 ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {renderStars(avg, '0.84rem')}
                            <strong style={{ color: '#b45309', fontSize: '0.92rem' }}>{avg.toFixed(1)}</strong>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>/ 5.0</span>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>Chưa có điểm</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 10px', fontWeight: '700', color: totalReviews > 0 ? '#0284c7' : '#94a3b8' }}>
                        {totalReviews} đánh giá
                      </td>
                      <td style={{ padding: '12px 10px' }}>
                        <span
                          style={{
                            padding: '3px 9px',
                            borderRadius: '999px',
                            backgroundColor: badge.bg,
                            color: badge.color,
                            fontWeight: '800',
                            fontSize: '0.74rem',
                            display: 'inline-block',
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => onOpenCourseReviews(c)}
                          style={{
                            padding: '5px 11px',
                            fontSize: '0.78rem',
                            fontWeight: '700',
                            backgroundColor: '#fffbeb',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <i className="fa-solid fa-magnifying-glass-chart"></i>
                          <span>Xem nhận xét</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalItems={filteredAndSortedCourses.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
