import React, { useState, useEffect, useRef } from 'react';
import { assessmentAPI } from '../../../services/api';
import logoImg from '../../../assets/Logo_TL_English.png';

// Web Audio API Sound Generator (Không phụ thuộc file ngoài, không lo lỗi 404)
const playChime = (type = 'correct') => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (type === 'correct') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1); // E5
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.2); // G5
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } else if (type === 'wrong') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      osc.frequency.setValueAtTime(180, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } else if (type === 'pop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    }
  } catch (e) {}
};

export default function WordScrambleGameModal({
  isOpen,
  onClose,
  quiz,
  lessonTitle = 'Bài học',
  onComplete,
}) {
  const MAX_HEARTS = 3;
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedWords, setSelectedWords] = useState([]);
  const [availableWords, setAvailableWords] = useState([]);
  const [status, setStatus] = useState('answering'); // 'answering' | 'correct' | 'wrong'
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [wrongQueue, setWrongQueue] = useState([]);
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [isOutOfHearts, setIsOutOfHearts] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Trạng thái Kéo & Thả (Drag & Drop cho cả Chuột trên PC và Cảm ứng trên Mobile)
  const [draggingState, setDraggingState] = useState(null); // { source: 'selected' | 'available', id, text, index }
  const [dragOverSlot, setDragOverSlot] = useState(null); // { index: number, position: 'before' | 'after' } | { zone: 'selected-end' | 'available' }
  const [touchGhost, setTouchGhost] = useState(null); // { text, x, y }
  const touchDragRef = useRef({
    active: false,
    started: false,
    startX: 0,
    startY: 0,
    item: null,
  });
  const suppressNextClickRef = useRef(false);

  // Tải chi tiết bài tập ghép thẻ
  useEffect(() => {
    if (!isOpen || !quiz) {
      setQuestions([]);
      setCurrentIndex(0);
      setSelectedWords([]);
      setAvailableWords([]);
      setStatus('answering');
      setScore(0);
      setHearts(MAX_HEARTS);
      setWrongQueue([]);
      setIsReviewMode(false);
      setReviewIndex(0);
      setIsOutOfHearts(false);
      setIsFinished(false);
      setIsLoading(false);
      return;
    }

    const loadQuizData = async () => {
      setIsLoading(true);
      setErrorMsg('');
      setHearts(MAX_HEARTS);
      setWrongQueue([]);
      setIsReviewMode(false);
      setReviewIndex(0);
      setIsOutOfHearts(false);
      setIsFinished(false);
      try {
        const detailRes = await assessmentAPI.getQuizDetail(quiz.id);
        const data = detailRes.data?.data || detailRes.data;
        const rawQuestions = data?.questions || [];

        if (rawQuestions.length === 0) {
          setErrorMsg('Thử thách ghép thẻ này chưa có câu hỏi nào.');
          setIsLoading(false);
          return;
        }

        const parsed = rawQuestions.map((q) => {
          // Lưu ý: Đối với học viên, backend serializer ẩn cờ is_correct để chống gian lận.
          // Do đó options của học viên chỉ có { id, content, order_index }.
          // Ta nhận diện: option có order_index === 1 (hoặc is_correct) là câu tiếng Anh chuẩn, option 2 là từ gây nhiễu.
          const opt1 = (q.options || []).find((o) => o.is_correct || o.order_index === 1) || (q.options || [])[0];
          const opt2 = (q.options || []).find((o) => (!o.is_correct && o.order_index !== 1) || o.order_index === 2) || (q.options || [])[1];

          let targetSentence = '';
          if (opt1?.content) {
            targetSentence = opt1.content.trim();
          }

          // Tách câu tiếng Anh chuẩn thành các thẻ từ đơn lẻ
          const cleanTarget = targetSentence.replace(/[.!?;]/g, '').trim();
          const correctWords = cleanTarget
            .split(/\s+/)
            .map((w) => w.trim())
            .filter((w) => w.length > 0);

          // Bóc tách từ gây nhiễu thành các từ đơn (chưa có trong correctWords)
          let distractorWords = [];
          if (opt2?.content && opt2 !== opt1) {
            const rawDistractorWords = opt2.content
              .replace(/[.!?;]/g, '')
              .split(/[,;\s]+/)
              .map((w) => w.trim())
              .filter((w) => w.length > 0);

            const normalizedCorrectWords = correctWords.map((w) => w.toLowerCase());
            distractorWords = rawDistractorWords.filter(
              (w) => !normalizedCorrectWords.includes(w.toLowerCase())
            );
            distractorWords = Array.from(new Set(distractorWords)).slice(0, 3);
          }

          // Chuẩn hóa gợi ý đề bài, tránh các chuỗi thô của AI
          let cleanPrompt = q.content || 'Sắp xếp các thẻ từ để tạo thành câu hoàn chỉnh:';
          if (cleanPrompt.toLowerCase().includes('rearrange') || cleanPrompt.toLowerCase().includes('apple / an')) {
            cleanPrompt = 'Sắp xếp các thẻ từ để tạo thành câu hoàn chỉnh đúng ngữ pháp:';
          }

          // Fallback nếu câu tiếng Anh chuẩn bị rỗng
          if (correctWords.length === 0 && q.content) {
            const fallbackWords = q.content.replace(/[.!?;]/g, '').split(/\s+/).filter((w) => w.length > 0);
            return {
              id: q.id,
              prompt: cleanPrompt,
              targetSentence: q.content,
              correctWords: fallbackWords,
              allWords: fallbackWords,
              explanation: q.explanation || '',
            };
          }

          return {
            id: q.id,
            prompt: cleanPrompt,
            targetSentence: targetSentence,
            correctWords: correctWords,
            allWords: [...correctWords, ...distractorWords],
            explanation: q.explanation || '',
          };
        });

        setQuestions(parsed);
        setCurrentIndex(0);
        setupQuestion(parsed[0]);
      } catch (err) {
        console.warn('Error loading scramble quiz detail:', err);
        setErrorMsg('Không thể tải dữ liệu thử thách ghép thẻ.');
      } finally {
        setIsLoading(false);
      }
    };

    loadQuizData();
  }, [isOpen, quiz]);

  // Thiết lập câu hỏi hiện tại: xáo trộn các thẻ từ
  const setupQuestion = (qObj) => {
    if (!qObj) return;
    setSelectedWords([]);
    setStatus('answering');

    // Gán ID duy nhất cho mỗi thẻ từ để hỗ trợ các từ trùng lặp
    const chips = qObj.allWords.map((word, idx) => ({
      id: `${word}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
      text: word,
    }));

    // Xáo trộn ngẫu nhiên (Fisher-Yates Shuffle)
    const shuffled = [...chips];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    setAvailableWords(shuffled);
  };

  // Phát âm câu tiếng Anh hoàn chỉnh (TTS)
  const handleSpeak = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const clean = text.replace(/[*_#`]/g, '');
      const utt = new SpeechSynthesisUtterance(clean);
      utt.lang = 'en-US';
      utt.rate = 0.9;
      window.speechSynthesis.speak(utt);
    }
  };

  // Chọn 1 thẻ từ ở dưới bay lên khu vực đáp án
  const handleSelectWord = (wordObj) => {
    if (status !== 'answering') return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    playChime('pop');
    setAvailableWords((prev) => prev.filter((w) => w.id !== wordObj.id));
    setSelectedWords((prev) => [...prev, wordObj]);
  };

  // Bấm vào 1 thẻ ở khu vực đáp án để trả ngược lại xuống dưới
  const handleDeselectWord = (wordObj) => {
    if (status !== 'answering') return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    playChime('pop');
    setSelectedWords((prev) => prev.filter((w) => w.id !== wordObj.id));
    setAvailableWords((prev) => [...prev, wordObj]);
  };

  // Thực thi sắp xếp / di chuyển thẻ từ sau khi thả (dùng chung cho Mouse DnD và Touch Drag)
  const applyDropMove = (dragItem, targetSlot) => {
    if (!dragItem || !targetSlot || status !== 'answering') return;

    // Trường hợp 1: Kéo từ vùng đáp án trả về Kho thẻ từ
    if (targetSlot.zone === 'available') {
      if (dragItem.source === 'selected') {
        playChime('pop');
        const moved = selectedWords.find((w) => w.id === dragItem.id);
        if (moved) {
          setSelectedWords((prev) => prev.filter((w) => w.id !== dragItem.id));
          setAvailableWords((prev) => (prev.some((w) => w.id === moved.id) ? prev : [...prev, moved]));
        }
      }
      return;
    }

    // Trường hợp 2: Kéo thả vào cuối vùng đáp án
    if (targetSlot.zone === 'selected-end') {
      if (dragItem.source === 'selected') {
        setSelectedWords((prev) => {
          const fromIdx = prev.findIndex((w) => w.id === dragItem.id);
          if (fromIdx === -1 || fromIdx === prev.length - 1) return prev;
          const next = [...prev];
          const [moved] = next.splice(fromIdx, 1);
          next.push(moved);
          return next;
        });
        playChime('pop');
      } else if (dragItem.source === 'available') {
        const moved = availableWords.find((w) => w.id === dragItem.id);
        if (moved) {
          setAvailableWords((prev) => prev.filter((w) => w.id !== dragItem.id));
          setSelectedWords((prev) => [...prev, moved]);
          playChime('pop');
        }
      }
      return;
    }

    // Trường hợp 3: Thả vào trước hoặc sau 1 thẻ từ cụ thể trong câu đáp án
    if (typeof targetSlot.index === 'number') {
      const insertBaseIdx = targetSlot.position === 'after' ? targetSlot.index + 1 : targetSlot.index;

      if (dragItem.source === 'selected') {
        setSelectedWords((prev) => {
          const fromIdx = prev.findIndex((w) => w.id === dragItem.id);
          if (fromIdx === -1) return prev;
          let targetIdx = insertBaseIdx;
          if (fromIdx < targetIdx) {
            targetIdx -= 1;
          }
          if (fromIdx === targetIdx) return prev;
          const next = [...prev];
          const [moved] = next.splice(fromIdx, 1);
          next.splice(Math.max(0, Math.min(next.length, targetIdx)), 0, moved);
          return next;
        });
        playChime('pop');
      } else if (dragItem.source === 'available') {
        const moved = availableWords.find((w) => w.id === dragItem.id);
        if (moved) {
          setAvailableWords((prev) => prev.filter((w) => w.id !== dragItem.id));
          setSelectedWords((prev) => {
            const next = [...prev];
            next.splice(Math.max(0, Math.min(next.length, insertBaseIdx)), 0, moved);
            return next;
          });
          playChime('pop');
        }
      }
    }
  };

  const resetDragVisuals = () => {
    setDraggingState(null);
    setDragOverSlot(null);
    setTouchGhost(null);
  };

  // Desktop HTML5 Drag & Drop Handlers
  const handleDragStartChip = (e, source, wordObj, index) => {
    if (status !== 'answering') {
      e.preventDefault();
      return;
    }
    const payload = { source, id: wordObj.id, text: wordObj.text, index };
    setDraggingState(payload);
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', wordObj.id);
    } catch (err) {}
  };

  const handleDragOverSelectedChip = (e, idx) => {
    if (!draggingState || status !== 'answering') return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    setDragOverSlot((prev) => {
      if (prev && prev.index === idx && prev.position === position) return prev;
      return { index: idx, position };
    });
  };

  const handleDropOnSelectedChip = (e, idx) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggingState) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    applyDropMove(draggingState, { index: idx, position });
    resetDragVisuals();
  };

  const handleDragOverSelectedZone = (e) => {
    if (!draggingState || status !== 'answering') return;
    e.preventDefault();
    setDragOverSlot((prev) => (prev?.zone === 'selected-end' ? prev : { zone: 'selected-end' }));
  };

  const handleDropOnSelectedZone = (e) => {
    e.preventDefault();
    if (!draggingState) return;
    applyDropMove(draggingState, dragOverSlot || { zone: 'selected-end' });
    resetDragVisuals();
  };

  const handleDragOverAvailableZone = (e) => {
    if (!draggingState || draggingState.source !== 'selected' || status !== 'answering') return;
    e.preventDefault();
    setDragOverSlot((prev) => (prev?.zone === 'available' ? prev : { zone: 'available' }));
  };

  const handleDropOnAvailableZone = (e) => {
    e.preventDefault();
    if (!draggingState) return;
    applyDropMove(draggingState, { zone: 'available' });
    resetDragVisuals();
  };

  // Mobile Touch Drag Handlers (cho phép nhấn giữ & kéo thả mượt trên điện thoại)
  const handleChipTouchStart = (e, source, wordObj, index) => {
    if (status !== 'answering' || e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchDragRef.current = {
      active: true,
      started: false,
      startX: touch.clientX,
      startY: touch.clientY,
      item: { source, id: wordObj.id, text: wordObj.text, index },
    };
  };

  const handleChipTouchMove = (e) => {
    const td = touchDragRef.current;
    if (!td.active || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - td.startX;
    const dy = touch.clientY - td.startY;

    if (!td.started) {
      if (Math.hypot(dx, dy) < 8) return;
      td.started = true;
      suppressNextClickRef.current = true;
      setDraggingState(td.item);
    }

    if (e.cancelable) e.preventDefault();
    setTouchGhost({ text: td.item.text, x: touch.clientX, y: touch.clientY });

    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    if (!el) return;

    const chipEl = el.closest('[data-selected-word-index]');
    if (chipEl) {
      const idx = Number(chipEl.getAttribute('data-selected-word-index'));
      const rect = chipEl.getBoundingClientRect();
      const position = touch.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
      setDragOverSlot({ index: idx, position });
      return;
    }

    if (el.closest('[data-drop-zone="selected"]')) {
      setDragOverSlot({ zone: 'selected-end' });
      return;
    }

    if (el.closest('[data-drop-zone="available"]') && td.item.source === 'selected') {
      setDragOverSlot({ zone: 'available' });
      return;
    }

    setDragOverSlot(null);
  };

  const handleChipTouchEnd = () => {
    const td = touchDragRef.current;
    if (td.active && td.started && td.item && dragOverSlot) {
      applyDropMove(td.item, dragOverSlot);
    }
    touchDragRef.current = { active: false, started: false, startX: 0, startY: 0, item: null };
    resetDragVisuals();
    setTimeout(() => {
      suppressNextClickRef.current = false;
    }, 80);
  };

  // Chuẩn hóa chuỗi để so sánh (bỏ dấu chấm câu, khoảng trắng thừa, viết thường)
  const normalizeSentence = (str) => {
    return (str || '')
      .toLowerCase()
      .replace(/[.,!?;:'"()]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  // Kiểm tra đáp án
  const handleCheck = () => {
    if (selectedWords.length === 0 || !currentQ) return;

    const studentSentence = selectedWords.map((w) => w.text).join(' ');
    const isMatch = normalizeSentence(studentSentence) === normalizeSentence(currentQ.targetSentence);

    if (isMatch) {
      playChime('correct');
      setStatus('correct');
      if (!isReviewMode) {
        setScore((prev) => prev + 1);
      }
      // Tự động phát âm câu đúng để học viên nghe ngữ điệu chuẩn
      handleSpeak(currentQ.targetSentence);
    } else {
      playChime('wrong');
      setStatus('wrong');
      // Trừ 1 tim
      setHearts((prev) => Math.max(0, prev - 1));

      // Thêm câu này vào hàng đợi ôn lại nếu chưa có
      if (!isReviewMode) {
        setWrongQueue((prev) => {
          if (prev.some((item) => item.id === currentQ.id)) return prev;
          return [...prev, currentQ];
        });
      }
    }
  };

  // Chuyển sang câu tiếp theo
  const handleNext = () => {
    // Nếu vừa trả lời sai và đã hết tim (hearts === 0)
    if (status === 'wrong' && hearts <= 0) {
      setIsOutOfHearts(true);
      return;
    }

    if (!isReviewMode) {
      // Vòng làm bài ban đầu
      if (currentIndex + 1 < questions.length) {
        const nextIdx = currentIndex + 1;
        setCurrentIndex(nextIdx);
        setupQuestion(questions[nextIdx]);
      } else {
        // Đã hoàn thành hết danh sách câu hỏi ban đầu
        if (wrongQueue.length > 0) {
          // Bắt đầu vòng ôn lại các câu đã làm sai
          setIsReviewMode(true);
          setReviewIndex(0);
          setupQuestion(wrongQueue[0]);
        } else {
          setIsFinished(true);
          if (onComplete) onComplete(score);
        }
      }
    } else {
      // Vòng ôn lại các câu sai
      if (status === 'correct') {
        // Giải đúng câu sai này -> loại bỏ khỏi hàng đợi
        const updatedQueue = wrongQueue.filter((_, idx) => idx !== reviewIndex);
        setWrongQueue(updatedQueue);

        if (updatedQueue.length === 0) {
          // Đã hoàn thành toàn bộ các câu sai!
          setIsFinished(true);
          if (onComplete) onComplete(score);
          return;
        }

        const nextRevIdx = reviewIndex >= updatedQueue.length ? 0 : reviewIndex;
        setReviewIndex(nextRevIdx);
        setupQuestion(updatedQueue[nextRevIdx]);
      } else {
        // Vẫn sai -> tiếp tục chuyển sang câu sai kế tiếp
        const nextRevIdx = (reviewIndex + 1) % wrongQueue.length;
        setReviewIndex(nextRevIdx);
        setupQuestion(wrongQueue[nextRevIdx]);
      }
    }
  };

  if (!isOpen) return null;

  const currentQ = isReviewMode ? wrongQueue[reviewIndex] : questions[currentIndex];
  const totalQuestions = questions.length || 1;
  const progressPercent = isReviewMode
    ? Math.round((1 - wrongQueue.length / totalQuestions) * 100)
    : Math.round(((currentIndex + (status !== 'answering' ? 1 : 0)) / totalQuestions) * 100);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.8)',
        zIndex: 1300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          maxWidth: '720px',
          width: '100%',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          overflow: 'hidden',
        }}
      >
        {/* Top Header: TL-English Branded Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#ffffff',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src={logoImg} alt="TL-ENGLISH" style={{ height: '34px', objectFit: 'contain' }} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.86rem', fontWeight: '900', color: '#0f172a', letterSpacing: '0.3px' }}>
                TL-ENGLISH · THỬ THÁCH SẮP XẾP THẺ TỪ
              </span>
              <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                {lessonTitle}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 12px',
                backgroundColor: hearts > 0 ? '#fff1f2' : '#f1f5f9',
                borderRadius: '20px',
                border: hearts > 0 ? '1px solid #fecdd3' : '1px solid #e2e8f0',
              }}
              title={`Số tim còn lại: ${hearts}/${MAX_HEARTS}`}
            >
              {Array.from({ length: MAX_HEARTS }).map((_, i) => (
                <i
                  key={i}
                  className="fa-solid fa-heart"
                  style={{
                    color: i < hearts ? '#ef4444' : '#cbd5e1',
                    fontSize: '1rem',
                    transition: 'all 0.2s ease',
                  }}
                ></i>
              ))}
              <span style={{ fontSize: '0.84rem', fontWeight: '800', color: hearts > 0 ? '#e11d48' : '#94a3b8', marginLeft: '3px' }}>
                {hearts}/{MAX_HEARTS}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f1f5f9',
                border: 'none',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                fontSize: '1rem',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title="Đóng thử thách"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>

        {/* Brand Progress Bar */}
        <div style={{ height: '6px', width: '100%', backgroundColor: '#e2e8f0' }}>
          <div
            style={{
              height: '100%',
              width: `${progressPercent}%`,
              backgroundColor: isReviewMode ? '#f97316' : '#0284c7',
              transition: 'width 0.3s ease',
            }}
          />
        </div>

        {/* Game Main Body */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#64748b' }}>
              <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: '2rem', color: '#0284c7' }}></i>
              <p style={{ marginTop: '12px', fontWeight: '700' }}>Đang tải bài tập sắp xếp thẻ từ TL-English...</p>
            </div>
          ) : errorMsg ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#dc2626' }}>
              <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '2.5rem', marginBottom: '12px' }}></i>
              <p style={{ fontWeight: '700' }}>{errorMsg}</p>
              <button type="button" className="btn-outline" onClick={onClose} style={{ marginTop: '10px' }}>
                Quay lại bài học
              </button>
            </div>
          ) : isOutOfHearts ? (
            /* Out of Hearts / Game Over Screen */
            <div style={{ textAlign: 'center', padding: '40px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  width: '90px',
                  height: '90px',
                  borderRadius: '50%',
                  backgroundColor: '#fee2e2',
                  border: '4px solid #f87171',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '2.8rem',
                  color: '#ef4444',
                  boxShadow: '0 10px 25px rgba(239, 68, 68, 0.25)',
                }}
              >
                💔
              </div>

              <h3 style={{ fontSize: '1.4rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>
                Bạn Đã Hết Tim!
              </h3>

              <p style={{ fontSize: '0.92rem', color: '#475569', margin: 0, maxWidth: '440px', lineHeight: '1.6' }}>
                Đừng nản lòng nhé! Bạn có thể xem lại video bài giảng để củng cố ngữ pháp, hoặc nhấn nút bên dưới để hồi phục tim và làm lại từ đầu.
              </p>

              <div style={{ display: 'flex', gap: '12px', marginTop: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={onClose}
                  style={{
                    padding: '12px 24px',
                    fontSize: '0.95rem',
                    fontWeight: '700',
                    borderRadius: '12px',
                  }}
                >
                  <i className="fa-solid fa-book-open" style={{ marginRight: '6px' }}></i>
                  Ôn lại bài giảng
                </button>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setHearts(MAX_HEARTS);
                    setIsOutOfHearts(false);
                    setStatus('answering');
                    setCurrentIndex(0);
                    setIsReviewMode(false);
                    setWrongQueue([]);
                    setScore(0);
                    if (questions.length > 0) {
                      setupQuestion(questions[0]);
                    }
                  }}
                  style={{
                    backgroundColor: '#0284c7',
                    borderColor: '#0284c7',
                    padding: '12px 28px',
                    fontSize: '0.95rem',
                    fontWeight: '800',
                    borderRadius: '12px',
                    boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                  }}
                >
                  <i className="fa-solid fa-heart" style={{ marginRight: '6px', color: '#ffffff' }}></i>
                  Hồi phục 3 tim & Thử lại
                </button>
              </div>
            </div>
          ) : isFinished ? (
            /* Celebration Screen */
            <div style={{ textAlign: 'center', padding: '40px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  width: '90px',
                  height: '90px',
                  borderRadius: '50%',
                  backgroundColor: '#fef08a',
                  border: '4px solid #facc15',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '3rem',
                  color: '#ca8a04',
                  boxShadow: '0 10px 25px rgba(234, 179, 8, 0.4)',
                }}
              >
                🏆
              </div>

              <h3 style={{ fontSize: '1.4rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>
                Xuất Sắc! Hoàn Thành Thử Thách!
              </h3>

              <p style={{ fontSize: '0.92rem', color: '#475569', margin: 0, maxWidth: '420px', lineHeight: '1.5' }}>
                Bạn đã hoàn thành toàn bộ câu ghép thẻ cho bài học <strong>"{lessonTitle}"</strong>. Bạn đạt <strong>{score}/{questions.length}</strong> câu chính xác!
              </p>

              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <div style={{ padding: '12px 20px', borderRadius: '12px', backgroundColor: '#f0fdf4', border: '2px solid #86efac', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#15803d', display: 'block' }}>KINH NGHIỆM</span>
                  <span style={{ fontSize: '1.2rem', fontWeight: '900', color: '#16a34a' }}>+20 XP</span>
                </div>
                <div style={{ padding: '12px 20px', borderRadius: '12px', backgroundColor: '#eff6ff', border: '2px solid #93c5fd', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#1d4ed8', display: 'block' }}>ĐỘ CHÍNH XÁC</span>
                  <span style={{ fontSize: '1.2rem', fontWeight: '900', color: '#2563eb' }}>{Math.round((score / questions.length) * 100)}%</span>
                </div>
              </div>

              <button
                type="button"
                className="btn-primary"
                onClick={onClose}
                style={{
                  backgroundColor: '#22c55e',
                  borderColor: '#22c55e',
                  padding: '12px 32px',
                  fontSize: '1rem',
                  fontWeight: '800',
                  borderRadius: '12px',
                  marginTop: '12px',
                  boxShadow: '0 4px 0 #15803d',
                }}
              >
                Tiếp tục học bài giảng
              </button>
            </div>
          ) : currentQ ? (
            /* Active Question Screen */
            <>
              {/* Question Prompt */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: '800', color: isReviewMode ? '#c2410c' : '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    {isReviewMode
                      ? `🔄 Ôn tập câu sai (${reviewIndex + 1}/${wrongQueue.length}) • Hãy sắp xếp lại thật chuẩn:`
                      : `Câu ${currentIndex + 1} / ${questions.length} • Sắp xếp các thẻ từ thành câu đúng:`}
                  </span>
                  {isReviewMode && (
                    <span style={{ fontSize: '0.7rem', fontWeight: '800', backgroundColor: '#ffedd5', color: '#c2410c', padding: '2px 8px', borderRadius: '4px' }}>
                      Cơ hội gỡ điểm
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => handleSpeak(currentQ.targetSentence)}
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '50%',
                      backgroundColor: '#e0f2fe',
                      color: '#0284c7',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.1rem',
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                    title="Nghe phát âm chuẩn bản xứ"
                  >
                    <i className="fa-solid fa-volume-high"></i>
                  </button>

                  <h4 style={{ fontSize: '1.15rem', fontWeight: '800', color: '#1e293b', margin: 0, lineHeight: '1.4' }}>
                    "{currentQ.prompt}"
                  </h4>
                </div>
              </div>

              {/* Dropzone: Vùng trả lời (Nơi các thẻ từ được ghép & kéo thả sắp xếp vị trí) */}
              <div>
                {selectedWords.length > 0 && status === 'answering' && (
                  <div
                    style={{
                      fontSize: '0.73rem',
                      fontWeight: '600',
                      color: '#0369a1',
                      marginBottom: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-arrows-left-right"></i>
                    <span>Giữ và kéo thẻ từ để đổi vị trí trong câu, hoặc bấm vào thẻ để trả về kho từ.</span>
                  </div>
                )}
                <div
                  data-drop-zone="selected"
                  onDragOver={handleDragOverSelectedZone}
                  onDrop={handleDropOnSelectedZone}
                  style={{
                    minHeight: '84px',
                    padding: '14px',
                    borderRadius: '12px',
                    border:
                      dragOverSlot?.zone === 'selected-end' || typeof dragOverSlot?.index === 'number'
                        ? '2px dashed #0284c7'
                        : '2px dashed #cbd5e1',
                    backgroundColor:
                      dragOverSlot?.zone === 'selected-end' || typeof dragOverSlot?.index === 'number'
                        ? '#f0f9ff'
                        : '#f8fafc',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    alignContent: 'flex-start',
                    transition: 'border-color 0.15s ease, background-color 0.15s ease',
                  }}
                >
                  {selectedWords.length === 0 ? (
                    <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic', margin: 'auto' }}>
                      Nhấn hoặc kéo các thẻ từ bên dưới lên đây theo thứ tự đúng để ghép câu...
                    </span>
                  ) : (
                    selectedWords.map((wordObj, idx) => {
                      const isBeingDragged = draggingState?.source === 'selected' && draggingState?.id === wordObj.id;
                      const showInsertBefore = dragOverSlot?.index === idx && dragOverSlot?.position === 'before' && !isBeingDragged;
                      const showInsertAfter = dragOverSlot?.index === idx && dragOverSlot?.position === 'after' && !isBeingDragged;

                      return (
                        <div
                          key={wordObj.id}
                          data-selected-word-index={idx}
                          onDragOver={(e) => handleDragOverSelectedChip(e, idx)}
                          onDrop={(e) => handleDropOnSelectedChip(e, idx)}
                          style={{
                            position: 'relative',
                            display: 'inline-flex',
                            alignItems: 'center',
                            paddingLeft: showInsertBefore ? '10px' : '0px',
                            paddingRight: showInsertAfter ? '10px' : '0px',
                            transition: 'padding 0.12s ease',
                          }}
                        >
                          {showInsertBefore && (
                            <span
                              style={{
                                position: 'absolute',
                                left: '2px',
                                top: '4px',
                                bottom: '4px',
                                width: '4px',
                                borderRadius: '4px',
                                backgroundColor: '#0284c7',
                              }}
                            />
                          )}
                          <button
                            type="button"
                            draggable={status === 'answering'}
                            onDragStart={(e) => handleDragStartChip(e, 'selected', wordObj, idx)}
                            onDragEnd={resetDragVisuals}
                            onTouchStart={(e) => handleChipTouchStart(e, 'selected', wordObj, idx)}
                            onTouchMove={handleChipTouchMove}
                            onTouchEnd={handleChipTouchEnd}
                            onClick={() => handleDeselectWord(wordObj)}
                            disabled={status !== 'answering'}
                            style={{
                              padding: '8px 15px',
                              backgroundColor: isBeingDragged ? '#e0f2fe' : '#ffffff',
                              border: isBeingDragged ? '2px dashed #0284c7' : '2px solid #0284c7',
                              borderBottom: isBeingDragged ? '2px dashed #0284c7' : '4px solid #0369a1',
                              borderRadius: '10px',
                              fontSize: '0.95rem',
                              fontWeight: '800',
                              color: '#0369a1',
                              cursor: status === 'answering' ? (isBeingDragged ? 'grabbing' : 'grab') : 'default',
                              boxShadow: isBeingDragged ? 'none' : '0 2px 4px rgba(0,0,0,0.06)',
                              opacity: isBeingDragged ? 0.45 : 1,
                              userSelect: 'none',
                              WebkitUserSelect: 'none',
                              touchAction: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              transition: 'transform 0.12s ease, opacity 0.12s ease',
                            }}
                            title="Giữ để kéo đổi vị trí trong câu • Bấm để trả lại kho từ"
                          >
                            {wordObj.text}
                          </button>
                          {showInsertAfter && (
                            <span
                              style={{
                                position: 'absolute',
                                right: '2px',
                                top: '4px',
                                bottom: '4px',
                                width: '4px',
                                borderRadius: '4px',
                                backgroundColor: '#0284c7',
                              }}
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Word Bank: Các thẻ từ xáo trộn bên dưới */}
              <div
                data-drop-zone="available"
                onDragOver={handleDragOverAvailableZone}
                onDrop={handleDropOnAvailableZone}
                style={{
                  marginTop: '10px',
                  padding: dragOverSlot?.zone === 'available' ? '10px' : '0px',
                  borderRadius: '12px',
                  border: dragOverSlot?.zone === 'available' ? '2px dashed #94a3b8' : '2px dashed transparent',
                  backgroundColor: dragOverSlot?.zone === 'available' ? '#f1f5f9' : 'transparent',
                  transition: 'all 0.15s ease',
                }}
              >
                <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '8px' }}>
                  Kho thẻ từ vựng (Nhấn hoặc kéo lên câu):
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', minHeight: '60px' }}>
                  {availableWords.map((wordObj, idx) => {
                    const isBeingDragged = draggingState?.source === 'available' && draggingState?.id === wordObj.id;
                    return (
                      <button
                        key={wordObj.id}
                        type="button"
                        draggable={status === 'answering'}
                        onDragStart={(e) => handleDragStartChip(e, 'available', wordObj, idx)}
                        onDragEnd={resetDragVisuals}
                        onTouchStart={(e) => handleChipTouchStart(e, 'available', wordObj, idx)}
                        onTouchMove={handleChipTouchMove}
                        onTouchEnd={handleChipTouchEnd}
                        onClick={() => handleSelectWord(wordObj)}
                        disabled={status !== 'answering'}
                        style={{
                          padding: '10px 18px',
                          backgroundColor: '#ffffff',
                          border: '2px solid #e2e8f0',
                          borderBottom: '4px solid #cbd5e1',
                          borderRadius: '12px',
                          fontSize: '0.95rem',
                          fontWeight: '800',
                          color: '#334155',
                          cursor: status === 'answering' ? (isBeingDragged ? 'grabbing' : 'grab') : 'default',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.06)',
                          opacity: isBeingDragged ? 0.45 : 1,
                          userSelect: 'none',
                          WebkitUserSelect: 'none',
                          touchAction: 'none',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {wordObj.text}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Thẻ từ bay theo ngón tay khi kéo trên Mobile */}
              {touchGhost && (
                <div
                  style={{
                    position: 'fixed',
                    left: `${touchGhost.x}px`,
                    top: `${touchGhost.y - 24}px`,
                    transform: 'translate(-50%, -50%) scale(1.06)',
                    zIndex: 99999,
                    pointerEvents: 'none',
                    padding: '8px 16px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    borderRadius: '10px',
                    fontSize: '0.95rem',
                    fontWeight: '800',
                    boxShadow: '0 10px 24px rgba(2, 132, 199, 0.4)',
                  }}
                >
                  {touchGhost.text}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer: Result Banner & Actions */}
        {!isFinished && !isLoading && !errorMsg && !isOutOfHearts && (
          <div
            style={{
              padding: '16px 24px',
              borderTop: '2px solid',
              borderColor: status === 'correct' ? '#86efac' : status === 'wrong' ? '#fca5a5' : '#e2e8f0',
              backgroundColor: status === 'correct' ? '#dcfce7' : status === 'wrong' ? '#fee2e2' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              transition: 'all 0.25s ease',
            }}
          >
            {/* Status Feedback Message */}
            <div style={{ flex: 1, paddingRight: '16px' }}>
              {status === 'correct' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#22c55e', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>
                    <i className="fa-solid fa-check"></i>
                  </div>
                  <div>
                    <strong style={{ fontSize: '1rem', color: '#15803d', display: 'block' }}>Chính xác! Tuyệt vời!</strong>
                    {currentQ?.explanation && (
                      <span style={{ fontSize: '0.78rem', color: '#166534' }}>{currentQ.explanation}</span>
                    )}
                  </div>
                </div>
              )}

              {status === 'wrong' && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#ef4444', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem', flexShrink: 0, marginTop: '2px' }}>
                    <i className="fa-solid fa-xmark"></i>
                  </div>
                  <div>
                    <strong style={{ fontSize: '0.95rem', color: '#b91c1c', display: 'block' }}>
                      Chưa chính xác! {hearts <= 0 ? '(Đã hết tim!)' : '(-1 ❤️)'}
                    </strong>
                    <span style={{ fontSize: '0.86rem', color: '#7f1d1d', display: 'block', fontWeight: '700', marginTop: '2px' }}>
                      Đáp án chính xác: "{currentQ?.targetSentence}"
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div>
              {status === 'answering' ? (
                <button
                  type="button"
                  onClick={handleCheck}
                  disabled={selectedWords.length === 0}
                  style={{
                    padding: '12px 30px',
                    borderRadius: '12px',
                    border: 'none',
                    borderBottom: selectedWords.length > 0 ? '4px solid #15803d' : '4px solid #94a3b8',
                    backgroundColor: selectedWords.length > 0 ? '#22c55e' : '#cbd5e1',
                    color: '#ffffff',
                    fontWeight: '900',
                    fontSize: '0.95rem',
                    cursor: selectedWords.length > 0 ? 'pointer' : 'not-allowed',
                    transition: 'all 0.15s ease',
                  }}
                >
                  Kiểm tra
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNext}
                  style={{
                    padding: '12px 32px',
                    borderRadius: '12px',
                    border: 'none',
                    borderBottom: status === 'correct' ? '4px solid #15803d' : '4px solid #b91c1c',
                    backgroundColor: status === 'correct' ? '#22c55e' : '#ef4444',
                    color: '#ffffff',
                    fontWeight: '900',
                    fontSize: '0.95rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  Tiếp tục
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
