import random
import re
import uuid
from typing import Tuple, Dict, Any, List, Optional
from django.db import transaction
from django.db.models import Q
from apps.accounts.models import CustomUser
from apps.courses.models import Course, Chapter, Lesson
from apps.learning.models import Enrollment, LessonProgress
from apps.assessments.models import (
    Quiz,
    Question,
    AnswerOption,
    QuizType,
    QuestionType,
    SkillType,
    QuestionAIAnalysis
)
from .models import ChatSession, ChatMessage, SessionType, MessageSenderType
from .prompts import build_system_prompt, build_quiz_generation_prompt
from .llm_client import get_llm_provider


class AIService:
    """
    Tầng xử lý nghiệp vụ cho Hệ thống Trợ lý Gia sư AI và Phân tích Ngữ pháp.
    """

    @staticmethod
    def create_session(student: CustomUser, validated_data: dict) -> ChatSession:
        """
        Khởi tạo phiên trò chuyện AI mới và lưu tin nhắn mở đầu (nếu có).
        """
        initial_message = validated_data.pop('initial_message', None)
        session = ChatSession.objects.create(student=student, **validated_data)
        if initial_message:
            ChatMessage.objects.create(
                session=session,
                sender_type=MessageSenderType.AI,
                content=initial_message,
                model_used='AI Communication Coach'
            )
        return session

    @staticmethod
    def list_student_sessions(student: CustomUser, filters: Dict[str, Any] = None):
        """
        Lấy danh sách các phiên trò chuyện của học viên (ADMIN / Staff sẽ xem toàn bộ phiên của hệ thống).
        """
        filters = filters or {}
        if getattr(student, 'role', '') == 'ADMIN' or getattr(student, 'is_staff', False) or getattr(student, 'is_superuser', False):
            queryset = ChatSession.objects.filter(is_active=True).select_related('student', 'course', 'lesson')
        else:
            queryset = ChatSession.objects.filter(student=student, is_active=True).select_related('course', 'lesson')

        session_type = filters.get('session_type')
        if session_type:
            queryset = queryset.filter(session_type=session_type.upper())

        search = filters.get('search')
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search) |
                Q(student__full_name__icontains=search) |
                Q(student__email__icontains=search) |
                Q(course__title__icontains=search) |
                Q(lesson__title__icontains=search)
            )

        return queryset.order_by('-updated_at')

    @staticmethod
    def get_session_detail(user: CustomUser, session_id: str) -> Optional[ChatSession]:
        """
        Lấy chi tiết phiên trò chuyện kèm toàn bộ lịch sử tin nhắn.
        """
        try:
            session_uuid = uuid.UUID(str(session_id))
            queryset = ChatSession.objects.select_related('student', 'course', 'lesson').prefetch_related('messages')

            if user.role != 'ADMIN':
                queryset = queryset.filter(student=user)

            return queryset.filter(id=session_uuid).first()
        except (ValueError, TypeError):
            return None

    @staticmethod
    def delete_session(user: CustomUser, session_id: str) -> bool:
        """
        Xóa (Soft delete) phiên trò chuyện.
        """
        session = AIService.get_session_detail(user=user, session_id=session_id)
        if not session:
            return False

        session.is_active = False
        session.save(update_fields=['is_active', 'updated_at'])
        return True

    @staticmethod
    def send_message_and_get_ai_reply(
        student: CustomUser,
        session_id: str,
        content: str,
        audio_url: str = None
    ) -> Tuple[bool, str, Optional[ChatMessage], Optional[ChatMessage]]:
        """
        Gửi tin nhắn từ học viên, lưu vào DB, gọi LLM xử lý và lưu tin nhắn phản hồi của AI.
        """
        session = AIService.get_session_detail(user=student, session_id=session_id)
        if not session:
            return False, "Không tìm thấy phiên trò chuyện yêu cầu.", None, None

        if not content or not content.strip():
            return False, "Nội dung tin nhắn không được để trống.", None, None

        with transaction.atomic():
            # 1. Lưu tin nhắn của học viên
            user_message = ChatMessage.objects.create(
                session=session,
                sender_type=MessageSenderType.USER,
                content=content.strip(),
                audio_url=audio_url
            )

            # 2. Xây dựng System Prompt kèm ngữ cảnh khóa học/bài học
            course_title = session.course.title if session.course else None
            lesson_title = session.lesson.title if session.lesson else None
            student_level = getattr(session, 'target_level', None) or session.student.level or 'B1'

            system_prompt = build_system_prompt(
                session_type=session.session_type,
                target_level=student_level,
                course_title=course_title,
                lesson_title=lesson_title
            )

            # Lấy 10 tin nhắn gần nhất để làm ngữ cảnh hội thoại liên tục
            recent_messages = list(session.messages.order_by('-created_at')[:10])[::-1]
            history = []
            for msg in recent_messages:
                role = 'user' if msg.sender_type == MessageSenderType.USER else 'assistant'
                history.append({'role': role, 'content': msg.content})

            # 3. Gọi LLM Provider
            provider = get_llm_provider()
            reply_text, grammar_corrections, token_count, model_name = provider.generate_chat_response(
                messages=history,
                system_prompt=system_prompt
            )

            # 4. Lưu tin nhắn phản hồi của AI
            ai_message = ChatMessage.objects.create(
                session=session,
                sender_type=MessageSenderType.AI,
                content=reply_text,
                grammar_corrections=grammar_corrections or {},
                token_count=token_count,
                model_used=model_name
            )

            # Cập nhật thời điểm phiên chat
            session.save(update_fields=['updated_at'])

        return True, "Gửi tin nhắn và nhận phản hồi AI thành công!", user_message, ai_message

    @staticmethod
    def check_grammar_text(text: str, target_level: str = 'B1') -> Dict[str, Any]:
        """
        API Chuyên biệt: Phân tích & Sửa lỗi ngữ pháp/từ vựng cho một đoạn văn bản.
        """
        if not text or not text.strip():
            return {
                'has_errors': False,
                'original_text': '',
                'corrected_text': '',
                'errors_count': 0,
                'errors': [],
                'better_alternatives': [],
                'overall_comment_vi': "Vui lòng nhập đoạn văn bản cần kiểm tra."
            }

        provider = get_llm_provider()
        return provider.analyze_grammar(text=text.strip(), target_level=target_level)

    @staticmethod
    def analyze_speech_intonation(
        target_sentence: str,
        spoken_text: str = '',
        score: int = 100,
        words_analysis: list = None
    ) -> Dict[str, Any]:
        """
        Đánh giá chuyên sâu ngữ điệu (Intonation), trọng âm (Stress), nối âm và khẩu hình khi học viên luyện nói.
        Ưu tiên Groq siêu tốc (llama-3.3-70b-versatile / llama-3.1-8b-instant) để phản hồi trong ~1 giây,
        dự phòng sang Google Gemini 2.5 Flash và có cache ngắn hạn tránh gọi trùng lặp.
        """
        import hashlib
        import os
        from django.conf import settings
        from django.core.cache import cache
        from .llm_client import GeminiLLMProvider, GroqLLMProvider, FallbackMockLLMProvider

        norm_target = (target_sentence or '').strip()
        norm_spoken = (spoken_text or '').strip()
        cache_raw = f"{norm_target.lower()}|{norm_spoken.lower()}|{int(score or 0)}"
        cache_key = f"speech_intonation:{hashlib.md5(cache_raw.encode('utf-8')).hexdigest()}"
        cached = cache.get(cache_key)
        if cached:
            return cached

        try:
            groq_key = (os.getenv('GROQ_API_KEY') or getattr(settings, 'GROQ_API_KEY', '') or '').strip()
            gemini_key = (os.getenv('GEMINI_API_KEY') or getattr(settings, 'GEMINI_API_KEY', '') or '').strip()

            if groq_key and groq_key.startswith('gsk_'):
                provider = GroqLLMProvider(api_key=groq_key, model='llama-3.3-70b-versatile')
            elif gemini_key:
                provider = GeminiLLMProvider(api_key=gemini_key, model='gemini-2.5-flash')
            else:
                provider = FallbackMockLLMProvider()

            result = provider.analyze_speech_intonation(
                target_sentence=norm_target,
                spoken_text=norm_spoken,
                score=score,
                words_analysis=words_analysis
            )
            if isinstance(result, dict):
                cache.set(cache_key, result, timeout=900)
            return result
        except Exception:
            return FallbackMockLLMProvider().analyze_speech_intonation(
                target_sentence=norm_target,
                spoken_text=norm_spoken,
                score=score,
                words_analysis=words_analysis
            )


