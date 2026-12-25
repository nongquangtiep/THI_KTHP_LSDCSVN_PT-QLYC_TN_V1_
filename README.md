# 🎓 LMS ÔN TẬP - HỆ THỐNG LUYỆN THI & THI THỬ KTHP

Ứng dụng web **LMS Ôn Tập** - Bấm chọn là biết ngay kết quả Đúng / Sai, tích hợp Thi thử KTHP 50 câu thang điểm 10, hỗ trợ đầy đủ các dạng bài tập tương tác hiện đại.

Hỗ trợ giao diện Responsive chuyên nghiệp trên cả **Điện thoại di động (Mobile App UI)** và **Máy tính (Desktop)**.

---

## 🌟 ĐẶC ĐIỂM NỔI BẬT

- **Hỗ trợ đầy đủ 5 dạng bài tập chuẩn**:
  1. Trắc nghiệm 1 đáp án đúng (*Single Choice*)
  2. Trắc nghiệm nhiều đáp án đúng (*Multiple Choice*)
  3. Đúng / Sai theo mệnh đề (*True / False*)
  4. Kéo thả ghép vế tương ứng (*Drag & Drop Match*)
  5. Kéo thả phân loại 2 cột (*Drag & Drop Categorize*)
- **Tối ưu hóa đặc biệt cho điện thoại di động**:
  - Thanh Header 2 tầng hiển thị đầy đủ công cụ và điểm số không bị tràn viền.
  - Thao tác 1 chạm cho câu hỏi ghép vế và phân loại (chạm đáp án là các ô trống tự phát sáng, chạm để gắn vào).
  - Thanh điều hướng đáy màn hình (*Sticky Bottom Navigation*) giúp ngón tay cái dễ dàng chuyển câu.
- **Tính năng phong phú**:
  - Chế độ Sáng / Tối (*Light / Dark Theme*)
  - Âm thanh vui nhộn (*Web Audio API*)
  - Pháo hoa chúc mừng (*Canvas Confetti*)
  - Chuỗi đúng liên tiếp (*🔥 Streak Counter*)
  - Bảng xếp hạng (*Leaderboard*) & Lịch sử làm bài (*History*)
  - Xem lại chi tiết các câu làm sai và ôn lại riêng câu sai

---

## 🚀 HƯỚNG DẪN SỬ DỤNG

### Cách 1: Chạy trực tiếp
Nhấp đúp chuột vào file `index.html` hoặc `run_app.bat` trên Windows để mở ngay trong trình duyệt mà không cần cài đặt.

### Cách 2: Chạy qua Live Server / Python
```bash
python -m http.server 5500
```
Truy cập: `http://localhost:5500`

---

## 📂 CẤU TRÚC DỰ ÁN

- `index.html`: Cấu trúc trang web và giao diện ứng dụng.
- `style.css`: Toàn bộ phong cách thiết kế Quizizz, giao diện di động responsive, dark/light theme.
- `script.js`: Logic câu hỏi, tính điểm, âm thanh, lịch sử, bảng xếp hạng, tương tác kéo thả.
- `questions.json`: File dữ liệu câu hỏi định dạng JSON.
- `questions-data.js`: File dữ liệu câu hỏi nhúng trực tiếp dạng JS (hỗ trợ mở offline qua file:// không bị lỗi CORS).
- `run_app.bat`: Phím tắt chạy nhanh trên Windows.
