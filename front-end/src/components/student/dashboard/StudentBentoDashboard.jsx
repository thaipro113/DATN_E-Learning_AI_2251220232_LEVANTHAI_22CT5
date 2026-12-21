import React from 'react';
import { calculateRealStreak } from '../../../utils/streakCalculator';
import { learningAPI } from '../../../services/api';

const levelDescriptions = {
  A1: 'Căn bản (Beginner)',
  A2: 'Sơ cấp (Elementary)',
  B1: 'Trung cấp (Intermediate)',
  B2: 'Trung cao cấp (Upper-Intermediate)',
  C1: 'Cao cấp (Advanced)',
  C2: 'Thành thạo (Mastery)',
};

const nextLevelMap = {
  A1: 'A2',
  A2: 'B1',
  B1: 'B2',
  B2: 'C1',
  C1: 'C2',
  C2: 'C2 (Mastery)',
};

export default function StudentBentoDashboard({
  user,
  myCourses = [],
  myAttempts = [],
  aiSessions = [],
  onSelectTab,
  onNavigateToLearning,
}) {
  const userLevel = user?.level || 'B1';
  const nextLevel = nextLevelMap[userLevel] || 'B2';
  const levelDesc = levelDescriptions[userLevel] || 'Chuẩn hóa Châu Âu';

  // State lưu dữ liệu chuỗi học tập & thống kê học tập từ CSDL Backend
  const [streakTick, setStreakTick] = React.useState(0);
  const [backendStreakData, setBackendStreakData] = React.useState(null);

  // 1. Thống kê bài thi & độ chính xác từ CSDL thật
  const backendStats = backendStreakData?.data || backendStreakData || {};

  const totalAttempts = backendStats.total_attempts_count ?? (myAttempts ? myAttempts.length : 0);
  const totalQuestions =
    backendStats.total_questions_answered ??
    myAttempts.reduce((acc, a) => acc + (a.total_questions || (a.percentage != null ? 10 : 0)), 0);
  const totalCorrect =
    backendStats.total_correct_answers ??
    myAttempts.reduce((acc, a) => acc + (a.correct_answers || (a.percentage != null ? Math.round((a.percentage / 100) * 10) : 0)), 0);

  const accuracyPercent =
    backendStats.accuracy_percent != null
      ? Math.round(backendStats.accuracy_percent)
      : totalQuestions > 0
      ? Math.round((totalCorrect / totalQuestions) * 100)
      : null;

  // 2. Dữ liệu Lộ trình AI đã tạo (localStorage) & Thành tích học tập thực tế từ CSDL
  const savedRoadmap = React.useMemo(() => {
    try {
      const raw = localStorage.getItem('ai_personalized_roadmap');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && (parsed.roadmap_title || Array.isArray(parsed.steps)) ? parsed : null;
    } catch {
      return null;
    }
  }, []);

  const completedCoursesCount = myCourses.filter(
    (c) => c.status === 'COMPLETED' || Number(c.progress_percent || 0) >= 100
  ).length;
  const passedAttemptsCount = myAttempts.filter(
    (a) => a.is_passed || Number(a.percentage || 0) >= 70
  ).length;
  const roadmapStepsCount = Array.isArray(savedRoadmap?.steps) ? savedRoadmap.steps.length : 0;

  // 3. Tiến độ chuẩn hóa CEFR thực tế (Level Progress %)
  const cefrProgressPercent =
    backendStats.cefr_progress_percent != null
      ? Math.round(backendStats.cefr_progress_percent)
      : (() => {
          const levelCourses = myCourses.filter((c) => {
            const courseObj = c.course || c;
            return courseObj.level === userLevel;
          });
          const targetCourses = levelCourses.length > 0 ? levelCourses : myCourses;
          const avgProgress =
            targetCourses.length > 0
              ? targetCourses.reduce((sum, c) => sum + (c.progress_percent || 0), 0) / targetCourses.length
              : 0;
          if (accuracyPercent !== null) {
            return Math.round(avgProgress * 0.5 + accuracyPercent * 0.5);
          }
          return Math.round(avgProgress);
        })();

  // 4. Số bài hoàn thành & XP THẬT TẾ từ CSDL
  const totalCompletedLessons =
    backendStats.completed_lessons_count ??
    myCourses.reduce(
      (acc, c) => acc + (c.completed_lessons_count || (c.progress_percent >= 100 ? (c.total_lessons || 4) : 0)),
      0
    );
  const aiSessionCount =
    backendStats.chat_sessions_count ??
    (Array.isArray(aiSessions) ? aiSessions.length : (aiSessions?.results?.length ?? 0));

  // Ưu tiên điểm XP thật từ CSDL backend, fallback tính toán dựa trên hoạt động thực
  const calculatedXP =
    backendStats.xp != null
      ? backendStats.xp
      : (totalCompletedLessons * 20) + (totalAttempts * 15) + (aiSessionCount * 10);

  React.useEffect(() => {
    let isMounted = true;
    if (user) {
      learningAPI
        .getStudyStreak()
        .then((res) => {
          if (isMounted && res.data) {
            setBackendStreakData(res.data);
          }
        })
        .catch((err) => {
          console.warn('Could not fetch backend streak:', err);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [user, streakTick]);

  React.useEffect(() => {
    const onStudyActivity = () => setStreakTick((prev) => prev + 1);
    window.addEventListener('study_activity_recorded', onStudyActivity);
    return () => window.removeEventListener('study_activity_recorded', onStudyActivity);
  }, []);

  const realStreak = React.useMemo(() => {
    return calculateRealStreak({
      user,
      backendStreak: backendStreakData,
      myAttempts,
      myCourses,
      aiSessions,
    });
  }, [user, backendStreakData, myAttempts, myCourses, aiSessions, streakTick]);

  const {
    streak: streakDays,
    hasStudiedToday,
    status: streakStatus,
    badgeText,
    headline,
    subtext,
    lastStudyDateFormatted,
    daysSinceLastStudy,
  } = realStreak;

  // Quản lý trạng thái Nudge thu nhỏ (TL-English Mascot Nudge)
  const [isNudgeDismissed, setIsNudgeDismissed] = React.useState(() => {
    try {
      return sessionStorage.getItem('bird_nudge_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const handleDismissNudge = () => {
    setIsNudgeDismissed(true);
    try {
      sessionStorage.setItem('bird_nudge_dismissed', 'true');
    } catch (e) {}
  };

  // Xác định theme màu sắc theo trạng thái chuỗi thật
  const bannerBackground =
    streakStatus === 'ACTIVE_TODAY'
      ? 'linear-gradient(135deg, #065f46 0%, #059669 60%, #10b981 100%)'
      : streakStatus === 'PENDING_TODAY'
      ? 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4f46e5 100%)'
      : 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #334155 100%)';

  const bannerShadow =
    streakStatus === 'ACTIVE_TODAY'
      ? '0 10px 25px -5px rgba(5, 150, 105, 0.25)'
      : streakStatus === 'PENDING_TODAY'
      ? '0 10px 25px -5px rgba(79, 70, 229, 0.3)'
      : '0 10px 25px -5px rgba(15, 23, 42, 0.4)';

  const badgeBg =
    streakStatus === 'ACTIVE_TODAY'
      ? '#34d399'
      : streakStatus === 'PENDING_TODAY'
      ? '#f59e0b'
      : streakStatus === 'BROKEN'
      ? '#fee2e2'
      : '#e2e8f0';

  const badgeColor =
    streakStatus === 'ACTIVE_TODAY'
      ? '#064e3b'
      : streakStatus === 'PENDING_TODAY'
      ? '#78350f'
      : streakStatus === 'BROKEN'
      ? '#991b1b'
      : '#334155';

  return (
    <section className="student-bento-section" style={{ margin: '20px 0 28px 0' }}>
      {/* =========================================================================
          LINH VẬT ĐỒNG HÀNH & CÚ HUÝCH HỌC TẬP HÀNG NGÀY (TL-ENGLISH MASCOT NUDGE)
         ========================================================================= */}
      {!isNudgeDismissed ? (
        <div
          style={{
            background: bannerBackground,
            borderRadius: '20px',
            padding: '20px 24px',
            color: '#ffffff',
            marginBottom: '20px',
            boxShadow: bannerShadow,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Nút đóng / thu nhỏ 1-click */}
          <button
            onClick={handleDismissNudge}
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '50%',
              width: '26px',
              height: '26px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              cursor: 'pointer',
              fontSize: '0.8rem',
              transition: 'background 0.2s',
            }}
            title="Thu nhỏ lời nhắc nhở"
          >
            ✕
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flex: '1 1 340px' }}>
            {/* Mascot Chú chim */}
            <div
              style={{
                width: '74px',
                height: '74px',
                borderRadius: '18px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                backdropFilter: 'blur(8px)',
                padding: '4px',
              }}
            >
              <img
                src="/Bird_Student.png"
                alt="Linh vật Chú Chim Đồng Hành"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>

            {/* Lời thoại ngữ cảnh của chú chim */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: '800',
                    backgroundColor: badgeBg,
                    color: badgeColor,
                    padding: '2px 8px',
                    borderRadius: '10px',
                    letterSpacing: '0.4px',
                  }}
                >
                  {badgeText}
                </span>
                <span style={{ fontSize: '0.8rem', fontWeight: '800', color: streakDays > 0 ? '#fef08a' : '#cbd5e1' }}>
                  {streakDays > 0 ? `🔥 Chuỗi ${streakDays} ngày liên tục` : `❄️ Chuỗi hiện tại: 0 ngày`}
                </span>
              </div>

              <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem', fontWeight: '900', letterSpacing: '-0.3px' }}>
                {headline}
              </h4>

              <p style={{ margin: 0, fontSize: '0.84rem', color: streakStatus === 'ACTIVE_TODAY' ? '#d1fae5' : '#e0e7ff', lineHeight: '1.4' }}>
                {subtext}
              </p>
            </div>
          </div>

          {/* Nhóm nút hành động nhanh */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => onSelectTab && onSelectTab('flashcards')}
              style={{
                padding: '9px 16px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                color: streakStatus === 'ACTIVE_TODAY' ? '#065f46' : '#1e1b4b',
                border: 'none',
                fontSize: '0.84rem',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
              }}
            >
              <i className="fa-solid fa-layer-group" style={{ color: '#2563eb' }}></i>
              <span>
                {streakStatus === 'ACTIVE_TODAY'
                  ? 'Ôn Flashcards từ vựng'
                  : streakDays === 0
                  ? 'Bắt đầu chuỗi: Học Flashcards 5 phút'
                  : 'Học Flashcards để giữ chuỗi'}
              </span>
            </button>

            {!hasStudiedToday && (
              <button
                onClick={() => onSelectTab && onSelectTab('quizzes')}
                style={{
                  padding: '9px 16px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(255, 255, 255, 0.18)',
                  color: '#ffffff',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  fontSize: '0.84rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <i className="fa-solid fa-bolt" style={{ color: '#fef08a' }}></i>
                <span>Luyện đề nhanh</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Khi học viên thu nhỏ: Hiển thị thanh mini chip kín đáo */
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginBottom: '14px',
          }}
        >
          <div
            onClick={() => setIsNudgeDismissed(false)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              borderRadius: '20px',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: '700',
              color: '#334155',
              transition: 'all 0.2s',
            }}
            title="Bấm để mở lại lời nhắc học tập của Chú Chim"
          >
            <img src="/Bird_Student.png" alt="Bird" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
            <span>{streakDays > 0 ? `🔥 Chuỗi ${streakDays} ngày` : `❄️ Chuỗi 0 ngày (Chưa học)`}</span>
            <span style={{ color: '#2563eb', fontSize: '0.75rem' }}>(Xem lời nhắc)</span>
          </div>
        </div>
      )}
      <div
        className="student-bento-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '20px',
        }}
      >
        {/* =========================================================================
            KHỐI 1: NĂNG LỰC & CHUẨN ĐẦU RA CEFR (Mastery & Level Progress)
           ========================================================================= */}
        <div
          className="bento-card bento-cefr-card"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            padding: '24px',
            border: '1px solid rgba(2, 132, 199, 0.15)',
            boxShadow: '0 4px 20px -2px rgba(2, 132, 199, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Subtle background decorative circle */}
          <div
            style={{
              position: 'absolute',
              top: '-30px',
              right: '-30px',
              width: '140px',
              height: '140px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(2, 132, 199, 0.12) 0%, rgba(2, 132, 199, 0) 70%)',
              pointerEvents: 'none',
            }}
          />

          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.9rem',
                  }}
                >
                  <i className="fa-solid fa-award"></i>
                </span>
                <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  NĂNG LỰC & CHUẨN ĐẦU RA
                </span>
              </div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: '#0369a1',
                  backgroundColor: '#f0f9ff',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  border: '1px solid #bae6fd',
                }}
              >
                Khung Châu Âu
              </span>
            </div>

            {/* Current Level Pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '18px' }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  color: '#ffffff',
                  fontWeight: '900',
                  fontSize: '1.4rem',
                  padding: '10px 18px',
                  borderRadius: '14px',
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
                  letterSpacing: '0.5px',
                  lineHeight: '1.1',
                }}
              >
                {userLevel}
              </div>
              <div>
                <div style={{ fontSize: '1rem', fontWeight: '800', color: '#0f172a', lineHeight: '1.2' }}>
                  {levelDesc}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '3px' }}>
                  Mục tiêu kế tiếp: <strong style={{ color: '#0284c7' }}>{nextLevel}</strong>
                </div>
              </div>
            </div>

            {/* Level Stepper Visual */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                padding: '12px 14px',
                border: '1px solid #e2e8f0',
                marginBottom: '18px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: '700', color: '#475569', marginBottom: '8px' }}>
                <span>Tiến độ chuẩn hóa {userLevel} → {nextLevel}</span>
                <span style={{ color: cefrProgressPercent > 0 ? '#0284c7' : '#94a3b8' }}>
                  {cefrProgressPercent > 0
                    ? `${cefrProgressPercent}% ${accuracyPercent !== null ? `(${accuracyPercent}% test)` : 'tiến trình'}`
                    : 'Chưa có điểm test / tiến trình'}
                </span>
              </div>
              <div style={{ width: '100%', height: '7px', backgroundColor: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${Math.min(100, Math.max(0, cefrProgressPercent))}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #38bdf8 0%, #0284c7 100%)',
                    borderRadius: '99px',
                    transition: 'width 0.5s ease',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.68rem', color: '#94a3b8' }}>
                <span>{userLevel} (Hiện tại)</span>
                <span>{nextLevel} (Mục tiêu)</span>
              </div>
            </div>

            {/* Streak & XP Badges */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <div
                style={{
                  flex: '1',
                  minWidth: '120px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  backgroundColor: streakDays > 0 ? '#fff7ed' : '#f8fafc',
                  border: `1px solid ${streakDays > 0 ? '#ffedd5' : '#e2e8f0'}`,
                }}
              >
                <span style={{ fontSize: '1.2rem', color: streakDays > 0 ? '#ea580c' : '#94a3b8' }}>
                  {streakDays > 0 ? '🔥' : '❄️'}
                </span>
                <div>
                  <div style={{ fontSize: '0.86rem', fontWeight: '800', color: streakDays > 0 ? '#9a3412' : '#475569', lineHeight: '1.1' }}>
                    {streakDays > 0 ? `${streakDays} ngày` : '0 ngày'}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: streakDays > 0 ? '#c2410c' : '#64748b' }}>
                    {streakStatus === 'ACTIVE_TODAY'
                      ? 'Đã duy trì hôm nay'
                      : streakStatus === 'PENDING_TODAY'
                      ? 'Đang chờ học hôm nay'
                      : daysSinceLastStudy !== null
                      ? `Bị ngắt (${daysSinceLastStudy} ngày trước)`
                      : 'Chưa có chuỗi ngày học'}
                  </div>
                </div>
              </div>

              <div
                style={{
                  flex: '1',
                  minWidth: '120px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #dcfce7',
                }}
              >
                <span style={{ fontSize: '1.2rem', color: '#16a34a' }}>🏆</span>
                <div>
                  <div style={{ fontSize: '0.86rem', fontWeight: '800', color: '#166534', lineHeight: '1.1' }}>
                    {calculatedXP} XP
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#15803d' }}>Điểm kinh nghiệm</div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-outline"
            onClick={() => onSelectTab && onSelectTab('quizzes')}
            style={{
              marginTop: '18px',
              width: '100%',
              padding: '9px 14px',
              fontSize: '0.82rem',
              fontWeight: '700',
              borderRadius: '10px',
              border: '1px solid #0284c7',
              color: '#0284c7',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'all 0.2s ease',
            }}
          >
            <i className="fa-solid fa-clipboard-check"></i>
            <span>Làm bài kiểm tra đánh giá năng lực</span>
          </button>
        </div>

        {/* =========================================================================
            KHỐI 2: LỘ TRÌNH HỌC TẬP AI & THÀNH TÍCH HỌC TẬP (AI Roadmap & Achievements)
           ========================================================================= */}
        <div
          className="bento-card bento-ai-remediation-card"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            padding: '24px',
            border: '1px solid rgba(13, 148, 136, 0.22)',
            boxShadow: '0 4px 20px -2px rgba(13, 148, 136, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Top highlight glow */}
          <div
            style={{
              position: 'absolute',
              top: '-30px',
              right: '-30px',
              width: '140px',
              height: '140px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(13, 148, 136, 0.14) 0%, rgba(13, 148, 136, 0) 70%)',
              pointerEvents: 'none',
            }}
          />

          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: '#ccfbf1',
                    color: '#0f766e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.9rem',
                  }}
                >
                  <i className="fa-solid fa-route"></i>
                </span>
                <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  LỘ TRÌNH AI & THÀNH TÍCH
                </span>
              </div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: '#0f766e',
                  backgroundColor: '#f0fdfa',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  border: '1px solid #99f6e4',
                }}
              >
                {savedRoadmap ? `${roadmapStepsCount} chặng AI` : 'Cá nhân hóa'}
              </span>
            </div>

            {/* Active AI Roadmap Highlight */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#f0fdfa',
                border: '1px solid #ccfbf1',
                marginBottom: '14px',
              }}
            >
              <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#0f766e', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: '4px' }}>
                <i className="fa-solid fa-sparkles" style={{ marginRight: '5px' }}></i>
                {savedRoadmap ? 'Lộ trình hiện tại của bạn' : 'Thiết kế lộ trình mục tiêu'}
              </div>
              <div
                style={{
                  fontSize: '0.92rem',
                  fontWeight: '800',
                  color: '#0f172a',
                  lineHeight: '1.35',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
                title={savedRoadmap?.roadmap_title || 'Tạo lộ trình TOEIC / IELTS / CEFR cá nhân hóa bằng AI'}
              >
                {savedRoadmap?.roadmap_title || `Chinh phục mục tiêu ${nextLevel} cùng lộ trình AI`}
              </div>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.76rem', color: '#475569', lineHeight: '1.4' }}>
                {savedRoadmap
                  ? `Gồm ${roadmapStepsCount} giai đoạn học tập bám sát khóa học thực tế trong hệ thống.`
                  : 'AI tự động chia 3–4 chặng học phù hợp trình độ hiện tại và gợi ý khóa học tương ứng.'}
              </p>
            </div>

            {/* 3 Real Achievement Metric Tiles */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              <div
                style={{
                  padding: '10px 8px',
                  borderRadius: '10px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.1rem', fontWeight: '900', color: '#0284c7', lineHeight: '1.15' }}>
                  {completedCoursesCount}/{myCourses.length}
                </div>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#64748b', marginTop: '3px' }}>
                  Khóa xong
                </div>
              </div>

              <div
                style={{
                  padding: '10px 8px',
                  borderRadius: '10px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.1rem', fontWeight: '900', color: '#059669', lineHeight: '1.15' }}>
                  {passedAttemptsCount}
                </div>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#64748b', marginTop: '3px' }}>
                  Đề thi đạt
                </div>
              </div>

              <div
                style={{
                  padding: '10px 8px',
                  borderRadius: '10px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.1rem', fontWeight: '900', color: '#7c3aed', lineHeight: '1.15' }}>
                  {accuracyPercent !== null ? `${accuracyPercent}%` : '--'}
                </div>
                <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#64748b', marginTop: '3px' }}>
                  Độ chính xác
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => onSelectTab && onSelectTab('ai_roadmap')}
              style={{
                flex: 1,
                padding: '11px 14px',
                fontSize: '0.84rem',
                fontWeight: '800',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#0d9488',
                color: '#ffffff',
                boxShadow: '0 4px 14px rgba(13, 148, 136, 0.28)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <i className="fa-solid fa-route"></i>
              <span>{savedRoadmap ? 'Xem Lộ Trình AI' : 'Tạo Lộ Trình AI'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab && onSelectTab('speaking')}
              style={{
                padding: '11px 12px',
                fontSize: '0.82rem',
                fontWeight: '800',
                borderRadius: '10px',
                border: '1.5px solid #99f6e4',
                backgroundColor: '#f0fdfa',
                color: '#0f766e',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
              }}
              title="Vào Phòng Luyện Phát Âm AI"
            >
              <i className="fa-solid fa-microphone-lines"></i>
              <span>Luyện nói</span>
            </button>
          </div>
        </div>

        {/* =========================================================================
            KHỐI 3: BẢNG TRUY CẬP NHANH 1-CLICK (Quick Access Hub)
           ========================================================================= */}
        <div
          className="bento-card bento-quick-hub-card"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            padding: '24px',
            border: '1px solid rgba(124, 58, 237, 0.15)',
            boxShadow: '0 4px 20px -2px rgba(124, 58, 237, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: '#ede9fe',
                    color: '#7c3aed',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.9rem',
                  }}
                >
                  <i className="fa-solid fa-bolt"></i>
                </span>
                <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                  TRUY CẬP NHANH TÍNH NĂNG
                </span>
              </div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: '#6d28d9',
                  backgroundColor: '#f5f3ff',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  border: '1px solid #ddd6fe',
                }}
              >
                1-Click
              </span>
            </div>

            {/* Quick Action Item 1: Giao tiếp AI Coach */}
            <div
              onClick={() => onSelectTab && onSelectTab('ai_coach')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#faf5ff',
                border: '1px solid #f3e8ff',
                marginBottom: '10px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              className="quick-hub-item"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#7c3aed',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1rem',
                  }}
                >
                  <i className="fa-solid fa-comments"></i>
                </span>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#1e293b' }}>
                    Giao tiếp AI Coach 1-1
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '1px' }}>
                    {aiSessionCount > 0 ? `${aiSessionCount} phiên luyện phản xạ` : 'Luyện nói & sửa ngữ pháp 24/7'}
                  </div>
                </div>
              </div>
              <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.75rem', color: '#a855f7' }}></i>
            </div>

            {/* Quick Action Item 2: Thẻ từ vựng Flashcards */}
            <div
              onClick={() => onSelectTab && onSelectTab('flashcards')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#eff6ff',
                border: '1px solid #dbeafe',
                marginBottom: '10px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              className="quick-hub-item"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1rem',
                  }}
                >
                  <i className="fa-solid fa-volume-high"></i>
                </span>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#1e293b' }}>
                    Flashcards & Phát Âm IPA
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '1px' }}>
                    Thẻ từ vựng thông minh + Giọng đọc bản xứ
                  </div>
                </div>
              </div>
              <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.75rem', color: '#3b82f6' }}></i>
            </div>

            {/* Quick Action Item 3: Luyện đề trắc nghiệm */}
            <div
              onClick={() => onSelectTab && onSelectTab('quizzes')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#f0fdf4',
                border: '1px solid #dcfce7',
                marginBottom: '10px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              className="quick-hub-item"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1rem',
                  }}
                >
                  <i className="fa-solid fa-file-signature"></i>
                </span>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#1e293b' }}>
                    Kho Đề Thi & Trắc Nghiệm
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '1px' }}>
                    {totalAttempts > 0 ? `Đã hoàn thành ${totalAttempts} đề thi` : 'Ngân hàng đề thi chuẩn CEFR'}
                  </div>
                </div>
              </div>
              <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.75rem', color: '#10b981' }}></i>
            </div>

            {/* Quick Action Item 4: Phòng học của tôi */}
            <div
              onClick={() => onSelectTab && onSelectTab('learning')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#f0f9ff',
                border: '1px solid #e0f2fe',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              className="quick-hub-item"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1rem',
                  }}
                >
                  <i className="fa-solid fa-play"></i>
                </span>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#1e293b' }}>
                    Phòng Học & Bài Giảng
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '1px' }}>
                    {myCourses.length > 0 ? `${myCourses.length} khóa đang theo học` : 'Khám phá bài học mới'}
                  </div>
                </div>
              </div>
              <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.75rem', color: '#38bdf8' }}></i>
            </div>
          </div>

          <div
            style={{
              marginTop: '16px',
              padding: '10px 14px',
              borderRadius: '10px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
              Trạng thái trợ lý AI:
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#16a34a', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#22c55e', display: 'inline-block' }}></span>
              Hoạt động 24/7
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
