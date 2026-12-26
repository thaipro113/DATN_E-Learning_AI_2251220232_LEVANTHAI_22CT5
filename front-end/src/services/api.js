import axios from 'axios';

const RAW_API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1/';
const API_BASE_URL = RAW_API_BASE_URL.endsWith('/') ? RAW_API_BASE_URL : `${RAW_API_BASE_URL}/`;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Helper lưu user_info an toàn vào localStorage (tránh lỗi QuotaExceededError khi avatar base64 lớn)
export const saveUserInfoSafely = (userObj) => {
  if (!userObj) return;
  try {
    localStorage.setItem('user_info', JSON.stringify(userObj));
  } catch (err) {
    try {
      const compactUser = { ...userObj };
      if (typeof compactUser.avatar_url === 'string' && compactUser.avatar_url.length > 4096) {
        compactUser.avatar_url = '';
      }
      localStorage.setItem('user_info', JSON.stringify(compactUser));
    } catch (innerErr) {
      console.warn('Could not persist user_info to localStorage:', innerErr);
    }
  }
};

const isPublicAuthUrl = (url = '') =>
  url.includes('auth/login') ||
  url.includes('auth/register') ||
  url.includes('auth/verify-otp') ||
  url.includes('auth/resend-otp') ||
  url.includes('auth/forgot-password') ||
  url.includes('auth/refresh');

// Interceptor tự động gắn JWT Token từ localStorage (bỏ qua các endpoint xác thực công khai)
apiClient.interceptors.request.use((config) => {
  if (!isPublicAuthUrl(config.url || '')) {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Cơ chế Single-Flight Auto-Refresh JWT khi Access Token hết hạn (401)
// Đảm bảo khi nhiều API gọi song song cùng gặp 401, chỉ gọi /auth/refresh/ đúng 1 lần
// (tránh xung đột ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION)
let isRefreshingToken = false;
let pendingRefreshQueue = [];

const flushRefreshQueue = (error, newAccessToken = null) => {
  pendingRefreshQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(newAccessToken);
    }
  });
  pendingRefreshQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      isPublicAuthUrl(originalRequest.url || '')
    ) {
      return Promise.reject(error);
    }

    const storedRefreshToken = localStorage.getItem('refresh_token');
    if (!storedRefreshToken) {
      return Promise.reject(error);
    }

    if (isRefreshingToken) {
      return new Promise((resolve, reject) => {
        pendingRefreshQueue.push({
          resolve: (newToken) => {
            originalRequest.headers = {
              ...(originalRequest.headers || {}),
              Authorization: `Bearer ${newToken}`,
            };
            resolve(apiClient(originalRequest));
          },
          reject,
        });
      });
    }

    originalRequest._retry = true;
    isRefreshingToken = true;

    try {
      const refreshRes = await axios.post(
        `${API_BASE_URL}auth/refresh/`,
        { refresh: storedRefreshToken },
        { headers: { 'Content-Type': 'application/json' } }
      );
      const payload = refreshRes.data?.data || refreshRes.data || {};
      const newAccess = payload.access;
      const newRefresh = payload.refresh;

      if (!newAccess) {
        throw new Error('Refresh response did not include access token');
      }

      localStorage.setItem('access_token', newAccess);
      if (newRefresh) {
        localStorage.setItem('refresh_token', newRefresh);
      }

      flushRefreshQueue(null, newAccess);

      originalRequest.headers = {
        ...(originalRequest.headers || {}),
        Authorization: `Bearer ${newAccess}`,
      };
      return apiClient(originalRequest);
    } catch (refreshError) {
      flushRefreshQueue(refreshError, null);
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_info');
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
      return Promise.reject(refreshError);
    } finally {
      isRefreshingToken = false;
    }
  }
);

// ==================== 100% LIVE BACKEND API SERVICES ====================

