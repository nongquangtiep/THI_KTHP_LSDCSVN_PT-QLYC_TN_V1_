# LMS ÔN TẬP - HỆ THỐNG TRẮC NGHIỆM ĐA MÔN HỌC & GIÁM SÁT REALTIME

Hệ thống **LMS Ôn Tập** tương tác phản hồi tức thì tích hợp **Ngân Hàng Đề Đa Môn Học**, **Thi Thử KTHP 50 Câu** và **Bảng Xếp Hạng Online Đồng Bộ Realtime Đa Thiết Bị**.

---

## ⚡ CÁC TÍNH NĂNG MỚI NỔI BẬT

### 1. 🌐 Bảng Xếp Hạng Online Đồng Bộ Thời Gian Thực (Multi-Device Shared Leaderboard)
- **Ai vào cũng thấy được vị trí của mình**: Khi bất kỳ học viên nào hoàn thành bài thi trên máy tính, điện thoại hay tablet của họ, kết quả lập tức được đồng bộ lên máy chủ đám mây (Firebase Realtime Database hoàn toàn miễn phí).
- **Xem thứ hạng chung toàn mạng**: Mở Bảng xếp hạng (`🏆`), bạn sẽ thấy ngay danh sách thứ hạng của TẤT CẢ các học viên từ khắp các máy khác cùng tham gia.
- **Tự động nhận diện thiết bị & Đánh dấu vị trí**:
  - Tự động ghim banner nổi bật: **"🎯 Thứ hạng của bạn: Hạng #X / N học viên • Điểm: ... • Độ chính xác: ...%"**
  - Đánh dấu nhãn **"Bạn"** và viền nổi bật tại vị trí của bạn trên Bục vinh danh Podium (🥇 🥈 🥉) hoặc trong Bảng điểm.
  - Khi có học viên mới nộp bài, thứ hạng trên màn hình của tất cả mọi người sẽ tự động cập nhật ngay lập tức mà không cần bấm F5 tải lại trang.

### 2. 📚 Ngân Hàng Câu Hỏi Đa Môn Học (Question Bank)
Hỗ trợ chọn và chuyển đổi nhanh giữa các môn học trong thư mục `Ngân Hàng Câu Hỏi`:
1. 🏛️ **Lịch sử ĐCSVN**: Đã có sẵn 45 câu hỏi chuẩn trích xuất từ tài liệu Word gốc `Bài 1.docx` (đáp án bôi đỏ là đáp án đúng, hỗ trợ cả câu 1 đáp án và nhiều đáp án).
2. 🌐 **Công nghệ mạng LAN**: Đã dựng sẵn giao diện & cấu trúc, sẵn sàng tiếp nhận đề.
3. ⚙️ **Phát triển ứng dụng phân tán**: Đã dựng sẵn giao diện & cấu trúc, sẵn sàng tiếp nhận đề.
4. 📊 **Phân tích và Quản lý yêu cầu**: Đã dựng sẵn giao diện & cấu trúc, sẵn sàng tiếp nhận đề.

---

## 📥 HƯỚNG DẪN CUNG CẤP & NẠP ĐỀ THI TỪ FILE WORD CHO CÁC MÔN

Khi bạn có câu hỏi cho bất kỳ môn học nào:
1. Mở thư mục `d:\Bài Kiểm Tra LMS\TN\Ngân Hàng Câu Hỏi\`
2. Thả file tài liệu Word (`.docx`) vào thư mục môn học tương ứng:
   - `Công nghệ mạng LAN\` (ví dụ: `Bài 1.docx`, `Chương 1.docx`,...)
   - `Phát triển ứng dụng phân tán\`
   - `Phân tích và Quản lý yêu cầu\`
   - `Lịch sử ĐCSVN\`
3. **Quy ước trong file Word**:
   - Mỗi câu ghi rõ: `Câu 1: ...`, `Câu 2: ...`
   - Các phương án ghi rõ: `A. ...`, `B. ...`, `C. ...`, `D. ...`
   - **Đáp án đúng chỉ cần bôi màu đỏ** (hệ thống tự động phát hiện mã màu đỏ chính xác 100%).
4. Chạy lệnh nạp tự động trong PowerShell / Terminal:
   ```powershell
   python import_bank.py
   ```
   Hệ thống sẽ tự động quét toàn bộ các thư mục con, trích xuất tất cả câu hỏi và cập nhật ngay lập tức lên web!

---

## ☁️ HƯỚNG DẪN 3 BƯỚC BẬT ĐỒNG BỘ BXH ONLINE (MIỄN PHÍ 100%)

Để học viên ở các máy khác nhau (kể cả dùng điện thoại hoặc mạng ngoài) cùng thấy điểm của nhau trên BXH Online, bạn chỉ cần liên kết một dự án Firebase miễn phí (mất 2 phút):

1. **Bước 1**: Truy cập [https://console.firebase.google.com](https://console.firebase.google.com) và đăng nhập tài khoản Google. Bấm **"Add project"** (Tạo dự án mới, đặt tên tùy ý, ví dụ `quiz-lms`).
2. **Bước 2**:
   - Ở thanh menu bên trái, vào **Build** -> chọn **Realtime Database**.
   - Bấm nút **Create Database** -> Chọn vị trí (ví dụ `Singapore` hoặc `United States`) -> Chọn **Start in test mode** -> Bấm **Enable**.
3. **Bước 3**:
   - Bấm vào biểu tượng **Bánh răng cài đặt (Project settings)** ở góc trên bên trái.
   - Tại mục **Your apps**, bấm vào biểu tượng Web (`</>`) để đăng ký ứng dụng Web.
   - Copy đoạn mã `firebaseConfig = { apiKey: "...", ... }` và dán thay thế vào file `firebase-config.js` trong thư mục dự án.

> **Ghi chú**: Nếu chưa cấu hình Firebase, hệ thống vẫn hoạt động 100% trơn tru ở chế độ **Cục bộ (Offline)**, điểm số sẽ lưu an toàn trong trình duyệt của máy hiện tại.

---

## 📊 BẢNG ĐIỀU KHIỂN GIÁM SÁT GIÁO VIÊN (ADMIN LIVE TRACKER)

- Mở file `admin.html` trên trình duyệt (hoặc bấm vào biểu tượng `📊` trên thanh tiêu đề của trang chính).
- **Mật khẩu đăng nhập mặc định**: `admin123` (có thể đổi trong `firebase-config.js`).
- **Tính năng giám sát giáo viên**:
  - **Live Tracker**: Xem trực tiếp danh sách học viên đang làm bài theo thời gian thực (đang ở câu số mấy, điểm hiện tại, số câu đúng/sai, chuỗi đúng).
  - **Bảng Xếp Hạng Toàn Mạng**: Xếp thứ hạng từ cao xuống thấp của toàn bộ người thi.
  - **Xuất báo cáo Excel / CSV**: Bấm nút `📥 Xuất Excel/CSV` để tải file tổng kết kết quả thi.

---

## 🚀 CÁCH KHỞI CHẠY TRANG WEB

### Cách 1: Mở trực tiếp (Nhanh nhất)
Nhấp đúp chuột vào file `run_app.bat` hoặc mở thẳng file `index.html`.

### Cách 2: Chạy qua Local Web Server
```powershell
python -m http.server 8080
```
Sau đó truy cập: `http://localhost:8080` trên trình duyệt.
