from django.db import IntegrityError
from django.test import TestCase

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


class FlashcardsModelsTest(TestCase):
    """Kiểm thử Unit Tests cho các Model trong apps/flashcards."""

    def setUp(self):
        self.teacher = CustomUser.objects.create_user(
            email='fc.teacher.model@example.com',
            password='Password123!',
            full_name='Teacher FC Model',
            role=UserRole.TEACHER,
        )
        self.student = CustomUser.objects.create_user(
            email='fc.student.model@example.com',
            password='Password123!',
            full_name='Student FC Model',
            role=UserRole.STUDENT,
        )
        self.category = Category.objects.create(name='Vocab Model Cat')
        self.course = Course.objects.create(
            category=self.category,
            teacher=self.teacher,
            title='Business Vocabulary B2',
            level=EnglishLevel.B2,
            status=CourseStatus.PUBLISHED,
        )

    def test_deck_auto_code_and_course_metadata(self):
        """Tạo FlashcardDeck không truyền code -> tự động sinh code và gán author_name, course_title."""
        deck = FlashcardDeck.objects.create(
            title='Office Essentials',
            level='B2',
            category=DeckCategory.TEACHER,
            author=self.teacher,
            course=self.course,
            access_scope=AccessScope.PUBLIC,
            status=DeckStatus.PUBLISHED,
        )
        self.assertTrue(deck.code.startswith('deck_'))
        self.assertEqual(deck.author_name, 'Teacher FC Model')
        self.assertEqual(deck.course_title, 'Business Vocabulary B2')

    def test_flashcard_creation_and_ordering(self):
        """Thẻ từ vựng trong cùng deck sắp xếp đúng theo trường order."""
        deck = FlashcardDeck.objects.create(
            title='Daily Core',
            author=self.teacher,
            status=DeckStatus.PUBLISHED,
        )
        c2 = Flashcard.objects.create(deck=deck, word='schedule', ipa='/ˈskedʒ.uːl/', meaning='Lịch trình', order=2)
        c1 = Flashcard.objects.create(deck=deck, word='commute', ipa='/kəˈmjuːt/', meaning='Đi lại hàng ngày', order=1)

        ordered_words = list(deck.cards.values_list('word', flat=True))
        self.assertEqual(ordered_words, [c1.word, c2.word])

    def test_user_card_progress_unique_constraint(self):
        """Mỗi học viên chỉ có 1 bản ghi UserCardProgress duy nhất cho 1 thẻ từ vựng."""
        deck = FlashcardDeck.objects.create(title='Unique Deck', author=self.teacher, status=DeckStatus.PUBLISHED)
        card = Flashcard.objects.create(deck=deck, word='mitigate', meaning='Giảm nhẹ')
        UserCardProgress.objects.create(user=self.student, card=card, deck=deck, is_mastered=True)

        with self.assertRaises(IntegrityError):
            UserCardProgress.objects.create(user=self.student, card=card, deck=deck, is_review=True)
