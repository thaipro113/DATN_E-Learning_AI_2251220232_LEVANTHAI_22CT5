import React, { useState, useEffect } from 'react';
import logoImg from './assets/Logo_TL_English.png';
import Header from './components/Header';
import HeroBanner from './components/HeroBanner';
import StudentBentoDashboard from './components/StudentBentoDashboard';
import RecommendedCoursesSection from './components/RecommendedCoursesSection';
import ContinueLearningSection from './components/ContinueLearningSection';
import CourseCatalogView from './components/CourseCatalogView';
import MyLearningView from './components/MyLearningView';
import QuizExamView from './components/QuizExamView';
import AdaptivePathView from './components/AdaptivePathView';
import AISpeakingPracticeView from './components/AISpeakingPracticeView';
import SkillGapsView from './components/SkillGapsView';
import TeacherDashboardView from './components/TeacherDashboardView';
import TeacherQuizManagerView from './components/TeacherQuizManagerView';
import FloatingAITutor from './components/FloatingAITutor';
import QuizImportModal from './components/QuizImportModal';
import MobileBottomNav from './components/MobileBottomNav';
import AuthModal from './components/AuthModal';
import UserProfileModal from './components/UserProfileModal';
import AuthPageView from './components/AuthPageView';
import UserProfileView from './components/UserProfileView';
import CertificateVerifyView from './components/CertificateVerifyView';
import GuestUdemyHomeView from './components/GuestUdemyHomeView';
import CourseDetailModal from './components/CourseDetailModal';
import CourseDetailFullView from './components/CourseDetailFullView';
import PaymentCheckoutModal from './components/PaymentCheckoutModal';
import AdminDashboardView from './components/AdminDashboardView';
import CourseReviewerDashboardView from './components/CourseReviewerDashboardView';
import FlashcardStudyView from './components/FlashcardStudyView';
import TeacherFlashcardManager from './components/TeacherFlashcardManager';
import AICommunicationView from './components/AICommunicationView';
import AIRoadmapView from './components/AIRoadmapView';
import ErrorBoundary from './components/ErrorBoundary';
import { recordStudyActivity } from './utils/streakCalculator';
import { syncFlashcardsFromDatabase } from './utils/flashcardStorage';
import Footer from './components/Footer';
import FloatingContactWidget from './components/FloatingContactWidget';
import { cleanCourseTitle } from './utils/media';
import { authAPI, recommendationAPI, courseAPI, learningAPI, assessmentAPI, aiAPI } from './services/api';

