# TL-ENGLISH – Nền tảng E-learning Tiếng Anh Tích hợp Trí tuệ Nhân tạo

> **Tên đề tài:** Xây dựng hệ thống E-learning học tiếng Anh tích hợp Trí tuệ nhân tạo hỗ trợ cá nhân hóa và thích ứng lộ trình học tập  
> **English Title:** Development of an AI-Integrated English E-learning Platform for Personalized and Adaptive Learning Paths  
> **Sinh viên thực hiện:** Lê Văn Thái — MSSV: `2251220232` — Lớp: `22CT5`  
> **Kiến trúc hệ thống:** Modular Monolith (Django REST Framework + PostgreSQL 16) kết hợp Frontend SPA (React + Vite) & AI Gateway dự phòng 2 chiều (Groq Cloud LPU ↔ Google Gemini REST)

---

## 1. Giới thiệu tổng quan

**TL-ENGLISH** là nền tảng học tiếng Anh trực tuyến toàn diện theo khung tham chiếu năng lực ngôn ngữ châu Âu **CEFR (A1 – C2)**, kết hợp giữa hệ thống quản trị đào tạo LMS chuẩn mực, thuật toán học tập thích ứng (**SuperMemo SM-2**, chẩn đoán lỗ hổng kiến thức **Weak Topics**) và hệ sinh thái công cụ **Trí tuệ nhân tạo** hoạt động theo thời gian thực.

### Vai trò người dùng (4 Actors — Phân quyền RBAC 2 mức)
| Vai trò | Phạm vi chức năng chính |
| :--- | :--- |
| **Guest** *(Khách vãng lai)* | Khám phá trang chủ, tìm kiếm/lọc khóa học CEFR, xem đánh giá khóa học, đăng ký tài khoản học viên và tra cứu xác thực chứng chỉ số bằng mã UUID. |
| **Student** *(Học viên)* | Ghi danh khóa học, học video kèm sổ tay ghi chú theo mốc thời gian, chơi Thử thách Ghép thẻ từ (*Word Scramble*), làm đề thi trắc nghiệm, học Flashcard 3D (SM-2), khảo sát nhận lộ trình CEFR, luyện phát âm AI (IPA + sóng âm + Gemini), Phòng Luyện Giao tiếp AI (7 kịch bản Roleplay), đánh giá khóa học 1–5 sao và nhận chứng chỉ số A4. |
| **Teacher** *(Giảng viên)* | Tạo khóa học (kiểm soát chống spam `BR03`), biên soạn cây giáo trình đa tầng (*Chương → Bài học → Video/Tài liệu*), thiết lập Thử thách Ghép thẻ từ (có AI gợi ý 5 câu), soạn đề thi trắc nghiệm thủ công theo phạm vi (*Toàn khóa / Chương / Bài học / Chủ đề*), nạp đề hàng loạt từ Word/Excel (Regex + Preview + ACID), biên soạn Flashcard chuẩn IPA, quản lý sổ điểm Gradebook và nộp kiểm duyệt khóa học. |
| **Admin** *(Quản trị viên)* | Xem trực tiếp toàn bộ cây giáo trình (`curriculumPreview`) và phê duyệt/từ chối khóa học 2 cấp trực tiếp (kèm lý do từ chối bắt buộc `BR06`), phê duyệt bộ thẻ Flashcard, quản trị người dùng RBAC, danh mục học phần, quản lý ngân hàng câu Luyện phát âm AI và giám sát KPI / Question AI Analysis Hub. |

---

## 2. Tính năng nổi bật

1. **Học tập trực tuyến & Trò chơi hóa (Gamification):**
   - Học video bài giảng, tự động lưu mốc giây đã xem (`last_watched_second`), Sổ tay ghi chú gắn dấu thời gian video và tính phần trăm tiến độ hoàn thành khóa học.
   - **Thử thách Ghép thẻ từ xáo trộn (Word Scramble):** Gắn theo từng bài học với hiệu ứng âm thanh, cơ chế tính tim; Giảng viên có nút *AI Gợi ý* tự động sinh 5 câu ghép thẻ từ nội dung bài giảng.
   - **Đánh giá khóa học 1–5 sao (`BR07`):** Chỉ học viên đã ghi danh mới được gửi/cập nhật đánh giá; tự động thống kê điểm sao trung bình.
   - **Chứng chỉ điện tử khổ A4:** Tự động cấp khi hoàn thành 100% bài học và đạt bài thi kết khóa, đi kèm mã UUID duy nhất và cổng tra cứu xác thực công khai.
