import React, { useState, useEffect } from 'react';
import { courseAPI } from '../../../services/api';
import { getYouTubeEmbedUrl, isYouTubeUrl, isCourseEnrolled } from '../../../utils/media';

export default function CourseDetailFullView({
  slug,
  myCourses = [],
  onEnroll,
  onNavigateToLearning,
  onBack,
}) {
  const [course, setCourse] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [activePreviewLesson, setActivePreviewLesson] = useState(null);
  const [copiedSlug, setCopiedSlug] = useState(false);

  // Reviews state
  const [reviewsData, setReviewsData] = useState({
    average_rating: 5.0,
    total_reviews: 0,
    star_breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    user_review: null,
    reviews: [],
  });
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [userRating, setUserRating] = useState(5);
  const [userComment, setUserComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState(null);

  const fetchReviews = async (courseId) => {
    try {
      const res = await courseAPI.getCourseReviews(courseId);
      const data = res.data?.data || res.data;
      if (data) {
        setReviewsData(data);
        if (data.user_review) {
          setUserRating(data.user_review.rating);
          setUserComment(data.user_review.comment || '');
        }
      }
    } catch (e) {
      console.warn('Could not fetch reviews:', e);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!course?.id) return;
    setIsSubmittingReview(true);
    setReviewMsg(null);
    try {
      await courseAPI.submitCourseReview(course.id, {
        rating: userRating,
        comment: userComment,
      });
      setReviewMsg({ type: 'success', text: '✓ Cảm ơn bạn đã đánh giá khóa học!' });
      setShowReviewForm(false);
      fetchReviews(course.id);
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể gửi đánh giá. Vui lòng đăng nhập.';
      setReviewMsg({ type: 'error', text: msg });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  useEffect(() => {
    if (!slug) return;

    const fetchCourse = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await courseAPI.getCourseDetail(slug);
        const data = res.data?.data || res.data;
        if (data) {
          setCourse(data);
          const firstPreview = (data.chapters || [])
            .flatMap((ch) => ch.lessons || [])
            .find((les) => les.is_preview);
          setActivePreviewLesson(firstPreview || null);
          if (data.id) {
            fetchReviews(data.id);
          }
        } else {
          setErrorMsg('Không tìm thấy thông tin khóa học.');
        }
      } catch (err) {
        console.warn('Load course full view error:', err);
        setErrorMsg('Không thể tải khóa học này hoặc đường dẫn không tồn tại.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchCourse();
  }, [slug]);

  if (isLoading) {
    return (
      <div style={{ padding: '80px 20px', textAlign: 'center' }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '2rem', color: '#0284c7' }}></i>
        <p style={{ marginTop: '12px', color: 'var(--text-muted)' }}>Đang tải nội dung khóa học...</p>
      </div>
    );
  }

  if (errorMsg || !course) {
    return (
      <div style={{ padding: '60px 20px', textAlign: 'center', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', margin: '20px auto', maxWidth: '600px', border: '1px solid var(--border-color)' }}>
        <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '2.5rem', color: '#ef4444', marginBottom: '12px' }}></i>
        <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '8px' }}>
          {errorMsg || 'Không tìm thấy khóa học'}
        </h3>
        <button className="btn-primary" onClick={onBack} style={{ marginTop: '16px' }}>
          <i className="fa-solid fa-arrow-left"></i>
          <span>Quay lại danh mục khóa học</span>
        </button>
      </div>
    );
  }

  const isEnrolled = isCourseEnrolled(course, myCourses);
  const isFree = course.is_free || Number(course.price) === 0;
  const fullUrl = `${window.location.origin}/#/courses/${course.slug || course.id}`;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(fullUrl);
    setCopiedSlug(true);
    setTimeout(() => setCopiedSlug(false), 2500);
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 0 40px 0' }}>
      {/* Breadcrumb & Navigation */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          <button
            onClick={onBack}
            style={{
              background: 'none',
              border: 'none',
              color: '#0284c7',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <i className="fa-solid fa-arrow-left"></i>
            <span>Quay lại Khóa học</span>
          </button>
          <span>/</span>
          <span style={{ color: 'var(--text-muted)' }}>{course.category?.name || 'Tiếng Anh'}</span>
          <span>/</span>
          <strong style={{ color: 'var(--text-main)' }}>{course.title}</strong>
        </div>

        {/* URL Slug pill & Copy action */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Đường dẫn định danh:</span>
          <button
            onClick={handleCopyUrl}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '6px',
              backgroundColor: '#f1f5f9',
              border: '1px solid #cbd5e1',
              fontSize: '0.78rem',
              fontWeight: '700',
              color: '#334155',
              cursor: 'pointer',
            }}
            title="Bấm để sao chép link trực tiếp đến khóa học này"
          >
            <i className={`fa-solid ${copiedSlug ? 'fa-check text-green-600' : 'fa-link'}`}></i>
            <span>{copiedSlug ? 'Đã sao chép Link!' : `/#/courses/${course.slug || course.id}`}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Left (Video & Info) + Right (Enrollment Card) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px', gap: '28px' }}>
        {/* LEFT COLUMN: Media Player + Content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          {/* Main Stage Video Player or Banner */}
          <div
            style={{
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden',
              backgroundColor: '#0f172a',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border-color)',
            }}
          >
            {activePreviewLesson && activePreviewLesson.video_url ? (
              <div>
                <div
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#1e293b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: '#f8fafc',
                    fontSize: '0.85rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ backgroundColor: '#10b981', color: 'white', padding: '3px 8px', borderRadius: '4px', fontWeight: '800', fontSize: '0.72rem' }}>
                      ĐANG XEM THỬ MIỄN PHÍ
                    </span>
                    <strong>{activePreviewLesson.title}</strong>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                    {activePreviewLesson.duration_minutes || 15} phút
                  </span>
                </div>

                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    paddingBottom: '56.25%',
                    backgroundColor: '#000',
                    overflow: 'hidden',
                  }}
                >
                  {isYouTubeUrl(activePreviewLesson.video_url) ? (
                    <iframe
                      src={getYouTubeEmbedUrl(activePreviewLesson.video_url)}
                      title={activePreviewLesson.title}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        border: 'none',
                      }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={activePreviewLesson.video_url}
                      controls
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                      }}
                    />
                  )}
                </div>
              </div>
            ) : (
              <div style={{ position: 'relative', height: '320px', backgroundColor: '#0284c7' }}>
                {course.thumbnail_url ? (
                  <img
                    src={course.thumbnail_url}
                    alt={course.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '4rem' }}>
                    <i className="fa-solid fa-graduation-cap"></i>
                  </div>
                )}
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '24px', background: 'linear-gradient(to top, rgba(15, 23, 42, 0.95), transparent)' }}>
                  <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '800', backgroundColor: '#ffffff', color: '#0f172a', marginBottom: '8px' }}>
                    CEFR {course.level || 'B1'}
                  </span>
                  <h1 style={{ fontSize: '1.6rem', fontWeight: '900', color: '#ffffff', margin: 0 }}>
                    {course.title}
                  </h1>
                </div>
              </div>
            )}
          </div>

          {/* Active Lesson Knowledge Box */}
          {activePreviewLesson && activePreviewLesson.content && (
            <div
              style={{
                padding: '16px 20px',
                borderRadius: '8px',
                backgroundColor: '#f0fdf4',
                border: '1px solid #86efac',
                fontSize: '0.88rem',
              }}
            >
              <strong style={{ color: '#15803d', display: 'block', marginBottom: '6px', fontSize: '0.92rem' }}>
                Trọng tâm bài giảng: {activePreviewLesson.title}
              </strong>
              <div style={{ whiteSpace: 'pre-line', lineHeight: 1.7, color: '#166534' }}>
                {activePreviewLesson.content}
              </div>
            </div>
          )}

          {/* Course Description */}
          <div
            style={{
              padding: '24px',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
            }}
          >
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '14px' }}>
              Giới thiệu và Mục tiêu khóa học
            </h3>
            <div
              style={{
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.75,
                whiteSpace: 'pre-line',
              }}
            >
              {course.description || 'Khóa học được thiết kế chuẩn đầu ra CEFR với bài giảng chi tiết và bài tập ôn luyện phong phú.'}
            </div>
          </div>

          {/* Curriculum Section */}
          <div
            style={{
              padding: '24px',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                Giáo trình khóa học ({course.chapters?.length || 0} Chương · {course.chapters?.reduce((acc, ch) => acc + (ch.lessons?.length || 0), 0) || 0} Bài giảng)
              </h3>
              <span style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: '700' }}>
                ✓ Các bài có nhãn "Học thử miễn phí" có thể xem ngay
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {(course.chapters || []).map((ch, idx) => (
                <div
                  key={ch.id || idx}
                  style={{
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: '12px 16px',
                      backgroundColor: 'var(--bg-subtle)',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>{ch.title}</strong>
                    {ch.description && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px', whiteSpace: 'pre-line' }}>
                        {ch.description}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {(ch.lessons || []).map((les, lIdx) => {
                      const isSelected = activePreviewLesson?.id === les.id;
                      const canPreview = isEnrolled || Boolean(les.is_preview);

                      return (
                        <div
                          key={les.id || lIdx}
                          onClick={() => {
                            if (canPreview) {
                              setActivePreviewLesson(les);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }
                          }}
                          style={{
                            padding: '12px 16px',
                            borderTop: lIdx > 0 ? '1px solid var(--border-color)' : 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.85rem',
                            backgroundColor: isSelected ? '#f0fdf4' : 'transparent',
                            cursor: canPreview ? 'pointer' : 'not-allowed',
                            opacity: canPreview ? 1 : 0.65,
                            transition: 'all 0.15s ease',
                          }}
                          title={canPreview ? (isEnrolled ? 'Bấm để phát video bài giảng này' : 'Bấm để xem thử video bài giảng này') : 'Bài giảng bị khóa. Hãy đăng ký để mở khóa toàn bộ.'}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <i
                              className={`fa-solid ${canPreview ? 'fa-circle-play' : 'fa-lock'}`}
                              style={{ color: canPreview ? (isSelected ? '#15803d' : '#0284c7') : '#94a3b8' }}
                            ></i>
                            <span style={{ color: 'var(--text-main)', fontWeight: isSelected ? '700' : '500' }}>
                              {les.title}
                            </span>
                            {isEnrolled ? (
                              <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: isSelected ? '#bbf7d0' : '#e0f2fe', color: isSelected ? '#15803d' : '#0284c7', fontWeight: '700' }}>
                                {isSelected ? 'Đang phát' : 'Đã mở khóa'}
                              </span>
                            ) : canPreview ? (
                              <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: isSelected ? '#bbf7d0' : '#dcfce7', color: '#15803d', fontWeight: '800' }}>
                                {isSelected ? 'Đang phát' : 'Học thử miễn phí'}
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#64748b', fontWeight: '600' }}>
                                Khóa (Cần đăng ký)
                              </span>
                            )}
                          </div>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            {les.duration_minutes || 15} phút
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ==================== ĐÁNH GIÁ & NHẬN XÉT CỦA HỌC VIÊN ==================== */}
          <div style={{ marginTop: '24px', padding: '24px', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-star" style={{ color: '#f59e0b' }}></i>
                  ĐÁNH GIÁ TỪ HỌC VIÊN ({reviewsData.total_reviews} nhận xét)
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                  Nhận xét và đánh giá trải nghiệm thực tế từ học viên
                </div>
              </div>

              {isEnrolled && (
                <button
                  type="button"
                  onClick={() => setShowReviewForm(!showReviewForm)}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: showReviewForm ? '#f1f5f9' : '#fef3c7',
                    color: showReviewForm ? '#475569' : '#b45309',
                    border: '1px solid #fde68a',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <i className="fa-solid fa-pen"></i>
                  <span>{reviewsData.user_review ? 'Sửa đánh giá của bạn' : 'Viết đánh giá của bạn'}</span>
                </button>
              )}
            </div>

            {/* Thông báo kết quả gửi review */}
            {reviewMsg && (
              <div
                style={{
                  padding: '10px 16px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  backgroundColor: reviewMsg.type === 'success' ? '#dcfce7' : '#fee2e2',
                  color: reviewMsg.type === 'success' ? '#15803d' : '#b91c1c',
                }}
              >
                {reviewMsg.text}
              </div>
            )}

            {/* Form viết / sửa đánh giá */}
            {showReviewForm && isEnrolled && (
              <form
                onSubmit={handleSubmitReview}
                style={{
                  padding: '18px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)',
                  marginBottom: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-main)' }}>
                    Chọn số sao:
                  </span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setUserRating(star)}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: '1.4rem',
                          cursor: 'pointer',
                          color: star <= userRating ? '#f59e0b' : '#cbd5e1',
                          padding: '2px',
                        }}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <span style={{ fontWeight: '800', color: '#f59e0b', fontSize: '0.95rem' }}>
                    {userRating} / 5 sao
                  </span>
                </div>

                <textarea
                  rows={3}
                  placeholder="Chia sẻ cảm nhận, trải nghiệm và góp ý của bạn về khóa học này..."
                  value={userComment}
                  onChange={(e) => setUserComment(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                  }}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setShowReviewForm(false)}
                    style={{ padding: '8px 16px', fontSize: '0.84rem' }}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isSubmittingReview}
                    style={{ padding: '8px 18px', fontSize: '0.84rem', backgroundColor: '#0284c7' }}
                  >
                    {isSubmittingReview ? 'Đang gửi...' : 'Gửi đánh giá'}
                  </button>
                </div>
              </form>
            )}

            {/* Score Summary Box */}
            <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '20px', alignItems: 'center', padding: '18px 24px', backgroundColor: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '2.8rem', fontWeight: '900', color: 'var(--text-main)', lineHeight: '1' }}>
                  {(Number(reviewsData.average_rating) || 5.0).toFixed(1)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '3px', color: '#f59e0b', fontSize: '0.95rem', margin: '8px 0 4px 0' }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <i
                      key={star}
                      className={
                        (reviewsData.average_rating || 5.0) >= star
                          ? 'fa-solid fa-star'
                          : (reviewsData.average_rating || 5.0) >= star - 0.5
                          ? 'fa-solid fa-star-half-stroke'
                          : 'fa-regular fa-star'
                      }
                    ></i>
                  ))}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {reviewsData.total_reviews} lượt đánh giá
                </div>
              </div>

              {/* Star breakdown bars */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {[5, 4, 3, 2, 1].map((s) => {
                  const count = reviewsData.star_breakdown?.[s] || 0;
                  const pct = reviewsData.total_reviews > 0 ? Math.round((count / reviewsData.total_reviews) * 100) : (s === 5 ? 100 : 0);
                  return (
                    <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <span style={{ width: '32px', textAlign: 'right', fontWeight: '700' }}>{s} ★</span>
                      <div style={{ flex: 1, height: '8px', backgroundColor: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#f59e0b', borderRadius: '99px' }} />
                      </div>
                      <span style={{ width: '36px', textAlign: 'left', fontWeight: '600' }}>{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* List of Reviews */}
            {(!reviewsData.reviews || reviewsData.reviews.length === 0) ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                <i className="fa-regular fa-comment-dots" style={{ fontSize: '1.6rem', marginBottom: '8px', display: 'block' }}></i>
                Chưa có nhận xét nào từ học viên.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {reviewsData.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    style={{
                      padding: '14px 18px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: '#e0f2fe',
                            color: '#0284c7',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: '800',
                            fontSize: '0.85rem',
                          }}
                        >
                          {rev.user_name ? rev.user_name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <span style={{ fontWeight: '700', fontSize: '0.88rem', color: 'var(--text-main)' }}>
                          {rev.user_name || rev.user_email || 'Học viên'}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {rev.created_at ? new Date(rev.created_at).toLocaleDateString('vi-VN') : ''}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '3px', color: '#f59e0b', fontSize: '0.8rem', marginTop: '2px' }}>
                      {[1, 2, 3, 4, 5].map((st) => (
                        <i key={st} className={st <= rev.rating ? 'fa-solid fa-star' : 'fa-regular fa-star'}></i>
                      ))}
                    </div>

                    {rev.comment && (
                      <p style={{ margin: '6px 0 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        {rev.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Purchase / Enrollment Card & Instructor */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              padding: '24px',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              boxShadow: 'var(--shadow-md)',
              position: 'sticky',
              top: '20px',
            }}
          >
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              HỌC PHÍ KHÓA HỌC
            </span>
            {isFree ? (
              <div style={{ fontSize: '1.6rem', fontWeight: '900', color: '#059669', margin: '4px 0 16px 0' }}>
                Miễn phí 100%
              </div>
            ) : course.original_price && Number(course.original_price) > Number(course.price) ? (
              <div style={{ margin: '4px 0 16px 0' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '1.75rem', fontWeight: '900', color: '#dc2626' }}>
                    {Number(course.price || 0).toLocaleString('vi-VN')} đ
                  </span>
                  <span style={{ fontSize: '1.05rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                    {Number(course.original_price).toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <div style={{ marginTop: '4px' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#b91c1c', backgroundColor: '#fee2e2', padding: '2px 8px', borderRadius: '4px' }}>
                    Ưu đãi giảm {Math.round(((course.original_price - course.price) / course.original_price) * 100)}% (Tiết kiệm {(Number(course.original_price) - Number(course.price)).toLocaleString('vi-VN')} đ)
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '1.6rem', fontWeight: '900', color: '#ea580c', margin: '4px 0 16px 0' }}>
                {`${Number(course.price || 0).toLocaleString('vi-VN')} đ`}
              </div>
            )}

            {isEnrolled ? (
              <button
                className="btn-primary"
                onClick={() => onNavigateToLearning && onNavigateToLearning(course)}
                style={{ width: '100%', padding: '12px', fontSize: '1rem', fontWeight: '800', backgroundColor: '#059669', marginBottom: '16px' }}
              >
                <i className="fa-solid fa-circle-play"></i>
                <span>Vào Học Ngay</span>
              </button>
            ) : (
              <button
                className="btn-primary"
                onClick={() => onEnroll && onEnroll(course)}
                style={{
                  width: '100%',
                  padding: '12px',
                  fontSize: '1rem',
                  fontWeight: '800',
                  backgroundColor: isFree ? '#0284c7' : '#ea580c',
                  marginBottom: '16px',
                }}
              >
                <i className={`fa-solid ${isFree ? 'fa-pen-to-square' : 'fa-cart-shopping'}`}></i>
                <span>{isFree ? 'Đăng Ký Miễn Phí' : 'Mua Khóa Học'}</span>
              </button>
            )}

            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px 0', fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-layer-group" style={{ color: '#0284c7', width: '16px' }}></i>
                <span>Trình độ chuẩn: <strong>CEFR {course.level || 'B1'}</strong></span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-video" style={{ color: '#0284c7', width: '16px' }}></i>
                <span>{course.chapters?.reduce((acc, ch) => acc + (ch.lessons?.length || 0), 0) || 1} bài giảng video chất lượng cao</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-robot" style={{ color: '#7c3aed', width: '16px' }}></i>
                <span>Trợ lý AI phân tích lỗ hổng & chấm điểm 24/7</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-certificate" style={{ color: '#f59e0b', width: '16px' }}></i>
                <span>Cấp chứng chỉ hoàn thành khóa học</span>
              </li>
            </ul>

            <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '16px 0' }} />

            {/* Teacher Details */}
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              GIẢNG VIÊN ĐÀO TẠO
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '10px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  backgroundColor: '#e0f2fe',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: '800',
                  fontSize: '1.1rem',
                }}
              >
                {course.teacher?.full_name ? course.teacher.full_name.charAt(0).toUpperCase() : 'G'}
              </div>
              <div>
                <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)', display: 'block' }}>
                  {course.teacher?.full_name || 'Giảng viên chuyên môn'}
                </strong>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {course.teacher?.email || 'teacher@elearning.edu.vn'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
