import React, { useState, useEffect, useMemo } from 'react';
import CourseDetailModal from './CourseDetailModal';
import Pagination from '../../common/Pagination';
import AIRoadmapView from '../ai/AIRoadmapView';
import { cleanCourseTitle, isCourseEnrolled } from '../../../utils/media';

export default function CourseCatalogView({
  courses = [],
  myCourses = [],
  onEnroll,
  onNavigateToLearning,
  user,
  isLoggedIn,
  onOpenAuthModal,
  initialCatalogTab = 'ALL',
}) {
  const isNewOrGuest = !isLoggedIn || !Array.isArray(myCourses) || myCourses.length === 0;
  const [activeCatalogTab, setActiveCatalogTab] = useState(initialCatalogTab || 'ALL');
  const [selectedLevel, setSelectedLevel] = useState('ALL');
  const [selectedTeacher, setSelectedTeacher] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedPriceFilter, setSelectedPriceFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('DEFAULT');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingCourse, setViewingCourse] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  useEffect(() => {
    if (initialCatalogTab) {
      setActiveCatalogTab(initialCatalogTab);
    }
  }, [initialCatalogTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCatalogTab, selectedLevel, selectedTeacher, selectedCategory, selectedPriceFilter, sortBy, searchQuery]);

  const levels = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

  // Trích xuất giảng viên (chính & đồng giảng dạy) từ dữ liệu khóa học
  const getCourseTeachers = (course) => {
    if (!course) return [];
    const list = [];
    const seen = new Set();
    const pushTeacher = (tObj, fallbackName) => {
      if (tObj && typeof tObj === 'object') {
        const name = (tObj.full_name || tObj.name || tObj.email || '').trim();
        if (!name) return;
        const key = String(tObj.id || name.toLowerCase());
        if (!seen.has(key)) {
          seen.add(key);
          list.push({
            key,
            id: tObj.id || null,
            name,
            email: tObj.email || '',
            avatar_url: tObj.avatar_url || '',
          });
        }
      } else if (fallbackName && String(fallbackName).trim()) {
        const name = String(fallbackName).trim();
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ key, id: null, name, email: '', avatar_url: '' });
        }
      }
    };

    pushTeacher(course.teacher, course.teacher_name);
    pushTeacher(course.instructor, course.instructor_name);
    if (Array.isArray(course.co_teachers)) {
      course.co_teachers.forEach((ct) => pushTeacher(ct, null));
    }
    if (list.length === 0) {
      list.push({ key: 'tl-english-mentor', id: null, name: 'TL-English Mentor', email: '', avatar_url: '' });
    }
    return list;
  };

  const getPrimaryTeacher = (course) => getCourseTeachers(course)[0];

  // Phân chia danh sách khóa học: Đã đăng ký & Chưa đăng ký
  const registeredCourses = useMemo(() => {
    if (!Array.isArray(myCourses) || myCourses.length === 0) return [];

    const enrolledMap = new Map();
    myCourses.forEach((item) => {
      const cObj = item.course || item;
      const cId = cObj.id || item.course_id;
      if (cId) {
        const matched = courses.find(
          (c) => String(c.id).toLowerCase() === String(cId).toLowerCase() || (c.slug && c.slug === cObj.slug)
        );
        const parsedProgress = item.progress_percent != null ? Math.round(Number(item.progress_percent)) : (matched?.progress_percent != null ? Math.round(Number(matched.progress_percent)) : 0);
        enrolledMap.set(String(cId).toLowerCase(), {
          ...(matched || cObj),
          progress_percent: parsedProgress,
          status: item.status || (parsedProgress >= 100 ? 'COMPLETED' : 'ACTIVE'),
          enrollment: item,
        });
      }
    });

    courses.forEach((c) => {
      const key = String(c.id).toLowerCase();
      if (!enrolledMap.has(key) && isCourseEnrolled(c, myCourses)) {
        const matchedItem = myCourses.find((item) => {
          const cObj = item.course || item;
          const cId = cObj.id || item.course_id;
          return cId && String(cId).toLowerCase() === key;
        });
        const parsedProgress = matchedItem?.progress_percent != null ? Math.round(Number(matchedItem.progress_percent)) : 0;
        enrolledMap.set(key, {
          ...c,
          progress_percent: parsedProgress,
          status: matchedItem?.status || (parsedProgress >= 100 ? 'COMPLETED' : 'ACTIVE'),
          enrollment: matchedItem,
        });
      }
    });

    return Array.from(enrolledMap.values());
  }, [courses, myCourses]);

  const unregisteredCourses = useMemo(() => {
    return courses.filter((c) => !isCourseEnrolled(c, myCourses));
  }, [courses, myCourses]);

  // Tổng hợp tất cả khóa học duy nhất để tạo phạm vi lọc theo Tab hiện tại
  const allUniqueCourses = useMemo(() => {
    const map = new Map();
    [...registeredCourses, ...unregisteredCourses].forEach((c) => {
      if (c && c.id != null) map.set(String(c.id), c);
    });
    return Array.from(map.values());
  }, [registeredCourses, unregisteredCourses]);

  // Helper kiểm tra khóa học miễn phí & chuẩn hóa tên danh mục
  const isCourseFree = (c) => Boolean(c?.is_free) || Number(c?.price || 0) === 0;
  const getCourseCategoryName = (c) => (c?.category?.name || '').trim();
  const getEffectivePrice = (c) => (isCourseFree(c) ? 0 : Number(c?.price || 0));
  const getEffectiveRating = (c) => (c?.average_rating != null ? Number(c.average_rating) : 0);
  const getStudentCount = (c) => Number(c?.total_students || 0);

  // Phạm vi gốc theo Tab đang chọn (Tất cả / Đã đăng ký / Chưa đăng ký)
  const scopeCourses = useMemo(() => {
    if (activeCatalogTab === 'REGISTERED') return registeredCourses;
    if (activeCatalogTab === 'UNREGISTERED') return unregisteredCourses;
    return allUniqueCourses;
  }, [activeCatalogTab, registeredCourses, unregisteredCourses, allUniqueCourses]);

  // Bước 1: Danh sách Giảng viên theo Tab hiện tại
  const teacherOptions = useMemo(() => {
    const map = new Map();
    scopeCourses.forEach((c) => {
      const teachers = getCourseTeachers(c);
      teachers.forEach((t) => {
        if (!map.has(t.key)) {
          map.set(t.key, {
            ...t,
            courseCount: 0,
            levelsMap: {},
          });
        }
        const entry = map.get(t.key);
        entry.courseCount += 1;
        const lvl = (c.level || '').toUpperCase();
        if (lvl) {
          entry.levelsMap[lvl] = (entry.levelsMap[lvl] || 0) + 1;
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => b.courseCount - a.courseCount || a.name.localeCompare(b.name, 'vi'));
  }, [scopeCourses]);

  // Các khóa học sau khi lọc theo Tab -> Giảng viên
  const coursesAfterTeacher = useMemo(() => {
    if (selectedTeacher === 'ALL') return scopeCourses;
    return scopeCourses.filter((c) =>
      getCourseTeachers(c).some((t) => t.key === selectedTeacher)
    );
  }, [scopeCourses, selectedTeacher]);

  // Bước 2: Danh sách Danh mục tính ĐÚNG theo Tab -> Giảng viên đang chọn
  const categoryOptions = useMemo(() => {
    const map = new Map();
    coursesAfterTeacher.forEach((c) => {
      const catName = getCourseCategoryName(c);
      if (!catName) return;
      map.set(catName, (map.get(catName) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));
  }, [coursesAfterTeacher]);

  // Các khóa học sau khi lọc theo Tab -> Giảng viên -> Danh mục
  const coursesAfterCategory = useMemo(() => {
    if (selectedCategory === 'ALL') return coursesAfterTeacher;
    return coursesAfterTeacher.filter((c) => getCourseCategoryName(c) === selectedCategory);
  }, [coursesAfterTeacher, selectedCategory]);

  // Bước 3: Số lượng khóa học theo Hình thức học phí (tính theo Tab -> Giảng viên -> Danh mục)
  const priceCounts = useMemo(() => {
    let free = 0;
    let paid = 0;
    coursesAfterCategory.forEach((c) => {
      if (isCourseFree(c)) free += 1;
      else paid += 1;
    });
    return { all: coursesAfterCategory.length, free, paid };
  }, [coursesAfterCategory]);

  // Các khóa học sau khi lọc theo Tab -> Giảng viên -> Danh mục -> Hình thức học phí
  const coursesAfterPrice = useMemo(() => {
    if (selectedPriceFilter === 'ALL') return coursesAfterCategory;
    return coursesAfterCategory.filter((c) =>
      selectedPriceFilter === 'FREE' ? isCourseFree(c) : !isCourseFree(c)
    );
  }, [coursesAfterCategory, selectedPriceFilter]);

  const activeTeacherInfo = useMemo(() => {
    if (selectedTeacher === 'ALL') return null;
    return teacherOptions.find((t) => t.key === selectedTeacher) || null;
  }, [selectedTeacher, teacherOptions]);

  const hasActiveFilters =
    selectedTeacher !== 'ALL' ||
    selectedLevel !== 'ALL' ||
    selectedCategory !== 'ALL' ||
    selectedPriceFilter !== 'ALL' ||
    sortBy !== 'DEFAULT' ||
    searchQuery.trim() !== '';

  const resetAllFilters = () => {
    setSelectedTeacher('ALL');
    setSelectedLevel('ALL');
    setSelectedCategory('ALL');
    setSelectedPriceFilter('ALL');
    setSortBy('DEFAULT');
    setSearchQuery('');
  };

  // Hàm kiểm tra điều kiện lọc đa tiêu chí dùng chung cho cả đã đăng ký & chưa đăng ký
  const matchesFilters = (c) => {
    const matchLevel = selectedLevel === 'ALL' || (c.level || '').toUpperCase() === selectedLevel;

    const courseTeachers = getCourseTeachers(c);
    const matchTeacher =
      selectedTeacher === 'ALL' ||
      courseTeachers.some((t) => t.key === selectedTeacher);

    const matchCategory =
      selectedCategory === 'ALL' ||
      getCourseCategoryName(c) === selectedCategory;

    const isFree = isCourseFree(c);
    const matchPrice =
      selectedPriceFilter === 'ALL' ||
      (selectedPriceFilter === 'FREE' && isFree) ||
      (selectedPriceFilter === 'PAID' && !isFree);

    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      (c.title || '').toLowerCase().includes(q) ||
      (c.description || '').toLowerCase().includes(q) ||
      (c.level || '').toLowerCase().includes(q) ||
      getCourseCategoryName(c).toLowerCase().includes(q) ||
      courseTeachers.some((t) => t.name.toLowerCase().includes(q));

    return matchLevel && matchTeacher && matchCategory && matchPrice && matchSearch;
  };

  const sortCourses = (list) => {
    if (sortBy === 'DEFAULT') return list;
    const copy = [...list];
    const byTitle = (a, b) => cleanCourseTitle(a.title || '').localeCompare(cleanCourseTitle(b.title || ''), 'vi');

    if (sortBy === 'RATING_DESC') {
      copy.sort((a, b) =>
        getEffectiveRating(b) - getEffectiveRating(a) ||
        Number(b.total_reviews || 0) - Number(a.total_reviews || 0) ||
        getStudentCount(b) - getStudentCount(a) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'RATING_ASC') {
      copy.sort((a, b) =>
        getEffectiveRating(a) - getEffectiveRating(b) ||
        Number(a.total_reviews || 0) - Number(b.total_reviews || 0) ||
        getStudentCount(a) - getStudentCount(b) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'STUDENTS_DESC') {
      copy.sort((a, b) =>
        getStudentCount(b) - getStudentCount(a) ||
        getEffectiveRating(b) - getEffectiveRating(a) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'STUDENTS_ASC') {
      copy.sort((a, b) =>
        getStudentCount(a) - getStudentCount(b) ||
        getEffectiveRating(a) - getEffectiveRating(b) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'PRICE_ASC') {
      copy.sort((a, b) =>
        getEffectivePrice(a) - getEffectivePrice(b) ||
        getStudentCount(b) - getStudentCount(a) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'PRICE_DESC') {
      copy.sort((a, b) =>
        getEffectivePrice(b) - getEffectivePrice(a) ||
        getStudentCount(b) - getStudentCount(a) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'PROGRESS_DESC') {
      copy.sort((a, b) =>
        Number(b.progress_percent || 0) - Number(a.progress_percent || 0) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'PROGRESS_ASC') {
      copy.sort((a, b) =>
        Number(a.progress_percent || 0) - Number(b.progress_percent || 0) ||
        byTitle(a, b)
      );
    } else if (sortBy === 'NEWEST') {
      copy.sort((a, b) =>
        (new Date(b.created_at || 0).getTime() || 0) - (new Date(a.created_at || 0).getTime() || 0) ||
        byTitle(a, b)
      );
    }
    return copy;
  };

  // Bộ lọc tìm kiếm đa tiêu chí cho khóa học chưa đăng ký
  const filteredUnregistered = useMemo(() => {
    return sortCourses(unregisteredCourses.filter(matchesFilters));
  }, [unregisteredCourses, selectedLevel, selectedTeacher, selectedCategory, selectedPriceFilter, sortBy, searchQuery]);

  // Bộ lọc tìm kiếm đa tiêu chí cho khóa học đã đăng ký
  const filteredRegistered = useMemo(() => {
    return sortCourses(registeredCourses.filter(matchesFilters));
  }, [registeredCourses, selectedLevel, selectedTeacher, selectedCategory, selectedPriceFilter, sortBy, searchQuery]);

  // Tập khóa học cuối cùng sau tất cả bộ lọc trước đó (dùng để tính tùy chọn Sắp xếp hợp lệ)
  const coursesForSortOptions = useMemo(() => {
    if (activeCatalogTab === 'REGISTERED') return filteredRegistered;
    if (activeCatalogTab === 'UNREGISTERED') return filteredUnregistered;
    return [...filteredRegistered, ...filteredUnregistered];
  }, [activeCatalogTab, filteredRegistered, filteredUnregistered]);

  // Bước 4: Tùy chọn Sắp xếp động tương ứng với các bộ lọc trước đó
  const sortOptions = useMemo(() => {
    const opts = [{ value: 'DEFAULT', label: 'Mặc định hệ thống' }];
    if (coursesForSortOptions.length <= 1) {
      return opts;
    }

    const distinctRatings = new Set(coursesForSortOptions.map((c) => getEffectiveRating(c)));
    const distinctStudents = new Set(coursesForSortOptions.map((c) => getStudentCount(c)));
    const distinctPrices = new Set(coursesForSortOptions.map((c) => getEffectivePrice(c)));
    const distinctProgress = new Set(coursesForSortOptions.map((c) => Math.round(Number(c.progress_percent || 0))));

    // Luôn ưu tiên hiển thị Đánh giá & Học viên khi có nhiều hơn 1 khóa học (đánh dấu rõ nếu bằng nhau)
    opts.push({
      value: 'STUDENTS_DESC',
      label: 'Nhiều học viên nhất',
      disabled: distinctStudents.size <= 1,
    });
    opts.push({
      value: 'STUDENTS_ASC',
      label: 'Ít học viên nhất',
      disabled: distinctStudents.size <= 1,
    });
    opts.push({
      value: 'RATING_DESC',
      label: 'Đánh giá sao cao nhất',
      disabled: distinctRatings.size <= 1,
    });
    opts.push({
      value: 'RATING_ASC',
      label: 'Đánh giá sao thấp nhất',
      disabled: distinctRatings.size <= 1,
    });

    // Chỉ hiện sắp xếp Học phí khi bộ lọc trước đó không phải "Chỉ Miễn phí" và có giá khác nhau
    if (selectedPriceFilter !== 'FREE' && distinctPrices.size > 1) {
      opts.push({ value: 'PRICE_ASC', label: 'Học phí thấp → cao' });
      opts.push({ value: 'PRICE_DESC', label: 'Học phí cao → thấp' });
    }

    // Tiến độ học tập chỉ áp dụng trên tab Khóa học đã đăng ký
    if (activeCatalogTab === 'REGISTERED' && distinctProgress.size > 1) {
      opts.push({ value: 'PROGRESS_DESC', label: 'Tiến độ cao nhất' });
      opts.push({ value: 'PROGRESS_ASC', label: 'Tiến độ thấp nhất' });
    }

    opts.push({ value: 'NEWEST', label: 'Mới nhất' });
    return opts;
  }, [coursesForSortOptions, selectedPriceFilter, activeCatalogTab]);

  // Đếm số khóa học theo từng bậc CEFR dựa theo Tab -> Giảng viên -> Danh mục -> Học phí đang chọn
  const levelCountsForCurrentScope = useMemo(() => {
    const counts = { ALL: 0, A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };
    coursesAfterPrice.forEach((c) => {
      counts.ALL += 1;
      const lvl = (c.level || '').toUpperCase();
      if (counts[lvl] !== undefined) counts[lvl] += 1;
    });
    return counts;
  }, [coursesAfterPrice]);

  // Tự động đặt lại bộ lọc con nếu giá trị đang chọn không còn hợp lệ sau khi đổi bộ lọc cha
  useEffect(() => {
    if (selectedTeacher !== 'ALL' && !teacherOptions.some((t) => t.key === selectedTeacher)) {
      setSelectedTeacher('ALL');
    }
  }, [selectedTeacher, teacherOptions]);

  useEffect(() => {
    if (selectedCategory !== 'ALL' && !categoryOptions.some((cat) => cat.name === selectedCategory)) {
      setSelectedCategory('ALL');
    }
  }, [selectedCategory, categoryOptions]);

  useEffect(() => {
    if (selectedPriceFilter === 'FREE' && priceCounts.free === 0) {
      setSelectedPriceFilter('ALL');
    } else if (selectedPriceFilter === 'PAID' && priceCounts.paid === 0) {
      setSelectedPriceFilter('ALL');
    }
  }, [selectedPriceFilter, priceCounts]);

  useEffect(() => {
    if (selectedLevel !== 'ALL' && (levelCountsForCurrentScope[selectedLevel] ?? 0) === 0) {
      setSelectedLevel('ALL');
    }
  }, [selectedLevel, levelCountsForCurrentScope]);

  useEffect(() => {
    if (sortBy !== 'DEFAULT') {
      const matchedOpt = sortOptions.find((opt) => opt.value === sortBy);
      if (!matchedOpt || matchedOpt.disabled) {
        setSortBy('DEFAULT');
      }
    }
  }, [sortBy, sortOptions]);

  // Hàm render 1 card khóa học chuẩn E-Learning
  const renderCourseCard = (course, isEnrolled) => {
    const isFree = course.is_free || Number(course.price) === 0;
    const progress = Math.min(
      100,
      Math.max(0, Math.round(course.progress_percent != null ? course.progress_percent : (course.enrollment?.progress_percent || 0)))
    );
    const isCompleted = isEnrolled && (progress >= 100 || course.status === 'COMPLETED' || course.enrollment?.status === 'COMPLETED');

    return (
      <div key={course.id} className="course-card" style={{ display: 'flex', flexDirection: 'column' }}>
        {/* Card Image Banner */}
        <div
          className="course-card-top"
          style={{
            height: '140px',
            backgroundColor: '#0284c7',
            position: 'relative',
            overflow: 'hidden',
            cursor: 'pointer',
          }}
          onClick={() => setViewingCourse(course)}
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
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontSize: '2.5rem',
              }}
            >
              <i className="fa-solid fa-graduation-cap"></i>
            </div>
          )}

          <span className="course-level-tag">
            CEFR {course.level || 'B1'}
          </span>

          {isEnrolled ? (
            isCompleted ? (
              <span
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  padding: '3px 9px',
                  borderRadius: '6px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.2)',
                }}
              >
                <i className="fa-solid fa-circle-check"></i>
                <span>Hoàn thành</span>
              </span>
            ) : (
              <span
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  padding: '3px 9px',
                  borderRadius: '6px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.2)',
                }}
              >
                <i className="fa-solid fa-check"></i>
                <span>Đã đăng ký</span>
              </span>
            )
          ) : (
            <span
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                padding: '3px 8px',
                borderRadius: '4px',
                backgroundColor: isFree ? '#10b981' : (course.original_price && Number(course.original_price) > Number(course.price) ? '#dc2626' : '#f59e0b'),
                color: 'white',
                fontSize: '0.72rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
              }}
            >
              {isFree ? (
                'Miễn phí'
              ) : course.original_price && Number(course.original_price) > Number(course.price) ? (
                <>
                  <span>{Number(course.price || 0).toLocaleString('vi-VN')} đ</span>
                  <span style={{ backgroundColor: 'rgba(255,255,255,0.28)', padding: '0 4px', borderRadius: '3px', fontSize: '0.68rem' }}>
                    -{Math.round(((course.original_price - course.price) / course.original_price) * 100)}%
                  </span>
                </>
              ) : (
                `${Number(course.price || 0).toLocaleString('vi-VN')} đ`
              )}
            </span>
          )}
        </div>

        {/* Card Content */}
        <div className="course-card-content" style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px' }}>
              <span className="course-cat-tag" style={{ margin: 0 }}>
                {course.category?.name || 'Ngữ pháp Tiếng Anh'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const primaryTeacher = getPrimaryTeacher(course);
                  if (primaryTeacher) {
                    setSelectedTeacher(primaryTeacher.key);
                  }
                }}
                title="Bấm để lọc các khóa học của giảng viên này"
                style={{
                  fontSize: '0.74rem',
                  color: selectedTeacher === getPrimaryTeacher(course)?.key ? '#0284c7' : '#64748b',
                  fontWeight: selectedTeacher === getPrimaryTeacher(course)?.key ? '700' : '500',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  textAlign: 'right',
                }}
              >
                <i className="fa-solid fa-chalkboard-user"></i>
                <span>{getPrimaryTeacher(course)?.name || 'TL-English Mentor'}</span>
              </button>
            </div>

            {/* Đánh giá sao & số học viên thực tế */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#f59e0b', fontSize: '0.76rem' }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <i
                      key={star}
                      className={
                        (course.average_rating || 5.0) >= star
                          ? 'fa-solid fa-star'
                          : (course.average_rating || 5.0) >= star - 0.5
                          ? 'fa-solid fa-star-half-stroke'
                          : 'fa-regular fa-star'
                      }
                    ></i>
                  ))}
                </div>
                <span style={{ fontWeight: '800', fontSize: '0.8rem', color: 'var(--text-main)' }}>
                  {(Number(course.average_rating) || 5.0).toFixed(1)}
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  ({course.total_reviews != null ? course.total_reviews : 0})
                </span>
              </div>
              <span
                style={{ fontSize: '0.72rem', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}
                title="Tổng số học viên đã ghi danh"
              >
                <i className="fa-solid fa-users" style={{ fontSize: '0.68rem', color: '#0284c7' }}></i>
                <span>{getStudentCount(course)} học viên</span>
              </span>
            </div>

            <h3
              className="course-card-title"
              style={{ cursor: 'pointer', margin: '0 0 6px 0', fontSize: '0.96rem', fontWeight: '800', lineHeight: '1.35' }}
              onClick={() => setViewingCourse(course)}
            >
              {cleanCourseTitle(course.title)}
            </h3>
            <p
              className="course-card-desc"
              style={{
                fontSize: '0.78rem',
                color: '#64748b',
                margin: '0 0 10px 0',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {course.description}
            </p>
          </div>

          {/* Thanh Tiến độ học tập (%) chuẩn như ở Dashboard Tổng quan */}
          {isEnrolled && (
            <div style={{ marginTop: 'auto', marginBottom: '14px', paddingTop: '6px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.74rem',
                  fontWeight: '700',
                  color: isCompleted ? '#059669' : '#64748b',
                  marginBottom: '5px',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <i
                    className={isCompleted ? 'fa-solid fa-circle-check' : 'fa-solid fa-chart-line'}
                    style={{ color: isCompleted ? '#10b981' : '#0284c7' }}
                  ></i>
                  <span>Tiến độ học tập</span>
                </span>
                <span style={{ color: isCompleted ? '#059669' : '#0284c7', fontWeight: '800' }}>
                  {progress}%
                </span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: '6px',
                  backgroundColor: '#e2e8f0',
                  borderRadius: '99px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${progress}%`,
                    height: '100%',
                    background: isCompleted
                      ? 'linear-gradient(90deg, #10b981 0%, #059669 100%)'
                      : 'linear-gradient(90deg, #38bdf8 0%, #0284c7 100%)',
                    borderRadius: '99px',
                    transition: 'width 0.4s ease',
                  }}
                />
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div
            className="course-card-footer"
            style={{
              marginTop: isEnrolled ? '0' : 'auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            {isCompleted ? (
              <span className="course-price-text" style={{ color: '#059669', fontSize: '0.8rem', fontWeight: '700' }}>
                Đã hoàn thành
              </span>
            ) : isEnrolled ? (
              <span className="course-price-text" style={{ color: '#0284c7', fontSize: '0.8rem', fontWeight: '700' }}>
                Đang theo học
              </span>
            ) : isFree ? (
              <span className="course-price-text" style={{ color: '#0284c7', fontSize: '0.8rem', fontWeight: '700' }}>
                Miễn phí 100%
              </span>
            ) : course.original_price && Number(course.original_price) > Number(course.price) ? (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', flexWrap: 'wrap' }}>
                <strong style={{ color: '#dc2626', fontSize: '0.92rem', fontWeight: '800' }}>
                  {Number(course.price || 0).toLocaleString('vi-VN')} đ
                </strong>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                  {Number(course.original_price).toLocaleString('vi-VN')} đ
                </span>
                <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#b91c1c', backgroundColor: '#fee2e2', padding: '1px 4px', borderRadius: '3px' }}>
                  -{Math.round(((course.original_price - course.price) / course.original_price) * 100)}%
                </span>
              </div>
            ) : (
              <span className="course-price-text" style={{ color: 'var(--text-main)', fontSize: '0.85rem', fontWeight: '800' }}>
                {Number(course.price || 0).toLocaleString('vi-VN')} đ
              </span>
            )}

            <div className="course-card-actions-wrap" style={{ display: 'flex', gap: '6px' }}>
              <button
                className="btn-outline"
                onClick={() => setViewingCourse(course)}
                style={{ padding: '6px 10px', fontSize: '0.8rem', borderRadius: '8px', cursor: 'pointer' }}
                title="Xem giáo trình chi tiết"
              >
                <i className="fa-solid fa-eye" style={{ marginRight: '4px' }}></i>
                <span>Chi tiết</span>
              </button>

              {isEnrolled ? (
                <button
                  className="btn-primary"
                  onClick={() => onNavigateToLearning && onNavigateToLearning(course)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    borderRadius: '8px',
                    backgroundColor: isCompleted ? '#10b981' : '#059669',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: '#ffffff',
                    fontWeight: '700',
                    cursor: 'pointer',
                    boxShadow: isCompleted ? '0 2px 8px rgba(16, 185, 129, 0.25)' : '0 2px 8px rgba(5, 150, 105, 0.25)',
                  }}
                >
                  <i className={`fa-solid ${isCompleted ? 'fa-rotate-left' : 'fa-circle-play'}`}></i>
                  <span>{isCompleted ? 'Ôn tập khóa học' : 'Tiếp tục học'}</span>
                </button>
              ) : (
                <button
                  className="btn-primary"
                  onClick={() => onEnroll && onEnroll(course)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    borderRadius: '8px',
                    backgroundColor: isFree ? '#0284c7' : '#ea580c',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: '#ffffff',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  <i className={`fa-solid ${isFree ? 'fa-pen-to-square' : 'fa-cart-shopping'}`}></i>
                  <span>{isFree ? 'Đăng ký' : 'Mua ngay'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* 1. Page Header with Title & Search */}
      <div className="page-header-box course-catalog-header">
        <div>
          <h2 className="page-title">
            <i className="fa-solid fa-book-open" style={{ color: '#0284c7' }}></i>
            <span>DANH MỤC KHÓA HỌC TIẾNG ANH CHUẨN CEFR</span>
          </h2>
          <p className="page-subtitle">
            Khám phá các khóa học chất lượng cao từ A1 đến C2 kèm giáo trình chi tiết và Trợ lý AI đồng hành.
          </p>
        </div>

        {/* Search & Actions */}
        <div className="course-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {/* Tạm thời ẩn nút Wizard khảo sát 4 bước để tập trung vào 3 tính năng cốt lõi
          <button
            type="button"
            onClick={() => setIsWizardOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              borderRadius: 'var(--radius-full)',
              background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
              color: '#ffffff',
              border: 'none',
              fontWeight: '700',
              fontSize: '0.85rem',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(79, 70, 229, 0.35)',
              transition: 'all 0.2s ease',
            }}
          >
            <i className="fa-solid fa-wand-magic-sparkles"></i>
            <span>Tìm khóa học phù hợp cùng AI (4 bước)</span>
          </button>
          */}

          <div className="course-search-input-wrap">
            <input
              type="text"
              placeholder={
                activeTeacherInfo
                  ? `Tìm khóa học của ${activeTeacherInfo.name}...`
                  : 'Tìm theo tên khóa học, giảng viên, bậc A1-C2...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 32px 9px 34px',
                borderRadius: 'var(--radius-full)',
                border: '1px solid var(--border-color)',
                fontSize: '0.85rem',
                outline: 'none',
                backgroundColor: 'var(--bg-surface)',
              }}
            />
            <i
              className="fa-solid fa-magnifying-glass"
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                fontSize: '0.8rem',
              }}
            ></i>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Xóa từ khóa"
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '2px',
                }}
              >
                <i className="fa-solid fa-circle-xmark"></i>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Banner chào đón & hướng dẫn học viên mới hoặc guest */}
      {isNewOrGuest && (
        <div
          style={{
            backgroundColor: '#f0f9ff',
            border: '1.5px solid #bae6fd',
            borderRadius: '16px',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
                flexShrink: 0,
              }}
            >
              <i className="fa-solid fa-route"></i>
            </div>
            <div>
              <div style={{ fontSize: '0.96rem', fontWeight: '800', color: '#0369a1', marginBottom: '2px' }}>
                Khởi đầu học tập: Chọn lộ trình từng giai đoạn cùng Trợ lý AI
              </div>
              <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                Hệ thống sẽ dựa vào nguyện vọng cụ thể của bạn qua từng giai đoạn để đề xuất các khóa học thực tế phù hợp nhất.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setActiveCatalogTab('ROADMAP')}
              style={{
                padding: '8px 16px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: activeCatalogTab === 'ROADMAP' ? '#0369a1' : '#0284c7',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.25)',
              }}
            >
              <i className="fa-solid fa-wand-magic-sparkles"></i>
              <span>{activeCatalogTab === 'ROADMAP' ? 'Đang ở Lộ trình AI' : 'Khám phá Lộ trình AI'}</span>
            </button>
            {activeCatalogTab === 'ROADMAP' && (
              <button
                type="button"
                onClick={() => setActiveCatalogTab('ALL')}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontWeight: '600',
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                }}
              >
                Xem tất cả khóa học
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. Main Classification Tabs: Tất cả | Khóa học đã đăng ký | Khóa học chưa đăng ký */}
      <div className="course-catalog-tabs-wrap">
        <button
          type="button"
          onClick={() => setActiveCatalogTab('ALL')}
          style={{
            padding: '8px 18px',
            borderRadius: '12px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: '700',
            cursor: 'pointer',
            backgroundColor: activeCatalogTab === 'ALL' ? '#0284c7' : 'transparent',
            color: activeCatalogTab === 'ALL' ? '#ffffff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}
        >
          <i className="fa-solid fa-layer-group"></i>
          <span className="course-tab-label-desktop">Tất cả khóa học</span>
          <span className="course-tab-label-mobile">Tất cả</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: '10px',
              fontSize: '0.72rem',
              backgroundColor: activeCatalogTab === 'ALL' ? 'rgba(255, 255, 255, 0.25)' : '#e2e8f0',
              color: activeCatalogTab === 'ALL' ? '#ffffff' : '#475569',
            }}
          >
            {courses.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCatalogTab('REGISTERED')}
          style={{
            padding: '8px 18px',
            borderRadius: '12px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: '700',
            cursor: 'pointer',
            backgroundColor: activeCatalogTab === 'REGISTERED' ? '#059669' : 'transparent',
            color: activeCatalogTab === 'REGISTERED' ? '#ffffff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}
        >
          <i className="fa-solid fa-graduation-cap"></i>
          <span className="course-tab-label-desktop">Khóa học đã đăng ký</span>
          <span className="course-tab-label-mobile">Đã đăng ký</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: '10px',
              fontSize: '0.72rem',
              backgroundColor: activeCatalogTab === 'REGISTERED' ? 'rgba(255, 255, 255, 0.25)' : '#e2e8f0',
              color: activeCatalogTab === 'REGISTERED' ? '#ffffff' : '#475569',
            }}
          >
            {registeredCourses.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCatalogTab('UNREGISTERED')}
          style={{
            padding: '8px 18px',
            borderRadius: '12px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: '700',
            cursor: 'pointer',
            backgroundColor: activeCatalogTab === 'UNREGISTERED' ? '#0284c7' : 'transparent',
            color: activeCatalogTab === 'UNREGISTERED' ? '#ffffff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}
        >
          <i className="fa-solid fa-compass"></i>
          <span className="course-tab-label-desktop">Khóa học chưa đăng ký</span>
          <span className="course-tab-label-mobile">Chưa đăng ký</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: '10px',
              fontSize: '0.72rem',
              backgroundColor: activeCatalogTab === 'UNREGISTERED' ? 'rgba(255, 255, 255, 0.25)' : '#e2e8f0',
              color: activeCatalogTab === 'UNREGISTERED' ? '#ffffff' : '#475569',
            }}
          >
            {unregisteredCourses.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCatalogTab('ROADMAP')}
          style={{
            padding: '8px 18px',
            borderRadius: '12px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: '700',
            cursor: 'pointer',
            backgroundColor: activeCatalogTab === 'ROADMAP' ? '#0284c7' : 'transparent',
            color: activeCatalogTab === 'ROADMAP' ? '#ffffff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}
        >
          <i className="fa-solid fa-route" style={{ color: activeCatalogTab === 'ROADMAP' ? '#ffffff' : '#f59e0b' }}></i>
          <span className="course-tab-label-desktop">Lộ trình học theo từng giai đoạn</span>
          <span className="course-tab-label-mobile">Lộ trình học</span>
          <span
            style={{
              padding: '1px 6px',
              borderRadius: '10px',
              fontSize: '0.68rem',
              fontWeight: '800',
              backgroundColor: activeCatalogTab === 'ROADMAP' ? '#f59e0b' : '#fef3c7',
              color: activeCatalogTab === 'ROADMAP' ? '#ffffff' : '#b45309',
            }}
          >
            AI
          </span>
        </button>
      </div>

      {/* 3. THANH TÌM KIẾM & BỘ LỌC NÂNG CAO ĐA TIÊU CHÍ (Giảng viên -> Bậc CEFR -> Danh mục -> Học phí -> Tên khóa học) */}
      {activeCatalogTab !== 'ROADMAP' && (
        <div className="course-advanced-filter-panel">
          <div className="course-filter-row-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="course-filter-title">
                <i className="fa-solid fa-sliders" style={{ color: '#0284c7' }}></i>
                <span>Bộ lọc tìm kiếm nâng cao</span>
              </span>
              <span className="course-filter-result-badge">
                Tìm thấy{' '}
                <strong>
                  {activeCatalogTab === 'REGISTERED'
                    ? filteredRegistered.length
                    : activeCatalogTab === 'UNREGISTERED'
                    ? filteredUnregistered.length
                    : filteredRegistered.length + filteredUnregistered.length}
                </strong>{' '}
                khóa học
              </span>
            </div>

            {hasActiveFilters && (
              <button type="button" className="course-filter-reset-btn" onClick={resetAllFilters}>
                <i className="fa-solid fa-rotate-left"></i>
                <span>Xóa toàn bộ bộ lọc</span>
              </button>
            )}
          </div>

          <div className="course-filter-grid">
            {/* 1. Lọc theo Giảng viên */}
            <div className="course-filter-field">
              <label htmlFor="filter-teacher-select">
                <i className="fa-solid fa-chalkboard-user" style={{ color: '#0284c7' }}></i>
                <span>Giảng viên phụ trách</span>
              </label>
              <select
                id="filter-teacher-select"
                value={selectedTeacher}
                onChange={(e) => {
                  setSelectedTeacher(e.target.value);
                  setSelectedCategory('ALL');
                  setSelectedPriceFilter('ALL');
                  setSelectedLevel('ALL');
                  setSortBy('DEFAULT');
                }}
              >
                <option value="ALL">Tất cả giảng viên ({teacherOptions.length})</option>
                {teacherOptions.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name} ({t.courseCount} khóa học)
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Lọc theo Danh mục (số lượng tính theo Tab -> Giảng viên) */}
            <div className="course-filter-field">
              <label htmlFor="filter-category-select">
                <i className="fa-solid fa-folder-open" style={{ color: '#7c3aed' }}></i>
                <span>Danh mục khóa học</span>
              </label>
              <select
                id="filter-category-select"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setSelectedPriceFilter('ALL');
                  setSelectedLevel('ALL');
                  setSortBy('DEFAULT');
                }}
                disabled={categoryOptions.length === 0}
              >
                <option value="ALL">
                  Tất cả danh mục ({categoryOptions.length})
                </option>
                {categoryOptions.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name} ({cat.count} khóa học)
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Lọc theo Học phí (số lượng tính theo Tab -> Giảng viên -> Danh mục) */}
            <div className="course-filter-field">
              <label htmlFor="filter-price-select">
                <i className="fa-solid fa-tag" style={{ color: '#059669' }}></i>
                <span>Hình thức học phí</span>
              </label>
              <select
                id="filter-price-select"
                value={selectedPriceFilter}
                onChange={(e) => {
                  setSelectedPriceFilter(e.target.value);
                  setSelectedLevel('ALL');
                  if (e.target.value === 'FREE' && (sortBy === 'PRICE_ASC' || sortBy === 'PRICE_DESC')) {
                    setSortBy('DEFAULT');
                  }
                }}
                disabled={priceCounts.all === 0}
              >
                <option value="ALL">Tất cả ({priceCounts.all} khóa học)</option>
                <option value="FREE" disabled={priceCounts.free === 0 && selectedPriceFilter !== 'FREE'}>
                  Chỉ khóa Miễn phí ({priceCounts.free})
                </option>
                <option value="PAID" disabled={priceCounts.paid === 0 && selectedPriceFilter !== 'PAID'}>
                  Chỉ khóa Trả phí ({priceCounts.paid})
                </option>
              </select>
            </div>

            {/* 4. Sắp xếp (tùy chọn tự động tương ứng với các bộ lọc trước đó) */}
            <div className="course-filter-field">
              <label htmlFor="filter-sort-select">
                <i className="fa-solid fa-arrow-down-wide-short" style={{ color: '#d97706' }}></i>
                <span>Sắp xếp theo</span>
              </label>
              <select
                id="filter-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                disabled={coursesForSortOptions.length <= 1}
              >
                {coursesForSortOptions.length <= 1 ? (
                  <option value="DEFAULT">
                    {coursesForSortOptions.length === 0 ? 'Không có khóa học để sắp xếp' : 'Chỉ có 1 khóa học'}
                  </option>
                ) : (
                  sortOptions.map((opt) => (
                    <option key={opt.value} value={opt.value} disabled={Boolean(opt.disabled)}>
                      {opt.label}{opt.disabled ? ' (bằng nhau)' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Dải nút chọn Trình độ CEFR (Tự động cập nhật số lượng theo Giảng viên đang chọn!) */}
          <div className="course-filter-levels-row">
            <span className="course-filter-levels-label">
              <i className="fa-solid fa-signal" style={{ color: '#0284c7' }}></i>
              <span>{activeTeacherInfo ? `Bậc học của ${activeTeacherInfo.name}:` : 'Trình độ CEFR:'}</span>
            </span>
            <div className="course-filter-level-pills">
              {levels.map((lvl) => {
                const count = levelCountsForCurrentScope[lvl] ?? 0;
                const isSelected = selectedLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={`course-level-pill ${isSelected ? 'active' : ''}`}
                    style={{
                      opacity: lvl !== 'ALL' && count === 0 && !isSelected ? 0.55 : 1,
                    }}
                  >
                    <span>{lvl === 'ALL' ? 'Tất cả bậc' : lvl}</span>
                    <span className="course-level-pill-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Banner ngữ cảnh khi đang lọc sâu trong 1 Giảng viên cụ thể */}
          {activeTeacherInfo && (
            <div className="course-teacher-scope-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div className="course-teacher-scope-avatar">
                  {activeTeacherInfo.avatar_url ? (
                    <img src={activeTeacherInfo.avatar_url} alt={activeTeacherInfo.name} />
                  ) : (
                    <i className="fa-solid fa-chalkboard-user"></i>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#0c4a6e' }}>
                    Đang xem khóa học của giảng viên: <span style={{ color: '#0284c7' }}>{activeTeacherInfo.name}</span>
                  </div>
                  <div style={{ fontSize: '0.77rem', color: '#475569' }}>
                    Bạn có thể chọn bậc <strong>A1–C2</strong> ở trên hoặc nhập tên khóa học vào ô tìm kiếm để lọc sâu hơn.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTeacher('ALL');
                  setSelectedLevel('ALL');
                }}
                className="course-teacher-scope-clear"
              >
                <i className="fa-solid fa-xmark"></i>
                <span>Xem mọi giảng viên</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB ĐẶC BIỆT: LỘ TRÌNH THEO TỪNG GIAI ĐOẠN (TÍCH HỢP TRONG KHÓA HỌC)
          ========================================================================= */}
      {activeCatalogTab === 'ROADMAP' && (
        <AIRoadmapView
          user={user}
          isLoggedIn={isLoggedIn}
          myCourses={myCourses}
          onOpenAuthModal={onOpenAuthModal}
          onNavigateToCourses={() => setActiveCatalogTab('ALL')}
          onNavigateToLearning={onNavigateToLearning}
          onSelectCourse={(course) => setViewingCourse(course)}
          onEnroll={onEnroll}
          embedded={true}
        />
      )}

      {/* =========================================================================
          SECTION 1: KHÓA HỌC BẠN ĐÃ ĐĂNG KÝ
          ========================================================================= */}
      {activeCatalogTab !== 'ROADMAP' && (activeCatalogTab === 'ALL' || activeCatalogTab === 'REGISTERED') && (
        <section
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            padding: '24px 28px',
            border: '1px solid rgba(226, 232, 240, 0.85)',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
          }}
        >
          {/* Section Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '20px',
              paddingBottom: '14px',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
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
                  fontSize: '1rem',
                }}
              >
                <i className="fa-solid fa-circle-check"></i>
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: '900', color: '#0f172a' }}>
                  Khóa Học Bạn Đã Đăng Ký
                </h3>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                  Các khóa học bạn đang theo học. Bấm "Vào học" để tiếp tục giáo trình.
                </p>
              </div>
            </div>

            <span
              style={{
                fontSize: '0.82rem',
                fontWeight: '700',
                color: '#059669',
                backgroundColor: '#ecfdf5',
                padding: '4px 12px',
                borderRadius: '20px',
              }}
            >
              {filteredRegistered.length} khóa học
            </span>
          </div>

          {/* Grid or Empty State */}
          {filteredRegistered.length > 0 ? (
            <div className="course-grid">
              {filteredRegistered.map((course) => renderCourseCard(course, true))}
            </div>
          ) : (
            <div
              style={{
                padding: '36px 20px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
                borderRadius: '16px',
                border: '1.5px dashed #cbd5e1',
              }}
            >
              <i
                className="fa-solid fa-graduation-cap"
                style={{ fontSize: '2.4rem', color: '#94a3b8', marginBottom: '10px', display: 'block' }}
              ></i>
              <h4 style={{ margin: '0 0 6px 0', fontSize: '1rem', fontWeight: '800', color: '#334155' }}>
                {hasActiveFilters
                  ? 'Không tìm thấy khóa học đã đăng ký phù hợp với bộ lọc hiện tại'
                  : 'Bạn chưa đăng ký khóa học nào'}
              </h4>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                {hasActiveFilters
                  ? 'Hãy thử chọn giảng viên khác, bậc CEFR khác hoặc nhấn "Xóa toàn bộ bộ lọc".'
                  : 'Hãy khám phá các khóa học bên dưới và bấm "Đăng ký" để bắt đầu lộ trình học nhé!'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* =========================================================================
          SECTION 2: KHÓA HỌC CHƯA ĐĂNG KÝ (KHÁM PHÁ THÊM)
          ========================================================================= */}
      {activeCatalogTab !== 'ROADMAP' && (activeCatalogTab === 'ALL' || activeCatalogTab === 'UNREGISTERED') && (
        <section
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            padding: '24px 28px',
            border: '1px solid rgba(226, 232, 240, 0.85)',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
          }}
        >
          {/* Section Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '18px',
              paddingBottom: '14px',
              borderBottom: '1px solid #f1f5f9',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: '#e0f2fe',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1rem',
                }}
              >
                <i className="fa-solid fa-compass"></i>
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: '900', color: '#0f172a' }}>
                  Khóa Học Chưa Đăng Ký (Khám Phá Thêm)
                </h3>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                  Lựa chọn khóa học phù hợp với trình độ CEFR mục tiêu của bạn.
                </p>
              </div>
            </div>

            <span
              style={{
                fontSize: '0.82rem',
                fontWeight: '700',
                color: '#0284c7',
                backgroundColor: '#e0f2fe',
                padding: '4px 12px',
                borderRadius: '20px',
              }}
            >
              {filteredUnregistered.length} khóa học
            </span>
          </div>

          {/* Grid or Empty State */}
          {filteredUnregistered.length > 0 ? (
            <>
              <div className="course-grid">
                {filteredUnregistered
                  .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                  .map((course) => renderCourseCard(course, false))}
              </div>

              {/* Phân trang */}
              {filteredUnregistered.length > itemsPerPage && (
                <div style={{ marginTop: '20px' }}>
                  <Pagination
                    currentPage={currentPage}
                    totalPages={Math.ceil(filteredUnregistered.length / itemsPerPage)}
                    totalItems={filteredUnregistered.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setCurrentPage}
                  />
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                padding: '36px 20px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
                borderRadius: '16px',
                border: '1.5px dashed #cbd5e1',
              }}
            >
              <i
                className="fa-solid fa-circle-info"
                style={{ fontSize: '2.4rem', color: '#94a3b8', marginBottom: '10px', display: 'block' }}
              ></i>
              <h4 style={{ margin: '0 0 6px 0', fontSize: '1rem', fontWeight: '800', color: '#334155' }}>
                Không tìm thấy khóa học phù hợp với bộ lọc hiện tại
              </h4>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                {unregisteredCourses.length === 0
                  ? 'Tuyệt vời! Bạn đã đăng ký toàn bộ các khóa học trên hệ thống.'
                  : 'Vui lòng chọn trình độ CEFR khác hoặc điều chỉnh từ khóa tìm kiếm.'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Course Detail Modal */}
      <CourseDetailModal
        isOpen={!!viewingCourse}
        onClose={() => setViewingCourse(null)}
        course={viewingCourse}
        myCourses={myCourses}
        onEnroll={onEnroll}
        onNavigateToLearning={onNavigateToLearning}
      />

    </div>
  );
}
