import React, { useState, useEffect, useRef } from 'react';
import { assessmentAPI, aiAPI } from '../../../services/api';
import { getSpeakingSentences, getSpeakingTopics } from '../../../utils/speakingStorage';
import { getWordIPA } from '../../../utils/ipaHelper';

// Danh mục các chủ đề luyện nói chuẩn theo CEFR
const SPEAKING_TOPICS = [
  { id: 'ALL', name: 'Tất cả câu', icon: 'fa-layer-group', level: 'Mọi cấp độ' },
  { id: 'DAILY', name: 'Giao tiếp hàng ngày', icon: 'fa-mug-hot', level: 'A1 - A2' },
  { id: 'WORKPLACE', name: 'Công sở & Phỏng vấn', icon: 'fa-briefcase', level: 'B1 - B2' },
  { id: 'TRAVEL', name: 'Du lịch & Ẩm thực', icon: 'fa-plane-departure', level: 'A2 - B1' },
  { id: 'MISTAKES', name: 'Luyện từ câu làm sai', icon: 'fa-rotate-right', level: 'Cá nhân hóa' },
  { id: 'ACADEMIC', name: 'Học thuật & Thuyết trình', icon: 'fa-graduation-cap', level: 'B2 - C1' },
];

// Hàm làm sạch chuỗi văn bản để so sánh ngữ âm
function cleanWord(str = '') {
  return str.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()?"'’]/g, '').trim();
}

