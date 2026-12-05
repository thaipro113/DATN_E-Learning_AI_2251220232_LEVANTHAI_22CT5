import React, { useState, useEffect, useMemo, useRef } from 'react';
import { courseAPI, flashcardAPI, aiAPI } from '../../services/api';
import { getSentenceIPATokens } from '../../utils/ipaHelper';
import {
  DEFAULT_VOCABULARY_DECKS,
  getStoredCustomDecks,
  saveStoredCustomDecks,
  getStoredCustomWords,
  saveStoredCustomWords,
  getAllDecksWithWords,
  submitDeckForReview,
  resubmitDeckForReview,
  speakWord,
  getDeckOverrides,
  saveDeckOverrides,
  syncFlashcardsFromDatabase,
} from '../../utils/flashcardStorage';

export default function TeacherFlashcardManager({ user, onBackToDashboard }) {
  const [customDecks, setCustomDecks] = useState(() => getStoredCustomDecks());
  const [customWords, setCustomWords] = useState(() => getStoredCustomWords());
  const [selectedDeckId, setSelectedDeckId] = useState(null);
  const [wordSearch, setWordSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [isPreviewStudentMode, setIsPreviewStudentMode] = useState(false);
  const [previewCardIndex, setPreviewCardIndex] = useState(0);
  const [isPreviewFlipped, setIsPreviewFlipped] = useState(false);
  const [playingWord, setPlayingWord] = useState(null);

  // Danh sách khóa học của Giảng viên để liên kết
  const [teacherCourses, setTeacherCourses] = useState([]);
  useEffect(() => {
    let isMounted = true;
    const fetchCourses = async () => {
      try {
        const fetcher = courseAPI.getTeachingCourses || courseAPI.getTeacherCourses || courseAPI.getCourses;
        if (typeof fetcher === 'function') {
          const res = await fetcher();
          const list = res?.data?.results || res?.data?.data?.results || res?.data?.data || res?.data || [];
          if (isMounted && Array.isArray(list)) {
            setTeacherCourses(list);
          }
        }
      } catch (err) {
        console.warn('TeacherFlashcardManager - Lỗi tải danh sách khóa học giảng viên:', err);
      }
    };
    fetchCourses();
    return () => {
      isMounted = false;
    };
  }, []);

  // Modal Đề tài
  const [deckModal, setDeckModal] = useState({
    isOpen: false,
    mode: 'create',
    id: null,
    title: '',
    level: 'B1 - B2',
    color: '#0284c7',
    description: '',
    courseId: '',
    courseTitle: '',
  });

  // Modal Từ vựng
  const [wordModal, setWordModal] = useState({
    isOpen: false,
    mode: 'create',
    id: null,
    deckId: null,
    word: '',
    ipa: '',
    type: 'Noun',
    meaning: '',
    english_def: '',
    example: '',
    example_vi: '',
    collocation: '',
  });

  const [toastMsg, setToastMsg] = useState(null);
  const [isGeneratingWordIPA, setIsGeneratingWordIPA] = useState(false);
  const wordIpaReqIdRef = useRef(0);
  const lastAutoWordRef = useRef('');

  const handleGenerateFlashcardIPA = async (targetWord, silent = false) => {
    const cleanWordText = (targetWord || '').trim();
    if (!cleanWordText || cleanWordText.length < 2) return;
    const reqId = ++wordIpaReqIdRef.current;
    setIsGeneratingWordIPA(true);
    try {
      const ctx = [wordModal.type, wordModal.meaning].filter(Boolean).join(' - ');
      const res = await aiAPI.generateIPA(cleanWordText, 'WORD', 'US', ctx);
      if (reqId !== wordIpaReqIdRef.current) return;
      const data = res?.data?.data || res?.data || {};
      if (data.ipa) {
        lastAutoWordRef.current = cleanWordText;
        setWordModal((prev) => ({ ...prev, ipa: data.ipa }));
        if (!silent) showToast('AI đã tự động phiên âm IPA chuẩn cho từ vựng!');
        return;
      }
      throw new Error('Empty IPA');
    } catch (err) {
      if (reqId !== wordIpaReqIdRef.current) return;
      const tokens = getSentenceIPATokens(cleanWordText);
      const fallbackIpa = tokens.length > 0 ? `/${tokens.map((t) => t.ipa).join(' ')}/` : '';
      if (fallbackIpa) {
        lastAutoWordRef.current = cleanWordText;
        setWordModal((prev) => ({ ...prev, ipa: fallbackIpa }));
      }
    } finally {
      if (reqId === wordIpaReqIdRef.current) {
        setIsGeneratingWordIPA(false);
      }
    }
  };

  // Tự động gọi AI phiên âm IPA sau khi ngừng nhập Từ Tiếng Anh 700ms
  useEffect(() => {
    if (!wordModal.isOpen) {
      lastAutoWordRef.current = '';
      return;
    }
    const text = (wordModal.word || '').trim();
    if (!text || text.length < 2 || text === lastAutoWordRef.current) return;
    // Khi sửa từ cũ đã có sẵn IPA thì chỉ auto chạy lại nếu người dùng đổi từ
    if (wordModal.mode === 'edit' && wordModal.ipa && !lastAutoWordRef.current) {
      lastAutoWordRef.current = text;
      return;
    }
    const timer = setTimeout(() => {
      handleGenerateFlashcardIPA(text, true);
    }, 700);
    return () => clearTimeout(timer);
  }, [wordModal.isOpen, wordModal.word]);

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    saveStoredCustomDecks(customDecks);
  }, [customDecks]);

  useEffect(() => {
    saveStoredCustomWords(customWords);
  }, [customWords]);

  // Tổng hợp đề tài: Giảng viên chỉ xem đề tài do chính mình tạo
  // Cập nhật phản hồi ngay lập tức từ customDecks và customWords trong state
  const allDecks = useMemo(() => {
    return getAllDecksWithWords(user, customDecks, customWords);
  }, [customDecks, customWords, user]);

  // Đồng bộ selectedDeckId khi allDecks thay đổi
  useEffect(() => {
    if (allDecks.length > 0) {
      if (!selectedDeckId || !allDecks.some((d) => d.id === selectedDeckId)) {
        setSelectedDeckId(allDecks[0].id);
      }
    } else {
      setSelectedDeckId(null);
    }
  }, [allDecks, selectedDeckId]);

  const currentDeck = useMemo(() => {
    if (!allDecks || allDecks.length === 0) return null;
    return allDecks.find((d) => d.id === selectedDeckId) || allDecks[0] || null;
  }, [allDecks, selectedDeckId]);

  const cards = currentDeck?.cards || [];

  const filteredWords = useMemo(() => {
    if (!currentDeck) return [];
    return (currentDeck.cards || []).filter((w) => {
      const matchSearch =
        !wordSearch.trim() ||
        w.word.toLowerCase().includes(wordSearch.toLowerCase()) ||
        (w.meaning && w.meaning.toLowerCase().includes(wordSearch.toLowerCase()));
      const matchType = typeFilter === 'ALL' || w.type.toLowerCase().includes(typeFilter.toLowerCase());
      return matchSearch && matchType;
    });
  }, [currentDeck, wordSearch, typeFilter]);

  const handlePlayAudio = (word) => {
    setPlayingWord(word);
    speakWord(word, 1.0);
    setTimeout(() => setPlayingWord(null), 1500);
  };

  // Gửi lại đề tài cho Phản biện duyệt sau khi giảng viên đã chỉnh sửa
  const handleResubmitDeck = (deckId) => {
    resubmitDeckForReview(deckId);
    setCustomDecks(getStoredCustomDecks());
    showToast('✓ Đã gửi đề tài lại cho Hội đồng Phản biện phê duyệt!', 'success');
  };

  // Giảng viên gửi đề tài bản nháp sang Hội đồng Thẩm định sau khi đã thêm từ vựng
  const handleSubmitDeckForReview = (deckId) => {
    const deck = allDecks.find((d) => d.id === deckId);
    const wordCount = deck?.cards?.length || 0;
    if (wordCount === 0) {
      alert('Đề tài chưa có từ vựng nào! Vui lòng thêm ít nhất 1 từ vựng trước khi gửi thẩm định cho Hội đồng.');
      return;
    }

    if (!window.confirm(`Xác nhận gửi đề tài "${deck?.title || 'này'}" gồm ${wordCount} từ vựng đến Hội đồng Thẩm định để kiểm định và phê duyệt?`)) {
      return;
    }

    submitDeckForReview(deckId);
    setCustomDecks(getStoredCustomDecks());
    showToast(`✓ Đã gửi đề tài "${deck?.title || ''}" (${wordCount} từ) đến Hội đồng Thẩm định!`, 'success');
  };

  // Tạo đề tài mới
  const handleOpenCreateDeck = () => {
    setDeckModal({
      isOpen: true,
      mode: 'create',
      id: null,
      title: '',
      level: 'B1 - B2',
      color: '#0284c7',
      description: '',
      courseId: '',
      courseTitle: '',
      accessScope: 'ENROLLED',
      isPublic: false,
    });
  };

  const handleOpenEditDeck = (deck) => {
    const isPub = deck.accessScope === 'PUBLIC' || (deck.isPublic === true && deck.accessScope !== 'ENROLLED');
    setDeckModal({
      isOpen: true,
      mode: 'edit',
      id: deck.id,
      title: deck.title,
      level: deck.level,
      color: deck.color || '#0284c7',
      description: deck.description || '',
      courseId: deck.courseId || '',
      courseTitle: deck.courseTitle || '',
      accessScope: isPub ? 'PUBLIC' : 'ENROLLED',
      isPublic: isPub,
    });
  };

  const handleSaveDeck = (e) => {
    e.preventDefault();
    if (!deckModal.title.trim()) {
      alert('Vui lòng nhập tên đề tài từ vựng.');
      return;
    }

    const isPublicDeck = deckModal.accessScope === 'PUBLIC';
    const resolvedAccessScope = isPublicDeck ? 'PUBLIC' : 'ENROLLED';

    if (deckModal.mode === 'create') {
      const newDeck = {
        id: `deck_${Date.now()}`,
        title: deckModal.title.trim(),
        level: deckModal.level,
        color: deckModal.color || '#0284c7',
        description: deckModal.description.trim() || 'Chủ đề từ vựng chuyên ngành do Giảng viên biên soạn.',
        icon: 'fa-book-bookmark',
        isCustomDeck: true,
        author: user?.full_name || 'Giảng viên',
        authorId: user?.id || user?.email || 'teacher',
        authorEmail: user?.email || '',
        authorRole: 'TEACHER',
        courseId: deckModal.courseId || null,
        courseTitle: deckModal.courseTitle || null,
        accessScope: resolvedAccessScope,
        isPublic: isPublicDeck,
        category: 'teacher',
        // Đề tài mới tạo của Giảng viên ở trạng thái Bản nháp, cần thêm từ vựng trước khi gửi thẩm định
        status: 'DRAFT',
        created_at: new Date().toISOString().split('T')[0],
      };
      const updatedDecks = [...customDecks, newDeck];
      saveStoredCustomDecks(updatedDecks);
      setCustomDecks(updatedDecks);
      setSelectedDeckId(newDeck.id);
      showToast('Đã tạo đề tài mới dạng bản nháp. Hãy thêm từ vựng trước khi gửi thẩm định!');

      // Lưu chính thức vào database backend
      try {
        flashcardAPI.createDeck({
          code: newDeck.id,
          title: newDeck.title,
          description: newDeck.description,
          level: newDeck.level,
          color: newDeck.color,
          category: 'TEACHER',
          courseId: newDeck.courseId,
          courseTitle: newDeck.courseTitle,
          accessScope: newDeck.accessScope,
          isPublic: newDeck.isPublic,
          status: 'DRAFT',
        }).catch(err => console.warn('Lỗi lưu deck vào DB:', err));
      } catch (err) {}
    } else {
      const updatedDecks = customDecks.map((d) =>
        d.id === deckModal.id
          ? {
              ...d,
              title: deckModal.title.trim(),
              level: deckModal.level,
              color: deckModal.color,
              description: deckModal.description.trim(),
              courseId: deckModal.courseId || null,
              courseTitle: deckModal.courseTitle || null,
              accessScope: resolvedAccessScope,
              isPublic: isPublicDeck,
            }
          : d
      );
      saveStoredCustomDecks(updatedDecks);
      setCustomDecks(updatedDecks);

      // Đồng bộ vào deckOverrides nếu deck này từng được ghi đè
      try {
        const overrides = getDeckOverrides();
        if (overrides[deckModal.id]) {
          overrides[deckModal.id] = {
            ...overrides[deckModal.id],
            accessScope: resolvedAccessScope,
            isPublic: isPublicDeck,
          };
          saveDeckOverrides(overrides);
        }
      } catch {}

      showToast('Đã cập nhật đề tài thành công!');

      // Cập nhật chính thức vào database backend
      try {
        flashcardAPI.updateDeck(deckModal.id, {
          title: deckModal.title.trim(),
          level: deckModal.level,
          color: deckModal.color,
          description: deckModal.description.trim(),
          courseId: deckModal.courseId || null,
          courseTitle: deckModal.courseTitle || null,
          accessScope: resolvedAccessScope,
          isPublic: isPublicDeck,
        }).catch(err => console.warn('Lỗi cập nhật deck vào DB:', err));
      } catch (err) {}
    }
    setDeckModal({ ...deckModal, isOpen: false });
  };

  const handleDeleteDeck = (deckId, deckTitle, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Bạn có chắc muốn xóa đề tài "${deckTitle}" và toàn bộ từ vựng bên trong?`)) {
      return;
    }
    const updatedDecks = customDecks.filter((d) => d.id !== deckId);
    const updatedWords = customWords.filter((w) => w.deckId !== deckId);
    saveStoredCustomDecks(updatedDecks);
    saveStoredCustomWords(updatedWords);
    setCustomDecks(updatedDecks);
    setCustomWords(updatedWords);
    if (selectedDeckId === deckId) {
      setSelectedDeckId(updatedDecks[0]?.id || null);
    }
    showToast('Đã xóa đề tài thành công!');

    try {
      flashcardAPI.deleteDeck(deckId).catch(err => console.warn('Lỗi xóa deck trong DB:', err));
    } catch (err) {}
  };

  // Thêm / Sửa từ vựng
  const handleOpenAddWord = (deckId) => {
    if (!allDecks || allDecks.length === 0) {
      alert('Bạn chưa có đề tài từ vựng nào! Vui lòng bấm "+ Tạo đề tài mới" trước khi thêm từ vựng.');
      return;
    }
    const targetDeckId = deckId || selectedDeckId || allDecks[0]?.id;
    if (!targetDeckId) {
      alert('Vui lòng tạo hoặc chọn một đề tài trước khi thêm từ vựng.');
      return;
    }
    setWordModal({
      isOpen: true,
      mode: 'create',
      id: null,
      deckId: targetDeckId,
      word: '',
      ipa: '',
      type: 'Noun',
      meaning: '',
      english_def: '',
      example: '',
      example_vi: '',
      collocation: '',
    });
  };

  const handleOpenEditWord = (w) => {
    setWordModal({
      isOpen: true,
      mode: 'edit',
      id: w.id,
      deckId: w.deckId || selectedDeckId,
      word: w.word,
      ipa: w.ipa || '',
      type: w.type || 'Noun',
      meaning: w.meaning || '',
      english_def: w.english_def || '',
      example: w.example || '',
      example_vi: w.example_vi || '',
      collocation: w.collocation || '',
    });
  };

  const handleSaveWord = (e) => {
    e.preventDefault();
    if (!allDecks || allDecks.length === 0) {
      alert('Bạn chưa có đề tài từ vựng nào! Vui lòng tạo đề tài mới trước.');
      return;
    }

    const targetDeckId = wordModal.deckId || selectedDeckId || allDecks[0]?.id;
    const targetDeck = allDecks.find((d) => d.id === targetDeckId);
    if (!targetDeck) {
      alert('Không tìm thấy đề tài hợp lệ để lưu từ vựng. Vui lòng tạo đề tài trước!');
      return;
    }

    if (!wordModal.word.trim() || !wordModal.meaning.trim()) {
      alert('Vui lòng điền từ tiếng Anh và nghĩa tiếng Việt.');
      return;
    }

    if (wordModal.mode === 'create') {
      const newCard = {
        id: `word_${Date.now()}`,
        deckId: targetDeckId,
        isCustom: true,
        word: wordModal.word.trim(),
        ipa: wordModal.ipa.trim() || `/${wordModal.word.trim().toLowerCase()}/`,
        type: wordModal.type,
        meaning: wordModal.meaning.trim(),
        english_def: wordModal.english_def.trim() || 'Teacher curated vocabulary.',
        example: wordModal.example.trim(),
        example_vi: wordModal.example_vi.trim(),
        collocation: wordModal.collocation.trim(),
      };
      const updatedWords = [newCard, ...customWords];
      saveStoredCustomWords(updatedWords);
      setCustomWords(updatedWords);
      setSelectedDeckId(targetDeckId);
      showToast(`Đã thêm từ vựng "${newCard.word}" thành công!`);

      // Lưu từ vựng vào DB backend
      try {
        flashcardAPI.createCard({
          deck_id: targetDeck.dbId || targetDeck.id,
          code: newCard.id,
          word: newCard.word,
          ipa: newCard.ipa,
          part_of_speech: newCard.type,
          meaning: newCard.meaning,
          english_def: newCard.english_def,
          example: newCard.example,
          example_vi: newCard.example_vi,
          collocation: newCard.collocation,
        }).catch(err => console.warn('Lỗi lưu từ vựng vào DB:', err));
      } catch (err) {}
    } else {
      const exists = customWords.some((w) => w.id === wordModal.id);
      let updatedWords;
      if (exists) {
        updatedWords = customWords.map((w) =>
          w.id === wordModal.id
            ? {
                ...w,
                deckId: wordModal.deckId,
                word: wordModal.word.trim(),
                ipa: wordModal.ipa.trim(),
                type: wordModal.type,
                meaning: wordModal.meaning.trim(),
                english_def: wordModal.english_def.trim(),
                example: wordModal.example.trim(),
                example_vi: wordModal.example_vi.trim(),
                collocation: wordModal.collocation.trim(),
              }
            : w
        );
      } else {
        updatedWords = [
          {
            id: wordModal.id,
            deckId: wordModal.deckId,
            isCustom: true,
            word: wordModal.word.trim(),
            ipa: wordModal.ipa.trim(),
            type: wordModal.type,
            meaning: wordModal.meaning.trim(),
            english_def: wordModal.english_def.trim(),
            example: wordModal.example.trim(),
            example_vi: wordModal.example_vi.trim(),
            collocation: wordModal.collocation.trim(),
          },
          ...customWords,
        ];
      }
      saveStoredCustomWords(updatedWords);
      setCustomWords(updatedWords);
      showToast(`Đã cập nhật từ vựng "${wordModal.word}" thành công!`);

      // Cập nhật từ vựng vào DB backend
      try {
        flashcardAPI.updateCard(wordModal.id, {
          word: wordModal.word.trim(),
          ipa: wordModal.ipa.trim(),
          part_of_speech: wordModal.type,
          meaning: wordModal.meaning.trim(),
          english_def: wordModal.english_def.trim(),
          example: wordModal.example.trim(),
          example_vi: wordModal.example_vi.trim(),
          collocation: wordModal.collocation.trim(),
        }).catch(err => console.warn('Lỗi cập nhật từ vựng vào DB:', err));
      } catch (err) {}
    }
    setWordModal({ ...wordModal, isOpen: false });
  };

  const handleDeleteWord = (wordId, wordText) => {
    if (!window.confirm(`Bạn có chắc muốn xóa từ vựng "${wordText}" khỏi đề tài?`)) {
      return;
    }
    const updatedWords = customWords.filter((w) => w.id !== wordId);
    saveStoredCustomWords(updatedWords);
    setCustomWords(updatedWords);
    showToast(`Đã xóa từ vựng "${wordText}" thành công!`);

    try {
      flashcardAPI.deleteCard(wordId).catch(err => console.warn('Lỗi xóa từ vựng trong DB:', err));
    } catch (err) {}
  };

  // Preview Cards navigation
  const previewCard = cards[previewCardIndex] || cards[0];

  return (
    <div style={{ padding: '0 0 60px 0', maxWidth: '1280px', margin: '0 auto' }}>
      {/* Toast thông báo ở góc dưới bên phải */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '12px 22px',
            backgroundColor: toastMsg.type === 'error' ? '#ef4444' : '#059669',
            color: '#ffffff',
            borderRadius: '10px',
            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.3)',
            fontWeight: '700',
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <i className={`fa-solid ${toastMsg.type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-check'}`}></i>
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Header Banner Dành Riêng Cho Giảng Viên (Gọn gàng & Đơn giản) */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          padding: '20px 24px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: '#ede9fe',
                color: '#7c3aed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.1rem',
              }}
            >
              <i className="fa-solid fa-layer-group"></i>
            </div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
              Biên Soạn & Quản Lý Flashcards Từ Vựng
            </h1>
          </div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0 46px' }}>
            Quản lý danh sách các đề tài từ vựng, biên soạn định nghĩa & câu ví dụ ngữ cảnh cho học viên.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setIsPreviewStudentMode(!isPreviewStudentMode)}
            style={{
              padding: '9px 15px',
              borderRadius: '8px',
              backgroundColor: isPreviewStudentMode ? '#0f172a' : '#f1f5f9',
              color: isPreviewStudentMode ? '#ffffff' : '#334155',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <i className={`fa-solid ${isPreviewStudentMode ? 'fa-table-list' : 'fa-eye'}`}></i>
            <span>{isPreviewStudentMode ? 'Quay lại Bảng Quản Lý' : 'Xem thử giao diện học viên'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateDeck}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              fontSize: '0.85rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
            }}
          >
            <i className="fa-solid fa-folder-plus"></i>
            <span>+ Tạo đề tài mới</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenAddWord(selectedDeckId)}
            disabled={allDecks.length === 0}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              backgroundColor: allDecks.length === 0 ? '#94a3b8' : '#7c3aed',
              color: '#ffffff',
              border: 'none',
              fontSize: '0.85rem',
              fontWeight: '700',
              cursor: allDecks.length === 0 ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: allDecks.length === 0 ? 'none' : '0 2px 6px rgba(124, 58, 237, 0.25)',
              opacity: allDecks.length === 0 ? 0.65 : 1,
            }}
            title={allDecks.length === 0 ? 'Vui lòng tạo đề tài trước khi thêm từ vựng' : 'Thêm từ vựng mới'}
          >
            <i className="fa-solid fa-plus-circle"></i>
            <span>+ Thêm từ vựng mới</span>
          </button>
        </div>
      </div>

      {/* ==================== CHẾ ĐỘ XEM THỬ GIAO DIỆN HỌC VIÊN ==================== */}
      {isPreviewStudentMode ? (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div style={{ textAlign: 'left' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: currentDeck?.color || '#0284c7', backgroundColor: `${currentDeck?.color || '#0284c7'}15`, padding: '3px 8px', borderRadius: '6px' }}>
                {currentDeck?.level}
              </span>
              <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: '#0f172a', margin: '6px 0 0 0' }}>
                Đang xem thử đề tài: {currentDeck?.title} ({cards.length} thẻ)
              </h3>
            </div>
            <button
              onClick={() => setIsPreviewStudentMode(false)}
              style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer' }}
            >
              Đóng xem thử
            </button>
          </div>

          {cards.length === 0 ? (
            <div style={{ padding: '40px', color: '#64748b' }}>Đề tài này chưa có từ vựng nào để xem trước.</div>
          ) : (
            <div style={{ maxWidth: '640px', margin: '0 auto' }}>
              <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '10px' }}>
                Thẻ {previewCardIndex + 1} / {cards.length} (Nhấp thẻ để lật mặt sau)
              </div>

              {/* Thẻ Lật */}
              <div
                onClick={() => setIsPreviewFlipped(!isPreviewFlipped)}
                style={{
                  minHeight: '260px',
                  backgroundColor: '#ffffff',
                  border: '2px solid #cbd5e1',
                  borderRadius: '16px',
                  padding: '30px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
                  transition: 'transform 0.15s ease',
                  position: 'relative',
                }}
              >
                {!isPreviewFlipped ? (
                  <>
                    <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#0284c7', backgroundColor: '#e0f2fe', padding: '2px 8px', borderRadius: '4px', marginBottom: '12px' }}>
                      [{previewCard.type}]
                    </span>
                    <h2 style={{ fontSize: '2.2rem', fontWeight: '900', color: '#0f172a', margin: '0 0 8px 0' }}>
                      {previewCard.word}
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '1rem', fontStyle: 'italic' }}>
                      <span>{previewCard.ipa}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayAudio(previewCard.word);
                        }}
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '50%',
                          backgroundColor: '#0284c7',
                          color: '#ffffff',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.85rem',
                        }}
                      >
                        <i className="fa-solid fa-volume-high"></i>
                      </button>
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#94a3b8', marginTop: '16px' }}>
                      Nhấp vào bất kỳ đâu để xem nghĩa tiếng Việt & ví dụ
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#059669', marginBottom: '8px' }}>
                      {previewCard.meaning}
                    </div>
                    {previewCard.english_def && (
                      <div style={{ fontSize: '0.88rem', color: '#475569', fontStyle: 'italic', marginBottom: '12px', maxWidth: '500px' }}>
                        "{previewCard.english_def}"
                      </div>
                    )}
                    {previewCard.example && (
                      <div style={{ fontSize: '0.86rem', color: '#1e293b', marginBottom: '4px' }}>
                        <strong>VD:</strong> {previewCard.example}
                      </div>
                    )}
                    {previewCard.example_vi && (
                      <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                        ↳ {previewCard.example_vi}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Điều khiển chuyển thẻ */}
              <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', marginTop: '18px' }}>
                <button
                  onClick={() => {
                    setIsPreviewFlipped(false);
                    setPreviewCardIndex((prev) => (prev > 0 ? prev - 1 : cards.length - 1));
                  }}
                  style={{ padding: '8px 18px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: '700', cursor: 'pointer' }}
                >
                  ← Thẻ trước
                </button>
                <button
                  onClick={() => {
                    setIsPreviewFlipped(false);
                    setPreviewCardIndex((prev) => (prev < cards.length - 1 ? prev + 1 : 0));
                  }}
                  style={{ padding: '8px 18px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: '700', cursor: 'pointer' }}
                >
                  Thẻ sau →
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ==================== GIAO DIỆN QUẢN LÝ CHÍNH CỦA GIẢNG VIÊN ==================== */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* 1. DANH SÁCH ĐỀ TÀI (GỌN GÀNG, NGĂN NẮP THEO YÊU CẦU) */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '20px 22px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-list-check" style={{ color: '#0284c7' }}></i>
                <h2 style={{ fontSize: '1.05rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                  Danh Sách Đề Tài Từ Vựng ({allDecks.length} đề tài)
                </h2>
              </div>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Nhấp chọn đề tài để hiển thị và chỉnh sửa bảng từ vựng bên dưới
              </span>
            </div>

            {/* Grid các đề tài hoặc trạng thái rỗng */}
            {allDecks.length === 0 ? (
              <div
                style={{
                  padding: '36px 20px',
                  textAlign: 'center',
                  backgroundColor: '#f8fafc',
                  borderRadius: '12px',
                  border: '1px dashed #cbd5e1',
                }}
              >
                <div
                  style={{
                    width: '46px',
                    height: '46px',
                    margin: '0 auto 10px auto',
                    borderRadius: '50%',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.2rem',
                  }}
                >
                  <i className="fa-solid fa-folder-open"></i>
                </div>
                <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.96rem', marginBottom: '4px' }}>
                  Bạn chưa có đề tài từ vựng nào
                </div>
                <p style={{ color: '#64748b', fontSize: '0.84rem', margin: '0 0 14px 0' }}>
                  Bấm nút bên dưới để tạo đề tài từ vựng mới và bắt đầu biên soạn thẻ flashcards.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateDeck}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
                  }}
                >
                  <i className="fa-solid fa-plus-circle"></i>
                  <span>+ Tạo đề tài đầu tiên</span>
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                {allDecks.map((deck) => {
                const isSelected = selectedDeckId === deck.id;
                const count = deck.cards?.length || 0;

                return (
                  <div
                    key={deck.id}
                    onClick={() => setSelectedDeckId(deck.id)}
                    style={{
                      padding: '14px 16px',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #0284c7' : '1px solid #e2e8f0',
                      backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      position: 'relative',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            padding: '2px 7px',
                            borderRadius: '5px',
                            backgroundColor: `${deck.color || '#0284c7'}15`,
                            color: deck.color || '#0284c7',
                          }}
                        >
                          {deck.level}
                        </span>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: '700',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            backgroundColor: deck.author === 'Giảng viên' ? '#ede9fe' : '#e0f2fe',
                            color: deck.author === 'Giảng viên' ? '#7c3aed' : '#0284c7',
                          }}
                        >
                          {deck.author || 'Admin'}
                        </span>

                        {deck.courseTitle && (
                          <span style={{ fontSize: '0.68rem', fontWeight: '800', padding: '1px 7px', borderRadius: '4px', backgroundColor: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <i className="fa-solid fa-graduation-cap"></i> Khóa: {deck.courseTitle}
                          </span>
                        )}
                        {deck.status === 'DRAFT' && (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }}>
                            📝 Bản nháp
                          </span>
                        )}
                        {deck.status === 'PENDING' && (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                            ⏳ Chờ phản biện duyệt
                          </span>
                        )}
                        {deck.status === 'PUBLISHED' && (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' }}>
                            ✓ Đã lên web
                          </span>
                        )}
                        {deck.status === 'REJECTED' && (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca' }}>
                            ⚠️ Cần sửa
                          </span>
                        )}
                        {deck.accessScope === 'PUBLIC' || deck.isPublic ? (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#ecfdf5', color: '#059669', border: '1px solid #d1fae5' }} title="Tất cả học viên đều được học">
                            🌐 Tự do (Public)
                          </span>
                        ) : deck.courseTitle ? (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }} title="Chỉ học viên đã đăng ký khóa học">
                            🔒 Nội bộ khóa
                          </span>
                        ) : null}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: '800', color: count > 0 ? '#059669' : '#94a3b8' }}>
                          {count} từ vựng
                        </span>

                        {deck.isCustomDeck && (
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEditDeck(deck);
                              }}
                              style={{ border: 'none', background: 'none', color: '#0284c7', cursor: 'pointer', fontSize: '0.78rem', padding: '2px' }}
                              title="Sửa đề tài"
                            >
                              <i className="fa-solid fa-pen"></i>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteDeck(deck.id, deck.title, e)}
                              style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', fontSize: '0.78rem', padding: '2px' }}
                              title="Xóa đề tài"
                            >
                              <i className="fa-solid fa-trash-can"></i>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ fontWeight: '800', fontSize: '0.92rem', color: isSelected ? '#0284c7' : '#0f172a', lineHeight: 1.3 }}>
                      {deck.title}
                    </div>

                    <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {deck.description || 'Chưa có mô tả chi tiết.'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

          {/* 2. BẢNG TỪ VỰNG CỦA ĐỀ TÀI ĐANG CHỌN (GỌN GÀNG, RÕ RÀNG) */}
          {currentDeck ? (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                padding: '20px 22px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
              }}
            >
              {/* Thông báo tình trạng thẩm định của đề tài đang chọn */}
              {currentDeck.status === 'DRAFT' && (
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '14px 18px',
                    marginBottom: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1, minWidth: '280px' }}>
                    <i className="fa-solid fa-file-pen" style={{ color: '#0284c7', fontSize: '1.2rem', marginTop: '2px' }}></i>
                    <div>
                      <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.9rem' }}>
                        Đề tài đang ở trạng thái Bản nháp (Đang biên soạn)
                      </div>
                      <div style={{ color: '#64748b', fontSize: '0.84rem', marginTop: '4px' }}>
                        {cards.length === 0
                          ? 'Đề tài hiện chưa có từ vựng nào. Hãy thêm từ vựng, phiên âm và ví dụ ngữ cảnh trước khi gửi sang Hội đồng Thẩm định.'
                          : `Đã soạn ${cards.length} từ vựng. Bạn có thể tiếp tục bổ sung hoặc nhấn nút "Gửi Thẩm Định" bên cạnh để chuyển sang Hội đồng Phê duyệt.`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSubmitDeckForReview(currentDeck.id)}
                    disabled={cards.length === 0}
                    style={{
                      padding: '9px 18px',
                      backgroundColor: cards.length > 0 ? '#0284c7' : '#94a3b8',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '700',
                      fontSize: '0.84rem',
                      cursor: cards.length > 0 ? 'pointer' : 'not-allowed',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      boxShadow: cards.length > 0 ? '0 2px 6px rgba(2, 132, 199, 0.25)' : 'none',
                    }}
                    title={cards.length === 0 ? 'Cần có ít nhất 1 từ vựng để gửi thẩm định' : 'Gửi thẩm định đề tài này'}
                  >
                    <i className="fa-solid fa-paper-plane"></i>
                    <span>Gửi Thẩm Định Đề Tài ({cards.length} từ)</span>
                  </button>
                </div>
              )}

              {currentDeck.status === 'REJECTED' && (
                <div
                  style={{
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fca5a5',
                    borderRadius: '10px',
                    padding: '14px 18px',
                    marginBottom: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1, minWidth: '280px' }}>
                    <i className="fa-solid fa-triangle-exclamation" style={{ color: '#dc2626', fontSize: '1.2rem', marginTop: '2px' }}></i>
                    <div>
                      <div style={{ fontWeight: '800', color: '#991b1b', fontSize: '0.9rem' }}>
                        Đề tài bị Hội đồng Thẩm định yêu cầu chỉnh sửa & phản biện
                      </div>
                      <div style={{ color: '#b91c1c', fontSize: '0.84rem', marginTop: '4px', whiteSpace: 'pre-wrap' }}>
                        {currentDeck.rejectionReason || 'Vui lòng kiểm tra lại chất lượng từ vựng, phiên âm hoặc ví dụ ngữ cảnh.'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResubmitDeck(currentDeck.id)}
                    style={{
                      padding: '8px 16px',
                      backgroundColor: '#dc2626',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '700',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-paper-plane"></i>
                    <span>Gửi lại Thẩm định</span>
                  </button>
                </div>
              )}

              {currentDeck.status === 'PENDING' && (
                <div
                  style={{
                    backgroundColor: currentDeck.is_resubmitted ? '#eff6ff' : '#fffbeb',
                    border: `1px solid ${currentDeck.is_resubmitted ? '#bfdbfe' : '#fcd34d'}`,
                    borderRadius: '10px',
                    padding: '12px 16px',
                    marginBottom: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    color: currentDeck.is_resubmitted ? '#1d4ed8' : '#92400e',
                    fontSize: '0.84rem',
                    fontWeight: '600',
                  }}
                >
                  <i className={currentDeck.is_resubmitted ? "fa-solid fa-arrows-rotate" : "fa-solid fa-clock-rotate-left"} style={{ color: currentDeck.is_resubmitted ? '#2563eb' : '#d97706', fontSize: '1.1rem' }}></i>
                  <span>
                    {currentDeck.is_resubmitted
                      ? 'Đề tài đã được cập nhật và gửi duyệt lại. Đang chờ Hội đồng Thẩm định xem xét.'
                      : 'Đề tài đang ở trạng thái Chờ phản biện phê duyệt. Sau khi Thẩm định viên kiểm định đạt chuẩn sẽ tự động xuất bản lên web cho học viên.'}
                  </span>
                </div>
              )}

              {currentDeck.status === 'PUBLISHED' && (
                <div
                  style={{
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #86efac',
                    borderRadius: '10px',
                    padding: '12px 16px',
                    marginBottom: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    color: '#166534',
                    fontSize: '0.84rem',
                    fontWeight: '600',
                  }}
                >
                  <i className="fa-solid fa-circle-check" style={{ color: '#16a34a', fontSize: '1.1rem' }}></i>
                  <span>
                    Đề tài đã được <strong>Thẩm định & Phê duyệt xuất bản</strong> công khai trên web cho toàn bộ học viên ôn luyện.
                  </span>
                </div>
              )}

              {/* Header Bảng từ vựng */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', backgroundColor: '#e0f2fe', color: '#0284c7', padding: '2px 8px', borderRadius: '4px' }}>
                      {currentDeck.level}
                    </span>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                      Từ Vựng Đề Tài: {currentDeck.title}
                    </h3>
                    <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#64748b' }}>
                      ({filteredWords.length} / {cards.length} từ)
                    </span>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '4px 0 0 0' }}>
                    Biên soạn từ ngữ, phiên âm, giải nghĩa và ví dụ trực quan.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {/* Ô tìm kiếm từ vựng */}
                  <div style={{ position: 'relative', width: '220px' }}>
                    <i
                      className="fa-solid fa-magnifying-glass"
                      style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.82rem' }}
                    ></i>
                    <input
                      type="text"
                      placeholder="Tìm từ vựng, nghĩa..."
                      value={wordSearch}
                      onChange={(e) => setWordSearch(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 10px 7px 30px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.84rem',
                      }}
                    />
                  </div>

                  {/* Lọc loại từ */}
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.84rem',
                      fontWeight: '600',
                    }}
                  >
                    <option value="ALL">Tất cả loại từ</option>
                    <option value="Noun">Danh từ (Noun)</option>
                    <option value="Verb">Động từ (Verb)</option>
                    <option value="Adjective">Tính từ (Adjective)</option>
                    <option value="Adverb">Trạng từ (Adverb)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => handleOpenAddWord(currentDeck.id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      fontSize: '0.84rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-plus"></i>
                    <span>Thêm từ vào đề tài</span>
                  </button>
                </div>
              </div>

              {/* Table Danh Sách Từ Vựng */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                      <th style={{ padding: '10px 12px', fontWeight: '800', color: '#334155', width: '50px' }}>STT</th>
                      <th style={{ padding: '10px 12px', fontWeight: '800', color: '#334155', width: '180px' }}>Từ Vựng & Phát Âm</th>
                      <th style={{ padding: '10px 12px', fontWeight: '800', color: '#334155', width: '100px' }}>Loại Từ</th>
                      <th style={{ padding: '10px 12px', fontWeight: '800', color: '#334155', width: '220px' }}>Nghĩa Tiếng Việt</th>
                      <th style={{ padding: '10px 12px', fontWeight: '800', color: '#334155' }}>Định Nghĩa & Ví Dụ Ngữ Cảnh</th>
                      <th style={{ padding: '10px 12px', fontWeight: '800', color: '#334155', width: '110px', textAlign: 'right' }}>Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWords.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                          Chưa có từ vựng nào trong đề tài này. Hãy bấm <strong>"+ Thêm từ vào đề tài"</strong> để bắt đầu.
                        </td>
                      </tr>
                    ) : (
                      filteredWords.map((card, idx) => (
                        <tr
                          key={card.id || idx}
                          style={{ borderBottom: '1px solid #e2e8f0' }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                        >
                          <td style={{ padding: '10px 12px', fontWeight: '700', color: '#64748b' }}>
                            #{idx + 1}
                          </td>

                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '0.98rem', fontWeight: '800', color: '#0f172a' }}>
                                {card.word}
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePlayAudio(card.word)}
                                style={{
                                  width: '24px',
                                  height: '24px',
                                  borderRadius: '50%',
                                  backgroundColor: playingWord === card.word ? '#0284c7' : '#f1f5f9',
                                  color: playingWord === card.word ? '#ffffff' : '#0284c7',
                                  border: 'none',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.72rem',
                                }}
                                title="Nghe phát âm chuẩn"
                              >
                                <i className="fa-solid fa-volume-high"></i>
                              </button>
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#64748b', fontStyle: 'italic', marginTop: '2px' }}>
                              {card.ipa}
                            </div>
                          </td>

                          <td style={{ padding: '10px 12px' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                fontSize: '0.72rem',
                                fontWeight: '700',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: '#f1f5f9',
                                color: '#475569',
                              }}
                            >
                              {card.type}
                            </span>
                          </td>

                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: '700', color: '#0f172a' }}>{card.meaning}</div>
                            {card.collocation && (
                              <div style={{ fontSize: '0.74rem', color: '#0284c7', marginTop: '2px' }}>
                                <i className="fa-solid fa-link" style={{ marginRight: '3px' }}></i>
                                {card.collocation}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '10px 12px' }}>
                            {card.english_def && (
                              <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '3px' }}>
                                {card.english_def}
                              </div>
                            )}
                            {card.example && (
                              <div style={{ fontSize: '0.8rem', color: '#1e293b' }}>
                                <strong>VD:</strong> "{card.example}"
                              </div>
                            )}
                            {card.example_vi && (
                              <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                                ↳ {card.example_vi}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => handleOpenEditWord(card)}
                                style={{
                                  padding: '4px 7px',
                                  borderRadius: '5px',
                                  backgroundColor: 'transparent',
                                  color: '#0284c7',
                                  border: '1px solid #bae6fd',
                                  fontSize: '0.76rem',
                                  cursor: 'pointer',
                                }}
                                title="Sửa từ vựng"
                              >
                                <i className="fa-solid fa-pen"></i>
                              </button>

                              {card.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWord(card.id, card.word)}
                                  style={{
                                    padding: '4px 7px',
                                    borderRadius: '5px',
                                    backgroundColor: 'transparent',
                                    color: '#dc2626',
                                    border: '1px solid #fecaca',
                                    fontSize: '0.76rem',
                                    cursor: 'pointer',
                                  }}
                                  title="Xóa từ vựng"
                                >
                                  <i className="fa-solid fa-trash-can"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '1px dashed #cbd5e1',
                padding: '48px 24px',
                textAlign: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  backgroundColor: '#f0f9ff',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.8rem',
                  margin: '0 auto 16px',
                }}
              >
                <i className="fa-solid fa-layer-group"></i>
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: '#0f172a', marginBottom: '8px' }}>
                Chưa Có Đề Tài Nào Được Chọn
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.88rem', maxWidth: '440px', margin: '0 auto 20px', lineHeight: 1.5 }}>
                Tạo bộ thẻ từ vựng đầu tiên hoặc chọn một đề tài từ danh sách bên trái để biên soạn danh sách từ vựng.
              </p>
              <button
                type="button"
                onClick={handleOpenCreateDeck}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '700',
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
                }}
              >
                <i className="fa-solid fa-plus"></i>
                <span>Tạo Đề Tài Mới Ngay</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL TẠO / SỬA ĐỀ TÀI ==================== */}
      {deckModal.isOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', maxWidth: '500px', width: '100%', padding: '24px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                {deckModal.mode === 'create' ? '+ Tạo Đề Tài Từ Vựng Mới' : 'Chỉnh Sửa Đề Tài'}
              </h3>
              <button
                type="button"
                onClick={() => setDeckModal({ ...deckModal, isOpen: false })}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveDeck} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Tên Đề Tài Từ Vựng <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Từ Vựng Chuyên Ngành Y Khoa & Dược Học"
                  value={deckModal.title}
                  onChange={(e) => setDeckModal({ ...deckModal, title: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Khóa học liên kết (Tùy chọn - Giúp học viên trong khóa ôn tập trực tiếp)
                </label>
                <select
                  value={deckModal.courseId || ''}
                  onChange={(e) => {
                    const cid = e.target.value;
                    const found = teacherCourses.find((c) => String(c.id) === String(cid));
                    setDeckModal({
                      ...deckModal,
                      courseId: cid,
                      courseTitle: found ? found.title : '',
                    });
                  }}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                >
                  <option value="">-- Chủ đề từ vựng tự do (Không gắn khóa học) --</option>
                  {teacherCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Phạm vi tiếp cận học viên (Khóa học độc quyền vs Công khai tự do) */}
              <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '800', color: '#1e293b', marginBottom: '8px' }}>
                  Phạm vi tiếp cận học viên <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.84rem', color: '#334155', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="accessScope"
                      value="ENROLLED"
                      checked={deckModal.accessScope !== 'PUBLIC'}
                      onChange={() => setDeckModal((prev) => ({ ...prev, accessScope: 'ENROLLED', isPublic: false }))}
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <strong style={{ color: '#0f172a' }}>🔒 Chỉ học viên đã đăng ký khóa học</strong>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                        Chỉ những học viên đã đăng ký hoặc mua khóa học mới có quyền xem & ôn tập bộ thẻ này.
                      </div>
                    </div>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.84rem', color: '#334155', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="accessScope"
                      value="PUBLIC"
                      checked={deckModal.accessScope === 'PUBLIC'}
                      onChange={() => setDeckModal((prev) => ({ ...prev, accessScope: 'PUBLIC', isPublic: true }))}
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <strong style={{ color: '#059669' }}>🌐 Tự do / Công khai (Publish)</strong>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                        Tất cả học viên trên toàn hệ thống đều có thể xem và học bộ thẻ flashcard này.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Trình độ CEFR
                  </label>
                  <select
                    value={deckModal.level}
                    onChange={(e) => setDeckModal({ ...deckModal, level: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                  >
                    <option value="A1 - A2">A1 - A2 (Cơ bản)</option>
                    <option value="B1 - B2">B1 - B2 (Trung cấp)</option>
                    <option value="B2 - C1">B2 - C1 (Nâng cao)</option>
                    <option value="IELTS / TOEIC">IELTS / TOEIC</option>
                    <option value="Chuyên ngành">Chuyên ngành</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Màu nhận diện
                  </label>
                  <select
                    value={deckModal.color}
                    onChange={(e) => setDeckModal({ ...deckModal, color: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                  >
                    <option value="#0284c7">Xanh dương (Blue)</option>
                    <option value="#7c3aed">Tím (Purple)</option>
                    <option value="#059669">Xanh lá (Green)</option>
                    <option value="#d97706">Cam (Amber)</option>
                    <option value="#e11d48">Hồng đậm (Rose)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Mô tả đề tài
                </label>
                <textarea
                  rows="3"
                  placeholder="Mô tả phạm vi từ vựng và lưu ý học tập..."
                  value={deckModal.description}
                  onChange={(e) => setDeckModal({ ...deckModal, description: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', resize: 'vertical' }}
                ></textarea>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setDeckModal({ ...deckModal, isOpen: false })}
                  style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: '700', cursor: 'pointer' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#0284c7', color: '#fff', fontWeight: '700', cursor: 'pointer' }}
                >
                  {deckModal.mode === 'create' ? 'Tạo Đề Tài' : 'Lưu Thay Đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL THÊM / SỬA TỪ VỰNG ==================== */}
      {wordModal.isOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', maxWidth: '600px', width: '100%', padding: '24px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                {wordModal.mode === 'create' ? '+ Thêm Từ Vựng Vào Đề Tài' : 'Chỉnh Sửa Từ Vựng'}
              </h3>
              <button
                type="button"
                onClick={() => setWordModal({ ...wordModal, isOpen: false })}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveWord} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Thuộc Đề Tài / Chủ Đề <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                  value={wordModal.deckId || ''}
                  onChange={(e) => setWordModal({ ...wordModal, deckId: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', fontWeight: '700' }}
                  required
                >
                  {allDecks.length === 0 ? (
                    <option value="">Chưa có đề tài nào (vui lòng tạo trước)</option>
                  ) : (
                    allDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        [{d.level}] {d.title} ({d.cards?.length || 0} từ)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.4fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Từ Tiếng Anh <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Collaborate"
                    value={wordModal.word}
                    onChange={(e) => setWordModal({ ...wordModal, word: e.target.value })}
                    onBlur={() => {
                      const text = (wordModal.word || '').trim();
                      if (text && text !== lastAutoWordRef.current) {
                        handleGenerateFlashcardIPA(text, true);
                      }
                    }}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', fontWeight: '700' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px', gap: '4px' }}>
                    <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#334155' }}>
                      Phiên âm IPA
                    </label>
                    <button
                      type="button"
                      disabled={isGeneratingWordIPA || !wordModal.word.trim()}
                      onClick={() => handleGenerateFlashcardIPA(wordModal.word, false)}
                      title="AI tự động phiên âm IPA chuẩn"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 7px',
                        borderRadius: '5px',
                        border: '1px solid #ddd6fe',
                        backgroundColor: '#f5f3ff',
                        color: '#7c3aed',
                        fontSize: '0.7rem',
                        fontWeight: '700',
                        cursor: isGeneratingWordIPA || !wordModal.word.trim() ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <i className={`fa-solid ${isGeneratingWordIPA ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'}`}></i>
                      <span>{isGeneratingWordIPA ? 'Đang tạo...' : 'AI IPA'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder={isGeneratingWordIPA ? 'AI đang phiên âm...' : '/kəˈlæb.ə.reɪt/'}
                    value={wordModal.ipa}
                    onChange={(e) => setWordModal({ ...wordModal, ipa: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #bae6fd', backgroundColor: '#f0f9ff', color: '#0369a1', fontSize: '0.88rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Loại từ
                  </label>
                  <select
                    value={wordModal.type}
                    onChange={(e) => setWordModal({ ...wordModal, type: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                  >
                    <option value="Noun">Danh từ (Noun)</option>
                    <option value="Verb">Động từ (Verb)</option>
                    <option value="Adjective">Tính từ (Adjective)</option>
                    <option value="Adverb">Trạng từ (Adverb)</option>
                    <option value="Idiom">Thành ngữ (Idiom)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Nghĩa Tiếng Việt <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Hợp tác, cộng tác cùng làm việc"
                  value={wordModal.meaning}
                  onChange={(e) => setWordModal({ ...wordModal, meaning: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Định nghĩa tiếng Anh (English Definition)
                </label>
                <input
                  type="text"
                  placeholder="To work together with someone for a special purpose."
                  value={wordModal.english_def}
                  onChange={(e) => setWordModal({ ...wordModal, english_def: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Câu Ví Dụ Tiếng Anh
                  </label>
                  <textarea
                    rows="2"
                    placeholder="We collaborate with international partners."
                    value={wordModal.example}
                    onChange={(e) => setWordModal({ ...wordModal, example: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', resize: 'vertical' }}
                  ></textarea>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Bản Dịch Câu Ví Dụ
                  </label>
                  <textarea
                    rows="2"
                    placeholder="Chúng tôi hợp tác với các đối tác quốc tế."
                    value={wordModal.example_vi}
                    onChange={(e) => setWordModal({ ...wordModal, example_vi: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', resize: 'vertical' }}
                  ></textarea>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Cụm từ hay gặp (Collocation)
                </label>
                <input
                  type="text"
                  placeholder="collaborate on a project / collaborate closely"
                  value={wordModal.collocation}
                  onChange={(e) => setWordModal({ ...wordModal, collocation: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setWordModal({ ...wordModal, isOpen: false })}
                  style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: '700', cursor: 'pointer' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#7c3aed', color: '#fff', fontWeight: '700', cursor: 'pointer' }}
                >
                  {wordModal.mode === 'create' ? 'Thêm Từ Vựng' : 'Lưu Thay Đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
