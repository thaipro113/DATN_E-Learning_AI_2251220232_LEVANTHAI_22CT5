import React, { useState, useEffect } from 'react';
import { courseAPI } from '../../../services/api';
import { getYouTubeEmbedUrl, isYouTubeUrl, isCourseEnrolled } from '../../../utils/media';

export default function CourseDetailModal({ isOpen, onClose, course, onEnroll, onNavigateToLearning, myCourses = [] }) {
  const [courseDetail, setCourseDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activePreviewLesson, setActivePreviewLesson] = useState(null);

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
    if (!course) return;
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
      const msg = err.response?.data?.message || 'Không thể gửi đánh giá. Vui lòng thử lại.';
      setReviewMsg({ type: 'error', text: msg });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !course) return;

    const fetchDetail = async () => {
      setIsLoading(true);
      try {
        const res = await courseAPI.getCourseDetail(course.slug || course.id);
        const data = res.data?.data || res.data;
        if (data) {
          setCourseDetail(data);
          // Find first preview lesson if available
          const firstPreview = (data.chapters || [])
            .flatMap((ch) => ch.lessons || [])
            .find((les) => les.is_preview);
          setActivePreviewLesson(firstPreview || null);
        } else {
          setCourseDetail(course);
        }
      } catch (err) {
        console.warn('Could not load course detail API:', err);
        setCourseDetail(course);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDetail();
    if (course.id) {
      fetchReviews(course.id);
    }
  }, [isOpen, course]);

  if (!isOpen || !course) return null;

  const currentData = courseDetail || course;
  const isEnrolled = isCourseEnrolled(currentData, myCourses);
  const isFree = currentData.is_free || Number(currentData.price) === 0;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 120,
        padding: '20px',
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderRadius: 'var(--radius-lg)',
          maxWidth: '820px',
          width: '100%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        {/* Banner Header OR Active Preview Player */}
        {activePreviewLesson && activePreviewLesson.video_url ? (
          <div style={{ backgroundColor: '#0f172a', padding: '10px 16px 14px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', color: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
                <span style={{ backgroundColor: '#10b981', color: 'white', padding: '2px 8px', borderRadius: '4px', fontWeight: '800', fontSize: '0.72rem' }}>
                  Đang xem thử bài giảng
                </span>
                <strong style={{ color: '#f1f5f9', fontSize: '0.9rem' }}>{activePreviewLesson.title}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {currentData.slug && (
                  <button
                    onClick={() => {
                      window.location.hash = `#/courses/${currentData.slug}`;
                      onClose();
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      backgroundColor: 'rgba(255, 255, 255, 0.15)',
                      color: '#ffffff',
                      border: 'none',
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                    title="Mở toàn trang theo đường dẫn URL"
                  >
                    <i className="fa-solid fa-up-right-from-square" style={{ marginRight: '4px' }}></i>
                    Mở toàn trang (URL)
                  </button>
                )}
                <button
                  onClick={onClose}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    border: 'none',
                    fontSize: '0.95rem',
                  }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>

            {/* Compact Centered 16:9 Video Box */}
            <div
              style={{
                width: '100%',
                maxWidth: '560px',
                aspectRatio: '16 / 9',
                position: 'relative',
                backgroundColor: '#000',
                borderRadius: '8px',
                overflow: 'hidden',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.6)',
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
          <div
            style={{
              position: 'relative',
              height: '180px',
              backgroundColor: '#0284c7',
              overflow: 'hidden',
            }}
          >
            {currentData.thumbnail_url ? (
              <img
                src={currentData.thumbnail_url}
                alt={currentData.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={(e) => {
                  e.target.style.display = 'none';
                }}
              />
            ) : (
              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '3rem' }}>
                <i className="fa-solid fa-graduation-cap"></i>
              </div>
            )}

            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                padding: '16px 20px',
                background: 'linear-gradient(to top, rgba(15, 23, 42, 0.95), transparent)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '0.72rem',
                    fontWeight: '800',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                  }}
                >
                  CEFR {currentData.level || 'B1'}
                </span>
                {currentData.slug && (
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    /{currentData.slug}
                  </span>
                )}
              </div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '900', color: '#ffffff', margin: 0 }}>
                {currentData.title}
              </h2>
            </div>

            <div style={{ position: 'absolute', top: '12px', right: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = `#/courses/${currentData.slug || currentData.id}`;
                  onClose();
                }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'rgba(0, 0, 0, 0.55)',
                  color: '#ffffff',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backdropFilter: 'blur(4px)',
                }}
                title="Mở toàn trang theo đường dẫn URL"
              >
                <i className="fa-solid fa-up-right-from-square"></i>
                <span>Mở toàn trang</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(0, 0, 0, 0.55)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  border: 'none',
                  fontSize: '1rem',
                  backdropFilter: 'blur(4px)',
                }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Active Lesson Key Knowledge Note if available */}
          {activePreviewLesson && activePreviewLesson.content && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '8px',
                backgroundColor: '#f0fdf4',
                border: '1px solid #86efac',
                fontSize: '0.84rem',
              }}
            >
              <strong style={{ color: '#15803d', display: 'block', marginBottom: '4px' }}>
                Trọng tâm bài học ({activePreviewLesson.title}):
              </strong>
              <div style={{ whiteSpace: 'pre-line', lineHeight: 1.6, color: '#166534' }}>
                {activePreviewLesson.content}
              </div>
            </div>
          )}

          {/* Mô tả & Thông tin giảng viên */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
            <div>
              <h4 style={{ fontSize: '0.9rem', fontWeight: '800', marginBottom: '8px', color: 'var(--text-main)' }}>
                GIỚI THIỆU KHÓA HỌC
              </h4>
              <div
                style={{
                  fontSize: '0.85rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.7,
                  whiteSpace: 'pre-line',
                  backgroundColor: 'var(--bg-subtle)',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                }}
              >
                {currentData.description || 'Khóa học được thiết kế chuẩn đầu ra CEFR với bài giảng chi tiết và bài tập ôn luyện phong phú.'}
              </div>
            </div>

            {/* Teacher Info Card */}
            <div
              style={{
                padding: '12px 14px',
                backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                height: 'fit-content',
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                GIẢNG VIÊN PHỤ TRÁCH
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '8px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '800',
                  }}
                >
                  {currentData.teacher?.full_name ? currentData.teacher.full_name.charAt(0).toUpperCase() : 'G'}
                </div>
                <div>
                  <strong style={{ fontSize: '0.85rem', color: 'var(--text-main)', display: 'block' }}>
                    {currentData.teacher?.full_name || 'Giảng viên chuyên môn'}
                  </strong>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {currentData.teacher?.email || 'teacher@elearning.edu.vn'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Chương trình học (Curriculum) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h4 style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                CHƯƠNG TRÌNH HỌC ({currentData.chapters?.length || 0} Chương · {currentData.chapters?.reduce((acc, ch) => acc + (ch.lessons?.length || 0), 0) || 0} Bài học)
              </h4>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Bấm vào các bài có nhãn <strong style={{ color: '#16a34a' }}>"Học thử miễn phí"</strong> để xem video
              </span>
            </div>

            {isLoading ? (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                <i className="fa-solid fa-circle-notch fa-spin"></i>
                <span style={{ marginLeft: '8px' }}>Đang nạp giáo trình từ CSDL...</span>
              </div>
            ) : !currentData.chapters || currentData.chapters.length === 0 ? (
              <div style={{ padding: '16px', backgroundColor: 'var(--bg-subtle)', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Giáo trình đang được cập nhật.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {currentData.chapters.map((ch, idx) => (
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
                        padding: '10px 14px',
                        backgroundColor: 'var(--bg-subtle)',
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ fontWeight: '800', fontSize: '0.85rem', color: 'var(--text-main)' }}>
                        {ch.title}
                      </div>
                      {ch.description && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'pre-line' }}>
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
                              }
                            }}
                            style={{
                              padding: '10px 14px',
                              borderTop: lIdx > 0 ? '1px solid var(--border-color)' : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              fontSize: '0.82rem',
                              backgroundColor: isSelected ? '#f0fdf4' : 'transparent',
                              cursor: canPreview ? 'pointer' : 'not-allowed',
                              opacity: canPreview ? 1 : 0.65,
                              transition: 'all 0.15s ease',
                            }}
                            title={canPreview ? (isEnrolled ? 'Bấm để phát video bài giảng này' : 'Bấm để xem thử bài giảng này') : 'Bài học đã khóa. Hãy đăng ký hoặc mua khóa học để mở khóa toàn bộ.'}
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
                                <span style={{ fontSize: '0.7rem', padding: '1px 7px', borderRadius: '4px', backgroundColor: isSelected ? '#bbf7d0' : '#e0f2fe', color: isSelected ? '#15803d' : '#0284c7', fontWeight: '700' }}>
                                  {isSelected ? 'Đang xem' : 'Đã mở khóa'}
                                </span>
                              ) : canPreview ? (
                                <span style={{ fontSize: '0.7rem', padding: '1px 7px', borderRadius: '4px', backgroundColor: isSelected ? '#bbf7d0' : '#dcfce7', color: '#15803d', fontWeight: '800' }}>
                                  {isSelected ? 'Đang xem' : 'Học thử miễn phí'}
                                </span>
                              ) : (
                                <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#64748b', fontWeight: '600' }}>
                                  Khóa (Cần đăng ký)
                                </span>
                              )}
                            </div>

                            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                              {les.duration_minutes || 15} phút
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ==================== ĐÁNH GIÁ & NHẬN XÉT CỦA HỌC VIÊN ==================== */}
          <div style={{ marginTop: '10px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-star" style={{ color: '#f59e0b' }}></i>
                  ĐÁNH GIÁ TỪ HỌC VIÊN ({reviewsData.total_reviews} nhận xét)
                </h4>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Điểm đánh giá thực tế từ học viên đã tham gia khóa học
                </div>
              </div>

              {isEnrolled && (
                <button
                  type="button"
                  onClick={() => setShowReviewForm(!showReviewForm)}
                  style={{
                    padding: '6px 14px',
                    backgroundColor: showReviewForm ? '#f1f5f9' : '#fef3c7',
                    color: showReviewForm ? '#475569' : '#b45309',
                    border: '1px solid #fde68a',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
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
                  padding: '8px 14px',
                  borderRadius: '6px',
                  marginBottom: '12px',
                  fontSize: '0.82rem',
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
                  padding: '16px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)',
                  marginBottom: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-main)' }}>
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
                          fontSize: '1.25rem',
                          cursor: 'pointer',
                          color: star <= userRating ? '#f59e0b' : '#cbd5e1',
                          padding: '2px',
                        }}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <span style={{ fontWeight: '800', color: '#f59e0b', fontSize: '0.9rem' }}>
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
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                  }}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setShowReviewForm(false)}
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isSubmittingReview}
                    style={{ padding: '6px 14px', fontSize: '0.8rem', backgroundColor: '#0284c7' }}
                  >
                    {isSubmittingReview ? 'Đang gửi...' : 'Gửi đánh giá'}
                  </button>
                </div>
              </form>
            )}

            {/* Score Summary Box */}
            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '16px', alignItems: 'center', padding: '16px', backgroundColor: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-color)', marginBottom: '16px' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '2.4rem', fontWeight: '900', color: 'var(--text-main)', lineHeight: '1' }}>
                  {(Number(reviewsData.average_rating) || 5.0).toFixed(1)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '2px', color: '#f59e0b', fontSize: '0.85rem', margin: '6px 0 2px 0' }}>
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
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {reviewsData.total_reviews} lượt đánh giá
                </div>
              </div>

              {/* Star breakdown bars */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {[5, 4, 3, 2, 1].map((s) => {
                  const count = reviewsData.star_breakdown?.[s] || 0;
                  const pct = reviewsData.total_reviews > 0 ? Math.round((count / reviewsData.total_reviews) * 100) : (s === 5 ? 100 : 0);
                  return (
                    <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span style={{ width: '28px', textAlign: 'right', fontWeight: '700' }}>{s} ★</span>
                      <div style={{ flex: 1, height: '6px', backgroundColor: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#f59e0b', borderRadius: '99px' }} />
                      </div>
                      <span style={{ width: '32px', textAlign: 'left', fontWeight: '600' }}>{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* List of Reviews */}
            {(!reviewsData.reviews || reviewsData.reviews.length === 0) ? (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                <i className="fa-regular fa-comment-dots" style={{ fontSize: '1.4rem', marginBottom: '6px', display: 'block' }}></i>
                Chưa có nhận xét nào từ học viên.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {reviewsData.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '50%',
                            backgroundColor: '#e0f2fe',
                            color: '#0284c7',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: '800',
                            fontSize: '0.75rem',
                          }}
                        >
                          {rev.user_name ? rev.user_name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <span style={{ fontWeight: '700', fontSize: '0.82rem', color: 'var(--text-main)' }}>
                          {rev.user_name || rev.user_email || 'Học viên'}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {rev.created_at ? new Date(rev.created_at).toLocaleDateString('vi-VN') : ''}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px', color: '#f59e0b', fontSize: '0.75rem', marginTop: '2px' }}>
                      {[1, 2, 3, 4, 5].map((st) => (
                        <i key={st} className={st <= rev.rating ? 'fa-solid fa-star' : 'fa-regular fa-star'}></i>
                      ))}
                    </div>

                    {rev.comment && (
                      <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                        {rev.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Học phí khóa học:</span>
            {isFree ? (
              <strong style={{ fontSize: '1.15rem', color: '#059669' }}>Miễn phí 100%</strong>
            ) : currentData.original_price && Number(currentData.original_price) > Number(currentData.price) ? (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '1.25rem', color: '#dc2626', fontWeight: '800' }}>
                  {Number(currentData.price || 0).toLocaleString('vi-VN')} đ
                </strong>
                <span style={{ fontSize: '0.88rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                  {Number(currentData.original_price).toLocaleString('vi-VN')} đ
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#b91c1c', backgroundColor: '#fee2e2', padding: '2px 6px', borderRadius: '4px' }}>
                  Tiết kiệm {Math.round(((currentData.original_price - currentData.price) / currentData.original_price) * 100)}%
                </span>
              </div>
            ) : (
              <strong style={{ fontSize: '1.15rem', color: '#ea580c' }}>
                {`${Number(currentData.price || 0).toLocaleString('vi-VN')} đ`}
              </strong>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                window.location.hash = `#/courses/${currentData.slug || currentData.id}`;
                onClose();
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Mở toàn trang chi tiết khóa học"
            >
              <i className="fa-solid fa-up-right-from-square"></i>
              <span>Xem chi tiết</span>
            </button>

            <button className="btn-outline" onClick={onClose}>
              Đóng
            </button>

            {isEnrolled ? (
              <button
                className="btn-primary"
                onClick={() => {
                  if (onNavigateToLearning) onNavigateToLearning(currentData);
                  onClose();
                }}
                style={{ padding: '8px 22px', fontSize: '0.9rem', backgroundColor: '#059669' }}
              >
                <i className="fa-solid fa-circle-play"></i>
                <span>Vào học ngay</span>
              </button>
            ) : (
              <button
                className="btn-primary"
                onClick={() => {
                  onEnroll(currentData);
                  onClose();
                }}
                style={{
                  padding: '8px 22px',
                  fontSize: '0.9rem',
                  backgroundColor: isFree ? '#0284c7' : '#ea580c',
                }}
              >
                <i className={`fa-solid ${isFree ? 'fa-pen-to-square' : 'fa-cart-shopping'}`}></i>
                <span>{isFree ? 'Đăng ký miễn phí' : `Mua khóa học (${Number(currentData.price || 0).toLocaleString()} đ)`}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