2. **Học tập thích ứng & Thuật toán lặp lại ngắt quãng (Adaptive Learning & SM-2):**
   - Khảo sát chẩn đoán 4 bước xác định trình độ đầu vào CEFR (A1–C2) và kiến tạo lộ trình bậc thang đối chiếu với các khóa học thực tế trong CSDL.
   - Tính điểm năng lực chuyên đề theo công thức:
     $$\text{SkillScore} = 0.6 \times \text{QuizScore} + 0.2 \times \text{CompletionRate} + 0.2 \times \text{RecentPerformance}$$
   - Tự động gom nhóm **Chủ đề yếu (Weak Topics)** khi $\text{SkillScore} < 60\%$, đồng bộ câu làm sai sang nhóm `MISTAKES` trong Phòng Luyện phát âm AI và tự động sinh bộ đề luyện tập bù gồm đúng 5 câu hỏi (`BR11`).
   - **Flashcard 3D tương tác & SuperMemo SM-2:** Nghe phát âm chuẩn bản ngữ qua Web Speech API, tự đánh giá mức nhớ $q \in [0..5]$, tự động tính hệ số dễ nhớ $EF \ge 1.3$ và lịch ôn tập tối ưu (`next_review_date`).
3. **Hệ sinh thái AI & Cổng AI Gateway dự phòng 2 chiều:**
   - **Phòng Luyện Giao tiếp AI (`AICommunicationView`):** 7 kịch bản Roleplay thực tế, duy trì ngữ cảnh 10 tin nhắn gần nhất, tách biệt rõ ràng phần hội thoại tự nhiên và khung sửa lỗi ngữ pháp 1–1 tiếng Việt.
   - **Phòng Luyện phát âm AI (`AISpeakingPracticeView`):** Hiển thị phiên âm IPA thời gian thực (`ipaHelper.js`), vẽ sóng âm micro trực tiếp bằng Web Audio API và chỉ gọi **Google Gemini AI** phân tích âm điệu/khẩu hình khi phát hiện lỗi đọc (`score < 100%` hoặc đọc sai/thiếu/thừa từ).
   - **AI Gateway chuyển đổi dự phòng 2 chiều:** Định tuyến **Groq Cloud LPU** (`qwen/qwen3.8-27b` → `openai/gpt-oss-120b`) ↔ **Google Gemini REST** (`gemini-3.5-flash-lite` → `gemini-3.5-flash`), kết hợp Regex Sanitation và kiểm định `jsonschema` (`BR12`).
4. **Công cụ biên soạn & Nạp đề thi an toàn cho Giảng viên:**
   - **Soạn đề thi trắc nghiệm thủ công (`TeacherManualQuizModal`):** Chủ động cấu hình phạm vi Toàn khóa / Chương / Bài học / Chủ đề, cấp độ CEFR, kỹ năng, soạn câu hỏi kèm 4 phương án A/B/C/D, đáp án đúng và lời giải thích tiếng Việt có kiểm định hợp lệ trước khi lưu.
   - **Import đề thi Word/Excel hàng loạt:** Bóc tách bằng Regex (`python-docx`, `openpyxl`), kiểm định trước (`BR09`), hiển thị bảng Preview Xanh/Đỏ chỉ rõ số dòng lỗi và ghi vào CSDL trong một khối `transaction.atomic()` bảo đảm toàn vẹn ACID.
5. **Tối ưu giao diện đa thiết bị (Responsive & Mobile UX):**
   - Thanh điều hướng dưới cùng (`MobileBottomNav`), menu trượt mượt mà (`Mobile Drawer`) và bố cục thích ứng hoàn chỉnh từ màn hình Desktop đến điện thoại.

---

## 3. Kiến trúc hệ thống & Công nghệ sử dụng

```text
+-------------------------------------------------------------------------+
|                 FRONTEND SPA (React 19 + Vite 8 + Axios)                |
|  components/{admin, teacher, student, common} | Web Audio & Speech API  |
+------------------------------------+------------------------------------+
                                     | HTTPS / RESTful JSON + Bearer JWT
                                     v
+-------------------------------------------------------------------------+
|           BACKEND MODULAR MONOLITH (Django 5 + DRF + SimpleJWT)         |
|  apps/accounts | apps/courses  | apps/learning     | apps/assessments   |
|  apps/ai       | apps/flashcards | apps/quiz_import | apps/recommendations|
+------------------+-------------------------------------+----------------+
                   | Django ORM (ACID)                   | AI Gateway (Fallback 2 chiều)
                   v                                     v
+------------------------------------+   +--------------------------------+
|          PostgreSQL 16             |   |         Cloud AI Nodes         |
|  21 bảng chuẩn 3NF + token_blacklist|  | Groq Cloud LPU <-> Gemini REST |
+------------------------------------+   +--------------------------------+
```

| Thành phần | Công nghệ / Thư viện |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router 7, Axios (JWT Auto-Refresh Interceptor), Web Audio API, Web Speech API |
| **Backend** | Python 3.12+, Django 5.x, Django REST Framework, `djangorestframework-simplejwt` (HS256, Rotation & Blacklist) |
| **Cơ sở dữ liệu** | PostgreSQL 16 (UUIDv4, B-Tree Indexes, JSONB, giao dịch ACID) |
| **Trí tuệ nhân tạo** | Groq Cloud API (`qwen/qwen3.8-27b`, `openai/gpt-oss-120b`), Google Gemini REST API (`gemini-3.5-flash-lite`, `gemini-3.5-flash`) |
| **Xử lý tệp & Tài liệu API** | `openpyxl`, `pandas`, `python-docx`, `Pillow`, `drf-spectacular` (OpenAPI 3 / Swagger UI) |
| **Kiểm thử** | `pytest`, `pytest-django` |

