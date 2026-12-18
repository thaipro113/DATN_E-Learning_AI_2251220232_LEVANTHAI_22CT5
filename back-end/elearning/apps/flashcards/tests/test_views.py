from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import CustomUser, EnglishLevel, UserRole
from apps.courses.models import Category, Course, CourseStatus
from apps.flashcards.models import (
    AccessScope,
    DeckCategory,
    DeckStatus,
    Flashcard,
    FlashcardDeck,
    UserCardProgress,
)
from apps.learning.models import Enrollment, EnrollmentStatus


class FlashcardsAPITest(APITestCase):
    """Kiểm thử API tích hợp toàn diện cho Flashcards (Deck, Card, Quy trình duyệt & Tiến độ học thẻ)."""

    def setUp(self):
        self.admin = CustomUser.objects.create_superuser(
            email='fc.admin@example.com',
            password='Password123!',
            full_name='Admin FC',
        )
        self.reviewer = CustomUser.objects.create_user(
            email='fc.reviewer@example.com',
            password='Password123!',
            full_name='Reviewer FC',
            role=UserRole.REVIEWER,
        )
        self.teacher = CustomUser.objects.create_user(
            email='fc.teacher@example.com',
            password='Password123!',
            full_name='Teacher FC',
            role=UserRole.TEACHER,
        )
        self.student = CustomUser.objects.create_user(
            email='fc.student@example.com',
            password='Password123!',
            full_name='Student FC',
            role=UserRole.STUDENT,
        )

        self.admin_token = str(RefreshToken.for_user(self.admin).access_token)
        self.reviewer_token = str(RefreshToken.for_user(self.reviewer).access_token)
        self.teacher_token = str(RefreshToken.for_user(self.teacher).access_token)
        self.student_token = str(RefreshToken.for_user(self.student).access_token)

        self.cat = Category.objects.create(name='IELTS FC')
        self.course = Course.objects.create(
            category=self.cat,
            teacher=self.teacher,
            title='IELTS Vocab Master',
            level=EnglishLevel.C1,
            status=CourseStatus.PUBLISHED,
        )

        self.public_deck = FlashcardDeck.objects.create(
            code='PUB_DECK_01',
            title='Public Academic Deck',
            category=DeckCategory.SYSTEM,
            author=self.admin,
            access_scope=AccessScope.PUBLIC,
            is_public=True,
            status=DeckStatus.PUBLISHED,
        )
        self.draft_deck = FlashcardDeck.objects.create(
            code='DRAFT_DECK_01',
            title='Teacher Draft Deck',
            category=DeckCategory.TEACHER,
            author=self.teacher,
            course=self.course,
            access_scope=AccessScope.PUBLIC,
            is_public=True,
            status=DeckStatus.DRAFT,
        )
        self.enrolled_only_deck = FlashcardDeck.objects.create(
            code='ENROLLED_DECK_01',
            title='Enrolled Only Course Deck',
            category=DeckCategory.TEACHER,
            author=self.teacher,
            course=self.course,
            access_scope=AccessScope.ENROLLED,
            is_public=False,
            status=DeckStatus.PUBLISHED,
        )
        self.card1 = Flashcard.objects.create(
            deck=self.public_deck,
            word='ubiquitous',
            ipa='/juːˈbɪk.wɪ.təs/',
            part_of_speech='Adj',
            meaning='Có mặt khắp nơi',
        )

    def _extract_list(self, response_data):
        if isinstance(response_data, dict):
            return response_data.get('results', response_data.get('data', []))
        return response_data

    def test_guest_lists_only_public_published_decks(self):
        """Khách chưa đăng nhập chỉ thấy bộ thẻ PUBLISHED + is_public=True."""
        url = reverse('flashcards:deck-list')
        res = self.client.get(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        codes = [item['code'] for item in self._extract_list(res.data)]
        self.assertIn('PUB_DECK_01', codes)
        self.assertNotIn('DRAFT_DECK_01', codes)
        self.assertNotIn('ENROLLED_DECK_01', codes)

    def test_teacher_create_deck_and_add_cards(self):
        """Giảng viên tạo bộ thẻ mới (xuất bản trực tiếp PUBLISHED, không cần chờ duyệt) và thêm từ vựng kèm IPA."""
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.teacher_token}')
        deck_res = self.client.post(
            reverse('flashcards:deck-list'),
            {
                'title': 'TOEIC Finance Core',
                'description': 'Từ vựng tài chính doanh nghiệp',
                'level': 'B2',
                'course': str(self.course.id),
            },
            format='json',
        )
        self.assertEqual(deck_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(deck_res.data['status'], DeckStatus.PUBLISHED)
        new_deck_id = deck_res.data['id']

        card_res = self.client.post(
            reverse('flashcards:card-list'),
            {
                'deck': new_deck_id,
                'word': 'reimburse',
                'ipa': '/ˌriː.ɪmˈbɜːs/',
                'part_of_speech': 'Verb',
                'meaning': 'Hoàn trả chi phí',
            },
            format='json',
        )
        self.assertEqual(card_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(card_res.data['word'], 'reimburse')

    def test_submit_review_empty_deck_rejected_and_valid_deck_pending(self):
        """Gửi thẩm định bộ thẻ rỗng bị chặn 400; thêm ít nhất 1 thẻ -> chuyển PENDING thành công."""
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.teacher_token}')
        submit_url = reverse('flashcards:deck-submit-review', kwargs={'id': self.draft_deck.id})

        res_empty = self.client.post(submit_url)
        self.assertEqual(res_empty.status_code, status.HTTP_400_BAD_REQUEST)

        Flashcard.objects.create(deck=self.draft_deck, word='consensus', meaning='Sự đồng thuận')
        res_ok = self.client.post(submit_url)
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.draft_deck.refresh_from_db()
        self.assertEqual(self.draft_deck.status, DeckStatus.PENDING)

    def test_reviewer_reject_resubmit_and_approve_deck_workflow(self):
        """Quy trình thẩm định hoàn chỉnh: Giảng viên gửi -> Reviewer từ chối -> Nộp lại -> Duyệt xuất bản."""
        Flashcard.objects.create(deck=self.draft_deck, word='empirical', meaning='Thực nghiệm')
        self.draft_deck.status = DeckStatus.PENDING
        self.draft_deck.save()

        review_url = reverse('flashcards:deck-review', kwargs={'id': self.draft_deck.id})

        # 1. Học viên không có quyền duyệt -> 403
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.student_token}')
        res_forbidden = self.client.post(review_url, {'status': DeckStatus.PUBLISHED}, format='json')
        self.assertEqual(res_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # 2. Reviewer từ chối nhưng thiếu lý do -> 400
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.reviewer_token}')
        res_no_reason = self.client.post(review_url, {'status': DeckStatus.REJECTED}, format='json')
        self.assertEqual(res_no_reason.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Reviewer từ chối kèm lý do -> 200 REJECTED
        res_reject = self.client.post(
            review_url,
            {'status': DeckStatus.REJECTED, 'rejection_reason': 'Cần bổ sung thêm ví dụ minh họa.'},
            format='json',
        )
        self.assertEqual(res_reject.status_code, status.HTTP_200_OK)
        self.draft_deck.refresh_from_db()
        self.assertEqual(self.draft_deck.status, DeckStatus.REJECTED)

        # 4. Giảng viên nộp lại (resubmit) -> 200 PENDING
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.teacher_token}')
        res_resubmit = self.client.post(reverse('flashcards:deck-resubmit', kwargs={'id': self.draft_deck.id}))
        self.assertEqual(res_resubmit.status_code, status.HTTP_200_OK)
        self.draft_deck.refresh_from_db()
        self.assertTrue(self.draft_deck.is_resubmitted)
        self.assertEqual(self.draft_deck.status, DeckStatus.PENDING)

        # 5. Reviewer phê duyệt -> 200 PUBLISHED
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.reviewer_token}')
        res_approve = self.client.post(review_url, {'status': DeckStatus.PUBLISHED}, format='json')
        self.assertEqual(res_approve.status_code, status.HTTP_200_OK)
        self.draft_deck.refresh_from_db()
        self.assertEqual(self.draft_deck.status, DeckStatus.PUBLISHED)

    def test_student_toggle_mastered_and_toggle_review_progress(self):
        """Học viên bật/tắt trạng thái Đã thuộc & Cần ôn lại; hai cờ loại trừ nhau đúng nghiệp vụ."""
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.student_token}')
        mastered_url = reverse('flashcards:progress-toggle-mastered')
        review_url = reverse('flashcards:progress-toggle-review')

        # 1. Đánh dấu đã thuộc
        r1 = self.client.post(mastered_url, {'card_id': str(self.card1.id)}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertTrue(r1.data['is_mastered'])
        self.assertFalse(r1.data['is_review'])

        # 2. Chuyển sang cần ôn lại -> tự động tắt is_mastered
        r2 = self.client.post(review_url, {'card_id': str(self.card1.id)}, format='json')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.assertFalse(r2.data['is_mastered'])
        self.assertTrue(r2.data['is_review'])

        # 3. Kiểm tra danh sách progress của học viên
        list_res = self.client.get(reverse('flashcards:progress-list'))
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(self._extract_list(list_res.data)), 1)

    def test_enrolled_scope_deck_visibility_for_student(self):
        """Bộ thẻ ENROLLED chỉ hiển thị sau khi học viên ghi danh khóa học tương ứng."""
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.student_token}')
        url = reverse('flashcards:deck-list')

        res_before = self.client.get(url)
        codes_before = [d['code'] for d in self._extract_list(res_before.data)]
        self.assertNotIn('ENROLLED_DECK_01', codes_before)

        Enrollment.objects.create(student=self.student, course=self.course, status=EnrollmentStatus.ACTIVE)

        res_after = self.client.get(url)
        codes_after = [d['code'] for d in self._extract_list(res_after.data)]
        self.assertIn('ENROLLED_DECK_01', codes_after)
