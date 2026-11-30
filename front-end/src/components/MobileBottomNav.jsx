import React from 'react';

export default function MobileBottomNav({ currentTab, onSelectTab, role = 'STUDENT' }) {
  // 1. Phân quyền cho GIẢNG VIÊN (TEACHER)
  if (role === 'TEACHER') {
    return (
      <div className="mobile-bottom-nav">
        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'teacher_dashboard' || currentTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => onSelectTab('teacher_dashboard')}
        >
          <i className="fa-solid fa-chalkboard-user"></i>
          <span>Studio</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'teacher_quizzes' ? 'active' : ''}`}
          onClick={() => onSelectTab('teacher_quizzes')}
        >
          <i className="fa-solid fa-file-circle-check"></i>
          <span>Đề thi</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'flashcards' ? 'active' : ''}`}
          onClick={() => onSelectTab('flashcards')}
        >
          <i className="fa-solid fa-layer-group"></i>
          <span>Flashcard</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'courses' ? 'active' : ''}`}
          onClick={() => onSelectTab('courses')}
        >
          <i className="fa-solid fa-book-open"></i>
          <span>Khóa học</span>
        </button>
      </div>
    );
  }

  // 2. Phân quyền cho ADMIN
  if (role === 'ADMIN') {
    return (
      <div className="mobile-bottom-nav">
        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'admin_dashboard' || currentTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => onSelectTab('admin_dashboard')}
        >
          <i className="fa-solid fa-screwdriver-wrench"></i>
          <span>Quản trị</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'courses' ? 'active' : ''}`}
          onClick={() => onSelectTab('courses')}
        >
          <i className="fa-solid fa-book-open"></i>
          <span>Khóa học</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'quizzes' ? 'active' : ''}`}
          onClick={() => onSelectTab('quizzes')}
        >
          <i className="fa-solid fa-file-signature"></i>
          <span>Đề thi</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'speaking' || currentTab === 'ai_speaking' ? 'active' : ''}`}
          onClick={() => onSelectTab('speaking')}
        >
          <i className="fa-solid fa-microphone-lines"></i>
          <span>Phát âm</span>
        </button>
      </div>
    );
  }

  // 3. Phân quyền cho THẨM ĐỊNH VIÊN (REVIEWER)
  if (role === 'REVIEWER') {
    return (
      <div className="mobile-bottom-nav">
        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'reviewer_dashboard' || currentTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => onSelectTab('reviewer_dashboard')}
        >
          <i className="fa-solid fa-shield-halved"></i>
          <span>Thẩm định</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-item ${currentTab === 'courses' ? 'active' : ''}`}
          onClick={() => onSelectTab('courses')}
        >
          <i className="fa-solid fa-book-open"></i>
          <span>Khóa học</span>
        </button>
      </div>
    );
  }

  // 4. Mặc định: Dành cho HỌC VIÊN (STUDENT) hoặc KHÁCH
  return (
    <div className="mobile-bottom-nav">
      <button
        type="button"
        className={`mobile-nav-item ${currentTab === 'dashboard' ? 'active' : ''}`}
        onClick={() => onSelectTab('dashboard')}
      >
        <i className="fa-solid fa-house"></i>
        <span>Tổng quan</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-item ${currentTab === 'courses' || currentTab === 'course_detail' ? 'active' : ''}`}
        onClick={() => onSelectTab('courses')}
      >
        <i className="fa-solid fa-book-open"></i>
        <span>Khóa học</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-item ${currentTab === 'quizzes' ? 'active' : ''}`}
        onClick={() => onSelectTab('quizzes')}
      >
        <i className="fa-solid fa-file-signature"></i>
        <span>Luyện đề</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-item ${currentTab === 'speaking' || currentTab === 'ai_speaking' || currentTab === 'path' || currentTab === 'skills' ? 'active' : ''}`}
        onClick={() => onSelectTab('speaking')}
      >
        <i className="fa-solid fa-microphone-lines"></i>
        <span>Phát âm</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-item ${currentTab === 'ai_coach' ? 'active' : ''}`}
        onClick={() => onSelectTab('ai_coach')}
      >
        <i className="fa-solid fa-comments"></i>
        <span>Giao tiếp AI</span>
      </button>
    </div>
  );
}
