// Quản lý kho câu luyện nói & phát âm AI và danh mục chủ đề cho hệ thống TL-English
const STORAGE_KEY = 'tl_speaking_sentences_v1';
const TOPICS_STORAGE_KEY = 'tl_speaking_topics_v1';
const SEED_VERSION_KEY = 'tl_speaking_seed_version';
const CURRENT_SEED_VERSION = 'v2_30_sentences';

export const DEFAULT_SPEAKING_TOPICS = [
  { id: 'DAILY', name: 'Giao tiếp hàng ngày', level: 'A1 - A2', icon: 'fa-mug-hot', color: '#0284c7', bg: '#e0f2fe', isDefault: true },
  { id: 'WORKPLACE', name: 'Công sở & Phỏng vấn', level: 'B1 - B2', icon: 'fa-briefcase', color: '#059669', bg: '#ecfdf5', isDefault: true },
  { id: 'TRAVEL', name: 'Du lịch & Ẩm thực', level: 'A2 - B1', icon: 'fa-plane-departure', color: '#d97706', bg: '#fef3c7', isDefault: true },
  { id: 'ACADEMIC', name: 'Học thuật & Thuyết trình', level: 'B2 - C1', icon: 'fa-graduation-cap', color: '#7c3aed', bg: '#ede9fe', isDefault: true },
  { id: 'MISTAKES', name: 'Khắc phục lỗi sai', level: 'Cá nhân hóa', icon: 'fa-rotate-right', color: '#dc2626', bg: '#fee2e2', isDefault: true },
];