export const authAPI = {
  login: (credentials) => apiClient.post('auth/login/', credentials),
  register: (data) => apiClient.post('auth/register/', data),
  verifyOtp: (data) => apiClient.post('auth/verify-otp/', data),
  resendOtp: (data) => apiClient.post('auth/resend-otp/', data),
  forgotPasswordRequest: (data) => apiClient.post('auth/forgot-password/', data),
  forgotPasswordVerifyOtp: (data) => apiClient.post('auth/forgot-password/verify-otp/', data),
  resetPassword: (data) => apiClient.post('auth/forgot-password/reset/', data),
  getProfile: () => apiClient.get('auth/me/'),
  updateProfile: (data) => apiClient.patch('auth/me/', data),
  changePassword: (data) => apiClient.post('auth/change-password/', data),
  getUsers: (params) => apiClient.get('auth/users/', { params }),
  createUser: (data) => apiClient.post('auth/users/', data),
  updateUser: (userId, data) => apiClient.patch(`auth/users/${userId}/`, data),
  deleteUser: (userId) => apiClient.delete(`auth/users/${userId}/`),
  adminResetPassword: (userId, data) => apiClient.post(`auth/users/${userId}/reset-password/`, data),
};

export const courseAPI = {
  getCategories: () => apiClient.get('courses/categories/'),
  createCategory: (data) => apiClient.post('courses/categories/', data),
  updateCategory: (categoryId, data) => apiClient.patch(`courses/categories/${categoryId}/`, data),
  deleteCategory: (categoryId) => apiClient.delete(`courses/categories/${categoryId}/`),
  getCourses: (params) => apiClient.get('courses/', { params }),
  getCourseDetail: (identifier) => apiClient.get(`courses/${identifier}/`),
  getTeachingCourses: () => apiClient.get('courses/teaching/'),
  getTeacherCourses: () => apiClient.get('courses/teaching/'),
  createCourse: (data) => apiClient.post('courses/', data),
  updateCourse: (identifier, data) => apiClient.patch(`courses/${identifier}/`, data),
  deleteCourse: (identifier) => apiClient.delete(`courses/${identifier}/`),
  publishCourse: (identifier) => apiClient.post(`courses/${identifier}/publish/`),
  approveCourse: (identifier) => apiClient.post(`courses/${identifier}/approve/`),
  rejectCourse: (identifier, reason) => {
    const payload = typeof reason === 'object' && reason !== null ? reason : { reason };
    return apiClient.post(`courses/${identifier}/reject/`, payload);
  },
  createChapter: (courseId, data) => apiClient.post(`courses/${courseId}/chapters/`, data),
  updateChapter: (chapterId, data) => apiClient.patch(`courses/chapters/${chapterId}/`, data),
  deleteChapter: (chapterId) => apiClient.delete(`courses/chapters/${chapterId}/`),
  createLesson: (chapterId, data) => apiClient.post(`courses/chapters/${chapterId}/lessons/`, data),
  getLessonDetail: (lessonId) => apiClient.get(`courses/lessons/${lessonId}/`),
  updateLesson: (lessonId, data) => apiClient.patch(`courses/lessons/${lessonId}/`, data),
  deleteLesson: (lessonId) => apiClient.delete(`courses/lessons/${lessonId}/`),
  uploadMaterial: (lessonId, data) => apiClient.post(`courses/lessons/${lessonId}/materials/`, data),
  deleteMaterial: (materialId) => apiClient.delete(`courses/materials/${materialId}/`),
  getAdminActivityStats: (days = 7) => apiClient.get('courses/admin-activity-stats/', { params: { days } }),
  getTeacherStudents: (params) => apiClient.get('courses/teacher/students/', { params }),
  getCourseReviews: (courseId) => apiClient.get(`courses/${courseId}/reviews/`),
  submitCourseReview: (courseId, data) => apiClient.post(`courses/${courseId}/reviews/`, data),
  deleteCourseReview: (courseId, reviewId) => apiClient.delete(`courses/${courseId}/reviews/${reviewId}/`),
};

