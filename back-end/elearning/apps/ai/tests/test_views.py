from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import CustomUser, UserRole, EnglishLevel
from apps.ai.models import ChatSession, ChatMessage, SessionType, MessageSenderType


class AIViewsTest(APITestCase):
    """
    Bộ kiểm thử tích hợp (Integration Tests) cho các Endpoints AI Chatbot và Grammar Checker.
    """

    def setUp(self):
        # 1. Tạo Users
        self.student = CustomUser.objects.create_user(
            email='student.ai.view@example.com',
            password='Password123!',
            full_name='Student AI View',
            role=UserRole.STUDENT,
            level=EnglishLevel.B1
        )
        self.other_student = CustomUser.objects.create_user(
            email='other.ai.view@example.com',
            password='Password123!',
            full_name='Other AI View',
            role=UserRole.STUDENT
        )

        # 2. JWT Tokens
        self.token = str(RefreshToken.for_user(self.student).access_token)
        self.other_token = str(RefreshToken.for_user(self.other_student).access_token)

        # 3. Tạo phiên chat mẫu
        self.session = ChatSession.objects.create(
            student=self.student,
            title="Interview Preparation Roleplay",
            session_type=SessionType.ROLEPLAY,
            target_level=EnglishLevel.B2
        )

    def test_create_and_list_chat_sessions(self):
        """
        Kiểm tra POST & GET /api/v1/ai/sessions/:
        - Học viên tạo phiên chat mới (201).
        - Lấy danh sách các phiên chat của mình (200).
        """
        url = reverse('ai:session_list_create')

        # 1. Chưa đăng nhập -> 401
        res_unauth = self.client.get(url)
        self.assertEqual(res_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Đăng nhập -> Tạo session mới
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')
        create_payload = {
            'title': "Grammar Fix Session",
            'session_type': 'GRAMMAR_CHECK',
            'target_level': 'B1'
        }
        res_create = self.client.post(url, create_payload, format='json')
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_create.data['data']['title'], "Grammar Fix Session")

        # 3. Lấy danh sách sessions
        res_list = self.client.get(url)
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_list.data['results']), 2)

    def test_get_session_detail_and_isolation(self):
        """
        Kiểm tra GET /api/v1/ai/sessions/<session_id>/:
        - Học viên sở hữu xem được chi tiết (200).
        - Học viên khác không xem được (404 - Cách ly dữ liệu).
        """
        url = reverse('ai:session_detail', kwargs={'session_id': self.session.id})

        # 1. Học viên khác truy cập -> 404
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.other_token}')
        res_other = self.client.get(url)
        self.assertEqual(res_other.status_code, status.HTTP_404_NOT_FOUND)

        # 2. Học viên chính chủ truy cập -> 200
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')
        res_owner = self.client.get(url)
        self.assertEqual(res_owner.status_code, status.HTTP_200_OK)
        self.assertEqual(res_owner.data['data']['title'], "Interview Preparation Roleplay")

    def test_send_message_to_ai_tutor_endpoint(self):
        """
        Kiểm tra POST /api/v1/ai/sessions/<session_id>/send/:
        - Gửi câu hỏi đến AI Tutor và nhận câu trả lời phản hồi thành công (201).
        """
        url = reverse('ai:send_message', kwargs={'session_id': self.session.id})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')

        payload = {
            'content': "Can you ask me a question for a software developer job interview?"
        }
        response = self.client.post(url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('user_message', response.data['data'])
        self.assertIn('ai_message', response.data['data'])
        self.assertEqual(response.data['data']['user_message']['content'], payload['content'])
        self.assertTrue(len(response.data['data']['ai_message']['content']) > 0)

    def test_grammar_check_direct_endpoint(self):
        """
        Kiểm tra POST /api/v1/ai/grammar-check/:
        - Phân tích và sửa lỗi ngữ pháp văn bản (200).
        """
        url = reverse('ai:grammar_check')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')

        payload = {
            'text': "I go to school yesterday and I meet my friend.",
            'target_level': 'B1'
        }
        response = self.client.post(url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['data']['has_errors'])
        self.assertIn('went', response.data['data']['corrected_text'])
        self.assertTrue(len(response.data['data']['errors']) > 0)

    def test_generate_teacher_quiz_api(self):
        """
        Kiểm tra POST /api/v1/ai/quizzes/generate/:
        - Giáo viên sinh câu hỏi theo chủ đề (200).
        - Học viên không có quyền (403).
        """
        url = reverse('ai:generate_teacher_quiz')

        # 1. Tạo Giáo viên
        teacher = CustomUser.objects.create_user(
            email='teacher.ai.view@example.com',
            password='Password123!',
            full_name='Teacher AI View',
            role=UserRole.TEACHER
        )
        teacher_token = str(RefreshToken.for_user(teacher).access_token)

        payload = {
            'topic': 'Present Perfect vs Past Simple',
            'level': 'B1',
            'count': 5,
            'skill': 'GRAMMAR'
        }

        # 2. Học viên gọi -> 403 Forbidden
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')
        res_student = self.client.post(url, payload, format='json')
        self.assertEqual(res_student.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Giáo viên gọi -> 200 OK
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
        res_teacher = self.client.post(url, payload, format='json')
        self.assertEqual(res_teacher.status_code, status.HTTP_200_OK)
        self.assertTrue(len(res_teacher.data['data']) >= 3)
        self.assertIn('content', res_teacher.data['data'][0])

    def test_generate_progress_quiz_api(self):
        """
        Kiểm tra POST /api/v1/ai/quizzes/generate-by-progress/:
        - Học viên sinh đề ôn tập AI sau khi hoàn thành bài học trong Chapter (201).
        """
        from apps.courses.models import Category, Course, Chapter, Lesson
        from apps.learning.models import Enrollment, LessonProgress

        # 1. Tạo khóa học, chương và bài học
        cat = Category.objects.create(name='View Test Cat')
        teacher = CustomUser.objects.create_user(
            email='teacher.prog.view@example.com',
            password='Password123!',
            full_name='Teacher Prog',
            role=UserRole.TEACHER
        )
        course = Course.objects.create(
            category=cat,
            teacher=teacher,
            title='IELTS Prep B1',
            level=EnglishLevel.B1,
            status='PUBLISHED'
        )
        chapter = Chapter.objects.create(course=course, title='Chapter 1: Reading Skills')
        lesson = Lesson.objects.create(chapter=chapter, title='Lesson 1: Skimming and Scanning')

        url = reverse('ai:generate_progress_quiz')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')

        # 2. Chưa ghi danh -> 400 Bad Request
        res_fail = self.client.post(url, {'chapter_id': str(chapter.id)}, format='json')
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Đã ghi danh & hoàn thành bài học -> 201 Created
        enrollment = Enrollment.objects.create(student=self.student, course=course)
        LessonProgress.objects.create(enrollment=enrollment, lesson=lesson, is_completed=True)

        res_success = self.client.post(url, {'chapter_id': str(chapter.id), 'num_questions': 5}, format='json')
        self.assertEqual(res_success.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res_success.data['success'])
        self.assertEqual(res_success.data['data']['quiz_type'], 'PRACTICE')
        self.assertTrue(res_success.data['data']['total_questions'] >= 3)

    def test_generate_personalized_roadmap_api(self):
        """Kiểm tra POST /api/v1/ai/roadmap/generate/ gắn khóa học thật PUBLISHED từ CSDL & lọc bỏ UUID giả."""
        from unittest.mock import patch
        from apps.courses.models import Category, Course, CourseStatus

        cat = Category.objects.create(name='Roadmap TOEIC')
        teacher = CustomUser.objects.create_user(
            email='teacher.roadmap@example.com',
            password='Password123!',
            full_name='Teacher Roadmap',
            role=UserRole.TEACHER,
        )
        real_course = Course.objects.create(
            category=cat,
            teacher=teacher,
            title='Chiến Thuật TOEIC 700+',
            level=EnglishLevel.B2,
            status=CourseStatus.PUBLISHED,
        )

        mock_roadmap = {
            'roadmap_title': 'Lộ Trình Chinh Phục TOEIC 700+',
            'roadmap_summary': 'Lộ trình cá nhân hóa 4 chặng.',
            'target_band': 'TOEIC 700+',
            'total_duration': '12 tuần',
            'steps': [
                {
                    'step_number': 1,
                    'phase': 'BƯỚC 01 • CẤP ĐỘ CEFR B2 (TOEIC)',
                    'title': 'LUYỆN ĐỀ TOEIC BỨT PHÁ',
                    'desc': 'Tập trung luyện đề thực chiến.',
                    'tags': [{'icon': 'fa-solid fa-bolt', 'label': 'TOEIC'}],
                    'estimated_weeks': '4 tuần',
                    'course_ids': [str(real_course.id), '00000000-0000-0000-0000-000000000000'],
                    'match_reason': 'Khớp trực tiếp mục tiêu TOEIC 700+.',
                }
            ],
        }

        class DummyProvider:
            def generate_personalized_roadmap(self, req_payload, candidate_courses):
                return mock_roadmap

        with patch('apps.ai.services.get_llm_provider', return_value=DummyProvider()):
            res = self.client.post(
                reverse('ai:generate_roadmap'),
                {
                    'current_level': 'B1',
                    'target_goal': 'Luyện thi TOEIC',
                    'target_score': '700+ TOEIC',
                    'num_stages': 4,
                },
                format='json',
            )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        steps = res.data['data']['steps']
        self.assertEqual(len(steps), 1)
        # Chỉ giữ khóa học có thật trong DB (UUID giả bị loại bỏ ở bước enrich)
        rec_courses = steps[0]['recommended_courses']
        self.assertEqual(len(rec_courses), 1)
        self.assertEqual(rec_courses[0]['id'], str(real_course.id))

    def test_generate_ipa_word_and_sentence_api(self):
        """Kiểm tra POST /api/v1/ai/ipa/generate/ cho từ vựng & câu luyện nói + chặn rỗng 400."""
        from unittest.mock import patch

        url = reverse('ai:generate_ipa')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')

        # Rỗng -> 400
        res_empty = self.client.post(url, {'text': '   ', 'mode': 'WORD'}, format='json')
        self.assertEqual(res_empty.status_code, status.HTTP_400_BAD_REQUEST)

        class DummyIPAProvider:
            def generate_ipa(self, text, mode='SENTENCE', accent='US', context=''):
                return {
                    'ipa': '/ˈskedʒ.uːl/',
                    'word_ipa_map': {'schedule': 'ˈskedʒ.uːl'},
                    'accent': accent,
                }

        with patch('apps.ai.llm_client.get_llm_provider', return_value=DummyIPAProvider()):
            res_ok = self.client.post(
                url,
                {'text': 'schedule', 'mode': 'WORD', 'accent': 'US'},
                format='json',
            )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(res_ok.data['data']['ipa'], '/ˈskedʒ.uːl/')
        self.assertIn('schedule', res_ok.data['data']['word_ipa_map'])

    def test_analyze_speech_intonation_api_and_cache(self):
        """Kiểm tra POST /api/v1/ai/speaking/analyze-intonation/ hoạt động & sử dụng cache ở lần gọi thứ 2."""
        from unittest.mock import patch
        from django.core.cache import cache

        cache.clear()
        url = reverse('ai:analyze_speech_intonation')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')

        call_counter = {'n': 0}

        def fake_analyze(self_prov, target_sentence, spoken_text, score=100, words_analysis=None, **kwargs):
            call_counter['n'] += 1
            return {
                'provider': 'AI Coach (llama-3.3-70b-versatile)',
                'overall_intonation_score': score,
                'intonation_pattern': 'Falling Tone ↘',
                'overall_comment_vi': 'Phát âm khá rõ ràng.',
                'stress_and_rhythm': [],
                'linking_and_pausing': 'Nối âm mượt mà.',
                'mouth_and_tongue_tips': 'Bật âm cuối rõ.',
                'suggested_practice_vi': 'Đọc lại 3 lần.',
            }

        payload = {
            'target_sentence': 'Nice to meet you today.',
            'spoken_text': 'Nice to meet you today',
            'score': 95,
            'words_analysis': [],
        }
        with patch('apps.ai.llm_client.GroqLLMProvider.analyze_speech_intonation', new=fake_analyze), \
             patch('apps.ai.llm_client.GeminiLLMProvider.analyze_speech_intonation', new=fake_analyze), \
             patch('apps.ai.llm_client.FallbackMockLLMProvider.analyze_speech_intonation', new=fake_analyze):
            r1 = self.client.post(url, payload, format='json')
            r2 = self.client.post(url, payload, format='json')

        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.assertEqual(r1.data['data']['overall_intonation_score'], 95)
        self.assertEqual(call_counter['n'], 1)

    def test_generate_course_description_with_context_and_permissions(self):
        """Kiểm tra POST /api/v1/ai/courses/generate-description/ cho phép giảng viên mở rộng ngữ cảnh, chặn học viên 403."""
        from unittest.mock import patch

        url = reverse('ai:generate_course_description')
        teacher = CustomUser.objects.create_user(
            email='teacher.desc.ai@example.com',
            password='Password123!',
            full_name='Teacher Desc',
            role=UserRole.TEACHER,
        )
        teacher_token = str(RefreshToken.for_user(teacher).access_token)

        payload = {
            'target_type': 'LESSON',
            'title': 'Tiếng Anh Công Sở B2',
            'chapter_title': 'Chương 2: Viết Email',
            'lesson_title': 'Cấu trúc Email Thương mại',
            'level': 'B2',
            'context': 'Giúp người học nắm cấu trúc mở đầu và kết email chuyên nghiệp.',
        }

        # Học viên -> 403
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')
        res_stu = self.client.post(url, payload, format='json')
        self.assertEqual(res_stu.status_code, status.HTTP_403_FORBIDDEN)

        # Giảng viên -> 200
        class DummyDescProvider:
            def generate_lesson_content(self, course_title, chapter_title, lesson_title, level='B1', context=''):
                return f"- Trọng tâm bài '{lesson_title}': {context}"

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {teacher_token}')
        with patch('apps.ai.llm_client.get_llm_provider', return_value=DummyDescProvider()):
            res_t = self.client.post(url, payload, format='json')
        self.assertEqual(res_t.status_code, status.HTTP_200_OK)
        self.assertIn('Cấu trúc Email Thương mại', res_t.data['data']['description'])

    def test_balance_quiz_answer_positions_evenly_across_abcd(self):
        """Kiểm tra AIQuizService._balance_quiz_answer_positions chia đều đáp án A/B/C/D và không đảo câu 'All of the above'."""
        from collections import Counter
        from apps.ai.services import AIQuizService

        # 20 câu toàn bộ đáp án ở vị trí B -> phải chia chính xác 5A, 5B, 5C, 5D
        all_b_questions = [
            {
                'content': f'Sample question {i}',
                'options': [
                    {'content': 'A. Wrong 1', 'is_correct': False},
                    {'content': 'B. Right Answer', 'is_correct': True},
                    {'content': 'C. Wrong 2', 'is_correct': False},
                    {'content': 'D. Wrong 3', 'is_correct': False},
                ],
            }
            for i in range(20)
        ]
        balanced = AIQuizService._balance_quiz_answer_positions(all_b_questions)
        counts = Counter(
            next(idx for idx, opt in enumerate(q['options']) if opt['is_correct'])
            for q in balanced
        )
        self.assertEqual(dict(counts), {0: 5, 1: 5, 2: 5, 3: 5})
        # Kiểm tra đã xóa tiền tố 'B. ' thừa
        for q in balanced:
            for opt in q['options']:
                self.assertFalse(opt['content'].startswith(('A. ', 'B. ', 'C. ', 'D. ')))

        # Câu chứa 'All of the above' phải giữ nguyên vị trí
        ref_q = [{
            'content': 'Which is valid?',
            'options': [
                {'content': 'Option 1', 'is_correct': False},
                {'content': 'Option 2', 'is_correct': False},
                {'content': 'Option 3', 'is_correct': False},
                {'content': 'All of the above', 'is_correct': True},
            ],
        }]
        kept = AIQuizService._balance_quiz_answer_positions(ref_q)
        self.assertEqual(kept[0]['options'][3]['content'], 'All of the above')
        self.assertTrue(kept[0]['options'][3]['is_correct'])