export const DEFAULT_SPEAKING_SENTENCES = [
  {
    id: 's1',
    topic: 'DAILY',
    level: 'A1',
    sentence: 'Nice to meet you. I am excited to learn English every day.',
    translation: 'Rất vui được gặp bạn. Tôi rất hào hứng học tiếng Anh mỗi ngày.',
    tips: 'Chú ý phát âm rõ âm /s/ trong "excited" và nối âm "learn_English".',
  },
  {
    id: 's2',
    topic: 'DAILY',
    level: 'A2',
    sentence: 'I usually drink a cup of warm coffee before going to work.',
    translation: 'Tôi thường uống một tách cà phê ấm trước khi đi làm.',
    tips: 'Nhấn trọng âm vào từ "usually" (/ˈjuː.ʒu.ə.li/) và "coffee" (/ˈkɒf.i/).',
  },
  {
    id: 's3',
    topic: 'DAILY',
    level: 'A2',
    sentence: 'Can you tell me how to get to the nearest bus station?',
    translation: 'Bạn có thể chỉ cho tôi đường đến trạm xe buýt gần nhất không?',
    tips: 'Lên giọng nhẹ ở cuối câu hỏi Yes/No, bật âm đuôi /t/ ở "nearest".',
  },
  {
    id: 's4',
    topic: 'WORKPLACE',
    level: 'B1',
    sentence: 'I have over two years of experience in software development.',
    translation: 'Tôi có hơn hai năm kinh nghiệm trong lĩnh vực phát triển phần mềm.',
    tips: 'Phát âm chuẩn âm /v/ trong "development" (/dɪˈvel.əp.mənt/).',
  },
  {
    id: 's5',
    topic: 'WORKPLACE',
    level: 'B2',
    sentence: 'Effective communication and teamwork are critical for our project success.',
    translation: 'Giao tiếp hiệu quả và làm việc nhóm là yếu tố then chốt cho thành công của dự án.',
    tips: 'Chú ý nhấn âm 2 ở "Effective" và "success", âm 1 ở "critical".',
  },
  {
    id: 's6',
    topic: 'WORKPLACE',
    level: 'B2',
    sentence: 'We should schedule a brief meeting tomorrow to review the project milestones.',
    translation: 'Chúng ta nên lên lịch một cuộc họp ngắn vào ngày mai để xem xét các cột mốc dự án.',
    tips: 'Từ "schedule" phát âm là /ˈskedʒ.uːl/ (US) hoặc /ˈʃedʒ.uːl/ (UK).',
  },
  {
    id: 's7',
    topic: 'TRAVEL',
    level: 'A2',
    sentence: 'Could I have a table for two near the window, please?',
    translation: 'Cho tôi xin một bàn hai người gần cửa sổ được không ạ?',
    tips: 'Nối âm "Could_I", bật âm /z/ trong "please".',
  },
  {
    id: 's8',
    topic: 'TRAVEL',
    level: 'B1',
    sentence: 'I would like to check in for my flight to Singapore this afternoon.',
    translation: 'Tôi muốn làm thủ tục lên máy bay cho chuyến bay đến Singapore chiều nay.',
    tips: 'Cụm "check in" nối âm đọc liền thành /tʃek ɪn/.',
  },
  {
    id: 's9',
    topic: 'TRAVEL',
    level: 'B1',
    sentence: 'How much does a round-trip ticket to the city center cost?',
    translation: 'Vé khứ hồi đến trung tâm thành phố có giá bao nhiêu?',
    tips: 'Phát âm rõ cụm "round-trip" (/ˌraʊndˈtrɪp/) và âm /kɒst/.',
  },
  {
    id: 's10',
    topic: 'ACADEMIC',
    level: 'B2',
    sentence: 'Artificial intelligence is fundamentally revolutionizing modern education.',
    translation: 'Trí tuệ nhân tạo đang cách mạng hóa căn bản nền giáo dục hiện đại.',
    tips: 'Chú ý phát âm rõ các âm đa tiết: fundamentally (/ˌfʌn.dəˈmen.təl.i/) và revolutionizing.',
  },
  {
    id: 's11',
    topic: 'ACADEMIC',
    level: 'C1',
    sentence: 'Sustainable economic growth requires continuous innovation and research.',
    translation: 'Tăng trưởng kinh tế bền vững đòi hỏi sự đổi mới sáng tạo và nghiên cứu liên tục.',
    tips: 'Trọng âm từ "Sustainable" rơi vào âm tiết thứ hai (/səˈsteɪ.nə.bəl/).',
  },
  {
    id: 's12',
    topic: 'DAILY',
    level: 'A1',
    sentence: 'What time do you usually wake up on weekends?',
    translation: 'Bạn thường thức dậy lúc mấy giờ vào cuối tuần?',
    tips: 'Nối âm "What_time" và "wake_up", xuống giọng nhẹ ở cuối câu hỏi Wh-.',
  },
  {
    id: 's13',
    topic: 'DAILY',
    level: 'A1',
    sentence: 'Could you please speak a little more slowly for me?',
    translation: 'Bạn có thể vui lòng nói chậm lại một chút giúp tôi được không?',
    tips: 'Nhấn vào từ khóa "speak", "little", "slowly"; bật âm /z/ trong "please".',
  },
  {
    id: 's14',
    topic: 'DAILY',
    level: 'A2',
    sentence: 'I have been practicing English pronunciation for twenty minutes every morning.',
    translation: 'Tôi đã luyện phát âm tiếng Anh hai mươi phút mỗi buổi sáng.',
    tips: 'Phát âm chuẩn cụm "practicing" (/ˈpræk.tɪ.sɪŋ/) và "every" (/ˈev.ri/).',
  },
  {
    id: 's15',
    topic: 'DAILY',
    level: 'B1',
    sentence: 'Spending time with family after a busy week always helps me recharge.',
    translation: 'Dành thời gian bên gia đình sau một tuần bận rộn luôn giúp tôi nạp lại năng lượng.',
    tips: 'Chú ý âm /tʃ/ và /dʒ/ ở cuối từ "recharge" (/ˌriːˈtʃɑːrdʒ/).',
  },
  {
    id: 's16',
    topic: 'WORKPLACE',
    level: 'B1',
    sentence: 'Thank you for joining the meeting today. Let us review our weekly targets.',
    translation: 'Cảm ơn mọi người đã tham gia cuộc họp hôm nay. Hãy cùng xem lại mục tiêu tuần nhé.',
    tips: 'Bật rõ âm /θ/ trong "Thank" và nối âm "Let_us".',
  },
  {
    id: 's17',
    topic: 'WORKPLACE',
    level: 'B1',
    sentence: 'Could you please send me the updated presentation slides before noon?',
    translation: 'Bạn vui lòng gửi giúp tôi bản slide thuyết trình mới nhất trước buổi trưa nhé?',
    tips: 'Nhấn trọng âm từ "updated" (/ʌpˈdeɪ.tɪd/) và "presentation" (/ˌprez.ənˈteɪ.ʃən/).',
  },
  {
    id: 's18',
    topic: 'WORKPLACE',
    level: 'B2',
    sentence: 'To meet the tight deadline, we should prioritize the core features first.',
    translation: 'Để kịp hạn chót gấp gáp, chúng ta nên ưu tiên các tính năng cốt lõi trước.',
    tips: 'Phát âm rõ từ "prioritize" (/praɪˈɒr.ə.taɪz/) với âm /z/ ở cuối.',
  },
  {
    id: 's19',
    topic: 'WORKPLACE',
    level: 'B2',
    sentence: 'I appreciate your constructive feedback on my quarterly performance report.',
    translation: 'Tôi rất trân trọng những góp ý mang tính xây dựng của bạn cho báo cáo quý của tôi.',
    tips: 'Nhấn âm 2 ở "appreciate" (/əˈpriː.ʃi.eɪt/) và "constructive" (/kənˈstrʌk.tɪv/).',
  },
  {
    id: 's20',
    topic: 'TRAVEL',
    level: 'A2',
    sentence: 'Excuse me, where can I pick up my checked luggage after landing?',
    translation: 'Xin lỗi, tôi có thể nhận lại hành lý ký gửi ở đâu sau khi hạ cánh ạ?',
    tips: 'Nối âm "pick_up" và phát âm âm /dʒ/ nhẹ ở "luggage" (/ˈlʌɡ.ɪdʒ/).',
  },
  {
    id: 's21',
    topic: 'TRAVEL',
    level: 'A2',
    sentence: 'Do you accept credit cards or should I pay in cash here?',
    translation: 'Ở đây có chấp nhận thẻ tín dụng không hay tôi nên thanh toán bằng tiền mặt ạ?',
    tips: 'Phân biệt rõ âm /k/ và /s/ trong "accept" (/əkˈsept/) và âm /ʃ/ trong "cash".',
  },
  {
    id: 's22',
    topic: 'TRAVEL',
    level: 'B1',
    sentence: 'I have a hotel reservation under the name Thai for three nights.',
    translation: 'Tôi có đặt phòng khách sạn dưới tên Thái cho ba đêm.',
    tips: 'Nhấn âm 3 từ "reservation" (/ˌrez.əˈveɪ.ʃən/) và bật âm /θ/ trong "three".',
  },
  {
    id: 's23',
    topic: 'TRAVEL',
    level: 'B1',
    sentence: 'Could you recommend any authentic local dishes that are not too spicy?',
    translation: 'Bạn có thể gợi ý vài món ăn địa phương đặc trưng mà không quá cay không?',
    tips: 'Chú ý trọng âm "authentic" (/ɔːˈθen.tɪk/) và nối âm "not_too".',
  },
  {
    id: 's24',
    topic: 'ACADEMIC',
    level: 'B2',
    sentence: 'Recent empirical studies indicate a strong correlation between sleep and memory.',
    translation: 'Các nghiên cứu thực nghiệm gần đây chỉ ra mối liên hệ chặt chẽ giữa giấc ngủ và trí nhớ.',
    tips: 'Nhấn đúng trọng âm "empirical" (/ɪmˈpɪr.ɪ.kəl/) và "correlation" (/ˌkɒr.əˈleɪ.ʃən/).',
  },
  {
    id: 's25',
    topic: 'ACADEMIC',
    level: 'B2',
    sentence: 'Governments must implement stringent policies to mitigate climate change.',
    translation: 'Chính phủ cần thực thi các chính sách nghiêm ngặt để giảm nhẹ biến đổi khí hậu.',
    tips: 'Bật rõ cụm phụ âm "str-" trong "stringent" (/ˈstrɪn.dʒənt/) và "mitigate".',
  },
  {
    id: 's26',
    topic: 'ACADEMIC',
    level: 'C1',
    sentence: 'Technological innovation presents both unprecedented opportunities and ethical challenges.',
    translation: 'Đổi mới công nghệ mang lại cả cơ hội chưa từng có tiền lệ lẫn những thách thức đạo đức.',
    tips: 'Nhấn âm 2 ở "unprecedented" (/ʌnˈpres.ɪ.den.tɪd/) và bật âm /θ/ trong "ethical".',
  },
  {
    id: 's27',
    topic: 'ACADEMIC',
    level: 'C1',
    sentence: 'From a socioeconomic perspective, lifelong learning is indispensable in the digital era.',
    translation: 'Từ góc độ kinh tế xã hội, học tập suốt đời là điều không thể thiếu trong kỷ nguyên số.',
    tips: 'Nhấn âm 3 trong "indispensable" (/ˌɪn.dɪˈspen.sə.bəl/).',
  },
  {
    id: 's28',
    topic: 'MISTAKES',
    level: 'B1',
    sentence: 'She has worked at this international software company since twenty twenty-two.',
    translation: 'Cô ấy đã làm việc tại công ty phần mềm quốc tế này từ năm 2022.',
    tips: 'Tránh nhầm lẫn âm đuôi /t/ ở "worked" (/wɜːrkt/) và âm /s/ trong "since".',
  },
  {
    id: 's29',
    topic: 'MISTAKES',
    level: 'B1',
    sentence: 'Although the weather was terrible, they managed to finish the project on schedule.',
    translation: 'Mặc dù thời tiết rất tệ, họ vẫn xoay xở hoàn thành dự án đúng tiến độ.',
    tips: 'Phát âm chuẩn "Although" (/ɔːlˈðəʊ/) với âm /ð/ rung nhẹ đầu lưỡi.',
  },
  {
    id: 's30',
    topic: 'MISTAKES',
    level: 'B2',
    sentence: 'Neither the manager nor the engineers were informed about the sudden change.',
    translation: 'Cả người quản lý lẫn các kỹ sư đều không được thông báo về sự thay đổi đột ngột.',
    tips: 'Chú ý phân biệt "Neither" (/ˈnaɪ.ðər/ hoặc /ˈniː.ðər/) và âm /dʒ/ trong "change".',
  },
];