export default function App() {
  // Phân tích URL hash (hỗ trợ cả các tab chính và đường dẫn trực tiếp #/courses/:slug)
  const parseHash = () => {
    const rawHash = window.location.hash.replace('#/', '').replace('#', '');
    if (rawHash.startsWith('courses/') || rawHash.startsWith('course/')) {
      const slug = rawHash.replace(/^(courses|course)\//, '');
      return { tab: 'course_detail', slug };
    }
    const validTabs = [
      'dashboard', 'courses', 'learning', 'quizzes', 'speaking', 'ai_speaking', 'path', 'skills', 
      'flashcards', 'ai_coach', 'ai_roadmap', 'roadmap', 'teacher_dashboard', 'teacher_quizzes', 'admin_dashboard', 
      'reviewer_dashboard', 'cert_verify', 'login', 'register', 'profile'
    ];
    return { tab: validTabs.includes(rawHash) ? rawHash : 'dashboard', slug: null };
  };

  const initialRoute = parseHash();
  const [currentTab, setCurrentTab] = useState(() => {
    const savedUser = localStorage.getItem('user_info');
    if (savedUser) {
      try {
        const u = JSON.parse(savedUser);
        if (u.role === 'ADMIN' && (initialRoute.tab === 'dashboard' || !initialRoute.tab)) {
          return 'admin_dashboard';
        }
        if (u.role === 'REVIEWER' && (initialRoute.tab === 'dashboard' || !initialRoute.tab)) {
          return 'reviewer_dashboard';
        }
      } catch (e) {}
    }
    return initialRoute.tab;
  });
  const [courseSlug, setCourseSlug] = useState(initialRoute.slug);
  const [isQuizImportOpen, setIsQuizImportOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  // Khóa học đang chọn để học trong MyLearningView
  const [selectedCourseToLearn, setSelectedCourseToLearn] = useState(null);

  // Khóa học đang thanh toán (Paid courses)
  const [checkoutCourse, setCheckoutCourse] = useState(null);

  // Khóa học đang chờ ghi danh sau khi đăng nhập
  const [pendingEnrollCourse, setPendingEnrollCourse] = useState(null);

  // Modal Chi tiết khóa học
  const [selectedCourseForDetail, setSelectedCourseForDetail] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isAICoachOpen, setIsAICoachOpen] = useState(false);
  const [selectedFlashcardDeckId, setSelectedFlashcardDeckId] = useState(null);

  // Trạng thái Đăng nhập từ localStorage Token
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return Boolean(localStorage.getItem('access_token'));
  });

  // User Profile
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('user_info');
    if (savedUser) {
      try {
        return JSON.parse(savedUser);
      } catch (e) {}
    }
    return {
      full_name: 'Lê Văn Thái',
      email: 'thaipro1132004@gmail.com',
      role: 'STUDENT',
      level: 'B1',
    };
  });

  // Tự động kiểm tra và đồng bộ Profile từ CSDL mỗi khi F5 / mở lại trang
  useEffect(() => {
    const syncUserProfileOnLoad = async () => {
      const token = localStorage.getItem('access_token');
      if (token && !token.startsWith('demo_token')) {
        try {
          const res = await authAPI.getProfile();
          const liveUser = res.data?.data || res.data;
          if (liveUser) {
            setUser(liveUser);
            setIsLoggedIn(true);
            localStorage.setItem('user_info', JSON.stringify(liveUser));
            if (liveUser.role === 'ADMIN' && (window.location.hash === '#/dashboard' || window.location.hash === '#dashboard' || !window.location.hash)) {
              setCurrentTab('admin_dashboard');
            }
            if (liveUser.role === 'REVIEWER' && (window.location.hash === '#/dashboard' || window.location.hash === '#dashboard' || !window.location.hash)) {
              setCurrentTab('reviewer_dashboard');
            }
          }
        } catch (err) {
          if (err.response?.status === 401) {
            handleLogout();
          }
        }
      } else if (token) {
        setIsLoggedIn(true);
      } else {
        setIsLoggedIn(false);
      }
    };

    syncUserProfileOnLoad();
    syncFlashcardsFromDatabase();
  }, []);

  // Dữ liệu SỐNG từ Database PostgreSQL
  const [learningPath, setLearningPath] = useState(null);
  const [skillGaps, setSkillGaps] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [courses, setCourses] = useState([]);
  const [myCourses, setMyCourses] = useState([]);
  const [myAttempts, setMyAttempts] = useState([]);
  const [studentMistakes, setStudentMistakes] = useState({ total_mistakes: 0, weak_topics: [], mistakes: [] });
  const [aiSessions, setAiSessions] = useState([]);

  // Đồng bộ Hash URL và ngắt phát âm Speech Synthesis khi tab thay đổi
  useEffect(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (currentTab === 'course_detail' && courseSlug) {
      window.location.hash = `#/courses/${courseSlug}`;
    } else {
      window.location.hash = `#/${currentTab}`;
    }
  }, [currentTab, courseSlug]);

  useEffect(() => {
    const handleHashChange = () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      const { tab, slug } = parseHash();
      setCurrentTab(tab);
      setCourseSlug(slug);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Fetch toàn bộ dữ liệu thật từ Backend API
  const fetchAllLiveData = async () => {
    try {
      const [pathRes, gapsRes, recsRes, coursesRes, myCoursesRes, attemptsRes, mistakesRes, aiRes] = await Promise.allSettled([
        recommendationAPI.getMyLearningPath(),
        recommendationAPI.getSkillGaps(),
        recommendationAPI.getRecommendedCourses(),
        courseAPI.getCourses({ page_size: 100 }),
        learningAPI.getMyCourses(),
        assessmentAPI.getMyAttempts(),
        recommendationAPI.getStudentMistakes(),
        aiAPI.getSessions(),
      ]);

      if (pathRes.status === 'fulfilled' && pathRes.value.data?.data) {
        setLearningPath(pathRes.value.data.data);
      }
      if (gapsRes.status === 'fulfilled' && gapsRes.value.data?.data) {
        setSkillGaps(gapsRes.value.data.data);
      }
      if (recsRes.status === 'fulfilled' && recsRes.value.data?.data) {
        setRecommendations(recsRes.value.data.data);
      }
      if (coursesRes.status === 'fulfilled' && coursesRes.value.data) {
        const resList = coursesRes.value.data.results || coursesRes.value.data.data?.results || coursesRes.value.data.data || coursesRes.value.data;
        if (Array.isArray(resList)) {
          setCourses(resList);
        }
      }
      if (myCoursesRes.status === 'fulfilled' && myCoursesRes.value.data) {
        const myList =
          myCoursesRes.value.data.results ||
          myCoursesRes.value.data.data?.results ||
          myCoursesRes.value.data.data ||
          myCoursesRes.value.data;
        if (Array.isArray(myList)) {
          setMyCourses(myList);
        }
      }
      if (attemptsRes.status === 'fulfilled' && attemptsRes.value.data?.data) {
        setMyAttempts(attemptsRes.value.data.data);
      }
      if (mistakesRes.status === 'fulfilled' && mistakesRes.value.data) {
        const mData = mistakesRes.value.data.data || mistakesRes.value.data;
        setStudentMistakes(mData);
      }
      if (aiRes.status === 'fulfilled' && aiRes.value.data) {
        const aList = aiRes.value.data.results || aiRes.value.data.data?.results || aiRes.value.data.data || aiRes.value.data;
        if (Array.isArray(aList)) {
          setAiSessions(aList);
        }
      }
    } catch (e) {
      console.log('API loaded with fallback state.');
    }
  };

  useEffect(() => {
    fetchAllLiveData();
  }, [isLoggedIn, user?.level]);

  // Xử lý Ghi danh / Mua khóa học
  const handleEnrollCourse = async (course) => {
    if (!isLoggedIn) {
      setPendingEnrollCourse(course);
      setIsAuthModalOpen(true);
      return;
    }

    // Nếu khóa học có phí -> Mở Checkout modal
    const isFree = course.is_free || Number(course.price) === 0;
    if (!isFree) {
      setCheckoutCourse(course);
      return;
    }

    // Khóa học miễn phí -> Ghi danh và vào học ngay lập tức
    try {
      await learningAPI.enrollCourse(course.id);
    } catch (e) {}

    setSelectedCourseToLearn(course);
    setCurrentTab('learning');
    fetchAllLiveData();
  };

  // Xử lý Thanh toán thành công cho khóa học có phí
  const handlePaymentSuccess = async (course) => {
    try {
      await learningAPI.enrollCourse(course.id);
    } catch (e) {}

    setSelectedCourseToLearn(course);
    setCurrentTab('learning');
    fetchAllLiveData();
  };

  // Chuyển thẳng vào phòng học của khóa học đó
  const handleNavigateToLearning = (course) => {
    setSelectedCourseToLearn(course);
    setCurrentTab('learning');
  };

  // Xử lý Đăng nhập thành công
  const handleLoginSuccess = async (loggedInUser) => {
    setIsLoggedIn(true);
    setUser(loggedInUser);
    localStorage.setItem('user_info', JSON.stringify(loggedInUser));

    // Nếu trước đó người dùng bấm Ghi danh khi chưa đăng nhập
    if (pendingEnrollCourse) {
      const courseToEnroll = pendingEnrollCourse;
      setPendingEnrollCourse(null);

      const isFree = courseToEnroll.is_free || Number(courseToEnroll.price) === 0;
      if (!isFree) {
        setCheckoutCourse(courseToEnroll);
      } else {
        try {
          await learningAPI.enrollCourse(courseToEnroll.id);
        } catch (e) {}
        setSelectedCourseToLearn(courseToEnroll);
        setCurrentTab('learning');
      }
    } else {
      if (loggedInUser.role === 'ADMIN') {
        setCurrentTab('admin_dashboard');
      } else if (loggedInUser.role === 'TEACHER') {
        setCurrentTab('teacher_dashboard');
      } else if (loggedInUser.role === 'REVIEWER') {
        setCurrentTab('reviewer_dashboard');
      } else {
        setCurrentTab('dashboard');
      }
    }
    fetchAllLiveData();
  };

  // Xử lý Đăng xuất
  const handleLogout = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsLoggedIn(false);
    setUser(null);
    setMyCourses([]);
    setMyAttempts([]);
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user_info');
    setCurrentTab('dashboard');
  };

  // Chuyển đổi vai trò
  const handleSwitchRole = (newRole) => {
    const updatedUser = { ...user, role: newRole };
    setUser(updatedUser);
    localStorage.setItem('user_info', JSON.stringify(updatedUser));

    if (newRole === 'ADMIN') {
      setCurrentTab('admin_dashboard');
    } else if (newRole === 'TEACHER') {
      setCurrentTab('teacher_dashboard');
    } else {
      setCurrentTab('dashboard');
    }
  };

  const handleSelectTab = (tab) => {
    if (!isLoggedIn && (tab === 'learning' || tab === 'path' || tab === 'skills' || tab === 'speaking' || tab === 'ai_speaking')) {
      setIsAuthModalOpen(true);
      return;
    }
    const targetTab = (user?.role === 'ADMIN' && tab === 'dashboard') 
      ? 'admin_dashboard' 
      : (user?.role === 'REVIEWER' && tab === 'dashboard')
      ? 'reviewer_dashboard'
      : tab;
    setCurrentTab(targetTab);
    setIsMobileDrawerOpen(false);
  };

  // Ghi nhận phiên học tập tích cực (dành cho Streak Chú Chim Mascot & Hồ sơ học viên)
  const handleRecordStudySession = (activityType = 'flashcard') => {
    recordStudyActivity(user?.id || user?.email, activityType);
  };

  const handleOpenCourseDetail = (course) => {
    setSelectedCourseForDetail(course);
    setIsDetailModalOpen(true);
  };

  // Tên hiển thị của Tab cho Breadcrumbs
  const tabNames = {
    dashboard: 'Tổng quan',
    courses: 'Danh mục Khóa học',
    learning: 'Đang học',
    quizzes: 'Luyện Đề Thi',
    speaking: 'Phòng Luyện Phát Âm',
    ai_speaking: 'Phòng Luyện Phát Âm',
    path: 'Phòng Luyện Phát Âm',
    skills: 'Phòng Luyện Phát Âm',
    ai_roadmap: 'Lộ Trình Cá Nhân Hóa AI',
    roadmap: 'Lộ Trình Cá Nhân Hóa AI',
    flashcards: 'Flashcards Từ Vựng',
    ai_coach: 'Phòng Luyện Giao Tiếp AI',
    teacher_dashboard: 'Studio Giảng dạy',
    teacher_quizzes: 'Quản lý Đề thi',
    admin_dashboard: 'Quản trị Hệ thống',
    reviewer_dashboard: 'Cổng Thẩm Định Khóa Học',
    cert_verify: 'Tra cứu Chứng chỉ số',
    login: 'Đăng nhập',
    register: 'Đăng ký tài khoản',
    profile: 'Hồ sơ cá nhân',
  };

  // Tự động chuyển hướng nếu vào #/login hoặc #/register khi ĐÃ ĐĂNG NHẬP
  useEffect(() => {
    if (isLoggedIn && (currentTab === 'login' || currentTab === 'register')) {
      handleSelectTab(user?.role === 'TEACHER' ? 'teacher_dashboard' : user?.role === 'ADMIN' ? 'admin_dashboard' : user?.role === 'REVIEWER' ? 'reviewer_dashboard' : 'dashboard');
    }
  }, [isLoggedIn, currentTab, user?.role]);

  // Tự động chuyển hướng đến #/login nếu vào #/profile hoặc #/cert_verify khi CHƯA ĐĂNG NHẬP
  useEffect(() => {
    if (!isLoggedIn && (currentTab === 'profile' || currentTab === 'cert_verify')) {
      handleSelectTab('login');
    }
  }, [isLoggedIn, currentTab]);

  return (
    <div className="app-container">
      {/* 1. Header Navigation Bar */}
      <Header
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onOpenQuizImport={() => {
          setIsQuizImportOpen(true);
          setIsMobileDrawerOpen(false);
        }}
        onOpenAICoach={() => setIsAICoachOpen(true)}
        onOpenProfileModal={() => handleSelectTab('profile')}
        onToggleMobileDrawer={() => setIsMobileDrawerOpen(!isMobileDrawerOpen)}
        user={user}
        isLoggedIn={isLoggedIn}
        onSwitchRole={handleSwitchRole}
        onOpenAuthModal={(mode = 'login') => handleSelectTab(mode === 'register' ? 'register' : 'login')}
        onLogout={handleLogout}
        myCourses={myCourses}
        myAttempts={myAttempts}
      />

      {/* Mobile Drawer Menu */}
      <div
        className={`mobile-drawer-overlay ${isMobileDrawerOpen ? 'open' : ''}`}
        onClick={() => setIsMobileDrawerOpen(false)}
      />

      <div className={`mobile-drawer ${isMobileDrawerOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, overflowY: 'auto' }}>
          {/* Drawer Top Header with Logo */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img
                src={logoImg}
                alt="TL-ENGLISH Logo"
                style={{
                  height: '38px',
                  width: 'auto',
                  objectFit: 'contain',
                  borderRadius: '6px',
                }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
                <span style={{ fontSize: '1.05rem', fontWeight: '900', color: '#0f172a', letterSpacing: '-0.02em' }}>
                  TL-<span style={{ color: '#0284c7' }}>ENGLISH</span>
                </span>
                <span style={{ fontSize: '0.58rem', fontWeight: '800', color: '#64748b', letterSpacing: '0.5px' }}>
                  LEARN SMARTER
                </span>
              </div>
            </div>

            <button
              onClick={() => setIsMobileDrawerOpen(false)}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: 'none',
                background: '#f1f5f9',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: '1rem',
              }}
              title="Đóng menu"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>

          {/* User Profile Card inside Drawer (if logged in) */}
          {isLoggedIn && user && (
            <div
              style={{
                background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid #bae6fd',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  backgroundColor: '#0284c7',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: '800',
                  fontSize: '1rem',
                  overflow: 'hidden',
                  flexShrink: 0,
                  boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)',
                }}
              >
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  user.full_name ? user.full_name.charAt(0).toUpperCase() : 'U'
                )}
              </div>
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontWeight: '800', fontSize: '0.92rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.full_name}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: '800',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      backgroundColor: user.role === 'ADMIN' ? '#fee2e2' : user.role === 'TEACHER' ? '#e0f2fe' : user.role === 'REVIEWER' ? '#fef3c7' : '#ecfdf5',
                      color: user.role === 'ADMIN' ? '#b91c1c' : user.role === 'TEACHER' ? '#0369a1' : user.role === 'REVIEWER' ? '#b45309' : '#047857',
                    }}
                  >
                    {user.role === 'ADMIN' ? 'QUẢN TRỊ VIÊN' : user.role === 'TEACHER' ? 'GIẢNG VIÊN' : user.role === 'REVIEWER' ? 'THẨM ĐỊNH VIÊN' : 'HỌC VIÊN'}
                  </span>
                  {user.level && (
                    <span style={{ fontSize: '0.66rem', fontWeight: '700', color: '#0284c7' }}>
                      · {user.level}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Categorized Mobile Navigation Links */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', paddingLeft: '6px', marginTop: '4px' }}>
              Danh mục điều hướng
            </div>

            {/* Dành cho HỌC VIÊN hoặc KHÁCH CHƯA ĐĂNG NHẬP */}
            {(!isLoggedIn || user.role === 'STUDENT') && (
              <>
                <button
                  className={`nav-link ${currentTab === 'dashboard' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('dashboard')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-house" style={{ width: '18px', textAlign: 'center', color: currentTab === 'dashboard' ? '#0284c7' : '#64748b' }}></i>
                  <span>Tổng quan</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'courses' || currentTab === 'course_detail' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('courses')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-book-open" style={{ width: '18px', textAlign: 'center', color: (currentTab === 'courses' || currentTab === 'course_detail') ? '#0284c7' : '#64748b' }}></i>
                  <span>Khóa học</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'ai_roadmap' || currentTab === 'roadmap' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('ai_roadmap')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-route" style={{ width: '18px', textAlign: 'center', color: (currentTab === 'ai_roadmap' || currentTab === 'roadmap') ? '#0284c7' : '#64748b' }}></i>
                  <span>Lộ trình AI</span>
                </button>

                {isLoggedIn && (
                  <>
                    {myCourses.length > 0 && (
                      <button
                        className={`nav-link ${currentTab === 'learning' ? 'active' : ''}`}
                        onClick={() => handleSelectTab('learning')}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                      >
                        <i className="fa-solid fa-circle-play" style={{ width: '18px', textAlign: 'center', color: currentTab === 'learning' ? '#0284c7' : '#64748b' }}></i>
                        <span>Đang học ({myCourses.length})</span>
                      </button>
                    )}

                    <button
                      className={`nav-link ${currentTab === 'quizzes' ? 'active' : ''}`}
                      onClick={() => handleSelectTab('quizzes')}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                    >
                      <i className="fa-solid fa-file-signature" style={{ width: '18px', textAlign: 'center', color: currentTab === 'quizzes' ? '#0284c7' : '#64748b' }}></i>
                      <span>Luyện đề thi</span>
                    </button>

                    <button
                      className={`nav-link ${currentTab === 'speaking' || currentTab === 'ai_speaking' || currentTab === 'path' || currentTab === 'skills' ? 'active' : ''}`}
                      onClick={() => handleSelectTab('speaking')}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                    >
                      <i className="fa-solid fa-microphone-lines" style={{ width: '18px', textAlign: 'center', color: '#0284c7' }}></i>
                      <span>Luyện phát âm</span>
                    </button>

                    <button
                      className={`nav-link ${currentTab === 'flashcards' ? 'active' : ''}`}
                      onClick={() => handleSelectTab('flashcards')}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                    >
                      <i className="fa-solid fa-layer-group" style={{ width: '18px', textAlign: 'center', color: currentTab === 'flashcards' ? '#0284c7' : '#64748b' }}></i>
                      <span>Flashcards Từ Vựng</span>
                    </button>

                    <button
                      className={`nav-link ${currentTab === 'ai_coach' ? 'active' : ''}`}
                      onClick={() => handleSelectTab('ai_coach')}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                    >
                      <i className="fa-solid fa-comments" style={{ width: '18px', textAlign: 'center', color: currentTab === 'ai_coach' ? '#0284c7' : '#64748b' }}></i>
                      <span>Giao tiếp AI Coach</span>
                    </button>
                  </>
                )}
              </>
            )}

            {/* Dành cho GIẢNG VIÊN (TEACHER) */}
            {isLoggedIn && user.role === 'TEACHER' && (
              <>
                <button
                  className={`nav-link ${currentTab === 'teacher_dashboard' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('teacher_dashboard')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-chalkboard-user" style={{ width: '18px', textAlign: 'center', color: currentTab === 'teacher_dashboard' ? '#0284c7' : '#64748b' }}></i>
                  <span>Studio Giảng dạy</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'teacher_quizzes' || currentTab === 'quizzes' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('teacher_quizzes')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-file-circle-check" style={{ width: '18px', textAlign: 'center', color: currentTab === 'teacher_quizzes' ? '#0284c7' : '#64748b' }}></i>
                  <span>Quản lý Đề thi</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'flashcards' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('flashcards')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-layer-group" style={{ width: '18px', textAlign: 'center', color: currentTab === 'flashcards' ? '#0284c7' : '#64748b' }}></i>
                  <span>Flashcards Từ Vựng</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'courses' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('courses')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-book-open" style={{ width: '18px', textAlign: 'center', color: currentTab === 'courses' ? '#0284c7' : '#64748b' }}></i>
                  <span>Danh mục Khóa học</span>
                </button>
              </>
            )}

            {/* Dành cho QUẢN TRỊ VIÊN (ADMIN) */}
            {isLoggedIn && user.role === 'ADMIN' && (
              <>
                <button
                  className={`nav-link ${currentTab === 'admin_dashboard' || currentTab === 'dashboard' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('admin_dashboard')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-screwdriver-wrench" style={{ width: '18px', textAlign: 'center', color: currentTab === 'admin_dashboard' ? '#0284c7' : '#64748b' }}></i>
                  <span>Bảng Quản Trị Hệ Thống</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'speaking' || currentTab === 'ai_speaking' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('speaking')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-microphone-lines" style={{ width: '18px', textAlign: 'center', color: currentTab === 'speaking' ? '#0284c7' : '#64748b' }}></i>
                  <span>Luyện phát âm</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'courses' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('courses')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-book-open" style={{ width: '18px', textAlign: 'center', color: currentTab === 'courses' ? '#0284c7' : '#64748b' }}></i>
                  <span>Khóa học</span>
                </button>
              </>
            )}

            {/* Dành cho THẨM ĐỊNH VIÊN (REVIEWER) */}
            {isLoggedIn && user.role === 'REVIEWER' && (
              <>
                <button
                  className={`nav-link ${currentTab === 'reviewer_dashboard' || currentTab === 'dashboard' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('reviewer_dashboard')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-shield-halved" style={{ width: '18px', textAlign: 'center', color: currentTab === 'reviewer_dashboard' ? '#0284c7' : '#64748b' }}></i>
                  <span>Không gian Thẩm định</span>
                </button>

                <button
                  className={`nav-link ${currentTab === 'courses' ? 'active' : ''}`}
                  onClick={() => handleSelectTab('courses')}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderRadius: '10px', textAlign: 'left', width: '100%' }}
                >
                  <i className="fa-solid fa-book-open" style={{ width: '18px', textAlign: 'center', color: currentTab === 'courses' ? '#0284c7' : '#64748b' }}></i>
                  <span>Khóa học</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Drawer Bottom Login / Logout Actions */}
        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px', marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {!isLoggedIn ? (
            <>
              <button
                onClick={() => {
                  handleSelectTab('login');
                  setIsMobileDrawerOpen(false);
                }}
                className="btn-primary"
                style={{ width: '100%', justifyContent: 'center', fontSize: '0.88rem', padding: '9px 16px' }}
              >
                <i className="fa-solid fa-right-to-bracket"></i>
                <span>Đăng nhập</span>
              </button>
              <button
                onClick={() => {
                  handleSelectTab('register');
                  setIsMobileDrawerOpen(false);
                }}
                className="btn-outline"
                style={{ width: '100%', justifyContent: 'center', fontSize: '0.88rem', padding: '9px 16px' }}
              >
                <i className="fa-solid fa-user-plus"></i>
                <span>Đăng ký tài khoản</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  handleSelectTab('profile');
                  setIsMobileDrawerOpen(false);
                }}
                className="btn-outline"
                style={{ width: '100%', justifyContent: 'center', fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 14px' }}
              >
                <i className="fa-regular fa-user"></i>
                <span>Hồ sơ cá nhân & Cài đặt</span>
              </button>
              <button
                onClick={() => {
                  handleLogout();
                  setIsMobileDrawerOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: '1px solid #fecaca',
                  backgroundColor: '#fef2f2',
                  color: '#dc2626',
                  fontSize: '0.86rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                <i className="fa-solid fa-arrow-right-from-bracket"></i>
                <span>Đăng xuất</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. Main Content Area */}
      <main className={`main-content ${currentTab === 'admin_dashboard' || currentTab === 'reviewer_dashboard' || (user?.role === 'ADMIN' && currentTab === 'dashboard') || (user?.role === 'REVIEWER' && (currentTab === 'dashboard' || currentTab === 'flashcards' || currentTab === 'reviewer_dashboard')) ? 'full-width-admin' : ''}`}>
        <ErrorBoundary>
        {/* Breadcrumb Bar with Back Button when in Subviews */}
        {currentTab !== 'dashboard' && currentTab !== 'teacher_dashboard' && currentTab !== 'admin_dashboard' && currentTab !== 'reviewer_dashboard' && currentTab !== 'course_detail' && currentTab !== 'login' && currentTab !== 'register' && currentTab !== 'profile' && !(user?.role === 'ADMIN' && currentTab === 'dashboard') && !(user?.role === 'REVIEWER' && (currentTab === 'dashboard' || currentTab === 'flashcards' || currentTab === 'reviewer_dashboard')) && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            {/* Nút Quay lại thông minh theo ngữ cảnh */}
            {currentTab === 'learning' ? (
              <button
                onClick={() => handleSelectTab('courses')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  color: '#0284c7',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <i className="fa-solid fa-arrow-left"></i>
                <span>Quay lại Khóa học</span>
              </button>
            ) : currentTab === 'teacher_quizzes' ? (
              <button
                onClick={() => handleSelectTab('teacher_dashboard')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  color: '#0284c7',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <i className="fa-solid fa-arrow-left"></i>
                <span>Quay lại Studio Giảng dạy</span>
              </button>
            ) : (
              <button
                onClick={() => handleSelectTab(user?.role === 'TEACHER' ? 'teacher_dashboard' : 'dashboard')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  color: '#0284c7',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <i className="fa-solid fa-arrow-left"></i>
                <span>Quay lại {user?.role === 'TEACHER' ? 'Studio Giảng dạy' : 'Tổng quan'}</span>
              </button>
            )}

            {/* Breadcrumb theo phân cấp logic */}
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <span
                style={{ cursor: 'pointer', color: '#0284c7', fontWeight: '600' }}
                onClick={() => handleSelectTab(user?.role === 'TEACHER' ? 'teacher_dashboard' : 'dashboard')}
              >
                Trang chủ
              </span>
              {' / '}
              {currentTab === 'learning' ? (
                <>
                  <span
                    style={{ cursor: 'pointer', color: '#0284c7', fontWeight: '600' }}
                    onClick={() => handleSelectTab('courses')}
                  >
                    Khóa học
                  </span>
                  {' / '}
                  <strong style={{ color: 'var(--text-main)' }}>
                    {selectedCourseToLearn?.title ? cleanCourseTitle(selectedCourseToLearn.title) : 'Phòng học trực tuyến'}
                  </strong>
                </>
              ) : currentTab === 'teacher_quizzes' ? (
                <>
                  <span
                    style={{ cursor: 'pointer', color: '#0284c7', fontWeight: '600' }}
                    onClick={() => handleSelectTab('teacher_dashboard')}
                  >
                    Studio Giảng dạy
                  </span>
                  {' / '}
                  <strong style={{ color: 'var(--text-main)' }}>Quản lý Đề thi</strong>
                </>
              ) : (
                <strong style={{ color: 'var(--text-main)' }}>{tabNames[currentTab] || currentTab}</strong>
              )}
            </div>
          </div>
        )}

        {/* ==================== DEDICATED AUTH PAGE (LOGIN & REGISTER #/login, #/register) ==================== */}
        {(currentTab === 'login' || currentTab === 'register') && (
          <AuthPageView
            initialMode={currentTab}
            onLoginSuccess={handleLoginSuccess}
            onNavigate={handleSelectTab}
          />
        )}

        {/* ==================== DEDICATED USER PROFILE VIEW (#/profile) ==================== */}
        {currentTab === 'profile' && (
          <UserProfileView
            user={user}
            onUpdateUserSuccess={(updated) => {
              setUser(updated);
              fetchAllLiveData();
            }}
            onNavigate={handleSelectTab}
            myCourses={myCourses}
            myAttempts={myAttempts}
            skillGaps={skillGaps}
          />
        )}

        {/* ==================== DIRECT COURSE DETAIL ROUTE (/#/courses/:slug) ==================== */}
        {currentTab === 'course_detail' && (
          <CourseDetailFullView
            slug={courseSlug}
            myCourses={myCourses}
            onEnroll={handleEnrollCourse}
            onNavigateToLearning={handleNavigateToLearning}
            onBack={() => {
              setCurrentTab('courses');
              window.location.hash = '#/courses';
            }}
          />
        )}

        {/* ==================== AI PERSONALIZED MULTI-STAGE ROADMAP (ALL ROLES & GUESTS) ==================== */}
        {(currentTab === 'ai_roadmap' || currentTab === 'roadmap') && (
          <AIRoadmapView
            user={user}
            isLoggedIn={isLoggedIn}
            myCourses={myCourses}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
            onNavigateToCourses={() => handleSelectTab('courses')}
            onNavigateToLearning={handleNavigateToLearning}
            onSelectCourse={handleOpenCourseDetail}
            onEnroll={handleEnrollCourse}
          />
        )}

        {/* ==================== A. PUBLIC / STUDENT / GUEST VIEWS ==================== */}
        {currentTab === 'cert_verify' && (
          <CertificateVerifyView onBackToDashboard={() => handleSelectTab(user?.role === 'TEACHER' ? 'teacher_dashboard' : 'dashboard')} />
        )}

        {(!isLoggedIn || user?.role === 'STUDENT') && currentTab !== 'course_detail' && !['login', 'register', 'profile'].includes(currentTab) && (
          <>
            {currentTab === 'dashboard' && (
              <>
                {!isLoggedIn ? (
                  /* 1. GIAO DIỆN CHƯA ĐĂNG NHẬP: UDEMY-STYLE LANDING PAGE */
                  <GuestUdemyHomeView
                    courses={courses}
                    onExploreClick={() => setCurrentTab('courses')}
                    onOpenAuthModal={() => setIsAuthModalOpen(true)}
                    onSelectCourse={handleOpenCourseDetail}
                    onNavigateToAIRoadmap={() => handleSelectTab('ai_roadmap')}
                  />
                ) : (
                  /* 2. GIAO DIỆN ĐÃ ĐĂNG NHẬP: PERSONALIZED STUDENT DASHBOARD */
                  <>
                    <HeroBanner user={user} onExploreClick={() => setCurrentTab('courses')} />
                    <StudentBentoDashboard
                      user={user}
                      learningPath={learningPath}
                      skillGaps={skillGaps}
                      myCourses={myCourses}
                      myAttempts={myAttempts}
                      studentMistakes={studentMistakes}
                      aiSessions={aiSessions}
                      onSelectTab={handleSelectTab}
                      onNavigateToLearning={handleNavigateToLearning}
                    />
                    {myCourses.length > 0 && (
                      <ContinueLearningSection
                        myCourses={myCourses}
                        onNavigateToLearning={handleNavigateToLearning}
                        onViewAll={() => setCurrentTab('learning')}
                      />
                    )}
                    <RecommendedCoursesSection
                      courses={courses}
                      recommendations={recommendations}
                      myCourses={myCourses}
                      onEnroll={handleEnrollCourse}
                      onSelectCourse={handleOpenCourseDetail}
                      onNavigateToLearning={handleNavigateToLearning}
                    />
                  </>
                )}
              </>
            )}

            {currentTab === 'courses' && (
              <CourseCatalogView
                courses={courses}
                myCourses={myCourses}
                onEnroll={handleEnrollCourse}
                onNavigateToLearning={handleNavigateToLearning}
                user={user}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {currentTab === 'learning' && (
              <MyLearningView
                user={user}
                currentCourse={selectedCourseToLearn}
                onSelectCourseToLearn={(c) => setSelectedCourseToLearn(c)}
                onNavigateToFlashcards={(deckId) => {
                  setSelectedFlashcardDeckId(deckId);
                  handleSelectTab('flashcards');
                }}
              />
            )}

            {currentTab === 'quizzes' && (
              <QuizExamView
                user={user}
                myCourses={myCourses}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {currentTab === 'flashcards' && (
              <FlashcardStudyView
                user={user}
                myCourses={myCourses}
                initialDeckId={selectedFlashcardDeckId}
                onRecordStudySession={handleRecordStudySession}
                onNavigateToCourse={() => {
                  handleSelectTab('courses');
                }}
              />
            )}

            {(currentTab === 'speaking' || currentTab === 'ai_speaking' || currentTab === 'path' || currentTab === 'skills') && (
              <AISpeakingPracticeView
                user={user}
                myCourses={myCourses}
                myAttempts={myAttempts}
                onNavigateToCourses={() => handleSelectTab('courses')}
                onNavigateToAICoach={() => handleSelectTab('ai_coach')}
              />
            )}

            {currentTab === 'ai_coach' && (
              <AICommunicationView
                user={user}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}
          </>
        )}

        {/* ==================== B. TEACHER VIEWS ==================== */}
        {isLoggedIn && user?.role === 'TEACHER' && currentTab !== 'course_detail' && !['login', 'register', 'profile'].includes(currentTab) && (
          <>
            {(currentTab === 'teacher_dashboard' || currentTab === 'dashboard') && (
              <TeacherDashboardView
                user={user}
                onOpenQuizImport={() => setIsQuizImportOpen(true)}
                onBackToDashboard={() => handleSelectTab('teacher_dashboard')}
                onNavigateToFlashcards={() => handleSelectTab('flashcards')}
              />
            )}

            {(currentTab === 'teacher_quizzes' || currentTab === 'quizzes') && (
              <TeacherQuizManagerView
                user={user}
                onOpenQuizImport={() => setIsQuizImportOpen(true)}
              />
            )}

            {currentTab === 'flashcards' && (
              <TeacherFlashcardManager
                user={user}
                onBackToDashboard={() => handleSelectTab('teacher_dashboard')}
              />
            )}

            {currentTab === 'ai_coach' && (
              <AICommunicationView
                user={user}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}
          </>
        )}

        {/* ==================== C. ADMIN VIEWS ==================== */}
        {isLoggedIn && user?.role === 'ADMIN' && currentTab !== 'course_detail' && !['login', 'register', 'profile'].includes(currentTab) && (
          <>
            {(currentTab === 'admin_dashboard' || currentTab === 'dashboard' || currentTab === 'flashcards') && (
              <AdminDashboardView
                onBackToDashboard={() => handleSelectTab('admin_dashboard')}
                initialNav={currentTab === 'flashcards' ? 'flashcards' : 'overview'}
              />
            )}

            {currentTab === 'teacher_dashboard' && (
              <TeacherDashboardView
                user={user}
                onOpenQuizImport={() => setIsQuizImportOpen(true)}
                onBackToDashboard={() => handleSelectTab('admin_dashboard')}
                onNavigateToFlashcards={() => handleSelectTab('flashcards')}
              />
            )}

            {currentTab === 'courses' && (
              <CourseCatalogView
                courses={courses}
                myCourses={myCourses}
                onEnroll={handleEnrollCourse}
                onNavigateToLearning={handleNavigateToLearning}
                user={user}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {currentTab === 'quizzes' && (
              <QuizExamView
                user={user}
                myCourses={myCourses}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {currentTab === 'ai_coach' && (
              <AICommunicationView
                user={user}
                isLoggedIn={isLoggedIn}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}
          </>
        )}

        {/* ==================== D. REVIEWER VIEWS ==================== */}
        {isLoggedIn && user?.role === 'REVIEWER' && currentTab !== 'course_detail' && !['login', 'register', 'profile'].includes(currentTab) && (
          <>
            {(currentTab === 'reviewer_dashboard' || currentTab === 'dashboard') && (
              <CourseReviewerDashboardView
                user={user}
                onBackToDashboard={() => handleSelectTab('reviewer_dashboard')}
                initialTab="courses"
              />
            )}

            {currentTab === 'flashcards' && (
              <CourseReviewerDashboardView
                user={user}
                onBackToDashboard={() => handleSelectTab('reviewer_dashboard')}
                initialTab="flashcards"
              />
            )}
          </>
        )}
        </ErrorBoundary>
      </main>

      {/* Quiz Import Tool Modal for Teachers with CSDL Confirm */}

      {/* 4. Quiz Import Tool Modal for Teachers with CSDL Confirm */}
      <QuizImportModal
        isOpen={isQuizImportOpen}
        onClose={() => setIsQuizImportOpen(false)}
        onImportSuccess={fetchAllLiveData}
      />

      {/* 5. Course Detail Modal */}
      <CourseDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        course={selectedCourseForDetail}
        myCourses={myCourses}
        onEnroll={handleEnrollCourse}
        onNavigateToLearning={handleNavigateToLearning}
      />

      {/* 6. Payment Checkout Modal for Paid Courses */}
      <PaymentCheckoutModal
        isOpen={!!checkoutCourse}
        onClose={() => setCheckoutCourse(null)}
        course={checkoutCourse}
        user={user}
        onPaymentSuccess={handlePaymentSuccess}
      />

      {/* 7. Authentication Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setPendingEnrollCourse(null);
        }}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* 8. User Profile & Password Change Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        user={user}
        onUpdateUserSuccess={(updated) => {
          setUser(updated);
          fetchAllLiveData();
        }}
      />

      {/* 9. Site Footer (Ẩn trong giao diện Quản trị Admin và Reviewer Portal) */}
      {user?.role !== 'ADMIN' && user?.role !== 'REVIEWER' && currentTab !== 'admin_dashboard' && currentTab !== 'reviewer_dashboard' && (
        <Footer onSelectTab={handleSelectTab} currentTab={currentTab} />
      )}

      {/* 10. Floating Quick Contact Stack (Zalo, FB Messenger, Hotline, Scroll Top) - Ẩn hoàn toàn trong Admin và Reviewer */}
      {user?.role !== 'ADMIN' && user?.role !== 'REVIEWER' && currentTab !== 'admin_dashboard' && currentTab !== 'reviewer_dashboard' && (
        <FloatingContactWidget onOpenAITutor={() => setIsAITutorModalOpen(true)} />
      )}

      {/* 11. Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        role={isLoggedIn ? user.role : 'STUDENT'}
      />
    </div>
  );
}