class AIQuizService:
    """
    Tầng xử lý nghiệp vụ cho việc Sinh bài tập trắc nghiệm tự động bằng AI (AI Quiz Generation Engine).
    Hỗ trợ 2 Use Case:
    1. Học viên: Tự động tạo Quiz ôn tập nhanh dựa trên các bài học đã hoàn thành trong Chapter (UC_S7).
    2. Giáo viên: Sinh bộ câu hỏi trắc nghiệm theo Topic, Trình độ CEFR và Kỹ năng (UC_T4).
    """

    @staticmethod
    def generate_practice_quiz_by_progress(
        student: CustomUser,
        chapter_id: str,
        num_questions: int = 5
    ) -> Tuple[bool, str, Optional[Quiz]]:
        """
        Sinh đề ôn tập AI tức thời dựa trên các bài học đã học trong Chapter của học viên.
        """
        try:
            chapter_uuid = uuid.UUID(str(chapter_id))
            chapter = Chapter.objects.select_related('course').filter(id=chapter_uuid).first()
        except (ValueError, TypeError):
            return False, "Mã chương học không hợp lệ.", None

        if not chapter:
            return False, "Không tìm thấy chương học yêu cầu.", None

        course = chapter.course

        # 1. Kiểm tra lần ghi danh của học viên
        enrollment = Enrollment.objects.filter(student=student, course=course).first()
        if not enrollment:
            return False, "Bạn chưa ghi danh vào khóa học chứa chương này.", None

        # 2. Lấy danh sách các bài học mà học viên ĐÃ HOÀN THÀNH trong chương này
        completed_progresses = LessonProgress.objects.filter(
            enrollment=enrollment,
            lesson__chapter=chapter,
            is_completed=True
        ).select_related('lesson')

        if not completed_progresses.exists():
            # Nếu chưa đánh dấu hoàn thành, lấy các bài học trong chương để học viên có thể ôn tập ngay
            chapter_lessons = Lesson.objects.filter(chapter=chapter).order_by('order_index')
            if chapter_lessons.exists():
                completed_lessons_info = [
                    f"{l.title} ({l.content[:120] if l.content else 'Kiến thức trọng tâm bài học'})"
                    for l in chapter_lessons
                ]
            else:
                return False, f"Chương '{chapter.title}' chưa có bài học nào để tạo đề ôn tập.", None
        else:
            completed_lessons_info = [
                f"{p.lesson.title} ({p.lesson.content[:120] if p.lesson.content else 'Kiến thức trọng tâm bài học'})"
                for p in completed_progresses
            ]

        # 3. Tạo Prompt bám sát ngữ cảnh các bài đã học
        prompt = build_quiz_generation_prompt(
            context_type='PROGRESS_BASED',
            target_level=student.level or 'B1',
            num_questions=min(max(num_questions, 3), 10),
            chapter_title=chapter.title,
            completed_lessons=completed_lessons_info
        )

        # 4. Gọi LLM Provider sinh câu hỏi và cân bằng đều vị trí đáp án A/B/C/D
        provider = get_llm_provider()
        questions_raw = provider.generate_quiz_questions(prompt)

        if not questions_raw:
            return False, "Không thể sinh câu hỏi từ mô hình AI vào lúc này. Vui lòng thử lại sau.", None

        questions_raw = AIQuizService._balance_quiz_answer_positions(questions_raw)

        # 5. Định dạng đề thi và các phương án trả lời trực tiếp (Không lưu rác vào CSDL)
        formatted_questions = []
        for q_idx, q_data in enumerate(questions_raw, start=1):
            skill_val = q_data.get('skill', 'GRAMMAR')
            if skill_val not in [c[0] for c in SkillType.choices]:
                skill_val = SkillType.GRAMMAR

            level_val = q_data.get('level', student.level or 'B1')
            options_data = q_data.get('options', [])
            has_correct = any(opt.get('is_correct') is True or str(opt.get('is_correct')).lower() == 'true' for opt in options_data)

            clean_options = []
            for opt_idx, opt in enumerate(options_data, start=1):
                is_corr = bool(opt.get('is_correct') is True or str(opt.get('is_correct')).lower() == 'true')
                if not has_correct and opt_idx == 1:
                    is_corr = True
                clean_options.append({
                    'id': f"opt-{q_idx}-{opt_idx}",
                    'content': opt.get('content', f"Option {opt_idx}"),
                    'is_correct': is_corr,
                    'order_index': opt_idx
                })

            formatted_questions.append({
                'id': f"q-{q_idx}",
                'content': q_data.get('content', f"Question {q_idx}"),
                'question_type': 'SINGLE_CHOICE',
                'skill': skill_val,
                'level': level_val,
                'explanation': q_data.get('explanation_vi') or q_data.get('explanation', ''),
                'points': float(q_data.get('points', 1.0)),
                'options': clean_options,
                'order_index': q_idx
            })

        quiz_dict = {
            'id': f"temp-ai-quiz-{uuid.uuid4()}",
            'title': f"⚡ Ôn tập AI: {chapter.title}",
            'description': f"Đề ôn tập thích ứng được AI tạo tự động dựa trên {len(completed_lessons_info)} bài học bạn đã học trong chương '{chapter.title}'.",
            'quiz_type': 'PRACTICE',
            'level': student.level or 'B1',
            'time_limit_minutes': max(len(formatted_questions) * 2, 5),
            'passing_score': 70.0,
            'total_questions': len(formatted_questions),
            'questions': formatted_questions,
        }

        return True, f"Tạo đề ôn tập AI thành công gồm {len(formatted_questions)} câu hỏi!", quiz_dict

    @staticmethod
    def _balance_quiz_answer_positions(questions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Cân bằng và xáo trộn vị trí đáp án đúng chia đều vào 4 phương án A (0), B (1), C (2), D (3)
        để tránh thiên vị vị trí của mô hình AI (VD: luôn đặt đáp án đúng ở B).
        """
        if not questions:
            return questions

        n = len(questions)
        base_slots = [0, 1, 2, 3]
        target_slots = base_slots * (n // 4) + random.sample(base_slots, n % 4)
        random.shuffle(target_slots)

        positional_markers = (
            'all of the above',
            'none of the above',
            'both a and b',
            'both a and c',
            'both b and c',
            'tất cả các đáp án',
            'tất cả đáp án',
            'cả a và b',
            'cả 3 đáp án',
        )

        for idx, q in enumerate(questions):
            options = q.get('options')
            if not isinstance(options, list) or len(options) != 4:
                continue

            # Tránh đảo vị trí nếu có đáp án tham chiếu chữ cái/vị trí kiểu "All of the above"
            combined_text = ' '.join(str(opt.get('content', '')).lower() for opt in options if isinstance(opt, dict))
            if any(marker in combined_text for marker in positional_markers):
                continue

            normalized_opts = []
            correct_opt = None
            wrong_opts = []

            for opt in options:
                if not isinstance(opt, dict):
                    continue
                clean_content = re.sub(r'^[A-Da-d][\.\)\:]\s+', '', str(opt.get('content', '')).strip())
                is_corr = bool(opt.get('is_correct') is True or str(opt.get('is_correct')).lower() == 'true')
                new_opt = {**opt, 'content': clean_content, 'is_correct': False}
                if is_corr and correct_opt is None:
                    new_opt['is_correct'] = True
                    correct_opt = new_opt
                else:
                    wrong_opts.append(new_opt)
                normalized_opts.append(new_opt)

            if correct_opt is None or len(wrong_opts) != 3:
                continue

            random.shuffle(wrong_opts)
            target_idx = target_slots[idx]
            reordered = wrong_opts[:target_idx] + [correct_opt] + wrong_opts[target_idx:]
            for o_idx, opt in enumerate(reordered, start=1):
                if 'order_index' in opt:
                    opt['order_index'] = o_idx
            q['options'] = reordered

        return questions

    @staticmethod
    def generate_quiz_for_teacher(
        teacher: CustomUser,
        topic: str,
        level: str = 'B1',
        count: int = 10,
        skill: str = 'GRAMMAR'
    ) -> Tuple[bool, str, List[Dict[str, Any]]]:
        """
        Sinh danh sách câu hỏi trắc nghiệm theo chủ đề để Giáo viên xem trước và chỉnh sửa trên Form.
        """
        count = min(max(count, 1), 50)
        provider = get_llm_provider()

        # Tự động chia batch tối đa 10 câu/lần khi sinh 20-50 câu để tránh tràn token JSON
        batch_size = 10
        all_questions: List[Dict[str, Any]] = []
        seen_contents = set()
        total_batches = (count + batch_size - 1) // batch_size

        for batch_idx in range(total_batches):
            remaining = count - len(all_questions)
            if remaining <= 0:
                break
            current_batch_count = min(batch_size, remaining)
            batch_topic = topic
            if total_batches > 1:
                batch_topic = (
                    f"{topic}\n"
                    f"(Phần {batch_idx + 1}/{total_batches}: Hãy tạo đúng {current_batch_count} câu hỏi HOÀN TOÀN MỚI, "
                    f"đa dạng ngữ cảnh và KHÔNG trùng lặp với các câu trước đó.)"
                )

            prompt = build_quiz_generation_prompt(
                context_type='TOPIC_BASED',
                target_level=level,
                num_questions=current_batch_count,
                topic=batch_topic,
                skill=skill
            )
            batch_questions = provider.generate_quiz_questions(prompt) or []
            for q in batch_questions:
                norm_text = str(q.get('content', '')).strip().lower()
                if norm_text and norm_text not in seen_contents:
                    seen_contents.add(norm_text)
                    all_questions.append(q)
                elif norm_text and len(all_questions) < count and total_batches == 1:
                    all_questions.append(q)
                if len(all_questions) >= count:
                    break

        if not all_questions:
            return False, "Không thể sinh câu hỏi vào lúc này. Vui lòng thử lại.", []

        balanced_questions = AIQuizService._balance_quiz_answer_positions(all_questions[:count])
        return True, f"Sinh thành công {len(balanced_questions)} câu hỏi trắc nghiệm từ AI!", balanced_questions


class QuestionAnalysisAIService:
    """
    Dịch vụ AI phân tích ngữ pháp, chủ đề học thuật và độ khó CEFR cho câu hỏi kiểm tra.
    Sử dụng LLM thật (Groq Cloud / Gemini), tuyệt đối không dùng keyword matching hay regex.
    """

    @staticmethod
    def analyze_question_data(question_data: dict) -> dict:
        """
        Gửi dữ liệu câu hỏi tới LLM Provider để nhận JSON phân tích học thuật.
        Pipeline: question data -> prompt -> LLM API -> structured JSON -> validation -> return
        """
        provider = get_llm_provider()
        return provider.analyze_question(question_data)

    @staticmethod
    def analyze_and_store_question(
        question: Question,
        student_answer: Optional[str] = None,
        force_refresh: bool = False
    ) -> QuestionAIAnalysis:
        """
        Trích xuất toàn bộ thông tin câu hỏi (nội dung, phương án, đáp án đúng, explanation),
        gửi qua LLM phân tích ngữ cảnh và lưu kết quả vào bảng QuestionAIAnalysis.
        """
        if not force_refresh:
            existing = QuestionAIAnalysis.objects.filter(question=question).first()
            if existing:
                return existing

        options = question.options.all().order_by('order_index')
        options_lines = []
        correct_answer_str = ""

        option_letters = ['A', 'B', 'C', 'D', 'E', 'F']
        for idx, opt in enumerate(options):
            letter = option_letters[idx] if idx < len(option_letters) else str(idx + 1)
            options_lines.append(f"{letter}. {opt.content}")
            if opt.is_correct:
                correct_answer_str = f"{letter}. {opt.content}"

        question_payload = {
            'question_content': question.content,
            'options_text': "\n".join(options_lines) if options_lines else "N/A",
            'correct_answer': correct_answer_str or "N/A",
            'student_answer': student_answer or "N/A",
            'explanation': question.explanation or "N/A",
            'skill_type': question.skill or "GRAMMAR"
        }

        # Gọi LLM thật để phân tích
        analysis_result = QuestionAnalysisAIService.analyze_question_data(question_payload)

        # Lưu hoặc cập nhật vào database
        with transaction.atomic():
            ai_record, _ = QuestionAIAnalysis.objects.update_or_create(
                question=question,
                defaults={
                    'topic': analysis_result['topic'],
                    'sub_topic': analysis_result.get('sub_topic', ''),
                    'skill': analysis_result.get('skill', question.skill or 'GRAMMAR'),
                    'difficulty': analysis_result.get('difficulty', question.level or 'B1'),
                    'reason': analysis_result.get('reason', ''),
                    'confidence': float(analysis_result.get('confidence', 0.95)),
                    'raw_response': analysis_result.get('raw_response', {})
                }
            )

        return ai_record

    @staticmethod
    def batch_analyze_unprocessed_questions(limit: int = 50) -> int:
        """
        Tự động duyệt các câu hỏi trong CSDL chưa có QuestionAIAnalysis để phân tích hàng loạt bằng LLM thật.
        """
        import logging
        logger = logging.getLogger(__name__)

        unprocessed_questions = Question.objects.filter(ai_analysis__isnull=True).prefetch_related('options')[:limit]
        analyzed_count = 0
        for q in unprocessed_questions:
            try:
                QuestionAnalysisAIService.analyze_and_store_question(q)
                analyzed_count += 1
            except Exception as e:
                logger.warning(f"Failed to analyze question {q.id}: {e}")
        return analyzed_count


class AIRoadmapService:
    """
    Tầng xử lý nghiệp vụ Khởi tạo Lộ trình đào tạo cá nhân hóa AI (Personalized AI Roadmap Engine).
    - Đọc các khóa học đang PUBLISHED trong hệ thống.
    - Gọi LLM Client (Groq/Gemini/Fallback) để phân chia các giai đoạn (BƯỚC 01, BƯỚC 02, BƯỚC 03, BƯỚC 04).
    - Bổ sung thông tin chi tiết của từng khóa học thực tế để Front-end hiển thị và người dùng có thể click học ngay.
    """

    @staticmethod
    def generate_roadmap(
        user: Optional[CustomUser] = None,
        current_level: str = 'A2',
        current_score: str = '',
        target_goal: str = 'Luyện thi TOEIC',
        target_score: str = '650+ TOEIC',
        custom_notes: str = '',
        num_stages: int = 4,
        custom_stages: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        from apps.courses.models import Course, CourseStatus

        published_courses = Course.objects.filter(
            status=CourseStatus.PUBLISHED
        ).select_related('category', 'teacher').prefetch_related('chapters__lessons')

        course_dict = {}
        candidate_courses = []

        for c in published_courses:
            cid_str = str(c.id)
            total_lessons = sum(chap.lessons.count() for chap in c.chapters.all())
            c_info = {
                'id': cid_str,
                'title': c.title,
                'slug': c.slug,
                'level': c.level,
                'category': c.category.name if c.category else 'Tiếng Anh',
                'price': int(c.price),
                'is_free': c.is_free,
                'thumbnail_url': c.thumbnail_url or '',
                'teacher_name': c.teacher.full_name if c.teacher else 'TL-English Mentor',
                'description': c.description[:250] if c.description else '',
                'total_lessons': total_lessons
            }
            course_dict[cid_str] = c_info
            candidate_courses.append(c_info)

        req_payload = {
            'current_level': current_level,
            'current_score': current_score,
            'target_goal': target_goal,
            'target_score': target_score,
            'custom_notes': custom_notes,
            'num_stages': num_stages,
            'custom_stages': custom_stages or []
        }

        provider = get_llm_provider()
        roadmap_raw = provider.generate_personalized_roadmap(req_payload, candidate_courses)

        # Gắn dữ liệu khóa học đầy đủ vào từng bước
        steps = roadmap_raw.get('steps', [])
        for step in steps:
            cids = step.get('course_ids', [])
            enriched_courses = []
            for cid in cids:
                if str(cid) in course_dict:
                    enriched_courses.append(course_dict[str(cid)])
            step['recommended_courses'] = enriched_courses

        return roadmap_raw