---

## 4. Cấu trúc thư mục dự án

```text
DATN_2251220232_LEVANTHAI_22CT5/
├── back-end/
│   └── elearning/
│       ├── config/                     # Cấu hình Django settings, root URLs, WSGI/ASGI
│       ├── common/                     # BaseModel (UUIDv4), permissions (RBAC), pagination, exceptions
│       ├── apps/
│       │   ├── accounts/               # Người dùng, JWT xác thực & phân quyền RBAC
│       │   ├── courses/                # Category, Course, Chapter, Lesson, Material, CourseReview, duyệt 2 cấp
│       │   ├── learning/               # Enrollment, LessonProgress, Note, Certificate
│       │   ├── assessments/            # Quiz, Question, Option, QuizAttempt, StudentAnswer, QuestionAIAnalysis
│       │   ├── flashcards/             # FlashcardDeck, Flashcard, UserCardProgress (SM-2)
│       │   ├── quiz_import/            # Regex Parser (.docx/.xlsx/.csv) & QuizImportBatch (ACID)
│       │   ├── ai/                     # AI Gateway Fallback 2 chiều, Giao tiếp AI, Luyện phát âm Gemini
│       │   └── recommendations/        # Chẩn đoán CEFR, SkillScore, Weak Topics & Lộ trình thích ứng
│       ├── manage.py
│       ├── requirements.txt
│       └── .env.example
├── front-end/
│   ├── public/                         # Logo, Mascot, file mẫu import đề thi
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/                  # AdminDashboardView, AdminFlashcardManager, AdminSpeakingManager
│   │   │   ├── teacher/                # TeacherDashboardView, TeacherManualQuizModal, QuizImportModal, ...
│   │   │   ├── student/                # MyLearningView, AISpeakingPracticeView, AICommunicationView, FlashcardStudyView, ...
│   │   │   └── common/                 # Header, Footer, GuestUdemyHomeView, MobileBottomNav, AuthModal, ...
│   │   ├── services/                   # Cấu hình Axios Client & API services
│   │   ├── utils/                      # ipaHelper.js, speakingStorage.js, media.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── docs/
│   ├── design/                         # Tài liệu thiết kế bổ sung
│   └── figures/                        # Toàn bộ sơ đồ UML/ERD (Chương 1 – Chương 3)
├── 2251220232_LeVanThai_DATN.docx      # Báo cáo Đồ án Tốt nghiệp chính thức
├── .gitignore
└── README.md
```

---

## 5. Hướng dẫn cài đặt và chạy dự án (Local Development)

### Yêu cầu môi trường
- **Python** `>= 3.12`
- **Node.js** `>= 20.x` & **npm**
- **PostgreSQL** `>= 16`

### Bước 1: Cấu hình & khởi chạy Backend (Django REST Framework)

```bash
cd back-end

# 1. Tạo và kích hoạt môi trường ảo (Windows PowerShell)
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Cài đặt các thư viện phụ thuộc
cd elearning
pip install -r requirements.txt

# 3. Tạo file biến môi trường từ mẫu và điền thông tin PostgreSQL + API Key
copy .env.example .env
```

Cấu hình các biến chính trong `back-end/elearning/.env`:
```env
SECRET_KEY=your-secret-key
DEBUG=True
DB_NAME=elearning_db
DB_USER=postgres
DB_PASSWORD=your-postgres-password
DB_HOST=127.0.0.1
DB_PORT=5432
GROQ_API_KEY=your_groq_api_key
GEMINI_API_KEY=your_google_gemini_api_key
```

Khởi tạo cơ sở dữ liệu, nạp dữ liệu mẫu và chạy server:
```bash
python manage.py migrate
python manage.py seed_elearning_data
python manage.py seed_flashcards
python manage.py runserver
```
> Backend hoạt động mặc định tại `http://127.0.0.1:8000` (Swagger UI tại `http://127.0.0.1:8000/api/docs/`).

### Bước 2: Cài đặt & khởi chạy Frontend (React + Vite)

Mở một cửa sổ terminal mới:
```bash
cd front-end
npm install
npm run dev
```
> Frontend hoạt động mặc định tại `http://localhost:5173`.

### Bước 3: Kiểm thử & Build Production

```bash
# Chạy kiểm thử đơn vị Backend
cd back-end/elearning
pytest

# Build bản Production Frontend
cd front-end
npm run build
```

---

## 6. Tài liệu & Báo cáo đồ án

- **Báo cáo Đồ án Tốt nghiệp:** `2251220232_LeVanThai_DATN.docx`
- **Thư viện sơ đồ hệ thống (Use Case, Activity, State Machine, Layered Architecture, Deployment, Component, ERD, Sequence, Class):** `docs/figures/`