// ==================== QUẢN LÝ CHỦ ĐỀ (TOPICS) ====================
export function getSpeakingTopics() {
  try {
    const raw = localStorage.getItem(TOPICS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(TOPICS_STORAGE_KEY, JSON.stringify(DEFAULT_SPEAKING_TOPICS));
      return DEFAULT_SPEAKING_TOPICS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SPEAKING_TOPICS;
  } catch (err) {
    console.warn('Lỗi đọc speaking topics từ localStorage:', err);
    return DEFAULT_SPEAKING_TOPICS;
  }
}

export function saveSpeakingTopics(topicsList) {
  try {
    localStorage.setItem(TOPICS_STORAGE_KEY, JSON.stringify(topicsList));
    window.dispatchEvent(new Event('tl_speaking_topics_updated'));
    return true;
  } catch (err) {
    console.error('Lỗi lưu speaking topics:', err);
    return false;
  }
}

export function addSpeakingTopic(topicObj) {
  const current = getSpeakingTopics();
  // Chuẩn hóa ID
  let customId = (topicObj.id || topicObj.name || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .trim();
  
  if (!customId) {
    customId = `TOPIC_${Date.now()}`;
  }

  // Tránh trùng ID
  if (current.some((t) => t.id === customId)) {
    customId = `${customId}_${Date.now().toString().slice(-4)}`;
  }

  const newTopic = {
    id: customId,
    name: topicObj.name.trim(),
    level: topicObj.level || 'A1 - B2',
    icon: topicObj.icon || 'fa-folder-plus',
    color: topicObj.color || '#0284c7',
    bg: topicObj.bg || '#e0f2fe',
    isDefault: false,
  };

  const updated = [...current, newTopic];
  saveSpeakingTopics(updated);
  return newTopic;
}

export function deleteSpeakingTopic(topicId) {
  const current = getSpeakingTopics();
  const updated = current.filter((t) => t.id !== topicId || t.isDefault);
  saveSpeakingTopics(updated);
  return updated;
}

// ==================== QUẢN LÝ CÂU LUYỆN NÓI (SENTENCES) ====================
export function getSpeakingSentences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SPEAKING_SENTENCES));
      localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION);
      return DEFAULT_SPEAKING_SENTENCES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SPEAKING_SENTENCES));
      localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION);
      return DEFAULT_SPEAKING_SENTENCES;
    }

    // Tự động bổ sung các câu mẫu mới nếu trình duyệt đang lưu cache phiên bản cũ
    if (localStorage.getItem(SEED_VERSION_KEY) !== CURRENT_SEED_VERSION) {
      const existingIds = new Set(parsed.map((item) => item.id));
      const newDefaults = DEFAULT_SPEAKING_SENTENCES.filter((d) => !existingIds.has(d.id));
      const merged = newDefaults.length > 0 ? [...parsed, ...newDefaults] : parsed;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION);
      return merged;
    }
    return parsed;
  } catch (err) {
    console.warn('Lỗi đọc speaking sentences từ localStorage:', err);
    return DEFAULT_SPEAKING_SENTENCES;
  }
}