export const learningAPI = {
  getMyCourses: () => apiClient.get('learning/my-courses/'),
  getMyCourseDetail: (courseIdentifier) => apiClient.get(`learning/my-courses/${courseIdentifier}/`),
  enrollCourse: (courseId) => apiClient.post(`learning/enroll/${courseId}/`),
  trackLessonProgress: (lessonId, data) => apiClient.post(`learning/lessons/${lessonId}/track-progress/`, data),
  completeLesson: (lessonId) => apiClient.post(`learning/lessons/${lessonId}/complete/`),
  getMyCertificates: () => apiClient.get('learning/certificates/'),
  verifyCertificate: (certificateCode) => apiClient.get(`learning/certificates/${certificateCode}/`),
  getStudyStreak: () => apiClient.get('learning/study-streak/'),
  // Thanh toán tự động 100% qua VNPay Sandbox & Webhook SePay/PayOS
  createPaymentOrder: (courseId, gateway = 'SEPAY_VIETQR', returnUrl = '') =>
    apiClient.post('learning/payments/create/', {
      course_id: courseId,
      gateway,
      return_url: returnUrl,
    }),
  getPaymentStatus: (orderCode) => apiClient.get(`learning/payments/${orderCode}/status/`),
  verifyVNPayReturn: (params) => apiClient.post('learning/payments/vnpay-verify/', { params }),
  simulatePayment: (orderCode, outcome = 'PAID', returnUrl = '') =>
    apiClient.post(`learning/payments/${orderCode}/simulate/`, {
      outcome,
      return_url: returnUrl,
    }),
  getMyPaymentOrders: () => apiClient.get('learning/payments/my-orders/'),
  getAdminPaymentOrders: (params = {}) => apiClient.get('learning/payments/admin-orders/', { params }),
  adminPaymentOrderAction: (orderCode, action) =>
    apiClient.post(`learning/payments/admin-orders/${orderCode}/action/`, { action }),
};

export const assessmentAPI = {
  getQuizzes: (params) => apiClient.get('assessments/quizzes/', { params }),
  getQuizDetail: (id) => apiClient.get(`assessments/quizzes/${id}/`),
  createQuiz: (data) => apiClient.post('assessments/quizzes/', data),
  updateQuiz: (id, data) => apiClient.patch(`assessments/quizzes/${id}/`, data),
  deleteQuiz: (id) => apiClient.delete(`assessments/quizzes/${id}/`),
  createQuestion: (quizId, data) => apiClient.post(`assessments/quizzes/${quizId}/questions/`, data),
  updateQuestion: (questionId, data) => apiClient.patch(`assessments/questions/${questionId}/`, data),
  deleteQuestion: (questionId) => apiClient.delete(`assessments/questions/${questionId}/`),
  startAttempt: (quizId) => apiClient.post(`assessments/quizzes/${quizId}/start/`),
  submitAttempt: (attemptId, answers) => apiClient.post(`assessments/attempts/${attemptId}/submit/`, { answers }),
  getAttemptResult: (attemptId) => apiClient.get(`assessments/attempts/${attemptId}/results/`),
  getMyAttempts: () => apiClient.get('assessments/my-attempts/'),
  getMyMistakes: () => apiClient.get('assessments/my-mistakes/'),
  resolveMistake: (mistakeId) => apiClient.post(`assessments/my-mistakes/${mistakeId}/resolve/`),
  resolveBatchMistakes: (mistakeIds) => apiClient.post('assessments/my-mistakes/resolve/', { mistake_ids: mistakeIds }),
};

