import React, { useState, useEffect, useMemo } from 'react';
import { getDecksByCourse, speakWord } from '../../utils/flashcardStorage';
import CertificateModal from './CertificateModal';
import StudentProgressQuizModal from './StudentProgressQuizModal';
import CourseQuizTakingModal from './CourseQuizTakingModal';
import CourseQuizzesOverviewModal from './CourseQuizzesOverviewModal';
import WordScrambleGameModal from './WordScrambleGameModal';
import LexicalNoteEditor from '../common/LexicalNoteEditor';
import { learningAPI, courseAPI, assessmentAPI } from '../../services/api';
import { isYouTubeUrl, getYouTubeEmbedUrl, cleanCourseTitle } from '../../utils/media';

export default function MyLearningView({ user, currentCourse, onSelectCourseToLearn, onNavigateToFlashcards }) {
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(currentCourse || null);
  const [courseDetail, setCourseDetail] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);
  const [activeChapter, setActiveChapter] = useState(null);
  const [completedLessonIds, setCompletedLessonIds] = useState([]);
  const [activeTab, setActiveTab] = useState('content');
  const [userNote, setUserNote] = useState('');
  const [userNoteHtml, setUserNoteHtml] = useState('');
  const [noteEditorInitialValue, setNoteEditorInitialValue] = useState('');
  const [noteEditorSyncVersion, setNoteEditorSyncVersion] = useState(0);
  const [notesList, setNotesList] = useState([]);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteFilter, setNoteFilter] = useState('current');
  const [copiedNoteId, setCopiedNoteId] = useState(null);
  const [showCertificate, setShowCertificate] = useState(false);
  const [certificateData, setCertificateData] = useState(null);
  const [showProgressQuizModal, setShowProgressQuizModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);

  // Đánh giá và nhận xét khóa học từ học viên (Course Reviews)
  const [courseReviewsData, setCourseReviewsData] = useState({
    average_rating: 5.0,
    total_reviews: 0,
    star_breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    user_review: null,
    reviews: [],
  });
  const [studentRating, setStudentRating] = useState(5);
  const [studentComment, setStudentComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState(null);

  const fetchCourseReviews = async (courseId) => {
    if (!courseId) return;
    try {
      const res = await courseAPI.getCourseReviews(courseId);
      const data = res.data?.data || res.data;
      if (data) {
        setCourseReviewsData(data);
        if (data.user_review) {
          setStudentRating(data.user_review.rating);
          setStudentComment(data.user_review.comment || '');
        }
      }
    } catch (e) {
      console.warn('Could not load course reviews:', e);
    }
  };

  const handleStudentSubmitReview = async (e) => {
    e.preventDefault();
    const courseId = selectedCourse?.id || courseDetail?.id;
    if (!courseId) return;
    setIsSubmittingReview(true);
    setReviewMsg(null);
    try {
      await courseAPI.submitCourseReview(courseId, {
        rating: studentRating,
        comment: studentComment,
      });
      setReviewMsg({ type: 'success', text: '✓ Cảm ơn bạn đã gửi đánh giá cho khóa học!' });
      fetchCourseReviews(courseId);
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể gửi đánh giá. Vui lòng thử lại.';
      setReviewMsg({ type: 'error', text: msg });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const [expandedChapterIds, setExpandedChapterIds] = useState([]);

  // Mở sẵn toàn bộ chương khi tải khóa học và đảm bảo chương đang học luôn được mở
  useEffect(() => {
    const chIds = (courseDetail?.chapters || []).map((ch) => ch.id).filter(Boolean);
    setExpandedChapterIds(chIds);
  }, [courseDetail?.id]);

  useEffect(() => {
    if (activeChapter?.id) {
      setExpandedChapterIds((prev) =>
        prev.includes(activeChapter.id) ? prev : [...prev, activeChapter.id]
      );
    }
  }, [activeChapter?.id]);

  const toggleChapterExpand = (chapterId) => {
    setExpandedChapterIds((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  // Quản lý Đề thi thực tế từ CSDL (gắn theo Khóa học, Chương học, Bài học)
  const [courseQuizzes, setCourseQuizzes] = useState([]);
  const [studentAttempts, setStudentAttempts] = useState([]);
  const [takingQuiz, setTakingQuiz] = useState(null);
  const [playingScrambleQuiz, setPlayingScrambleQuiz] = useState(null);
  const [showCourseQuizzesOverview, setShowCourseQuizzesOverview] = useState(false);

  // Dữ liệu Flashcards gắn theo Khóa học của Giảng viên
  const courseDecks = useMemo(() => {
    if (!selectedCourse) return [];
    return getDecksByCourse(selectedCourse.id || selectedCourse.slug || selectedCourse.title);
  }, [selectedCourse]);

  const courseFlashcards = useMemo(() => {
    const list = [];
    courseDecks.forEach((d) => {
      if (Array.isArray(d.cards)) {
        list.push(...d.cards);
      }
    });
    return list;
  }, [courseDecks]);

  const [activeFlashcardIndex, setActiveFlashcardIndex] = useState(0);
  const [isFlashcardFlipped, setIsFlashcardFlipped] = useState(false);
  const [playingWord, setPlayingWord] = useState(null);

  const handlePlayWordAudio = (word) => {
    setPlayingWord(word);
    speakWord(word, 1.0);
    setTimeout(() => setPlayingWord(null), 1500);
  };

  // Thông tin Giảng viên phụ trách khóa học (Avatar & Tên hiển thị)
  const courseTeacher = useMemo(() => {
    const rawTeacher = courseDetail?.teacher || selectedCourse?.teacher || null;
    let name = rawTeacher?.full_name || rawTeacher?.name || courseDetail?.teacher_name || selectedCourse?.teacher_name || '';

    const titleLower = (courseDetail?.title || selectedCourse?.title || '').toLowerCase();
    if (!name || name === 'TL-English Mentor') {
      if (titleLower.includes('toeic 800') || titleLower.includes('trần thị mai')) {
        name = 'Cô Trần Thị Mai';
      } else if (titleLower.includes('toeic 900') || titleLower.includes('ielts 7.5') || titleLower.includes('nguyễn văn an')) {
        name = 'Thầy Nguyễn Văn An';
      } else if (rawTeacher?.email === 'teacher1@gmail.com') {
        name = 'Cô Trần Thị Mai';
      } else if (rawTeacher?.email === 'teacher@gmail.com') {
        name = 'Thầy Nguyễn Văn An';
      } else {
        name = rawTeacher?.full_name || 'TL-English Mentor';
      }
    }

    let avatar = rawTeacher?.avatar_url || rawTeacher?.avatar || null;
    if (!avatar) {
      if (name.includes('Trần Thị Mai')) {
        avatar = 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150';
      } else if (name.includes('Nguyễn Văn An')) {
        avatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';
      } else {
        avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=0284c7&color=fff&bold=true`;
      }
    }

    return {
      name,
      avatar,
      email: rawTeacher?.email || '',
      role: 'Giảng viên phụ trách',
    };
  }, [courseDetail, selectedCourse]);

  // Tự động ẩn thông báo sau 4 giây
  useEffect(() => {
    if (toastMsg) {
      const timer = setTimeout(() => setToastMsg(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMsg]);

  // Storage key cho sổ tay ghi chú của học viên
  const notesStorageKey = useMemo(() => {
    const uid = user?.id || user?.email || 'guest';
    const cid = selectedCourse?.id || selectedCourse?.slug || 'common';
    return `learning_notes_${uid}_${cid}`;
  }, [user, selectedCourse]);

  // Tải danh sách ghi chú từ localStorage khi đổi khóa học hoặc tài khoản
  useEffect(() => {
    try {
      const saved = localStorage.getItem(notesStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setNotesList(parsed);
          return;
        }
      }
      setNotesList([]);
    } catch (e) {
      console.error('Error loading notes from localStorage:', e);
      setNotesList([]);
    }
  }, [notesStorageKey]);

  // Lọc ghi chú theo bài học hiện tại hoặc toàn bộ khóa học
  const currentLessonNotes = useMemo(() => {
    if (!activeLesson?.id) return notesList;
    return notesList.filter((n) => String(n.lesson_id) === String(activeLesson.id));
  }, [notesList, activeLesson]);

  const displayedNotes = noteFilter === 'current' ? currentLessonNotes : notesList;

  // Thêm hoặc Cập nhật bản ghi ghi chú (hỗ trợ định dạng Lexical Rich Text HTML + Plain Text)
  const handleSaveNote = () => {
    const trimmed = userNote.trim();
    if (!trimmed) {
      setToastMsg({ type: 'warning', text: '⚠️ Vui lòng nhập nội dung ghi chú trước khi lưu!' });
      return;
    }

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} - ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    let updatedList = [];
    if (editingNoteId) {
      updatedList = notesList.map((item) =>
        item.id === editingNoteId
          ? {
              ...item,
              content: trimmed,
              content_html: userNoteHtml || '',
              lesson_id: activeLesson?.id || item.lesson_id,
              lesson_title: activeLesson?.title || item.lesson_title,
              updated_at: timeStr,
            }
          : item
      );
      setEditingNoteId(null);
      setToastMsg({ type: 'success', text: '✓ Đã cập nhật bản ghi ghi chú thành công!' });
    } else {
      const newNoteRecord = {
        id: 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
        content: trimmed,
        content_html: userNoteHtml || '',
        lesson_id: activeLesson?.id || 'general',
        lesson_title: activeLesson?.title || 'Bài giảng hiện tại',
        chapter_title: activeChapter?.title || 'Chương học',
        course_id: selectedCourse?.id || 'general',
        course_title: selectedCourse?.title || '',
        created_at: timeStr,
      };
      updatedList = [newNoteRecord, ...notesList];
      setToastMsg({ type: 'success', text: '✓ Đã tạo bản ghi ghi chú mới thành công!' });
    }

    setNotesList(updatedList);
    setUserNote('');
    setUserNoteHtml('');
    setNoteEditorInitialValue('');
    setNoteEditorSyncVersion((v) => v + 1);
    try {
      localStorage.setItem(notesStorageKey, JSON.stringify(updatedList));
    } catch (e) {
      console.error('Error saving notes to localStorage:', e);
    }
  };

  const handleStartEditNote = (note) => {
    setEditingNoteId(note.id);
    setUserNote(note.content || '');
    setUserNoteHtml(note.content_html || '');
    setNoteEditorInitialValue(note.content_html || note.content || '');
    setNoteEditorSyncVersion((v) => v + 1);
    const textareaEl = document.getElementById('lesson-note-textarea');
    if (textareaEl) {
      textareaEl.focus();
      textareaEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleCancelEditNote = () => {
    setEditingNoteId(null);
    setUserNote('');
    setUserNoteHtml('');
    setNoteEditorInitialValue('');
    setNoteEditorSyncVersion((v) => v + 1);
  };

  const handleDeleteNote = (noteId) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa bản ghi ghi chú này không?')) {
      const updatedList = notesList.filter((n) => n.id !== noteId);
      setNotesList(updatedList);
      try {
        localStorage.setItem(notesStorageKey, JSON.stringify(updatedList));
      } catch (e) {}
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setUserNote('');
      }
      setToastMsg({ type: 'info', text: '✓ Đã xóa bản ghi ghi chú!' });
    }
  };

  const handleCopyNote = (note) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(note.content);
      setCopiedNoteId(note.id);
      setTimeout(() => setCopiedNoteId(null), 2000);
      setToastMsg({ type: 'success', text: '✓ Đã sao chép nội dung ghi chú!' });
    }
  };

  // Load danh sách khóa học học viên đã ghi danh
  const fetchEnrolledCourses = async () => {
    setIsLoading(true);
    try {
      const res = await learningAPI.getMyCourses();
      const list = res.data?.results || res.data?.data?.results || res.data?.data || res.data || [];
      if (Array.isArray(list) && list.length > 0) {
        setEnrolledCourses(list);

        // Nếu có currentCourse được truyền vào, ưu tiên chọn currentCourse
        let target = null;
        if (currentCourse) {
          target = list.find((item) => {
            const c = item.course || item;
            return c.id === currentCourse.id || c.slug === currentCourse.slug;
          });
          if (target) target = target.course || target;
        }

        if (!target) {
          target = list[0].course || list[0];
        }

        setSelectedCourse(target);
        await loadCourseDetail(target.slug || target.id);
      } else {
        // Học viên CHƯA ghi danh khóa nào: Không lấy tất cả khóa học trong database!
        setEnrolledCourses([]);
        setSelectedCourse(null);
        setCourseDetail(null);
      }
    } catch (e) {
      console.warn('Could not load enrolled courses:', e);
      setEnrolledCourses([]);
      setSelectedCourse(null);
      setCourseDetail(null);
    } finally {
      setIsLoading(false);
    }
  };

  const loadCourseDetail = async (identifier) => {
    if (!identifier) return;
    try {
      // 1. Thử lấy Enrollment Detail (tiến độ thực tế & chứng chỉ)
      let courseData = null;
      try {
        const enrollRes = await learningAPI.getMyCourseDetail(identifier);
        const enrollData = enrollRes.data?.data || enrollRes.data;
        if (enrollData && enrollData.course) {
          courseData = enrollData.course;
          if (Array.isArray(enrollData.lesson_progresses)) {
            const completed = enrollData.lesson_progresses
              .filter((p) => p.is_completed)
              .map((p) => p.lesson_id || p.lesson?.id);
            setCompletedLessonIds(completed);
          }
          if (enrollData.certificate) {
            setCertificateData(enrollData.certificate);
          }
        }
      } catch (e) {
        // Chưa ghi danh hoặc endpoint enrollment 404
      }

      // 2. Nếu chưa có, lấy chi tiết khóa học từ Course API
      if (!courseData) {
        const res = await courseAPI.getCourseDetail(identifier);
        courseData = res.data?.data || res.data;
      }

      if (courseData) {
        setCourseDetail(courseData);
        fetchCourseQuizzes(courseData.id);
        fetchCourseReviews(courseData.id);
        const chapters = courseData.chapters || [];
        if (chapters.length > 0) {
          setActiveChapter(chapters[0]);
          const allLessons = chapters.flatMap((ch) => ch.lessons || []);
          if (allLessons.length > 0) {
            await handleSelectLesson(allLessons[0], chapters[0]);
          }
        }
      }
    } catch (e) {
      console.warn('Could not load course detail:', e);
    }
  };

  // Tải danh sách đề thi và lịch sử làm bài của khóa học
  const fetchCourseQuizzes = async (courseId) => {
    if (!courseId) return;
    try {
      const [quizzesRes, attemptsRes] = await Promise.allSettled([
        assessmentAPI.getQuizzes({ course_id: courseId, page_size: 100 }),
        assessmentAPI.getMyAttempts(),
      ]);

      if (quizzesRes.status === 'fulfilled' && quizzesRes.value?.data) {
        const list =
          quizzesRes.value.data.results ||
          quizzesRes.value.data.data?.results ||
          quizzesRes.value.data.data ||
          quizzesRes.value.data ||
          [];
        setCourseQuizzes(Array.isArray(list) ? list : []);
      }

      if (attemptsRes.status === 'fulfilled' && attemptsRes.value?.data) {
        const aList =
          attemptsRes.value.data.data ||
          attemptsRes.value.data.results ||
          attemptsRes.value.data ||
          [];
        setStudentAttempts(Array.isArray(aList) ? aList : []);
      }
    } catch (err) {
      console.warn('Khong the tai de thi khoa hoc:', err);
    }
  };

  // Helper lọc đề thi theo bài học
  const getLessonQuizzes = (lessonId) => {
    if (!lessonId) return [];
    return courseQuizzes.filter(
      (q) => String(q.lesson || q.lesson_id) === String(lessonId)
    );
  };

  // Helper lọc đề thi theo chương
  const getChapterQuizzes = (chapterId) => {
    if (!chapterId) return [];
    return courseQuizzes.filter(
      (q) => String(q.chapter || q.chapter_id) === String(chapterId) && !q.lesson && !q.lesson_id
    );
  };

  // Helper lọc đề thi toàn khóa
  const getGeneralCourseQuizzes = () => {
    return courseQuizzes.filter((q) => !q.chapter && !q.chapter_id && !q.lesson && !q.lesson_id);
  };

  // Lấy lần làm bài đạt điểm cao nhất của đề thi (chỉ tính lần thi đã hoàn thành nộp bài)
  const getQuizBestAttempt = (quizId) => {
    const list = studentAttempts.filter((a) => {
      const matchQuiz = String(a.quiz_id || a.quiz?.id || a.quiz) === String(quizId);
      if (!matchQuiz) return false;
      return a.status === 'COMPLETED' || Boolean(a.completed_at);
    });
    if (list.length === 0) return null;
    return list.reduce((best, cur) => {
      const curScore = Number(cur.percentage ?? (cur.score != null && cur.max_score ? (cur.score / cur.max_score) * 100 : 0));
      const bestScore = Number(best.percentage ?? (best.score != null && best.max_score ? (best.score / best.max_score) * 100 : 0));
      return curScore >= bestScore ? cur : best;
    }, list[0]);
  };

  const [quizTypeFilter, setQuizTypeFilter] = useState('ALL'); // 'ALL' | 'SCRAMBLE' | 'STANDARD'
  const currentLessonQuizzes = getLessonQuizzes(activeLesson?.id);
  const currentLessonScrambles = useMemo(() => {
    return currentLessonQuizzes.filter(
      (q) => (q.description && q.description.includes('[WORD_SCRAMBLE]')) || (q.title && q.title.includes('[Ghép thẻ]'))
    );
  }, [currentLessonQuizzes]);
  const currentLessonStandardQuizzes = useMemo(() => {
    return currentLessonQuizzes.filter(
      (q) => !(q.description && q.description.includes('[WORD_SCRAMBLE]')) && !(q.title && q.title.includes('[Ghép thẻ]'))
    );
  }, [currentLessonQuizzes]);
  const filteredCurrentLessonQuizzes = useMemo(() => {
    if (quizTypeFilter === 'SCRAMBLE') return currentLessonScrambles;
    if (quizTypeFilter === 'STANDARD') return currentLessonStandardQuizzes;
    return currentLessonQuizzes;
  }, [quizTypeFilter, currentLessonQuizzes, currentLessonScrambles, currentLessonStandardQuizzes]);
  const currentLessonBestAttempt = currentLessonQuizzes.length > 0 ? getQuizBestAttempt(currentLessonQuizzes[0].id) : null;

  const handleOpenQuiz = (quiz) => {
    if (!quiz) return;
    const isScramble = (quiz.description && quiz.description.includes('[WORD_SCRAMBLE]')) || (quiz.title && quiz.title.includes('[Ghép thẻ]'));
    if (isScramble) {
      setPlayingScrambleQuiz(quiz);
    } else {
      setTakingQuiz(quiz);
    }
  };

  const handleStartGeneratedQuiz = (generatedQuiz) => {
    setTakingQuiz(generatedQuiz);
  };

  const handleAttemptComplete = () => {
    if (courseDetail?.id) {
      fetchCourseQuizzes(courseDetail.id);
    }
  };

  const handleSelectLesson = async (lesson, chapter) => {
    if (!lesson) return;
    setActiveLesson(lesson);
    if (chapter) setActiveChapter(chapter);

    // Tải chi tiết bài học từ backend để lấy lý thuyết, video và tài liệu mới nhất
    try {
      const res = await courseAPI.getLessonDetail(lesson.id);
      const detail = res.data?.data || res.data;
      if (detail) {
        setActiveLesson({
          ...lesson,
          ...detail,
          video_url: detail.video_url !== undefined && detail.video_url !== null ? detail.video_url : lesson.video_url,
          content: detail.content || lesson.content,
          materials: detail.materials || lesson.materials || [],
        });
        setUserNote(detail.content || 'Ghi chú kiến thức quan trọng của bài giảng.');
      }
    } catch (err) {
      setUserNote(lesson.content || 'Ghi chú kiến thức quan trọng của bài giảng.');
    }
  };

  useEffect(() => {
    fetchEnrolledCourses();
  }, [currentCourse?.id]);

  const handleSwitchCourse = async (cId) => {
    const found = enrolledCourses.find((item) => {
      const c = item.course || item;
      return String(c.id) === String(cId);
    });
    const target = found ? (found.course || found) : null;
    if (target) {
      setSelectedCourse(target);
      if (onSelectCourseToLearn) onSelectCourseToLearn(target);
      await loadCourseDetail(target.slug || target.id);
    }
  };

  const allLessons = (courseDetail?.chapters || []).flatMap((ch) => ch.lessons || []);
  const currentLessonIndex = allLessons.findIndex((l) => l.id === activeLesson?.id);

  // 1. Kiểm tra đã học xong 100% tất cả các bài học trong toàn bộ các chương chưa
  const areAllLessonsCompleted =
    allLessons.length > 0 &&
    allLessons.every((l) => completedLessonIds.some((cid) => String(cid) === String(l.id)));

  // 2. Điều kiện mở khóa & hiển thị ĐỀ THI TOÀN KHÓA:
  // Học viên hoàn thành 100% các bài học trong toàn bộ các chương sẽ tự động mở khóa Đề thi cuối khóa
  const isEligibleForFinalExam = areAllLessonsCompleted;

  // 5. Danh sách đề thi toàn khóa
  const generalCourseQuizzes = getGeneralCourseQuizzes();

  // 6. Kiểm tra đã hoàn thành bài thi toàn khóa (đạt điểm qua) chưa
  const isFinalExamCompleted =
    generalCourseQuizzes.length === 0
      ? true
      : generalCourseQuizzes.every((gq) => {
          const attempt = getQuizBestAttempt(gq.id);
          const scorePct = attempt
            ? Number(attempt.percentage ?? Math.round((attempt.score / attempt.max_score) * 100))
            : null;
          const isPassed = attempt?.is_passed ?? (scorePct != null && scorePct >= (gq.passing_score || 70));
          return attempt !== null && isPassed;
        });

  // 7. Điều kiện hiển thị CHỨNG CHỈ KHÓA HỌC:
  // Hoàn thành xong toàn bộ các chương, các bài học VÀ hoàn thành bài thi toàn khóa mới hiển thị
  const isCertificateEligible = isEligibleForFinalExam && isFinalExamCompleted;

  // Xử lý chuyển sang bài học tiếp theo / trước đó
  const handleNavigateLesson = (direction) => {
    if (currentLessonIndex === -1 || allLessons.length === 0) return;
    const nextIdx = currentLessonIndex + direction;
    if (nextIdx >= 0 && nextIdx < allLessons.length) {
      const nextLesson = allLessons[nextIdx];
      const parentChapter = (courseDetail?.chapters || []).find((ch) =>
        ch.lessons?.some((l) => l.id === nextLesson.id)
      );
      handleSelectLesson(nextLesson, parentChapter);
    }
  };

  // Xử lý hoàn thành bài học và gửi tiến độ về Backend
  const handleCompleteLesson = async (lesson) => {
    if (!lesson) return;
    try {
      const res = await learningAPI.completeLesson(lesson.id);
      await learningAPI.trackLessonProgress(lesson.id, {
        is_completed: true,
        last_watched_second: (lesson.duration_minutes || 15) * 60,
      });

      // Cập nhật danh sách bài đã hoàn thành
      if (!completedLessonIds.includes(lesson.id)) {
        setCompletedLessonIds((prev) => [...prev, lesson.id]);
      }

      const resData = res.data?.data || res.data;
      if (resData?.is_course_completed && resData?.certificate && isCertificateEligible) {
        setCertificateData(resData.certificate);
        setToastMsg({
          type: 'success',
          text: 'Chúc mừng! Bạn đã hoàn thành 100% khóa học và bài thi để nhận Chứng chỉ tốt nghiệp!',
        });
      } else {
        setToastMsg({
          type: 'success',
          text: `✓ Đã hoàn thành bài học: "${lesson.title}"`,
        });
      }

      // Tự động chuyển tiếp sang bài tiếp theo nếu còn
      if (currentLessonIndex !== -1 && currentLessonIndex + 1 < allLessons.length) {
        setTimeout(() => handleNavigateLesson(1), 1000);
      }
    } catch (e) {
      if (!completedLessonIds.includes(lesson.id)) {
        setCompletedLessonIds((prev) => [...prev, lesson.id]);
      }
      setToastMsg({
        type: 'success',
        text: `✓ Đã lưu tiến độ hoàn thành bài học!`,
      });
    }
  };

  // Xem chứng chỉ tốt nghiệp từ CSDL
  const handleOpenCertificate = async () => {
    if (!isCertificateEligible) {
      setToastMsg({
        type: 'error',
        text: 'Bạn cần hoàn thành tất cả các bài học và đạt bài thi toàn khóa để nhận Chứng chỉ!',
      });
      return;
    }

    try {
      const res = await learningAPI.getMyCertificates();
      const list = res.data?.data || res.data || [];
      const currentCourseId = String(selectedCourse?.id || courseDetail?.id || '');
      const currentSlug = selectedCourse?.slug || courseDetail?.slug || '';

      const match = list.find(
        (c) =>
          String(c.course_id || c.course?.id) === currentCourseId ||
          c.course_slug === currentSlug ||
          c.course_title === (selectedCourse?.title || courseDetail?.title)
      );

      if (match) {
        setCertificateData(match);
      } else if (list.length > 0) {
        setCertificateData(list[0]);
      } else {
        setNotification({
          type: 'error',
          text: 'Chưa tìm thấy chứng chỉ được cấp cho khóa học này trong cơ sở dữ liệu!',
        });
        return;
      }
    } catch (e) {
      console.warn('Lỗi tải chứng chỉ từ CSDL:', e);
      setNotification({
        type: 'error',
        text: 'Không thể tải chứng chỉ từ máy chủ. Vui lòng kiểm tra lại kết nối mạng!',
      });
      return;
    }
    setShowCertificate(true);
  };

  const currentMaterials = activeLesson?.materials || [];

  const progressPercent = allLessons.length > 0
    ? Math.round((completedLessonIds.length / allLessons.length) * 100)
    : 0;



  const embedVideoUrl = getYouTubeEmbedUrl(activeLesson?.video_url);

  // 1. NẾU ĐANG TẢI DỮ LIỆU KHÓA HỌC -> HIỂN THỊ SPINNER TẢI TRANG
  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: '100px 20px', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', margin: '20px 0', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)' }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '2.5rem', color: '#0284c7', marginBottom: '16px' }}></i>
        <h4 style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 6px 0' }}>Đang nạp không gian học tập...</h4>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>Đang đồng bộ khóa học và tiến độ bài giảng của bạn</p>
      </div>
    );
  }

  // 2. NẾU CHƯA ĐĂNG KÝ KHÓA HỌC NÀO
  if (enrolledCourses.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-card)', margin: '20px 0', boxShadow: 'var(--shadow-sm)' }}>
        <div style={{ width: '70px', height: '70px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', margin: '0 auto 16px' }}>
          <i className="fa-solid fa-graduation-cap"></i>
        </div>
        <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '8px' }}>
          Bạn chưa đăng ký khóa học nào
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '480px', margin: '0 auto 20px' }}>
          Hãy khám phá danh mục khóa học tiếng Anh chuẩn CEFR (A1 – C2) và đăng ký khóa học để bắt đầu học tập cùng Trợ lý AI!
        </p>
        <button
          className="btn-primary"
          onClick={() => {
            window.location.hash = '#/courses';
          }}
          style={{ padding: '10px 24px', fontSize: '0.9rem' }}
        >
          <i className="fa-solid fa-book-open"></i>
          <span>Khám phá danh mục khóa học</span>
        </button>
      </div>
    );
  }

  const completedLessonsList = (courseDetail?.chapters || []).flatMap((ch) =>
    (ch.lessons || [])
      .filter((l) => completedLessonIds.includes(l.id))
      .map((l) => ({ ...l, chapterTitle: ch.title, isCompleted: true }))
  );

  return (
    <div>
      {/* Toast Notification ở góc dưới bên phải */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '12px 22px',
            backgroundColor: '#059669',
            color: 'white',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.3)',
            fontWeight: '700',
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <i className="fa-solid fa-circle-check"></i>
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="page-header-box my-learning-header" style={{ flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div className="my-learning-header-title-box">
          <h2 className="page-title" style={{ margin: 0 }}>
            <i className="fa-solid fa-circle-play" style={{ color: '#7c3aed' }}></i>
            <span>PHÒNG HỌC TRỰC TUYẾN & TIẾN ĐỘ BÀI GIẢNG</span>
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Khóa học đang học:</span>
            {enrolledCourses.length > 1 ? (
              <select
                value={selectedCourse?.id || ''}
                onChange={(e) => handleSwitchCourse(e.target.value)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  color: 'var(--text-main)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                {enrolledCourses.map((item) => {
                  const c = item.course || item;
                  return (
                    <option key={c.id} value={c.id}>
                      {cleanCourseTitle(c.title)} (CEFR {c.level || 'B1'})
                    </option>
                  );
                })}
              </select>
            ) : (
              <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>
                {cleanCourseTitle(selectedCourse?.title) || 'Đang tải khóa học...'}
              </strong>
            )}
          </div>
        </div>

        <div className="my-learning-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Avatar & Tên Giảng viên phụ trách */}
          {courseTeacher && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '9px',
                padding: '4px 14px 4px 6px',
                borderRadius: '30px',
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              }}
              title={`Giảng viên phụ trách: ${courseTeacher.name}`}
            >
              <img
                src={courseTeacher.avatar}
                alt={courseTeacher.name}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid #0284c7',
                }}
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(courseTeacher.name)}&background=0284c7&color=fff&bold=true`;
                }}
              />
              <div style={{ lineHeight: 1.2 }}>
                <span style={{ fontSize: '0.64rem', fontWeight: '700', color: '#0284c7', display: 'block', textTransform: 'uppercase' }}>
                  Giảng viên
                </span>
                <span style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-main)' }}>
                  {courseTeacher.name}
                </span>
              </div>
            </div>
          )}

          {/* Nút Xem Danh Sách Toàn Bộ Đề Thi Của Khóa Học */}
          <button
            className="btn-primary"
            onClick={() => setShowCourseQuizzesOverview(true)}
            style={{
              backgroundColor: '#0284c7',
              padding: '8px 16px',
              fontSize: '0.85rem',
              boxShadow: '0 2px 8px rgba(2, 132, 199, 0.25)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
            title="Xem danh sách tất cả bài tập & đề thi của khóa học"
          >
            <i className="fa-solid fa-clipboard-list"></i>
            <span>Đề thi khóa học ({courseQuizzes.length})</span>
          </button>

          {/* Tạm thời ẩn nút AI Sinh Đề Ôn Tập trong phòng học để tập trung vào Luyện Lỗi Sai AI
          <button
            className="btn-primary"
            onClick={() => setShowProgressQuizModal(true)}
            style={{
              backgroundColor: '#7c3aed',
              padding: '8px 16px',
              fontSize: '0.85rem',
              boxShadow: '0 2px 8px rgba(124, 58, 237, 0.25)',
            }}
          >
            <i className="fa-solid fa-bolt"></i>
            <span>AI Sinh Đề Ôn Tập (UC_S7)</span>
          </button>
          */}

          {/* Nút Nhận Chứng Chỉ: CHỈ HIỂN THỊ KHI ĐÃ HOÀN THÀNH TẤT CẢ CÁC CHƯƠNG, BÀI HỌC VÀ BÀI THI TOÀN KHÓA */}
          {isCertificateEligible && (
            <button
              className="btn-primary"
              onClick={handleOpenCertificate}
              style={{
                backgroundColor: '#d97706',
                padding: '8px 16px',
                fontSize: '0.85rem',
                boxShadow: '0 2px 8px rgba(217, 119, 6, 0.25)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <i className="fa-solid fa-award"></i>
              <span>Chứng chỉ khóa học</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Learning 2-Column Layout */}
      <div className="learning-layout">
        {/* Left Column: Video Player & Tabs */}
        <div>
          {/* Video Player Box with dynamic key for instant video update on lesson switch */}
          <div className="video-player-box" style={{ overflow: 'hidden', position: 'relative', borderRadius: 'var(--radius-md)', backgroundColor: '#000' }}>
            {activeLesson?.video_url ? (
              isYouTubeUrl(activeLesson.video_url) ? (
                <iframe
                  key={`yt-player-${activeLesson.id}-${activeLesson.video_url}`}
                  src={getYouTubeEmbedUrl(activeLesson.video_url)}
                  title={activeLesson.title || 'Lesson Video'}
                  className="lesson-video-iframe"
                  style={{ width: '100%', border: 'none', display: 'block' }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  key={`html5-player-${activeLesson.id}-${activeLesson.video_url}`}
                  src={activeLesson.video_url}
                  controls
                  controlsList="nodownload"
                  playsInline
                  className="lesson-video-player"
                  style={{ width: '100%', objectFit: 'contain', display: 'block', backgroundColor: '#000' }}
                />
              )
            ) : (
              <div style={{ height: '380px', backgroundColor: '#0f172a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#ffffff', padding: '24px', textAlign: 'center' }}>
                <div style={{ width: '68px', height: '68px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.8rem', marginBottom: '14px', color: '#38bdf8' }}>
                  <i className="fa-solid fa-circle-play"></i>
                </div>
                <strong style={{ fontSize: '1.2rem', fontWeight: '800' }}>{activeLesson?.title || 'Chọn bài học để bắt đầu'}</strong>
                <span style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '6px' }}>
                  Thời lượng: {activeLesson?.duration_minutes || 15} phút · Đã đồng bộ với CSDL PostgreSQL
                </span>
              </div>
            )}
          </div>

          {/* Current Lesson Bar with Controls */}
          <div
            className="current-lesson-control-bar"
            style={{
              padding: '16px 20px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-card)',
              borderRadius: 'var(--radius-md)',
              marginTop: '14px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div className="current-lesson-title-wrap">
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {activeChapter ? `${activeChapter.title} · ` : ''}BÀI GIẢNG HIỆN TẠI
              </span>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)', margin: '4px 0 0' }}>
                {activeLesson?.title || 'Bài học tiếng Anh'}
              </h3>
            </div>

            <div className="lesson-action-btn-group" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                className="btn-outline lesson-btn-prev"
                onClick={() => handleNavigateLesson(-1)}
                disabled={currentLessonIndex <= 0}
                style={{ padding: '8px 14px', fontSize: '0.85rem' }}
                title="Bài trước đó"
              >
                <i className="fa-solid fa-backward-step"></i>
                <span>Bài trước</span>
              </button>

              <button
                className="btn-primary lesson-btn-complete"
                onClick={() => handleCompleteLesson(activeLesson)}
                style={{
                  padding: '9px 18px',
                  fontSize: '0.85rem',
                  backgroundColor: completedLessonIds.includes(activeLesson?.id) ? '#059669' : '#0284c7',
                  boxShadow: completedLessonIds.includes(activeLesson?.id) ? '0 2px 8px rgba(5, 150, 105, 0.25)' : '0 2px 8px rgba(2, 132, 199, 0.25)',
                }}
              >
                <i className={`fa-solid ${completedLessonIds.includes(activeLesson?.id) ? 'fa-circle-check' : 'fa-check'}`}></i>
                <span>{completedLessonIds.includes(activeLesson?.id) ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'}</span>
              </button>

              {/* Nút Làm Bài Tập Của Bài Học Hiện Tại (gồm cả Trắc nghiệm & Ghép thẻ) */}
              {currentLessonQuizzes.length > 0 && (
                <button
                  className="btn-primary lesson-btn-quiz"
                  onClick={() => handleOpenQuiz(currentLessonQuizzes[0])}
                  style={{
                    padding: '9px 18px',
                    fontSize: '0.85rem',
                    backgroundColor: currentLessonBestAttempt?.is_passed ? '#0284c7' : '#7c3aed',
                    boxShadow: '0 2px 8px rgba(124, 58, 237, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontWeight: '700',
                  }}
                  title={currentLessonQuizzes[0].title}
                >
                  <i className="fa-solid fa-clipboard-question"></i>
                  <span>
                    {currentLessonBestAttempt
                      ? `Làm lại bài tập (${currentLessonBestAttempt.percentage ?? Math.round((currentLessonBestAttempt.score / currentLessonBestAttempt.max_score) * 100)}%)`
                      : `Làm bài tập bài học (${currentLessonQuizzes.length})`}
                  </span>
                </button>
              )}

              <button
                className="btn-outline lesson-btn-next"
                onClick={() => handleNavigateLesson(1)}
                disabled={currentLessonIndex === -1 || currentLessonIndex >= allLessons.length - 1}
                style={{ padding: '8px 14px', fontSize: '0.85rem' }}
                title="Bài kế tiếp"
              >
                <span>Bài tiếp</span>
                <i className="fa-solid fa-forward-step"></i>
              </button>
            </div>
          </div>

          {/* Tab Controls (Styled Pills - căn chuẩn đều khung trên cả PC & Mobile) */}
          <div className="tab-control-pills">
            <button
              className={`tab-pill-btn ${activeTab === 'content' ? 'active' : ''}`}
              onClick={() => setActiveTab('content')}
              title="Nội dung bài học"
            >
              <i className="fa-solid fa-book-open"></i>
              <span>Nội dung</span>
            </button>
            <button
              className={`tab-pill-btn ${activeTab === 'materials' ? 'active' : ''}`}
              onClick={() => setActiveTab('materials')}
              title="Tài liệu đính kèm"
            >
              <i className="fa-solid fa-paperclip"></i>
              <span>Tài liệu ({currentMaterials.length})</span>
            </button>
            <button
              className={`tab-pill-btn ${activeTab === 'notes' ? 'active' : ''}`}
              onClick={() => setActiveTab('notes')}
              title="Ghi chú cá nhân"
            >
              <i className="fa-solid fa-pen-to-square"></i>
              <span>Ghi chú ({notesList.length})</span>
            </button>
            <button
              className={`tab-pill-btn ${activeTab === 'quizzes' ? 'active' : ''}`}
              onClick={() => setActiveTab('quizzes')}
              title="Bài tập & Đề thi"
            >
              <i className="fa-solid fa-clipboard-question"></i>
              <span>Bài tập ({currentLessonQuizzes.length})</span>
            </button>
            <button
              className={`tab-pill-btn ${activeTab === 'flashcards' ? 'active' : ''}`}
              onClick={() => setActiveTab('flashcards')}
              title="Từ vựng Flashcards"
            >
              <i className="fa-solid fa-layer-group"></i>
              <span>Flashcards ({courseFlashcards.length})</span>
            </button>
            <button
              className={`tab-pill-btn ${activeTab === 'reviews' ? 'active' : ''}`}
              onClick={() => setActiveTab('reviews')}
              title="Đánh giá khóa học"
            >
              <i className="fa-solid fa-star" style={{ color: activeTab === 'reviews' ? '#fde047' : '#f59e0b' }}></i>
              <span>Đánh giá ({(Number(courseReviewsData.average_rating) || 5.0).toFixed(1)})</span>
            </button>
          </div>

          {/* Tab Contents Card */}
          <div className="learning-tab-content">
            {activeTab === 'content' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                    <i className="fa-solid fa-file-lines" style={{ color: '#0284c7', marginRight: '8px' }}></i>
                    TÓM TẮT & KIẾN THỨC TRỌNG TÂM
                  </h4>
                  <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: 'var(--radius-full)', backgroundColor: '#e0f2fe', color: '#0284c7', fontWeight: '800' }}>
                    CEFR {selectedCourse?.level || 'B1'}
                  </span>
                </div>

                <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '16px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', marginBottom: '16px' }}>
                  <p style={{ fontSize: '0.92rem', color: 'var(--text-main)', lineHeight: 1.7, whiteSpace: 'pre-line', margin: 0 }}>
                    {activeLesson?.content || 'Nắm vững cấu trúc ngữ pháp, mẫu câu giao tiếp và các lưu ý quan trọng trong bài giảng này.'}
                  </p>
                </div>

                {/* Tạm thời ẩn nút tạo bài tập AI về bài học này
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    className="btn-outline"
                    onClick={() => setShowProgressQuizModal(true)}
                    style={{ fontSize: '0.82rem', padding: '7px 14px' }}
                  >
                    <i className="fa-solid fa-bolt" style={{ color: '#7c3aed' }}></i>
                    <span>Tạo bài tập AI về bài này</span>
                  </button>
                </div>
                */}
              </div>
            )}

            {activeTab === 'materials' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                    <i className="fa-solid fa-folder-open" style={{ color: '#d97706', marginRight: '8px' }}></i>
                    TÀI LIỆU HỌC TẬP & SLIDE BÀI GIẢNG ({currentMaterials.length})
                  </h4>
                </div>

                {currentMaterials.length === 0 ? (
                  <div
                    style={{
                      padding: '36px 20px',
                      textAlign: 'center',
                      backgroundColor: 'var(--bg-subtle)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px dashed var(--border-color)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <i className="fa-solid fa-paperclip" style={{ fontSize: '2rem', color: '#94a3b8', marginBottom: '10px', display: 'block' }}></i>
                    <p style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                      Bài học này chưa có tài liệu đính kèm
                    </p>
                    <span style={{ fontSize: '0.78rem' }}>Giảng viên chưa tải lên tài liệu PDF hoặc Slide cho bài giảng này.</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {currentMaterials.map((mat) => (
                      <div
                        key={mat.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '14px 18px',
                          backgroundColor: 'var(--bg-subtle)',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--border-color)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          <div
                            style={{
                              width: '42px',
                              height: '42px',
                              borderRadius: '8px',
                              backgroundColor: (mat.file_type || mat.file_type_display) === 'PDF' ? '#fee2e2' : '#e0f2fe',
                              color: (mat.file_type || mat.file_type_display) === 'PDF' ? '#dc2626' : '#0284c7',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '1.3rem',
                              flexShrink: 0,
                            }}
                          >
                            <i className={`fa-solid ${(mat.file_type || mat.file_type_display) === 'PDF' ? 'fa-file-pdf' : 'fa-file-word'}`}></i>
                          </div>
                          <div>
                            <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)', display: 'block' }}>
                              {mat.title}
                            </strong>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              Định dạng: {mat.file_type_display || mat.file_type || 'PDF'} · Kích thước: {mat.file_size_bytes ? (mat.file_size_bytes > 1048576 ? `${(mat.file_size_bytes / 1048576).toFixed(1)} MB` : `${Math.round(mat.file_size_bytes / 1024)} KB`) : '2 MB'}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            className="btn-primary"
                            onClick={() => {
                              if (mat.file_url && mat.file_url !== '#') {
                                const link = document.createElement('a');
                                link.href = mat.file_url;
                                link.download = mat.title || 'tai-lieu';
                                link.target = '_blank';
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                              } else {
                                setToastMsg({ type: 'success', text: `✓ Đang tải tài liệu: "${mat.title}"` });
                              }
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.8rem', backgroundColor: '#0284c7' }}
                          >
                            <i className="fa-solid fa-download"></i>
                            <span>Tải về máy</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'notes' && (
              <div>
                {/* 1. Header sổ tay ghi chú */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        backgroundColor: '#ecfdf5',
                        color: '#059669',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.1rem',
                      }}
                    >
                      <i className="fa-solid fa-note-sticky"></i>
                    </div>
                    <div>
                      <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                        SỔ TAY GHI CHÚ BÀI HỌC
                      </h4>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        Ghi chép kiến thức trọng tâm • Tự động tạo bản ghi lưu theo tài khoản & bài học
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        padding: '4px 10px',
                        borderRadius: 'var(--radius-full)',
                        backgroundColor: '#f1f5f9',
                        color: '#475569',
                        fontWeight: '700',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <i className="fa-solid fa-clock-rotate-left"></i>
                      <span>Tổng số: {notesList.length} bản ghi</span>
                    </span>
                  </div>
                </div>

                {/* 2. Khung soạn thảo & Lưu ghi chú */}
                <div
                  style={{
                    backgroundColor: editingNoteId ? '#f0fdf4' : 'var(--bg-subtle, #f8fafc)',
                    border: editingNoteId ? '1.5px solid #10b981' : '1px solid var(--border-color, #e2e8f0)',
                    borderRadius: '14px',
                    padding: '16px',
                    marginBottom: '24px',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: editingNoteId ? '#059669' : '#0284c7', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className={editingNoteId ? 'fa-solid fa-pen' : 'fa-solid fa-feather-pointed'}></i>
                      <span>
                        {editingNoteId
                          ? 'Đang chỉnh sửa bản ghi ghi chú:'
                          : `Ghi chú cho: ${activeLesson?.title || 'Bài giảng hiện tại'}`}
                      </span>
                    </div>
                    {editingNoteId && (
                      <button
                        type="button"
                        onClick={handleCancelEditNote}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          fontSize: '0.78rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <i className="fa-solid fa-xmark"></i>
                        <span>Hủy chỉnh sửa</span>
                      </button>
                    )}
                  </div>

                  <LexicalNoteEditor
                    initialValue={noteEditorInitialValue}
                    syncVersion={noteEditorSyncVersion}
                    placeholder="Ghi chép các mẫu câu, cấu trúc ngữ pháp quan trọng, từ mới hoặc lưu ý của bài học (hỗ trợ In đậm, Nghiêng, Tiêu đề, Danh sách, Trích dẫn)..."
                    onChange={({ html, plainText }) => {
                      setUserNote(plainText);
                      setUserNoteHtml(html);
                    }}
                  />

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {userNote.length} ký tự
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {editingNoteId && (
                        <button
                          type="button"
                          onClick={handleCancelEditNote}
                          style={{
                            fontSize: '0.82rem',
                            padding: '8px 14px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#475569',
                            fontWeight: '600',
                            cursor: 'pointer',
                          }}
                        >
                          Hủy
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={handleSaveNote}
                        style={{
                          fontSize: '0.86rem',
                          padding: '8px 20px',
                          borderRadius: '8px',
                          backgroundColor: editingNoteId ? '#10b981' : '#059669',
                          color: '#ffffff',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          boxShadow: '0 2px 8px rgba(5, 150, 105, 0.25)',
                        }}
                      >
                        <i className={editingNoteId ? 'fa-solid fa-check' : 'fa-solid fa-floppy-disk'}></i>
                        <span>{editingNoteId ? 'Cập Nhật Bản Ghi' : 'Lưu Ghi Chú (Tạo Bản Ghi)'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Danh sách các bản ghi ghi chú đã tạo */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '14px',
                      borderBottom: '1px solid var(--border-color, #e2e8f0)',
                      paddingBottom: '10px',
                      flexWrap: 'wrap',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h5 style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                        DANH SÁCH BẢN GHI GHI CHÚ
                      </h5>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '12px',
                          fontSize: '0.74rem',
                          fontWeight: '800',
                          backgroundColor: '#e0f2fe',
                          color: '#0369a1',
                        }}
                      >
                        {displayedNotes.length} bản ghi
                      </span>
                    </div>

                    {/* Bộ lọc bài hiện tại / toàn bộ khóa */}
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setNoteFilter('current')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '8px',
                          fontSize: '0.76rem',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: noteFilter === 'current' ? '#0284c7' : '#f1f5f9',
                          color: noteFilter === 'current' ? '#ffffff' : '#475569',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        Bài học này ({currentLessonNotes.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteFilter('all')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '8px',
                          fontSize: '0.76rem',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: noteFilter === 'all' ? '#0284c7' : '#f1f5f9',
                          color: noteFilter === 'all' ? '#ffffff' : '#475569',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        Toàn bộ khóa ({notesList.length})
                      </button>
                    </div>
                  </div>

                  {/* Hiển thị thẻ từng bản ghi */}
                  {displayedNotes.length === 0 ? (
                    <div
                      style={{
                        padding: '36px 20px',
                        textAlign: 'center',
                        backgroundColor: 'var(--bg-subtle, #f8fafc)',
                        borderRadius: '12px',
                        border: '1px dashed var(--border-color, #cbd5e1)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <i className="fa-solid fa-book-bookmark" style={{ fontSize: '2.2rem', color: '#cbd5e1', marginBottom: '10px', display: 'block' }}></i>
                      <p style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                        {noteFilter === 'current'
                          ? 'Chưa có bản ghi ghi chú nào cho bài học này'
                          : 'Khóa học này chưa có bản ghi ghi chú nào'}
                      </p>
                      <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        Hãy ghi lại các kiến thức trọng tâm ở ô soạn thảo phía trên và nhấn "Lưu Ghi Chú" để tạo bản ghi nhé!
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {displayedNotes.map((note, index) => (
                        <div
                          key={note.id || index}
                          style={{
                            backgroundColor: '#ffffff',
                            border: '1px solid var(--border-color, #e2e8f0)',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.02)',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {/* Header của từng bản ghi */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: '8px',
                              flexWrap: 'wrap',
                              gap: '8px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: '800',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  backgroundColor: '#ecfdf5',
                                  color: '#059669',
                                }}
                              >
                                Bản ghi #{displayedNotes.length - index}
                              </span>
                              <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-main)' }}>
                                <i className="fa-solid fa-graduation-cap" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                                {note.lesson_title || 'Bài học'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                                <i className="fa-regular fa-clock" style={{ marginRight: '4px' }}></i>
                                {note.updated_at ? `Sửa: ${note.updated_at}` : note.created_at}
                              </span>

                              {/* Nhóm nút thao tác bản ghi */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleCopyNote(note)}
                                  title="Sao chép nội dung"
                                  style={{
                                    background: 'none',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    fontSize: '0.74rem',
                                    color: copiedNoteId === note.id ? '#059669' : '#64748b',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <i className={copiedNoteId === note.id ? 'fa-solid fa-check' : 'fa-solid fa-copy'}></i>
                                  <span>{copiedNoteId === note.id ? 'Đã chép' : 'Chép'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleStartEditNote(note)}
                                  title="Chỉnh sửa ghi chú"
                                  style={{
                                    background: 'none',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    fontSize: '0.74rem',
                                    color: '#0284c7',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <i className="fa-solid fa-pen-to-square"></i>
                                  <span>Sửa</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteNote(note.id)}
                                  title="Xóa ghi chú"
                                  style={{
                                    background: 'none',
                                    border: '1px solid #fee2e2',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    fontSize: '0.74rem',
                                    color: '#ef4444',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <i className="fa-solid fa-trash-can"></i>
                                  <span>Xóa</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Nội dung bản ghi ghi chú (hỗ trợ định dạng Lexical HTML hoặc văn bản thường) */}
                          {note.content_html ? (
                            <div
                              className="lexical-note-rendered"
                              dangerouslySetInnerHTML={{ __html: note.content_html }}
                            />
                          ) : (
                            <div
                              style={{
                                fontSize: '0.88rem',
                                lineHeight: 1.65,
                                color: '#1e293b',
                                whiteSpace: 'pre-wrap',
                                backgroundColor: '#f8fafc',
                                padding: '10px 14px',
                                borderRadius: '8px',
                                border: '1px solid #f1f5f9',
                              }}
                            >
                              {note.content}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'flashcards' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                      <i className="fa-solid fa-layer-group" style={{ color: '#ea580c', marginRight: '8px' }}></i>
                      TỪ VỰNG FLASHCARDS CỦA KHÓA HỌC
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                      Bộ thẻ từ vựng trọng tâm do Giảng viên biên soạn dành riêng cho khóa học này.
                    </p>
                  </div>

                  {courseDecks.length > 0 && onNavigateToFlashcards && (
                    <button
                      type="button"
                      onClick={() => onNavigateToFlashcards(courseDecks[0]?.id)}
                      style={{
                        padding: '8px 16px',
                        backgroundColor: '#ea580c',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '800',
                        fontSize: '0.84rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 2px 8px rgba(234, 88, 12, 0.3)',
                      }}
                    >
                      <i className="fa-solid fa-up-right-from-square"></i>
                      <span>Mở Trong Smart Flashcards</span>
                    </button>
                  )}
                </div>

                {courseFlashcards.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-color)', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-book-open-reader" style={{ fontSize: '2.2rem', color: '#94a3b8', marginBottom: '10px' }}></i>
                    <h5 style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 6px 0' }}>
                      Khóa học này hiện chưa gắn bộ thẻ từ vựng riêng
                    </h5>
                    <p style={{ fontSize: '0.85rem', margin: '0 0 16px 0' }}>
                      Bạn có thể mở kho Smart Flashcards để học từ vựng theo các chủ đề chuẩn CEFR A1 - C1 và công sở.
                    </p>
                    {onNavigateToFlashcards && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => onNavigateToFlashcards(null)}
                        style={{ fontSize: '0.84rem', padding: '8px 18px' }}
                      >
                        Khám phá kho Flashcards
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    {/* Thông tin giảng viên & bộ thẻ */}
                    <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#fff7ed', border: '1px solid #ffedd5', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: '800', padding: '3px 8px', borderRadius: '6px', backgroundColor: '#ea580c', color: '#ffffff' }}>
                          <i className="fa-solid fa-chalkboard-user"></i> {courseDecks[0]?.author || 'Giảng viên'}
                        </span>
                        <strong style={{ fontSize: '0.9rem', color: '#9a3412' }}>{courseDecks[0]?.title}</strong>
                      </div>
                      <span style={{ fontSize: '0.78rem', fontWeight: '700', color: '#c2410c' }}>
                        {courseFlashcards.length} từ vựng then chốt
                      </span>
                    </div>

                    {/* Mini Flashcard Interactive Viewer */}
                    {courseFlashcards[activeFlashcardIndex] && (
                      <div style={{ maxWidth: '580px', margin: '0 auto 20px auto' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                          <span>Thẻ {activeFlashcardIndex + 1} / {courseFlashcards.length}</span>
                          <span>(Bấm vào thẻ để lật mặt sau)</span>
                        </div>

                        <div
                          onClick={() => setIsFlashcardFlipped(!isFlashcardFlipped)}
                          style={{
                            minHeight: '200px',
                            backgroundColor: 'var(--bg-surface)',
                            border: '2px solid #ea580c',
                            borderRadius: '16px',
                            padding: '24px 20px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            textAlign: 'center',
                            cursor: 'pointer',
                            boxShadow: '0 6px 16px rgba(234, 88, 12, 0.12)',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          {!isFlashcardFlipped ? (
                            <>
                              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#ea580c', backgroundColor: '#fff7ed', padding: '2px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                                [{courseFlashcards[activeFlashcardIndex].type || 'Word'}]
                              </span>
                              <h3 style={{ fontSize: '1.9rem', fontWeight: '900', color: 'var(--text-main)', margin: '0 0 6px 0' }}>
                                {courseFlashcards[activeFlashcardIndex].word}
                              </h3>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.95rem' }}>
                                <span>{courseFlashcards[activeFlashcardIndex].ipa}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePlayWordAudio(courseFlashcards[activeFlashcardIndex].word);
                                  }}
                                  style={{
                                    width: '30px',
                                    height: '30px',
                                    borderRadius: '50%',
                                    border: 'none',
                                    backgroundColor: playingWord === courseFlashcards[activeFlashcardIndex].word ? '#ea580c' : '#f1f5f9',
                                    color: playingWord === courseFlashcards[activeFlashcardIndex].word ? '#ffffff' : '#ea580c',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                  title="Nghe phát âm"
                                >
                                  <i className="fa-solid fa-volume-high"></i>
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#16a34a', backgroundColor: '#f0fdf4', padding: '2px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                                Ý NGHĨA & VÍ DỤ
                              </span>
                              <h4 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#16a34a', margin: '0 0 8px 0' }}>
                                {courseFlashcards[activeFlashcardIndex].meaning}
                              </h4>
                              {courseFlashcards[activeFlashcardIndex].english_def && (
                                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: '0 0 8px 0', maxWidth: '440px' }}>
                                  {courseFlashcards[activeFlashcardIndex].english_def}
                                </p>
                              )}
                              {courseFlashcards[activeFlashcardIndex].example && (
                                <div style={{ fontSize: '0.84rem', color: 'var(--text-main)', fontStyle: 'italic', backgroundColor: 'var(--bg-subtle)', padding: '8px 12px', borderRadius: '8px', width: '100%', boxSizing: 'border-box' }}>
                                  "{courseFlashcards[activeFlashcardIndex].example}"
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {/* Controls chuyển thẻ */}
                        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '14px', marginTop: '12px' }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              setIsFlashcardFlipped(false);
                              setActiveFlashcardIndex((prev) => (prev > 0 ? prev - 1 : courseFlashcards.length - 1));
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.82rem' }}
                          >
                            <i className="fa-solid fa-chevron-left" style={{ marginRight: '6px' }}></i>
                            Thẻ trước
                          </button>

                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              setIsFlashcardFlipped(false);
                              setActiveFlashcardIndex((prev) => (prev < courseFlashcards.length - 1 ? prev + 1 : 0));
                            }}
                            style={{ padding: '6px 14px', fontSize: '0.82rem' }}
                          >
                            Thẻ sau
                            <i className="fa-solid fa-chevron-right" style={{ marginLeft: '6px' }}></i>
                          </button>
                        </div>
                      </div>
                    )}

                  </div>
                )}
              </div>
            )}

            {activeTab === 'quizzes' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                      <i className="fa-solid fa-clipboard-question" style={{ color: '#0284c7', marginRight: '8px' }}></i>
                      BÀI TẬP & ĐỀ THI CỦA BÀI HỌC
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {activeLesson?.title}
                    </span>
                  </div>

                  {/* Thanh phân loại loại hình bài tập (Tất cả / Ghép thẻ / Trắc nghiệm) */}
                  {currentLessonQuizzes.length > 0 && (
                    <div style={{ display: 'flex', gap: '6px', backgroundColor: 'var(--bg-subtle)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <button
                        type="button"
                        onClick={() => setQuizTypeFilter('ALL')}
                        style={{
                          padding: '4px 12px',
                          fontSize: '0.78rem',
                          fontWeight: '700',
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: quizTypeFilter === 'ALL' ? '#0284c7' : 'transparent',
                          color: quizTypeFilter === 'ALL' ? '#ffffff' : 'var(--text-secondary)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        Tất cả ({currentLessonQuizzes.length})
                      </button>
                      {currentLessonScrambles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setQuizTypeFilter('SCRAMBLE')}
                          style={{
                            padding: '4px 12px',
                            fontSize: '0.78rem',
                            fontWeight: '700',
                            borderRadius: '6px',
                            border: 'none',
                            cursor: 'pointer',
                            backgroundColor: quizTypeFilter === 'SCRAMBLE' ? '#059669' : 'transparent',
                            color: quizTypeFilter === 'SCRAMBLE' ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          🧩 Ghép thẻ ({currentLessonScrambles.length})
                        </button>
                      )}
                      {currentLessonStandardQuizzes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setQuizTypeFilter('STANDARD')}
                          style={{
                            padding: '4px 12px',
                            fontSize: '0.78rem',
                            fontWeight: '700',
                            borderRadius: '6px',
                            border: 'none',
                            cursor: 'pointer',
                            backgroundColor: quizTypeFilter === 'STANDARD' ? '#7c3aed' : 'transparent',
                            color: quizTypeFilter === 'STANDARD' ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          📝 Trắc nghiệm ({currentLessonStandardQuizzes.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {filteredCurrentLessonQuizzes.length === 0 ? (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '36px 16px',
                      backgroundColor: 'var(--bg-subtle)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px dashed var(--border-color)',
                    }}
                  >
                    <i className="fa-solid fa-file-circle-question" style={{ fontSize: '2.2rem', color: 'var(--text-light)', marginBottom: '10px' }}></i>
                    <p style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-secondary)', margin: '0' }}>
                      {currentLessonQuizzes.length === 0
                        ? 'Bài học này hiện chưa có bài tập riêng. Vui lòng tiếp tục các bài học tiếp theo hoặc vào mục "Luyện Lỗi Sai AI" để củng cố kiến thức!'
                        : 'Không có bài tập nào phù hợp với bộ lọc đã chọn.'}
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {filteredCurrentLessonQuizzes.map((quiz) => {
                      const bestAttempt = getQuizBestAttempt(quiz.id);
                      const scorePct = bestAttempt ? Number(bestAttempt.percentage ?? Math.round((bestAttempt.score / bestAttempt.max_score) * 100)) : null;
                      const isPassed = bestAttempt?.is_passed ?? (scorePct != null && scorePct >= (quiz.passing_score || 70));
                      const isScramble = (quiz.description && quiz.description.includes('[WORD_SCRAMBLE]')) || (quiz.title && quiz.title.includes('[Ghép thẻ]'));

                      return (
                        <div
                          key={quiz.id}
                          style={{
                            padding: '16px 20px',
                            borderRadius: 'var(--radius-md)',
                            backgroundColor: 'var(--bg-card)',
                            border: isScramble ? '2px solid #a7f3d0' : '1px solid var(--border-color)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '14px',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: '220px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: '800',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  backgroundColor: isScramble ? '#d1fae5' : '#ede9fe',
                                  color: isScramble ? '#059669' : '#6d28d9',
                                }}
                              >
                                {isScramble ? '🧩 THỬ THÁCH GHÉP THẺ TỪ' : `📝 CEFR ${quiz.level || 'B1'}`}
                              </span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {quiz.total_questions || 5} câu hỏi · {quiz.time_limit_minutes || 15} phút · Điểm đạt: {quiz.passing_score || 70}%
                              </span>
                            </div>
                            <h5 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 4px' }}>
                              {quiz.title}
                            </h5>
                            {quiz.description && (
                              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
                                {quiz.description.replace('[WORD_SCRAMBLE]', '').trim()}
                              </p>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            {bestAttempt ? (
                              <div style={{ textAlign: 'right' }}>
                                <span
                                  style={{
                                    fontSize: '0.75rem',
                                    fontWeight: '800',
                                    padding: '4px 10px',
                                    borderRadius: 'var(--radius-full)',
                                    backgroundColor: isPassed ? '#dcfce7' : '#fee2e2',
                                    color: isPassed ? '#15803d' : '#b91c1c',
                                    display: 'inline-block',
                                  }}
                                >
                                  {isPassed ? `Đạt (${scorePct}%)` : `Chưa đạt (${scorePct}%)`}
                                </span>
                              </div>
                            ) : (
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: '700',
                                  padding: '4px 10px',
                                  borderRadius: 'var(--radius-full)',
                                  backgroundColor: 'var(--bg-subtle)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                Chưa làm
                              </span>
                            )}

                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => handleOpenQuiz(quiz)}
                              style={{
                                padding: '9px 20px',
                                fontSize: '0.86rem',
                                backgroundColor: isScramble ? '#059669' : (isPassed ? '#0284c7' : '#7c3aed'),
                                fontWeight: '800',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                border: 'none',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                boxShadow: isScramble ? '0 2px 8px rgba(5, 150, 105, 0.25)' : '0 2px 8px rgba(124, 58, 237, 0.25)',
                              }}
                            >
                              <i className={`fa-solid ${isScramble ? 'fa-puzzle-piece' : (bestAttempt ? 'fa-rotate-left' : 'fa-pen-to-square')}`}></i>
                              <span>{isScramble ? (bestAttempt ? 'Luyện lại Ghép thẻ' : 'Vào Ghép thẻ') : (bestAttempt ? 'Làm lại đề thi' : 'Bắt đầu làm bài')}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {activeTab === 'reviews' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-star" style={{ color: '#f59e0b' }}></i>
                      ĐÁNH GIÁ & GÓP Ý CHO KHÓA HỌC
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                      Ý kiến đánh giá thực tế của bạn sẽ giúp giảng viên nâng cao chất lượng bài giảng và hỗ trợ học viên khác lựa chọn.
                    </p>
                  </div>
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

                {/* Score Summary Box */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', alignItems: 'center', padding: '16px 18px', backgroundColor: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '2.6rem', fontWeight: '900', color: 'var(--text-main)', lineHeight: '1' }}>
                      {(Number(courseReviewsData.average_rating) || 5.0).toFixed(1)}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '3px', color: '#f59e0b', fontSize: '0.9rem', margin: '8px 0 4px 0' }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <i
                          key={star}
                          className={
                            (courseReviewsData.average_rating || 5.0) >= star
                              ? 'fa-solid fa-star'
                              : (courseReviewsData.average_rating || 5.0) >= star - 0.5
                              ? 'fa-solid fa-star-half-stroke'
                              : 'fa-regular fa-star'
                          }
                        ></i>
                      ))}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {courseReviewsData.total_reviews} lượt đánh giá
                    </div>
                  </div>

                  {/* Star breakdown bars */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {[5, 4, 3, 2, 1].map((s) => {
                      const count = courseReviewsData.star_breakdown?.[s] || 0;
                      const pct = courseReviewsData.total_reviews > 0 ? Math.round((count / courseReviewsData.total_reviews) * 100) : (s === 5 ? 100 : 0);
                      return (
                        <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          <span style={{ width: '32px', textAlign: 'right', fontWeight: '700' }}>{s} ★</span>
                          <div style={{ flex: 1, height: '7px', backgroundColor: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#f59e0b', borderRadius: '99px' }} />
                          </div>
                          <span style={{ width: '32px', textAlign: 'left', fontWeight: '600' }}>{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Form đánh giá của học viên */}
                <form
                  onSubmit={handleStudentSubmitReview}
                  style={{
                    padding: '18px 20px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--bg-subtle)',
                    border: '1.5px solid #fed7aa',
                    marginBottom: '24px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '0.88rem', fontWeight: '800', color: '#9a3412' }}>
                        {courseReviewsData.user_review ? 'Đánh giá của bạn:' : 'Gửi đánh giá của bạn:'}
                      </span>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setStudentRating(star)}
                            style={{
                              background: 'none',
                              border: 'none',
                              fontSize: '1.5rem',
                              cursor: 'pointer',
                              color: star <= studentRating ? '#f59e0b' : '#cbd5e1',
                              padding: '2px',
                              transition: 'transform 0.1s',
                            }}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                      <span style={{ fontWeight: '800', color: '#ea580c', fontSize: '0.95rem' }}>
                        {studentRating} / 5 sao
                      </span>
                    </div>

                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={isSubmittingReview}
                      style={{ padding: '8px 20px', fontSize: '0.84rem', backgroundColor: '#ea580c', border: 'none' }}
                    >
                      <i className="fa-solid fa-paper-plane" style={{ marginRight: '6px' }}></i>
                      {isSubmittingReview ? 'Đang lưu...' : (courseReviewsData.user_review ? 'Cập nhật nhận xét' : 'Gửi đánh giá')}
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Viết vài dòng chia sẻ về chất lượng bài giảng, độ hữu ích của giáo trình, hoặc góp ý cho thầy cô..."
                    value={studentComment}
                    onChange={(e) => setStudentComment(e.target.value)}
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
                </form>

                {/* Danh sách nhận xét từ các học viên khác */}
                <div>
                  <h5 style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '14px' }}>
                    Tất Cả Đánh Giá Từ Học Viên ({courseReviewsData.reviews?.length || 0}):
                  </h5>

                  {(!courseReviewsData.reviews || courseReviewsData.reviews.length === 0) ? (
                    <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)', fontSize: '0.88rem', backgroundColor: 'var(--bg-subtle)', borderRadius: '8px' }}>
                      <i className="fa-regular fa-comment-dots" style={{ fontSize: '1.8rem', marginBottom: '8px', display: 'block', color: '#94a3b8' }}></i>
                      Khóa học hiện chưa có nhận xét nào. Hãy gửi đánh giá đầu tiên nhé!
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {courseReviewsData.reviews.map((rev) => (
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
                                  fontSize: '0.82rem',
                                }}
                              >
                                {rev.user_name ? rev.user_name.charAt(0).toUpperCase() : 'U'}
                              </div>
                              <span style={{ fontWeight: '700', fontSize: '0.88rem', color: 'var(--text-main)' }}>
                                {rev.user_name || rev.user_email || 'Học viên'}
                              </span>
                            </div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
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
            )}
          </div>
        </div>

        {/* Right Column: Course Curriculum Playlist */}
        <div className="curriculum-sidebar-box">
          <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              MỤC LỤC GIÁO TRÌNH
            </span>
            <h4 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)', margin: '4px 0 8px' }}>
              {courseDetail?.title || 'Khóa học tiếng Anh'}
            </h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ flex: 1, height: '8px', backgroundColor: 'var(--bg-muted)', borderRadius: '9999px', overflow: 'hidden' }}>
                <div style={{ width: `${progressPercent}%`, height: '100%', backgroundColor: '#10b981', transition: 'width 0.3s ease' }}></div>
              </div>
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#059669' }}>
                {completedLessonIds.length}/{allLessons.length} bài ({progressPercent}%)
              </span>
            </div>

            {/* Giảng viên phụ trách khóa học */}
            {courseTeacher && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  marginTop: '12px',
                  paddingTop: '10px',
                  borderTop: '1px dashed var(--border-color)',
                }}
              >
                <img
                  src={courseTeacher.avatar}
                  alt={courseTeacher.name}
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid #0284c7',
                  }}
                  onError={(e) => {
                    e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(courseTeacher.name)}&background=0284c7&color=fff&bold=true`;
                  }}
                />
                <div style={{ minWidth: 0, flex: 1, lineHeight: 1.25 }}>
                  <span style={{ fontSize: '0.66rem', fontWeight: '700', color: '#0284c7', textTransform: 'uppercase', display: 'block' }}>
                    Giảng viên phụ trách
                  </span>
                  <span style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                    {courseTeacher.name}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="curriculum-chapters-scroll">
            {(courseDetail?.chapters || []).map((ch, cIdx) => {
              const isExpanded = expandedChapterIds.includes(ch.id);
              return (
              <div
                key={ch.id || cIdx}
                style={{
                  borderRadius: '8px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-color)',
                  flexShrink: 0,
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <div
                  onClick={() => {
                    setActiveChapter(ch);
                    toggleChapterExpand(ch.id);
                  }}
                  style={{
                    padding: '10px 14px',
                    backgroundColor: activeChapter?.id === ch.id ? '#e0f2fe' : 'var(--bg-subtle)',
                    fontWeight: '800',
                    fontSize: '0.84rem',
                    color: activeChapter?.id === ch.id ? '#0284c7' : 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                  title={isExpanded ? 'Thu gọn chương' : 'Kéo xuống xem nội dung chương'}
                >
                  <span style={{ lineHeight: 1.35, flex: 1 }}>{ch.title}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    <span>{ch.lessons?.length || 0} bài</span>
                    <i className={`fa-solid ${isExpanded ? 'fa-chevron-up' : 'fa-chevron-down'}`} style={{ fontSize: '0.7rem' }}></i>
                  </span>
                </div>

                {isExpanded && (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {(ch.lessons || []).map((les, lIdx) => {
                    const isActive = activeLesson?.id === les.id;
                    const isCompleted = completedLessonIds.includes(les.id);
                    const lessonQList = getLessonQuizzes(les.id);

                    return (
                      <div key={les.id || lIdx}>
                        <div
                          onClick={() => handleSelectLesson(les, ch)}
                          style={{
                            padding: '11px 14px',
                            borderTop: '1px solid var(--border-color)',
                            backgroundColor: isActive ? '#f0f9ff' : 'var(--bg-surface)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            transition: 'background 0.15s ease',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                            <i
                              className={isCompleted ? "fa-solid fa-circle-check" : (isActive ? "fa-regular fa-circle-play" : "fa-regular fa-circle")}
                              style={{ color: isCompleted ? '#059669' : (isActive ? '#0284c7' : 'var(--text-light)'), fontSize: '0.95rem', flexShrink: 0 }}
                            ></i>
                            <span style={{ fontSize: '0.84rem', fontWeight: isActive ? '700' : '500', color: isActive ? '#0284c7' : 'var(--text-main)', lineHeight: 1.35 }}>
                              {les.title}
                            </span>
                          </div>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-light)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                            {les.duration_minutes || 15}m
                          </span>
                        </div>

                        {/* Đề thi trực tiếp gắn với bài học này */}
                        {lessonQList.map((q) => {
                          const attempt = getQuizBestAttempt(q.id);
                          const scorePct = attempt ? Number(attempt.percentage ?? Math.round((attempt.score / attempt.max_score) * 100)) : null;
                          const isPassed = attempt?.is_passed ?? (scorePct != null && scorePct >= (q.passing_score || 70));

                          return (
                            <div
                              key={q.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenQuiz(q);
                              }}
                              style={{
                                padding: '7px 14px 7px 38px',
                                backgroundColor: '#f8fafc',
                                borderTop: '1px dashed var(--border-color)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                fontSize: '0.78rem',
                              }}
                              title={`Làm bài tập: ${q.title}`}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#6d28d9', fontWeight: '600', minWidth: 0, flex: 1, marginRight: '8px' }}>
                                <i className="fa-solid fa-pen-to-square" style={{ flexShrink: 0 }}></i>
                                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  Đề thi: {q.title}
                                </span>
                              </div>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  backgroundColor: attempt ? (isPassed ? '#dcfce7' : '#fee2e2') : '#ede9fe',
                                  color: attempt ? (isPassed ? '#15803d' : '#b91c1c') : '#6d28d9',
                                  fontWeight: '700',
                                  flexShrink: 0,
                                }}
                              >
                                {attempt ? `${scorePct}%` : 'Làm bài'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}

                  {/* Đề kiểm tra đánh giá theo chương */}
                  {getChapterQuizzes(ch.id).map((cq) => {
                    const attempt = getQuizBestAttempt(cq.id);
                    const scorePct = attempt ? Number(attempt.percentage ?? Math.round((attempt.score / attempt.max_score) * 100)) : null;
                    const isPassed = attempt?.is_passed ?? (scorePct != null && scorePct >= (cq.passing_score || 70));

                    return (
                      <div
                        key={cq.id}
                        onClick={() => handleOpenQuiz(cq)}
                        style={{
                          padding: '10px 14px',
                          borderTop: '1px solid var(--border-color)',
                          backgroundColor: '#faf5ff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                          gap: '8px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                          <i className="fa-solid fa-layer-group" style={{ color: '#7c3aed', flexShrink: 0 }}></i>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#6d28d9', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              Kiểm tra chương: {cq.title}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {cq.total_questions || 5} câu · {cq.time_limit_minutes || 15} phút
                            </div>
                          </div>
                        </div>
                        <button
                          className="btn-primary"
                          style={{
                            padding: '4px 10px',
                            fontSize: '0.75rem',
                            backgroundColor: attempt ? (isPassed ? '#059669' : '#0284c7') : '#7c3aed',
                            flexShrink: 0,
                            fontWeight: '700',
                          }}
                        >
                          {attempt ? `${scorePct}% (Làm lại)` : 'Làm bài'}
                        </button>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
              );
            })}

            {/* Đề thi tổng kết toàn khóa học: CHỈ HIỂN THỊ KHI ĐÃ HỌC HẾT CÁC CHƯƠNG VÀ BÀI TẬP */}
            {getGeneralCourseQuizzes().length > 0 && isEligibleForFinalExam && (
              <div style={{ marginTop: '4px', padding: '12px', backgroundColor: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0', flexShrink: 0 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: '800', color: '#166534', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-award"></i>
                  <span>ĐỀ THI TỔNG KẾT KHÓA HỌC</span>
                </div>
                {getGeneralCourseQuizzes().map((gq) => {
                  const attempt = getQuizBestAttempt(gq.id);
                  const scorePct = attempt ? Number(attempt.percentage ?? Math.round((attempt.score / attempt.max_score) * 100)) : null;
                  const isPassed = attempt?.is_passed ?? (scorePct != null && scorePct >= (gq.passing_score || 70));

                  return (
                    <div
                      key={gq.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 10px',
                        backgroundColor: '#ffffff',
                        borderRadius: '6px',
                        border: '1px solid #86efac',
                        marginTop: '6px',
                        gap: '8px',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#14532d', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {gq.title}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          {gq.total_questions || 10} câu · {gq.time_limit_minutes || 30} phút
                        </div>
                      </div>
                      <button
                        className="btn-primary"
                        onClick={() => handleOpenQuiz(gq)}
                        style={{
                          padding: '5px 12px',
                          fontSize: '0.75rem',
                          backgroundColor: '#16a34a',
                          flexShrink: 0,
                          fontWeight: '700',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <i className={`fa-solid ${attempt ? 'fa-rotate-left' : 'fa-play'}`}></i>
                        <span>{attempt ? `${scorePct}% (Thi lại)` : 'Thi ngay'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal 1: Chứng chỉ tốt nghiệp */}
      <CertificateModal
        isOpen={showCertificate}
        onClose={() => setShowCertificate(false)}
        certificate={certificateData}
        user={user}
        course={selectedCourse}
      />

      {/* Modal 2: AI Sinh Đề Ôn Tập (UC_S7) */}
      <StudentProgressQuizModal
        isOpen={showProgressQuizModal}
        onClose={() => setShowProgressQuizModal(false)}
        chapterId={activeChapter?.id || courseDetail?.chapters?.[0]?.id}
        chapterTitle={activeChapter?.title || courseDetail?.chapters?.[0]?.title || 'Chương 1'}
        completedLessons={completedLessonsList}
        activeLesson={activeLesson}
        onStartQuiz={handleStartGeneratedQuiz}
      />

      {/* Modal 3: Làm bài thi trực tiếp trong phòng học */}
      <CourseQuizTakingModal
        quiz={takingQuiz}
        isOpen={Boolean(takingQuiz)}
        onClose={() => setTakingQuiz(null)}
        onAttemptComplete={handleAttemptComplete}
      />

      {/* Modal 4: Tổng hợp danh sách đề thi của khóa học */}
      <CourseQuizzesOverviewModal
        isOpen={showCourseQuizzesOverview}
        onClose={() => setShowCourseQuizzesOverview(false)}
        courseTitle={courseDetail?.title || selectedCourse?.title || 'Khóa học'}
        quizzes={courseQuizzes}
        attempts={studentAttempts}
        onSelectQuiz={handleOpenQuiz}
        isEligibleForFinalExam={isEligibleForFinalExam}
      />

      {/* Modal 5: Thử thách Sắp xếp thẻ từ TL-English (Word Scramble) */}
      {playingScrambleQuiz && (
        <WordScrambleGameModal
          isOpen={Boolean(playingScrambleQuiz)}
          onClose={() => setPlayingScrambleQuiz(null)}
          quiz={playingScrambleQuiz}
          lessonTitle={activeLesson?.title || 'Bài học'}
          onComplete={(scorePct) => {
            if (courseDetail?.id) {
              fetchCourseQuizzes(courseDetail.id);
            }
          }}
        />
      )}
    </div>
  );
}