// Hàm tính khoảng cách Levenshtein giữa 2 từ
function levenshteinDistance(s1, s2) {
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

// Tính toán âm điệu thời gian thực khi học viên đang đọc (Real-time Speech Intonation + IPA Tracking)
// Màu xanh lá (chuẩn), vàng (gần đúng/đang đọc), đỏ (lệch âm/thiếu)
function computeLiveIntonation(targetText = '', liveSpokenText = '', isFinal = false) {
  const targetWords = (targetText || '').split(/\s+/).filter(Boolean);
  const rawSpokenWords = (liveSpokenText || '').split(/\s+/).filter(Boolean);
  const spokenWordsClean = rawSpokenWords.map(cleanWord);

  if (spokenWordsClean.length === 0) {
    return targetWords.map((w, idx) => ({
      word: w,
      clean: cleanWord(w),
      ipa: getWordIPA(w),
      status: 'pending',
      colorStatus: 'neutral',
      intonationLabel: 'Chưa đọc',
      pitchType: idx === targetWords.length - 1 ? (targetText.endsWith('?') ? 'up' : 'down') : 'level'
    }));
  }

  let spokenIndex = 0;
  return targetWords.map((originalWord, idx) => {
    const targetClean = cleanWord(originalWord);
    const ipa = getWordIPA(originalWord);
    const isLastWord = idx === targetWords.length - 1;
    const defaultPitch = isLastWord ? (targetText.endsWith('?') ? 'up' : 'down') : 'level';

    if (!targetClean) {
      return {
        word: originalWord,
        clean: '',
        ipa,
        status: 'correct',
        colorStatus: 'green',
        intonationLabel: 'Chuẩn âm điệu',
        pitchType: defaultPitch
      };
    }

    // Tìm khớp trong cửa sổ lookahead (tối đa +3 từ đã nói) để tránh lệch đồng bộ nếu lỡ bỏ sót 1 từ
    if (spokenIndex < spokenWordsClean.length) {
      let exactIdx = -1;
      let closeIdx = -1;
      const maxSearch = Math.min(spokenIndex + 4, spokenWordsClean.length);

      for (let j = spokenIndex; j < maxSearch; j++) {
        const sw = spokenWordsClean[j];
        if (sw === targetClean) {
          exactIdx = j;
          break;
        }
        const dist = levenshteinDistance(targetClean, sw);
        if (closeIdx === -1 && dist <= 2 && dist < targetClean.length) {
          closeIdx = j;
        }
      }

      // Khớp chuẩn xác 100% -> Xanh lá
      if (exactIdx !== -1) {
        spokenIndex = exactIdx + 1;
        return {
          word: originalWord,
          clean: targetClean,
          ipa,
          status: 'correct',
          colorStatus: 'green',
          intonationLabel: 'Chuẩn âm',
          pitchType: defaultPitch
        };
      }

      // Khớp gần đúng (sai lệch 1-2 ký tự) -> Vàng
      if (closeIdx !== -1) {
        spokenIndex = closeIdx + 1;
        return {
          word: originalWord,
          clean: targetClean,
          ipa,
          status: 'close',
          colorStatus: 'yellow',
          intonationLabel: 'Gần chuẩn',
          pitchType: defaultPitch
        };
      }

      // Nếu đang đọc (chưa kết thúc) và đây là từ cuối cùng trong chuỗi interim -> Vàng (đang đọc)
      if (!isFinal && spokenIndex === spokenWordsClean.length - 1) {
        spokenIndex++;
        return {
          word: originalWord,
          clean: targetClean,
          ipa,
          status: 'speaking',
          colorStatus: 'yellow',
          intonationLabel: 'Đang đọc...',
          pitchType: 'active'
        };
      }

      // Đọc lệch âm -> Đỏ
      spokenIndex++;
      return {
        word: originalWord,
        clean: targetClean,
        ipa,
        status: 'error',
        colorStatus: 'red',
        intonationLabel: 'Lệch âm',
        pitchType: 'low'
      };
    }

    // Khi đã đọc xong câu mà từ này bị thiếu -> Đỏ; nếu đang đọc dở thì vẫn giữ trạng thái chưa đọc tới
    if (isFinal) {
      return {
        word: originalWord,
        clean: targetClean,
        ipa,
        status: 'missing',
        colorStatus: 'red',
        intonationLabel: 'Thiếu từ',
        pitchType: 'low'
      };
    }

    return {
      word: originalWord,
      clean: targetClean,
      ipa,
      status: 'pending',
      colorStatus: 'neutral',
      intonationLabel: 'Chưa đọc',
      pitchType: defaultPitch
    };
  });
}

// Đánh giá phát âm từng từ, phát hiện từ thừa, từ thiếu và tính điểm
function evaluateSpeech(targetSentence, spokenSentence) {
  const targetWords = targetSentence.split(/\s+/).filter(Boolean);
  const rawSpokenWords = spokenSentence.split(/\s+/).filter(Boolean);
  const spokenWordsClean = rawSpokenWords.map(cleanWord);

  let totalScore = 0;
  let spokenIndex = 0;
  let matchedCount = 0;
  const matchedSpokenIndices = new Set();

  const wordResults = targetWords.map((originalWord) => {
    const targetClean = cleanWord(originalWord);
    if (!targetClean) {
      return { word: originalWord, status: 'correct', score: 100 };
    }

    let bestMatchStatus = 'missing';
    let bestMatchScore = 0;
    let matchedIdx = -1;

    for (let j = spokenIndex; j < Math.min(spokenIndex + 4, spokenWordsClean.length); j++) {
      const sw = spokenWordsClean[j];
      if (sw === targetClean) {
        bestMatchStatus = 'correct';
        bestMatchScore = 100;
        matchedIdx = j;
        break;
      }
      const dist = levenshteinDistance(targetClean, sw);
      if (dist <= 2 && dist < targetClean.length) {
        bestMatchStatus = 'close';
        bestMatchScore = 70;
        matchedIdx = j;
        break;
      }
    }

    if (matchedIdx !== -1) {
      spokenIndex = matchedIdx + 1;
      matchedCount++;
      matchedSpokenIndices.add(matchedIdx);
    }

    totalScore += bestMatchScore;
    return {
      word: originalWord,
      clean: targetClean,
      status: bestMatchStatus,
      score: bestMatchScore,
    };
  });

  // Tìm các từ người học đã đọc nhưng KHÔNG có trong câu mẫu (ví dụ nói "hello")
  const spokenWordsAnalysis = rawSpokenWords.map((sw, idx) => {
    const isMatched = matchedSpokenIndices.has(idx);
    return {
      word: sw,
      isMatched,
      status: isMatched ? 'correct' : 'extra',
    };
  });

  const finalPercent = targetWords.length > 0 ? Math.round(totalScore / targetWords.length) : 0;
  const missingCount = targetWords.length - matchedCount;

  // Lời khuyên sư phạm dựa trên mức độ thiếu từ hoặc từ sai
  let feedbackNotice = null;
  if (rawSpokenWords.length === 0) {
    feedbackNotice = {
      type: 'warning',
      message: 'Chưa nhận diện được giọng nói của bạn. Vui lòng bấm Micro và đọc to lại nhé!',
    };
  } else if (matchedCount === 0) {
    feedbackNotice = {
      type: 'error',
      message: `Từ bạn vừa đọc ("${spokenSentence}") không khớp với câu mẫu trên! Hãy nhìn câu mẫu và đọc to lại nhé.`,
    };
  } else if (missingCount > 0 && rawSpokenWords.length < targetWords.length * 0.7) {
    feedbackNotice = {
      type: 'warning',
      message: `Bạn mới chỉ đọc được ${matchedCount}/${targetWords.length} từ (đang thiếu ${missingCount} từ). Hãy đọc liền mạch cả câu nhé!`,
    };
  } else if (finalPercent >= 85) {
    feedbackNotice = {
      type: 'success',
      message: '🌟 Tuyệt vời! Bạn phát âm rất chuẩn xác và rõ ràng.',
    };
  } else {
    feedbackNotice = {
      type: 'info',
      message: '👍 Khá tốt! Hãy chú ý các từ bị đánh dấu màu đỏ hoặc cam để phát âm chuẩn hơn.',
    };
  }

  return {
    score: finalPercent,
    wordResults,
    spokenWordsAnalysis,
    spokenText: spokenSentence,
    matchedCount,
    missingCount,
    targetCount: targetWords.length,
    feedbackNotice,
  };
}

export default function AISpeakingPracticeView({
  user,
  myCourses = [],
  myAttempts = [],
  onNavigateToCourses,
  onNavigateToAICoach,
}) {
  const [activeTopic, setActiveTopic] = useState('ALL');
  const [sentences, setSentences] = useState(() => getSpeakingSentences());
  const [topics, setTopics] = useState(() => getSpeakingTopics());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Trạng thái Speech Recognition & Âm điệu thời gian thực
  const [isListening, setIsListening] = useState(false);
  const [recognizedText, setRecognizedText] = useState('');
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [speechError, setSpeechError] = useState('');
  const [isSupported, setIsSupported] = useState(true);
  const [liveIntonationWords, setLiveIntonationWords] = useState([]);
  const [hoveredWordIdx, setHoveredWordIdx] = useState(null);
  const [liveVolume, setLiveVolume] = useState(0);
  const [audioWaveBars, setAudioWaveBars] = useState([12, 18, 26, 16, 24, 18, 12]);

  // Trạng thái Chuyên gia Gemini AI Đánh giá & Hướng dẫn âm điệu
  const [geminiIntonation, setGeminiIntonation] = useState(null);
  const [isLoadingGemini, setIsLoadingGemini] = useState(false);
  const [geminiError, setGeminiError] = useState('');
  const geminiReqIdRef = useRef(0);

  // Web Audio API refs
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const micStreamRef = useRef(null);
  const animFrameRef = useRef(null);

  // Khóa lưu tiến độ luyện nói theo từng người dùng trong localStorage
  const speakingProgressStorageKey = `tl_speaking_progress_v2_${user?.id || user?.email || 'guest'}`;

  // Thống kê phiên học & tiến độ từng câu (lưu bền vững qua localStorage, không mất khi chuyển trang/F5)
  // Cấu trúc: { [sentenceId]: { bestScore, lastScore, attemptsCount, updatedAt } }
  const [practicedProgress, setPracticedProgress] = useState(() => {
    try {
      const saved = localStorage.getItem(speakingProgressStorageKey);
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(speakingProgressStorageKey);
      const parsed = saved ? JSON.parse(saved) : {};
      setPracticedProgress(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      setPracticedProgress({});
    }
  }, [speakingProgressStorageKey]);

  const recognitionRef = useRef(null);
  const latestTranscriptRef = useRef('');
  const currentSentenceRef = useRef(null);
  const hasEvaluatedUtteranceRef = useRef(false);

  // Tắt bộ đo sóng âm thanh
  const stopAudioAnalyser = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setLiveVolume(0);
    setAudioWaveBars([12, 14, 16, 14, 16, 14, 12]);
  };

  // Khởi động Web Audio API đo sóng âm & biên độ trực tiếp
  const startAudioAnalyser = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateBars = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        const bars = [];
        const numBars = 7;
        const step = Math.max(1, Math.floor(bufferLength / numBars));
        for (let i = 0; i < numBars; i++) {
          const val = dataArray[i * step] || 0;
          bars.push(Math.max(10, Math.round((val / 255) * 55)));
          sum += val;
        }
        const avg = Math.round(sum / bufferLength);
        setLiveVolume(avg);
        setAudioWaveBars(bars);
        animFrameRef.current = requestAnimationFrame(updateBars);
      };
      animFrameRef.current = requestAnimationFrame(updateBars);
    } catch (e) {
      console.warn('Web Audio Analyser could not start:', e);
    }
  };

  // Gọi Gemini AI đánh giá và hướng dẫn âm điệu (luôn hoạt động cả trước và sau khi đọc)
  const fetchGeminiIntonation = async (sentence, spoken = '', score = 100, words = []) => {
    if (!sentence || !sentence.trim()) return;
    const reqId = ++geminiReqIdRef.current;
    setIsLoadingGemini(true);
    setGeminiError('');
    try {
      const res = await aiAPI.analyzeSpeechIntonation({
        target_sentence: sentence,
        spoken_text: spoken || '',
        score: score,
        words_analysis: words || [],
      });
      if (reqId !== geminiReqIdRef.current) return;
      const data = res?.data?.data || res?.data || null;
      if (data) {
        setGeminiIntonation(data);
      } else {
        setGeminiError('Không nhận được dữ liệu phân tích từ máy chủ AI.');
      }
    } catch (err) {
      if (reqId !== geminiReqIdRef.current) return;
      console.warn('Gemini intonation error:', err);
      setGeminiError(err?.response?.data?.message || 'Không thể kết nối đến máy chủ Gemini AI. Vui lòng kiểm tra backend và bấm "Phân tích lại".');
    } finally {
      if (reqId === geminiReqIdRef.current) {
        setIsLoadingGemini(false);
      }
    }
  };

  // Lắng nghe cập nhật danh sách câu & chủ đề từ Admin hoặc LocalStorage
  useEffect(() => {
    const handleStorageUpdate = () => {
      setSentences(getSpeakingSentences());
    };
    const handleTopicsUpdate = () => {
      setTopics(getSpeakingTopics());
    };
    window.addEventListener('tl_speaking_sentences_updated', handleStorageUpdate);
    window.addEventListener('tl_speaking_topics_updated', handleTopicsUpdate);
    return () => {
      window.removeEventListener('tl_speaking_sentences_updated', handleStorageUpdate);
      window.removeEventListener('tl_speaking_topics_updated', handleTopicsUpdate);
    };
  }, []);

  // Tải danh sách lỗi sai nếu có từ Backend để chuyển thành bài tập luyện nói
  useEffect(() => {
    let isMounted = true;
    async function fetchMistakesAsSentences() {
      try {
        if (typeof assessmentAPI?.getMyMistakes === 'function') {
          const res = await assessmentAPI.getMyMistakes();
          const mistakes = res?.data?.data?.mistakes || res?.data?.mistakes || res?.data || [];
          if (Array.isArray(mistakes) && mistakes.length > 0 && isMounted) {
            const mistakeSentences = mistakes.slice(0, 10).map((m, idx) => ({
              id: `mistake_${m.id || idx}`,
              topic: 'MISTAKES',
              level: 'B1',
              sentence: m.correct_answer || m.correct_choice || m.question_content || 'I ate an apple yesterday.',
              translation: `Câu sửa đúng từ bài kiểm tra: ${m.quiz_title || 'Ngữ pháp'}`,
              tips: m.reason || 'Đọc to lại câu đúng để ghi nhớ cấu trúc ngữ pháp chuẩn xác.',
            }));
            setSentences((prev) => {
              const existingIds = new Set(prev.map((item) => item.id));
              const newUnique = mistakeSentences.filter((item) => !existingIds.has(item.id));
              return [...prev, ...newUnique];
            });
          }
        }
      } catch (err) {
        // Fallback an toàn
      }
    }
    fetchMistakesAsSentences();
    return () => {
      isMounted = false;
    };
  }, []);

  // Lọc câu theo chủ đề được chọn
  const filteredSentences = sentences.filter((s) => {
    if (activeTopic === 'ALL') return true;
    return s.topic === activeTopic;
  });

  const currentSentence = filteredSentences[currentIndex] || filteredSentences[0] || sentences[0];
  currentSentenceRef.current = currentSentence;

  // Đánh giá phát âm (đảm bảo chỉ chấm đúng 1 lần cho mỗi lượt nói & lưu tiến độ bền vững)
  const handleEvaluate = (spoken) => {
    stopAudioAnalyser();
    const cleanSpoken = (spoken || '').trim();
    const targetObj = currentSentenceRef.current;
    if (!cleanSpoken || !targetObj || hasEvaluatedUtteranceRef.current) return;

    hasEvaluatedUtteranceRef.current = true;
    const result = evaluateSpeech(targetObj.sentence, cleanSpoken);
    setEvaluationResult(result);

    // Cập nhật mảng âm điệu từ thời gian thực chốt lại kết quả
    const finalWords = computeLiveIntonation(targetObj.sentence, cleanSpoken, true);
    setLiveIntonationWords(finalWords);

    // Cập nhật & lưu thống kê "Câu đã luyện" + "Điểm TB" ngay lập tức
    const sentenceKey = String(targetObj.id || targetObj.sentence);
    setPracticedProgress((prev) => {
      const existing = prev[sentenceKey];
      const nextBest = existing ? Math.max(Number(existing.bestScore || 0), result.score) : result.score;
      const nextProgress = {
        ...prev,
        [sentenceKey]: {
          bestScore: nextBest,
          lastScore: result.score,
          attemptsCount: (existing?.attemptsCount || 0) + 1,
          updatedAt: Date.now(),
        },
      };
      try {
        localStorage.setItem(speakingProgressStorageKey, JSON.stringify(nextProgress));
      } catch (e) {
        console.warn('Could not persist speaking progress:', e);
      }
      return nextProgress;
    });

    // Chỉ gọi Gemini AI phân tích khi người dùng đã đọc xong và có lỗi sai / gần đúng / thiếu từ / thừa từ
    const hasErrors =
      result.score < 100 ||
      result.missingCount > 0 ||
      result.wordResults.some((w) => w.status !== 'correct') ||
      (Array.isArray(result.spokenWordsAnalysis) && result.spokenWordsAnalysis.some((sw) => !sw.isMatched));

    if (hasErrors) {
      fetchGeminiIntonation(targetObj.sentence, cleanSpoken, result.score, result.wordResults);
    } else {
      setGeminiIntonation(null);
      setGeminiError('');
      setIsLoadingGemini(false);
    }
  };

  // Khởi tạo Speech Recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        hasEvaluatedUtteranceRef.current = false;
        setIsListening(true);
        setSpeechError('');
        setRecognizedText('');
        latestTranscriptRef.current = '';
        if (currentSentenceRef.current?.sentence) {
          setLiveIntonationWords(computeLiveIntonation(currentSentenceRef.current.sentence, ''));
        }
      };

      recognition.onresult = (event) => {
        let interim = '';
        let final = '';
        for (let i = 0; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += (final ? ' ' : '') + event.results[i][0].transcript;
          } else {
            interim += (interim ? ' ' : '') + event.results[i][0].transcript;
          }
        }
        const currentText = (final || interim).trim();
        setRecognizedText(currentText);
        latestTranscriptRef.current = currentText;

        // Phân tích âm điệu thời gian thực khi đang đọc: tô màu xanh, vàng, đỏ tức thì
        if (currentSentenceRef.current?.sentence) {
          const liveTokens = computeLiveIntonation(currentSentenceRef.current.sentence, currentText);
          setLiveIntonationWords(liveTokens);
        }

        if (final && final.trim()) {
          handleEvaluate(final.trim());
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        stopAudioAnalyser();
        if (event.error === 'no-speech') {
          setSpeechError('Không nhận diện được âm thanh. Hãy kiểm tra Micro và đọc lại to rõ nhé!');
        } else if (event.error === 'not-allowed') {
          setSpeechError('Quyền truy cập Micro bị từ chối. Vui lòng cho phép quyền Micro trên thanh địa chỉ trình duyệt.');
        } else {
          setSpeechError(`Lỗi nhận diện (${event.error}). Vui lòng thử lại!`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        stopAudioAnalyser();
        // Đảm bảo luôn chấm điểm nếu người dùng có nói nhưng chưa được kích hoạt ở onresult
        const finalText = latestTranscriptRef.current.trim();
        if (finalText && !hasEvaluatedUtteranceRef.current) {
          handleEvaluate(finalText);
        }
      };

      recognitionRef.current = recognition;
    } catch (e) {
      console.warn('SpeechRecognition init error:', e);
      setIsSupported(false);
    }

    return () => {
      stopAudioAnalyser();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentIndex, activeTopic, sentences]);

  // Reset kết quả khi chuyển câu hoặc đổi topic (không gọi Gemini trước khi đọc)
  useEffect(() => {
    geminiReqIdRef.current++;
    setEvaluationResult(null);
    setGeminiIntonation(null);
    setGeminiError('');
    setIsLoadingGemini(false);
    setRecognizedText('');
    setSpeechError('');
    setLiveIntonationWords([]);
    stopAudioAnalyser();
    latestTranscriptRef.current = '';
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.abort();
      } catch (e) {}
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }
  }, [currentIndex, activeTopic]);

  // Phát âm mẫu (Text-To-Speech) với tốc độ chuẩn xác
  const handleListenSample = (speed = playbackSpeed) => {
    if (!('speechSynthesis' in window)) {
      alert('Trình duyệt không hỗ trợ phát âm thanh.');
      return;
    }
    window.speechSynthesis.cancel();
    if (!currentSentence?.sentence) return;

    const utterance = new SpeechSynthesisUtterance(currentSentence.sentence);
    utterance.lang = 'en-US';

    // Đảm bảo tốc độ 0.8x rõ rệt, chậm rãi hơn hẳn 1.0x (rate = 0.65 cho 0.8x)
    const effectiveRate = speed <= 0.8 ? 0.65 : 1.0;
    utterance.rate = effectiveRate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const enVoice = voices.find((v) => v.lang && (v.lang.startsWith('en-US') || v.lang.startsWith('en-GB') || v.lang.startsWith('en')));
    if (enVoice) {
      utterance.voice = enVoice;
    }

    utterance.onstart = () => setIsPlayingAudio(true);
    utterance.onend = () => setIsPlayingAudio(false);
    utterance.onerror = () => setIsPlayingAudio(false);

    window.speechSynthesis.speak(utterance);
  };

  // Phát âm từng từ riêng lẻ khi bấm vào từ hoặc phiên âm IPA
  const handleSpeakWord = (wordText) => {
    if (!('speechSynthesis' in window) || !wordText) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(wordText);
    utterance.lang = 'en-US';
    utterance.rate = 0.85;
    const voices = window.speechSynthesis.getVoices();
    const enVoice = voices.find((v) => v.lang && (v.lang.startsWith('en-US') || v.lang.startsWith('en-GB') || v.lang.startsWith('en')));
    if (enVoice) utterance.voice = enVoice;
    window.speechSynthesis.speak(utterance);
  };

  // Bắt đầu / Dừng thu âm
  const toggleListening = () => {
    if (!isSupported) {
      alert('Trình duyệt hiện tại chưa hỗ trợ Web Speech API. Vui lòng sử dụng Google Chrome hoặc Microsoft Edge!');
      return;
    }
    if (isPlayingAudio && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }

    if (isListening) {
      stopAudioAnalyser();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
      setIsListening(false);
      const finalText = latestTranscriptRef.current.trim();
      if (finalText && !hasEvaluatedUtteranceRef.current) {
        handleEvaluate(finalText);
      }
    } else {
      hasEvaluatedUtteranceRef.current = false;
      geminiReqIdRef.current++;
      setEvaluationResult(null);
      setGeminiIntonation(null);
      setGeminiError('');
      setIsLoadingGemini(false);
      setSpeechError('');
      setRecognizedText('');
      latestTranscriptRef.current = '';
      if (currentSentence?.sentence) {
        setLiveIntonationWords(computeLiveIntonation(currentSentence.sentence, ''));
      }
      startAudioAnalyser();
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.warn('Recognition start error:', err);
      }
    }
  };

  // Chuyển sang câu tiếp theo
  const handleNext = () => {
    if (currentIndex < filteredSentences.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  // Quay lại câu trước
  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    } else {
      setCurrentIndex(filteredSentences.length - 1);
    }
  };

  // Tính số câu đã luyện (độc nhất) & điểm trung bình (trung bình điểm cao nhất mỗi câu đã luyện)
  const practicedEntries = Object.values(practicedProgress || {});
  const sessionCompletedCount = practicedEntries.length;
  const averageScore = sessionCompletedCount > 0
    ? Math.round(
        practicedEntries.reduce((sum, entry) => sum + Number(entry?.bestScore ?? entry?.lastScore ?? 0), 0) /
          sessionCompletedCount
      )
    : null;
  const currentSentenceProgress = currentSentence
    ? practicedProgress[String(currentSentence.id || currentSentence.sentence)]
    : null;

  const handleResetSpeakingStats = () => {
    setPracticedProgress({});
    try {
      localStorage.removeItem(speakingProgressStorageKey);
    } catch (e) {}
  };

  return (
    <div className="speaking-practice-container" style={{ maxWidth: '980px', margin: '0 auto', padding: '24px 16px 80px' }}>
      {/* 1. Header Banner - Thiết kế sáng, thanh lịch, đồng bộ với các trang khác */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          padding: '24px 28px',
          marginBottom: '20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span
              style={{
                backgroundColor: '#e0f2fe',
                color: '#0284c7',
                fontSize: '0.75rem',
                fontWeight: '800',
                padding: '3px 10px',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <i className="fa-solid fa-microphone-lines"></i> CÔNG NGHỆ NHẬN DIỆN GIỌNG NÓI AI
            </span>
            <span
              style={{
                backgroundColor: '#ecfdf5',
                color: '#059669',
                fontSize: '0.72rem',
                fontWeight: '800',
                padding: '3px 8px',
                borderRadius: '999px',
              }}
            >
              CHUẨN CEFR
            </span>
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: '900', margin: '0 0 4px 0', color: '#0f172a', letterSpacing: '-0.02em' }}>
            Phòng Luyện Phát Âm
          </h1>
          <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem', lineHeight: 1.45 }}>
            Luyện phát âm theo mẫu chuẩn bản xứ, nhận diện giọng nói và chấm điểm chi tiết từng từ theo thời gian thực.
          </p>
        </div>

        {/* Quick Session Stats */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div
            title="Số câu khác nhau bạn đã đọc và được hệ thống chấm điểm"
            style={{
              background: '#f8fafc',
              padding: '8px 16px',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              textAlign: 'center',
              minWidth: '88px',
            }}
          >
            <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#0284c7' }}>
              {sessionCompletedCount}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>Câu đã luyện</div>
          </div>

          <div
            title="Điểm trung bình các câu bạn đã luyện (tính theo điểm cao nhất của mỗi câu)"
            style={{
              background: '#f8fafc',
              padding: '8px 16px',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              textAlign: 'center',
              minWidth: '88px',
            }}
          >
            <div
              style={{
                fontSize: '1.25rem',
                fontWeight: '900',
                color:
                  averageScore === null
                    ? '#94a3b8'
                    : averageScore >= 80
                    ? '#16a34a'
                    : averageScore >= 60
                    ? '#d97706'
                    : '#dc2626',
              }}
            >
              {averageScore !== null ? `${averageScore}%` : '--'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>Điểm TB</div>
          </div>

          {sessionCompletedCount > 0 && (
            <button
              type="button"
              onClick={handleResetSpeakingStats}
              title="Đặt lại thống kê câu đã luyện & điểm trung bình"
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                color: '#64748b',
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.82rem',
              }}
            >
              <i className="fa-solid fa-rotate-left"></i>
            </button>
          )}

          {onNavigateToAICoach && (
            <button
              onClick={onNavigateToAICoach}
              style={{
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                color: '#0284c7',
                fontWeight: '700',
                padding: '10px 14px',
                borderRadius: '12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.82rem',
                transition: 'all 0.2s',
              }}
              title="Chuyển sang phòng trò chuyện tự do cùng trợ lý AI"
            >
              <i className="fa-solid fa-comments"></i>
              <span>Giao tiếp AI</span>
            </button>
          )}
        </div>
      </div>

      {/* Cảnh báo trình duyệt nếu không hỗ trợ Speech Recognition */}
      {!isSupported && (
        <div
          style={{
            padding: '12px 18px',
            backgroundColor: '#fef3c7',
            border: '1px solid #fde68a',
            color: '#92400e',
            borderRadius: '12px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '0.88rem',
          }}
        >
          <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '1.1rem', color: '#d97706' }}></i>
          <span>
            Trình duyệt hiện tại chưa hỗ trợ Web Speech API đầy đủ. Khuyến nghị bạn sử dụng <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong> hoặc <strong>Cốc Cốc</strong> để tính năng nhận diện giọng nói hoạt động tốt nhất.
          </span>
        </div>
      )}

      {/* 2. Topic Filter Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '8px',
          marginBottom: '16px',
        }}
      >
        {[{ id: 'ALL', name: 'Tất cả câu', icon: 'fa-layer-group', level: 'Mọi cấp độ' }, ...topics].map((t) => {
          const isActive = activeTopic === t.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setActiveTopic(t.id);
                setCurrentIndex(0);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '10px',
                border: isActive ? '1px solid #0284c7' : '1px solid #e2e8f0',
                background: isActive ? '#f0f9ff' : '#ffffff',
                color: isActive ? '#0284c7' : '#475569',
                fontWeight: isActive ? '700' : '600',
                fontSize: '0.84rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              <i className={`fa-solid ${t.icon || 'fa-tag'}`} style={{ color: isActive ? '#0284c7' : '#94a3b8' }}></i>
              <span>{t.name}</span>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '2px 5px',
                  borderRadius: '4px',
                  background: isActive ? '#bae6fd' : '#f1f5f9',
                  color: isActive ? '#0369a1' : '#64748b',
                  fontWeight: '700',
                }}
              >
                {t.level}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Main Practice Card */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 16px -2px rgba(0, 0, 0, 0.04)',
          padding: '32px 28px',
          position: 'relative',
        }}
      >
        {/* Card Header: Topic Badge & Sentence Counter */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                backgroundColor: '#ede9fe',
                color: '#6d28d9',
                fontWeight: '800',
                fontSize: '0.72rem',
                padding: '4px 8px',
                borderRadius: '6px',
              }}
            >
              CẤP ĐỘ {currentSentence?.level || 'A1'}
            </span>
            <span
              style={{
                backgroundColor: '#f1f5f9',
                color: '#475569',
                fontWeight: '700',
                fontSize: '0.72rem',
                padding: '4px 8px',
                borderRadius: '6px',
              }}
            >
              {currentSentence?.topic === 'MISTAKES'
                ? '🎯 Câu ôn tập lỗi sai'
                : 'Chủ đề: ' + (topics.find((tp) => tp.id === currentSentence?.topic)?.name || currentSentence?.topic || 'DAILY')}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {currentSentenceProgress && (
              <span
                style={{
                  backgroundColor: '#ecfdf5',
                  color: '#059669',
                  border: '1px solid #a7f3d0',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <i className="fa-solid fa-circle-check"></i>
                <span>Đã luyện • Cao nhất: {currentSentenceProgress.bestScore}%</span>
              </span>
            )}
            <div style={{ fontSize: '0.84rem', fontWeight: '700', color: '#64748b' }}>
              Câu {currentIndex + 1} / {filteredSentences.length}
            </div>
          </div>
        </div>

        {/* Target Sentence Display - Ở trên là câu nói tự nhiên, ở dưới là IPA tô màu thời gian thực theo tiến độ đọc */}
        <div style={{ textAlign: 'center', margin: '16px 0 24px' }}>
          {/* Thanh hướng dẫn ngữ điệu lên/xuống giọng của câu */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              padding: '4px 12px',
              borderRadius: '999px',
              fontSize: '0.75rem',
              color: '#15803d',
              fontWeight: '700',
              marginBottom: '16px',
            }}
          >
            <i className="fa-solid fa-music"></i>
            <span>
              {currentSentence?.sentence?.endsWith('?')
                ? 'Ngữ điệu câu hỏi: Lên giọng nhẹ ở cuối câu (Rising Tone ↗)'
                : 'Ngữ điệu câu trần thuật: Xuống giọng êm ở cuối câu (Falling Tone ↘)'}
            </span>
          </div>

          {(() => {
            const baseWords = liveIntonationWords.length > 0
              ? liveIntonationWords
              : computeLiveIntonation(currentSentence?.sentence || '', '');

            // Ưu tiên cập nhật IPA chính xác từ: (1) Gemini AI phân tích -> (2) IPA AI đã lưu kèm câu mẫu -> (3) Từ điển cục bộ
            const geminiIpaMap = {};
            if (Array.isArray(geminiIntonation?.stress_and_rhythm)) {
              geminiIntonation.stress_and_rhythm.forEach((s) => {
                if (s?.word && s?.ipa) {
                  const key = cleanWord(s.word);
                  if (key) geminiIpaMap[key] = String(s.ipa).replace(/^\/|\/$/g, '').trim();
                }
              });
            }

            const savedIpaMap = currentSentence?.ipaWords && typeof currentSentence.ipaWords === 'object'
              ? currentSentence.ipaWords
              : {};
            const savedIpaTokens = currentSentence?.ipa
              ? String(currentSentence.ipa).replace(/^\/|\/$/g, '').trim().split(/\s+/).filter(Boolean)
              : [];

            const displayWords = baseWords.map((item, idx) => {
              const alignedSavedToken =
                savedIpaTokens.length === baseWords.length ? savedIpaTokens[idx] : '';
              return {
                ...item,
                ipa:
                  geminiIpaMap[item.clean] ||
                  savedIpaMap[item.clean] ||
                  alignedSavedToken ||
                  item.ipa ||
                  getWordIPA(item.word),
              };
            });

            const getWordColor = (colorStatus) => {
              if (colorStatus === 'green') return '#16a34a';
              if (colorStatus === 'yellow') return '#d97706';
              if (colorStatus === 'red') return '#dc2626';
              return '#0f172a';
            };

            const getIpaStyle = (colorStatus, isHovered, isSpeakingWord) => {
              if (colorStatus === 'green') {
                return {
                  color: '#15803d',
                  backgroundColor: '#dcfce7',
                  borderBottom: '2.5px solid #22c55e',
                };
              }
              if (colorStatus === 'yellow') {
                return {
                  color: '#b45309',
                  backgroundColor: '#fef08a',
                  borderBottom: '2.5px solid #eab308',
                  transform: isSpeakingWord ? 'scale(1.06)' : 'none',
                };
              }
              if (colorStatus === 'red') {
                return {
                  color: '#b91c1c',
                  backgroundColor: '#fee2e2',
                  borderBottom: '2.5px solid #ef4444',
                };
              }
              return {
                color: isHovered ? '#0284c7' : '#64748b',
                backgroundColor: isHovered ? '#e0f2fe' : 'transparent',
                borderBottom: isHovered ? '2px solid #0284c7' : '2px solid transparent',
              };
            };

            return (
              <div style={{ maxWidth: '840px', margin: '0 auto 14px' }}>
                {/* 1. DÒNG TRÊN: CÂU NÓI TIẾNG ANH NHƯ CŨ (tự nhiên, đổi màu mượt theo từng từ đang đọc) */}
                <h2
                  style={{
                    fontSize: 'clamp(1.45rem, 3.2vw, 2.05rem)',
                    fontWeight: '800',
                    lineHeight: 1.45,
                    letterSpacing: '-0.015em',
                    margin: '0 0 12px 0',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    alignItems: 'baseline',
                    gap: '4px 10px',
                  }}
                >
                  {displayWords.map((item, idx) => {
                    const isHovered = hoveredWordIdx === idx;
                    const textColor = getWordColor(item.colorStatus);
                    return (
                      <span
                        key={idx}
                        onMouseEnter={() => setHoveredWordIdx(idx)}
                        onMouseLeave={() => setHoveredWordIdx(null)}
                        onClick={() => handleSpeakWord(item.word)}
                        title={`Bấm để nghe từ "${item.word}" (/${item.ipa}/)`}
                        style={{
                          color: textColor,
                          cursor: 'pointer',
                          padding: '1px 4px',
                          borderRadius: '6px',
                          backgroundColor: isHovered
                            ? 'rgba(2, 132, 199, 0.08)'
                            : item.status === 'speaking'
                            ? 'rgba(250, 204, 21, 0.22)'
                            : 'transparent',
                          textDecoration: isHovered ? 'underline' : 'none',
                          textUnderlineOffset: '5px',
                          transition: 'color 0.2s ease, background-color 0.2s ease, transform 0.15s ease',
                          transform: item.status === 'speaking' ? 'translateY(-2px)' : 'none',
                          display: 'inline-block',
                        }}
                      >
                        {item.word}
                      </span>
                    );
                  })}
                </h2>

                {/* 2. DÒNG DƯỚI: PHIÊN ÂM IPA (/ ... /) TÔ MÀU ĐỒNG BỘ TỚI ĐÂU SÁNG MÀU TỚI ĐÓ */}
                <div
                  style={{
                    display: 'inline-flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: '4px 6px',
                    padding: '10px 18px',
                    borderRadius: '14px',
                    backgroundColor: '#f8fafc',
                    border: '1.5px solid #e2e8f0',
                    boxShadow: 'inset 0 1px 2px rgba(15, 23, 42, 0.03)',
                    fontFamily: "'Segoe UI', 'Plus Jakarta Sans', 'Arial Unicode MS', sans-serif",
                    fontSize: 'clamp(1.08rem, 2.2vw, 1.38rem)',
                    fontWeight: '700',
                    fontStyle: 'italic',
                    lineHeight: 1.5,
                    maxWidth: '100%',
                  }}
                >
                  <span style={{ color: '#94a3b8', fontWeight: '800', fontStyle: 'normal', marginRight: '2px' }}>/</span>
                  {displayWords.map((item, idx) => {
                    const isHovered = hoveredWordIdx === idx;
                    const ipaStyle = getIpaStyle(item.colorStatus, isHovered, item.status === 'speaking');
                    return (
                      <span
                        key={idx}
                        onMouseEnter={() => setHoveredWordIdx(idx)}
                        onMouseLeave={() => setHoveredWordIdx(null)}
                        onClick={() => handleSpeakWord(item.word)}
                        title={`${item.word} → /${item.ipa}/ (${item.intonationLabel})`}
                        style={{
                          ...ipaStyle,
                          padding: '1px 6px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                          display: 'inline-block',
                        }}
                      >
                        {item.ipa}
                      </span>
                    );
                  })}
                  <span style={{ color: '#94a3b8', fontWeight: '800', fontStyle: 'normal', marginLeft: '2px' }}>/</span>
                </div>

                {/* Chú thích màu âm điệu IPA gọn nhẹ */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginTop: '10px',
                    fontSize: '0.74rem',
                    fontWeight: '600',
                    color: '#64748b',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#16a34a', display: 'inline-block' }}></span>
                    Chuẩn âm
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#eab308', display: 'inline-block' }}></span>
                    Gần chuẩn / Đang đọc
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#dc2626', display: 'inline-block' }}></span>
                    Lệch âm / Thiếu
                  </span>
                </div>
              </div>
            );
          })()}

          <div style={{ fontSize: '0.98rem', color: '#64748b', fontWeight: '500', marginBottom: '14px' }}>
            {currentSentence?.translation}
          </div>

          {/* Pronunciation Tip */}
          {currentSentence?.tips && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fef3c7',
                padding: '6px 14px',
                borderRadius: '999px',
                fontSize: '0.82rem',
                color: '#92400e',
              }}
            >
              <i className="fa-solid fa-lightbulb" style={{ color: '#d97706' }}></i>
              <span>{currentSentence.tips}</span>
            </div>
          )}
        </div>

        {/* Audio Sample Controls - Hỗ trợ phân biệt rõ ràng 1.0x Chuẩn và 0.8x Chậm */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginBottom: '28px' }}>
          <button
            onClick={() => handleListenSample(playbackSpeed)}
            disabled={isPlayingAudio}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 20px',
              borderRadius: '999px',
              border: '1px solid #cbd5e1',
              backgroundColor: isPlayingAudio ? '#f1f5f9' : '#ffffff',
              color: '#0f172a',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: isPlayingAudio ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <i className={`fa-solid ${isPlayingAudio ? 'fa-volume-high' : 'fa-volume-low'}`} style={{ color: '#0284c7' }}></i>
            <span>{isPlayingAudio ? 'Đang phát âm...' : 'Nghe giọng bản xứ đọc'}</span>
          </button>

          {/* Speed selector */}
          <div style={{ display: 'inline-flex', background: '#f1f5f9', borderRadius: '999px', padding: '3px' }}>
            <button
              onClick={() => {
                setPlaybackSpeed(1.0);
                handleListenSample(1.0);
              }}
              style={{
                border: 'none',
                padding: '5px 12px',
                borderRadius: '999px',
                background: playbackSpeed === 1.0 ? '#0284c7' : 'transparent',
                color: playbackSpeed === 1.0 ? 'white' : '#64748b',
                fontWeight: '700',
                fontSize: '0.76rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="Phát âm với tốc độ chuẩn 1.0x"
            >
              1.0x Chuẩn
            </button>
            <button
              onClick={() => {
                setPlaybackSpeed(0.8);
                handleListenSample(0.8);
              }}
              style={{
                border: 'none',
                padding: '5px 12px',
                borderRadius: '999px',
                background: playbackSpeed === 0.8 ? '#0284c7' : 'transparent',
                color: playbackSpeed === 0.8 ? 'white' : '#64748b',
                fontWeight: '700',
                fontSize: '0.76rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="Phát âm chậm rãi và rõ từng âm (0.8x)"
            >
              0.8x Chậm
            </button>
          </div>
        </div>

        {/* 4. Microphone Speaking Center Action */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <button
              onClick={toggleListening}
              style={{
                width: '78px',
                height: '78px',
                borderRadius: '50%',
                border: 'none',
                background: isListening
                  ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
                  : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: 'white',
                fontSize: '1.8rem',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                boxShadow: isListening
                  ? '0 0 20px rgba(239, 68, 68, 0.5)'
                  : '0 8px 20px rgba(2, 132, 199, 0.35)',
                transition: 'all 0.2s ease',
                margin: '0 auto',
              }}
              title={isListening ? 'Bấm để dừng ghi âm' : 'Bấm để bắt đầu đọc'}
            >
              <i className={`fa-solid ${isListening ? 'fa-stop' : 'fa-microphone'}`}></i>
            </button>
          </div>

          {/* Live Audio Waveform & Pitch Visualizer (Sóng âm điệu khi nói) */}
          {isListening && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: '6px', height: '48px', marginTop: '14px' }}>
              {audioWaveBars.map((height, i) => {
                const barColor = liveVolume > 40 ? '#10b981' : liveVolume > 15 ? '#f59e0b' : '#0284c7';
                return (
                  <div
                    key={i}
                    style={{
                      width: '6px',
                      height: `${height}px`,
                      backgroundColor: barColor,
                      borderRadius: '4px',
                      transition: 'height 0.08s ease, background-color 0.15s ease',
                      boxShadow: `0 0 8px ${barColor}80`,
                    }}
                  />
                );
              })}
            </div>
          )}

          <div style={{ marginTop: '14px' }}>
            <div style={{ fontWeight: '800', fontSize: '1rem', color: isListening ? '#dc2626' : '#0f172a' }}>
              {isListening ? 'Đang lắng nghe giọng bạn... Hãy đọc to câu tiếng Anh trên!' : 'Nhấn Micro để bắt đầu luyện nói'}
            </div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '2px' }}>
              {isListening ? 'Nói xong hệ thống sẽ tự động nhận diện hoặc bạn có thể bấm nút dừng' : 'Đọc rõ ràng từng từ với âm lượng vừa phải'}
            </div>
          </div>

          {/* Real-time transcribed text */}
          {recognizedText && (
            <div
              style={{
                marginTop: '14px',
                padding: '10px 18px',
                background: '#f8fafc',
                borderRadius: '10px',
                border: '1px dashed #cbd5e1',
                display: 'inline-block',
                maxWidth: '650px',
                color: '#334155',
                fontSize: '0.92rem',
              }}
            >
              <i className="fa-solid fa-waveform-lines" style={{ marginRight: '8px', color: '#0284c7' }}></i>
              AI đang nghe: <strong>"{recognizedText}"</strong>
            </div>
          )}

          {/* Speech Error Banner */}
          {speechError && (
            <div
              style={{
                marginTop: '14px',
                padding: '10px 16px',
                background: '#fef2f2',
                border: '1px solid #fee2e2',
                borderRadius: '8px',
                color: '#b91c1c',
                fontSize: '0.84rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <i className="fa-solid fa-circle-exclamation"></i>
              <span>{speechError}</span>
            </div>
          )}
        </div>

        {/* 5. Evaluation Result Card - Phân tích chi tiết lỗi sai, thiếu từ, từ thừa */}
        {evaluationResult && (
          <div
            style={{
              marginTop: '24px',
              padding: '20px',
              borderRadius: '16px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              animation: 'fadeIn 0.25s ease-in-out',
            }}
          >
            {/* Feedback Alert Notice */}
            {evaluationResult.feedbackNotice && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.88rem',
                  fontWeight: '600',
                  background:
                    evaluationResult.feedbackNotice.type === 'error'
                      ? '#fef2f2'
                      : evaluationResult.feedbackNotice.type === 'warning'
                      ? '#fffbeb'
                      : evaluationResult.feedbackNotice.type === 'success'
                      ? '#ecfdf5'
                      : '#f0f9ff',
                  color:
                    evaluationResult.feedbackNotice.type === 'error'
                      ? '#b91c1c'
                      : evaluationResult.feedbackNotice.type === 'warning'
                      ? '#b45309'
                      : evaluationResult.feedbackNotice.type === 'success'
                      ? '#047857'
                      : '#0369a1',
                  border: `1px solid ${
                    evaluationResult.feedbackNotice.type === 'error'
                      ? '#fecaca'
                      : evaluationResult.feedbackNotice.type === 'warning'
                      ? '#fde68a'
                      : evaluationResult.feedbackNotice.type === 'success'
                      ? '#a7f3d0'
                      : '#bae6fd'
                  }`,
                }}
              >
                <i
                  className={`fa-solid ${
                    evaluationResult.feedbackNotice.type === 'error'
                      ? 'fa-circle-xmark'
                      : evaluationResult.feedbackNotice.type === 'warning'
                      ? 'fa-triangle-exclamation'
                      : evaluationResult.feedbackNotice.type === 'success'
                      ? 'fa-circle-check'
                      : 'fa-circle-info'
                  }`}
                  style={{ fontSize: '1.1rem' }}
                ></i>
                <span style={{ lineHeight: 1.4 }}>{evaluationResult.feedbackNotice.message}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                {/* Score gauge circle */}
                <div
                  style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    background:
                      evaluationResult.score >= 80
                        ? 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)'
                        : evaluationResult.score >= 50
                        ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                        : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    color: 'white',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    fontWeight: '900',
                  }}
                >
                  <span style={{ fontSize: '1.15rem', lineHeight: 1 }}>{evaluationResult.score}%</span>
                  <span style={{ fontSize: '0.58rem', textTransform: 'uppercase', opacity: 0.9 }}>Độ chuẩn</span>
                </div>

                <div>
                  <div style={{ fontWeight: '800', fontSize: '1.05rem', color: '#0f172a' }}>
                    {evaluationResult.score >= 85
                      ? '🌟 Phát âm rất chuẩn xác!'
                      : evaluationResult.score >= 50
                      ? '👍 Khá tốt! Cần chú ý hoàn thiện các từ'
                      : '💪 Cần luyện thêm! Hãy nghe mẫu và đọc lại'}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '2px' }}>
                    Đã đọc đúng: <strong>{evaluationResult.matchedCount}/{evaluationResult.targetCount} từ</strong>
                    {evaluationResult.missingCount > 0 && <span style={{ color: '#dc2626', marginLeft: '6px' }}>(Thiếu {evaluationResult.missingCount} từ)</span>}
                  </div>
                </div>
              </div>

              {/* Retry & Next buttons */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={toggleListening}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: 'white',
                    color: '#334155',
                    fontWeight: '700',
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  <i className="fa-solid fa-rotate-right" style={{ marginRight: '5px' }}></i> Đọc lại
                </button>
                <button
                  onClick={handleNext}
                  style={{
                    padding: '7px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0284c7',
                    color: 'white',
                    fontWeight: '700',
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  Câu tiếp theo <i className="fa-solid fa-arrow-right" style={{ marginLeft: '5px' }}></i>
                </button>
              </div>
            </div>

            {/* Hiển thị gọn các từ học viên đã đọc (nhất là khi có từ đọc thừa không có trong câu mẫu) */}
            {evaluationResult.spokenWordsAnalysis && evaluationResult.spokenWordsAnalysis.length > 0 && (
              <div style={{ background: '#ffffff', padding: '10px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                  Giọng bạn đã đọc:
                </span>
                <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px' }}>
                  {evaluationResult.spokenWordsAnalysis.map((item, idx) => (
                    <span
                      key={idx}
                      style={{
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        background: item.isMatched ? '#ecfdf5' : '#fee2e2',
                        color: item.isMatched ? '#047857' : '#b91c1c',
                        border: `1px solid ${item.isMatched ? '#a7f3d0' : '#fecaca'}`,
                      }}
                    >
                      {item.word} {!item.isMatched && '(không có trong câu)'}
                    </span>
                  ))}
                </span>
                <span style={{ marginLeft: 'auto', fontSize: '0.74rem', color: '#64748b', fontStyle: 'italic' }}>
                  Chi tiết từng từ & IPA đã được tô màu trực tiếp ở khung câu mẫu phía trên ↑
                </span>
              </div>
            )}
          </div>
        )}

        {/* 6. Trợ Lý Gemini AI - Chỉ phân tích sau khi học viên đọc xong và phát hiện có lỗi sai / thiếu từ */}
        {evaluationResult && (isLoadingGemini || geminiIntonation || geminiError) && (
          <div
            style={{
              marginTop: '18px',
              padding: '22px 24px',
              borderRadius: '16px',
              backgroundColor: '#f8fafc',
              border: '1.5px solid #c7d2fe',
              background: 'linear-gradient(180deg, #ffffff 0%, #f5f3ff 100%)',
              boxShadow: '0 4px 20px -2px rgba(99, 102, 241, 0.08)',
              animation: 'fadeIn 0.3s ease-in-out',
            }}
          >
          {/* Header with Google Gemini AI branding */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #db2777 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontSize: '1.15rem',
                  boxShadow: '0 2px 8px rgba(124, 58, 237, 0.35)',
                }}
              >
                <i className="fa-solid fa-wand-magic-sparkles"></i>
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#1e1b4b' }}>
                    Gemini AI Hướng Dẫn Âm Điệu & Ngữ Pháp Phát Âm
                  </h4>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'linear-gradient(135deg, #ede9fe 0%, #fbcfe8 100%)',
                      color: '#6d28d9',
                      border: '1px solid #ddd6fe',
                    }}
                  >
                    Google Gemini AI Engine
                  </span>
                </div>
                <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                  Phân tích cao độ, điểm nhấn từ vựng, nối âm và khẩu hình miệng bản xứ
                </span>
              </div>
            </div>

            {/* Refresh / Re-analyze button */}
            <button
              type="button"
              onClick={() =>
                fetchGeminiIntonation(
                  currentSentence?.sentence,
                  evaluationResult?.spokenText || '',
                  evaluationResult ? evaluationResult.score : 100,
                  evaluationResult?.wordResults || []
                )
              }
              disabled={isLoadingGemini}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #c7d2fe',
                backgroundColor: '#ffffff',
                color: '#4f46e5',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: isLoadingGemini ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <i className={`fa-solid ${isLoadingGemini ? 'fa-spinner fa-spin' : 'fa-arrows-rotate'}`}></i>
              <span>{isLoadingGemini ? 'Đang phân tích...' : 'Phân tích lại'}</span>
            </button>
          </div>

          {/* Content area: Loading, Error, or Gemini Analysis */}
          {isLoadingGemini ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#6366f1' }}>
              <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: '1.8rem', marginBottom: '10px' }}></i>
              <div style={{ fontWeight: '700', fontSize: '0.92rem' }}>
                Gemini AI đang phân tích âm điệu và trọng âm cho câu này...
              </div>
              <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: '4px' }}>
                Đang tính toán trọng âm từ, nối âm (linking sounds) và khẩu hình miệng.
              </div>
            </div>
          ) : geminiIntonation ? (
            <div>
              {/* 1. Overall Comment & Pattern */}
              <div
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e0e7ff',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  marginBottom: '14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span
                      style={{
                        backgroundColor: '#ecfdf5',
                        color: '#059669',
                        fontWeight: '800',
                        fontSize: '0.78rem',
                        padding: '3px 10px',
                        borderRadius: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <i className="fa-solid fa-wave-square"></i>
                      <span>{geminiIntonation.intonation_pattern || 'Falling Tone ↘'}</span>
                    </span>
                    {evaluationResult ? (
                      <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#4f46e5' }}>
                        Điểm âm điệu AI: {geminiIntonation.overall_intonation_score ?? evaluationResult.score}%
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.76rem', fontWeight: '700', color: '#6d28d9', backgroundColor: '#f5f3ff', padding: '2px 8px', borderRadius: '6px' }}>
                        Hướng dẫn âm điệu mẫu trước khi nói
                      </span>
                    )}
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', color: '#1e293b', lineHeight: 1.55 }}>
                  {geminiIntonation.overall_comment_vi}
                </p>
              </div>

              {/* 2. Grid: Trọng âm từ & Nối âm / Ngắt nghỉ */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px', marginBottom: '14px' }}>
                {/* Trọng âm & Nhịp điệu (Stress & Rhythm) */}
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e0e7ff', borderRadius: '12px', padding: '14px 16px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#4f46e5', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-bolt"></i>
                    <span>Trọng âm từ & Nhấn câu (Stress)</span>
                  </div>
                  {Array.isArray(geminiIntonation.stress_and_rhythm) && geminiIntonation.stress_and_rhythm.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {geminiIntonation.stress_and_rhythm.map((item, idx) => (
                        <div key={idx} style={{ padding: '8px 10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #f1f5f9' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '3px' }}>
                            <strong
                              onClick={() => handleSpeakWord(item.word)}
                              style={{ color: '#0f172a', fontSize: '0.9rem', cursor: 'pointer' }}
                              title="Bấm để nghe phát âm từ này"
                            >
                              {item.word}
                            </strong>
                            <span style={{ fontSize: '0.72rem', color: '#0284c7', backgroundColor: '#e0f2fe', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>
                              {item.stress}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                            {item.guidance_vi}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#475569' }}>
                      Nhấn mạnh vào các từ khóa mang thông tin chính (Content Words) và lướt nhẹ các trợ từ.
                    </p>
                  )}
                </div>

                {/* Nối âm & Ngắt nghỉ (Linking & Pausing) */}
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e0e7ff', borderRadius: '12px', padding: '14px 16px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#db2777', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-link"></i>
                    <span>Nối âm & Ngắt nghỉ (Linking & Pause)</span>
                  </div>
                  <div style={{ padding: '10px', backgroundColor: '#fdf2f8', borderRadius: '8px', border: '1px solid #fce7f3', marginBottom: '10px' }}>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#9d174d', lineHeight: 1.5 }}>
                      {geminiIntonation.linking_and_pausing || 'Đọc liền mạch cụm từ, nối phụ âm cuối từ trước với nguyên âm từ sau.'}
                    </p>
                  </div>

                  {/* Khẩu hình & Uốn lưỡi */}
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#059669', textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-head-side-cough"></i>
                    <span>Khẩu hình miệng & Vị trí lưỡi</span>
                  </div>
                  <div style={{ padding: '10px', backgroundColor: '#ecfdf5', borderRadius: '8px', border: '1px solid #d1fae5' }}>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#065f46', lineHeight: 1.5 }}>
                      {geminiIntonation.mouth_and_tongue_tips || 'Mở rộng khẩu hình vừa phải và uốn nhẹ đầu lưỡi chạm chân răng trên.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 3. Lời khuyên luyện tập tiếp theo */}
              {geminiIntonation.suggested_practice_vi && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    color: '#1e40af',
                  }}
                >
                  <i className="fa-solid fa-bullseye" style={{ fontSize: '1rem', color: '#2563eb' }}></i>
                  <span>
                    <strong>Mục tiêu luyện đọc tiếp theo:</strong> {geminiIntonation.suggested_practice_vi}
                  </span>
                </div>
              )}
            </div>
          ) : geminiError ? (
            <div style={{ textAlign: 'center', padding: '14px', color: '#b91c1c', backgroundColor: '#fef2f2', borderRadius: '10px', border: '1px solid #fecaca', fontSize: '0.84rem' }}>
              <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '6px' }}></i>
              {geminiError}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '14px', color: '#64748b', fontSize: '0.85rem' }}>
              Bấm nút "Phân tích lại" phía trên để Gemini AI phân tích lỗi phát âm cho câu này.
            </div>
          )}
          </div>
        )}

        {/* Footer Navigation Buttons */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid #f1f5f9',
            paddingTop: '18px',
            marginTop: '20px',
          }}
        >
          <button
            onClick={handlePrev}
            style={{
              background: 'none',
              border: '1px solid #cbd5e1',
              padding: '7px 16px',
              borderRadius: '8px',
              color: '#475569',
              fontWeight: '600',
              fontSize: '0.84rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <i className="fa-solid fa-arrow-left"></i> Câu trước
          </button>

          <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
            Nhấn "Câu tiếp theo" để luyện tập câu kế tiếp
          </span>

          <button
            onClick={handleNext}
            style={{
              background: '#0284c7',
              border: 'none',
              padding: '7px 18px',
              borderRadius: '8px',
              color: 'white',
              fontWeight: '700',
              fontSize: '0.84rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            Câu tiếp theo <i className="fa-solid fa-arrow-right"></i>
          </button>
        </div>
      </div>
    </div>
  );
}