export const aiAPI = {
  getSessions: () => apiClient.get('ai/sessions/'),
  getSessionDetail: (sessionId) => apiClient.get(`ai/sessions/${sessionId}/`),
  createSession: (data) => apiClient.post('ai/sessions/', data),
  deleteSession: (sessionId) => apiClient.delete(`ai/sessions/${sessionId}/`),
  sendMessage: (sessionId, content, targetLevel = 'B1') =>
    apiClient.post(`ai/sessions/${sessionId}/send/`, { content, target_level: targetLevel }),
  checkGrammar: (text, targetLevel = 'B1') =>
    apiClient.post('ai/grammar-check/', { text, target_level: targetLevel }),
  // UC_S7: Sinh đề ôn tập AI theo tiến độ bài học đã hoàn thành trong Chapter
  generateProgressQuiz: (chapterId, numQuestions = 5) =>
    apiClient.post('ai/quizzes/generate-by-progress/', { chapter_id: chapterId, num_questions: numQuestions }),
  // UC_T4: Giáo viên / Admin sinh câu hỏi trắc nghiệm AI theo Chủ đề & Trình độ
  generateTeacherQuiz: (topic, level = 'B1', count = 5, skill = 'GRAMMAR') =>
    apiClient.post('ai/quizzes/generate/', { topic, level, count, skill }),
  // AI Tự động tư duy & Sinh mô tả khóa học chuyên sâu cho Giảng viên
  generateCourseDescription: (data) =>
    apiClient.post('ai/courses/generate-description/', data),
  // AI Phân tích học thuật chuyên sâu cho câu hỏi bằng LLM thật
  analyzeQuestion: (data) =>
    apiClient.post('ai/questions/analyze/', data),
  getQuestionAnalyses: (params) =>
    apiClient.get('ai/questions/analyze/', { params }),
  // AI Personalized Roadmap Generator (Lộ trình học tập bậc thang cá nhân hóa theo TOEIC, IELTS, CEFR)
  generateRoadmap: (data) => apiClient.post('ai/roadmap/generate/', data),
  // Gemini AI Phân tích & Hướng dẫn âm điệu khi học viên luyện nói
  analyzeSpeechIntonation: (data) => apiClient.post('ai/speaking/analyze-intonation/', data),
  // AI Tự động phiên âm IPA chuẩn cho Luyện nói (SENTENCE) & Flashcard (WORD)
  generateIPA: (text, mode = 'SENTENCE', accent = 'US', context = '') =>
    apiClient.post('ai/ipa/generate/', { text, mode, accent, context }),
};

export const quizImportAPI = {
  uploadBatch: (formData) =>
    apiClient.post('quiz-import/upload/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getBatches: () => apiClient.get('quiz-import/batches/'),
  getBatchDetail: (batchId) => apiClient.get(`quiz-import/batches/${batchId}/`),
  confirmImport: (batchId, quizId, customQuestions) =>
    apiClient.post(`quiz-import/batches/${batchId}/confirm/`, { quiz_id: quizId, questions: customQuestions }),
};

export const flashcardAPI = {
  getDecks: (params = {}) => apiClient.get('flashcards/decks/', { params }),
  getDeckDetail: (idOrCode) => apiClient.get(`flashcards/decks/${idOrCode}/`),
  createDeck: (deckData) => apiClient.post('flashcards/decks/', deckData),
  updateDeck: (idOrCode, deckData) => apiClient.put(`flashcards/decks/${idOrCode}/`, deckData),
  deleteDeck: (idOrCode) => apiClient.delete(`flashcards/decks/${idOrCode}/`),
  submitDeckForReview: (idOrCode) => apiClient.post(`flashcards/decks/${idOrCode}/submit-review/`),
  resubmitDeckForReview: (idOrCode) => apiClient.post(`flashcards/decks/${idOrCode}/resubmit/`),
  reviewDeck: (idOrCode, reviewData) => apiClient.post(`flashcards/decks/${idOrCode}/review/`, reviewData),

  getCards: (params = {}) => apiClient.get('flashcards/cards/', { params }),
  createCard: (cardData) => apiClient.post('flashcards/cards/', cardData),
  updateCard: (cardId, cardData) => apiClient.put(`flashcards/cards/${cardId}/`, cardData),
  deleteCard: (cardId) => apiClient.delete(`flashcards/cards/${cardId}/`),

  getProgress: (deckId) => apiClient.get('flashcards/progress/', { params: { deck_id: deckId } }),
  toggleMastered: (cardId) => apiClient.post('flashcards/progress/toggle-mastered/', { card_id: cardId }),
  toggleReview: (cardId) => apiClient.post('flashcards/progress/toggle-review/', { card_id: cardId }),
};
