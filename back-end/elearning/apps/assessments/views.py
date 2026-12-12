from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import status

from common.responses import success_response, error_response
from common.pagination import StandardResultsSetPagination
from common.permissions import IsTeacherUserRole
from .serializers import (
    QuizListSerializer,
    QuizDetailTeacherSerializer,
    QuizDetailStudentSerializer,
    QuizCreateUpdateSerializer,
    QuestionDetailSerializer,
    QuestionCreateUpdateSerializer,
    QuizSubmissionRequestSerializer,
    QuizAttemptResultSerializer,
    QuizAttemptListSerializer
)
from .services import QuizService, QuestionService, GradingService
from .schemas import (
    list_quizzes_schema,
    create_quiz_schema,
    get_quiz_detail_schema,
    update_quiz_schema,
    delete_quiz_schema,
    create_question_schema,
    get_question_detail_schema,
    update_question_schema,
    delete_question_schema,
    start_quiz_schema,
    submit_quiz_schema,
    get_attempt_results_schema,
    list_my_attempts_schema
)


# ==================== QUIZ VIEWS ====================

class QuizListCreateAPIView(APIView):
    """
    API Endpoint lấy danh sách đề thi (Public/Học viên) hoặc tạo đề thi mới (Giáo viên/Admin).
    """
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsTeacherUserRole()]
        return [AllowAny()]

    @list_quizzes_schema
    def get(self, request):
        filters = {
            'quiz_type': request.query_params.get('quiz_type'),
            'level': request.query_params.get('level'),
            'course_id': request.query_params.get('course_id'),
            'chapter_id': request.query_params.get('chapter_id'),
            'lesson_id': request.query_params.get('lesson_id'),
            'search': request.query_params.get('search'),
            'my_quizzes': request.query_params.get('my_quizzes'),
        }

        quizzes = QuizService.list_quizzes(user=request.user, filters=filters)
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(quizzes, request)
        serializer = QuizListSerializer(page, many=True)

        return paginator.get_paginated_response(serializer.data)

    @create_quiz_schema
    def post(self, request):
        serializer = QuizCreateUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu tạo đề thi không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        quiz = QuizService.create_quiz(creator=request.user, validated_data=serializer.validated_data)

        return success_response(
            data=QuizDetailTeacherSerializer(quiz).data,
            message="Tạo đề thi mới thành công!",
            status_code=status.HTTP_201_CREATED
        )


