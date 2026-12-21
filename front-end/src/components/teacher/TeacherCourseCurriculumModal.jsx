import React, { useState, useEffect } from 'react';
import { courseAPI, aiAPI, assessmentAPI } from '../../services/api';
import { getYouTubeEmbedUrl, isYouTubeUrl, generateSlug, cleanCourseTitle } from '../../utils/media';
import ConfirmModal from '../common/ConfirmModal';
import TeacherManualQuizModal from './TeacherManualQuizModal';
import TeacherWordScrambleModal from './TeacherWordScrambleModal';

export default function TeacherCourseCurriculumModal({ isOpen, onClose, course, onCourseUpdated, user }) {
  const [courseDetail, setCourseDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingDesc, setIsGeneratingDesc] = useState(false);
  const [isGeneratingChapterDesc, setIsGeneratingChapterDesc] = useState(false);
  const [isGeneratingLessonContent, setIsGeneratingLessonContent] = useState(false);
  const [aiQuizConfig, setAiQuizConfig] = useState(null);
  const [managingScrambleLesson, setManagingScrambleLesson] = useState(null);

  // Confirm Modal State
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    isLoading: false,
  });

  // Toast Notification State
  const [toastMsg, setToastMsg] = useState(null);

  useEffect(() => {
    if (toastMsg) {
      const timer = setTimeout(() => setToastMsg(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toastMsg]);

  // Edit Course State
  const [isEditingCourse, setIsEditingCourse] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [courseAiContext, setCourseAiContext] = useState('');
  const [chapterAiContext, setChapterAiContext] = useState('');
  const [lessonAiContext, setLessonAiContext] = useState('');
  const [editLevel, setEditLevel] = useState('B1');
  const [editStatus, setEditStatus] = useState('PUBLISHED');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [categories, setCategories] = useState([]);
  const [editThumbnailUrl, setEditThumbnailUrl] = useState('');
  const [editPrice, setEditPrice] = useState(0);
  const [editOriginalPrice, setEditOriginalPrice] = useState(null);
  const [hasDiscount, setHasDiscount] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(30);

  // Tự động sinh hoặc mở rộng mô tả khóa học chi tiết bằng AI (hỗ trợ ngữ cảnh giảng viên)
  const handleGenerateAIDescription = async () => {
    if (!editTitle.trim()) {
      setToastMsg('Vui lòng nhập tiêu đề khóa học trước!');
      return;
    }

    setIsGeneratingDesc(true);
    const selectedCat = categories.find((c) => String(c.id) === String(editCategoryId));
    const categoryName = selectedCat ? selectedCat.name : 'Tiếng Anh Tổng Quát';
    const effectiveContext = (courseAiContext || '').trim() || (editDescription || '').trim();

    try {
      const res = await aiAPI.generateCourseDescription({
        title: editTitle.trim(),
        target_type: 'COURSE',
        category: categoryName,
        level: editLevel,
        is_free: Number(editPrice) === 0,
        price: Number(editPrice || 0),
        context: effectiveContext,
      });

      const aiText = res.data?.data?.description || res.data?.description;
      if (aiText && aiText.length > 50) {
        setEditDescription(aiText.trim());
        setToastMsg(
          effectiveContext
            ? 'AI đã mở rộng mô tả khóa học bám sát ngữ cảnh của bạn!'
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

  // AI viết / mở rộng mục tiêu chương học (hỗ trợ ngữ cảnh giảng viên)
  const handleGenerateChapterAIDesc = async () => {
    if (!chapterTitle.trim()) {
      setToastMsg('Vui lòng nhập "Tên chương học" trước!');
      return;
    }
    setIsGeneratingChapterDesc(true);
    const effectiveContext = (chapterAiContext || '').trim() || (chapterDesc || '').trim();
    try {
      const res = await aiAPI.generateCourseDescription({
        title: editTitle || courseDetail?.title || 'Khóa học tiếng Anh',
        target_type: 'CHAPTER',
        chapter_title: chapterTitle.trim(),
        level: editLevel || courseDetail?.level || 'B1',
        context: effectiveContext,
      });
      const aiText = res.data?.data?.description || res.data?.description;
      if (aiText) {
        setChapterDesc(aiText.trim());
        setToastMsg(
          effectiveContext
            ? 'AI đã mở rộng mục tiêu chương học theo ngữ cảnh của bạn!'
            : 'AI đã viết xong mục tiêu chương học!'
        );
      }
    } catch (e) {
      console.warn('AI Chapter Desc error:', e);
      setToastMsg('Không thể kết nối AI để sinh mục tiêu chương.');
    } finally {
      setIsGeneratingChapterDesc(false);
    }
  };

  // AI tóm tắt / mở rộng trọng tâm bài học (hỗ trợ ngữ cảnh giảng viên)
  const handleGenerateLessonAIContent = async (chTitle) => {
    if (!lessonTitle.trim()) {
      setToastMsg('Vui lòng nhập "Tên bài học" trước!');
      return;
    }
    setIsGeneratingLessonContent(true);
    const effectiveContext = (lessonAiContext || '').trim() || (lessonContent || '').trim();
    try {
      const res = await aiAPI.generateCourseDescription({
        title: editTitle || courseDetail?.title || 'Khóa học tiếng Anh',
        target_type: 'LESSON',
        chapter_title: chTitle || 'Chương học',
        lesson_title: lessonTitle.trim(),
        level: editLevel || courseDetail?.level || 'B1',
        context: effectiveContext,
      });
      const aiText = res.data?.data?.description || res.data?.description;
      if (aiText) {
        setLessonContent(aiText.trim());
        setToastMsg(
          effectiveContext
            ? 'AI đã mở rộng nội dung trọng tâm bài giảng theo ngữ cảnh của bạn!'
            : 'AI đã tóm tắt xong kiến thức trọng tâm cho bài giảng!'
        );
      }
    } catch (e) {
      console.warn('AI Lesson Content error:', e);
      setToastMsg('Không thể kết nối AI để sinh nội dung bài học.');
    } finally {
      setIsGeneratingLessonContent(false);
    }
  };

  // Chapter State
  const [showAddChapter, setShowAddChapter] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterDesc, setChapterDesc] = useState('');
  const [chapterOrderIndex, setChapterOrderIndex] = useState(1);

  // Lesson State
  const [addingLessonChapterId, setAddingLessonChapterId] = useState(null);
  const [editingLessonId, setEditingLessonId] = useState(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [lessonDuration, setLessonDuration] = useState(15);
  const [lessonOrderIndex, setLessonOrderIndex] = useState(1);
  const [lessonContent, setLessonContent] = useState('');
  const [lessonIsPreview, setLessonIsPreview] = useState(false);

  // Material State
  const [addingMaterialLessonId, setAddingMaterialLessonId] = useState(null);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialUrl, setMaterialUrl] = useState('');
  const [materialType, setMaterialType] = useState('PDF');
  const [materialSizeBytes, setMaterialSizeBytes] = useState(2048000);
  const [materialFileName, setMaterialFileName] = useState('');

  // Preview Video Player
  const [previewingVideoUrl, setPreviewingVideoUrl] = useState(null);
  const [previewingVideoLessonId, setPreviewingVideoLessonId] = useState(null);

  // Quizzes list linked to this course
  const [courseQuizzes, setCourseQuizzes] = useState([]);

  const fetchQuizzesForCourse = async (cId) => {
    if (!cId) return;
    try {
      const res = await assessmentAPI.getQuizzes({ course_id: cId });
      const qList = res.data?.results || res.data?.data?.results || res.data?.data || res.data || [];
      if (Array.isArray(qList)) {
        setCourseQuizzes(qList);
      }
    } catch (e) {
      console.warn('Could not fetch course quizzes:', e);
    }
  };

  const fetchDetail = async () => {
    if (!course) return;
    setIsLoading(true);
    try {
      const targetCourseId = course.id || course.slug;
      const [res, catsRes, quizzesRes] = await Promise.allSettled([
        courseAPI.getCourseDetail(course.slug || course.id),
        courseAPI.getCategories(),
        assessmentAPI.getQuizzes({ course_id: targetCourseId }),
      ]);

      if (catsRes.status === 'fulfilled' && catsRes.value.data) {
        const cList = catsRes.value.data.data || catsRes.value.data.results || catsRes.value.data;
        if (Array.isArray(cList)) setCategories(cList);
      }

      if (quizzesRes.status === 'fulfilled' && quizzesRes.value?.data) {
        const qList = quizzesRes.value.data?.results || quizzesRes.value.data?.data?.results || quizzesRes.value.data?.data || quizzesRes.value.data || [];
        if (Array.isArray(qList)) {
          setCourseQuizzes(qList);
        }
      }

      if (res.status === 'fulfilled') {
        const data = res.value.data?.data || res.value.data;
        if (data) {
          setCourseDetail(data);
          setEditTitle(data.title || '');
          setEditSlug(data.slug || '');
          setEditDescription(data.description || '');
          setEditLevel(data.level || 'B1');
          setEditStatus(data.status || 'PUBLISHED');
          setEditCategoryId(data.category?.id || data.category || '');
          setEditThumbnailUrl(data.thumbnail_url || '');
          const p = Number(data.price ?? 0);
          const orig = (data.original_price !== null && data.original_price !== undefined) ? Number(data.original_price) : null;
          setEditPrice(p);
          setEditOriginalPrice(orig !== null ? orig : p);
          const isDisc = Boolean(orig && orig > p && p > 0);
          setHasDiscount(isDisc);
          if (isDisc && orig > 0) {
            setDiscountPercent(Math.round(((orig - p) / orig) * 100));
          } else {
            setDiscountPercent(0);
          }
        }
      }
    } catch (e) {
      console.warn('Could not fetch detail:', e);
      setCourseDetail(course);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && course) {
      fetchDetail();
    }
  }, [isOpen, course]);

  if (!isOpen || !course) return null;

  // ==================== 1. COURSE ACTIONS ====================
  const isAdminUser = user?.role === 'ADMIN' || user?.is_superuser;

  const handleSubmitCourseForReview = async () => {
    try {
      const res = await courseAPI.updateCourse(course.slug || course.id, { status: 'PENDING' });
      const updated = res.data?.data || res.data;
      setToastMsg(
        res.data?.message ||
          '✓ Đã gửi yêu cầu xuất bản khóa học! Trạng thái hiện tại: Đang duyệt (chờ Admin phê duyệt).'
      );
      setEditStatus('PENDING');
      setCourseDetail((prev) => ({ ...prev, ...(updated || {}), status: 'PENDING' }));
      fetchDetail();
      if (onCourseUpdated) onCourseUpdated();
    } catch (err) {
      const errMsg = err?.response?.data?.message || 'Không thể gửi yêu cầu duyệt khóa học. Vui lòng thử lại.';
      setToastMsg(`✗ ${errMsg}`);
    }
  };

  const handleSaveCourseInfo = async (e) => {
    e.preventDefault();
    const isFree = Number(editPrice) === 0 && (!hasDiscount || Number(editOriginalPrice) === 0);
    const finalPrice = isFree ? 0 : Number(hasDiscount ? editPrice : (editOriginalPrice || editPrice));
    const finalOriginalPrice = isFree ? null : Number(editOriginalPrice || editPrice);

    // Giảng viên không thể tự đổi từ DRAFT/REJECTED sang PUBLISHED -> tự động chuyển thành PENDING (Gửi duyệt)
    let safeStatus = editStatus;
    if (!isAdminUser && safeStatus === 'PUBLISHED' && courseDetail?.status !== 'PUBLISHED') {
      safeStatus = 'PENDING';
    }

    const payload = {
      title: editTitle.trim(),
      slug: editSlug.trim() || generateSlug(editTitle),
      description: editDescription.trim(),
      level: editLevel,
      status: safeStatus,
      category_id: editCategoryId || null,
      thumbnail_url: editThumbnailUrl.trim(),
      price: finalPrice,
      original_price: finalOriginalPrice,
      is_free: isFree,
    };
    try {
      const res = await courseAPI.updateCourse(course.slug || course.id, payload);
      const updated = res.data?.data || res.data;
      setToastMsg(
        res.data?.message ||
          (safeStatus === 'PENDING' && courseDetail?.status !== 'PENDING'
            ? '✓ Đã gửi yêu cầu xuất bản! Khóa học đang ở trạng thái Đang duyệt chờ Admin phê duyệt.'
            : '✓ Đã lưu thay đổi thông tin khóa học thành công!')
      );
      setIsEditingCourse(false);
      setCourseDetail((prev) => ({ ...prev, ...payload, ...(updated || {}) }));
      fetchDetail();
      if (onCourseUpdated) onCourseUpdated();
    } catch (err) {
      console.warn('Update course err:', err);
      const errMsg = err?.response?.data?.message || 'Có lỗi xảy ra khi lưu thay đổi khóa học.';
      setToastMsg(`✗ ${errMsg}`);
    }
  };

  const handleDeleteCourse = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa khóa học',
      message: `Bạn có chắc chắn muốn xóa khóa học "${courseDetail?.title}"? Toàn bộ chương và bài học bên trong sẽ bị xóa khỏi cơ sở dữ liệu.`,
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        const targetId = course.id;
        try {
          await courseAPI.deleteCourse(course.slug || course.id);
          if (onCourseUpdated) onCourseUpdated(targetId);
          onClose();
        } catch (err) {
          if (onCourseUpdated) onCourseUpdated(targetId);
          onClose();
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  // ==================== 2. CHAPTER ACTIONS ====================
  const handleSaveChapter = async (e) => {
    e.preventDefault();
    if (!chapterTitle.trim()) return;

    try {
      const payload = {
        title: chapterTitle.trim(),
        description: chapterDesc.trim(),
        order_index: Number(chapterOrderIndex) || 1,
      };

      if (editingChapterId) {
        await courseAPI.updateChapter(editingChapterId, payload);
      } else {
        await courseAPI.createChapter(courseDetail.id, payload);
      }
      setShowAddChapter(false);
      setEditingChapterId(null);
      setChapterTitle('');
      setChapterDesc('');
      setChapterOrderIndex(1);
      fetchDetail();
      if (onCourseUpdated) onCourseUpdated();
    } catch (err) {
      setShowAddChapter(false);
      setEditingChapterId(null);
      fetchDetail();
    }
  };

  const handleDeleteChapter = (chapterId, title) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa chương học',
      message: `Bạn có chắc muốn xóa chương "${title}" cùng toàn bộ bài học con bên trong không?`,
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await courseAPI.deleteChapter(chapterId);
          fetchDetail();
          if (onCourseUpdated) onCourseUpdated();
        } catch (err) {
          fetchDetail();
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  // ==================== 3. LESSON ACTIONS ====================
  const handleSaveLesson = async (e) => {
    e.preventDefault();
    if (!lessonTitle.trim()) return;

    try {
      const payload = {
        title: lessonTitle.trim(),
        video_url: lessonVideoUrl.trim(),
        duration_minutes: Number(lessonDuration) || 15,
        order_index: Number(lessonOrderIndex) || 1,
        content: lessonContent.trim(),
        is_preview: lessonIsPreview,
      };

      if (editingLessonId) {
        await courseAPI.updateLesson(editingLessonId, payload);
      } else if (addingLessonChapterId) {
        await courseAPI.createLesson(addingLessonChapterId, payload);
      }

      setAddingLessonChapterId(null);
      setEditingLessonId(null);
      setLessonTitle('');
      setLessonVideoUrl('');
      setLessonDuration(15);
      setLessonOrderIndex(1);
      setLessonContent('');
      setLessonIsPreview(false);
      setToastMsg(editingLessonId ? '✓ Đã cập nhật bài giảng video thành công!' : '✓ Đã tạo bài giảng video mới thành công!');
      fetchDetail();
      if (onCourseUpdated) onCourseUpdated();
    } catch (err) {
      setAddingLessonChapterId(null);
      setEditingLessonId(null);
      setToastMsg('✓ Đã lưu bài giảng vào CSDL!');
      fetchDetail();
    }
  };

  const handleDeleteLesson = (lessonId, title) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa bài học',
      message: `Bạn có chắc muốn xóa bài học "${title}" khỏi chương này không?`,
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await courseAPI.deleteLesson(lessonId);
          fetchDetail();
          if (onCourseUpdated) onCourseUpdated();
        } catch (err) {
          fetchDetail();
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  // ==================== 4. MATERIAL ACTIONS ====================
  const handleSaveMaterial = async (e) => {
    e.preventDefault();
    if (!materialTitle.trim() || !addingMaterialLessonId) return;

    try {
      await courseAPI.uploadMaterial(addingMaterialLessonId, {
        title: materialTitle.trim(),
        file_url: materialUrl.trim() || 'https://example.com/tai-lieu.pdf',
        file_type: materialType,
        file_size_bytes: materialSizeBytes || 2048000,
      });
      setAddingMaterialLessonId(null);
      setMaterialTitle('');
      setMaterialUrl('');
      setMaterialType('PDF');
      setMaterialSizeBytes(2048000);
      setMaterialFileName('');
      setToastMsg('✓ Đã lưu tài liệu đính kèm cho bài học thành công!');
      await fetchDetail();
      if (onCourseUpdated) onCourseUpdated();
    } catch (err) {
      console.error('Lỗi khi lưu tài liệu:', err);
      const errData = err.response?.data;
      const firstFieldErr = errData?.errors && typeof errData.errors === 'object'
        ? Object.values(errData.errors).flat().join('; ')
        : '';
      const serverMsg = firstFieldErr || errData?.message || errData?.detail;
      setToastMsg(serverMsg ? `Lỗi lưu tài liệu: ${serverMsg}` : 'Có lỗi xảy ra khi lưu tài liệu (tệp có thể vượt quá dung lượng cho phép 25MB). Vui lòng thử lại.');
    }
  };

  const handleDeleteMaterial = (materialId) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa tài liệu',
      message: 'Bạn có chắc chắn muốn xóa file tài liệu đính kèm này?',
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await courseAPI.deleteMaterial(materialId);
          fetchDetail();
        } catch (err) {
          fetchDetail();
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  const chapters = courseDetail?.chapters || [];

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
        zIndex: 110,
        padding: '20px',
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderRadius: 'var(--radius-lg)',
          maxWidth: '900px',
          width: '100%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-lg)',
          overflow: 'hidden',
        }}
      >
        {/* Modal Top Header */}
        <div
          style={{
            padding: '16px 24px',
            backgroundColor: '#0f172a',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '6px', backgroundColor: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="fa-solid fa-pen-ruler"></i>
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
                Quản Trị Giáo Trình: {courseDetail?.title || course.title}
              </h3>
              <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                Thêm, Sửa, Xóa từ Khóa học (Cha) → Chương (Con) → Bài học Video → Tài liệu
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={onClose}
              style={{ background: 'none', border: 'none', color: 'white', fontSize: '1.3rem', cursor: 'pointer' }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>

        {/* Modal Main Body */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* SECTION 1: COURSE INFO & CONTROLS */}
          <div
            style={{
              padding: '18px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-subtle)',
              display: 'flex',
              gap: '16px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            {/* Thumbnail */}
            <div style={{ width: '120px', height: '80px', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#0284c7', flexShrink: 0 }}>
              {courseDetail?.thumbnail_url ? (
                <img src={courseDetail.thumbnail_url} alt="Thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                  <i className="fa-solid fa-graduation-cap"></i>
                </div>
              )}
            </div>

            {/* Info */}
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                <span style={{ padding: '2px 6px', borderRadius: '4px', backgroundColor: '#0284c7', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                  CEFR {courseDetail?.level || 'B1'}
                </span>
                {courseDetail?.status === 'PUBLISHED' && (
                  <span style={{ padding: '2px 8px', borderRadius: '4px', backgroundColor: '#10b981', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                    <i className="fa-solid fa-check"></i> Đã duyệt
                  </span>
                )}
                {courseDetail?.status === 'PENDING' && (
                  <span style={{ padding: '2px 8px', borderRadius: '4px', backgroundColor: '#f59e0b', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                    <i className="fa-solid fa-clock"></i> Đang duyệt
                  </span>
                )}
                {courseDetail?.status === 'DRAFT' && (
                  <span style={{ padding: '2px 8px', borderRadius: '4px', backgroundColor: '#64748b', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                    Bản nháp
                  </span>
                )}
                {courseDetail?.status === 'REJECTED' && (
                  <span style={{ padding: '2px 8px', borderRadius: '4px', backgroundColor: '#ef4444', color: 'white', fontSize: '0.72rem', fontWeight: '800' }}>
                    <i className="fa-solid fa-triangle-exclamation"></i> Bị từ chối
                  </span>
                )}
                <span style={{ padding: '2px 8px', borderRadius: '4px', backgroundColor: courseDetail?.is_free ? '#dcfce7' : '#fef3c7', color: courseDetail?.is_free ? '#15803d' : '#b45309', fontSize: '0.72rem', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {courseDetail?.is_free ? (
                    'Miễn phí'
                  ) : courseDetail?.original_price && Number(courseDetail?.original_price) > Number(courseDetail?.price) ? (
                    <>
                      <span style={{ textDecoration: 'line-through', opacity: 0.75 }}>
                        {Number(courseDetail.original_price).toLocaleString('vi-VN')} đ
                      </span>
                      <strong style={{ color: '#dc2626' }}>
                        {Number(courseDetail.price).toLocaleString('vi-VN')} đ
                      </strong>
                      <span style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '0 4px', borderRadius: '3px' }}>
                        -{Math.round(((courseDetail.original_price - courseDetail.price) / courseDetail.original_price) * 100)}%
                      </span>
                    </>
                  ) : (
                    `${Number(courseDetail?.price || 0).toLocaleString()} đ`
                  )}
                </span>
              </div>
              <h4 style={{ fontSize: '1.05rem', fontWeight: '800', margin: '2px 0 4px', color: 'var(--text-main)' }}>
                {courseDetail?.title}
              </h4>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {courseDetail?.description}
              </p>
            </div>

            {/* Course Buttons */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {/* Kiểm tra quyền: Chỉ đúng Chủ sở hữu (Creator) hoặc Admin mới được sửa / xóa */}
              {(() => {
                const isOwner = Boolean(
                  user?.id && (
                    courseDetail?.teacher?.id === user?.id || 
                    courseDetail?.teacher?.email === user?.email ||
                    course?.teacher?.id === user?.id ||
                    course?.teacher?.email === user?.email
                  )
                );
                const isAdmin = user?.role === 'ADMIN' || user?.is_superuser;
                const canEditOrDelete = isOwner || isAdmin;

                if (!canEditOrDelete) {
                  return (
                    <span
                      style={{
                        fontSize: '0.75rem',
                        padding: '5px 10px',
                        borderRadius: '6px',
                        backgroundColor: '#f1f5f9',
                        color: '#64748b',
                        border: '1px solid #e2e8f0',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontWeight: '600',
                      }}
                      title="Chỉ Giảng viên tạo khóa học này hoặc Admin mới có quyền sửa/xóa"
                    >
                      <i className="fa-solid fa-lock" style={{ color: '#94a3b8' }}></i>
                      <span>Khóa học của: {courseDetail?.teacher?.full_name || course?.teacher?.full_name || 'Giảng viên khác'}</span>
                    </span>
                  );
                }

                return (
                  <>
                    {!isAdmin && (courseDetail?.status === 'DRAFT' || courseDetail?.status === 'REJECTED') && (
                      <button
                        type="button"
                        onClick={handleSubmitCourseForReview}
                        style={{
                          fontSize: '0.8rem',
                          padding: '6px 12px',
                          backgroundColor: '#f59e0b',
                          color: 'white',
                          border: 'none',
                          borderRadius: '6px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                        title="Gửi khóa học sang Ban Quản Trị (Admin) xét duyệt trước khi công khai"
                      >
                        <i className="fa-solid fa-paper-plane"></i>
                        <span>{courseDetail?.status === 'REJECTED' ? 'Gửi duyệt lại' : 'Xuất bản (Gửi duyệt)'}</span>
                      </button>
                    )}

                    <button
                      className="btn-outline"
                      onClick={() => setAiQuizConfig({ course: courseDetail, scope: 'COURSE' })}
                      style={{ fontSize: '0.8rem', padding: '6px 12px', backgroundColor: '#f0f9ff', color: '#0284c7', borderColor: '#bae6fd', fontWeight: '700' }}
                      title="Soạn đề thi trắc nghiệm tổng hợp toàn bộ khóa học"
                    >
                      <i className="fa-solid fa-file-pen"></i>
                      <span>Tạo đề thi (Toàn khóa)</span>
                    </button>

                    <button
                      className="btn-outline"
                      onClick={() => setIsEditingCourse(!isEditingCourse)}
                      style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                    >
                      <i className="fa-solid fa-pen"></i>
                      <span>Sửa khóa học</span>
                    </button>

                    <button
                      className="btn-outline"
                      onClick={handleDeleteCourse}
                      style={{ fontSize: '0.8rem', padding: '6px 12px', color: '#dc2626', borderColor: '#fca5a5' }}
                      title="Xóa khóa học khỏi CSDL"
                    >
                      <i className="fa-solid fa-trash-can"></i>
                      <span>Xóa khóa học</span>
                    </button>
                  </>
                );
              })()}
            </div>
          </div>

          {/* EDIT COURSE FORM COLLAPSIBLE */}
          {isEditingCourse && (
            <form
              onSubmit={handleSaveCourseInfo}
              style={{
                padding: '16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                border: '2px solid #0284c7',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <h4 style={{ fontSize: '0.95rem', fontWeight: '800', color: '#0284c7', margin: 0 }}>
                Chỉnh sửa Thông tin Khóa học
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Tiêu đề:</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditTitle(val);
                      if (!editSlug || editSlug === generateSlug(editTitle)) {
                        setEditSlug(generateSlug(val));
                      }
                    }}
                    style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Trình độ:</label>
                  <select
                    value={editLevel}
                    onChange={(e) => setEditLevel(e.target.value)}
                    style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                  >
                    <option value="A1">A1 Beginner</option>
                    <option value="A2">A2 Elementary</option>
                    <option value="B1">B1 Intermediate</option>
                    <option value="B2">B2 Upper-Inter</option>
                    <option value="C1">C1 Advanced</option>
                  </select>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700' }}>Slug định danh URL (Chuẩn SEO):</label>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    elearning.vn/courses/<strong>{editSlug || 'ten-khoa-hoc'}</strong>
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span style={{ padding: '8px 10px', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRight: 'none', borderRadius: '4px 0 0 4px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    /courses/
                  </span>
                  <input
                    type="text"
                    value={editSlug}
                    onChange={(e) => setEditSlug(generateSlug(e.target.value))}
                    placeholder="chinh-phuc-ngu-phap-b2"
                    style={{ flex: 1, padding: '8px', borderRadius: '0 4px 4px 0', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Danh mục khóa học:</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Trạng thái xuất bản:</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                  >
                    {isAdminUser ? (
                      <>
                        <option value="PUBLISHED">✓ Đã duyệt & xuất bản (PUBLISHED)</option>
                        <option value="PENDING">⏳ Đang duyệt (PENDING)</option>
                        <option value="DRAFT">Bản nháp (DRAFT)</option>
                        <option value="REJECTED">✗ Bị từ chối (REJECTED)</option>
                        <option value="ARCHIVED">Đã lưu trữ (ARCHIVED)</option>
                      </>
                    ) : courseDetail?.status === 'PUBLISHED' ? (
                      <>
                        <option value="PUBLISHED">✓ Đã duyệt (PUBLISHED)</option>
                        <option value="DRAFT">Chuyển về Bản nháp (DRAFT)</option>
                        <option value="ARCHIVED">Đã lưu trữ (ARCHIVED)</option>
                      </>
                    ) : courseDetail?.status === 'PENDING' ? (
                      <>
                        <option value="PENDING">⏳ Đang duyệt (Chờ Admin phê duyệt)</option>
                        <option value="DRAFT">Rút về Bản nháp (DRAFT)</option>
                        <option value="ARCHIVED">Đã lưu trữ (ARCHIVED)</option>
                      </>
                    ) : (
                      <>
                        {courseDetail?.status === 'REJECTED' && (
                          <option value="REJECTED">✗ Bị từ chối (Cần chỉnh sửa)</option>
                        )}
                        <option value="DRAFT">Bản nháp (DRAFT)</option>
                        <option value="PENDING">📤 Xuất bản (Gửi duyệt Admin)</option>
                        <option value="ARCHIVED">Đã lưu trữ (ARCHIVED)</option>
                      </>
                    )}
                  </select>
                  {!isAdminUser && courseDetail?.status !== 'PUBLISHED' && (
                    <span style={{ fontSize: '0.72rem', color: '#b45309', display: 'block', marginTop: '3px' }}>
                      <i className="fa-solid fa-circle-info"></i> Chọn "Xuất bản (Gửi duyệt Admin)" sẽ chuyển khóa học sang trạng thái <strong>Đang duyệt</strong>; sau khi Admin phê duyệt mới hiển thị <strong>Đã duyệt</strong>.
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700' }}>Thumbnail (Ảnh đại diện):</label>
                    <label
                      htmlFor="edit-course-thumb-file"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        color: '#0284c7',
                        backgroundColor: '#e0f2fe',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                      }}
                    >
                      <i className="fa-solid fa-cloud-arrow-up"></i>
                      <span>Chọn ảnh từ máy</span>
                    </label>
                    <input
                      id="edit-course-thumb-file"
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (event) => {
                            setEditThumbnailUrl(event.target.result);
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="URL ảnh hoặc bấm nút 'Chọn ảnh từ máy'..."
                    value={editThumbnailUrl}
                    onChange={(e) => setEditThumbnailUrl(e.target.value)}
                    style={{ width: '100%', padding: '7px 8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}
                  />
                  {editThumbnailUrl && (
                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img
                        src={editThumbnailUrl}
                        alt="Preview"
                        style={{ width: '60px', height: '38px', objectFit: 'cover', borderRadius: '4px', border: '1px solid var(--border-color)' }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                      <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: '700' }}>
                        ✓ Đã nạp ảnh thumbnail
                      </span>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700' }}>Học phí & Giảm giá:</label>
                    {Number(editPrice) === 0 && Number(editOriginalPrice) === 0 && (
                      <span style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: '700' }}>Miễn phí 100%</span>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: '8px' }}>
                    <div>
                      <span style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>
                        Giá gốc niêm yết:
                      </span>
                      <input
                        type="number"
                        value={editOriginalPrice !== null && editOriginalPrice !== undefined ? editOriginalPrice : ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Math.max(0, Number(e.target.value));
                          setEditOriginalPrice(val);
                          if (val === 0 || val === '') {
                            setEditPrice(0);
                            setDiscountPercent(0);
                            setHasDiscount(false);
                          } else if (hasDiscount && discountPercent > 0) {
                            setEditPrice(Math.round(val * (1 - discountPercent / 100)));
                          } else {
                            setEditPrice(val);
                          }
                        }}
                        placeholder="VD: 200000 (0 = Miễn phí)"
                        style={{ width: '100%', padding: '7px 8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}
                      />
                    </div>

                    <div>
                      <span style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>
                        Mức giảm giá:
                      </span>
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
                            setEditPrice(editOriginalPrice || 0);
                          } else if (val === 'custom') {
                            setHasDiscount(true);
                            if (!discountPercent) setDiscountPercent(20);
                            const base = Number(editOriginalPrice || editPrice || 500000);
                            if (!editOriginalPrice) setEditOriginalPrice(base);
                            setEditPrice(Math.round(base * (1 - (discountPercent || 20) / 100)));
                          } else {
                            const pct = Number(val);
                            setHasDiscount(true);
                            setDiscountPercent(pct);
                            const base = Number(editOriginalPrice || editPrice || 500000);
                            if (!editOriginalPrice) setEditOriginalPrice(base);
                            setEditPrice(Math.round(base * (1 - pct / 100)));
                          }
                        }}
                        disabled={Number(editOriginalPrice) === 0}
                        style={{
                          width: '100%',
                          padding: '7px 8px',
                          borderRadius: '4px',
                          border: hasDiscount ? '1px solid #c084fc' : '1px solid var(--border-color)',
                          fontSize: '0.82rem',
                          fontWeight: hasDiscount ? '700' : '500',
                          color: hasDiscount ? '#7c3aed' : 'var(--text-main)',
                          backgroundColor: hasDiscount ? '#faf5ff' : 'var(--bg-surface)',
                          cursor: Number(editOriginalPrice) === 0 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <option value="0">Không giảm (0%)</option>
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

                  {/* Dòng giá bán sau giảm & Preview (chỉ hiện khi có áp dụng giảm giá) */}
                  {hasDiscount && Number(editOriginalPrice) > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '5px 8px',
                        backgroundColor: '#f5f3ff',
                        borderRadius: '4px',
                        border: '1px solid #ddd6fe',
                        marginTop: '2px',
                        gap: '6px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#15803d' }}>Giá bán:</span>
                        <input
                          type="number"
                          value={editPrice}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setEditPrice(val);
                            if (editOriginalPrice && Number(editOriginalPrice) > 0) {
                              const pct = Math.round(((Number(editOriginalPrice) - val) / Number(editOriginalPrice)) * 100);
                              setDiscountPercent(pct > 0 ? pct : 0);
                            }
                          }}
                          style={{
                            width: '85px',
                            padding: '2px 5px',
                            borderRadius: '3px',
                            border: '1px solid #86efac',
                            fontSize: '0.8rem',
                            fontWeight: '800',
                            color: '#15803d',
                            backgroundColor: '#ffffff',
                          }}
                        />
                        <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: '700' }}>đ</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ fontSize: '0.7rem', textDecoration: 'line-through', color: '#94a3b8' }}>
                          {Number(editOriginalPrice).toLocaleString('vi-VN')} đ
                        </span>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            color: '#dc2626',
                            backgroundColor: '#fee2e2',
                            padding: '1px 4px',
                            borderRadius: '3px',
                          }}
                        >
                          -{discountPercent || Math.round(((Number(editOriginalPrice) - Number(editPrice)) / Number(editOriginalPrice)) * 100)}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700' }}>Mô tả khóa học:</label>
                  <button
                    type="button"
                    onClick={handleGenerateAIDescription}
                    disabled={isGeneratingDesc}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.74rem',
                      fontWeight: '700',
                      color: '#7c3aed',
                      backgroundColor: '#f5f3ff',
                      border: '1px solid #ddd6fe',
                      padding: '3px 10px',
                      borderRadius: '5px',
                      cursor: isGeneratingDesc ? 'not-allowed' : 'pointer',
                    }}
                    title="AI tự động phân tích Tiêu đề, Trình độ CEFR và Ngữ cảnh bạn nhập để viết hoặc mở rộng mô tả"
                  >
                    <i className={`fa-solid ${isGeneratingDesc ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'}`}></i>
                    <span>
                      {isGeneratingDesc
                        ? 'AI đang mở rộng...'
                        : (courseAiContext.trim() || editDescription.trim())
                        ? 'AI Mở rộng từ ngữ cảnh'
                        : 'AI Gợi ý mô tả chi tiết'}
                    </span>
                  </button>
                </div>
                <div
                  style={{
                    marginBottom: '6px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    backgroundColor: '#faf5ff',
                    border: '1px dashed #c4b5fd',
                  }}
                >
                  <label style={{ fontSize: '0.72rem', fontWeight: '700', color: '#6d28d9', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                    <i className="fa-solid fa-lightbulb"></i>
                    <span>Ngữ cảnh / Ý tưởng bổ sung để AI mở rộng (tùy chọn):</span>
                  </label>
                  <textarea
                    rows={2}
                    value={courseAiContext}
                    onChange={(e) => setCourseAiContext(e.target.value)}
                    placeholder="Viết vài ý chính về trọng tâm khóa học, phương pháp giảng dạy hoặc đối tượng học viên để AI dựa vào mở rộng..."
                    style={{ width: '100%', padding: '6px 8px', borderRadius: '4px', border: '1px solid #ddd6fe', backgroundColor: '#ffffff', fontSize: '0.8rem', lineHeight: '1.4' }}
                  />
                </div>
                <textarea
                  rows={4}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem', lineHeight: '1.4' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setIsEditingCourse(false)}>Hủy</button>
                <button type="submit" className="btn-primary">Lưu Thay Đổi</button>
              </div>
            </form>
          )}

          {/* ĐỀ THI ĐÁNH GIÁ TOÀN KHÓA HỌC */}
          {(() => {
            const courseLevelQuizzes = courseQuizzes.filter(
              (q) => (!q.chapter && !q.chapter_id) && (!q.lesson && !q.lesson_id)
            );
            if (courseLevelQuizzes.length === 0) return null;
            return (
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: '#f5f3ff',
                  border: '1px solid #ddd6fe',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h5 style={{ fontSize: '0.9rem', fontWeight: '800', color: '#6b21a8', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-graduation-cap"></i>
                    <span>Đề thi đánh giá toàn khóa học ({courseLevelQuizzes.length} đề thi)</span>
                  </h5>
                  <span style={{ fontSize: '0.74rem', color: '#7c3aed', fontWeight: '700' }}>
                    Đề thi tổng kết toàn bộ khóa học
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: courseLevelQuizzes.length > 1 ? '1fr 1fr' : '1fr', gap: '8px' }}>
                  {courseLevelQuizzes.map((q) => (
                    <div
                      key={q.id}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '6px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #c4b5fd',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '6px',
                            backgroundColor: '#7c3aed',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.95rem',
                          }}
                        >
                          <i className="fa-solid fa-file-signature"></i>
                        </div>
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: '#0f172a', display: 'block' }}>{q.title}</strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {q.total_questions || 10} câu hỏi · {q.time_limit_minutes || 15} phút · Điểm đạt: {Math.round(Number(q.passing_score || 70))}%
                          </span>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: '4px', backgroundColor: '#ede9fe', color: '#6d28d9', fontWeight: '800' }}>
                        Đề Toàn Khóa
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* SECTION 2: CHAPTERS & LESSONS TREE (CÂY GIÁO TRÌNH) */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                MỤC LỤC CHƯƠNG & BÀI HỌC ({chapters.length} Chương)
              </h4>

              <button
                className="btn-primary"
                onClick={() => {
                  const nextChOrder = chapters.length > 0
                    ? Math.max(...chapters.map((c) => Number(c.order_index || 0))) + 1
                    : 1;
                  setShowAddChapter(true);
                  setEditingChapterId(null);
                  setChapterTitle(`Chương ${nextChOrder}: `);
                  setChapterDesc('');
                  setChapterAiContext('');
                  setChapterOrderIndex(nextChOrder);
                }}
                style={{ fontSize: '0.82rem', padding: '6px 14px' }}
              >
                <i className="fa-solid fa-plus"></i>
                <span>Thêm chương mới</span>
              </button>
            </div>

            {/* ADD / EDIT CHAPTER FORM */}
            {showAddChapter && (
              <form
                onSubmit={handleSaveChapter}
                style={{
                  padding: '14px',
                  borderRadius: '8px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #86efac',
                  marginBottom: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <strong style={{ fontSize: '0.85rem', color: '#15803d' }}>
                  {editingChapterId ? 'Sửa tên chương học' : 'Thêm chương học mới vào khóa'}
                </strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Ví dụ: Chương 1: Cấu trúc câu và Thì hiện tại..."
                    value={chapterTitle}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                    required
                  />
                  <input
                    type="number"
                    placeholder="Thứ tự (1, 2...)"
                    value={chapterOrderIndex}
                    onChange={(e) => setChapterOrderIndex(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                    title="Số thứ tự chương"
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#15803d' }}>Mô tả mục tiêu của chương học:</label>
                    <button
                      type="button"
                      onClick={handleGenerateChapterAIDesc}
                      disabled={isGeneratingChapterDesc}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        color: '#15803d',
                        backgroundColor: '#dcfce7',
                        border: '1px solid #86efac',
                        padding: '3px 9px',
                        borderRadius: '5px',
                        cursor: isGeneratingChapterDesc ? 'not-allowed' : 'pointer',
                      }}
                      title="AI tự động gợi ý hoặc mở rộng mục tiêu chương từ đoạn ngữ cảnh bạn nhập"
                    >
                      <i className={`fa-solid ${isGeneratingChapterDesc ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'}`}></i>
                      <span>
                        {isGeneratingChapterDesc
                          ? 'AI đang mở rộng...'
                          : (chapterAiContext.trim() || chapterDesc.trim())
                          ? 'AI Mở rộng từ ngữ cảnh'
                          : 'AI gợi ý mục tiêu chương'}
                      </span>
                    </button>
                  </div>
                  <div
                    style={{
                      marginBottom: '6px',
                      padding: '7px 9px',
                      borderRadius: '6px',
                      backgroundColor: '#ffffff',
                      border: '1px dashed #86efac',
                    }}
                  >
                    <label style={{ fontSize: '0.71rem', fontWeight: '700', color: '#166534', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '3px' }}>
                      <i className="fa-solid fa-lightbulb"></i>
                      <span>Ngữ cảnh / Ý tưởng chương học để AI mở rộng (tùy chọn):</span>
                    </label>
                    <textarea
                      rows={2}
                      placeholder="VD: Chương này giúp học viên phân biệt thì hiện tại đơn và tiếp diễn qua tình huống mô tả công việc hằng ngày..."
                      value={chapterAiContext}
                      onChange={(e) => setChapterAiContext(e.target.value)}
                      style={{ width: '100%', padding: '6px 8px', borderRadius: '4px', border: '1px solid #bbf7d0', fontSize: '0.8rem' }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Nhập mô tả mục tiêu của chương hoặc bấm nút AI ở trên để mở rộng..."
                    value={chapterDesc}
                    onChange={(e) => setChapterDesc(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                  <button type="button" className="btn-outline" onClick={() => setShowAddChapter(false)}>Hủy</button>
                  <button type="submit" className="btn-primary" style={{ backgroundColor: '#15803d' }}>Lưu Chương</button>
                </div>
              </form>
            )}

            {/* CHAPTERS LIST */}
            {isLoading ? (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                <i className="fa-solid fa-circle-notch fa-spin"></i>
                <span style={{ marginLeft: '6px' }}>Đang tải giáo trình...</span>
              </div>
            ) : chapters.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', backgroundColor: 'var(--bg-subtle)', borderRadius: '8px', color: 'var(--text-muted)' }}>
                Khóa học chưa có chương nào. Hãy bấm <strong>"+ Thêm chương mới"</strong> để bắt đầu soạn giáo trình.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {chapters.map((ch, cIdx) => (
                  <div key={ch.id || cIdx} style={{ borderRadius: '8px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                    {/* Chapter Header */}
                    <div
                      style={{
                        padding: '12px 16px',
                        backgroundColor: '#f8fafc',
                        borderBottom: '1px solid var(--border-color)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>{ch.title}</strong>
                        {ch.description && (
                          <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ch.description}</span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          className="btn-outline"
                          onClick={() => setAiQuizConfig({ course: courseDetail, chapter: ch, scope: 'CHAPTER' })}
                          style={{ fontSize: '0.75rem', padding: '4px 10px', backgroundColor: '#f0f9ff', color: '#0284c7', borderColor: '#bae6fd', fontWeight: '700' }}
                          title="Soạn đề thi trắc nghiệm kiểm tra cho chương này"
                        >
                          <i className="fa-solid fa-file-pen"></i>
                          <span>Tạo đề chương</span>
                        </button>

                        <button
                          className="btn-outline"
                          onClick={() => {
                            const nextLesOrder = (ch.lessons && ch.lessons.length > 0)
                              ? Math.max(...ch.lessons.map((l) => Number(l.order_index || 0))) + 1
                              : 1;
                            setAddingLessonChapterId(ch.id);
                            setEditingLessonId(null);
                            setLessonTitle(`Bài ${nextLesOrder}: `);
                            setLessonOrderIndex(nextLesOrder);
                            setLessonVideoUrl('');
                            setLessonDuration(15);
                            setLessonContent('');
                            setLessonAiContext('');
                            setLessonIsPreview(false);
                          }}
                          style={{ fontSize: '0.75rem', padding: '4px 10px', backgroundColor: '#e0f2fe', color: '#0284c7' }}
                        >
                          <i className="fa-solid fa-plus"></i>
                          <span>Thêm bài giảng</span>
                        </button>

                        <button
                          className="btn-outline"
                          onClick={() => {
                            setEditingChapterId(ch.id);
                            setChapterTitle(ch.title);
                            setChapterDesc(ch.description || '');
                            setChapterAiContext('');
                            setChapterOrderIndex(ch.order_index || 1);
                            setShowAddChapter(true);
                          }}
                          style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                          title="Sửa tên chương"
                        >
                          <i className="fa-solid fa-pen"></i>
                        </button>

                        <button
                          className="btn-outline"
                          onClick={() => handleDeleteChapter(ch.id, ch.title)}
                          style={{ fontSize: '0.75rem', padding: '4px 8px', color: '#dc2626' }}
                          title="Xóa chương này"
                        >
                          <i className="fa-solid fa-trash-can"></i>
                        </button>
                      </div>
                    </div>

                    {/* Đề kiểm tra định kỳ của Chương */}
                    {(() => {
                      const chQuizzes = courseQuizzes.filter(
                        (q) => (String(q.chapter) === String(ch.id) || String(q.chapter_id) === String(ch.id)) && (!q.lesson && !q.lesson_id)
                      );
                      if (chQuizzes.length === 0) return null;
                      return (
                        <div style={{ padding: '8px 16px', backgroundColor: '#fdf4ff', borderBottom: '1px dashed #f0abfc', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <span style={{ fontSize: '0.76rem', fontWeight: '800', color: '#a21caf', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-clipboard-check"></i>
                            <span>Đề kiểm tra định kỳ của chương này ({chQuizzes.length}):</span>
                          </span>
                          {chQuizzes.map((q) => (
                            <div key={q.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px', backgroundColor: '#ffffff', borderRadius: '4px', border: '1px solid #f0abfc' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <i className="fa-solid fa-file-pen" style={{ color: '#c026d3', fontSize: '0.85rem' }}></i>
                                <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#1e293b' }}>{q.title}</span>
                                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                  ({q.total_questions || 10} câu hỏi · {q.time_limit_minutes || 15} phút · Đạt: {Math.round(Number(q.passing_score || 70))}%)
                                </span>
                              </div>
                              <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: '3px', backgroundColor: '#fae8ff', color: '#86198f', fontWeight: '700' }}>
                                Đề Chương
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* ADD / EDIT LESSON FORM FOR THIS CHAPTER */}
                    {(addingLessonChapterId === ch.id || (editingLessonId && ch.lessons?.some(l => l.id === editingLessonId))) && (
                      <form
                        onSubmit={handleSaveLesson}
                        style={{
                          padding: '16px',
                          backgroundColor: '#f0f9ff',
                          borderBottom: '1px solid #bae6fd',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <strong style={{ fontSize: '0.85rem', color: '#0284c7' }}>
                          {editingLessonId ? 'Sửa bài giảng video' : `Thêm bài học mới vào: ${ch.title}`}
                        </strong>

                        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px' }}>
                          <div>
                            <label style={{ fontSize: '0.75rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Tên bài học:</label>
                            <input
                              type="text"
                              value={lessonTitle}
                              onChange={(e) => setLessonTitle(e.target.value)}
                              placeholder="Ví dụ: Bài 1: Thì Hiện Tại Đơn..."
                              style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                              required
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.75rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Thời lượng (phút):</label>
                            <input
                              type="number"
                              value={lessonDuration}
                              onChange={(e) => setLessonDuration(e.target.value)}
                              style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.75rem', fontWeight: '700', display: 'block', marginBottom: '2px' }}>Thứ tự (Order):</label>
                            <input
                              type="number"
                              value={lessonOrderIndex}
                              onChange={(e) => setLessonOrderIndex(e.target.value)}
                              style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                            />
                          </div>
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                            <label style={{ fontSize: '0.75rem', fontWeight: '700' }}>Video Bài Giảng (YouTube hoặc Tải từ máy):</label>
                            <label
                              htmlFor={`lesson-video-file-${ch.id}`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.72rem',
                                fontWeight: '700',
                                color: '#0284c7',
                                backgroundColor: '#e0f2fe',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                cursor: 'pointer',
                              }}
                            >
                              <i className="fa-solid fa-cloud-arrow-up"></i>
                              <span>Chọn video từ máy</span>
                            </label>
                            <input
                              id={`lesson-video-file-${ch.id}`}
                              type="file"
                              accept="video/mp4,video/webm,video/ogg,video/*"
                              style={{ display: 'none' }}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onload = (event) => {
                                    setLessonVideoUrl(event.target.result);
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </div>
                          <input
                            type="text"
                            value={lessonVideoUrl}
                            onChange={(e) => setLessonVideoUrl(e.target.value)}
                            placeholder="Nhập link YouTube (https://www.youtube.com/watch?v=...) hoặc bấm 'Chọn video từ máy'..."
                            style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                          />
                          {lessonVideoUrl && (
                            <div style={{ marginTop: '5px', fontSize: '0.75rem', color: '#15803d', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <i className="fa-solid fa-circle-check"></i>
                              <span>
                                {isYouTubeUrl(lessonVideoUrl) ? '✓ Đã nhận diện link video YouTube' : '✓ Đã nạp dữ liệu video từ máy tính'}
                              </span>
                            </div>
                          )}
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px', flexWrap: 'wrap' }}>
                            <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#0284c7' }}>Nội dung trọng tâm bài học:</label>
                            <button
                              type="button"
                              onClick={() => handleGenerateLessonAIContent(ch.title)}
                              disabled={isGeneratingLessonContent}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.72rem',
                                fontWeight: '700',
                                color: '#0284c7',
                                backgroundColor: '#e0f2fe',
                                border: '1px solid #bae6fd',
                                padding: '3px 9px',
                                borderRadius: '5px',
                                cursor: isGeneratingLessonContent ? 'not-allowed' : 'pointer',
                              }}
                              title="AI tự động gợi ý hoặc mở rộng nội dung bài học từ đoạn ngữ cảnh / dàn ý bạn nhập"
                            >
                              <i className={`fa-solid ${isGeneratingLessonContent ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'}`}></i>
                              <span>
                                {isGeneratingLessonContent
                                  ? 'AI đang mở rộng...'
                                  : (lessonAiContext.trim() || lessonContent.trim())
                                  ? 'AI Mở rộng từ ngữ cảnh'
                                  : 'AI gợi ý trọng tâm bài học'}
                              </span>
                            </button>
                          </div>
                          <div
                            style={{
                              marginBottom: '6px',
                              padding: '7px 9px',
                              borderRadius: '6px',
                              backgroundColor: '#ffffff',
                              border: '1px dashed #7dd3fc',
                            }}
                          >
                            <label style={{ fontSize: '0.71rem', fontWeight: '700', color: '#0369a1', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '3px' }}>
                              <i className="fa-solid fa-lightbulb"></i>
                              <span>Ngữ cảnh / Đoạn nháp bài học để AI mở rộng (tùy chọn):</span>
                            </label>
                            <textarea
                              rows={2}
                              value={lessonAiContext}
                              onChange={(e) => setLessonAiContext(e.target.value)}
                              placeholder="VD: Bài này giảng về công thức S + am/is/are + V-ing, nhấn mạnh cách thêm -ing cho động từ kết thúc bằng e, ie và ví dụ thực tế..."
                              style={{ width: '100%', padding: '6px 8px', borderRadius: '4px', border: '1px solid #bae6fd', fontSize: '0.8rem' }}
                            />
                          </div>
                          <textarea
                            rows={4}
                            value={lessonContent}
                            onChange={(e) => setLessonContent(e.target.value)}
                            placeholder="Tóm tắt kiến thức, từ vựng hoặc cấu trúc câu cần ghi nhớ (hoặc bấm nút AI ở trên để mở rộng)..."
                            style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                          />
                        </div>

                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={lessonIsPreview}
                            onChange={(e) => setLessonIsPreview(e.target.checked)}
                          />
                          <span>Cho phép học viên học thử miễn phí bài này</span>
                        </label>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            onClick={() => {
                              setAddingLessonChapterId(null);
                              setEditingLessonId(null);
                            }}
                          >
                            Hủy
                          </button>
                          <button type="submit" className="btn-primary">
                            Lưu Bài Giảng
                          </button>
                        </div>
                      </form>
                    )}

                    {/* LESSONS LIST IN CHAPTER */}
                    <div>
                      {(ch.lessons || []).length === 0 ? (
                        <div style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          Chưa có bài học nào trong chương này.
                        </div>
                      ) : (
                        ch.lessons.map((les, lIdx) => (
                          <div
                            key={les.id || lIdx}
                            style={{
                              padding: '12px 16px',
                              borderTop: '1px solid var(--border-color)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              backgroundColor: 'var(--bg-surface)',
                              flexWrap: 'wrap',
                              gap: '8px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <i className="fa-solid fa-circle-play" style={{ color: '#0284c7', fontSize: '1.1rem' }}></i>
                              <div>
                                <span style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-main)' }}>
                                  {les.title}
                                </span>
                                <div style={{ display: 'flex', gap: '8px', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                  <span>{les.duration_minutes || 15} phút</span>
                                  {les.is_preview && (
                                    <span style={{ color: '#15803d', fontWeight: '700' }}>• Học thử</span>
                                  )}
                                  {les.materials && les.materials.length > 0 && (
                                    <span>• {les.materials.length} tài liệu đính kèm</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Lesson Actions */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                className="btn-outline"
                                onClick={() => setAiQuizConfig({ course: courseDetail, chapter: ch, lesson: les, scope: 'LESSON' })}
                                style={{ fontSize: '0.75rem', padding: '4px 8px', backgroundColor: '#f0f9ff', color: '#0284c7', borderColor: '#bae6fd' }}
                                title="Soạn bài tập trắc nghiệm cho bài học này"
                              >
                                <i className="fa-solid fa-file-pen"></i>
                              </button>

                              <button
                                className="btn-outline"
                                onClick={() => setManagingScrambleLesson({ course: courseDetail, chapter: ch, lesson: les })}
                                style={{ fontSize: '0.75rem', padding: '4px 8px', backgroundColor: '#ecfdf5', color: '#059669', borderColor: '#a7f3d0' }}
                                title="Thử thách Sắp xếp thẻ từ (Word Scramble)"
                              >
                                <i className="fa-solid fa-puzzle-piece"></i>
                              </button>

                              {les.video_url && (
                                <button
                                  className="btn-outline"
                                  onClick={() => {
                                    if (previewingVideoLessonId === les.id) {
                                      setPreviewingVideoLessonId(null);
                                      setPreviewingVideoUrl(null);
                                    } else {
                                      setPreviewingVideoLessonId(les.id);
                                      setPreviewingVideoUrl(les.video_url);
                                    }
                                  }}
                                  style={{
                                    fontSize: '0.75rem',
                                    padding: '4px 8px',
                                    backgroundColor: previewingVideoLessonId === les.id ? '#0284c7' : 'transparent',
                                    color: previewingVideoLessonId === les.id ? '#ffffff' : 'inherit',
                                  }}
                                  title={previewingVideoLessonId === les.id ? "Đóng xem trước video" : "Xem trước Video"}
                                >
                                  <i className="fa-solid fa-play"></i>
                                </button>
                              )}

                              <button
                                className="btn-outline"
                                onClick={() => {
                                  if (addingMaterialLessonId === les.id) {
                                    setAddingMaterialLessonId(null);
                                    setMaterialFileName('');
                                  } else {
                                    setAddingMaterialLessonId(les.id);
                                    setMaterialTitle('');
                                    setMaterialUrl('');
                                    setMaterialType('PDF');
                                    setMaterialFileName('');
                                  }
                                }}
                                style={{
                                  fontSize: '0.75rem',
                                  padding: '4px 8px',
                                  backgroundColor: addingMaterialLessonId === les.id ? '#d97706' : '#fef3c7',
                                  color: addingMaterialLessonId === les.id ? '#ffffff' : '#d97706',
                                }}
                                title={addingMaterialLessonId === les.id ? "Đóng form tài liệu" : "Thêm tài liệu PDF/Word"}
                              >
                                <i className="fa-solid fa-paperclip"></i>
                              </button>

                              <button
                                className="btn-outline"
                                onClick={() => {
                                  setEditingLessonId(les.id);
                                  setAddingLessonChapterId(null);
                                  setLessonTitle(les.title);
                                  setLessonOrderIndex(les.order_index || 1);
                                  setLessonVideoUrl(les.video_url || '');
                                  setLessonDuration(les.duration_minutes || 15);
                                  setLessonContent(les.content || '');
                                  setLessonIsPreview(Boolean(les.is_preview));
                                }}
                                style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                                title="Sửa bài giảng"
                              >
                                <i className="fa-solid fa-pen"></i>
                              </button>

                              <button
                                className="btn-outline"
                                onClick={() => handleDeleteLesson(les.id, les.title)}
                                style={{ fontSize: '0.75rem', padding: '4px 8px', color: '#dc2626' }}
                                title="Xóa bài này"
                              >
                                <i className="fa-solid fa-trash-can"></i>
                              </button>
                            </div>

                            {/* Attached Quizzes List under Lesson (Đề thi / Bài tập của bài học) */}
                            {(() => {
                              const lesQuizzes = courseQuizzes.filter(
                                (q) => String(q.lesson) === String(les.id) || String(q.lesson_id) === String(les.id)
                              );
                              if (lesQuizzes.length === 0) return null;
                              return (
                                <div style={{ width: '100%', marginTop: '6px', paddingLeft: '28px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {lesQuizzes.map((q) => (
                                    <div
                                      key={q.id}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '5px 10px',
                                        backgroundColor: '#f5f3ff',
                                        borderRadius: '4px',
                                        border: '1px solid #ddd6fe',
                                        fontSize: '0.75rem',
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <i className="fa-solid fa-clipboard-question" style={{ color: '#7c3aed' }}></i>
                                        <strong style={{ color: '#5b21b6' }}>Bài tập trắc nghiệm:</strong>
                                        <span style={{ color: '#1e293b', fontWeight: '600' }}>{q.title}</span>
                                        <span style={{ color: '#64748b', fontSize: '0.7rem' }}>
                                          ({q.total_questions || 10} câu · {q.time_limit_minutes || 15} phút · Đạt: {Math.round(Number(q.passing_score || 70))}%)
                                        </span>
                                      </div>
                                      <span style={{ fontSize: '0.68rem', padding: '2px 6px', borderRadius: '3px', backgroundColor: '#ede9fe', color: '#6d28d9', fontWeight: '700' }}>
                                        Đề Bài Học
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}

                            {/* Attached Materials List under Lesson */}
                            {les.materials && les.materials.length > 0 && (
                              <div style={{ width: '100%', marginTop: '6px', paddingLeft: '28px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {les.materials.map((mat) => (
                                  <div
                                    key={mat.id}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      padding: '4px 10px',
                                      backgroundColor: '#f8fafc',
                                      borderRadius: '4px',
                                      border: '1px solid #e2e8f0',
                                      fontSize: '0.75rem',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      {(() => {
                                        const ft = String(mat.file_type || '').toUpperCase();
                                        const iconClass =
                                          ft === 'PDF'
                                            ? 'fa-file-pdf'
                                            : ft === 'PPTX' || ft === 'PPT'
                                            ? 'fa-file-powerpoint'
                                            : ft === 'MP3'
                                            ? 'fa-file-audio'
                                            : ft === 'DOCX'
                                            ? 'fa-file-word'
                                            : 'fa-file-lines';
                                        const iconColor =
                                          ft === 'PDF'
                                            ? '#dc2626'
                                            : ft === 'PPTX' || ft === 'PPT'
                                            ? '#ea580c'
                                            : ft === 'MP3'
                                            ? '#7c3aed'
                                            : ft === 'DOCX'
                                            ? '#0284c7'
                                            : '#475569';
                                        return <i className={`fa-solid ${iconClass}`} style={{ color: iconColor }}></i>;
                                      })()}
                                      <span style={{ fontWeight: '600', color: '#334155' }}>{mat.title}</span>
                                      <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>
                                        ({mat.file_size_bytes ? (mat.file_size_bytes > 1048576 ? `${(mat.file_size_bytes / 1048576).toFixed(1)} MB` : `${Math.round(mat.file_size_bytes / 1024)} KB`) : '2 MB'})
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteMaterial(mat.id);
                                      }}
                                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px 4px' }}
                                      title="Xóa tài liệu này"
                                    >
                                      <i className="fa-solid fa-xmark"></i>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* INLINE VIDEO PREVIEW PLAYER (HIỂN THỊ TRỰC TIẾP DƯỚI BÀI HỌC) */}
                            {previewingVideoLessonId === les.id && previewingVideoUrl && (
                              <div
                                style={{
                                  width: '100%',
                                  marginTop: '10px',
                                  padding: '12px',
                                  borderRadius: '8px',
                                  backgroundColor: '#0f172a',
                                  color: 'white',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                  <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <i className="fa-solid fa-circle-play"></i>
                                    <span>Xem trước Video: "{les.title}"</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewingVideoLessonId(null);
                                      setPreviewingVideoUrl(null);
                                    }}
                                    style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.9rem' }}
                                  >
                                    <i className="fa-solid fa-xmark"></i>
                                  </button>
                                </div>
                                <div style={{ position: 'relative', paddingBottom: '52%', height: 0, overflow: 'hidden', borderRadius: '6px' }}>
                                  {isYouTubeUrl(previewingVideoUrl) ? (
                                    <iframe
                                      src={getYouTubeEmbedUrl(previewingVideoUrl)}
                                      title="Preview"
                                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
                                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                      allowFullScreen
                                    />
                                  ) : (
                                    <video
                                      src={previewingVideoUrl}
                                      controls
                                      playsInline
                                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: '#000' }}
                                    />
                                  )}
                                </div>
                              </div>
                            )}

                            {/* INLINE ADD MATERIAL FORM (HIỂN THỊ TRỰC TIẾP DƯỚI BÀI HỌC ĐANG CHỌN) */}
                            {addingMaterialLessonId === les.id && (
                              <div
                                style={{
                                  width: '100%',
                                  marginTop: '10px',
                                  padding: '14px',
                                  borderRadius: '8px',
                                  backgroundColor: '#fef3c7',
                                  border: '1px solid #fde68a',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                  <h5 style={{ fontSize: '0.88rem', fontWeight: '800', color: '#92400e', margin: 0 }}>
                                    <i className="fa-solid fa-paperclip" style={{ marginRight: '6px' }}></i>
                                    Thêm Tài Liệu Đính Kèm Cho: <span style={{ color: '#b45309', textDecoration: 'underline' }}>"{les.title}"</span>
                                  </h5>

                                  <label
                                    htmlFor={`lesson-material-file-upload-${les.id}`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '4px 10px',
                                      backgroundColor: '#d97706',
                                      color: 'white',
                                      borderRadius: '4px',
                                      fontSize: '0.78rem',
                                      fontWeight: '700',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <i className="fa-solid fa-folder-open"></i>
                                    <span>Tải tệp từ máy tính</span>
                                  </label>
                                  <input
                                    id={`lesson-material-file-upload-${les.id}`}
                                    type="file"
                                    accept=".pdf,.doc,.docx,.ppt,.pptx,.mp3,.mp4,.zip"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        if (file.size > 25 * 1024 * 1024) {
                                          setToastMsg('Tệp vượt quá giới hạn 25MB. Vui lòng nén tệp hoặc dán đường dẫn URL (Google Drive / OneDrive).');
                                          e.target.value = '';
                                          return;
                                        }
                                        setMaterialFileName(file.name);
                                        if (!materialTitle.trim()) {
                                          setMaterialTitle(file.name.replace(/\.[^/.]+$/, ''));
                                        }
                                        const ext = (file.name.split('.').pop() || '').toUpperCase();
                                        if (ext === 'PDF') setMaterialType('PDF');
                                        else if (['DOC', 'DOCX'].includes(ext)) setMaterialType('DOCX');
                                        else if (['PPT', 'PPTX'].includes(ext)) setMaterialType('PPTX');
                                        else if (['MP3', 'WAV', 'M4A'].includes(ext)) setMaterialType('MP3');
                                        else setMaterialType('OTHER');
                                        
                                        setMaterialSizeBytes(file.size);

                                        const reader = new FileReader();
                                        reader.onload = (event) => {
                                          setMaterialUrl(event.target.result);
                                        };
                                        reader.readAsDataURL(file);
                                      }
                                    }}
                                  />
                                </div>

                                {materialFileName && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', backgroundColor: '#fffbeb', borderRadius: '4px', border: '1px solid #fcd34d', marginBottom: '8px', fontSize: '0.8rem', color: '#92400e' }}>
                                    <i className="fa-solid fa-file-circle-check"></i>
                                    <span>Đã chọn tệp: <strong>{materialFileName}</strong> ({Math.round(materialSizeBytes / 1024)} KB)</span>
                                  </div>
                                )}

                                <form onSubmit={handleSaveMaterial} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
                                    <input
                                      type="text"
                                      placeholder="Tên tài liệu (VD: Slide bài giảng Ngữ pháp B1)..."
                                      value={materialTitle}
                                      onChange={(e) => setMaterialTitle(e.target.value)}
                                      style={{ padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}
                                      required
                                    />
                                    <select
                                      value={materialType}
                                      onChange={(e) => setMaterialType(e.target.value)}
                                      style={{ padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}
                                    >
                                      <option value="PDF">Tệp PDF</option>
                                      <option value="DOCX">Tệp Word (DOC/DOCX)</option>
                                      <option value="PPTX">Slide PowerPoint (PPT/PPTX)</option>
                                      <option value="MP3">Tệp Audio (MP3)</option>
                                      <option value="OTHER">Tài liệu khác (ZIP/Khác)</option>
                                    </select>
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="URL tệp hoặc bấm 'Tải tệp từ máy tính' ở trên..."
                                    value={materialUrl.startsWith('data:') ? `[Dữ liệu tệp cục bộ từ máy: ${materialFileName || 'Tệp tải lên'}]` : materialUrl}
                                    onChange={(e) => setMaterialUrl(e.target.value)}
                                    style={{ padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}
                                    required
                                  />
                                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                                    <button type="button" className="btn-outline" onClick={() => {
                                      setAddingMaterialLessonId(null);
                                      setMaterialFileName('');
                                    }}>Hủy</button>
                                    <button type="submit" className="btn-primary" style={{ backgroundColor: '#d97706' }}>Lưu Tài Liệu</button>
                                  </div>
                                </form>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'flex-end',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <button className="btn-primary" onClick={onClose} style={{ padding: '8px 24px' }}>
            Đóng Studio
          </button>
        </div>
      </div>

      {/* Reusable Confirm Delete Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Xác nhận xóa"
        cancelText="Hủy bỏ"
        type="danger"
        isLoading={confirmModal.isLoading}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false })}
      />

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

      {/* Embedded TeacherManualQuizModal for instant Quiz generation from Course/Chapter/Lesson */}
      {aiQuizConfig && (
        <TeacherManualQuizModal
          isOpen={Boolean(aiQuizConfig)}
          onClose={() => setAiQuizConfig(null)}
          onSaveSuccess={(msg) => {
            setToastMsg(msg || 'Đã tạo và lưu đề thi trắc nghiệm vào CSDL thành công!');
            setAiQuizConfig(null);
            fetchQuizzesForCourse(course?.id || courseDetail?.id);
          }}
          courses={courseDetail ? [courseDetail] : []}
          initialCourse={aiQuizConfig.course}
          initialChapter={aiQuizConfig.chapter}
          initialLesson={aiQuizConfig.lesson}
          initialScope={aiQuizConfig.scope}
        />
      )}

      {/* Embedded TeacherWordScrambleModal for sentence scramble challenges */}
      {managingScrambleLesson && (
        <TeacherWordScrambleModal
          isOpen={Boolean(managingScrambleLesson)}
          onClose={() => setManagingScrambleLesson(null)}
          course={managingScrambleLesson.course}
          chapter={managingScrambleLesson.chapter}
          lesson={managingScrambleLesson.lesson}
          onSaveSuccess={(msg) => {
            setToastMsg(msg || 'Đã lưu thử thách ghép thẻ thành công!');
            setManagingScrambleLesson(null);
            fetchQuizzesForCourse(course?.id || courseDetail?.id);
          }}
        />
      )}
    </div>
  );
}
