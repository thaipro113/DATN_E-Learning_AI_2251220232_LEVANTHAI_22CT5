from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from apps.accounts.models import CustomUser, UserRole, EnglishLevel
from apps.accounts.services import AuthService
from apps.courses.models import Category, Course, Chapter, Lesson, Material, CourseStatus, MaterialType
from apps.courses.services import CourseService, CurriculumService


class CoursesAPITest(APITestCase):
    """
    Bộ kiểm thử tích hợp (API Integration Tests) cho toàn bộ Endpoints của module Courses.
    """

    def setUp(self):
        self.password = 'StrongPassword123!'

        # 1. Tạo Giáo viên A
        self.teacher_a = CustomUser.objects.create_user(
            email='teacher_a@example.com',
            password=self.password,
            full_name='Teacher A',
            role=UserRole.TEACHER
        )
        self.teacher_a_tokens = AuthService.generate_tokens_for_user(self.teacher_a)

        # 2. Tạo Giáo viên B
        self.teacher_b = CustomUser.objects.create_user(
            email='teacher_b@example.com',
            password=self.password,
            full_name='Teacher B',
            role=UserRole.TEACHER
        )
        self.teacher_b_tokens = AuthService.generate_tokens_for_user(self.teacher_b)

        # 3. Tạo Admin
        self.admin_user = CustomUser.objects.create_superuser(
            email='admin_course@example.com',
            password=self.password,
            full_name='Admin Course'
        )
        self.admin_tokens = AuthService.generate_tokens_for_user(self.admin_user)

        # 4. Tạo Học viên
        self.student = CustomUser.objects.create_user(
            email='student_course@example.com',
            password=self.password,
            full_name='Student Course',
            role=UserRole.STUDENT
        )
        self.student_tokens = AuthService.generate_tokens_for_user(self.student)

        # 5. Dữ liệu mẫu
        self.category = Category.objects.create(
            name='Grammar Master',
            description='All about English Grammar'
        )
        self.course = CourseService.create_course(self.teacher_a, {
            'title': 'English Grammar 101',
            'description': 'Basic Grammar for Beginners',
            'category': self.category,
            'level': EnglishLevel.A1,
            'price': 0,
            'status': CourseStatus.PUBLISHED
        })
        self.chapter = CurriculumService.create_chapter(self.course, {'title': 'Chapter 1: Tenses'})
        self.lesson = CurriculumService.create_lesson(self.chapter, {
            'title': 'Lesson 1: Present Simple',
            'is_preview': True,
            'duration_minutes': 20
        })

    # ==================== 1. TEST CATEGORY APIS ====================
    def test_list_categories_public(self):
        """Khách / Học viên có thể lấy danh sách danh mục."""
        url = reverse('courses:category_list_create')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

    def test_create_category_admin_only(self):
        """Chỉ Admin mới có quyền tạo danh mục mới."""
        url = reverse('courses:category_list_create')
        payload = {'name': 'Business English', 'description': 'For professionals'}

        # Học viên thử tạo -> 403 Forbidden
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        response = self.client.post(url, payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        # Admin tạo -> 201 Created
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        response = self.client.post(url, payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['name'], 'Business English')

    # ==================== 2. TEST COURSE APIS ====================
    def test_list_courses_with_filters(self):
        """Lấy danh sách khóa học có phân trang và bộ lọc."""
        url = reverse('courses:course_list_create')
        response = self.client.get(url, {'level': 'A1', 'is_free': 'true'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data)

    def test_create_course_teacher_only(self):
        """Chỉ Giáo viên hoặc Admin mới có quyền tạo khóa học."""
        url = reverse('courses:course_list_create')
        payload = {
            'title': 'IELTS Speaking Intensive',
            'description': 'Band 7.0 target',
            'category_id': self.category.id,
            'level': 'B2',
            'price': 499000
        }

        # Học viên tạo -> 403
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        response = self.client.post(url, payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        # Giáo viên tạo -> 201 (lùi thời gian khóa học tạo trong setUp để tránh chạm cooldown chống spam 30s)
        from datetime import timedelta
        from django.utils import timezone
        Course.objects.filter(id=self.course.id).update(created_at=timezone.now() - timedelta(seconds=60))

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")
        response = self.client.post(url, payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['title'], 'IELTS Speaking Intensive')

        # Tạo liên tiếp trong vòng 30s -> bị cơ chế chống spam chặn 400
        spam_payload = dict(payload, title='IELTS Writing Intensive')
        spam_res = self.client.post(url, spam_payload)
        self.assertEqual(spam_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_get_my_teaching_courses(self):
        """Giáo viên xem các khóa học do chính mình giảng dạy."""
        url = reverse('courses:my_teaching_courses')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['data']), 1)

    def test_update_course_owner_permission(self):
        """Chỉ giáo viên sở hữu mới có quyền chỉnh sửa khóa học."""
        url = reverse('courses:course_detail', kwargs={'identifier': str(self.course.id)})
        payload = {'title': 'English Grammar 101 - Updated'}

        # Giáo viên B thử sửa khóa học của Giáo viên A -> 403 Forbidden
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_b_tokens['access']}")
        response = self.client.patch(url, payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        # Giáo viên A sửa khóa học của mình -> 200 OK
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")
        response = self.client.patch(url, payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['title'], 'English Grammar 101 - Updated')

    def test_admin_approve_and_reject_course(self):
        """Admin có quyền phê duyệt và từ chối khóa học."""
        pending_course = CourseService.create_course(self.teacher_a, {
            'title': 'Course Pending Review',
            'description': 'Description',
            'category': self.category,
            'level': EnglishLevel.A2,
            'status': CourseStatus.PENDING
        })
        approve_url = reverse('courses:course_approve', kwargs={'identifier': str(pending_course.id)})
        reject_url = reverse('courses:course_reject', kwargs={'identifier': str(pending_course.id)})

        # Giáo viên không có quyền duyệt -> 403 Forbidden
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")
        res = self.client.post(approve_url)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin duyệt khóa học -> 200 OK, status = PUBLISHED
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        res = self.client.post(approve_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['status'], CourseStatus.PUBLISHED)

        # Admin từ chối khóa học kèm lý do -> 200 OK, status = REJECTED
        res = self.client.post(reject_url, {'reason': 'Cần bổ sung thêm video bài giảng.'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['status'], CourseStatus.REJECTED)
        self.assertEqual(res.data['data']['rejection_reason'], 'Cần bổ sung thêm video bài giảng.')

    # ==================== 3. TEST CURRICULUM APIS ====================
    def test_create_chapter_and_lesson(self):
        """Giáo viên tạo chương học và bài học mới."""
        chapter_url = reverse('courses:chapter_create', kwargs={'course_id': self.course.id})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")

        # 1. Tạo Chapter
        chapter_res = self.client.post(chapter_url, {'title': 'Chapter 2: Conditionals'})
        self.assertEqual(chapter_res.status_code, status.HTTP_201_CREATED)
        chapter_id = chapter_res.data['data']['id']

        # 2. Tạo Lesson
        lesson_url = reverse('courses:lesson_create', kwargs={'chapter_id': chapter_id})
        lesson_res = self.client.post(lesson_url, {
            'title': 'First Conditional',
            'content': 'If + Present Simple, Will + V',
            'duration_minutes': 15,
            'is_preview': False
        })
        self.assertEqual(lesson_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(lesson_res.data['data']['title'], 'First Conditional')

    def test_get_preview_lesson_success(self):
        """Học viên có thể xem chi tiết bài học thử (is_preview=True)."""
        url = reverse('courses:lesson_detail', kwargs={'lesson_id': str(self.lesson.id)})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['id'], str(self.lesson.id))

    def test_material_create_and_delete(self):
        """Giáo viên đính kèm tài liệu vào bài học và xóa tài liệu."""
        material_create_url = reverse('courses:material_create', kwargs={'lesson_id': str(self.lesson.id)})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")

        # Tạo tài liệu
        payload = {
            'title': 'Present Simple Exercises PDF',
            'file_url': 'https://example.com/ex.pdf',
            'file_type': 'PDF',
            'file_size_bytes': 204800
        }
        res = self.client.post(material_create_url, payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        material_id = res.data['data']['id']

        # Xóa tài liệu
        delete_url = reverse('courses:material_detail', kwargs={'material_id': material_id})
        del_res = self.client.delete(delete_url)
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)

        # Kiểm tra đính kèm Slide PowerPoint (PPTX) hoạt động bình thường
        pptx_res = self.client.post(
            material_create_url,
            {
                'title': 'Slide Bai Giang Present Simple',
                'file_url': 'data:application/vnd.openxmlformats-officedocument.presentationml.presentation;base64,UEsDBBQ=',
                'file_type': MaterialType.PPTX,
                'file_size_bytes': 1536000,
            },
            format='json',
        )
        self.assertEqual(pptx_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(pptx_res.data['data']['file_type'], MaterialType.PPTX)

    def test_course_review_create_update_and_admin_delete(self):
        """Học viên gửi/cập nhật đánh giá khóa học, xem thống kê sao; Admin có quyền xóa, Học viên bị 403."""
        review_url = reverse('courses:course_reviews', kwargs={'course_id': str(self.course.id)})

        # 1. Điểm sao ngoài khoảng 1..5 -> 400
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_tokens['access']}")
        bad_res = self.client.post(review_url, {'rating': 6, 'comment': 'Quá cao'}, format='json')
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Học viên tạo đánh giá 5 sao -> 201
        res_create = self.client.post(review_url, {'rating': 5, 'comment': 'Bài giảng rất dễ hiểu!'}, format='json')
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        review_id = res_create.data['data']['id']

        # 3. Học viên cập nhật lại thành 4 sao -> 200
        res_update = self.client.post(review_url, {'rating': 4, 'comment': 'Rất hữu ích, nên thêm bài tập.'}, format='json')
        self.assertEqual(res_update.status_code, status.HTTP_200_OK)

        # 4. GET danh sách đánh giá & điểm trung bình
        res_list = self.client.get(review_url)
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertEqual(res_list.data['data']['total_reviews'], 1)
        self.assertEqual(float(res_list.data['data']['average_rating']), 4.0)

        # 5. Học viên thử xóa -> 403; Admin xóa -> 200
        del_url = reverse('courses:course_review_delete', kwargs={'course_id': str(self.course.id), 'review_id': review_id})
        res_stu_del = self.client.delete(del_url)
        self.assertEqual(res_stu_del.status_code, status.HTTP_403_FORBIDDEN)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        res_adm_del = self.client.delete(del_url)
        self.assertEqual(res_adm_del.status_code, status.HTTP_200_OK)

    def test_list_courses_filter_by_teacher_name_and_level(self):
        """Kiểm tra bộ lọc danh mục khóa học theo tên giảng viên (search) kết hợp trình độ CEFR."""
        Course.objects.filter(id=self.course.id).update(status=CourseStatus.PUBLISHED, level=EnglishLevel.A1)
        course_b = Course.objects.create(
            category=self.category,
            teacher=self.teacher_b,
            title='Beginner English by Teacher B',
            description='Same A1 level but different teacher',
            level=EnglishLevel.A1,
            status=CourseStatus.PUBLISHED,
        )

        url = reverse('courses:course_list_create')
        res_a = self.client.get(url, {'search': 'Teacher A', 'level': 'A1'})
        self.assertEqual(res_a.status_code, status.HTTP_200_OK)
        ids_a = [item['id'] for item in res_a.data['results']]
        self.assertIn(str(self.course.id), ids_a)
        self.assertNotIn(str(course_b.id), ids_a)

    def test_teacher_cannot_self_publish_draft_course_must_go_pending_until_admin_approves(self):
        """Giáo viên chuyển khóa học DRAFT sang PUBLISHED hoặc gọi publish -> bắt buộc vào PENDING (Đang duyệt), chỉ Admin duyệt mới sang PUBLISHED."""
        draft_course = CourseService.create_course(self.teacher_a, {
            'title': 'VSTEP Draft Course',
            'description': 'Draft course awaiting approval',
            'category': self.category,
            'level': EnglishLevel.B1,
            'status': CourseStatus.DRAFT,
        })
        chapter = CurriculumService.create_chapter(draft_course, {'title': 'Chapter 1'})
        CurriculumService.create_lesson(chapter, {'title': 'Lesson 1'})

        detail_url = reverse('courses:course_detail', kwargs={'identifier': str(draft_course.id)})
        publish_url = reverse('courses:course_publish', kwargs={'identifier': str(draft_course.id)})
        approve_url = reverse('courses:course_approve', kwargs={'identifier': str(draft_course.id)})

        # 1. Giáo viên cố gửi PATCH status=PUBLISHED từ DRAFT -> Backend ép về PENDING (Đang duyệt)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.teacher_a_tokens['access']}")
        patch_res = self.client.patch(detail_url, {'status': CourseStatus.PUBLISHED})
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['data']['status'], CourseStatus.PENDING)

        # 2. Đưa lại về DRAFT rồi gọi endpoint POST /publish/ bằng quyền Teacher -> cũng phải vào PENDING
        self.client.patch(detail_url, {'status': CourseStatus.DRAFT})
        pub_res = self.client.post(publish_url)
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data['data']['status'], CourseStatus.PENDING)

        # 3. Chỉ khi Admin gọi approve -> mới chuyển sang PUBLISHED (Đã duyệt)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_tokens['access']}")
        app_res = self.client.post(approve_url)
        self.assertEqual(app_res.status_code, status.HTTP_200_OK)
        self.assertEqual(app_res.data['data']['status'], CourseStatus.PUBLISHED)
