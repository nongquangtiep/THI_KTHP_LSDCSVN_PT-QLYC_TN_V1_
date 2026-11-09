/**
 * Quiz Questions Data (Template mẫu chuẩn 5 dạng câu hỏi)
 * Hỗ trợ nạp offline qua file:// và online qua server
 */
window.QUIZ_QUESTIONS = [
  {
    "id": 1,
    "lesson": "Bài 1",
    "lesson_num": 1,
    "q_num": 1,
    "type": "single_choice",
    "question": "Câu 1: [Trắc nghiệm 1 đáp án] Hệ thống trắc nghiệm phong cách Quizizz cung cấp trải nghiệm nào dưới đây?",
    "instruction": "Chọn 1 đáp án đúng nhất (Bấm chọn để biết kết quả tức thì)",
    "options": [
      "A. Phản hồi kết quả Đúng / Sai tức thì ngay khi bấm chọn",
      "B. Không hỗ trợ âm thanh và hiệu ứng",
      "C. Chỉ sử dụng được trên máy tính để bàn",
      "D. Bắt buộc nộp toàn bộ bài mới biết kết quả từng câu"
    ],
    "correct_answers": [
      0
    ],
    "explanation": "Hệ thống hỗ trợ phản hồi kết quả Đúng/Sai tức thì (Instant Feedback), hiển thị màu sắc và âm thanh sinh động."
  },
  {
    "id": 2,
    "lesson": "Bài 1",
    "lesson_num": 1,
    "q_num": 2,
    "type": "multiple_choice",
    "question": "Câu 2: [Trắc nghiệm nhiều đáp án] Những tính năng nào sau đây được hỗ trợ trong hệ thống?",
    "instruction": "Chọn tất cả các đáp án đúng rồi bấm \"Kiểm tra đáp án\"",
    "options": [
      "A. Giao diện tối ưu cho cả máy tính và điện thoại di động",
      "B. Hiệu ứng âm thanh và pháo hoa khi trả lời đúng",
      "C. Bảng xếp hạng và lịch sử làm bài",
      "D. Bắt buộc kết nối Internet liên tục mới sử dụng được"
    ],
    "correct_answers": [
      0,
      1,
      2
    ],
    "explanation": "Hệ thống hỗ trợ responsive mobile & desktop, âm thanh, pháo hoa, bảng xếp hạng và có thể chạy offline hoàn toàn."
  },
  {
    "id": 3,
    "lesson": "Bài 1",
    "lesson_num": 1,
    "q_num": 3,
    "type": "true_false",
    "question": "Câu 3: [Đúng / Sai theo mệnh đề] Đánh giá tính Đúng / Sai của các nhận định dưới đây:",
    "instruction": "Chọn Đúng (✓) hoặc Sai (✕) cho từng mệnh đề bên dưới",
    "items": [
      {
        "statement": "Hệ thống cho phép chuyển đổi chế độ giao diện Sáng (Light) và Tối (Dark).",
        "correct": true
      },
      {
        "statement": "Bạn có thể sử dụng các phím tắt A, B, C, D hoặc 1, 2, 3, 4 trên bàn phím để chọn đáp án.",
        "correct": true
      },
      {
        "statement": "Mỗi câu hỏi chỉ hiển thị được trên màn hình máy tính, không tương thích với điện thoại.",
        "correct": false
      }
    ],
    "explanation": "Hệ thống hỗ trợ chuyển theme Sáng/Tối linh hoạt, phím tắt tiện lợi và giao diện co giãn responsive trên mọi thiết bị."
  },
  {
    "id": 4,
    "lesson": "Bài 1",
    "lesson_num": 1,
    "q_num": 4,
    "type": "drag_drop_match",
    "question": "Câu 4: [Kéo thả ghép vế] Ghép các biểu tượng công cụ tương ứng với tính năng trên thanh Header:",
    "instruction": "Chạm chọn mục ở danh sách bên dưới rồi chạm vào ô tương ứng ở trên để ghép",
    "pairs": [
      {
        "left": "Biểu tượng 🌙 / ☀️",
        "right": "Chuyển đổi chế độ giao diện Sáng / Tối"
      },
      {
        "left": "Biểu tượng 📑 (Danh sách)",
        "right": "Mở bảng điều hướng nhanh tới câu bất kỳ"
      },
      {
        "left": "Biểu tượng 🏆 (Bảng vàng)",
        "right": "Xem danh sách kỷ lục điểm số cao nhất"
      }
    ],
    "options_pool": [
      "Chuyển đổi chế độ giao diện Sáng / Tối",
      "Mở bảng điều hướng nhanh tới câu bất kỳ",
      "Xem danh sách kỷ lục điểm số cao nhất"
    ],
    "explanation": "Các nút trên Header giúp người dùng tùy biến giao diện và theo dõi kết quả luyện tập nhanh chóng."
  },
  {
    "id": 5,
    "lesson": "Bài 1",
    "lesson_num": 1,
    "q_num": 5,
    "type": "drag_drop_categorize",
    "question": "Câu 5: [Kéo thả phân loại 2 cột] Phân loại các tính năng sau vào hai nhóm tương ứng:",
    "instruction": "Chạm chọn mục cần phân loại rồi bấm vào khung cột để xếp (phương án gây nhiễu để nguyên ở ngoài)",
    "categories": [
      {
        "title": "Tính năng Tương tác & Trò chơi hóa (Gamification)",
        "items": [
          "Chuỗi trả lời đúng liên tiếp (Streak 🔥)",
          "Hiệu ứng pháo hoa chúc mừng (Confetti 🎉)"
        ]
      },
      {
        "title": "Tính năng Ôn tập & Thống kê",
        "items": [
          "Bộ lọc câu hỏi theo bài và dạng bài",
          "Xem lại chi tiết danh sách các câu làm sai"
        ]
      }
    ],
    "all_items": [
      {
        "text": "Chuỗi trả lời đúng liên tiếp (Streak 🔥)",
        "category": "Tính năng Tương tác & Trò chơi hóa (Gamification)"
      },
      {
        "text": "Hiệu ứng pháo hoa chúc mừng (Confetti 🎉)",
        "category": "Tính năng Tương tác & Trò chơi hóa (Gamification)"
      },
      {
        "text": "Bộ lọc câu hỏi theo bài và dạng bài",
        "category": "Tính năng Ôn tập & Thống kê"
      },
      {
        "text": "Xem lại chi tiết danh sách các câu làm sai",
        "category": "Tính năng Ôn tập & Thống kê"
      }
    ],
    "explanation": "Hệ thống kết hợp các yếu tố Gamification để tạo hứng thú và công cụ lọc/thống kê để tối ưu hóa hiệu quả ôn luyện."
  }
];
