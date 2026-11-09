# HỆ THỐNG TRẮC NGHIỆM LỊCH SỬ ĐẢNG - BÀI 1 (PHONG CÁCH QUIZIZZ)

Ứng dụng web ôn thi trắc nghiệm môn Lịch sử Đảng Cộng sản Việt Nam phong cách Quizizz với **toàn bộ 30 câu hỏi trắc nghiệm** được trích xuất tự động và chuẩn xác 100% từ tài liệu:
- `Bài 1.docx` (30 câu trắc nghiệm 4 phương án A, B, C, D; đáp án bôi đỏ trong tài liệu là đáp án đúng).

---

## ⚡ TÍNH NĂNG NỔI BẬT (PHONG CÁCH QUIZIZZ)

1. **Chọn đáp án là biết ngay kết quả (Instant Feedback)**:
   - Khi bấm vào đáp án A, B, C, D:
     - **Nếu chọn ĐÚNG**: Thẻ lập tức sáng **Xanh lá (Emerald)** rực rỡ, phát âm thanh chúc mừng vui tai (chime), hiệu ứng pháo hoa giấy (confetti), tăng điểm số và tăng chuỗi đúng (**🔥 Streak**).
     - **Nếu chọn SAI**: Thẻ bạn chọn rung nhẹ và chuyển sang **Đỏ**, đồng thời **Đáp án chuẩn đã được bôi đỏ trong tài liệu Word** sẽ lập tức phát sáng **Xanh lá** kèm nhãn `✓ CHÍNH XÁC` để bạn nhận biết và ghi nhớ ngay lập tức!
   - Hiển thị thanh thông báo kết quả tức thì cùng nút **"Câu tiếp theo ➜"** (hoặc bấm phím **Space / Enter**).

2. **Nhận diện chuẩn xác đáp án bôi đỏ trong tài liệu Word**:
   - Tất cả 30 đáp án có định dạng màu chữ đỏ (`C:FF0000`, `RGB:255,0,0`) trong file Word gốc `Bài 1.docx` đã được script parser trích xuất chuẩn xác 100%.
   - Mỗi câu gồm 4 phương án (A, B, C, D) với 1 đáp án đúng duy nhất.

3. **Chế độ luyện tập & Xáo trộn thông minh (Tránh học vẹt)**:
   - **🔀 Đảo câu hỏi (Shuffle Questions)**: Ngẫu nhiên hóa thứ tự xuất hiện của các câu hỏi (1 -> 30) trong bài làm.
   - **🔀 Đảo đáp án (Shuffle Options A-B-C-D)**: Xáo trộn vị trí các phương án lựa chọn trong từng câu hỏi. Đáp án đúng bôi đỏ sẽ liên tục hoán đổi vị trí (khi là A, khi là C, B, D...), buộc người học phải đọc hiểu nội dung chứ không thể học vẹt nhớ vị trí.
   - **Lưu tùy chọn (Persistent Memory)**: Tùy chọn đảo câu hỏi & đảo đáp án được bật mặc định và tự động lưu vào trình duyệt (localStorage).
   - **Tự chuyển câu**: Tự động nhảy sang câu tiếp theo sau khi chọn đáp án đúng.
   - **Xem lại câu sai**: Kết thúc bài thi có thể xem danh sách đối chiếu phương án bạn đã chọn với đáp án chuẩn bôi đỏ, hoặc bấm "Làm lại câu này" để ôn riêng các câu làm sai (đáp án tiếp tục được đảo mới).

4. **Thanh tiến độ & Bảng điều hướng câu hỏi (Drawer Navigator)**:
   - Theo dõi phần trăm hoàn thành bài luyện tập.
   - Bảng danh sách câu hỏi 1 -> 30: Màu xanh cho câu làm đúng, màu đỏ cho câu làm sai, bấm vào số bất kỳ để nhảy ngay tới câu đó.

5. **Phím tắt tiện lợi**:
   - Bấm phím `1`, `2`, `3`, `4` hoặc `A`, `B`, `C`, `D` để chọn đáp án tương ứng.
   - Bấm `Enter`, `Space` hoặc `Mũi tên phải (➜)` để chuyển sang câu tiếp theo.
   - Bấm `Mũi tên trái (⬅)` để quay lại câu trước.

---

## 🚀 HƯỚNG DẪN CHẠY TRANG WEB

### Cách 1: Mở trực tiếp (Không cần cài đặt, nhanh nhất)
1. Trong thư mục dự án, nhấp đúp vào file `run_app.bat` hoặc nhấp đúp trực tiếp vào file `index.html`.
2. Trang web sẽ mở ra ngay trên trình duyệt mặc định.

### Cách 2: Chạy qua Local Server
Mở terminal / PowerShell tại thư mục này và gõ:
```powershell
python -m http.server 8080
```
Sau đó truy cập: `http://localhost:8080` trên trình duyệt.

---

## 📁 CẤU TRÚC CÁC FILE CHÍNH

- `index.html`: Giao diện ứng dụng phong cách Quizizz.
- `style.css`: Toàn bộ hiệu ứng, thiết kế thẻ Quizizz màu sắc, chế độ sáng/tối (Dark/Light Mode).
- `script.js`: Toàn bộ logic tương tác, chấm điểm tức thì, âm thanh Web Audio, pháo hoa confetti, phím tắt.
- `questions.json`: File dữ liệu 30 câu hỏi định dạng JSON.
- `questions-data.js`: File dữ liệu 30 câu hỏi nhúng trực tiếp dạng JS (giúp web chạy mượt mà ngay cả khi mở file offline mà không bị lỗi CORS).
- `build_dataset.py`: Script tự động trích xuất bộ câu hỏi từ file docx.
- `run_app.bat`: Phím tắt mở nhanh trang web trên Windows.
