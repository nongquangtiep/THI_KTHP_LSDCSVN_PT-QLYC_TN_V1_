/**
 * =====================================================================
 * REALTIME SYNC MODULE - ĐỒNG BỘ REALTIME ĐA THIẾT BỊ CHO HỆ THỐNG QUIZ
 * =====================================================================
 * - Đồng bộ Bảng Xếp Hạng Online giữa tất cả học viên trên các máy khác nhau
 * - Giám sát tiến độ làm bài theo thời gian thực (Live Tracker)
 * - Tự động nhận diện thiết bị hiện tại và đánh dấu vị trí của học viên
 */

(function(window) {
  'use strict';

  let db = null;
  let isInitialized = false;
  let isConnected = false;
  let currentSessionId = null;
  let currentRoom = 'quiz_chung';
  let activeLeaderboardListenerRef = null;
  let activeLeaderboardCallback = null;
  let lastProgressUpdate = 0;

  // Lấy hoặc tạo ID người chơi duy nhất cho thiết bị này
  function getOrCreatePlayerId() {
    let pid = localStorage.getItem('cnxhkh_player_id');
    if (!pid) {
      pid = 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);
      localStorage.setItem('cnxhkh_player_id', pid);
    }
    return pid;
  }

  // Khởi tạo kết nối Firebase
  function initFirebase() {
    if (isInitialized) return true;

    if (!window.isFirebaseConfigured || !window.isFirebaseConfigured()) {
      console.info('[RealtimeSync] Firebase chưa được cấu hình khóa thật. Sử dụng bộ nhớ cục bộ.');
      return false;
    }

    if (typeof firebase === 'undefined') {
      console.warn('[RealtimeSync] Thư viện Firebase SDK chưa được tải.');
      return false;
    }

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(window.FIREBASE_CONFIG);
      }
      db = firebase.database();
      isInitialized = true;

      // Lắng nghe trạng thái kết nối mạng
      db.ref('.info/connected').on('value', function(snap) {
        isConnected = snap.val() === true;
        window.dispatchEvent(new CustomEvent('quiz-connection-change', {
          detail: { isConnected: isConnected }
        }));
      });

      console.log('[RealtimeSync] Đã kết nối Firebase Realtime Database thành công!');
      return true;
    } catch (err) {
      console.error('[RealtimeSync] Lỗi khởi tạo Firebase:', err);
      return false;
    }
  }

  const RealtimeSync = {
    playerId: getOrCreatePlayerId(),

    isConfigured: function() {
      return typeof window.isFirebaseConfigured === 'function' && window.isFirebaseConfigured();
    },

    isReady: function() {
      if (!isInitialized) initFirebase();
      return isInitialized && db !== null;
    },

    isOnline: function() {
      return isConnected;
    },

    getPlayerId: function() {
      return this.playerId;
    },

    // ================= BẢNG XẾP HẠNG ONLINE =================

    /**
     * Lưu kết quả làm bài lên Bảng Xếp Hạng Online chung
     */
    saveLeaderboardScore: function(entry) {
      if (!this.isReady()) return Promise.resolve(null);

      const subject = entry.subject || 'lich_su_dang';
      const scope = entry.lesson || 'all';
      const entryId = entry.id || ('lb_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5));

      const payload = {
        id: entryId,
        playerId: this.playerId,
        playerName: entry.playerName || 'Học viên',
        studentId: entry.studentId || '',
        className: entry.className || '',
        score: Number(entry.score) || 0,
        percentage: Number(entry.percentage) || 0,
        correctCount: Number(entry.correctCount) || 0,
        wrongCount: Number(entry.wrongCount) || 0,
        totalQuestions: Number(entry.totalQuestions) || 0,
        maxStreak: Number(entry.maxStreak) || 0,
        timeSpent: entry.timeSpent || 0,
        avatar: entry.avatar || '👤',
        subject: subject,
        lesson: String(scope),
        lessonName: entry.lessonName || ('Bài ' + scope),
        dateStr: entry.dateStr || new Date().toLocaleString('vi-VN'),
        timestamp: firebase.database.ServerValue.TIMESTAMP
      };

      // Ghi đồng thời vào đường dẫn theo môn và bài, và đường dẫn toàn bộ
      const updates = {};
      updates[`/leaderboards/${subject}/${scope}/${entryId}`] = payload;
      if (scope !== 'all') {
        updates[`/leaderboards/${subject}/all/${entryId}`] = payload;
      }
      updates[`/leaderboards/global/${entryId}`] = payload;

      return db.ref().update(updates).then(function() {
        console.log('[RealtimeSync] Đã lưu thành công điểm lên BXH Online:', payload.playerName, payload.score);
        return payload;
      }).catch(function(err) {
        console.error('[RealtimeSync] Lỗi khi lưu điểm lên Firebase:', err);
      });
    },

    /**
     * Lắng nghe cập nhật Bảng Xếp Hạng Online theo thời gian thực
     * @param {string} subject - Mã môn học ('lich_su_dang', 'mang_lan',...)
     * @param {string} scope - Phạm vi bài ('all', '1', '2',...)
     * @param {function} callback - Hàm gọi lại khi có dữ liệu mới [array of entries]
     */
    subscribeLeaderboard: function(subject, scope, callback) {
      if (!this.isReady()) {
        callback([]);
        return function() {};
      }

      // Hủy lắng nghe trước đó nếu có
      if (activeLeaderboardListenerRef) {
        activeLeaderboardListenerRef.off('value', activeLeaderboardCallback);
      }

      const targetPath = `/leaderboards/${subject || 'lich_su_dang'}/${scope || 'all'}`;
      const query = db.ref(targetPath).orderByChild('score').limitToLast(100);

      activeLeaderboardCallback = function(snapshot) {
        const list = [];
        const myPid = RealtimeSync.playerId;

        if (snapshot.exists()) {
          snapshot.forEach(function(child) {
            const val = child.val();
            if (val) {
              val.isCurrentPlayer = (val.playerId === myPid);
              list.push(val);
            }
          });
        }

        // Sắp xếp: Điểm cao nhất -> % chính xác cao nhất -> Chuỗi đúng cao nhất
        list.sort(function(a, b) {
          return (b.score - a.score) || 
                 (b.percentage - a.percentage) || 
                 ((b.maxStreak || 0) - (a.maxStreak || 0)) ||
                 ((a.timeSpent || 0) - (b.timeSpent || 0));
        });

        callback(list);
      };

      activeLeaderboardListenerRef = query;
      query.on('value', activeLeaderboardCallback);

      // Trả về hàm hủy đăng ký
      return function unsubscribe() {
        if (activeLeaderboardListenerRef) {
          activeLeaderboardListenerRef.off('value', activeLeaderboardCallback);
          activeLeaderboardListenerRef = null;
          activeLeaderboardCallback = null;
        }
      };
    },

    // ================= GIÁM SÁT TIẾN ĐỘ THỜI GIAN THỰC (LIVE TRACKER) =================

    /**
     * Bắt đầu phiên làm bài mới của học viên
     */
    startSession: function(info) {
      if (!this.isReady()) return null;

      currentRoom = (info && info.room) || (window.QUIZ_REALTIME_SETTINGS && window.QUIZ_REALTIME_SETTINGS.defaultRoom) || 'quiz_chung';
      currentSessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);

      const sessionRef = db.ref(`/rooms/${currentRoom}/sessions/${currentSessionId}`);
      const sessionData = {
        sessionId: currentSessionId,
        playerId: this.playerId,
        playerName: (info && info.playerName) || 'Học viên',
        studentId: (info && info.studentId) || '',
        className: (info && info.className) || '',
        subject: (info && info.subject) || 'lich_su_dang',
        lesson: (info && info.lesson) || 'all',
        status: 'doing', // 'doing', 'finished', 'offline'
        currentQuestion: 1,
        totalQuestions: (info && info.totalQuestions) || 30,
        score: 0,
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        maxStreak: 0,
        startedAt: firebase.database.ServerValue.TIMESTAMP,
        lastActiveAt: firebase.database.ServerValue.TIMESTAMP,
        userAgent: navigator.userAgent
      };

      sessionRef.set(sessionData);

      // Tự động đánh dấu offline nếu mất mạng/tắt trình duyệt
      sessionRef.onDisconnect().update({
        status: 'offline',
        lastActiveAt: firebase.database.ServerValue.TIMESTAMP
      });

      return currentSessionId;
    },

    /**
     * Cập nhật tiến độ sau mỗi câu trả lời (có throttle chống spam)
     */
    updateProgress: function(progress) {
      if (!this.isReady() || !currentSessionId) return;

      const now = Date.now();
      const throttle = (window.QUIZ_REALTIME_SETTINGS && window.QUIZ_REALTIME_SETTINGS.progressThrottleMs) || 1000;
      if (now - lastProgressUpdate < throttle && !progress.force) return;
      lastProgressUpdate = now;

      const updates = {
        currentQuestion: progress.currentQuestion || 1,
        totalQuestions: progress.totalQuestions || 30,
        score: progress.score || 0,
        correctCount: progress.correctCount || 0,
        wrongCount: progress.wrongCount || 0,
        streak: progress.streak || 0,
        maxStreak: progress.maxStreak || 0,
        lastActiveAt: firebase.database.ServerValue.TIMESTAMP
      };

      if (progress.lastAnswer) {
        updates[`answers/q_${progress.lastAnswer.qNum}`] = {
          isCorrect: progress.lastAnswer.isCorrect,
          selectedIdx: progress.lastAnswer.selectedIdx,
          answeredAt: firebase.database.ServerValue.TIMESTAMP
        };
      }

      db.ref(`/rooms/${currentRoom}/sessions/${currentSessionId}`).update(updates);
    },

    /**
     * Kết thúc bài thi
     */
    finishSession: function(summary) {
      if (!this.isReady() || !currentSessionId) return;

      const updates = {
        status: 'finished',
        finalScore: summary.finalScore || summary.score || 0,
        correctCount: summary.correctCount || 0,
        wrongCount: summary.wrongCount || 0,
        percentage: summary.percentage || 0,
        finishedAt: firebase.database.ServerValue.TIMESTAMP,
        lastActiveAt: firebase.database.ServerValue.TIMESTAMP
      };

      db.ref(`/rooms/${currentRoom}/sessions/${currentSessionId}`).update(updates);
    },

    /**
     * Dành cho trang Quản trị (admin.html): Lắng nghe toàn bộ học viên đang làm bài
     */
    listenAdminRoom: function(room, callback) {
      if (!this.isReady()) {
        callback([]);
        return function() {};
      }

      const roomRef = db.ref(`/rooms/${room || currentRoom}/sessions`);
      const onVal = function(snapshot) {
        const sessions = [];
        if (snapshot.exists()) {
          snapshot.forEach(function(child) {
            sessions.push(child.val());
          });
        }
        callback(sessions);
      };

      roomRef.on('value', onVal);
      return function() {
        roomRef.off('value', onVal);
      };
    }
  };

  // Tự động khởi tạo ngay khi tải script nếu Firebase SDK đã sẵn sàng
  if (typeof firebase !== 'undefined') {
    initFirebase();
  }

  window.RealtimeSync = RealtimeSync;
})(window);

