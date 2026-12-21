import React, { useState, useEffect, useMemo } from 'react';
import TeacherGradebookView from './TeacherGradebookView';
import TeacherManualQuizModal from './TeacherManualQuizModal';
import TeacherCourseCurriculumModal from './TeacherCourseCurriculumModal';
import Pagination from '../common/Pagination';
import { courseAPI, aiAPI } from '../../services/api';
import { cleanCourseTitle, generateSlug } from '../../utils/media';

export default function TeacherDashboardView({ onOpenQuizImport, user, onBackToDashboard, onNavigateToFlashcards }) {
  const [activeTab, setActiveTab] = useState('courses');
  const [showAIQuizModal, setShowAIQuizModal] = useState(false);
  const [selectedCourseForAIQuiz, setSelectedCourseForAIQuiz] = useState(null);
  const [showCurriculumModal, setShowCurriculumModal] = useState(false);
  const [selectedCourseForCurriculum, setSelectedCourseForCurriculum] = useState(null);
  const [courses, setCourses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedGradebookCourseId, setSelectedGradebookCourseId] = useState('ALL');
  const itemsPerPage = 8; // Phân trang 8 khóa học / 1 trang

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab]);

  // Modal Tạo khóa học mới
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAiContext, setNewAiContext] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newLevel, setNewLevel] = useState('B1');
  const [newStatus, setNewStatus] = useState('PENDING');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [newThumbnailUrl, setNewThumbnailUrl] = useState('https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=600&auto=format&fit=crop&q=80');
  const [newPrice, setNewPrice] = useState(0);
  const [newOriginalPrice, setNewOriginalPrice] = useState(0);
  const [hasDiscount, setHasDiscount] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(30);
  const [isFree, setIsFree] = useState(true);
  const [isGeneratingDesc, setIsGeneratingDesc] = useState(false);
  const [isSubmittingCourse, setIsSubmittingCourse] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  // Modal Chi tiết Phản biện / Từ chối khóa học
  const [rejectionDetailModal, setRejectionDetailModal] = useState({
    isOpen: false,
    course: null,
  });

  useEffect(() => {
    if (toastMsg) {
      const timer = setTimeout(() => setToastMsg(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toastMsg]);

  // Sample Thumbnail Suggestions
  const sampleThumbnails = [
    { label: 'Ngữ pháp A1-A2', url: 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=600&auto=format&fit=crop&q=80' },
    { label: 'Từ vựng B1', url: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=600&auto=format&fit=crop&q=80' },
    { label: 'Giao tiếp B2', url: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=600&auto=format&fit=crop&q=80' },
    { label: 'Luyện thi TOEIC', url: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=600&auto=format&fit=crop&q=80' },
    { label: 'IELTS Master', url: 'https://images.unsplash.com/photo-1513258496099-48168024aec0?w=600&auto=format&fit=crop&q=80' },
  ];

  // Load danh sách khóa học của đúng giảng viên này từ CSDL
  const fetchTeacherCourses = async () => {
    setIsLoading(true);
    try {
      const [teachingRes, allCoursesRes, catsRes] = await Promise.allSettled([
        courseAPI.getTeachingCourses(),
        courseAPI.getCourses(),
        courseAPI.getCategories(),
      ]);

      let teacherCoursesList = [];
      if (teachingRes.status === 'fulfilled' && teachingRes.value.data) {
        const tList = teachingRes.value.data.data || teachingRes.value.data.results || teachingRes.value.data;
        if (Array.isArray(tList) && tList.length > 0) {
          teacherCoursesList = tList;
        }
      }

      // Lọc chính xác theo email/ID/tên của giáo viên đang đăng nhập (kể cả vai trò giảng viên chính hoặc đồng giảng dạy)
      if (teacherCoursesList.length === 0 && allCoursesRes.status === 'fulfilled' && allCoursesRes.value.data) {
        const allList = allCoursesRes.value.data.results || allCoursesRes.value.data.data?.results || allCoursesRes.value.data.data || allCoursesRes.value.data;
        if (Array.isArray(allList) && user) {
          teacherCoursesList = allList.filter((c) => {
            const isEmailMatch = user.email && c.teacher?.email && c.teacher.email.toLowerCase() === user.email.toLowerCase();
            const isIdMatch = user.id && c.teacher?.id && String(c.teacher.id) === String(user.id);
            const isNameMatch = user.full_name && c.teacher?.full_name && c.teacher.full_name.trim().toLowerCase() === user.full_name.trim().toLowerCase();
            const isCoTeacher = Array.isArray(c.co_teachers) && c.co_teachers.some((ct) =>
              (user.id && String(ct.id) === String(user.id)) ||
              (user.email && ct.email && ct.email.toLowerCase() === user.email.toLowerCase()) ||
              (user.full_name && ct.full_name && ct.full_name.trim().toLowerCase() === user.full_name.trim().toLowerCase())
            );
            return isEmailMatch || isIdMatch || isNameMatch || isCoTeacher;
          });
        }
      }

      setCourses(teacherCoursesList);

      if (catsRes.status === 'fulfilled' && catsRes.value.data) {
        const catList = catsRes.value.data.results || catsRes.value.data.data || catsRes.value.data || [];
        if (Array.isArray(catList)) {
          setCategories(catList);
          if (catList.length > 0 && !newCategoryId) {
            setNewCategoryId(catList[0].id);
          }
        }
      }
    } catch (err) {
      console.warn('Could not fetch teacher courses:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCourseUpdatedOrDeleted = (deletedCourseId) => {
    if (deletedCourseId) {
      setCourses((prev) => prev.filter((c) => c.id !== deletedCourseId && c.slug !== deletedCourseId));
    }
    fetchTeacherCourses();
  };

  useEffect(() => {
    fetchTeacherCourses();
  }, [user]);

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || isSubmittingCourse) return;

    setIsSubmittingCourse(true);
    try {
      const payload = {
        title: newTitle.trim(),
        slug: newSlug.trim() || generateSlug(newTitle),
        description: newDescription.trim() || `Khóa học ${newTitle} chuẩn hóa CEFR ${newLevel}.`,
        level: newLevel,
        category_id: newCategoryId || null,
        thumbnail_url: newThumbnailUrl.trim(),
        price: isFree ? 0 : Number(hasDiscount ? newPrice : (newOriginalPrice || newPrice)),
        original_price: isFree ? null : Number(newOriginalPrice || newPrice),
        is_free: isFree,
        status: newStatus,
      };

      const res = await courseAPI.createCourse(payload);
      const successMessage = res.data?.message || `✓ Đã tạo thành công khóa học "${newTitle}"!`;
      setToastMsg(`✓ ${successMessage}`);
      setNewTitle('');
      setNewSlug('');
      setNewDescription('');
      setNewAiContext('');
      setNewPrice(0);
      setNewOriginalPrice(0);
      setHasDiscount(false);
      setIsFree(true);
      setNewStatus('PENDING');
      setShowCreateModal(false);
      fetchTeacherCourses();
    } catch (err) {
      const errorMsg =
        err.response?.data?.message ||
        err.response?.data?.detail ||
        (typeof err.response?.data === 'string' ? err.response.data : null) ||
        err.message ||
        'Không thể tạo khóa học!';
      setToastMsg(`⚠️ ${errorMsg}`);
    } finally {
      setIsSubmittingCourse(false);
    }
  };

  // Tự động sinh hoặc mở rộng mô tả khóa học chi tiết và chuyên nghiệp bằng AI (có hỗ trợ ngữ cảnh giảng viên)
  const handleGenerateAIDescription = async () => {
    if (!newTitle.trim()) {
      setToastMsg('Vui lòng nhập "Tiêu đề khóa học" trước để AI có thể viết mô tả phù hợp!');
      return;
    }

    setIsGeneratingDesc(true);
    const selectedCat = categories.find((c) => String(c.id) === String(newCategoryId));
    const categoryName = selectedCat ? selectedCat.name : 'Tiếng Anh Tổng Quát';
    const effectiveContext = (newAiContext || '').trim() || (newDescription || '').trim();

    try {
      const res = await aiAPI.generateCourseDescription({
        title: newTitle.trim(),
        target_type: 'COURSE',
        category: categoryName,
        level: newLevel,
        is_free: isFree,
        price: Number(newPrice || 0),
        context: effectiveContext,
      });

      const aiText = res.data?.data?.description || res.data?.description;
      if (aiText && aiText.length > 50) {
        setNewDescription(aiText.trim());
        setToastMsg(
          effectiveContext
            ? 'AI đã mở rộng mô tả khóa học bám sát ngữ cảnh bạn cung cấp!'
            : 'AI đã tự động tư duy và viết xong bản mô tả chi tiết cho khóa học!'
        );
      } else {
        throw new Error('Empty response from AI backend');
      }
    } catch (e) {
      console.warn('AI Description Generation error:', e);
      setToastMsg('Không thể kết nối đến máy chủ AI để sinh mô tả.');
    } finally {
      setIsGeneratingDesc(false);
    }
  };

  const totalLessons = courses.reduce((acc, c) => acc + (c.total_lessons || 0), 0);
  const totalStudents = courses.reduce((acc, c) => acc + (c.total_students || 0), 0);
  const avgCompletionRate = courses.length > 0
    ? Math.round(courses.reduce((acc, c) => acc + (c.completion_rate || 0), 0) / courses.length)
    : 0;
  const teacherDisplayName = user?.full_name || 'Giảng viên';

  // Lọc danh sách khóa học theo trạng thái tab được chọn
  const filteredCourses = useMemo(() => {
    return courses.filter((c) => statusFilter === 'ALL' || c.status === statusFilter);
  }, [courses, statusFilter]);

  return (
    <div>
      {/* Breadcrumb Navigation */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          <button
            onClick={onBackToDashboard}
            style={{ background: 'none', border: 'none', color: '#0284c7', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            <i className="fa-solid fa-arrow-left"></i>
            <span>Trang chủ</span>
          </button>
          <span>/</span>
          <span style={{ color: 'var(--text-main)', fontWeight: '700' }}>Studio Giảng dạy ({teacherDisplayName})</span>
        </div>
      </div>

      {/* Header Banner Dành Riêng Cho Giảng Viên Đang Đăng Nhập */}
      <div
        style={{
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: 'var(--radius-lg)',
          padding: '24px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: 'var(--radius-full)',
              backgroundColor: '#dbeafe',
              color: '#1d4ed8',
              fontSize: '0.75rem',
              fontWeight: '800',
              marginBottom: '8px',
            }}
          >
            <i className="fa-solid fa-chalkboard-user"></i>
            <span>TEACHER STUDIO & QUẢN LÝ GIẢNG DẠY CSDL</span>
          </div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: '800', color: '#0f172a' }}>
            Không gian Giảng viên - {teacherDisplayName}
          </h1>
          <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: '4px' }}>
            Quản lý chương trình giảng dạy, ngân hàng đề thi AI và theo dõi kết quả học tập thực tế từ PostgreSQL.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            className="btn-primary"
            onClick={() => setShowCreateModal(true)}
            style={{ backgroundColor: '#0284c7' }}
          >
            <i className="fa-solid fa-plus"></i>
            <span>Tạo khóa học mới</span>
          </button>

          <button
            className="btn-primary"
            onClick={() => {
              setSelectedCourseForAIQuiz(null);
              setShowAIQuizModal(true);
            }}
            style={{ background: 'linear-gradient(135deg, #0284c7 0%, #6366f1 100%)', border: 'none' }}
          >
            <i className="fa-solid fa-wand-magic-sparkles"></i>
            <span>Soạn / AI Sinh đề thi</span>
          </button>

          <button
            className="btn-primary"
            onClick={onNavigateToFlashcards}
            style={{ backgroundColor: '#8b5cf6', boxShadow: '0 4px 12px rgba(139, 92, 246, 0.35)' }}
            title="Mở Sổ tay từ vựng Flashcards & Thêm thẻ mới"
          >
            <i className="fa-solid fa-layer-group"></i>
            <span>Flashcards Từ Vựng</span>
          </button>

          <button
            className="btn-primary"
            onClick={onOpenQuizImport}
            style={{ backgroundColor: '#e11d48' }}
          >
            <i className="fa-solid fa-file-import"></i>
            <span>Import Đề thi (Word/Excel)</span>
          </button>
        </div>
      </div>

      {/* Stats Counter Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div className="stat-counter-card">
          <div className="stat-counter-icon sky">
            <i className="fa-solid fa-book-open"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">KHÓA HỌC CỦA BẠN</span>
            <span className="stat-counter-val">{courses.length}</span>
            <span className="stat-counter-sub">Khóa giảng dạy thực tế</span>
          </div>
        </div>

        <div className="stat-counter-card">
          <div className="stat-counter-icon emerald">
            <i className="fa-solid fa-users"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">TỔNG HỌC VIÊN</span>
            <span className="stat-counter-val">{totalStudents}</span>
            <span className="stat-counter-sub">Đã đăng ký học</span>
          </div>
        </div>

        <div className="stat-counter-card">
          <div className="stat-counter-icon purple">
            <i className="fa-solid fa-circle-play"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">BÀI GIẢNG VIDEO</span>
            <span className="stat-counter-val">{totalLessons} bài</span>
            <span className="stat-counter-sub">Có tài liệu đính kèm</span>
          </div>
        </div>

        <div className="stat-counter-card">
          <div className="stat-counter-icon orange">
            <i className="fa-solid fa-award"></i>
          </div>
          <div className="stat-counter-content">
            <span className="stat-counter-title">TỶ LỆ HOÀN THÀNH</span>
            <span className="stat-counter-val">{avgCompletionRate}%</span>
            <span className="stat-counter-sub">Học viên đạt chuẩn</span>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-color)', marginBottom: '20px' }}>
        <button
          onClick={() => setActiveTab('courses')}
          style={{
            padding: '10px 20px',
            border: 'none',
            borderBottom: activeTab === 'courses' ? '3px solid #0284c7' : '3px solid transparent',
            backgroundColor: 'transparent',
            color: activeTab === 'courses' ? '#0284c7' : 'var(--text-muted)',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: 'pointer',
          }}
        >
          <i className="fa-solid fa-book-open" style={{ marginRight: '6px' }}></i>
          <span>Khóa học phụ trách ({courses.length})</span>
        </button>

        <button
          onClick={() => {
            setSelectedGradebookCourseId('ALL');
            setActiveTab('gradebook');
          }}
          style={{
            padding: '10px 20px',
            border: 'none',
            borderBottom: activeTab === 'gradebook' ? '3px solid #0284c7' : '3px solid transparent',
            backgroundColor: 'transparent',
            color: activeTab === 'gradebook' ? '#0284c7' : 'var(--text-muted)',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: 'pointer',
          }}
        >
          <i className="fa-solid fa-user-graduate" style={{ marginRight: '6px' }}></i>
          <span>Học viên & Sổ điểm ({totalStudents})</span>
        </button>
      </div>

      {/* Tab 1: Quản lý khóa học */}
      {activeTab === 'courses' && (
        <div>
          {/* Filter by Status Pills */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap', alignItems: 'center' }}>
            {[
              { key: 'ALL', label: `Tất cả (${courses.length})` },
              { key: 'PUBLISHED', label: `✓ Đã duyệt (${courses.filter((c) => c.status === 'PUBLISHED').length})`, color: '#059669' },
              { key: 'PENDING', label: `⏳ Đang duyệt (${courses.filter((c) => c.status === 'PENDING').length})`, color: '#d97706' },
              { key: 'REJECTED', label: `✗ Bị từ chối (${courses.filter((c) => c.status === 'REJECTED').length})`, color: '#dc2626' },
              { key: 'DRAFT', label: `Bản nháp (${courses.filter((c) => c.status === 'DRAFT').length})`, color: '#64748b' },
            ].map((pill) => {
              const isSelected = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(pill.key);
                    setCurrentPage(1);
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '20px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    border: isSelected ? `1.5px solid ${pill.color || '#0284c7'}` : '1px solid var(--border-color)',
                    backgroundColor: isSelected ? (pill.color ? `${pill.color}15` : '#0284c715') : 'var(--bg-surface)',
                    color: isSelected ? (pill.color || '#0284c7') : 'var(--text-muted)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {isLoading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: '1.5rem', color: '#0284c7' }}></i>
              <p style={{ marginTop: '10px' }}>Đang tải danh sách khóa học của bạn...</p>
            </div>
          ) : courses.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-card)' }}>
              <i className="fa-solid fa-folder-open" style={{ fontSize: '2.5rem', color: '#94a3b8', marginBottom: '12px' }}></i>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>Chưa có khóa học nào được tạo</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: '8px auto 16px', maxWidth: '450px' }}>
                Bạn chưa phụ trách khóa học nào. Hãy bấm nút bên dưới để tạo khóa học đầu tiên của bạn.
              </p>
              <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
                <i className="fa-solid fa-plus"></i>
                <span>Tạo khóa học mới</span>
              </button>
            </div>
          ) : (
            <>
              {filteredCourses.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-card)' }}>
                  <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.9rem' }}>
                    Không có khóa học nào thuộc trạng thái này.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
                  {filteredCourses
                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                    .map((course) => (
                      <div
                        key={course.id}
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderRadius: 'var(--radius-lg)',
                          border: course.status === 'REJECTED' ? '1px solid #fca5a5' : course.status === 'PENDING' ? '1px solid #fde68a' : '1px solid var(--border-card)',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          boxShadow: 'var(--shadow-sm)',
                        }}
                      >
                        {/* Course Thumbnail Image */}
                        <div
                          style={{ height: '150px', position: 'relative', overflow: 'hidden', backgroundColor: '#0284c7', cursor: 'pointer' }}
                          onClick={() => {
                            setSelectedCourseForCurriculum(course);
                            setShowCurriculumModal(true);
                          }}
                        >
                          {course.thumbnail_url ? (
                            <img
                              src={course.thumbnail_url}
                              alt={course.title}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              onError={(e) => {
                                e.target.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '2.5rem' }}>
                              <i className="fa-solid fa-graduation-cap"></i>
                            </div>
                          )}

                          <div style={{ position: 'absolute', top: '10px', left: '10px', display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                padding: '3px 8px',
                                borderRadius: '4px',
                                backgroundColor: 'rgba(15, 23, 42, 0.8)',
                                color: 'white',
                                fontSize: '0.72rem',
                                fontWeight: '800',
                              }}
                            >
                              CEFR {course.level || 'B1'}
                            </span>
                            {course.status === 'PENDING' && (
                              <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#f59e0b', color: 'white', fontSize: '0.72rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-clock"></i> Đang duyệt
                              </span>
                            )}
                            {course.status === 'PUBLISHED' && (
                              <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#10b981', color: 'white', fontSize: '0.72rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-check"></i> Đã duyệt
                              </span>
                            )}
                            {course.status === 'REJECTED' && (
                              <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#ef4444', color: 'white', fontSize: '0.72rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-triangle-exclamation"></i> Bị từ chối
                              </span>
                            )}
                            {course.status === 'DRAFT' && (
                              <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#64748b', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                                Bản nháp
                              </span>
                            )}
                            {course.status === 'ARCHIVED' && (
                              <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#334155', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                                Lưu trữ
                              </span>
                            )}
                          </div>

                          <span
                            style={{
                              position: 'absolute',
                              top: '10px',
                              right: '10px',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              backgroundColor: course.is_free ? '#10b981' : '#0284c7',
                              color: 'white',
                              fontSize: '0.72rem',
                              fontWeight: '800',
                            }}
                          >
                            {course.is_free ? 'Miễn phí' : `${Number(course.price || 0).toLocaleString('vi-VN')} đ`}
                          </span>
                        </div>

                        {/* Course Card Body */}
                        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase' }}>
                              {course.category?.name || 'Tiếng Anh'}
                            </span>
                            {user && String(course.teacher?.id) === String(user.id) ? (
                              <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#ecfdf5', color: '#059669', fontWeight: '700' }}>
                                Trưởng bộ môn
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '700' }}>
                                Đồng giảng dạy
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            <span><i className="fa-solid fa-user-tie" style={{ color: '#0284c7', marginRight: '4px' }}></i><strong>{course.teacher?.full_name || teacherDisplayName}</strong></span>
                            {course.co_teachers && course.co_teachers.length > 0 && (
                              <span style={{ color: '#64748b' }}>
                                • Đồng giảng: {course.co_teachers.map((ct) => ct.full_name).join(', ')}
                              </span>
                            )}
                          </div>

                          {course.reviewed_by && (
                            <div style={{ fontSize: '0.73rem', color: '#0284c7', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <i className="fa-solid fa-user-shield"></i>
                              <span>Người duyệt: <strong>{course.reviewed_by.full_name || 'Ban Quản Trị'}</strong></span>
                            </div>
                          )}

                          <h3
                            style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '6px', lineHeight: '1.3', cursor: 'pointer' }}
                            onClick={() => {
                              setSelectedCourseForCurriculum(course);
                              setShowCurriculumModal(true);
                            }}
                          >
                            {cleanCourseTitle(course.title)}
                          </h3>
                          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '14px', flex: 1, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {course.description}
                          </p>

                          {/* Rejection Alert Banner */}
                          {course.status === 'REJECTED' && (
                            <div
                              style={{
                                backgroundColor: '#fef2f2',
                                border: '1px solid #fecaca',
                                borderRadius: '8px',
                                padding: '10px 12px',
                                marginBottom: '12px',
                                fontSize: '0.78rem',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '800', color: '#991b1b', marginBottom: '4px' }}>
                                <i className="fa-solid fa-clipboard-check" style={{ color: '#dc2626' }}></i>
                                <span>Ý kiến nhận xét từ Ban Quản Trị (Admin):</span>
                              </div>
                              <div style={{ color: '#b91c1c', fontStyle: 'italic', marginBottom: '8px', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                "{course.rejection_reason || 'Nội dung chưa đạt chuẩn. Vui lòng cập nhật giáo trình và gửi duyệt lại.'}"
                              </div>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => setRejectionDetailModal({ isOpen: true, course })}
                                  style={{
                                    padding: '5px 10px',
                                    backgroundColor: '#ffffff',
                                    color: '#b91c1c',
                                    border: '1px solid #fca5a5',
                                    borderRadius: '5px',
                                    fontSize: '0.74rem',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    transition: 'all 0.15s ease',
                                  }}
                                  title="Xem toàn bộ văn bản phản biện và các hạng mục cần khắc phục"
                                >
                                  <i className="fa-solid fa-eye"></i>
                                  <span>Xem chi tiết từ chối</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await courseAPI.updateCourse(course.id, { status: 'PENDING' });
                                      setToastMsg(`✓ Đã gửi yêu cầu xét duyệt lại cho khóa "${course.title}"!`);
                                      fetchTeacherCourses();
                                    } catch (err) {
                                      setToastMsg('Lỗi khi gửi yêu cầu duyệt lại.');
                                    }
                                  }}
                                  style={{
                                    padding: '5px 10px',
                                    backgroundColor: '#dc2626',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '5px',
                                    fontSize: '0.74rem',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  <i className="fa-solid fa-rotate-right"></i>
                                  <span>Gửi duyệt lại</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Draft Notice & Quick Submit-for-Review Banner */}
                          {course.status === 'DRAFT' && (
                            <div
                              style={{
                                backgroundColor: '#f8fafc',
                                border: '1px dashed #cbd5e1',
                                borderRadius: '8px',
                                padding: '8px 10px',
                                marginBottom: '12px',
                                fontSize: '0.76rem',
                                color: '#475569',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <span>
                                <i className="fa-solid fa-file-pen" style={{ color: '#64748b', marginRight: '5px' }}></i>
                                Bản nháp nội bộ (học viên chưa thấy).
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await courseAPI.updateCourse(course.id, { status: 'PENDING' });
                                    setToastMsg(`✓ Đã gửi khóa "${course.title}" sang Admin duyệt! Trạng thái: Đang duyệt.`);
                                    fetchTeacherCourses();
                                  } catch (err) {
                                    setToastMsg(err?.response?.data?.message || 'Lỗi khi gửi yêu cầu phê duyệt khóa học.');
                                  }
                                }}
                                style={{
                                  padding: '4px 10px',
                                  backgroundColor: '#f59e0b',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: '5px',
                                  fontSize: '0.73rem',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <i className="fa-solid fa-paper-plane"></i>
                                <span>Xuất bản (Gửi duyệt)</span>
                              </button>
                            </div>
                          )}

                          {/* Pending Notice Banner */}
                          {course.status === 'PENDING' && (
                            <div
                              style={{
                                backgroundColor: course.is_resubmitted ? '#eff6ff' : '#fffbeb',
                                border: `1px solid ${course.is_resubmitted ? '#bfdbfe' : '#fde68a'}`,
                                borderRadius: '6px',
                                padding: '8px 10px',
                                marginBottom: '12px',
                                fontSize: '0.76rem',
                                color: course.is_resubmitted ? '#1d4ed8' : '#92400e',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <i className={course.is_resubmitted ? "fa-solid fa-arrows-rotate" : "fa-solid fa-hourglass-half"} style={{ color: course.is_resubmitted ? '#2563eb' : '#d97706' }}></i>
                              <span>
                                {course.is_resubmitted
                                  ? 'Đã gửi duyệt lại sau chỉnh sửa. Đang chờ Ban Quản Trị (Admin) đánh giá lại.'
                                  : 'Khóa học đang chờ Ban Quản Trị (Admin) xét duyệt trước khi công khai cho học viên.'}
                              </span>
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: '12px', fontSize: '0.8rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-color)', paddingTop: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
                            <span><i className="fa-solid fa-layer-group"></i> {course.total_chapters != null ? course.total_chapters : (course.chapters?.length || 0)} chương</span>
                            <span><i className="fa-solid fa-circle-play"></i> {course.total_lessons != null ? course.total_lessons : (course.chapters?.reduce((acc, ch) => acc + (ch.lessons?.length || 0), 0) || 0)} bài giảng</span>
                            <span style={{ color: (course.total_students || 0) > 0 ? '#0284c7' : 'var(--text-muted)', fontWeight: '700' }}>
                              <i className="fa-solid fa-users"></i> {course.total_students || 0} học viên
                            </span>
                          </div>

                          {/* Action Buttons */}
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              className="btn-outline"
                              onClick={() => {
                                setSelectedCourseForCurriculum(course);
                                setShowCurriculumModal(true);
                              }}
                              style={{ flex: 1, minWidth: '130px', justifyContent: 'center', fontSize: '0.78rem' }}
                            >
                              <i className="fa-solid fa-pen-ruler"></i>
                              <span>Quản lý giáo trình</span>
                            </button>

                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() => {
                                setSelectedGradebookCourseId(course.id);
                                setActiveTab('gradebook');
                              }}
                              style={{
                                padding: '6px 10px',
                                fontSize: '0.78rem',
                                color: '#0284c7',
                                borderColor: '#bfdbfe',
                                backgroundColor: '#eff6ff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontWeight: '700',
                              }}
                              title={`Xem danh sách & điểm số của ${course.total_students || 0} học viên trong khóa "${course.title}"`}
                            >
                              <i className="fa-solid fa-users"></i>
                              <span>Học viên ({course.total_students || 0})</span>
                            </button>

                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => {
                                setSelectedCourseForAIQuiz(course);
                                setShowAIQuizModal(true);
                              }}
                              style={{ padding: '6px 12px', fontSize: '0.78rem', backgroundColor: '#0284c7' }}
                              title={`Soạn đề thi trắc nghiệm trực tiếp cho khóa "${course.title}"`}
                            >
                              <i className="fa-solid fa-file-pen"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Phân trang Khóa học (Hiển thị 8 khóa học / 1 trang) */}
              <Pagination
                currentPage={currentPage}
                totalPages={Math.ceil(filteredCourses.length / itemsPerPage)}
                totalItems={filteredCourses.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            </>
          )}
        </div>
      )}

      {/* Tab 2: Quản lý học viên & Sổ điểm theo khóa học */}
      {activeTab === 'gradebook' && (
        <TeacherGradebookView
          initialCourseId={selectedGradebookCourseId}
          onCourseChange={setSelectedGradebookCourseId}
        />
      )}

      {/* Modal Studio Quản lý Toàn Diện Giáo Trình Khóa Học (Thêm, Sửa, Xóa Course, Chapter, Lesson, Material) */}
      <TeacherCourseCurriculumModal
        isOpen={showCurriculumModal}
        onClose={() => setShowCurriculumModal(false)}
        course={selectedCourseForCurriculum}
        onCourseUpdated={handleCourseUpdatedOrDeleted}
        user={user}
      />

      {/* Modal Soạn Đề Thi Trắc Nghiệm Thủ Công cho Giảng Viên */}
      <TeacherManualQuizModal
        isOpen={showAIQuizModal}
        onClose={() => {
          setShowAIQuizModal(false);
          setSelectedCourseForAIQuiz(null);
        }}
        onSaveSuccess={(msg) => {
          fetchTeacherCourses();
          setToastMsg(typeof msg === 'string' ? msg : 'Đã tạo và lưu đề thi vào CSDL Ngân Hàng Đề Thi thành công!');
        }}
        courses={courses}
        initialCourse={selectedCourseForAIQuiz}
      />

      {/* Modal Tạo Khóa Học Mới với Hình Ảnh */}
      {showCreateModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: '560px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '26px',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-main)' }}>Tạo Khóa Học Tiếng Anh Mới</h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Nhập thông tin khóa học, hình ảnh và lưu vào CSDL</p>
              </div>
              <button onClick={() => setShowCreateModal(false)} style={{ fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Banner Lưu ý Chính sách Thẩm định & Giới hạn tạo khóa học */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '10px 14px',
                backgroundColor: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '10px',
                marginBottom: '16px',
                fontSize: '0.76rem',
                color: '#0369a1',
                lineHeight: '1.45',
              }}
            >
              <i className="fa-solid fa-shield-halved" style={{ fontSize: '1.1rem', marginTop: '2px', color: '#0284c7' }}></i>
              <div>
                <strong style={{ fontSize: '0.8rem', color: '#0284c7' }}>Chính sách Kiểm soát Chất lượng & Chống Spam:</strong>
                <div style={{ marginTop: '2px', color: '#0c4a6e' }}>
                  • Mỗi giảng viên được tạo tối đa <strong>5 khóa học mới/ngày</strong> để đảm bảo tiến độ kiểm duyệt giáo trình.
                  <br />
                  • Khoảng cách tối thiểu giữa 2 lần tạo là <strong>30 giây</strong> để tránh trùng lặp dữ liệu.
                  <br />
                  • Khóa học mới sẽ được gửi tới Ban Quản Trị (Admin) duyệt trước khi công khai cho học viên.
                </div>
              </div>
            </div>

            <form onSubmit={handleCreateCourse} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  Tiêu đề khóa học:
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Chinh Phục Ngữ Pháp CEFR B2..."
                  value={newTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewTitle(val);
                    if (!newSlug || newSlug === generateSlug(newTitle)) {
                      setNewSlug(generateSlug(val));
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.88rem',
                  }}
                  required
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700' }}>
                    Slug định danh URL:
                  </label>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Chuẩn SEO (elearning.vn/courses/<strong>{newSlug || 'ten-khoa-hoc'}</strong>)
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span style={{ padding: '9px 12px', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRight: 'none', borderRadius: 'var(--radius-md) 0 0 var(--radius-md)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    /courses/
                  </span>
                  <input
                    type="text"
                    placeholder="chinh-phuc-ngu-phap-b2"
                    value={newSlug}
                    onChange={(e) => setNewSlug(generateSlug(e.target.value))}
                    style={{
                      flex: 1,
                      padding: '9px 12px',
                      borderRadius: '0 var(--radius-md) var(--radius-md) 0',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700' }}>
                    Ảnh đại diện khóa học (Thumbnail):
                  </label>
                  <label
                    htmlFor="create-course-thumb-file"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      color: '#0284c7',
                      backgroundColor: '#e0f2fe',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    <i className="fa-solid fa-cloud-arrow-up"></i>
                    <span>Tải ảnh từ máy tính</span>
                  </label>
                  <input
                    id="create-course-thumb-file"
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          setNewThumbnailUrl(event.target.result);
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Nhập URL ảnh hoặc bấm nút 'Tải ảnh từ máy tính' ở trên..."
                  value={newThumbnailUrl}
                  onChange={(e) => setNewThumbnailUrl(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.85rem',
                  }}
                />

                {/* Thumbnail Preview */}
                {newThumbnailUrl && (
                  <div style={{ marginTop: '8px', height: '110px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)', position: 'relative' }}>
                    <img
                      src={newThumbnailUrl}
                      alt="Preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => (e.target.style.display = 'none')}
                    />
                    <button
                      type="button"
                      onClick={() => setNewThumbnailUrl('')}
                      style={{
                        position: 'absolute',
                        top: '6px',
                        right: '6px',
                        backgroundColor: 'rgba(0,0,0,0.6)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '50%',
                        width: '24px',
                        height: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                      }}
                      title="Gỡ ảnh"
                    >
                      <i className="fa-solid fa-xmark"></i>
                    </button>
                  </div>
                )}

                {/* Quick Sample Thumbnails */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {sampleThumbnails.map((st, sIdx) => (
                    <button
                      key={sIdx}
                      type="button"
                      onClick={() => setNewThumbnailUrl(st.url)}
                      style={{
                        padding: '3px 8px',
                        fontSize: '0.72rem',
                        fontWeight: '600',
                        borderRadius: '4px',
                        backgroundColor: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        cursor: 'pointer',
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Danh mục:
                  </label>
                  <select
                    value={newCategoryId}
                    onChange={(e) => setNewCategoryId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                    }}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Trình độ CEFR:
                  </label>
                  <select
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                    }}
                  >
                    <option value="A1">CEFR A1 Beginner</option>
                    <option value="A2">CEFR A2 Elementary</option>
                    <option value="B1">CEFR B1 Intermediate</option>
                    <option value="B2">CEFR B2 Upper-Intermediate</option>
                    <option value="C1">CEFR C1 Advanced</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Trạng thái:
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 10px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                    }}
                  >
                    <option value="PENDING">Xuất bản (Gửi duyệt Admin)</option>
                    <option value="DRAFT">Lưu bản nháp (DRAFT)</option>
                  </select>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-main)' }}>
                    Mô tả khóa học:
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateAIDescription}
                    disabled={isGeneratingDesc}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.78rem',
                      fontWeight: '700',
                      color: '#7c3aed',
                      backgroundColor: '#f5f3ff',
                      border: '1px solid #ddd6fe',
                      padding: '4px 12px',
                      borderRadius: '6px',
                      cursor: isGeneratingDesc ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                    title="AI tự động gợi ý mới hoặc mở rộng từ đoạn ngữ cảnh / ý tưởng bạn nhập bên dưới"
                  >
                    <i className={`fa-solid ${isGeneratingDesc ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'}`}></i>
                    <span>
                      {isGeneratingDesc
                        ? 'AI đang mở rộng nội dung...'
                        : (newAiContext.trim() || newDescription.trim())
                        ? 'AI Mở rộng từ ngữ cảnh'
                        : 'AI Gợi ý mô tả chi tiết'}
                    </span>
                  </button>
                </div>

                {/* Hộp nhập Ngữ cảnh / Ý tưởng ban đầu để AI mở rộng */}
                <div
                  style={{
                    marginBottom: '8px',
                    padding: '9px 11px',
                    borderRadius: '8px',
                    backgroundColor: '#faf5ff',
                    border: '1px dashed #c4b5fd',
                  }}
                >
                  <label
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: '700',
                      color: '#6d28d9',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      marginBottom: '4px',
                    }}
                  >
                    <i className="fa-solid fa-lightbulb"></i>
                    <span>Ngữ cảnh / Ý tưởng ban đầu để AI mở rộng (tùy chọn):</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="VD: Khóa học tập trung luyện phản xạ giao tiếp công sở cho người đi làm bận rộn, học qua tình huống họp nhóm, viết email và thuyết trình..."
                    value={newAiContext}
                    onChange={(e) => setNewAiContext(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: '6px',
                      border: '1px solid #ddd6fe',
                      backgroundColor: '#ffffff',
                      fontSize: '0.82rem',
                      lineHeight: '1.45',
                      outline: 'none',
                    }}
                  />
                </div>

                <textarea
                  rows={5}
                  placeholder="Nhập mô tả khóa học, mục tiêu đầu ra và nội dung giảng dạy (hoặc bấm nút AI ở trên để mở rộng)..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.85rem',
                    lineHeight: '1.5',
                  }}
                />
              </div>

              {/* Price & Discount Section (Compact with Select) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', backgroundColor: 'var(--bg-subtle)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: '700' }}>
                    <input
                      type="checkbox"
                      checked={isFree}
                      onChange={(e) => {
                        setIsFree(e.target.checked);
                        if (e.target.checked) {
                          setHasDiscount(false);
                          setNewPrice(0);
                          setNewOriginalPrice(0);
                        }
                      }}
                    />
                    <span>Khóa học Miễn phí 100%</span>
                  </label>
                  {!isFree && hasDiscount && (
                    <span style={{ fontSize: '0.74rem', color: '#7c3aed', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <i className="fa-solid fa-tags"></i>
                      <span>Đang áp dụng khuyến mãi</span>
                    </span>
                  )}
                </div>

                {!isFree && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', display: 'block', marginBottom: '4px', color: 'var(--text-main)' }}>
                        Giá gốc niêm yết (VNĐ):
                      </label>
                      <input
                        type="number"
                        value={newOriginalPrice !== null && newOriginalPrice !== undefined ? newOriginalPrice : ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Math.max(0, Number(e.target.value));
                          setNewOriginalPrice(val);
                          if (val === 0 || val === '') {
                            setNewPrice(0);
                            setDiscountPercent(0);
                            setHasDiscount(false);
                          } else if (hasDiscount && discountPercent > 0) {
                            setNewPrice(Math.round(val * (1 - discountPercent / 100)));
                          } else {
                            setNewPrice(val);
                          }
                        }}
                        placeholder="VD: 200000 (0 = Miễn phí)"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', display: 'block', marginBottom: '4px', color: 'var(--text-main)' }}>
                        Mức giảm giá:
                      </label>
                      <select
                        value={
                          !hasDiscount || Number(discountPercent) === 0
                            ? '0'
                            : [10, 20, 30, 40, 50, 60, 70].includes(Number(discountPercent))
                              ? String(discountPercent)
                              : 'custom'
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '0') {
                            setHasDiscount(false);
                            setDiscountPercent(0);
                            setNewPrice(newOriginalPrice || 0);
                          } else if (val === 'custom') {
                            setHasDiscount(true);
                            if (!discountPercent) setDiscountPercent(20);
                            const base = Number(newOriginalPrice || newPrice || 200000);
                            if (!newOriginalPrice) setNewOriginalPrice(base);
                            setNewPrice(Math.round(base * (1 - (discountPercent || 20) / 100)));
                          } else {
                            const pct = Number(val);
                            setHasDiscount(true);
                            setDiscountPercent(pct);
                            const base = Number(newOriginalPrice || newPrice || 200000);
                            if (!newOriginalPrice) setNewOriginalPrice(base);
                            setNewPrice(Math.round(base * (1 - pct / 100)));
                          }
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: hasDiscount ? '1px solid #c084fc' : '1px solid var(--border-color)',
                          fontSize: '0.85rem',
                          fontWeight: hasDiscount ? '700' : '500',
                          color: hasDiscount ? '#7c3aed' : 'var(--text-main)',
                          backgroundColor: hasDiscount ? '#faf5ff' : 'var(--bg-surface)',
                          cursor: 'pointer',
                        }}
                      >
                        <option value="0">Không giảm giá (0%)</option>
                        <option value="10">Giảm 10%</option>
                        <option value="20">Giảm 20%</option>
                        <option value="30">Giảm 30%</option>
                        <option value="40">Giảm 40%</option>
                        <option value="50">Giảm 50%</option>
                        <option value="60">Giảm 60%</option>
                        <option value="70">Giảm 70%</option>
                        <option value="custom">Tùy chỉnh...</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Dòng giá bán thực tế & Preview (khi có giảm giá) */}
                {!isFree && hasDiscount && Number(newOriginalPrice) > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      backgroundColor: '#f5f3ff',
                      borderRadius: '6px',
                      border: '1px solid #ddd6fe',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: '700', color: '#15803d' }}>
                        Học phí sau giảm:
                      </span>
                      <input
                        type="number"
                        value={newPrice}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setNewPrice(val);
                          if (newOriginalPrice && Number(newOriginalPrice) > 0) {
                            const pct = Math.round(((Number(newOriginalPrice) - val) / Number(newOriginalPrice)) * 100);
                            setDiscountPercent(pct > 0 ? pct : 0);
                          }
                        }}
                        style={{
                          width: '110px',
                          padding: '4px 8px',
                          borderRadius: '4px',
                          border: '1px solid #86efac',
                          fontSize: '0.88rem',
                          fontWeight: '800',
                          color: '#15803d',
                          backgroundColor: '#ffffff',
                        }}
                      />
                      <span style={{ fontSize: '0.78rem', fontWeight: '700', color: '#15803d' }}>VNĐ</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.78rem', textDecoration: 'line-through', color: '#94a3b8' }}>
                        {Number(newOriginalPrice).toLocaleString('vi-VN')} đ
                      </span>
                      <span
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: '800',
                          color: '#dc2626',
                          backgroundColor: '#fee2e2',
                          padding: '2px 8px',
                          borderRadius: '4px',
                        }}
                      >
                        Tiết kiệm {discountPercent || Math.round(((Number(newOriginalPrice) - Number(newPrice)) / Number(newOriginalPrice)) * 100)}%
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isSubmittingCourse}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isSubmittingCourse}
                  style={{
                    padding: '10px 22px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: isSubmittingCourse ? 'not-allowed' : 'pointer',
                    opacity: isSubmittingCourse ? 0.75 : 1,
                  }}
                >
                  <i className={`fa-solid ${isSubmittingCourse ? 'fa-circle-notch fa-spin' : 'fa-cloud-arrow-up'}`}></i>
                  <span>{isSubmittingCourse ? 'Đang lưu vào CSDL...' : 'Lưu Khóa Học Vào CSDL'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Xem Chi Tiết Góp Ý Phản Biện & Từ Chối Khóa Học */}
      {rejectionDetailModal.isOpen && rejectionDetailModal.course && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 9990,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '620px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
              animation: 'fadeIn 0.2s ease',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '18px 22px',
                borderBottom: '1px solid #fecaca',
                backgroundColor: '#fef2f2',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    backgroundColor: '#fee2e2',
                    color: '#dc2626',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.1rem',
                  }}
                >
                  <i className="fa-solid fa-triangle-exclamation"></i>
                </span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: '#991b1b' }}>
                    Chi tiết ý kiến phản biện
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#b91c1c' }}>
                    Yêu cầu chỉnh sửa hoàn thiện giáo trình
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectionDetailModal({ isOpen: false, course: null })}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', color: '#991b1b', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Thông tin khóa học */}
              <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '12px 16px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '2px' }}>Khóa học cần chỉnh sửa:</div>
                <div style={{ fontSize: '1rem', fontWeight: '800', color: '#0f172a' }}>
                  {rejectionDetailModal.course.title}
                </div>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginTop: '6px', fontSize: '0.78rem', color: '#64748b' }}>
                  {rejectionDetailModal.course.reviewed_by?.full_name && (
                    <span>
                      <i className="fa-solid fa-user-check" style={{ marginRight: '4px', color: '#0284c7' }}></i>
                      Người duyệt: <strong style={{ color: '#0f172a' }}>{rejectionDetailModal.course.reviewed_by.full_name}</strong>
                    </span>
                  )}
                  {rejectionDetailModal.course.reviewed_at && (
                    <span>
                      <i className="fa-regular fa-clock" style={{ marginRight: '4px', color: '#d97706' }}></i>
                      Thời gian: {new Date(rejectionDetailModal.course.reviewed_at).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                </div>
              </div>

              {/* Nội dung phản biện chi tiết */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Nội dung nhận xét và yêu cầu chỉnh sửa từ Ban Quản Trị (Admin):
                </label>
                <div
                  style={{
                    backgroundColor: '#fff5f5',
                    border: '1px solid #fed7d7',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    color: '#9b2c2c',
                    fontSize: '0.88rem',
                    lineHeight: '1.6',
                    whiteSpace: 'pre-line',
                    maxHeight: '220px',
                    overflowY: 'auto',
                    fontFamily: 'inherit',
                  }}
                >
                  {rejectionDetailModal.course.rejection_reason || 'Nội dung khóa học chưa đạt chuẩn sư phạm hoặc thiếu bài giảng. Vui lòng rà soát và hoàn thiện lại giáo trình.'}
                </div>
              </div>

              {/* Hướng dẫn khắc phục */}
              <div style={{ backgroundColor: '#eff6ff', borderRadius: '10px', padding: '12px 16px', border: '1px solid #bfdbfe', fontSize: '0.82rem', color: '#1e40af', lineHeight: '1.5' }}>
                <div style={{ fontWeight: '800', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-lightbulb"></i>
                  <span>Hướng dẫn dành cho giảng viên:</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px' }}>
                  <li>Bấm nút <strong>"Cập nhật giáo trình ngay"</strong> để chỉnh sửa các chương, bổ sung video bài giảng hoặc ngân hàng đề thi theo đúng góp ý ở trên.</li>
                  <li>Sau khi hoàn tất chỉnh sửa, bấm <strong>"Gửi duyệt lại"</strong> để khóa học được Ban Quản Trị duyệt và xuất bản công khai lên hệ thống.</li>
                </ul>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '14px 22px',
                borderTop: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  const course = rejectionDetailModal.course;
                  setRejectionDetailModal({ isOpen: false, course: null });
                  setSelectedCourseForCurriculum(course);
                  setShowCurriculumModal(true);
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: '0.84rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <i className="fa-solid fa-pen-to-square"></i>
                <span>Cập nhật giáo trình ngay</span>
              </button>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setRejectionDetailModal({ isOpen: false, course: null })}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.84rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Đóng
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const course = rejectionDetailModal.course;
                    try {
                      await courseAPI.updateCourse(course.id, { status: 'PENDING' });
                      setToastMsg(`✓ Đã gửi yêu cầu xét duyệt lại cho khóa "${course.title}"!`);
                      setRejectionDetailModal({ isOpen: false, course: null });
                      fetchTeacherCourses();
                    } catch (err) {
                      setToastMsg('Lỗi khi gửi yêu cầu duyệt lại.');
                    }
                  }}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '0.84rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <i className="fa-solid fa-paper-plane"></i>
                  <span>Gửi duyệt lại</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast thông báo ở góc dưới */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            backgroundColor: '#059669',
            color: 'white',
            padding: '12px 22px',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.35)',
            fontWeight: '700',
            fontSize: '0.88rem',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <i className="fa-solid fa-circle-check"></i>
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
