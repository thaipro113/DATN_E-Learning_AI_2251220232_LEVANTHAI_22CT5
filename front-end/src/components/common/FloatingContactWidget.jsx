import React, { useState, useEffect } from 'react';

export default function FloatingContactWidget({ onOpenAITutor }) {
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isOpenMobile, setIsOpenMobile] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 300) {
        setShowBackToTop(true);
      } else {
        setShowBackToTop(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={`floating-contact-stack no-print ${isOpenMobile ? 'is-open' : 'is-collapsed'}`}>
      {/* Danh sách các nút liên hệ (Zalo, Messenger, Facebook, Phone, Top) */}
      <div className="floating-items-group">
        {/* 1. Nút Zalo Hỗ Trợ Trực Tuyến */}
        <a
          href="https://zalo.me"
          target="_blank"
          rel="noopener noreferrer"
          className="floating-btn zalo-btn"
          title="Chat tư vấn qua Zalo"
        >
          <div className="floating-tooltip">Chat Zalo 24/7</div>
          <div className="floating-icon-inner">
            <span className="zalo-symbol">Zalo</span>
          </div>
        </a>

        {/* 2. Nút Facebook Messenger */}
        <a
          href="https://www.facebook.com/thai.le.101702/"
          target="_blank"
          rel="noopener noreferrer"
          className="floating-btn fb-btn"
          title="Nhắn tin qua Facebook Messenger"
        >
          <div className="floating-tooltip">Nhắn tin Facebook</div>
          <div className="floating-icon-inner">
            <i className="fa-brands fa-facebook-messenger"></i>
          </div>
        </a>

        {/* 3. Nút Trang chủ Facebook */}
        <a
          href="https://www.facebook.com/thai.le.101702/"
          target="_blank"
          rel="noopener noreferrer"
          className="floating-btn fb-home-btn"
          title="Trang chủ Facebook"
        >
          <div className="floating-tooltip">Trang chủ Facebook</div>
          <div className="floating-icon-inner">
            <i className="fa-brands fa-facebook"></i>
          </div>
        </a>

        {/* 4. Nút Gọi Hotline Nhanh */}
        <a
          href="tel:0789006794"
          className="floating-btn phone-btn"
          title="Gọi Hotline tư vấn 0789.006.794"
        >
          <div className="floating-tooltip">Hotline: 0789006794</div>
          <div className="floating-icon-inner">
            <i className="fa-solid fa-phone-volume"></i>
          </div>
        </a>

        {/* 5. Nút Cuộn Lên Đầu Trang */}
        {showBackToTop && (
          <button
            onClick={scrollToTop}
            className="floating-btn top-btn"
            title="Lên đầu trang"
          >
            <div className="floating-tooltip">Lên đầu trang</div>
            <div className="floating-icon-inner">
              <i className="fa-solid fa-arrow-up"></i>
            </div>
          </button>
        )}
      </div>

      {/* 6. Nút Master Toggle (Bật / Tắt danh sách liên hệ trên cả PC và Mobile) */}
      <button
        type="button"
        className="floating-toggle-btn"
        onClick={() => setIsOpenMobile((prev) => !prev)}
        aria-label={isOpenMobile ? 'Đóng menu liên hệ' : 'Mở menu hỗ trợ & liên hệ'}
        title={isOpenMobile ? 'Thu gọn danh sách liên hệ' : 'Mở kênh liên hệ hỗ trợ'}
      >
        <span className="toggle-icon-wrap">
          <i className={`fa-solid ${isOpenMobile ? 'fa-xmark' : 'fa-headset'}`}></i>
        </span>
      </button>
    </div>
  );
}