export function saveSpeakingSentences(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event('tl_speaking_sentences_updated'));
    return true;
  } catch (err) {
    console.error('Lỗi lưu speaking sentences:', err);
    return false;
  }
}

export function addSpeakingSentence(sentenceObj) {
  const current = getSpeakingSentences();
  const newId = `s_${Date.now()}`;
  const newItem = {
    id: newId,
    topic: sentenceObj.topic || 'DAILY',
    level: sentenceObj.level || 'A1',
    sentence: (sentenceObj.sentence || '').trim(),
    ipa: (sentenceObj.ipa || '').trim(),
    ipaWords: sentenceObj.ipaWords && typeof sentenceObj.ipaWords === 'object' ? sentenceObj.ipaWords : {},
    translation: (sentenceObj.translation || '').trim(),
    tips: (sentenceObj.tips || '').trim(),
  };
  const updated = [newItem, ...current];
  saveSpeakingSentences(updated);
  return newItem;
}

export function updateSpeakingSentence(id, updatedFields) {
  const current = getSpeakingSentences();
  const updated = current.map((item) => {
    if (item.id === id) {
      return { ...item, ...updatedFields };
    }
    return item;
  });
  saveSpeakingSentences(updated);
  return updated;
}

export function deleteSpeakingSentence(id) {
  const current = getSpeakingSentences();
  const updated = current.filter((item) => item.id !== id);
  saveSpeakingSentences(updated);
  return updated;
}

export function resetSpeakingSentences() {
  saveSpeakingSentences(DEFAULT_SPEAKING_SENTENCES);
  saveSpeakingTopics(DEFAULT_SPEAKING_TOPICS);
  return DEFAULT_SPEAKING_SENTENCES;
}
