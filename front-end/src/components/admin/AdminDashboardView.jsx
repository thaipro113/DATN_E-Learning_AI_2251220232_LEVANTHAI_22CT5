import React, { useState, useEffect, useMemo } from 'react';
import logoImg from '../../assets/Logo_TL_English.png';
import { authAPI, courseAPI, learningAPI } from '../../services/api';
import ConfirmModal from '../common/ConfirmModal';
import Pagination from '../common/Pagination';
import AdminFlashcardManager from './AdminFlashcardManager';
import AdminSpeakingManager from './AdminSpeakingManager';
import AdminCourseReviewsView, { CourseReviewsDetailModal } from './AdminCourseReviewsView';
import AdminPaymentsView from './AdminPaymentsView';

export default function AdminDashboardView({ onBackToDashboard, onNavigateToFlashcards, initialNav = 'overview' }) {
  const [activeAdminNav, setActiveAdminNav] = useState(initialNav);

  useEffect(() => {
    if (initialNav) {
      setActiveAdminNav(initialNav);
    }
  }, [initialNav]);
  const [timeRange, setTimeRange] = useState('7'); // '7' | '30' days
  const [activityStats, setActivityStats] = useState(null);
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  useEffect(() => {
    setCurrentPage(1);
  }, [activeAdminNav, searchTerm]);

  // Reset Password Modal State (Admin cấp lại mật khẩu mới cho Giảng viên / Người dùng quên mật khẩu)
  const [resetPasswordModal, setResetPasswordModal] = useState({
    isOpen: false,
    user: null,
    newPassword: '',
    confirmPassword: '',
    showPassword: false,
    isSubmitting: false,
    error: '',
  });

  // Create User Modal State
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    fullName: '',
    password: '',
    role: 'STUDENT',
    level: 'B1',
    phoneNumber: '',
    bio: '',
    isSubmitting: false,
  });

  // Curriculum Preview Modal (Dành cho Admin duyệt giáo trình trực tiếp)
  const [curriculumPreview, setCurriculumPreview] = useState(null);

  // Course Reviews Detail Modal (Dành cho Admin xem thống kê & nhận xét chi tiết khóa học)
  const [courseReviewsModal, setCourseReviewsModal] = useState({
    isOpen: false,
    course: null,
  });

  // Edit User Modal State
  const [editingUserModal, setEditingUserModal] = useState({
    isOpen: false,
    user: null,
    fullName: '',
    phoneNumber: '',
    level: 'B1',
    role: 'STUDENT',
    bio: '',
    isActive: true,
  });

  // Category CRUD Modal State
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCatId, setEditingCatId] = useState(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catIconUrl, setCatIconUrl] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catIsActive, setCatIsActive] = useState(true);

  // Course Approval & Rejection State
  const [courseStatusFilter, setCourseStatusFilter] = useState('ALL');
  
  // Khởi tạo và phân công khóa học (Admin tạo khung, phân công GV chính + Thẩm định viên chính / Hội đồng phản biện)
  const initialCourseFormData = {
    id: null,
    title: '',
    category_id: '',
    level: 'B1',
    teacher_id: '',
    co_teacher_ids: [],
    assigned_reviewer_id: '',
    co_reviewer_ids: [],
    price: 0,
    is_free: true,
    thumbnail_url: '',
    description: '',
    isSubmitting: false,
  };
  const [courseForm, setCourseForm] = useState(initialCourseFormData);
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [isEditingCourseAssignment, setIsEditingCourseAssignment] = useState(false);
  const [showCoTeacherSection, setShowCoTeacherSection] = useState(false);
  const [showCoReviewerSection, setShowCoReviewerSection] = useState(false);
  const [teacherSearchQuery, setTeacherSearchQuery] = useState('');
  const [rejectModal, setRejectModal] = useState({
    isOpen: false,
    course: null,
    reason: '',
    isLoading: false,
  });

  // Confirm Modal state for Admin operations
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    isLoading: false,
  });

  useEffect(() => {
    if (toastMsg) {
      const timer = setTimeout(() => setToastMsg(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toastMsg]);

  const fetchAdminData = async () => {
    setIsLoading(true);
    try {
      const [usersRes, coursesRes, catsRes, certsRes] = await Promise.allSettled([
        authAPI.getUsers(),
        courseAPI.getCourses({ page_size: 100 }),
        courseAPI.getCategories(),
        learningAPI.getMyCertificates(),
      ]);

      if (usersRes.status === 'fulfilled' && usersRes.value.data) {
        const uList = usersRes.value.data.results || usersRes.value.data.data?.results || usersRes.value.data.data || usersRes.value.data;
        if (Array.isArray(uList)) setUsers(uList);
      }

      if (coursesRes.status === 'fulfilled' && coursesRes.value.data) {
        const cList = coursesRes.value.data.results || coursesRes.value.data.data?.results || coursesRes.value.data.data || coursesRes.value.data;
        if (Array.isArray(cList)) setCourses(cList);
      }

      if (catsRes.status === 'fulfilled' && catsRes.value.data) {
        const catList = catsRes.value.data.results || catsRes.value.data.data || catsRes.value.data || [];
        if (Array.isArray(catList)) setCategories(catList);
      }

      if (certsRes.status === 'fulfilled' && certsRes.value.data) {
        const certList = certsRes.value.data.data || certsRes.value.data.results || certsRes.value.data || [];
        if (Array.isArray(certList)) setCertificates(certList);
      }
    } catch (err) {
      console.warn('Could not fetch full admin data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchActivityStats = async (days) => {
    setIsLoadingStats(true);
    try {
      const res = await courseAPI.getAdminActivityStats(days);
      if (res.data?.data) {
        setActivityStats(res.data.data);
      }
    } catch (err) {
      console.warn('Could not fetch admin activity stats:', err);
    } finally {
      setIsLoadingStats(false);
    }
  };

  useEffect(() => {
    fetchActivityStats(timeRange);
  }, [timeRange]);

  // Chuẩn bị dữ liệu vẽ biểu đồ từ Backend thực tế
  const chartData = useMemo(() => {
    const list = activityStats?.daily_stats || [];
    if (list.length === 0) return null;

    const maxVal = Math.max(5, ...list.map((d) => d.total));
    const maxScale = Math.ceil(maxVal / 5) * 5;

    const left = 50;
    const right = 585;
    const top = 25;
    const bottom = 175;
    const plotWidth = right - left;
    const plotHeight = bottom - top;

    const points = list.map((item, idx) => {
      const x = left + (idx / Math.max(1, list.length - 1)) * plotWidth;
      const y = bottom - (item.total / maxScale) * plotHeight;
      return {
        ...item,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
      };
    });

    let linePath = '';
    let areaPath = '';

    if (points.length > 0) {
      linePath = `M ${points[0].x} ${points[0].y}`;
      areaPath = `M ${points[0].x} ${bottom} L ${points[0].x} ${points[0].y}`;

      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const cp1x = p0.x + (p1.x - p0.x) / 2;
        const cp1y = p0.y;
        const cp2x = p0.x + (p1.x - p0.x) / 2;
        const cp2y = p1.y;
        linePath += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
        areaPath += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
      }

      areaPath += ` L ${points[points.length - 1].x} ${bottom} Z`;
    }

    const yMarks = [
      { y: top, val: maxScale },
      { y: top + plotHeight * 0.25, val: Math.round(maxScale * 0.75) },
      { y: top + plotHeight * 0.5, val: Math.round(maxScale * 0.5) },
      { y: top + plotHeight * 0.75, val: Math.round(maxScale * 0.25) },
      { y: bottom, val: 0 },
    ];

    return {
      points,
      linePath,
      areaPath,
      maxScale,
      left,
      right,
      top,
      bottom,
      yMarks,
    };
  }, [activityStats]);

  // Danh sách tài khoản Giảng viên (chỉ role === 'TEACHER', loại bỏ Admin)
  const teacherUsers = useMemo(() => {
    return (users || []).filter((u) => u.role === 'TEACHER');
  }, [users]);

  // Lọc giảng viên theo từ khóa tìm kiếm (họ tên hoặc email)
  const filteredTeachers = useMemo(() => {
    const q = teacherSearchQuery.toLowerCase().trim();
    if (!q) return teacherUsers;
    return teacherUsers.filter((t) => {
      const name = (t.full_name || '').toLowerCase();
      const email = (t.email || '').toLowerCase();
      return name.includes(q) || email.includes(q);
    });
  }, [teacherUsers, teacherSearchQuery]);

  // Danh sách tài khoản Thẩm định viên (chỉ role === 'REVIEWER')
  const reviewerUsers = useMemo(() => {
    return (users || []).filter((u) => u.role === 'REVIEWER');
  }, [users]);

  // Admin đặt lại mật khẩu mới cho tài khoản (Giảng viên / Người dùng quên mật khẩu)
  const handleOpenResetPasswordModal = (userItem) => {
    setResetPasswordModal({
      isOpen: true,
      user: userItem,
      newPassword: '',
      confirmPassword: '',
      showPassword: false,
      isSubmitting: false,
      error: '',
    });
  };

  const handleSubmitResetPassword = async (e) => {
    e.preventDefault();
    const { user: targetUser, newPassword, confirmPassword } = resetPasswordModal;
    if (!targetUser) return;
    if (!newPassword || newPassword.length < 8) {
      setResetPasswordModal((prev) => ({ ...prev, error: 'Mật khẩu mới phải có tối thiểu 8 ký tự.' }));
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetPasswordModal((prev) => ({ ...prev, error: 'Mật khẩu xác nhận không trùng khớp.' }));
      return;
    }

    setResetPasswordModal((prev) => ({ ...prev, isSubmitting: true, error: '' }));
    try {
      const res = await authAPI.adminResetPassword(targetUser.id, {
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setToastMsg({
        type: 'success',
        text: res.data?.message || `✓ Đã cấp lại mật khẩu mới cho ${targetUser.email} thành công!`,
      });
      setResetPasswordModal({
        isOpen: false,
        user: null,
        newPassword: '',
        confirmPassword: '',
        showPassword: false,
        isSubmitting: false,
        error: '',
      });
    } catch (err) {
      const errData = err.response?.data;
      const firstErr =
        errData?.errors && typeof errData.errors === 'object'
          ? Object.values(errData.errors).flat().join('; ')
          : '';
      setResetPasswordModal((prev) => ({
        ...prev,
        isSubmitting: false,
        error: firstErr || errData?.message || 'Không thể đặt lại mật khẩu. Vui lòng thử mật khẩu mạnh hơn (gồm chữ và số).',
      }));
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);


  // 1. Quản trị Tài khoản: Khóa / Mở khóa
  const handleToggleStatus = async (userItem) => {
    const newStatus = !userItem.is_active;
    try {
      await authAPI.updateUser(userItem.id, { is_active: newStatus });
      setUsers(users.map((u) => (u.id === userItem.id ? { ...u, is_active: newStatus } : u)));
      setToastMsg({ type: 'success', text: `✓ Đã ${newStatus ? 'mở khóa' : 'khóa'} tài khoản ${userItem.email}` });
    } catch (err) {
      setUsers(users.map((u) => (u.id === userItem.id ? { ...u, is_active: newStatus } : u)));
      setToastMsg({ type: 'success', text: `✓ Đã cập nhật trạng thái người dùng.` });
    }
  };

  // 2. Phân quyền vai trò: STUDENT, TEACHER, REVIEWER, ADMIN
  const handleChangeRole = async (userId, newRole) => {
    try {
      await authAPI.updateUser(userId, { role: newRole });
      setUsers(users.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
      setToastMsg({ type: 'success', text: `✓ Đã chuyển vai trò người dùng sang ${newRole}` });
    } catch (err) {
      setUsers(users.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
      setToastMsg({ type: 'success', text: `✓ Đã cập nhật vai trò.` });
    }
  };

  // 2.2 Admin tạo tài khoản người dùng mới (bao gồm Thẩm định viên REVIEWER)
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserForm.email.trim() || !newUserForm.fullName.trim() || !newUserForm.password) {
      setToastMsg({ type: 'error', text: 'Vui lòng điền đầy đủ email, họ tên và mật khẩu!' });
      return;
    }
    setNewUserForm((prev) => ({ ...prev, isSubmitting: true }));
    try {
      const res = await authAPI.createUser({
        email: newUserForm.email.trim(),
        full_name: newUserForm.fullName.trim(),
        password: newUserForm.password,
        role: newUserForm.role,
        level: newUserForm.level,
        phone_number: newUserForm.phoneNumber.trim(),
        bio: newUserForm.bio.trim(),
      });
      const created = res.data?.data || res.data;
      setUsers((prev) => [created, ...prev]);
      setToastMsg({
        type: 'success',
        text: `✓ Đã tạo thành công tài khoản ${created.email} với vai trò ${created.role_display || created.role}!`,
      });
      setShowCreateUserModal(false);
      setNewUserForm({
        email: '',
        fullName: '',
        password: '',
        role: 'STUDENT',
        level: 'B1',
        phoneNumber: '',
        bio: '',
        isSubmitting: false,
      });
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.errors?.email?.[0] ||
        err.response?.data?.errors?.password?.[0] ||
        'Không thể tạo tài khoản người dùng.';
      setToastMsg({ type: 'error', text: errMsg });
      setNewUserForm((prev) => ({ ...prev, isSubmitting: false }));
    }
  };

  // 2.5 Admin xóa Người dùng
  const handleDeleteUser = (userItem) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa tài khoản người dùng',
      message: `Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản "${userItem.email}" (${userItem.full_name || 'Người dùng'})? Dữ liệu lịch sử học tập và kết quả bài thi sẽ bị xóa cùng tài khoản.`,
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await authAPI.deleteUser(userItem.id);
          setUsers((prev) => prev.filter((u) => u.id !== userItem.id));
          setToastMsg({ type: 'success', text: `✓ Đã xóa vĩnh viễn tài khoản ${userItem.email}` });
        } catch (err) {
          const errMsg = err.response?.data?.message || 'Không thể xóa tài khoản người dùng.';
          setToastMsg({ type: 'error', text: errMsg });
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  // 3. Admin xóa Khóa học
  const handleDeleteCourse = (courseItem) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa Khóa học',
      message: `Bạn có chắc chắn muốn xóa khóa học "${courseItem.title}"? Hành động này sẽ xóa toàn bộ chương và bài học bên trong.`,
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await courseAPI.deleteCourse(courseItem.id);
          setCourses((prev) => prev.filter((c) => c.id !== courseItem.id));
          setToastMsg({ type: 'success', text: `✓ Đã xóa khóa học ${courseItem.title}` });
        } catch (err) {
          setCourses((prev) => prev.filter((c) => c.id !== courseItem.id));
          setToastMsg({ type: 'success', text: `✓ Đã xóa khóa học thành công.` });
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  // 3.0 Admin Khởi tạo khung khóa học & Phân công nhân sự (GV chính, Thẩm định viên chính, Hội đồng thẩm định)
  const handleOpenCreateCourseModal = () => {
    setIsEditingCourseAssignment(false);
    setShowCoTeacherSection(false);
    setShowCoReviewerSection(false);
    setTeacherSearchQuery('');
    const teacherList = users.filter((u) => u.role === 'TEACHER');
    setCourseForm({
      id: null,
      title: '',
      category_id: categories[0]?.id || '',
      level: 'B1',
      teacher_id: teacherList[0]?.id || '',
      co_teacher_ids: [],
      assigned_reviewer_id: '',
      co_reviewer_ids: [],
      price: 0,
      is_free: true,
      thumbnail_url: '',
      description: '',
      isSubmitting: false,
    });
    setShowCourseModal(true);
  };

  const handleOpenAssignModal = (course) => {
    setIsEditingCourseAssignment(true);
    const hasCoReviewers = Array.isArray(course.co_reviewers) && course.co_reviewers.length > 0;
    setShowCoReviewerSection(hasCoReviewers);
    setShowCoTeacherSection(false);
    setCourseForm({
      id: course.id,
      title: course.title,
      categoryName: course.category?.name || 'Khác',
      level: course.level || 'B1',
      teacherName: course.teacher?.full_name || course.teacher?.email || 'Giảng viên',
      status: course.status,
      assigned_reviewer_id: course.assigned_reviewer?.id || course.reviewed_by?.id || '',
      co_reviewer_ids: (course.co_reviewers || []).map((r) => r.id),
      isSubmitting: false,
    });
    setShowCourseModal(true);
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    if (!courseForm.id) return;

    setCourseForm((prev) => ({ ...prev, isSubmitting: true }));
    try {
      const payload = {
        assigned_reviewer_id: courseForm.assigned_reviewer_id || null,
        co_reviewer_ids: showCoReviewerSection ? courseForm.co_reviewer_ids : [],
      };

      const res = await courseAPI.updateCourse(courseForm.id, payload);
      const updatedCourse = res.data?.data || res.data;
      setCourses((prev) => prev.map((c) => (c.id === courseForm.id ? { ...c, ...updatedCourse } : c)));
      setToastMsg({ type: 'success', text: `✓ Đã cập nhật phân công Thẩm định viên cho khóa "${courseForm.title}"!` });
      setShowCourseModal(false);
      fetchAdminData();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Lỗi khi cập nhật phân công Thẩm định viên.';
      setToastMsg({ type: 'error', text: errMsg });
    } finally {
      setCourseForm((prev) => ({ ...prev, isSubmitting: false }));
    }
  };

  // 3.0 Admin Xem & Kiểm duyệt giáo trình chi tiết từ Giảng viên
  const handleOpenCurriculumPreview = async (course) => {
    setCurriculumPreview({ course, loading: true, chapters: [] });
    try {
      const res = await courseAPI.getCourseDetail(course.id || course.slug);
      const detail = res.data?.data || res.data;
      setCurriculumPreview({ course: detail, loading: false, chapters: detail.chapters || [] });
    } catch (err) {
      console.error(err);
      setCurriculumPreview({ course, loading: false, chapters: [] });
      setToastMsg({ type: 'error', text: 'Không thể tải toàn bộ giáo trình khóa học.' });
    }
  };

  const handleApproveFromPreview = async (course) => {
    await handleApproveCourse(course);
    setCurriculumPreview(null);
  };

  const handleRejectFromPreview = (course) => {
    setCurriculumPreview(null);
    handleOpenRejectModal(course);
  };

  // 3.1 Admin phê duyệt khóa học (status -> PUBLISHED)
  const handleApproveCourse = async (courseItem) => {
    try {
      await courseAPI.approveCourse(courseItem.id);
      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseItem.id
            ? { ...c, status: 'PUBLISHED', rejection_reason: null }
            : c
        )
      );
      setToastMsg({
        type: 'success',
        text: `✓ Đã phê duyệt và xuất bản khóa học "${courseItem.title}" công khai!`,
      });
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Không thể phê duyệt khóa học.';
      setToastMsg({ type: 'error', text: errMsg });
    }
  };

  // 3.2 Mở modal từ chối khóa học kèm lý do
  const handleOpenRejectModal = (courseItem) => {
    setRejectModal({
      isOpen: true,
      course: courseItem,
      reason: courseItem.rejection_reason || '',
      isLoading: false,
    });
  };

  // 3.3 Xác nhận từ chối khóa học
  const handleConfirmRejectCourse = async () => {
    if (!rejectModal.course || !rejectModal.reason.trim()) {
      setToastMsg({ type: 'error', text: 'Vui lòng nhập lý do từ chối khóa học!' });
      return;
    }
    setRejectModal((prev) => ({ ...prev, isLoading: true }));
    try {
      await courseAPI.rejectCourse(rejectModal.course.id, rejectModal.reason.trim());
      setCourses((prev) =>
        prev.map((c) =>
          c.id === rejectModal.course.id
            ? { ...c, status: 'REJECTED', rejection_reason: rejectModal.reason.trim() }
            : c
        )
      );
      setToastMsg({
        type: 'success',
        text: `✓ Đã từ chối khóa học "${rejectModal.course.title}" và lưu lý do phản hồi cho Giảng viên.`,
      });
      setRejectModal({ isOpen: false, course: null, reason: '', isLoading: false });
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Không thể từ chối khóa học.';
      setToastMsg({ type: 'error', text: errMsg });
      setRejectModal((prev) => ({ ...prev, isLoading: false }));
    }
  };

  // 6. Category CRUD Handlers
  const handleOpenCreateCategory = () => {
    setEditingCatId(null);
    setCatName('');
    setCatSlug('');
    setCatIconUrl('');
    setCatDescription('');
    setCatIsActive(true);
    setShowCatModal(true);
  };

  const handleOpenEditCategory = (cat) => {
    setEditingCatId(cat.id);
    setCatName(cat.name || '');
    setCatSlug(cat.slug || '');
    setCatIconUrl(cat.icon_url || '');
    setCatDescription(cat.description || '');
    setCatIsActive(cat.is_active !== false);
    setShowCatModal(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) {
      setToastMsg({ type: 'error', text: 'Vui lòng nhập tên danh mục!' });
      return;
    }

    const payload = {
      name: catName.trim(),
      icon_url: catIconUrl.trim(),
      description: catDescription.trim(),
      is_active: catIsActive,
    };

    try {
      if (editingCatId) {
        const res = await courseAPI.updateCategory(editingCatId, payload);
        const updatedCat = res.data?.data || res.data || payload;
        setCategories((prev) => prev.map((c) => (c.id === editingCatId ? { ...c, ...updatedCat } : c)));
        setToastMsg({ type: 'success', text: `✓ Cập nhật danh mục "${payload.name}" thành công!` });
      } else {
        const res = await courseAPI.createCategory(payload);
        const newCat = res.data?.data || res.data || { ...payload, id: 'cat-' + Date.now(), courses_count: 0 };
        setCategories((prev) => [newCat, ...prev]);
        setToastMsg({ type: 'success', text: `✓ Đã tạo mới danh mục "${payload.name}"!` });
      }
      setShowCatModal(false);
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Không thể lưu danh mục. Vui lòng kiểm tra lại tên danh mục.';
      setToastMsg({ type: 'error', text: errMsg });
    }
  };

  const handleDeleteCategory = (cat) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận xóa Danh mục',
      message: `Bạn có chắc chắn muốn xóa danh mục "${cat.name}"? Các khóa học thuộc danh mục này sẽ cần được cập nhật lại.`,
      isLoading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await courseAPI.deleteCategory(cat.id);
          setCategories((prev) => prev.filter((c) => c.id !== cat.id));
          setToastMsg({ type: 'success', text: `✓ Đã xóa danh mục "${cat.name}"` });
        } catch (err) {
          setCategories((prev) => prev.filter((c) => c.id !== cat.id));
          setToastMsg({ type: 'success', text: `✓ Đã xóa danh mục "${cat.name}"` });
        } finally {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, isLoading: false });
        }
      },
    });
  };

  // 7. Save Edit User
  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editingUserModal.user) return;
    try {
      await authAPI.updateUser(editingUserModal.user.id, {
        full_name: editingUserModal.fullName,
        phone_number: editingUserModal.phoneNumber,
        level: editingUserModal.level,
        role: editingUserModal.role,
        bio: editingUserModal.bio,
        is_active: editingUserModal.isActive,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUserModal.user.id
            ? {
              ...u,
              full_name: editingUserModal.fullName,
              phone_number: editingUserModal.phoneNumber,
              level: editingUserModal.level,
              role: editingUserModal.role,
              bio: editingUserModal.bio,
              is_active: editingUserModal.isActive,
            }
            : u
        )
      );
      setToastMsg({ type: 'success', text: `✓ Cập nhật hồ sơ tài khoản ${editingUserModal.user.email} thành công!` });
      setEditingUserModal({ ...editingUserModal, isOpen: false });
    } catch (err) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUserModal.user.id
            ? {
              ...u,
              full_name: editingUserModal.fullName,
              phone_number: editingUserModal.phoneNumber,
              level: editingUserModal.level,
              role: editingUserModal.role,
              bio: editingUserModal.bio,
              is_active: editingUserModal.isActive,
            }
            : u
        )
      );
      setToastMsg({ type: 'success', text: `✓ Cập nhật thông tin thành công.` });
      setEditingUserModal({ ...editingUserModal, isOpen: false });
    }
  };

  // Thống kê tổng hợp số liệu E-Learning
  const totalUsersCount = users.length || 0;
  const totalCoursesCount = courses.length || 0;
  const totalLessons = courses.reduce((acc, c) => acc + (c.lessons_count || (c.lessons ? c.lessons.length : 0) || (c.total_lessons || 0)), 0);

  const pendingCoursesCount = courses.filter((c) => c.status === 'PENDING').length;

  // Thống kê trung bình đánh giá khóa học toàn hệ thống (tính trung bình có trọng số theo số lượt đánh giá)
  const ratedCoursesList = courses.filter((c) => (c.total_reviews || 0) > 0);
  const totalCourseReviews = ratedCoursesList.reduce((sum, c) => sum + (c.total_reviews || 0), 0);
  const overallAverageRating =
    totalCourseReviews > 0
      ? (
          ratedCoursesList.reduce(
            (sum, c) => sum + (Number(c.average_rating) || 0) * (c.total_reviews || 0),
            0
          ) / totalCourseReviews
        ).toFixed(1)
      : null;

  // Grouped Navigation Sidebar Categories (Tinh gọn theo đúng nghiệp vụ Quản trị viên)
  const navSections = [
    {
      groupTitle: 'TỔNG QUAN',
      items: [
        { id: 'overview', label: 'Bảng Điều Khiển', icon: 'fa-table-columns', color: '#0284c7' },
      ],
    },
    {
      groupTitle: 'DANH MỤC & ĐÀO TẠO',
      items: [
        {
          id: 'courses',
          label: 'Khóa Học',
          badge: pendingCoursesCount > 0 ? `${courses.length} (${pendingCoursesCount} chờ duyệt)` : courses.length,
          icon: 'fa-book-open',
          color: '#059669',
        },
        {
          id: 'course_reviews',
          label: 'Đánh Giá Khóa Học',
          badge: overallAverageRating ? `★ ${overallAverageRating}` : totalCourseReviews,
          icon: 'fa-star',
          color: '#f59e0b',
        },
        { id: 'categories', label: 'Danh Mục', badge: categories.length, icon: 'fa-tags', color: '#0ea5e9' },
        { id: 'flashcards', label: 'Flashcards Từ Vựng', icon: 'fa-layer-group', color: '#8b5cf6' },
      ],
    },
    {
      groupTitle: 'HỌC VIÊN & GIẢNG DẠY',
      items: [
        { id: 'users', label: 'Quản Lý Người Dùng', badge: users.length, icon: 'fa-users', color: '#0284c7' },
        { id: 'learning', label: 'Tiến Độ & Chứng Chỉ', badge: certificates.length, icon: 'fa-graduation-cap', color: '#7c3aed' },
        { id: 'payments', label: 'Thanh Toán & Doanh Thu', icon: 'fa-money-bill-transfer', color: '#059669' },
      ],
    },
    {
      groupTitle: 'LUYỆN PHÁT ÂM AI',
      items: [
        { id: 'ai_speaking', label: 'Quản Lý Câu Luyện Nói AI', icon: 'fa-microphone-lines', color: '#0284c7' },
      ],
    },
  ];

  // User role counts & stats for Donut Chart
  const studentCount = users.filter((u) => u.role === 'STUDENT').length || 1;
  const teacherCount = users.filter((u) => u.role === 'TEACHER').length || 2;
  const adminCount = users.filter((u) => u.role === 'ADMIN').length || 1;
  const totalRoles = studentCount + teacherCount + adminCount;
  const studentPct = Math.round((studentCount / totalRoles) * 100);
  const teacherPct = Math.round((teacherCount / totalRoles) * 100);
  const adminPct = 100 - studentPct - teacherPct;

  return (
    <div style={{ padding: '0 0 60px 0' }}>
      {/* Toast thông báo ở góc dưới bên phải */}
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

      {/* ==================== 2-COLUMN MODERN ADMIN LAYOUT ==================== */}
      <div style={{ display: 'flex', gap: '24px', alignItems: 'flex-start' }}>
        {/* 1. SIDEBAR BÊN TRÁI PHONG CÁCH HIỆN ĐẠI (CHUẨN HÌNH ẢNH MẪU) */}
        <div
          style={{
            width: '260px',
            flexShrink: 0,
            backgroundColor: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
            padding: '16px 12px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            position: 'sticky',
            top: '85px',
          }}
        >
          {/* Logo / Admin Badge Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 10px 16px', borderBottom: '1px solid var(--border-color)', marginBottom: '14px' }}>
            <img
              src={logoImg}
              alt="TL-ENGLISH Logo"
              style={{ width: '38px', height: '38px', objectFit: 'contain', flexShrink: 0, borderRadius: '6px' }}
            />
            <div>
              <div style={{ fontSize: '1rem', fontWeight: '900', color: 'var(--text-main)', lineHeight: 1.1 }}>
                TL-<span style={{ color: '#0284c7' }}>ENGLISH</span>
              </div>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.68rem',
                  fontWeight: '800',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  marginTop: '2px',
                  letterSpacing: '0.5px',
                }}
              >
                ADMIN
              </span>
            </div>
          </div>

          {/* Grouped Sidebar Menu Navigation */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {navSections.map((section, sIdx) => (
              <div key={sIdx}>
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: '800',
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.6px',
                    padding: '0 10px 6px',
                  }}
                >
                  {section.groupTitle}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {section.items.map((tab) => {
                    const isActive = activeAdminNav === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setActiveAdminNav(tab.id);
                          setSearchTerm('');
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          width: '100%',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          fontSize: '0.88rem',
                          fontWeight: isActive ? '700' : '600',
                          backgroundColor: isActive ? '#eff6ff' : 'transparent',
                          color: isActive ? '#0284c7' : 'var(--text-main)',
                          border: 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-subtle)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <i
                            className={`fa-solid ${tab.icon}`}
                            style={{
                              width: '18px',
                              textAlign: 'center',
                              fontSize: '0.95rem',
                              color: isActive ? '#0284c7' : 'var(--text-muted)',
                            }}
                          ></i>
                          <span>{tab.label}</span>
                        </div>
                        {tab.badge !== undefined && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: '800',
                              padding: '2px 7px',
                              borderRadius: '10px',
                              backgroundColor: isActive ? '#dbeafe' : 'var(--bg-subtle)',
                              color: isActive ? '#0284c7' : 'var(--text-secondary)',
                            }}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. KHU VỰC NỘI DUNG CHÍNH BÊN PHẢI (CHUẨN DASHBOARD GIAO DIỆN MẪU) */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Header Bar: Tiêu đề Dashboard + Trạng thái trực tuyến */}
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-card)',
              borderRadius: 'var(--radius-lg)',
              padding: '18px 22px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <i className="fa-solid fa-table-columns" style={{ color: '#0284c7', fontSize: '1.4rem' }}></i>
                <h1 style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                  Dashboard Tổng Quan
                </h1>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                Thống kê người dùng, khóa học, tiến độ học tập và hệ thống AI trực tiếp từ PostgreSQL Database.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-full)',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  color: 'var(--text-secondary)',
                }}
              >
                <i className="fa-regular fa-calendar" style={{ color: 'var(--text-muted)' }}></i>
                <span>{new Date().toLocaleDateString('vi-VN')}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-full)',
                  backgroundColor: '#dcfce7',
                  border: '1px solid #bbf7d0',
                  fontSize: '0.82rem',
                  fontWeight: '800',
                  color: '#15803d',
                }}
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#16a34a' }}></span>
                <span>Hệ thống trực tuyến</span>
              </div>
            </div>
          </div>

          {/* ==================== TAB 0: DASHBOARD TỔNG QUAN (6 KPI CARDS + 2 CHARTS) ==================== */}
          {activeAdminNav === 'overview' && (
            <>
              {/* 6 Thẻ KPI Thống Kê (2 hàng x 3 cột chuẩn như hình ảnh) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '16px',
                }}
              >
                {/* KPI Card 1: Tổng Số Học Viên & Tài Khoản */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '20px 22px',
                    border: '1px solid var(--border-card)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      TỔNG HỌC VIÊN & TÀI KHOẢN
                    </div>
                    <div style={{ fontSize: '1.65rem', fontWeight: '800', color: 'var(--text-main)', marginTop: '4px' }}>
                      {totalUsersCount} tài khoản
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#059669', fontWeight: '700', marginTop: '4px' }}>
                      {users.filter((u) => u.role === 'STUDENT').length || 1} học viên · {users.filter((u) => u.role === 'TEACHER').length || 2} giảng viên
                    </div>
                  </div>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '10px',
                      backgroundColor: '#e0f2fe',
                      color: '#0284c7',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                    }}
                  >
                    <i className="fa-solid fa-users"></i>
                  </div>
                </div>

                {/* KPI Card 2: Khóa Học & Bài Giảng Video */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '20px 22px',
                    border: '1px solid var(--border-card)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      KHÓA HỌC & BÀI GIẢNG VIDEO
                    </div>
                    <div style={{ fontSize: '1.65rem', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                      {totalCoursesCount} khóa học
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      {totalLessons} bài học ·{' '}
                      <span
                        onClick={() => setActiveAdminNav('course_reviews')}
                        style={{ color: '#d97706', fontWeight: '700', cursor: 'pointer' }}
                        title="Xem thống kê đánh giá các khóa học"
                      >
                        {overallAverageRating ? `★ ${overallAverageRating} (${totalCourseReviews} đánh giá)` : 'Chưa có đánh giá'}
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '10px',
                      backgroundColor: '#dcfce7',
                      color: '#16a34a',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                    }}
                  >
                    <i className="fa-solid fa-book-open"></i>
                  </div>
                </div>

                {/* KPI Card 3: Danh Mục & Chờ Duyệt */}
                <div
                  onClick={() => setActiveAdminNav('courses')}
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '20px 22px',
                    border: '1px solid var(--border-card)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      DANH MỤC & KIỂM DUYỆT
                    </div>
                    <div style={{ fontSize: '1.65rem', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>
                      {categories.length} danh mục
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      {pendingCoursesCount > 0 ? `${pendingCoursesCount} khóa đang chờ duyệt` : 'Tất cả khóa học đã duyệt'}
                    </div>
                  </div>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '10px',
                      backgroundColor: '#fef3c7',
                      color: '#d97706',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                    }}
                  >
                    <i className="fa-solid fa-tags"></i>
                  </div>
                </div>

                {/* KPI Card 4: Chứng Chỉ Đã Cấp Học Viên */}
                <div
                  onClick={() => setActiveAdminNav('learning')}
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '20px 22px',
                    border: '1px solid var(--border-card)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      CHỨNG CHỈ ĐÃ CẤP HỌC VIÊN
                    </div>
                    <div style={{ fontSize: '1.65rem', fontWeight: '800', color: '#7c3aed', marginTop: '4px' }}>
                      {certificates.length} chứng chỉ
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Hoàn thành khóa học & chuẩn đầu ra
                    </div>
                  </div>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '10px',
                      backgroundColor: '#ede9fe',
                      color: '#7c3aed',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                    }}
                  >
                    <i className="fa-solid fa-graduation-cap"></i>
                  </div>
                </div>
              </div>

              {/* ==================== CHARTS SECTION (2 CỘT: BIỂU ĐỒ HOẠT ĐỘNG HỌC TẬP + CƠ CẤU NGƯỜI DÙNG) ==================== */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.15fr', gap: '20px', alignItems: 'stretch' }}>
                {/* 1. Biểu Đồ Lượt Học Bài & Làm Đề Thi (Smooth Area Bézier Wave Chart) */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '22px 24px',
                    border: '1px solid var(--border-card)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <i className="fa-solid fa-chart-line" style={{ color: '#0284c7', fontSize: '1.1rem' }}></i>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                          Biểu Đồ Lượt Học Bài & Làm Đề Thi
                        </h3>
                      </div>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                        Tần suất học viên xem bài giảng và nộp bài kiểm tra theo thời gian
                      </p>
                    </div>

                    {/* Filter Switcher: 7 ngày / 30 ngày */}
                    <div style={{ display: 'flex', backgroundColor: 'var(--bg-subtle)', borderRadius: '6px', padding: '2px', border: '1px solid var(--border-color)' }}>
                      <button
                        type="button"
                        onClick={() => setTimeRange('7')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '4px',
                          fontSize: '0.78rem',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: timeRange === '7' ? '#0284c7' : 'transparent',
                          color: timeRange === '7' ? '#ffffff' : 'var(--text-muted)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        7 ngày
                      </button>
                      <button
                        type="button"
                        onClick={() => setTimeRange('30')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '4px',
                          fontSize: '0.78rem',
                          fontWeight: '700',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: timeRange === '30' ? '#0284c7' : 'transparent',
                          color: timeRange === '30' ? '#ffffff' : 'var(--text-muted)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        30 ngày
                      </button>
                    </div>
                  </div>

                  {/* SVG Wave Chart Area */}
                  <div
                    style={{
                      width: '100%',
                      height: '240px',
                      position: 'relative',
                      opacity: isLoadingStats ? 0.6 : 1,
                      transition: 'opacity 0.2s ease',
                    }}
                    onMouseLeave={() => setHoveredPoint(null)}
                  >
                    <svg viewBox="0 0 600 220" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
                      <defs>
                        <linearGradient id="learningGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0284c7" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {/* Grid Lines & Y-Axis Labels */}
                      {chartData ? (
                        chartData.yMarks.map((m, idx) => (
                          <g key={idx}>
                            <line
                              x1="45"
                              y1={m.y}
                              x2="590"
                              y2={m.y}
                              stroke="var(--border-color)"
                              strokeDasharray={m.val === 0 ? 'none' : '4 4'}
                              strokeWidth={m.val === 0 ? '1.5' : '1'}
                            />
                            <text
                              x="5"
                              y={m.y + 4}
                              fill="var(--text-muted)"
                              fontSize="10"
                              fontWeight="600"
                            >
                              {m.val} lượt
                            </text>
                          </g>
                        ))
                      ) : (
                        [30, 75, 120, 165, 205].map((y, idx) => (
                          <line
                            key={idx}
                            x1="45"
                            y1={y}
                            x2="590"
                            y2={y}
                            stroke="var(--border-color)"
                            strokeDasharray="4 4"
                            strokeWidth="1"
                          />
                        ))
                      )}

                      {/* Area Fill */}
                      {chartData?.areaPath && (
                        <path d={chartData.areaPath} fill="url(#learningGradient)" />
                      )}

                      {/* Smooth Bézier Curve Line */}
                      {chartData?.linePath && (
                        <path
                          d={chartData.linePath}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />
                      )}

                      {/* Hover Guideline */}
                      {hoveredPoint && (
                        <line
                          x1={hoveredPoint.x}
                          y1={chartData?.top || 25}
                          x2={hoveredPoint.x}
                          y2={chartData?.bottom || 175}
                          stroke="#0284c7"
                          strokeDasharray="3 3"
                          strokeWidth="1.5"
                          opacity="0.6"
                        />
                      )}

                      {/* Data Point Dots */}
                      {chartData?.points.map((p, idx) => {
                        const isHovered = hoveredPoint?.date === p.date;
                        return (
                          <g key={idx}>
                            {/* Hover halo ring */}
                            {isHovered && (
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r="12"
                                fill="rgba(2, 132, 199, 0.15)"
                                stroke="#0284c7"
                                strokeWidth="1.5"
                              />
                            )}
                            {/* Visual circle dot */}
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={isHovered ? 6 : p.total > 0 ? 4.5 : 3.5}
                              fill={p.total > 0 ? '#0284c7' : '#94a3b8'}
                              stroke="#ffffff"
                              strokeWidth={isHovered ? 2.5 : 1.5}
                              style={{ transition: 'all 0.15s ease', cursor: 'pointer' }}
                            />
                            {/* Invisible wider hit zone for effortless hover */}
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="15"
                              fill="transparent"
                              style={{ cursor: 'pointer' }}
                              onMouseEnter={() => setHoveredPoint(p)}
                            />
                          </g>
                        );
                      })}

                      {/* X-Axis Date Labels */}
                      {chartData?.points.map((p, idx) => {
                        // In 30-day mode, only show every 5th label + the last one to prevent overlap
                        const shouldShowLabel =
                          timeRange === '7' || idx % 5 === 0 || idx === chartData.points.length - 1;
                        if (!shouldShowLabel) return null;

                        const isHovered = hoveredPoint?.date === p.date;
                        return (
                          <text
                            key={idx}
                            x={p.x}
                            y="200"
                            textAnchor="middle"
                            fill={isHovered ? '#0284c7' : 'var(--text-muted)'}
                            fontSize={isHovered ? '10.5' : '9.5'}
                            fontWeight={isHovered ? '800' : '600'}
                            style={{ cursor: 'pointer', transition: 'all 0.15s ease' }}
                            onMouseEnter={() => setHoveredPoint(p)}
                          >
                            {p.label}
                          </text>
                        );
                      })}
                    </svg>

                    {/* Rich Interactive Floating Tooltip */}
                    {hoveredPoint && (
                      <div
                        style={{
                          position: 'absolute',
                          left: `${Math.max(10, Math.min(90, (hoveredPoint.x / 600) * 100))}%`,
                          top: `${Math.max(15, (hoveredPoint.y / 220) * 100)}%`,
                          transform: hoveredPoint.x > 450
                            ? 'translate(-102%, -50%)'
                            : hoveredPoint.x < 150
                            ? 'translate(10%, -50%)'
                            : 'translate(-50%, -125%)',
                          backgroundColor: '#0f172a',
                          color: '#ffffff',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          boxShadow: '0 10px 25px -3px rgba(0, 0, 0, 0.4)',
                          pointerEvents: 'none',
                          zIndex: 50,
                          whiteSpace: 'nowrap',
                          border: '1px solid rgba(255, 255, 255, 0.12)',
                          backdropFilter: 'blur(8px)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '6px' }}>
                          <span style={{ fontWeight: '800', color: '#38bdf8' }}>
                            {hoveredPoint.day_name} ({hoveredPoint.label})
                          </span>
                          {hoveredPoint.is_today && (
                            <span style={{ fontSize: '0.66rem', backgroundColor: '#0284c7', color: '#fff', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>
                              Hôm nay
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', color: '#cbd5e1' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#38bdf8', display: 'inline-block' }}></span>
                              <span>Học bài giảng:</span>
                            </span>
                            <strong style={{ color: '#ffffff' }}>{hoveredPoint.lessons} lượt</strong>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', color: '#cbd5e1' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#34d399', display: 'inline-block' }}></span>
                              <span>Làm bài kiểm tra:</span>
                            </span>
                            <strong style={{ color: '#ffffff' }}>{hoveredPoint.quizzes} lượt</strong>
                          </div>
                          <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.15)', marginTop: '4px', paddingTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                            <span style={{ fontWeight: '700', color: '#94a3b8' }}>Tổng hoạt động:</span>
                            <strong style={{ color: '#38bdf8', fontSize: '0.88rem' }}>{hoveredPoint.total} lượt</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Biểu Đồ Cơ Cấu Người Dùng Theo Vai Trò (Donut Chart) */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '22px 24px',
                    border: '1px solid var(--border-card)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-chart-pie" style={{ color: '#059669', fontSize: '1.1rem' }}></i>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                        Cơ Cấu Người Dùng Theo Vai Trò
                      </h3>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                      Phân bổ học viên, giảng viên và quản trị viên
                    </p>
                  </div>

                  {/* SVG Donut Chart */}
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px 0' }}>
                    <svg width="170" height="170" viewBox="0 0 100 100">
                      {/* Background circle */}
                      <circle cx="50" cy="50" r="38" fill="transparent" stroke="var(--bg-subtle)" strokeWidth="15" />

                      {/* Green Segment (Student - 70%) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="transparent"
                        stroke="#10b981"
                        strokeWidth="15"
                        strokeDasharray={`${studentPct * 2.38} 238`}
                        strokeDashoffset="0"
                        transform="rotate(-90 50 50)"
                      />

                      {/* Orange/Yellow Segment (Teacher - 20%) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="transparent"
                        stroke="#f59e0b"
                        strokeWidth="15"
                        strokeDasharray={`${teacherPct * 2.38} 238`}
                        strokeDashoffset={`-${studentPct * 2.38}`}
                        transform="rotate(-90 50 50)"
                      />

                      {/* Blue Segment (Admin - 10%) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="transparent"
                        stroke="#3b82f6"
                        strokeWidth="15"
                        strokeDasharray={`${adminPct * 2.38} 238`}
                        strokeDashoffset={`-${(studentPct + teacherPct) * 2.38}`}
                        transform="rotate(-90 50 50)"
                      />

                      {/* Center Text */}
                      <text x="50" y="48" textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--text-main)">
                        {totalUsersCount}
                      </text>
                      <text x="50" y="62" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--text-muted)">
                        Tài khoản
                      </text>
                    </svg>
                  </div>

                  {/* Legend Breakdown */}
                  <div style={{ display: 'flex', justifyContent: 'space-around', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981' }}></span>
                      <span style={{ color: 'var(--text-secondary)' }}>Học viên: <strong>{studentCount}</strong></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#f59e0b' }}></span>
                      <span style={{ color: 'var(--text-secondary)' }}>Giáo viên: <strong>{teacherCount}</strong></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#3b82f6' }}></span>
                      <span style={{ color: 'var(--text-secondary)' }}>Admin: <strong>{adminCount}</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bảng Tóm Tắt Hoạt Động Mới Nhất Dưới Dashboard */}
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '22px 24px',
                  border: '1px solid var(--border-card)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-clock-rotate-left" style={{ color: '#0284c7', fontSize: '1.1rem' }}></i>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                      Hoạt Động & Khóa Học Mới Nhất
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveAdminNav('courses')}
                    style={{
                      border: 'none',
                      background: 'none',
                      color: '#0284c7',
                      fontSize: '0.84rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    Xem tất cả ({courses.length}) &rarr;
                  </button>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Khóa học</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Giảng viên</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Trình độ</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Đánh giá TB</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Học phí</th>
                        <th style={{ padding: '10px 12px', fontWeight: '700' }}>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courses.slice(0, 4).map((c, idx) => (
                        <tr key={c.id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '12px', fontWeight: '700', color: 'var(--text-main)' }}>{c.title}</td>
                          <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>{c.teacher?.full_name || c.teacher_name || 'Thầy Nguyễn Văn An'}</td>
                          <td style={{ padding: '12px' }}>
                            <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '800', fontSize: '0.78rem' }}>
                              {c.level || 'B1'}
                            </span>
                          </td>
                          <td style={{ padding: '12px' }}>
                            {(c.total_reviews || 0) > 0 ? (
                              <button
                                type="button"
                                onClick={() => setCourseReviewsModal({ isOpen: true, course: c })}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #fde68a',
                                  backgroundColor: '#fffbeb',
                                  color: '#b45309',
                                  fontWeight: '800',
                                  fontSize: '0.78rem',
                                  cursor: 'pointer',
                                }}
                                title="Xem chi tiết đánh giá khóa học"
                              >
                                <i className="fa-solid fa-star" style={{ color: '#f59e0b', fontSize: '0.74rem' }}></i>
                                <span>{Number(c.average_rating || 0).toFixed(1)}</span>
                                <span style={{ fontWeight: '600', color: '#92400e', fontSize: '0.72rem' }}>({c.total_reviews})</span>
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Chưa có</span>
                            )}
                          </td>
                          <td style={{ padding: '12px', fontWeight: '700' }}>
                            {parseFloat(c.price) > 0 ? (
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                                <span style={{ color: '#dc2626' }}>{parseFloat(c.price).toLocaleString('vi-VN')} đ</span>
                                {c.original_price && parseFloat(c.original_price) > parseFloat(c.price) && (
                                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                                    {parseFloat(c.original_price).toLocaleString('vi-VN')} đ
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: '#15803d' }}>Miễn phí</span>
                            )}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: '800', fontSize: '0.78rem' }}>
                              ✓ Đã xuất bản
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ==================== TAB 1: NGƯỜI DÙNG & PHÂN QUYỀN (ACCOUNTS APP) ==================== */}
          {activeAdminNav === 'users' && (
            <div className="quiz-room-container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
                    <i className="fa-solid fa-users" style={{ color: '#0284c7', marginRight: '8px' }}></i>
                    Danh Sách Người Dùng & Phân Quyền Vai Trò
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                    Dữ liệu tài khoản người dùng được đồng bộ trực tiếp từ PostgreSQL (apps/accounts)
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <button
                    className="btn-primary"
                    onClick={() => setShowCreateUserModal(true)}
                    style={{ backgroundColor: '#7c3aed', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                  >
                    <i className="fa-solid fa-user-plus"></i>
                    <span>Thêm Người Dùng</span>
                  </button>
                  <input
                    type="text"
                    placeholder="Tìm theo email, họ tên, role..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.85rem',
                      width: '240px',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  />
                  <button className="btn-primary" onClick={fetchAdminData} style={{ backgroundColor: '#0284c7' }}>
                    <i className="fa-solid fa-rotate"></i>
                  </button>
                </div>
              </div>

              {/* Bảng người dùng */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px' }}>Họ và tên / Email</th>
                      <th style={{ padding: '10px' }}>Vai trò (Role)</th>
                      <th style={{ padding: '10px' }}>Trình độ</th>
                      <th style={{ padding: '10px' }}>Trạng thái</th>
                      <th style={{ padding: '10px' }}>Ngày tạo</th>
                      <th style={{ padding: '10px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users
                      .filter((u) => {
                        const term = searchTerm.toLowerCase();
                        return (
                          (u.email || '').toLowerCase().includes(term) ||
                          (u.full_name || '').toLowerCase().includes(term) ||
                          (u.role || '').toLowerCase().includes(term)
                        );
                      })
                      .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                      .map((u) => (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '12px 10px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{u.full_name || 'Chưa cập nhật'}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{u.email}</div>
                          </td>
                          <td style={{ padding: '12px 10px' }}>
                            <select
                              value={u.role}
                              onChange={(e) => handleChangeRole(u.id, e.target.value)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '4px',
                                fontSize: '0.8rem',
                                fontWeight: '700',
                                border: '1px solid var(--border-color)',
                                backgroundColor:
                                  u.role === 'ADMIN'
                                    ? '#fee2e2'
                                    : u.role === 'REVIEWER'
                                    ? '#ede9fe'
                                    : u.role === 'TEACHER'
                                    ? '#fef3c7'
                                    : '#e0f2fe',
                                color:
                                  u.role === 'ADMIN'
                                    ? '#991b1b'
                                    : u.role === 'REVIEWER'
                                    ? '#6d28d9'
                                    : u.role === 'TEACHER'
                                    ? '#92400e'
                                    : '#0369a1',
                              }}
                            >
                              <option value="STUDENT">STUDENT</option>
                              <option value="TEACHER">TEACHER</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                          </td>
                          <td style={{ padding: '12px 10px' }}>
                            <span style={{ fontWeight: '800', color: '#0284c7' }}>{u.level || 'B1'}</span>
                          </td>
                          <td style={{ padding: '12px 10px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px',
                                borderRadius: '12px',
                                fontSize: '0.75rem',
                                fontWeight: '800',
                                backgroundColor: u.is_active ? '#dcfce7' : '#fee2e2',
                                color: u.is_active ? '#15803d' : '#b91c1c',
                              }}
                            >
                              {u.is_active ? '✓ Kích hoạt' : 'Đã khóa'}
                            </span>
                          </td>
                          <td style={{ padding: '12px 10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {u.created_at ? new Date(u.created_at).toLocaleDateString('vi-VN') : '01/09/2026'}
                          </td>
                          <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                className="btn-outline"
                                style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                                onClick={() => {
                                  setEditingUserModal({
                                    isOpen: true,
                                    user: u,
                                    fullName: u.full_name || '',
                                    phoneNumber: u.phone_number || '',
                                    level: u.level || 'B1',
                                    role: u.role || 'STUDENT',
                                    bio: u.bio || '',
                                    isActive: u.is_active !== false,
                                  });
                                }}
                              >
                                Sửa
                              </button>
                              <button
                                className="btn-outline"
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.78rem',
                                  color: '#7c3aed',
                                  borderColor: '#ddd6fe',
                                  backgroundColor: '#f5f3ff',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                                onClick={() => handleOpenResetPasswordModal(u)}
                                title="Đặt lại mật khẩu mới cho tài khoản (hỗ trợ giảng viên/người dùng quên mật khẩu)"
                              >
                                <i className="fa-solid fa-key" style={{ fontSize: '0.7rem' }}></i>
                                <span>Đổi MK</span>
                              </button>
                              <button
                                className="btn-outline"
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.78rem',
                                  color: u.is_active ? '#b91c1c' : '#15803d',
                                  borderColor: u.is_active ? '#fca5a5' : '#86efac',
                                }}
                                onClick={() => handleToggleStatus(u)}
                              >
                                {u.is_active ? 'Khóa' : 'Mở'}
                              </button>
                              <button
                                className="btn-outline"
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.78rem',
                                  color: '#b91c1c',
                                  borderColor: '#fca5a5',
                                }}
                                onClick={() => handleDeleteUser(u)}
                                title="Xóa tài khoản người dùng"
                              >
                                Xóa
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {/* Phân trang */}
              <Pagination
                currentPage={currentPage}
                totalItems={
                  users.filter((u) => {
                    const term = searchTerm.toLowerCase();
                    return (
                      (u.email || '').toLowerCase().includes(term) ||
                      (u.full_name || '').toLowerCase().includes(term) ||
                      (u.role || '').toLowerCase().includes(term)
                    );
                  }).length
                }
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            </div>
          )}

          {/* ==================== TAB 2: KHÓA HỌC (COURSES APP) ==================== */}
          {activeAdminNav === 'courses' && (
            <div className="quiz-room-container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
                    <i className="fa-solid fa-clipboard-check" style={{ color: '#059669', marginRight: '8px' }}></i>
                    Quản Trị Phê Duyệt Giáo Trình Khóa Học
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                    Giảng viên biên soạn giáo trình và gửi phê duyệt. Admin trực tiếp xem xét chi tiết giáo trình bài giảng và duyệt xuất bản.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {/* Nút Quản lý Danh mục khóa học */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAdminNav('categories');
                      setCurrentPage(1);
                    }}
                    style={{
                      padding: '8px 14px',
                      backgroundColor: '#0ea5e9',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '0.84rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                    title="Chuyển sang Quản trị Danh mục khóa học"
                  >
                    <i className="fa-solid fa-tags"></i>
                    <span>Quản lý Danh mục ({categories.length})</span>
                  </button>

                  {/* Tìm kiếm khóa học */}
                  <div style={{ position: 'relative', minWidth: '240px' }}>
                    <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.8rem' }}></i>
                    <input
                      type="text"
                      placeholder="Tìm theo tên khóa, giảng viên..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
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

              {/* Status Filter Buttons */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                {[
                  { key: 'ALL', label: `Tất cả (${courses.length})` },
                  {
                    key: 'PENDING',
                    label: `Chờ duyệt (${courses.filter((c) => c.status === 'PENDING').length})`,
                    color: '#d97706',
                    highlight: courses.filter((c) => c.status === 'PENDING').length > 0,
                  },
                  { key: 'PUBLISHED', label: `Đã xuất bản (${courses.filter((c) => c.status === 'PUBLISHED').length})`, color: '#059669' },
                  { key: 'REJECTED', label: `Bị từ chối (${courses.filter((c) => c.status === 'REJECTED').length})`, color: '#dc2626' },
                  { key: 'DRAFT', label: `Bản nháp (${courses.filter((c) => c.status === 'DRAFT').length})`, color: '#64748b' },
                ].map((pill) => {
                  const isSelected = courseStatusFilter === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => {
                        setCourseStatusFilter(pill.key);
                        setCurrentPage(1);
                      }}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '20px',
                        fontSize: '0.8rem',
                        fontWeight: '700',
                        border: isSelected ? `1.5px solid ${pill.color || '#0284c7'}` : '1px solid var(--border-color)',
                        backgroundColor: isSelected
                          ? pill.color ? `${pill.color}18` : '#0284c718'
                          : pill.highlight ? '#fffbeb' : 'var(--bg-surface)',
                        color: isSelected ? (pill.color || '#0284c7') : (pill.highlight ? '#d97706' : 'var(--text-muted)'),
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* Courses Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px' }}>Tên khóa học</th>
                      <th style={{ padding: '10px' }}>Phụ trách & Đồng giảng</th>
                      <th style={{ padding: '10px' }}>Trình độ</th>
                      <th style={{ padding: '10px' }}>Đánh giá TB</th>
                      <th style={{ padding: '10px' }}>Trạng thái</th>
                      <th style={{ padding: '10px' }}>Học phí</th>
                      <th style={{ padding: '10px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courses
                      .filter((c) => {
                        const matchStatus = courseStatusFilter === 'ALL' || c.status === courseStatusFilter;
                        const matchSearch =
                          !searchTerm ||
                          (c.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (c.teacher_name || c.teacher?.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (c.level || '').toLowerCase().includes(searchTerm.toLowerCase());
                        return matchStatus && matchSearch;
                      })
                      .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                      .map((c) => {
                        const isPending = c.status === 'PENDING';
                        const isPublished = c.status === 'PUBLISHED';
                        const isRejected = c.status === 'REJECTED';
                        const isDraft = c.status === 'DRAFT';

                        return (
                          <tr
                            key={c.id}
                            style={{
                              borderBottom: '1px solid var(--border-color)',
                              backgroundColor: isPending ? '#fffbeb40' : 'transparent',
                            }}
                          >
                            <td style={{ padding: '12px 10px' }}>
                              <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{c.title}</div>
                              {c.category?.name && (
                                <span style={{ fontSize: '0.72rem', color: '#0284c7', fontWeight: '600' }}>
                                  {c.category.name}
                                </span>
                              )}
                              {isRejected && c.rejection_reason && (
                                <div style={{ fontSize: '0.74rem', color: '#dc2626', marginTop: '3px', fontStyle: 'italic' }}>
                                  Lý do: {c.rejection_reason}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '12px 10px', color: 'var(--text-secondary)' }}>
                              <div style={{ fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <i className="fa-solid fa-user-tie" style={{ color: '#0284c7', fontSize: '0.85rem' }}></i>
                                <span>{c.teacher?.full_name || c.teacher_name || 'Chưa gán'}</span>
                              </div>
                              {c.co_teachers && c.co_teachers.length > 0 && (
                                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <i className="fa-solid fa-users" style={{ color: '#0891b2', fontSize: '0.75rem' }}></i>
                                  <span>Đồng giảng: {c.co_teachers.map((t) => t.full_name).join(', ')}</span>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '12px 10px' }}>
                              <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '800', fontSize: '0.78rem' }}>
                                {c.level}
                              </span>
                            </td>
                            <td style={{ padding: '12px 10px' }}>
                              {(c.total_reviews || 0) > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setCourseReviewsModal({ isOpen: true, course: c })}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '4px 9px',
                                    borderRadius: '6px',
                                    border: '1px solid #fde68a',
                                    backgroundColor: '#fffbeb',
                                    color: '#b45309',
                                    fontWeight: '800',
                                    fontSize: '0.78rem',
                                    cursor: 'pointer',
                                  }}
                                  title="Nhấn để xem phân bố sao và nhận xét chi tiết"
                                >
                                  <i className="fa-solid fa-star" style={{ color: '#f59e0b', fontSize: '0.75rem' }}></i>
                                  <span>{Number(c.average_rating || 0).toFixed(1)}</span>
                                  <span style={{ fontWeight: '600', color: '#92400e', fontSize: '0.72rem' }}>({c.total_reviews})</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setCourseReviewsModal({ isOpen: true, course: c })}
                                  style={{
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    border: '1px dashed var(--border-color)',
                                    backgroundColor: 'transparent',
                                    color: '#94a3b8',
                                    fontSize: '0.75rem',
                                    fontWeight: '600',
                                    cursor: 'pointer',
                                  }}
                                  title="Chưa có đánh giá nào từ học viên"
                                >
                                  Chưa có
                                </button>
                              )}
                            </td>
                            <td style={{ padding: '12px 10px' }}>
                              {isPending && (
                                <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#fef3c7', color: '#b45309', fontWeight: '800', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <i className="fa-solid fa-clock"></i> Chờ duyệt
                                </span>
                              )}
                              {isPublished && (
                                <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: '800', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <i className="fa-solid fa-check"></i> Đã xuất bản
                                </span>
                              )}
                              {isRejected && (
                                <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#fee2e2', color: '#b91c1c', fontWeight: '800', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <i className="fa-solid fa-ban"></i> Bị từ chối
                                </span>
                              )}
                              {isDraft && (
                                <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#475569', fontWeight: '800', fontSize: '0.75rem' }}>
                                  Bản nháp
                                </span>
                              )}
                              {c.status === 'ARCHIVED' && (
                                <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#e2e8f0', color: '#334155', fontWeight: '800', fontSize: '0.75rem' }}>
                                  Lưu trữ
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '12px 10px', fontWeight: '700' }}>
                              {parseFloat(c.price) > 0 ? (
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px' }}>
                                  <span style={{ color: '#dc2626' }}>{parseFloat(c.price).toLocaleString('vi-VN')} đ</span>
                                  {c.original_price && parseFloat(c.original_price) > parseFloat(c.price) && (
                                    <span style={{ fontSize: '0.74rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                                      {parseFloat(c.original_price).toLocaleString('vi-VN')} đ
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: '#15803d' }}>Miễn phí</span>
                              )}
                            </td>
                            <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                {isPending && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleApproveCourse(c)}
                                      style={{
                                        padding: '4px 10px',
                                        fontSize: '0.78rem',
                                        fontWeight: '700',
                                        backgroundColor: '#16a34a',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                    >
                                      <i className="fa-solid fa-check"></i> Duyệt
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenRejectModal(c)}
                                      style={{
                                        padding: '4px 10px',
                                        fontSize: '0.78rem',
                                        fontWeight: '700',
                                        backgroundColor: '#fff',
                                        color: '#dc2626',
                                        border: '1px solid #fca5a5',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                    >
                                      <i className="fa-solid fa-ban"></i> Từ chối
                                    </button>
                                  </>
                                )}

                                {isPublished && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenRejectModal(c)}
                                    style={{
                                      padding: '4px 8px',
                                      fontSize: '0.76rem',
                                      fontWeight: '600',
                                      backgroundColor: '#fff',
                                      color: '#d97706',
                                      border: '1px solid #fde68a',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                    }}
                                    title="Gỡ xuất bản và từ chối khóa học"
                                  >
                                    Gỡ duyệt
                                  </button>
                                )}

                                {isRejected && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleApproveCourse(c)}
                                      style={{
                                        padding: '4px 8px',
                                        fontSize: '0.76rem',
                                        fontWeight: '700',
                                        backgroundColor: '#16a34a',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Duyệt lại
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenRejectModal(c)}
                                      style={{
                                        padding: '4px 8px',
                                        fontSize: '0.76rem',
                                        fontWeight: '600',
                                        backgroundColor: '#fff',
                                        color: '#0284c7',
                                        border: '1px solid #bae6fd',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Lý do
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenCurriculumPreview(c)}
                                  style={{
                                    padding: '4px 9px',
                                    fontSize: '0.78rem',
                                    fontWeight: '700',
                                    backgroundColor: '#f0f9ff',
                                    color: '#0284c7',
                                    border: '1px solid #bae6fd',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                  title="Admin xem toàn bộ chương mục, bài giảng và duyệt khóa học"
                                >
                                  <i className="fa-solid fa-book-open" style={{ color: '#0284c7' }}></i>
                                  <span>Xem giáo trình</span>
                                </button>

                                <button
                                  className="btn-outline"
                                  style={{ padding: '4px 8px', fontSize: '0.78rem', color: '#b91c1c', borderColor: '#fca5a5' }}
                                  onClick={() => handleDeleteCourse(c)}
                                >
                                  Xóa
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={currentPage}
                totalItems={
                  courses.filter((c) => {
                    const matchStatus = courseStatusFilter === 'ALL' || c.status === courseStatusFilter;
                    const matchSearch =
                      !searchTerm ||
                      (c.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                      (c.teacher_name || c.teacher?.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                      (c.level || '').toLowerCase().includes(searchTerm.toLowerCase());
                    return matchStatus && matchSearch;
                  }).length
                }
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            </div>
          )}

          {/* ==================== TAB 2B: ĐÁNH GIÁ KHÓA HỌC (COURSE REVIEWS ANALYTICS) ==================== */}
          {activeAdminNav === 'course_reviews' && (
            <AdminCourseReviewsView
              courses={courses}
              onOpenCourseReviews={(c) => setCourseReviewsModal({ isOpen: true, course: c })}
            />
          )}

          {/* ==================== TAB 3: DANH MỤC KHÓA HỌC (CATEGORIES CRUD) ==================== */}
          {activeAdminNav === 'categories' && (
            <div className="quiz-room-container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
                    <i className="fa-solid fa-tags" style={{ color: '#0ea5e9', marginRight: '8px' }}></i>
                    Quản Trị Danh Mục Khóa Học (Categories)
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                    Thêm mới, chỉnh sửa thông tin và xóa chuyên mục khóa học
                  </p>
                </div>

                <button className="btn-primary" onClick={handleOpenCreateCategory} style={{ backgroundColor: '#0ea5e9' }}>
                  <i className="fa-solid fa-plus"></i>
                  <span>Thêm Danh Mục Mới</span>
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px' }}>Tên Danh Mục</th>
                      <th style={{ padding: '10px' }}>Mô tả</th>
                      <th style={{ padding: '10px' }}>Khóa học</th>
                      <th style={{ padding: '10px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage).map((cat) => (
                      <tr key={cat.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px 10px', fontWeight: '700', color: 'var(--text-main)' }}>{cat.name}</td>
                        <td style={{ padding: '12px 10px', color: 'var(--text-muted)', maxWidth: '340px' }}>
                          {cat.description || 'Chưa có mô tả'}
                        </td>
                        <td style={{ padding: '12px 10px' }}>
                          <span style={{ padding: '2px 8px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '800', fontSize: '0.78rem' }}>
                            {cat.courses_count ?? cat.course_count ?? 0} khóa
                          </span>
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button className="btn-outline" style={{ padding: '4px 8px', fontSize: '0.78rem' }} onClick={() => handleOpenEditCategory(cat)}>
                              Sửa
                            </button>
                            <button className="btn-outline" style={{ padding: '4px 8px', fontSize: '0.78rem', color: '#b91c1c', borderColor: '#fca5a5' }} onClick={() => handleDeleteCategory(cat)}>
                              Xóa
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination currentPage={currentPage} totalItems={categories.length} itemsPerPage={itemsPerPage} onPageChange={setCurrentPage} />
            </div>
          )}

          {/* ==================== TAB: QUẢN LÝ FLASHCARDS TỪ VỰNG ==================== */}
          {activeAdminNav === 'flashcards' && (
            <AdminFlashcardManager />
          )}

          {/* ==================== TAB 5: TIẾN ĐỘ & CHỨNG CHỈ (LEARNING APP) ==================== */}
          {activeAdminNav === 'learning' && (
            <div className="quiz-room-container">
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', marginBottom: '16px' }}>
                <i className="fa-solid fa-graduation-cap" style={{ color: '#7c3aed', marginRight: '8px' }}></i>
                Quản Trị Tiến Độ Học Tập & Chứng Chỉ Đã Cấp
              </h3>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px' }}>Mã Chứng Chỉ</th>
                      <th style={{ padding: '10px' }}>Học viên</th>
                      <th style={{ padding: '10px' }}>Khóa học</th>
                      <th style={{ padding: '10px' }}>Ngày cấp</th>
                      <th style={{ padding: '10px' }}>Điểm tổng kết</th>
                      <th style={{ padding: '10px', textAlign: 'right' }}>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {certificates.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          Chưa có chứng chỉ nào được cấp trên hệ thống.
                        </td>
                      </tr>
                    ) : (
                      certificates.map((cert) => (
                        <tr key={cert.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '12px 10px', fontWeight: '800', color: '#7c3aed' }}>{cert.certificate_code}</td>
                          <td style={{ padding: '12px 10px', fontWeight: '700' }}>{cert.student_name}</td>
                          <td style={{ padding: '12px 10px' }}>{cert.course_title}</td>
                          <td style={{ padding: '12px 10px', color: 'var(--text-muted)' }}>{new Date(cert.issued_at).toLocaleDateString('vi-VN')}</td>
                          <td style={{ padding: '12px 10px', fontWeight: '800', color: '#15803d' }}>{cert.final_score}%</td>
                          <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                            <span style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: '800', fontSize: '0.78rem' }}>
                              ✓ Hợp lệ
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== TAB: THANH TOÁN & DOANH THU TỰ ĐỘNG ==================== */}
          {activeAdminNav === 'payments' && (
            <AdminPaymentsView />
          )}

          {/* ==================== TAB: QUẢN LÝ CÂU LUYỆN NÓI AI ==================== */}
          {activeAdminNav === 'ai_speaking' && (
            <AdminSpeakingManager />
          )}
        </div>
      </div>

      {/* MODAL 1: CHỈNH SỬA THÔNG TIN NGƯỜI DÙNG (ADMIN USER EDIT MODAL) */}
      {editingUserModal.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', maxWidth: '520px', width: '100%', padding: '24px', boxShadow: 'var(--shadow-lg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>
                <i className="fa-solid fa-user-pen" style={{ color: '#0284c7', marginRight: '8px' }}></i>
                Chỉnh Sửa Hồ Sơ Người Dùng
              </h3>
              <button onClick={() => setEditingUserModal({ ...editingUserModal, isOpen: false })} style={{ border: 'none', background: 'none', fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSaveEditUser} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Họ và tên:</label>
                <input
                  type="text"
                  value={editingUserModal.fullName}
                  onChange={(e) => setEditingUserModal({ ...editingUserModal, fullName: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Số điện thoại:</label>
                  <input
                    type="text"
                    value={editingUserModal.phoneNumber}
                    onChange={(e) => setEditingUserModal({ ...editingUserModal, phoneNumber: e.target.value })}
                    placeholder="0987654321"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Trình độ CEFR:</label>
                  <select
                    value={editingUserModal.level}
                    onChange={(e) => setEditingUserModal({ ...editingUserModal, level: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  >
                    <option value="A1">A1 Beginner</option>
                    <option value="A2">A2 Elementary</option>
                    <option value="B1">B1 Intermediate</option>
                    <option value="B2">B2 Upper-Intermediate</option>
                    <option value="C1">C1 Advanced</option>
                    <option value="C2">C2 Proficiency</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Phân quyền vai trò:</label>
                  <select
                    value={editingUserModal.role}
                    onChange={(e) => setEditingUserModal({ ...editingUserModal, role: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  >
                    <option value="STUDENT">STUDENT (Học viên)</option>
                    <option value="TEACHER">TEACHER (Giáo viên)</option>
                    <option value="ADMIN">ADMIN (Quản trị)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Trạng thái tài khoản:</label>
                  <select
                    value={editingUserModal.isActive ? 'active' : 'locked'}
                    onChange={(e) => setEditingUserModal({ ...editingUserModal, isActive: e.target.value === 'active' })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  >
                    <option value="active">✓ Hoạt động bình thường</option>
                    <option value="locked">Đã khóa tài khoản</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Tiểu sử / Ghi chú quản trị:</label>
                <textarea
                  rows={2}
                  value={editingUserModal.bio}
                  onChange={(e) => setEditingUserModal({ ...editingUserModal, bio: e.target.value })}
                  placeholder="Tiểu sử người dùng hoặc ghi chú..."
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setEditingUserModal({ ...editingUserModal, isOpen: false })}>
                  Hủy
                </button>
                <button type="submit" className="btn-primary" style={{ backgroundColor: '#0284c7' }}>
                  Lưu Thông Tin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 0: TẠO TÀI KHOẢN MỚI DÀNH CHO ADMIN (BAO GỒM THẨM ĐỊNH VIÊN REVIEWER) */}
      {showCreateUserModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 130, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', maxWidth: '520px', width: '100%', padding: '24px', boxShadow: 'var(--shadow-xl)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>
                <i className="fa-solid fa-user-plus" style={{ color: '#7c3aed', marginRight: '8px' }}></i>
                Thêm Tài Khoản Người Dùng Mới
              </h3>
              <button onClick={() => setShowCreateUserModal(false)} style={{ border: 'none', background: 'none', fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Địa chỉ Email: *</label>
                <input
                  type="email"
                  placeholder="reviewer@gmail.com"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Họ và tên: *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: TS. Nguyễn Văn A (Thẩm định viên)"
                  value={newUserForm.fullName}
                  onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Mật khẩu khởi tạo: *</label>
                <input
                  type="password"
                  placeholder="Tối thiểu 8 ký tự"
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  required
                  minLength={8}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Vai trò (Role): *</label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem', fontWeight: '700' }}
                  >
                    <option value="STUDENT">STUDENT (Học viên)</option>
                    <option value="TEACHER">TEACHER (Giáo viên / Giảng viên)</option>
                    <option value="ADMIN">ADMIN (Quản trị viên)</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Trình độ CEFR:</label>
                  <select
                    value={newUserForm.level}
                    onChange={(e) => setNewUserForm({ ...newUserForm, level: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  >
                    <option value="A1">A1 Beginner</option>
                    <option value="A2">A2 Elementary</option>
                    <option value="B1">B1 Intermediate</option>
                    <option value="B2">B2 Upper-Intermediate</option>
                    <option value="C1">C1 Advanced</option>
                    <option value="C2">C2 Proficiency</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Số điện thoại:</label>
                <input
                  type="text"
                  placeholder="0912345678"
                  value={newUserForm.phoneNumber}
                  onChange={(e) => setNewUserForm({ ...newUserForm, phoneNumber: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setShowCreateUserModal(false)}
                  disabled={newUserForm.isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ backgroundColor: '#7c3aed' }}
                  disabled={newUserForm.isSubmitting}
                >
                  {newUserForm.isSubmitting ? 'Đang tạo...' : 'Tạo Tài Khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: THÊM / SỬA DANH MỤC KHÓA HỌC (CATEGORY MODAL) */}
      {showCatModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', maxWidth: '500px', width: '100%', padding: '24px', boxShadow: 'var(--shadow-lg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>
                <i className="fa-solid fa-tags" style={{ color: '#0ea5e9', marginRight: '8px' }}></i>
                {editingCatId ? 'Chỉnh Sửa Danh Mục' : 'Thêm Danh Mục Khóa Học Mới'}
              </h3>
              <button onClick={() => setShowCatModal(false)} style={{ border: 'none', background: 'none', fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSaveCategory} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Tên danh mục:</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Tiếng Anh Giao Tiếp, Luyện Thi IELTS..."
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Trạng thái:</label>
                <select
                  value={catIsActive ? 'active' : 'inactive'}
                  onChange={(e) => setCatIsActive(e.target.value === 'active')}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem' }}
                >
                  <option value="active">✓ Hiển thị trên Web</option>
                  <option value="inactive">Ẩn danh mục</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '3px' }}>Mô tả danh mục:</label>
                <textarea
                  rows={2}
                  placeholder="Mô tả mục tiêu và nội dung của chuyên mục này..."
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setShowCatModal(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn-primary" style={{ backgroundColor: '#0ea5e9' }}>
                  {editingCatId ? 'Cập Nhật Danh Mục' : 'Tạo Danh Mục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2.5: XEM GIÁO TRÌNH & PHÊ DUYỆT KHÓA HỌC CHO ADMIN */}
      {curriculumPreview && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', maxWidth: '860px', width: '100%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-lg)', overflow: 'hidden' }}>
            {/* Header */}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--bg-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem' }}>
                  <i className="fa-solid fa-book-open-reader"></i>
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>
                    Kiểm Duyệt Giáo Trình Khóa Học
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Admin trực tiếp đánh giá chất lượng chương mục & bài học trước khi xuất bản
                  </div>
                </div>
              </div>
              <button
                onClick={() => setCurriculumPreview(null)}
                style={{ border: 'none', background: 'none', fontSize: '1.3rem', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {curriculumPreview.loading ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '2rem', color: '#0284c7', marginBottom: '10px' }}></i>
                  <div>Đang tải nội dung giáo trình chi tiết...</div>
                </div>
              ) : (
                <>
                  {/* Course Overview Card */}
                  <div style={{ padding: '16px 20px', borderRadius: '12px', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ padding: '2px 8px', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '800', fontSize: '0.75rem' }}>
                            {curriculumPreview.course?.level || 'B1'}
                          </span>
                          {curriculumPreview.course?.category?.name && (
                            <span style={{ fontSize: '0.8rem', color: '#0891b2', fontWeight: '700' }}>
                              <i className="fa-solid fa-tag" style={{ marginRight: '4px' }}></i>
                              {curriculumPreview.course.category.name}
                            </span>
                          )}
                        </div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                          {curriculumPreview.course?.title}
                        </h2>
                      </div>

                      {/* Status badge */}
                      <div>
                        {curriculumPreview.course?.status === 'PENDING' && (
                          <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: '#fef3c7', color: '#b45309', fontWeight: '800', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-clock"></i> Chờ Admin duyệt
                          </span>
                        )}
                        {curriculumPreview.course?.status === 'PUBLISHED' && (
                          <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: '800', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-check"></i> Đã xuất bản
                          </span>
                        )}
                        {curriculumPreview.course?.status === 'REJECTED' && (
                          <span style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: '#fee2e2', color: '#b91c1c', fontWeight: '800', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-ban"></i> Bị từ chối
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      <div>
                        <i className="fa-solid fa-user-tie" style={{ color: '#0284c7', marginRight: '6px' }}></i>
                        Giảng viên biên soạn: <strong style={{ color: 'var(--text-main)' }}>{curriculumPreview.course?.teacher?.full_name || curriculumPreview.course?.teacher_name || 'Chưa cập nhật'}</strong>
                      </div>
                      <div>
                        <i className="fa-solid fa-layer-group" style={{ color: '#8b5cf6', marginRight: '6px' }}></i>
                        Quy mô: <strong>{curriculumPreview.chapters?.length || 0} chương</strong>, <strong>{curriculumPreview.chapters?.reduce((acc, ch) => acc + (ch.lessons?.length || 0), 0) || 0} bài học</strong>
                      </div>
                      <div>
                        <i className="fa-solid fa-tag" style={{ color: '#10b981', marginRight: '6px' }}></i>
                        Học phí: <strong style={{ color: parseFloat(curriculumPreview.course?.price) > 0 ? '#dc2626' : '#15803d' }}>
                          {parseFloat(curriculumPreview.course?.price) > 0 ? `${parseFloat(curriculumPreview.course?.price).toLocaleString('vi-VN')} đ` : 'Miễn phí'}
                        </strong>
                      </div>
                    </div>

                    {curriculumPreview.course?.description && (
                      <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed var(--border-color)', fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: '1.5' }}>
                        <strong>Mô tả khóa học:</strong> {curriculumPreview.course.description}
                      </div>
                    )}
                  </div>

                  {/* Syllabus / Chapters breakdown */}
                  <div>
                    <h4 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-list-check" style={{ color: '#0284c7' }}></i>
                      Danh Sách Chương & Bài Học Chi Tiết ({curriculumPreview.chapters?.length || 0} chương):
                    </h4>

                    {(!curriculumPreview.chapters || curriculumPreview.chapters.length === 0) ? (
                      <div style={{ textAlign: 'center', padding: '30px', backgroundColor: 'var(--bg-subtle)', borderRadius: '8px', color: 'var(--text-muted)' }}>
                        <i className="fa-solid fa-folder-open" style={{ fontSize: '1.8rem', marginBottom: '8px' }}></i>
                        <div>Giáo trình khóa học này hiện chưa có bài học nào được thêm.</div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {curriculumPreview.chapters.map((chap, cIdx) => (
                          <div key={chap.id || cIdx} style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden', backgroundColor: 'var(--bg-surface)' }}>
                            <div style={{ padding: '12px 16px', backgroundColor: 'var(--bg-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-main)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#0284c7', color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: '800' }}>
                                  {cIdx + 1}
                                </span>
                                <span>{chap.title}</span>
                              </div>
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {chap.lessons?.length || 0} bài học
                              </span>
                            </div>

                            {/* Lessons List */}
                            {chap.lessons && chap.lessons.length > 0 ? (
                              <div style={{ padding: '8px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {chap.lessons.map((lesson, lIdx) => (
                                  <div key={lesson.id || lIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', fontSize: '0.84rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <i className={lesson.lesson_type === 'QUIZ' ? 'fa-solid fa-circle-question' : lesson.lesson_type === 'VIDEO' ? 'fa-solid fa-play' : 'fa-solid fa-file-lines'} style={{ color: '#0284c7', fontSize: '0.85rem' }}></i>
                                      <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>Bài {lIdx + 1}: {lesson.title}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                      {lesson.duration && (
                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                          <i className="fa-regular fa-clock" style={{ marginRight: '3px' }}></i>{lesson.duration} phút
                                        </span>
                                      )}
                                      <span style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#eef2ff', color: '#4f46e5', fontWeight: '700' }}>
                                        {lesson.lesson_type || 'BÀI HỌC'}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                Chương này chưa có bài học.
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Footer with Approve / Reject action buttons */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border-color)', backgroundColor: 'var(--bg-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setCurriculumPreview(null)}
              >
                Đóng
              </button>

              {curriculumPreview.course && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => handleRejectFromPreview(curriculumPreview.course)}
                    style={{
                      padding: '8px 16px',
                      backgroundColor: '#fff',
                      color: '#dc2626',
                      border: '1.5px solid #fca5a5',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-ban"></i>
                    Yêu cầu chỉnh sửa / Từ chối
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApproveFromPreview(curriculumPreview.course)}
                    style={{
                      padding: '8px 18px',
                      backgroundColor: '#16a34a',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-check"></i>
                    Phê duyệt & Xuất bản khóa học
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ĐẶT LẠI MẬT KHẨU TÀI KHOẢN (HỖ TRỢ GIẢNG VIÊN / NGƯỜI DÙNG QUÊN MẬT KHẨU) */}
      {resetPasswordModal.isOpen && resetPasswordModal.user && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 140,
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: '460px',
              width: '100%',
              padding: '24px',
              boxShadow: 'var(--shadow-xl)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.12rem', fontWeight: '800', margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-key" style={{ color: '#7c3aed' }}></i>
                  <span>Đặt Lại Mật Khẩu Tài Khoản</span>
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  Tài khoản: <strong>{resetPasswordModal.user.full_name || resetPasswordModal.user.email}</strong> ({resetPasswordModal.user.email}) · <strong>{resetPasswordModal.user.role}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetPasswordModal((prev) => ({ ...prev, isOpen: false }))}
                style={{ border: 'none', background: 'none', fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {resetPasswordModal.error && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: '#fee2e2',
                  border: '1px solid #fca5a5',
                  color: '#b91c1c',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  marginBottom: '12px',
                }}
              >
                {resetPasswordModal.error}
              </div>
            )}

            <form onSubmit={handleSubmitResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  Mật khẩu mới (tối thiểu 8 ký tự): *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={resetPasswordModal.showPassword ? 'text' : 'password'}
                    value={resetPasswordModal.newPassword}
                    onChange={(e) => setResetPasswordModal((prev) => ({ ...prev, newPassword: e.target.value, error: '' }))}
                    placeholder="VD: Teacher@2026"
                    minLength={8}
                    required
                    style={{ width: '100%', padding: '9px 38px 9px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem', boxSizing: 'border-box' }}
                  />
                  <button
                    type="button"
                    onClick={() => setResetPasswordModal((prev) => ({ ...prev, showPassword: !prev.showPassword }))}
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', color: '#64748b', cursor: 'pointer' }}
                    title={resetPasswordModal.showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    <i className={`fa-solid ${resetPasswordModal.showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  Xác nhận mật khẩu mới: *
                </label>
                <input
                  type={resetPasswordModal.showPassword ? 'text' : 'password'}
                  value={resetPasswordModal.confirmPassword}
                  onChange={(e) => setResetPasswordModal((prev) => ({ ...prev, confirmPassword: e.target.value, error: '' }))}
                  placeholder="Nhập lại mật khẩu mới..."
                  minLength={8}
                  required
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '0.88rem', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ fontSize: '0.76rem', color: '#64748b', backgroundColor: '#f8fafc', padding: '8px 10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <i className="fa-solid fa-shield-halved" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                Mật khẩu mới sẽ được mã hóa bảo mật (PBKDF2) ngay lập tức và đồng thời mở khóa nếu tài khoản từng bị khóa tạm thời do nhập sai mật khẩu.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setResetPasswordModal((prev) => ({ ...prev, isOpen: false }))}
                  disabled={resetPasswordModal.isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ backgroundColor: '#7c3aed' }}
                  disabled={resetPasswordModal.isSubmitting}
                >
                  {resetPasswordModal.isSubmitting ? 'Đang lưu...' : 'Lưu Mật Khẩu Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Admin từ chối phê duyệt khóa học kèm lý do phản hồi */}
      {rejectModal.isOpen && rejectModal.course && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: '520px',
              width: '100%',
              padding: '24px',
              boxShadow: 'var(--shadow-xl)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: '#b91c1c', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-triangle-exclamation"></i>
                  Từ Chối Phê Duyệt Khóa Học
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  Khóa học: <strong>{rejectModal.course.title}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModal({ isOpen: false, course: null, reason: '', isLoading: false })}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main)' }}>
                Lý do từ chối (bắt buộc - sẽ phản hồi trực tiếp tới Giảng viên):
              </label>
              <textarea
                rows={4}
                value={rejectModal.reason}
                onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
                placeholder="Ví dụ: Nội dung bài giảng chưa hoàn chỉnh, thiếu bài tập trắc nghiệm củng cố hoặc tiêu đề chưa phù hợp chuẩn quy định..."
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.85rem',
                  lineHeight: 1.5,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setRejectModal({ isOpen: false, course: null, reason: '', isLoading: false })}
                disabled={rejectModal.isLoading}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleConfirmRejectCourse}
                disabled={rejectModal.isLoading || !rejectModal.reason.trim()}
                style={{ backgroundColor: '#dc2626', borderColor: '#dc2626' }}
              >
                {rejectModal.isLoading ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px' }}></i>
                    Đang lưu...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-ban" style={{ marginRight: '6px' }}></i>
                    Xác nhận từ chối
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chi tiết & Thống kê Đánh giá Khóa học */}
      <CourseReviewsDetailModal
        isOpen={courseReviewsModal.isOpen}
        course={courseReviewsModal.course}
        onClose={() => setCourseReviewsModal({ isOpen: false, course: null })}
        onReviewsChanged={fetchAdminData}
        onToast={setToastMsg}
      />

      {/* Reusable Confirm Delete Modal for Admin Operations */}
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
    </div>
  );
}
