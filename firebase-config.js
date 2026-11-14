/**
 * =====================================================================
 * CẤU HÌNH ĐỒNG BỘ REALTIME FIREBASE (MIỄN PHÍ 100%)
 * =====================================================================
 * Hệ thống giúp học viên từ nhiều thiết bị khác nhau (máy tính, điện thoại)
 * khi làm xong bài đều đồng bộ điểm lên Bảng Xếp Hạng Online chung,
 * ai vào cũng thấy được vị trí xếp hạng của mình và các bạn khác theo thời gian thực!
 * 
 * HƯỚNG DẪN 3 BƯỚC ĐỂ LẤY THÔNG TIN FIREBASE MIỄN PHÍ:
 * 1. Truy cập https://console.firebase.google.com và bấm "Add project" (Tạo dự án mới).
 * 2. Vào mục "Build" -> "Realtime Database" -> Bấm "Create Database" -> Chọn "Start in test mode".
 * 3. Bấm vào biểu tượng Bánh răng (Project Settings) -> Thêm Web App (biểu tượng </>) -> Copy đoạn `firebaseConfig` dán vào bên dưới.
 */

window.FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-quiz-app.firebaseapp.com",
  databaseURL: "https://your-quiz-app-default-rtdb.firebaseio.com",
  projectId: "your-quiz-app",
  storageBucket: "your-quiz-app.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};

// Cấu hình phòng thi và mật khẩu quản trị viên
window.QUIZ_REALTIME_SETTINGS = {
  // Tên phòng thi mặc định
  defaultRoom: "quiz_chung",
  // Mật khẩu vào trang quản trị giáo viên (admin.html)
  adminPassword: "admin123",
  // Tự động đồng bộ điểm lên đám mây khi hoàn thành bài
  autoSyncLeaderboard: true,
  // Tần suất cập nhật tiến trình làm bài của học viên (ms)
  progressThrottleMs: 1500
};

// Kiểm tra xem Firebase đã được cấu hình với thông tin thật chưa
window.isFirebaseConfigured = function() {
  return window.FIREBASE_CONFIG && 
         window.FIREBASE_CONFIG.apiKey && 
         window.FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY" &&
         window.FIREBASE_CONFIG.databaseURL &&
         window.FIREBASE_CONFIG.databaseURL.indexOf("your-quiz-app") === -1;
};

