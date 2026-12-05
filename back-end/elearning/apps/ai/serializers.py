from rest_framework import serializers
from .models import ChatSession, ChatMessage, SessionType, MessageSenderType
from apps.courses.models import Course, Lesson
from apps.accounts.models import EnglishLevel


# ==================== CHAT MESSAGE SERIALIZERS ====================

class ChatMessageSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị tin nhắn trong cuộc hội thoại (Tin nhắn người dùng hoặc AI).
    """
    sender_type_display = serializers.CharField(source='get_sender_type_display', read_only=True)

    class Meta:
        model = ChatMessage
        fields = [
            'id',
            'sender_type',
            'sender_type_display',
            'content',
            'audio_url',
            'grammar_corrections',
            'token_count',
            'model_used',
            'created_at'
        ]


class SendMessageRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận nội dung tin nhắn học viên gửi đến AI Tutor.
    """
    content = serializers.CharField(
        required=True,
        allow_blank=False,
        max_length=5000,
        error_messages={'required': "Vui lòng nhập nội dung tin nhắn."}
    )
    audio_url = serializers.URLField(
        required=False,
        allow_null=True,
        allow_blank=True,
        max_length=500
    )


class SendMessageResponseSerializer(serializers.Serializer):
    """
    Serializer phản hồi sau khi gửi tin nhắn (Bao gồm tin nhắn học viên và phản hồi từ AI).
    """
    user_message = ChatMessageSerializer()
    ai_message = ChatMessageSerializer()


# ==================== CHAT SESSION SERIALIZERS ====================

class ChatSessionListSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị danh sách các phiên trò chuyện của học viên.
    """
    session_type_display = serializers.CharField(source='get_session_type_display', read_only=True)
    target_level_display = serializers.CharField(source='get_target_level_display', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True, default=None)
    student_email = serializers.CharField(source='student.email', read_only=True, default=None)
    course_title = serializers.CharField(source='course.title', read_only=True, default=None)
    lesson_title = serializers.CharField(source='lesson.title', read_only=True, default=None)
    total_messages = serializers.IntegerField(read_only=True)

    class Meta:
        model = ChatSession
        fields = [
            'id',
            'student',
            'student_name',
            'student_email',
            'title',
            'session_type',
            'session_type_display',
            'target_level',
            'target_level_display',
            'course',
            'course_title',
            'lesson',
            'lesson_title',
            'total_messages',
            'is_active',
            'created_at',
            'updated_at'
        ]


class ChatSessionDetailSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị chi tiết phiên trò chuyện kèm toàn bộ lịch sử tin nhắn.
    """
    messages = ChatMessageSerializer(many=True, read_only=True)
    session_type_display = serializers.CharField(source='get_session_type_display', read_only=True)
    target_level_display = serializers.CharField(source='get_target_level_display', read_only=True)
    course_title = serializers.CharField(source='course.title', read_only=True, default=None)
    lesson_title = serializers.CharField(source='lesson.title', read_only=True, default=None)
    total_messages = serializers.IntegerField(read_only=True)

    class Meta:
        model = ChatSession
        fields = [
            'id',
            'title',
            'session_type',
            'session_type_display',
            'target_level',
            'target_level_display',
            'course',
            'course_title',
            'lesson',
            'lesson_title',
            'total_messages',
            'is_active',
            'messages',
            'created_at',
            'updated_at'
        ]


class ChatSessionCreateSerializer(serializers.ModelSerializer):
    """
    Serializer tiếp nhận dữ liệu khi khởi tạo phiên chat AI mới.
    """
    initial_message = serializers.CharField(
        required=False,
        allow_blank=True,
        write_only=True
    )
    course_id = serializers.PrimaryKeyRelatedField(
        queryset=Course.objects.all(),
        source='course',
        required=False,
        allow_null=True
    )
    lesson_id = serializers.PrimaryKeyRelatedField(
        queryset=Lesson.objects.all(),
        source='lesson',
        required=False,
        allow_null=True
    )

    class Meta:
        model = ChatSession
        fields = [
            'title',
            'session_type',
            'target_level',
            'course_id',
            'lesson_id',
            'initial_message'
        ]
        extra_kwargs = {
            'title': {'required': False, 'default': 'Cuộc trò chuyện mới'},
            'session_type': {'required': False, 'default': SessionType.GENERAL},
            'target_level': {'required': False, 'default': 'ALL'}
        }


# ==================== GRAMMAR CHECKER SERIALIZERS ====================

class GrammarCheckRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận đoạn văn bản tiếng Anh cần kiểm tra ngữ pháp.
    """
    text = serializers.CharField(
        required=True,
        allow_blank=False,
        max_length=5000,
        error_messages={'required': "Vui lòng nhập đoạn văn bản cần kiểm tra."}
    )
    target_level = serializers.ChoiceField(
        choices=EnglishLevel.choices + [('ALL', 'Mọi trình độ')],
        required=False,
        default='B1'
    )


class GrammarErrorItemSerializer(serializers.Serializer):
    error_segment = serializers.CharField()
    correction = serializers.CharField()
    error_type = serializers.CharField()
    explanation_vi = serializers.CharField()


class GrammarCheckResponseSerializer(serializers.Serializer):
    """
    Serializer cấu trúc kết quả phân tích & sửa lỗi ngữ pháp từ AI.
    """
    has_errors = serializers.BooleanField()
    original_text = serializers.CharField()
    corrected_text = serializers.CharField()
    errors_count = serializers.IntegerField()
    errors = GrammarErrorItemSerializer(many=True)
    better_alternatives = serializers.ListField(child=serializers.CharField())
    overall_comment_vi = serializers.CharField()


# ==================== AI QUIZ GENERATOR SERIALIZERS ====================

class GenerateProgressQuizRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu sinh đề ôn tập AI theo tiến độ bài học của học viên.
    """
    chapter_id = serializers.UUIDField(
        required=True,
        error_messages={'required': "Vui lòng cung cấp mã chương học (chapter_id)."}
    )
    num_questions = serializers.IntegerField(
        required=False,
        default=5,
        min_value=3,
        max_value=10,
        help_text="Số lượng câu hỏi cần sinh (3 - 10 câu)"
    )


class GenerateTeacherQuizRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu sinh câu hỏi trắc nghiệm theo chủ đề cho Giáo viên.
    """
    topic = serializers.CharField(
        required=True,
        max_length=1500,
        error_messages={'required': "Vui lòng nhập chủ đề câu hỏi (topic)."}
    )
    level = serializers.ChoiceField(
        choices=EnglishLevel.choices,
        required=False,
        default=EnglishLevel.B1
    )
    count = serializers.IntegerField(
        required=False,
        default=10,
        min_value=1,
        max_value=50,
        help_text="Số lượng câu hỏi (1 - 50 câu)"
    )
    skill = serializers.CharField(
        required=False,
        default='GRAMMAR',
        help_text="Kỹ năng trọng tâm (GRAMMAR, VOCABULARY, READING, LISTENING)"
    )


class GeneratedOptionPreviewSerializer(serializers.Serializer):
    content = serializers.CharField()
    is_correct = serializers.BooleanField()


class GeneratedQuestionPreviewSerializer(serializers.Serializer):
    content = serializers.CharField()
    skill = serializers.CharField()
    level = serializers.CharField()
    explanation_vi = serializers.CharField()
    points = serializers.FloatField(default=1.0)
    options = GeneratedOptionPreviewSerializer(many=True)


class GenerateCourseDescriptionRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu sinh mô tả khóa học, mục tiêu chương hoặc tóm tắt bài giảng từ AI.
    """
    title = serializers.CharField(
        required=True,
        max_length=255,
        error_messages={'required': "Vui lòng nhập tiêu đề."}
    )
    target_type = serializers.ChoiceField(
        choices=['COURSE', 'CHAPTER', 'LESSON'],
        required=False,
        default='COURSE'
    )
    chapter_title = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=255
    )
    lesson_title = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=255
    )
    category = serializers.CharField(
        required=False,
        default="Tiếng Anh Tổng Quát",
        max_length=150
    )
    level = serializers.ChoiceField(
        choices=EnglishLevel.choices,
        required=False,
        default=EnglishLevel.B1
    )
    price = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        default=0
    )
    is_free = serializers.BooleanField(
        required=False,
        default=True
    )
    context = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=3000,
        help_text="Ngữ cảnh hoặc đoạn nháp ban đầu của giảng viên để AI bám sát và mở rộng nội dung."
    )


class GenerateIPARequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu tự động phiên âm IPA chuẩn bằng AI cho từ vựng Flashcard hoặc câu luyện nói.
    """
    text = serializers.CharField(
        required=True,
        max_length=1000,
        error_messages={'required': "Vui lòng nhập từ hoặc câu tiếng Anh cần phiên âm IPA."}
    )
    mode = serializers.ChoiceField(
        choices=['WORD', 'SENTENCE'],
        required=False,
        default='SENTENCE'
    )
    accent = serializers.ChoiceField(
        choices=['US', 'UK'],
        required=False,
        default='US'
    )
    context = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=500
    )


class AIRoadmapRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu khởi tạo Lộ trình học tập cá nhân hóa AI.
    """
    current_level = serializers.CharField(
        required=False,
        default='A2',
        max_length=50,
        help_text="Trình độ hiện tại (A1, A2, B1, B2, C1, BEGINNER...)"
    )
    current_score = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=100,
        help_text="Điểm hoặc band hiện tại (VD: TOEIC 500, IELTS 4.5, Mất gốc...)"
    )
    target_goal = serializers.CharField(
        required=False,
        default='Luyện thi TOEIC',
        max_length=200,
        help_text="Mục đích học tập (Luyện thi TOEIC, Luyện thi IELTS, Tiếng Anh Giao tiếp, Lấy lại gốc...)"
    )
    target_score = serializers.CharField(
        required=False,
        default='650+ TOEIC',
        max_length=100,
        help_text="Mục tiêu điểm số hoặc band mong muốn (VD: TOEIC 700+, IELTS 6.5, B2...)"
    )
    custom_notes = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=500,
        help_text="Ghi chú nguyện vọng riêng của học viên"
    )
    num_stages = serializers.IntegerField(
        required=False,
        default=4,
        min_value=3,
        max_value=5,
        help_text="Số giai đoạn muốn phân chia (3 hoặc 4 giai đoạn)"
    )
    custom_stages = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        default=list,
        help_text="Danh sách lựa chọn hoặc nội dung nhập riêng cho từng giai đoạn của học viên"
    )