class QuizDetailAPIView(APIView):
    """
    API Endpoint xem chi tiết, cập nhật hoặc xóa Đề thi.
    """
    def get_permissions(self):
        if self.request.method in ['PATCH', 'PUT', 'DELETE']:
            return [IsTeacherUserRole()]
        return [AllowAny()]

    @get_quiz_detail_schema
    def get(self, request, quiz_id):
        quiz = QuizService.get_quiz_detail(quiz_id=str(quiz_id), user=request.user)
        if not quiz:
            return error_response(
                message="Không tìm thấy đề thi yêu cầu hoặc đề thi chưa phát hành.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        is_creator_or_admin = (
            request.user and request.user.is_authenticated and
            (request.user.role == 'ADMIN' or quiz.created_by == request.user)
        )
        if is_creator_or_admin:
            serializer = QuizDetailTeacherSerializer(quiz)
        else:
            serializer = QuizDetailStudentSerializer(quiz)

        return success_response(
            data=serializer.data,
            message="Lấy chi tiết đề thi thành công!",
            status_code=status.HTTP_200_OK
        )

    @update_quiz_schema
    def patch(self, request, quiz_id):
        quiz = QuizService.get_quiz_detail(quiz_id=str(quiz_id), user=request.user)
        if not quiz:
            return error_response(
                message="Không tìm thấy đề thi để cập nhật.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        if request.user.role != 'ADMIN' and quiz.created_by != request.user:
            return error_response(
                message="Bạn không có quyền chỉnh sửa đề thi của người khác.",
                status_code=status.HTTP_403_FORBIDDEN
            )

        serializer = QuizCreateUpdateSerializer(quiz, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu cập nhật đề thi không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        updated_quiz = QuizService.update_quiz(quiz=quiz, validated_data=serializer.validated_data)

        return success_response(
            data=QuizDetailTeacherSerializer(updated_quiz).data,
            message="Cập nhật đề thi thành công!",
            status_code=status.HTTP_200_OK
        )

    @delete_quiz_schema
    def delete(self, request, quiz_id):
        quiz = QuizService.get_quiz_detail(quiz_id=str(quiz_id), user=request.user)
        if not quiz:
            return error_response(
                message="Không tìm thấy đề thi để xóa.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        if request.user.role != 'ADMIN' and quiz.created_by != request.user:
            return error_response(
                message="Bạn không có quyền xóa đề thi của người khác.",
                status_code=status.HTTP_403_FORBIDDEN
            )

        QuizService.delete_quiz(quiz=quiz)

        return success_response(
            message="Đã xóa đề thi thành công!",
            status_code=status.HTTP_200_OK
        )


# ==================== QUESTION VIEWS ====================

class QuestionListCreateAPIView(APIView):
    """
    API Endpoint thêm câu hỏi mới vào đề thi (Giáo viên/Admin).
    """
    permission_classes = [IsTeacherUserRole]

    @create_question_schema
    def post(self, request, quiz_id):
        quiz = QuizService.get_quiz_detail(quiz_id=str(quiz_id), user=request.user)
        if not quiz:
            return error_response(
                message="Không tìm thấy đề thi để thêm câu hỏi.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        if request.user.role != 'ADMIN' and quiz.created_by != request.user:
            return error_response(
                message="Bạn không có quyền thêm câu hỏi vào đề thi này.",
                status_code=status.HTTP_403_FORBIDDEN
            )

        serializer = QuestionCreateUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu câu hỏi hoặc đáp án không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        question = QuestionService.create_question(quiz=quiz, validated_data=serializer.validated_data)

        return success_response(
            data=QuestionDetailSerializer(question).data,
            message="Thêm câu hỏi vào đề thi thành công!",
            status_code=status.HTTP_201_CREATED
        )


class QuestionDetailAPIView(APIView):
    """
    API Endpoint xem chi tiết, cập nhật hoặc xóa một Câu hỏi.
    """
    def get_permissions(self):
        if self.request.method in ['PATCH', 'PUT', 'DELETE']:
            return [IsTeacherUserRole()]
        return [AllowAny()]

    @get_question_detail_schema
    def get(self, request, question_id):
        question = QuestionService.get_question_by_id(question_id=str(question_id))
        if not question:
            return error_response(
                message="Không tìm thấy câu hỏi yêu cầu.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        return success_response(
            data=QuestionDetailSerializer(question).data,
            message="Lấy chi tiết câu hỏi thành công!",
            status_code=status.HTTP_200_OK
        )

    @update_question_schema
    def patch(self, request, question_id):
        question = QuestionService.get_question_by_id(question_id=str(question_id))
        if not question:
            return error_response(
                message="Không tìm thấy câu hỏi để cập nhật.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        if request.user.role != 'ADMIN' and question.quiz.created_by != request.user:
            return error_response(
                message="Bạn không có quyền chỉnh sửa câu hỏi trong đề thi này.",
                status_code=status.HTTP_403_FORBIDDEN
            )

        serializer = QuestionCreateUpdateSerializer(question, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu cập nhật câu hỏi không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        updated_question = QuestionService.update_question(
            question=question,
            validated_data=serializer.validated_data
        )

        return success_response(
            data=QuestionDetailSerializer(updated_question).data,
            message="Cập nhật câu hỏi thành công!",
            status_code=status.HTTP_200_OK
        )

    @delete_question_schema
    def delete(self, request, question_id):
        question = QuestionService.get_question_by_id(question_id=str(question_id))
        if not question:
            return error_response(
                message="Không tìm thấy câu hỏi để xóa.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        if request.user.role != 'ADMIN' and question.quiz.created_by != request.user:
            return error_response(
                message="Bạn không có quyền xóa câu hỏi trong đề thi này.",
                status_code=status.HTTP_403_FORBIDDEN
            )

        QuestionService.delete_question(question=question)

        return success_response(
            message="Đã xóa câu hỏi thành công!",
            status_code=status.HTTP_200_OK
        )


# ==================== QUIZ TAKING & GRADING VIEWS ====================

class StartQuizAttemptAPIView(APIView):
    """
    API Endpoint cho học viên bắt đầu làm bài thi.
    """
    permission_classes = [IsAuthenticated]

    @start_quiz_schema
    def post(self, request, quiz_id):
        success, message, attempt, quiz = GradingService.start_quiz_attempt(
            student=request.user,
            quiz_id=str(quiz_id)
        )

        if not success:
            return error_response(
                message=message,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        response_data = {
            'id': attempt.id,
            'attempt_id': attempt.id,
            'quiz': QuizDetailStudentSerializer(quiz).data,
            'started_at': attempt.started_at,
            'time_limit_minutes': quiz.time_limit_minutes
        }

        return success_response(
            data=response_data,
            message=message,
            status_code=status.HTTP_201_CREATED
        )


class SubmitQuizAttemptAPIView(APIView):
    """
    API Endpoint cho học viên nộp bài và nhận kết quả chấm điểm tự động.
    """
    permission_classes = [IsAuthenticated]

    @submit_quiz_schema
    def post(self, request, attempt_id):
        serializer = QuizSubmissionRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message="Dữ liệu nộp bài không hợp lệ.",
                errors=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        success, message, attempt = GradingService.submit_quiz_attempt(
            student=request.user,
            attempt_id=str(attempt_id),
            answers_data=serializer.validated_data.get('answers', [])
        )

        if not success:
            return error_response(
                message=message,
                status_code=status.HTTP_400_BAD_REQUEST
            )

        return success_response(
            data=QuizAttemptResultSerializer(attempt).data,
            message=message,
            status_code=status.HTTP_200_OK
        )


class QuizAttemptResultAPIView(APIView):
    """
    API Endpoint xem kết quả chi tiết, bảng điểm và lời giải của lần thi.
    """
    permission_classes = [IsAuthenticated]

    @get_attempt_results_schema
    def get(self, request, attempt_id):
        attempt = GradingService.get_attempt_results(
            user=request.user,
            attempt_id=str(attempt_id)
        )

        if not attempt:
            return error_response(
                message="Không tìm thấy lần thi hoặc bạn không có quyền xem kết quả này.",
                status_code=status.HTTP_404_NOT_FOUND
            )

        return success_response(
            data=QuizAttemptResultSerializer(attempt).data,
            message="Lấy kết quả lần thi thành công!",
            status_code=status.HTTP_200_OK
        )


class MyQuizAttemptsAPIView(APIView):
    """
    API Endpoint xem lịch sử tất cả các lần thi của học viên hiện tại.
    """
    permission_classes = [IsAuthenticated]

    @list_my_attempts_schema
    def get(self, request):
        filters = {
            'quiz_id': request.query_params.get('quiz_id'),
            'is_passed': request.query_params.get('is_passed'),
        }

        attempts = GradingService.list_student_attempts(
            student=request.user,
            filters=filters
        )

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(attempts, request)
        serializer = QuizAttemptListSerializer(page, many=True)

        return paginator.get_paginated_response(serializer.data)


# ==================== AI PHÂN TÍCH LỖI SAI TRẮC NGHIỆM (PHỤC VỤ LUYỆN NÓI & ÔN TẬP) ====================

class StudentMistakeAnalysisAPIView(APIView):
    """
    API Endpoint: Trích xuất và phân tích các câu trả lời sai chưa được khắc phục của học viên.
    Đọc chi tiết câu hỏi sai, đáp án học viên chọn, đáp án đúng và kết quả phân tích AI (QuestionAIAnalysis)
    để phục vụ chủ đề 'Khắc phục lỗi sai' trong Phòng luyện phát âm AI và các tính năng ôn tập.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.learning.models import Enrollment
        from apps.assessments.models import StudentAnswer, QuizAttempt
        from apps.ai.services import QuestionAnalysisAIService

        student = request.user
        has_enrolled_courses = Enrollment.objects.filter(student=student).exists()
        has_quiz_attempts = QuizAttempt.objects.filter(student=student).exists()

        wrong_answers = StudentAnswer.objects.filter(
            attempt__student=student,
            is_correct=False,
            is_resolved=False
        ).select_related(
            'question',
            'selected_option',
            'attempt__quiz',
            'question__ai_analysis'
        ).prefetch_related('question__options').order_by('-created_at')

        topic_vi_map = {
            'Present Continuous': 'Thì hiện tại tiếp diễn',
            'Present Progressive': 'Thì hiện tại tiếp diễn',
            'Present Simple': 'Thì hiện tại đơn',
            'Present Simple vs. Present Continuous': 'Phân biệt Thì hiện tại đơn & Hiện tại tiếp diễn',
            'Present Perfect': 'Thì hiện tại hoàn thành',
            'Present Perfect Continuous': 'Thì hiện tại hoàn thành tiếp diễn',
            'Past Simple': 'Thì quá khứ đơn',
            'Past Continuous': 'Thì quá khứ tiếp diễn',
            'Past Perfect': 'Thì quá khứ hoàn thành',
            'Future Simple': 'Thì tương lai đơn',
            'Relative Clauses': 'Mệnh đề quan hệ',
            'Conditionals': 'Câu điều kiện',
            'Passive Voice': 'Thể bị động',
            'Reported Speech': 'Câu gián tiếp / tường thuật',
            'Modal Verbs': 'Động từ khuyết thiếu',
            'Prepositions': 'Giới từ',
            'Articles': 'Mạo từ',
            'Gerunds and Infinitives': 'Danh động từ & Động từ nguyên mẫu',
            'Subject-Verb Agreement': 'Sự hòa hợp Chủ ngữ & Động từ',
            'Comparatives and Superlatives': 'So sánh hơn & So sánh nhất',
        }

        def get_canonical_topic(raw_topic: str) -> str:
            if not raw_topic:
                return 'Ngữ pháp chung'
            t = str(raw_topic).strip()
            tl = t.lower()
            if 'vs' in tl or 'versus' in tl:
                if 'present simple' in tl and ('continuous' in tl or 'progressive' in tl):
                    return 'Present Simple vs. Present Continuous'
                return t
            if 'passive' in tl:
                return 'Passive Voice'
            if 'continuous' in tl or 'progressive' in tl:
                if 'past' in tl:
                    return 'Past Continuous'
                if 'present perfect' in tl:
                    return 'Present Perfect Continuous'
                if 'future' in tl:
                    return 'Future Continuous'
                return 'Present Continuous'
            if 'present perfect' in tl:
                return 'Present Perfect'
            if 'past perfect' in tl:
                return 'Past Perfect'
            if 'present simple' in tl or 'simple present' in tl or tl == 'present tense':
                return 'Present Simple'
            if 'past simple' in tl or 'simple past' in tl or tl == 'past tense':
                return 'Past Simple'
            if 'future' in tl and ('simple' in tl or 'will' in tl or 'going to' in tl):
                return 'Future Simple'
            if 'subject' in tl and 'verb' in tl:
                return 'Subject-Verb Agreement'
            if 'condition' in tl:
                return 'Conditionals'
            if 'relative' in tl:
                return 'Relative Clauses'
            if 'reported speech' in tl or 'indirect speech' in tl:
                return 'Reported Speech'
            if 'modal' in tl:
                return 'Modal Verbs'
            if 'gerund' in tl or 'infinitive' in tl:
                return 'Gerunds and Infinitives'
            if 'preposition' in tl:
                return 'Prepositions'
            if 'article' in tl:
                return 'Articles'
            if 'comparative' in tl or 'superlative' in tl:
                return 'Comparatives and Superlatives'
            return t

        grouped_answers = {}
        for ans in wrong_answers:
            q_id = str(ans.question.id)
            grouped_answers.setdefault(q_id, []).append(ans)

        mistakes_list = []
        topics_counter = {}

        for ans_group in grouped_answers.values():
            latest_ans = ans_group[0]
            repeat_count = len(ans_group)
            all_mistake_ids = [str(a.id) for a in ans_group]

            q = latest_ans.question
            ai = getattr(q, 'ai_analysis', None)
            if not ai:
                try:
                    ai = QuestionAnalysisAIService.analyze_and_store_question(q)
                except Exception:
                    ai = None

            topic = ai.topic if ai else (q.skill or 'Ngữ pháp chung')
            canonical_topic = get_canonical_topic(topic)
            topic_vi = topic_vi_map.get(canonical_topic, topic_vi_map.get(topic, ''))
            sub_topic = ai.sub_topic if ai else ''
            difficulty = ai.difficulty if ai else q.level
            reason = ai.reason if ai else (q.explanation or '')

            options_data = [
                {
                    'id': str(opt.id),
                    'content': opt.content,
                    'is_correct': opt.is_correct
                }
                for opt in q.options.all().order_by('order_index')
            ]
            correct_opt = next((opt['content'] for opt in options_data if opt['is_correct']), '')
            student_opt = latest_ans.selected_option.content if latest_ans.selected_option else latest_ans.text_answer

            if canonical_topic not in topics_counter:
                topics_counter[canonical_topic] = {
                    'topic': canonical_topic,
                    'canonical_topic': canonical_topic,
                    'topic_vi': topic_vi,
                    'sub_topics': set(),
                    'raw_topics': set(),
                    'mistake_ids': [],
                    'count': 0,
                    'sample_reason': reason,
                    'difficulty': difficulty or 'B1',
                }
            topics_counter[canonical_topic]['count'] += 1
            topics_counter[canonical_topic]['raw_topics'].add(topic)
            topics_counter[canonical_topic]['mistake_ids'].extend(all_mistake_ids)
            if sub_topic:
                topics_counter[canonical_topic]['sub_topics'].add(sub_topic)
            if not topics_counter[canonical_topic]['sample_reason'] and reason:
                topics_counter[canonical_topic]['sample_reason'] = reason

            mistakes_list.append({
                'id': str(latest_ans.id),
                'mistake_id': str(latest_ans.id),
                'all_ids': all_mistake_ids,
                'repeat_count': repeat_count,
                'question_id': str(q.id),
                'question_content': q.content,
                'question_text': q.content,
                'quiz_title': latest_ans.attempt.quiz.title,
                'student_choice': student_opt,
                'student_selected': student_opt,
                'correct_choice': correct_opt,
                'correct_answer': correct_opt,
                'options': options_data,
                'topic': topic,
                'canonical_topic': canonical_topic,
                'topic_vi': topic_vi,
                'sub_topic': sub_topic,
                'difficulty': difficulty,
                'reason': reason,
                'attempted_at': latest_ans.created_at.strftime('%d/%m/%Y %H:%M'),
                'attempt_date': latest_ans.created_at.strftime('%d/%m/%Y %H:%M'),
            })

        weak_topics_summary = [
            {
                'topic': t_info['topic'],
                'canonical_topic': t_info['canonical_topic'],
                'topic_vi': t_info['topic_vi'],
                'count': t_info['count'],
                'sub_topics': list(t_info['sub_topics']),
                'sub_topic': ", ".join(list(t_info['sub_topics'])[:3]),
                'raw_topics': list(t_info['raw_topics']),
                'all_mistake_ids': t_info['mistake_ids'],
                'sample_reason': t_info['sample_reason'],
                'difficulty': t_info['difficulty'],
            }
            for t_info in topics_counter.values()
        ]
        weak_topics_summary.sort(key=lambda x: x['count'], reverse=True)

        return success_response(
            data={
                'has_enrolled_courses': has_enrolled_courses,
                'has_quiz_attempts': has_quiz_attempts,
                'total_mistakes': len(mistakes_list),
                'mistakes': mistakes_list,
                'weak_topics': weak_topics_summary,
                'weak_topics_summary': weak_topics_summary,
            },
            message="Lấy danh sách lỗi sai và phân tích thành công!"
        )


class ResolveStudentMistakeAPIView(APIView):
    """
    API Endpoint: Đánh dấu câu hỏi sai đã được học viên khắc phục (đơn lẻ hoặc hàng loạt).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, mistake_id=None):
        from apps.assessments.models import StudentAnswer

        target_ids = []
        if mistake_id:
            target_ids.append(mistake_id)

        body_ids = request.data.get('mistake_ids', []) if isinstance(request.data, dict) else []
        if isinstance(body_ids, list):
            target_ids.extend(body_ids)

        target_ids = list(set(target_ids))
        if not target_ids:
            return error_response(
                message="Vui lòng cung cấp mã câu hỏi sai cần đánh dấu.",
                status_code=status.HTTP_400_BAD_REQUEST
            )

        updated = StudentAnswer.objects.filter(
            id__in=target_ids,
            attempt__student=request.user
        ).update(is_resolved=True)

        if updated > 0:
            return success_response(
                data={"resolved_count": updated, "resolved": True},
                message=f"Đã đánh dấu khắc phục thành công {updated} câu hỏi sai!",
                status_code=status.HTTP_200_OK
            )
        return error_response(
            message="Không tìm thấy câu trả lời tương ứng hoặc đã được khắc phục.",
            status_code=status.HTTP_404_NOT_FOUND
        )
