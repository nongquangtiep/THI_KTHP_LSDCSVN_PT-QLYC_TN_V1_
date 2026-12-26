/**
 * LMS ÔN TẬP - HỆ THỐNG LUYỆN THI & THI THỬ KTHP TRỰC TUYẾN
 * Tự động nhận diện đáp án bôi đỏ từ file Word và trả kết quả ngay lập tức khi bấm chọn!
 */

// ================= GLOBAL STATE =================
let allQuestions = [];
let activeQuestions = [];
let currentIndex = 0;

let currentSubject = localStorage.getItem('cnx_current_subject') || 'lich_su_dang';
let currentLeaderboardUnsubscribe = null;

// Answer states per question: { [qid]: { isAnswered: bool, isCorrect: bool, userSelection: any } }
let questionStates = {};

let score = 0;
let streak = 0;
let maxStreak = 0;
let soundEnabled = true;
let isShuffleQuestions = localStorage.getItem('cnx_shuffle_questions') !== null
  ? localStorage.getItem('cnx_shuffle_questions') === 'true'
  : true;
let isShuffleOptions = localStorage.getItem('cnx_shuffle_options') !== null
  ? localStorage.getItem('cnx_shuffle_options') === 'true'
  : true;
let isShuffled = isShuffleQuestions || isShuffleOptions;
let currentLesson = 'all'; // 'all', '1', '2', '3', '4', '5', '6'
let currentType = 'all';
let autoAdvanceEnabled = true;
let hasSavedCurrentSessionHistory = false;

// Touch drag state
let touchSelectedChip = null;

// ================= MOCK EXAM & SMART STUDY VAULT STATE =================
const STUDY_VAULT_STORAGE_KEY = 'cnx_study_vault_v1';
let isExamMode = false;
let lastSessionWasExam = false;
let examTimerInterval = null;
let examRemainingSeconds = 0;
let examTotalSeconds = 3000;
let examFlags = {};
let examSubmitConfirmUntil = 0;
let currentSpecialVaultFilter = null; // 'mistakes' | 'bookmarks' | 'unlearned' | null

// ================= AUDIO SYNTHESIZER (WEB AUDIO API) =================
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playSound(type) {
  if (!soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'correct') {
      // High pleasant 3-tone arpeggio (C5 - E5 - G5)
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.18, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.35);
      });
    } else if (type === 'wrong') {
      // Gentle low buzz
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.setValueAtTime(130, now + 0.12);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'streak') {
      // High celebratory chime
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1760, now + 0.25);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  } catch (e) {
    // Fail silently if audio is blocked by browser policy
  }
}

// ================= CONFETTI CANVAS EFFECT =================
const confettiCanvas = document.getElementById('confetti-canvas');
let confettiCtx = confettiCanvas ? confettiCanvas.getContext('2d') : null;
let confettiParticles = [];
let confettiAnimationId = null;

function resizeConfetti() {
  if (confettiCanvas) {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
}
window.addEventListener('resize', resizeConfetti);
resizeConfetti();

function fireConfetti() {
  if (!confettiCtx) return;
  const count = 45;
  const colors = ['#ec4899', '#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4'];
  const centerX = window.innerWidth / 2;
  const centerY = window.innerHeight * 0.4;

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 4 + Math.random() * 8;
    confettiParticles.push({
      x: centerX,
      y: centerY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      size: 5 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      decay: 0.015 + Math.random() * 0.02,
      rotation: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 10
    });
  }

  if (!confettiAnimationId) {
    animateConfetti();
  }
}

function animateConfetti() {
  if (!confettiCtx) return;
  confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

  for (let i = confettiParticles.length - 1; i >= 0; i--) {
    const p = confettiParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.2; // gravity
    p.alpha -= p.decay;
    p.rotation += p.vRot;

    if (p.alpha <= 0) {
      confettiParticles.splice(i, 1);
      continue;
    }

    confettiCtx.save();
    confettiCtx.globalAlpha = p.alpha;
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate((p.rotation * Math.PI) / 180);
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    confettiCtx.restore();
  }

  if (confettiParticles.length > 0) {
    confettiAnimationId = requestAnimationFrame(animateConfetti);
  } else {
    confettiAnimationId = null;
  }
}

// ================= MODERN TOAST NOTIFICATION SYSTEM =================
function showToast(message, type = 'warning', title = null) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = {
    warning: '⚠️',
    error: '❌',
    success: '🎉',
    info: '💡'
  };

  const titles = {
    warning: 'Nhắc nhở',
    error: 'Lỗi',
    success: 'Thành công',
    info: 'Thông báo'
  };

  const toast = document.createElement('div');
  toast.className = `app-toast toast-${type}`;
  toast.innerHTML = `
    <div class="toast-icon">${icons[type] || '💡'}</div>
    <div class="toast-content">
      <div class="toast-title">${title || titles[type] || 'Thông báo'}</div>
      <div class="toast-msg">${escapeHtml(message)}</div>
    </div>
    <button class="toast-close" title="Đóng">&times;</button>
  `;

  let isClosed = false;
  const closeToast = () => {
    if (isClosed) return;
    isClosed = true;
    toast.classList.add('toast-hide');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 260);
  };

  toast.querySelector('.toast-close').addEventListener('click', (e) => {
    e.stopPropagation();
    closeToast();
  });

  toast.addEventListener('click', closeToast);

  container.appendChild(toast);

  // Play gentle buzz for warning
  if (type === 'warning' || type === 'error') {
    playSound('wrong');
  }

  setTimeout(closeToast, 3500);
}

// Graceful fallback: Any legacy window.alert calls are automatically intercepted into modern Toast
window.alert = function(msg) {
  showToast(msg, 'warning', 'Nhắc nhở');
};

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  restoreSavedPreferences();
  await loadQuestionsData();
  initEventListeners();

  if (allQuestions.length === 0 && window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[currentSubject]) {
    renderEmptySubjectArena(window.SUBJECTS_DATABASE[currentSubject]);
  } else {
    applyFiltersAndReset(0);
  }

  // Khởi tạo phiên làm bài realtime nếu có kết nối
  initOrUpdateRealtimeSession();
});

function restoreSavedPreferences() {
  const savedSubject = localStorage.getItem('cnx_current_subject');
  if (savedSubject && window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[savedSubject]) {
    currentSubject = savedSubject;
  }
  document.querySelectorAll('#subject-chips .subject-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.subject === currentSubject);
  });

  const savedLesson = localStorage.getItem('cnx_current_lesson');
  if (savedLesson) {
    currentLesson = savedLesson;
    document.querySelectorAll('#lesson-tabs .tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lesson === savedLesson);
    });
  }

  const savedType = localStorage.getItem('cnx_current_type');
  if (savedType) {
    currentType = savedType;
    const typeSelect = document.getElementById('type-filter');
    if (typeSelect) typeSelect.value = savedType;
  }

  const shuffleQEl = document.getElementById('shuffle-questions-toggle');
  if (shuffleQEl) shuffleQEl.checked = isShuffleQuestions;
  const shuffleOptEl = document.getElementById('shuffle-options-toggle');
  if (shuffleOptEl) shuffleOptEl.checked = isShuffleOptions;
}

// Load questions from window.SUBJECTS_DATABASE or window.QUIZ_QUESTIONS or fetch
async function loadQuestionsData() {
  if (window.SUBJECTS_DATABASE && !window.SUBJECTS_DATABASE[currentSubject]) {
    currentSubject = 'lich_su_dang';
    localStorage.setItem('cnx_current_subject', currentSubject);
  }
  if (window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[currentSubject]) {
    const subObj = window.SUBJECTS_DATABASE[currentSubject];
    allQuestions = subObj.questions || [];
    updateSubjectUI(subObj);
  } else if (window.QUIZ_QUESTIONS && Array.isArray(window.QUIZ_QUESTIONS) && window.QUIZ_QUESTIONS.length > 0) {
    allQuestions = window.QUIZ_QUESTIONS;
  } else {
    try {
      const response = await fetch('questions.json');
      allQuestions = await response.json();
    } catch (e) {
      console.error('Không thể load file questions.json:', e);
      return;
    }
  }
  updateLessonTabCounts();
}

function switchSubject(subjectId) {
  if (!window.SUBJECTS_DATABASE || !window.SUBJECTS_DATABASE[subjectId]) return;
  if (isExamMode) {
    stopExamTimerOnly();
    setExamModeUIVisible(false);
  }
  currentSpecialVaultFilter = null;
  currentSubject = subjectId;
  localStorage.setItem('cnx_current_subject', subjectId);

  document.querySelectorAll('#subject-chips .subject-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.subject === subjectId);
  });

  const subObj = window.SUBJECTS_DATABASE[subjectId];
  allQuestions = subObj.questions || [];
  updateSubjectUI(subObj);

  currentLesson = 'all';
  updateLessonTabCounts();
  updateLessonTabsUI();

  // Reset quiz states
  score = 0;
  streak = 0;
  maxStreak = 0;
  questionStates = {};
  updateScoreboard();

  const summaryScreen = document.getElementById('summary-screen');
  if (summaryScreen) summaryScreen.style.display = 'none';

  const navBar = document.querySelector('.arena-nav-bar');
  if (allQuestions.length === 0) {
    if (navBar) navBar.style.display = 'none';
    hideFeedbackBanner();
    renderEmptySubjectArena(subObj);
  } else {
    if (navBar) navBar.style.display = '';
    applyFiltersAndReset(0);
  }

  initOrUpdateRealtimeSession();
}

function updateSubjectUI(subObj) {
  if (!subObj) return;

  const titleEl = document.getElementById('brand-main-title');
  if (titleEl) {
    titleEl.innerHTML = `<span style="color:var(--primary);">LMS Ôn Tập</span> • ${escapeHtml(subObj.shortName || subObj.name)} <span class="brand-badge" id="brand-total-badge">${allQuestions.length} Câu Chuẩn</span>`;
  }
  document.title = `LMS Ôn Tập - ${subObj.name}`;
  const subTitleEl = document.getElementById('brand-main-subtitle');
  if (subTitleEl && subObj.description) {
    subTitleEl.textContent = subObj.description;
  }

  // Cập nhật số lượng câu trên badge các môn
  if (window.SUBJECTS_DATABASE) {
    const badgeLsd = document.getElementById('badge-sub-lsd');
    const badgeYc = document.getElementById('badge-sub-yc');

    if (badgeLsd && window.SUBJECTS_DATABASE['lich_su_dang']) {
      badgeLsd.textContent = `${(window.SUBJECTS_DATABASE['lich_su_dang'].questions || []).length} câu`;
    }
    if (badgeYc && window.SUBJECTS_DATABASE['ql_yeu_cau']) {
      const qLen = (window.SUBJECTS_DATABASE['ql_yeu_cau'].questions || []).length;
      badgeYc.textContent = qLen > 0 ? `${qLen} câu` : 'Chờ nạp đề';
    }
  }
}

function renderEmptySubjectArena(subObj) {
  const arena = document.getElementById('quizizz-arena');
  const heroCard = document.getElementById('question-hero-card');
  const summaryScreen = document.getElementById('summary-screen');
  const navBar = document.querySelector('.arena-nav-bar');
  if (summaryScreen) summaryScreen.style.display = 'none';
  if (arena) arena.style.display = 'flex';
  if (navBar) navBar.style.display = 'none';
  if (!heroCard) return;

  heroCard.innerHTML = `
    <div class="subject-empty-arena">
      <div class="empty-arena-icon">${subObj.icon || '📚'}</div>
      <div class="empty-arena-title">Môn: ${escapeHtml(subObj.name)}</div>
      <div class="empty-arena-desc">
        Hệ thống đã thiết kế sẵn sàng giao diện cho môn học này!
        <br>Thư mục ngân hàng đề: <strong style="color:var(--primary);">${escapeHtml(subObj.folder)}</strong>
      </div>
      <div class="empty-arena-steps">
        <strong>📋 Hướng dẫn nạp câu hỏi cho môn này:</strong>
        <ol>
          <li>Bạn chỉ cần gửi file tài liệu Word (<code>.docx</code>) hoặc nội dung câu hỏi trắc nghiệm (đáp án đúng bôi đỏ).</li>
          <li>Lưu file vào thư mục: <code>Ngân Hàng Câu Hỏi\\${escapeHtml(subObj.folder)}\\</code></li>
          <li>Chạy lệnh: <code>python import_bank.py</code> để nạp tự động vào giao diện làm bài!</li>
        </ol>
      </div>
      <div style="display:flex; justify-content:center; gap:0.75rem; flex-wrap:wrap;">
        <button class="btn-action" onclick="switchSubject('lich_su_dang')" style="background:#4f46e5; color:white; border:none; padding:0.65rem 1.25rem; border-radius:10px; font-weight:700; cursor:pointer;">
          🏛️ Làm môn Lịch sử ĐCSVN
        </button>
        <button class="btn-action" onclick="switchSubject('ql_yeu_cau')" style="background:#0ea5e9; color:white; border:none; padding:0.65rem 1.25rem; border-radius:10px; font-weight:700; cursor:pointer;">
          📊 Làm môn PT & Quản lý yêu cầu
        </button>
        <a href="admin.html" target="_blank" class="btn-admin-link">
          📊 Bảng giám sát học viên realtime (Admin)
        </a>
      </div>
    </div>
  `;
}

function initOrUpdateRealtimeSession() {
  if (window.RealtimeSync && window.RealtimeSync.isReady()) {
    window.RealtimeSync.startSession({
      playerName: getPlayerName(),
      subject: currentSubject,
      lesson: currentLesson,
      totalQuestions: (activeQuestions && activeQuestions.length) || (allQuestions && allQuestions.length) || 30
    });
  }
}

function updateLessonTabsUI() {
  document.querySelectorAll('#lesson-tabs .tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lesson === currentLesson);
  });
  updateAppSelectors();
}

function updateAppSelectors() {
  const mainSubSelect = document.getElementById('main-subject-select') || document.getElementById('mobile-subject-select');
  const mainLessonSelect = document.getElementById('main-lesson-select') || document.getElementById('mobile-lesson-select');
  const subBadge = document.getElementById('unified-subject-badge');
  const lessonBadge = document.getElementById('unified-lesson-badge');

  if (mainSubSelect) {
    if (window.SUBJECTS_DATABASE) {
      Array.from(mainSubSelect.options).forEach(opt => {
        const sub = window.SUBJECTS_DATABASE[opt.value];
        if (sub) {
          const qCount = (sub.questions || []).length;
          const countLabel = qCount > 0 ? `${qCount} câu` : 'Chờ đề';
          opt.textContent = `${sub.icon || '📚'} ${sub.name} (${countLabel})`;
        }
      });
    }
    mainSubSelect.value = currentSubject;
  }

  if (subBadge) {
    subBadge.textContent = `${allQuestions.length} câu`;
  }

  if (mainLessonSelect) {
    const vault = getStudyVault();
    const masteredSet = new Set((vault.mastered && vault.mastered[currentSubject]) || []);
    let lessonOptionsHtml = `<option value="all">Tất cả bài (${allQuestions.length} câu)</option>`;
    if (window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[currentSubject]) {
      const sub = window.SUBJECTS_DATABASE[currentSubject];
      (sub.lessons || []).forEach(l => {
        if (l.id !== 'all') {
          const lQs = allQuestions.filter(q => String(q.lesson_num) === String(l.id));
          const mCnt = lQs.filter(q => masteredSet.has(q.id)).length;
          const mSuffix = mCnt > 0 ? ` • Thuộc ${mCnt}/${l.count || lQs.length}` : '';
          lessonOptionsHtml += `<option value="${l.id}">${escapeHtml(l.name)} (${l.count || 0} câu${mSuffix})</option>`;
        }
      });
    } else {
      for (let i = 1; i <= 6; i++) {
        const count = allQuestions.filter(q => q.lesson_num === i).length;
        lessonOptionsHtml += `<option value="${i}">Bài ${i} (${count} câu)</option>`;
      }
    }
    mainLessonSelect.innerHTML = lessonOptionsHtml;
    const validVals = Array.from(mainLessonSelect.options).map(o => o.value);
    if (!validVals.includes(String(currentLesson))) {
      currentLesson = 'all';
    }
    mainLessonSelect.value = currentLesson;
  }

  updateStudyHubBadges();

  if (lessonBadge) {
    if (currentLesson === 'all') {
      lessonBadge.textContent = `Tất cả (${allQuestions.length})`;
    } else {
      const selectedCount = allQuestions.filter(q => String(q.lesson_num) === String(currentLesson) || String(q.lesson) === String(currentLesson)).length;
      lessonBadge.textContent = `Bài ${currentLesson} (${selectedCount})`;
    }
  }
}

function updateLessonTabCounts() {
  const countAllEl = document.getElementById('count-all');
  if (countAllEl) countAllEl.textContent = allQuestions.length;
  const brandBadge = document.getElementById('brand-total-badge');
  if (brandBadge) brandBadge.textContent = `${allQuestions.length} Câu Chuẩn`;
  for (let i = 1; i <= 10; i++) {
    const el = document.getElementById(`count-b${i}`);
    if (el) {
      const count = allQuestions.filter(q => q.lesson_num === i).length;
      el.textContent = count;
    }
  }
  const countTxEl = document.getElementById('count-tx');
  if (countTxEl) {
    countTxEl.textContent = allQuestions.filter(q => q.is_thuong_xuyen).length;
  }
  updateAppSelectors();
}

// ================= THEME =================
function initTheme() {
  const saved = localStorage.getItem('cnx_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeIcon(saved);
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('cnx_theme', next);
  updateThemeIcon(next);
}

function updateThemeIcon(t) {
  const icon = document.getElementById('theme-icon');
  if (icon) icon.textContent = t === 'dark' ? '☀️' : '🌙';
}

// ================= FILTER & SHUFFLE =================
function applyFiltersAndReset(targetIndex = 0) {
  if (isExamMode) {
    stopExamTimerOnly();
    setExamModeUIVisible(false);
  }
  lastSessionWasExam = false;
  examFlags = {};

  let filtered = allQuestions;
  if (currentSpecialVaultFilter === 'mistakes') {
    const mistakeMap = (getStudyVault().mistakes || {})[currentSubject] || {};
    const mistakeIds = new Set(Object.keys(mistakeMap).map(Number));
    filtered = filtered.filter(q => mistakeIds.has(q.id));
  } else if (currentSpecialVaultFilter === 'bookmarks') {
    const bmIds = new Set(((getStudyVault().bookmarks || {})[currentSubject] || []).map(Number));
    filtered = filtered.filter(q => bmIds.has(q.id));
  } else if (currentSpecialVaultFilter === 'unlearned') {
    const masteredIds = new Set(((getStudyVault().mastered || {})[currentSubject] || []).map(Number));
    filtered = filtered.filter(q => !masteredIds.has(q.id));
  } else if (currentLesson === 'tx') {
    filtered = filtered.filter(q => q.is_thuong_xuyen);
  } else if (currentLesson !== 'all') {
    const lnum = parseInt(currentLesson);
    filtered = filtered.filter(q => q.lesson_num === lnum);
  }

  if (currentType !== 'all') {
    if (currentType === 'drag_drop') {
      filtered = filtered.filter(q => q.type.startsWith('drag_drop'));
    } else {
      filtered = filtered.filter(q => q.type === currentType);
    }
  }

  activeQuestions = JSON.parse(JSON.stringify(filtered));

  if (isShuffleQuestions) {
    shuffleArray(activeQuestions);
  }

  if (isShuffleOptions) {
    activeQuestions.forEach(q => {
      if (q.type === 'single_choice' || q.type === 'multiple_choice') {
        shuffleQuestionOptions(q);
      } else if (q.type === 'true_false' && q.items) {
        shuffleArray(q.items);
      } else if (q.type === 'drag_drop_match' && q.options_pool) {
        shuffleArray(q.options_pool);
      } else if (q.type === 'drag_drop_categorize' && q.all_items) {
        shuffleArray(q.all_items);
      }
    });
  }

  // Reset state for new set
  questionStates = {};
  score = 0;
  streak = 0;
  maxStreak = 0;
  hasSavedCurrentSessionHistory = false;
  updateScoreboard();

  currentIndex = Math.min(targetIndex, Math.max(0, activeQuestions.length - 1));
  document.getElementById('summary-screen').style.display = 'none';
  document.getElementById('quizizz-arena').style.display = 'flex';

  renderCurrentQuestion();
  renderDrawerGrid();
  updateProgressUI();
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function shuffleQuestionOptions(q) {
  if (!q.options || q.options.length < 2) return;
  const originalPairs = q.options.map((opt, idx) => ({
    text: opt.replace(/^[A-Z]\.\s*/, ''),
    isCorrect: q.correct_answers.includes(idx)
  }));
  shuffleArray(originalPairs);
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  q.options = originalPairs.map((p, idx) => `${letters[idx]}. ${p.text}`);
  q.correct_answers = originalPairs
    .map((p, idx) => p.isCorrect ? idx : -1)
    .filter(idx => idx !== -1);
}

// ================= RENDER CURRENT QUESTION HERO CARD =================
function renderCurrentQuestion() {
  if (activeQuestions.length === 0) {
    const isTotallyEmpty = allQuestions.length === 0;
    document.getElementById('question-hero-card').innerHTML = `
      <div style="text-align:center; padding:3rem 1rem; color:var(--text-muted);">
        <div style="font-size:3rem; margin-bottom:1rem;">${isTotallyEmpty ? '📂' : '🔍'}</div>
        <h3>${isTotallyEmpty ? 'Chưa có câu hỏi nào' : 'Không có câu hỏi nào khớp với bộ lọc'}</h3>
        <p>${isTotallyEmpty ? 'Bộ câu hỏi hiện đang trống. Vui lòng thêm câu hỏi vào questions.json hoặc questions-data.js.' : 'Vui lòng chọn bộ lọc khác để làm bài.'}</p>
      </div>
    `;
    const headerLabel = document.getElementById('header-progress-label');
    if (headerLabel) headerLabel.textContent = 'Câu 0 / 0';
    const arenaLabel = document.getElementById('arena-counter-text');
    if (arenaLabel) arenaLabel.textContent = 'Câu 0 / 0';
    const prevBtn = document.getElementById('btn-prev-q');
    if (prevBtn) prevBtn.disabled = true;
    const nextBtn = document.getElementById('btn-next-q');
    if (nextBtn) nextBtn.disabled = true;
    hideFeedbackBanner();
    return;
  }

  const q = activeQuestions[currentIndex];
  const heroCard = document.getElementById('question-hero-card');
  const typeLabel = getTypeLabel(q.type);

  // Card Header Meta
  const txBadge = q.is_thuong_xuyen
    ? `<span class="badge-tx-pill">${q.test_group && q.test_group.includes('1') ? '⚡ KT Thường Xuyên 1' : '⚡ KT Thường Xuyên 2'}</span>`
    : '';

  const shuffleOptBadge = isShuffleOptions
    ? `<span class="badge-shuffle-pill" title="Thứ tự các phương án A, B, C, D đã được xáo trộn ngẫu nhiên">🔀 Đã đảo đáp án</span>`
    : '';

  const starred = isQuestionBookmarked(q.id);
  const flagged = Boolean(examFlags[q.id]);
  const flagBtnHtml = isExamMode
    ? `<button class="hero-action-pill ${flagged ? 'is-flagged' : ''}" id="btn-flag-current-q" title="Đặt cờ đánh dấu câu đang phân vân để xem lại trước khi nộp (Phím F)">
         <span>🚩</span><span>${flagged ? 'Đã đặt cờ' : 'Đặt cờ'}</span>
       </button>`
    : '';

  heroCard.innerHTML = `
    <div class="hero-meta">
      <div class="hero-meta-left">
        <span class="badge-lesson-pill">${q.lesson} - Câu ${q.q_num}</span>
        ${txBadge}
        <span class="badge-type-pill">${typeLabel}</span>
        ${shuffleOptBadge}
      </div>
      <div class="hero-meta-right">
        <button class="hero-action-pill ${starred ? 'is-starred' : ''}" id="btn-star-current-q" title="Lưu vào tủ câu khó để ôn lại nhanh trước giờ thi (Phím S)">
          <span>${starred ? '★' : '☆'}</span><span>${starred ? 'Đã lưu' : 'Lưu câu'}</span>
        </button>
        ${flagBtnHtml}
        <div class="question-counter-pill">Câu ${currentIndex + 1} / ${activeQuestions.length}</div>
      </div>
    </div>
    <div class="hero-question-title">${escapeHtml(q.question)}</div>
    <div class="hero-instruction">⚡ ${escapeHtml(isExamMode ? 'Chế độ Thi thử: Chọn/nhập đáp án (có thể thay đổi trước khi bấm Nộp bài)' : (q.instruction || ''))}</div>
    <div class="hero-body" id="hero-body"></div>
  `;

  document.getElementById('btn-star-current-q')?.addEventListener('click', () => {
    toggleQuestionBookmark(q);
  });
  document.getElementById('btn-flag-current-q')?.addEventListener('click', () => {
    toggleExamFlag(q);
  });

  const heroBody = document.getElementById('hero-body');

  // Render question based on type
  if (q.type === 'single_choice' || q.type === 'multiple_choice') {
    renderQuizizzChoice(heroBody, q);
  } else if (q.type === 'true_false') {
    renderQuizizzTrueFalse(heroBody, q);
  } else if (q.type === 'drag_drop_match') {
    renderQuizizzDragDropMatch(heroBody, q);
  } else if (q.type === 'drag_drop_categorize') {
    renderQuizizzDragDropCategorize(heroBody, q);
  }

  // Check if this question was already answered
  const state = questionStates[q.id];
  if (state && state.isAnswered) {
    showAnsweredState(q, state);
  } else {
    hideFeedbackBanner();
  }

  // Update navigation buttons
  document.getElementById('btn-prev-q').disabled = currentIndex === 0;
  document.getElementById('btn-next-q').disabled = currentIndex === activeQuestions.length - 1;
  document.getElementById('arena-counter-text').textContent = `Câu ${currentIndex + 1} / ${activeQuestions.length}`;
  document.getElementById('header-progress-label').textContent = `Câu ${currentIndex + 1} / ${activeQuestions.length}`;

  updateDrawerCurrentHighlight();
}

function getTypeLabel(t) {
  switch (t) {
    case 'single_choice': return '1 Đáp Án Đúng';
    case 'multiple_choice': return 'Nhiều Đáp Án Đúng';
    case 'true_false': return 'Đúng / Sai Theo Mệnh Đề';
    case 'drag_drop_match': return 'Kéo Thả Ghép Vế';
    case 'drag_drop_categorize': return 'Phân Loại 2 Cột';
    default: return 'Trắc Nghiệm';
  }
}

// ================= TYPE 1: SINGLE & MULTIPLE CHOICE (QUIZIZZ CARDS) =================
function renderQuizizzChoice(container, q) {
  const isMulti = q.type === 'multiple_choice';
  const grid = document.createElement('div');
  grid.className = 'qz-options-grid';

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const savedState = questionStates[q.id];
  const userMultiSelections = Array.isArray(savedState?.userSelection) ? savedState.userSelection : [];
  if (isMulti && !savedState?.isAnswered) {
    multiSelectionBuffer = [...userMultiSelections];
  }

  q.options.forEach((optText, optIdx) => {
    const btn = document.createElement('div');
    btn.className = `qz-option-btn opt-${optIdx % 4}`;
    btn.id = `qz-opt-${optIdx}`;

    if (isExamMode && !savedState?.isAnswered) {
      if (!isMulti && savedState?.userSelection === optIdx) {
        btn.classList.add('qz-exam-selected');
      } else if (isMulti && userMultiSelections.includes(optIdx)) {
        btn.classList.add('qz-multi-selected');
      }
    }

    // Clean text (remove old label if duplicated)
    const cleanText = optText.replace(/^[A-Z]\.\s*/, '');
    const letter = letters[optIdx] || `${optIdx + 1}`;

    btn.innerHTML = `
      <div class="qz-letter">${letter}</div>
      <div class="qz-text">${escapeHtml(cleanText)}</div>
    `;

    // Click handler: INSTANT FEEDBACK in Practice Mode, or DRAFT SAVE in Mock Exam Mode!
    btn.addEventListener('click', () => {
      if (questionStates[q.id]?.isAnswered) return;

      if (isExamMode) {
        handleExamChoiceDraft(q, optIdx, isMulti);
        return;
      }

      if (!isMulti) {
        // Single Choice: Instant answer!
        handleSingleChoiceAnswer(q, optIdx);
      } else {
        // Multi Choice: toggle selection
        handleMultiChoiceToggle(q, optIdx, btn);
      }
    });

    grid.appendChild(btn);
  });

  container.appendChild(grid);

  // If multiple choice (and NOT in exam mode), add Submit Check button
  if (isMulti && !isExamMode) {
    const checkBtnWrapper = document.createElement('div');
    checkBtnWrapper.style.marginTop = '1.25rem';
    checkBtnWrapper.style.display = 'flex';
    checkBtnWrapper.style.justifyContent = 'flex-end';

    const checkBtn = document.createElement('button');
    checkBtn.className = 'btn-check-dnd';
    checkBtn.id = 'btn-check-multi';
    checkBtn.textContent = 'Kiểm tra đáp án ➜';
    checkBtn.addEventListener('click', () => {
      handleMultiChoiceSubmit(q);
    });

    checkBtnWrapper.appendChild(checkBtn);
    container.appendChild(checkBtnWrapper);
  }
}

// Handle Single Choice: INSTANT GREEN / RED!
function handleSingleChoiceAnswer(q, selectedIdx) {
  const correctIdx = q.correct_answers[0];
  const isCorrect = selectedIdx === correctIdx;

  // Save state
  questionStates[q.id] = {
    isAnswered: true,
    isCorrect: isCorrect,
    userSelection: selectedIdx
  };

  const selectedBtn = document.getElementById(`qz-opt-${selectedIdx}`);
  const correctBtn = document.getElementById(`qz-opt-${correctIdx}`);

  // Disable all options
  document.querySelectorAll('.qz-option-btn').forEach(b => b.classList.add('qz-disabled'));

  if (isCorrect) {
    // Correct!
    selectedBtn.classList.remove('qz-disabled');
    selectedBtn.classList.add('qz-correct');
    playSound('correct');
    fireConfetti();

    streak++;
    if (streak > maxStreak) maxStreak = streak;
    const pointsWon = 100 + (streak > 1 ? (streak - 1) * 20 : 0);
    score += pointsWon;

    showFeedbackBanner(
      true,
      `🎉 CHÍNH XÁC! +${pointsWon} điểm`,
      streak > 1 ? `🔥 Chuỗi đúng x${streak}! Đang tự động chuyển câu...` : `Chuẩn xác! Đang tự động chuyển câu...`
    );
    scheduleAutoAdvance(1200);
  } else {
    // Wrong!
    selectedBtn.classList.remove('qz-disabled');
    selectedBtn.classList.add('qz-wrong');

    // Highlight the correct answer (BÔI ĐỎ) in green!
    if (correctBtn) {
      correctBtn.classList.remove('qz-disabled');
      correctBtn.classList.add('qz-correct');
    }

    playSound('wrong');
    streak = 0;

    const correctText = q.options[correctIdx];
    showFeedbackBanner(
      false,
      `💡 CHƯA ĐÚNG!`,
      `Đáp án chuẩn (bôi đỏ trong tài liệu) là: <strong>${escapeHtml(correctText)}</strong>. Đang tự chuyển câu...`
    );
    scheduleAutoAdvance(2200);
  }

  recordStudyResult(q, isCorrect, true);
  updateScoreboard();
  updateProgressUI();
  updateDrawerCell(q.id);
  syncCurrentProgressRealtime(q, isCorrect, selectedIdx);
}

function syncCurrentProgressRealtime(q, isCorrect, selectedIdx) {
  if (window.RealtimeSync && window.RealtimeSync.isReady()) {
    const answeredCount = Object.values(questionStates).filter(s => s && s.isAnswered).length;
    const correctCount = Object.values(questionStates).filter(s => s && s.isCorrect).length;
    window.RealtimeSync.updateProgress({
      currentQuestion: currentIndex + 1,
      totalQuestions: activeQuestions.length,
      score: score,
      streak: streak,
      maxStreak: maxStreak,
      correctCount: correctCount,
      wrongCount: answeredCount - correctCount,
      lastAnswer: q ? { qNum: q.q_num, isCorrect: isCorrect, selectedIdx: selectedIdx } : null
    });
  }
}

// Handle Multi Choice Toggle
let multiSelectionBuffer = [];
function handleMultiChoiceToggle(q, optIdx, btn) {
  const pos = multiSelectionBuffer.indexOf(optIdx);
  if (pos > -1) {
    multiSelectionBuffer.splice(pos, 1);
    btn.classList.remove('qz-multi-selected');
  } else {
    multiSelectionBuffer.push(optIdx);
    btn.classList.add('qz-multi-selected');
  }

  // If user selected enough options, auto-evaluate or prompt
  const reqCount = q.correct_answers.length;
  if (multiSelectionBuffer.length === reqCount) {
    handleMultiChoiceSubmit(q);
  }
}

function handleMultiChoiceSubmit(q) {
  if (questionStates[q.id]?.isAnswered) return;
  if (multiSelectionBuffer.length === 0) {
    showToast('Vui lòng chọn các đáp án bạn cho là đúng.', 'warning', 'Nhắc nhở');
    return;
  }

  const sortedUser = [...multiSelectionBuffer].sort();
  const sortedCorrect = [...q.correct_answers].sort();
  const isCorrect = sortedUser.length === sortedCorrect.length && sortedUser.every((v, i) => v === sortedCorrect[i]);

  questionStates[q.id] = {
    isAnswered: true,
    isCorrect: isCorrect,
    userSelection: [...multiSelectionBuffer]
  };

  document.querySelectorAll('.qz-option-btn').forEach((btn, idx) => {
    btn.classList.add('qz-disabled');
    btn.classList.remove('qz-multi-selected');

    const isUserChosen = multiSelectionBuffer.includes(idx);
    const isStandard = q.correct_answers.includes(idx);

    if (isStandard) {
      btn.classList.remove('qz-disabled');
      btn.classList.add('qz-correct');
    } else if (isUserChosen && !isStandard) {
      btn.classList.remove('qz-disabled');
      btn.classList.add('qz-wrong');
    }
  });

  const checkBtn = document.getElementById('btn-check-multi');
  if (checkBtn) checkBtn.style.display = 'none';

  if (isCorrect) {
    playSound('correct');
    fireConfetti();
    streak++;
    if (streak > maxStreak) maxStreak = streak;
    score += 150;
    showFeedbackBanner(true, '🎉 XUẤT SẮC! +150 điểm', 'Bạn đã chọn chính xác tất cả các đáp án! Đang chuyển câu...');
    scheduleAutoAdvance(1500);
  } else {
    playSound('wrong');
    streak = 0;
    const correctAnswersText = q.correct_answers.map(i => q.options[i]).join('; ');
    showFeedbackBanner(false, '💡 CHƯA HOÀN TOÀN ĐÚNG!', `Các đáp án chuẩn (bôi đỏ) là: <strong>${escapeHtml(correctAnswersText)}</strong>. Đang chuyển câu...`);
    scheduleAutoAdvance(2500);
  }

  multiSelectionBuffer = [];
  recordStudyResult(q, isCorrect, true);
  updateScoreboard();
  updateProgressUI();
  updateDrawerCell(q.id);
  syncCurrentProgressRealtime(q, isCorrect, null);
}

// ================= TYPE 2: TRUE / FALSE =================
function isTextInputTrueFalse(q) {
  return Boolean(q && (q.tf_input_mode === 'text' || q.subject === 'ql_yeu_cau'));
}

function parseTrueFalseTextValue(rawVal) {
  if (typeof rawVal !== 'string') return null;
  const norm = rawVal.trim().toLowerCase().replace(/[.!]+$/, '');
  if (norm === 'đúng' || norm === 'dung') return true;
  if (norm === 'sai') return false;
  return null;
}

function renderQuizizzTrueFalse(container, q) {
  const wrapper = document.createElement('div');
  wrapper.className = 'tf-qz-card';

  if (!questionStates[q.id]) {
    questionStates[q.id] = { isAnswered: false, isCorrect: false, userSelection: {}, rawInputs: {} };
  }
  if (!questionStates[q.id].rawInputs) {
    questionStates[q.id].rawInputs = {};
  }

  const userMap = questionStates[q.id].userSelection || {};
  const rawMap = questionStates[q.id].rawInputs;
  const isAnswered = questionStates[q.id].isAnswered;
  const useTextInput = isTextInputTrueFalse(q);

  q.items.forEach((item, itemIdx) => {
    const row = document.createElement('div');
    row.className = 'tf-qz-row';
    row.id = `tf-row-${itemIdx}`;

    const textEl = document.createElement('div');
    textEl.className = 'tf-qz-text';
    textEl.textContent = item.statement;
    row.appendChild(textEl);

    if (useTextInput) {
      const inputWrap = document.createElement('div');
      inputWrap.className = 'tf-text-input-wrap';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tf-text-input';
      input.id = `tf-input-${itemIdx}`;
      input.placeholder = 'Nhập Đúng / Sai...';
      input.autocomplete = 'off';
      input.spellcheck = false;

      const savedRaw = rawMap[itemIdx] !== undefined
        ? rawMap[itemIdx]
        : (userMap[itemIdx] === true ? 'Đúng' : (userMap[itemIdx] === false ? 'Sai' : ''));
      input.value = savedRaw;

      if (isAnswered) {
        input.disabled = true;
        const isItemRight = (userMap[itemIdx] === item.correct);
        input.classList.add(isItemRight ? 'qz-correct' : 'qz-wrong');

        const hint = document.createElement('div');
        if (isItemRight) {
          hint.className = 'tf-text-answer-hint hint-correct';
          hint.textContent = `✓ Chính xác (${item.correct ? 'Đúng' : 'Sai'})`;
        } else {
          hint.className = 'tf-text-answer-hint hint-wrong';
          hint.textContent = `✓ Đáp án chuẩn: ${item.correct ? 'Đúng' : 'Sai'}`;
        }
        inputWrap.appendChild(input);
        inputWrap.appendChild(hint);
      } else {
        input.addEventListener('input', (e) => {
          const val = e.target.value;
          rawMap[itemIdx] = val;
          const parsed = parseTrueFalseTextValue(val);
          if (parsed !== null) {
            userMap[itemIdx] = parsed;
          } else {
            delete userMap[itemIdx];
          }
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
        });

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const nextInput = document.getElementById(`tf-input-${itemIdx + 1}`);
            if (nextInput) {
              nextInput.focus();
            } else if (isExamMode) {
              goToNextQuestion();
            } else {
              handleTrueFalseSubmit(q);
            }
          }
        });

        inputWrap.appendChild(input);
      }

      row.appendChild(inputWrap);
    } else {
      const actions = document.createElement('div');
      actions.className = 'tf-qz-actions';

      const btnT = document.createElement('button');
      btnT.className = 'tf-choice-btn';
      btnT.id = `tf-btn-${itemIdx}-true`;
      btnT.textContent = '✓ Đúng';

      const btnF = document.createElement('button');
      btnF.className = 'tf-choice-btn';
      btnF.id = `tf-btn-${itemIdx}-false`;
      btnF.textContent = '✕ Sai';

      const currentChoice = userMap[itemIdx];
      if (isAnswered) {
        btnT.disabled = true;
        btnF.disabled = true;
        if (item.correct === true) {
          btnT.classList.add('qz-correct');
          if (currentChoice === false) btnF.classList.add('qz-wrong');
        } else {
          btnF.classList.add('qz-correct');
          if (currentChoice === true) btnT.classList.add('qz-wrong');
        }
      } else {
        if (currentChoice === true) btnT.classList.add('selected-choice');
        if (currentChoice === false) btnF.classList.add('selected-choice');

        btnT.addEventListener('click', () => {
          userMap[itemIdx] = true;
          btnT.classList.add('selected-choice');
          btnF.classList.remove('selected-choice');
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
        });

        btnF.addEventListener('click', () => {
          userMap[itemIdx] = false;
          btnF.classList.add('selected-choice');
          btnT.classList.remove('selected-choice');
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
        });
      }

      actions.appendChild(btnT);
      actions.appendChild(btnF);
      row.appendChild(actions);
    }

    wrapper.appendChild(row);
  });

  if (!isAnswered && !isExamMode) {
    const checkBtnWrapper = document.createElement('div');
    checkBtnWrapper.style.marginTop = '1.25rem';
    checkBtnWrapper.style.display = 'flex';
    checkBtnWrapper.style.justifyContent = 'flex-end';

    const checkBtn = document.createElement('button');
    checkBtn.className = 'btn-check-dnd';
    checkBtn.id = `btn-check-tf-${q.id}`;
    checkBtn.textContent = 'Kiểm tra kết quả ➜';
    checkBtn.addEventListener('click', () => {
      handleTrueFalseSubmit(q);
    });

    checkBtnWrapper.appendChild(checkBtn);
    wrapper.appendChild(checkBtnWrapper);
  }

  container.appendChild(wrapper);
}

function handleTrueFalseSubmit(q) {
  if (questionStates[q.id]?.isAnswered) return;
  if (!questionStates[q.id]) {
    questionStates[q.id] = { isAnswered: false, isCorrect: false, userSelection: {}, rawInputs: {} };
  }
  const userMap = questionStates[q.id].userSelection;
  const rawMap = questionStates[q.id].rawInputs || (questionStates[q.id].rawInputs = {});
  const useTextInput = isTextInputTrueFalse(q);

  if (useTextInput) {
    let missingCount = 0;
    let invalidIdx = -1;

    q.items.forEach((_, idx) => {
      const inputEl = document.getElementById(`tf-input-${idx}`);
      const rawVal = inputEl ? inputEl.value : (rawMap[idx] || '');
      rawMap[idx] = rawVal;
      const trimmed = rawVal.trim();
      if (!trimmed) {
        missingCount++;
        if (inputEl) {
          inputEl.classList.remove('slot-highlight-missing');
          void inputEl.offsetWidth;
          inputEl.classList.add('slot-highlight-missing');
          setTimeout(() => inputEl.classList.remove('slot-highlight-missing'), 1200);
        }
      } else {
        const parsed = parseTrueFalseTextValue(trimmed);
        if (parsed === null) {
          if (invalidIdx === -1) invalidIdx = idx;
          if (inputEl) {
            inputEl.classList.remove('slot-highlight-missing');
            void inputEl.offsetWidth;
            inputEl.classList.add('slot-highlight-missing');
            setTimeout(() => inputEl.classList.remove('slot-highlight-missing'), 1200);
          }
        } else {
          userMap[idx] = parsed;
        }
      }
    });

    if (missingCount > 0) {
      const filled = q.items.length - missingCount;
      showToast(`Vui lòng nhập "Đúng" hoặc "Sai" cho tất cả ${q.items.length} phát biểu trước khi kiểm tra! (Đã nhập: ${filled}/${q.items.length})`, 'warning', 'Nhắc nhở');
      return;
    }
    if (invalidIdx !== -1) {
      showToast(`Ở phát biểu ${invalidIdx + 1}: Vui lòng chỉ nhập chữ "Đúng" hoặc "Sai"!`, 'warning', 'Nhắc nhở');
      document.getElementById(`tf-input-${invalidIdx}`)?.focus();
      return;
    }
  } else {
    const answeredCount = Object.keys(userMap).length;
    if (answeredCount < q.items.length) {
      showToast(`Vui lòng chọn Đúng hoặc Sai cho tất cả ${q.items.length} phát biểu trước khi ấn kiểm tra! (Hiện đã chọn: ${answeredCount}/${q.items.length})`, 'warning', 'Nhắc nhở');
      return;
    }
  }

  const allCorrect = q.items.every((it, idx) => userMap[idx] === it.correct);
  questionStates[q.id].isAnswered = true;
  questionStates[q.id].isCorrect = allCorrect;

  if (useTextInput) {
    const targetContainer = document.getElementById('hero-body');
    if (targetContainer) {
      targetContainer.innerHTML = '';
      renderQuizizzTrueFalse(targetContainer, q);
    }
  } else {
    q.items.forEach((item, itemIdx) => {
      const btnT = document.getElementById(`tf-btn-${itemIdx}-true`);
      const btnF = document.getElementById(`tf-btn-${itemIdx}-false`);
      if (!btnT || !btnF) return;

      btnT.disabled = true;
      btnF.disabled = true;
      btnT.classList.remove('selected-choice');
      btnF.classList.remove('selected-choice');

      if (item.correct === true) {
        btnT.classList.add('qz-correct');
        if (userMap[itemIdx] === false) btnF.classList.add('qz-wrong');
      } else {
        btnF.classList.add('qz-correct');
        if (userMap[itemIdx] === true) btnT.classList.add('qz-wrong');
      }
    });

    const checkBtn = document.getElementById(`btn-check-tf-${q.id}`);
    if (checkBtn) checkBtn.style.display = 'none';
  }

  if (allCorrect) {
    playSound('correct');
    fireConfetti();
    streak++;
    if (streak > maxStreak) maxStreak = streak;
    score += 150;
    showFeedbackBanner(true, '🎉 XUẤT SẮC! +150 điểm', 'Bạn đã trả lời đúng toàn bộ các mệnh đề! Đang tự chuyển câu...');
    scheduleAutoAdvance(2000);
  } else {
    playSound('wrong');
    streak = 0;
    const keyStr = q.items.map((it, idx) => `(${idx+1}) ${it.correct ? 'ĐÚNG' : 'SAI'}`).join(' | ');
    showFeedbackBanner(false, '💡 ĐÁP ÁN CHUẨN CÁC MỆNH ĐỀ:', `Kết quả chuẩn là: <strong>${escapeHtml(keyStr)}</strong>. Đang tự chuyển câu...`);
    scheduleAutoAdvance(3200);
  }

  recordStudyResult(q, allCorrect, true);
  updateScoreboard();
  updateProgressUI();
  updateDrawerCell(q.id);
  syncCurrentProgressRealtime(q, allCorrect, null);
}

// ================= TYPE 3: DRAG & DROP MATCH =================
function renderQuizizzDragDropMatch(container, q) {
  const wrapper = document.createElement('div');
  wrapper.className = 'dnd-qz-container';

  if (!questionStates[q.id]) {
    questionStates[q.id] = { isAnswered: false, isCorrect: false, userSelection: {} };
  }

  const userMatchMap = questionStates[q.id].userSelection || {};
  const isAnswered = questionStates[q.id].isAnswered;

  // Slots
  const slotsContainer = document.createElement('div');
  slotsContainer.className = 'dnd-qz-slots';

  q.pairs.forEach((pair, pairIdx) => {
    const row = document.createElement('div');
    row.className = 'dnd-qz-row';

    const prompt = document.createElement('div');
    prompt.className = 'dnd-qz-prompt';
    prompt.textContent = pair.left;

    const slot = document.createElement('div');
    slot.className = 'dnd-qz-slot';
    slot.id = `qz-slot-${pairIdx}`;
    slot.dataset.pairIdx = pairIdx;

    const currentVal = userMatchMap[pairIdx];

    if (isAnswered) {
      const isSlotRight = (currentVal === pair.right);
      if (isSlotRight) {
        slot.className = 'dnd-qz-slot filled dnd-slot-correct';
        slot.innerHTML = `
          <div class="dnd-slot-result">
            <div class="dnd-slot-user-row">
              <span class="dnd-badge dnd-badge-v">✓ ĐÚNG</span>
              <span class="dnd-chip-text">${escapeHtml(currentVal)}</span>
            </div>
          </div>
        `;
      } else {
        slot.className = 'dnd-qz-slot filled dnd-slot-wrong';
        slot.innerHTML = `
          <div class="dnd-slot-result">
            <div class="dnd-slot-user-row">
              <span class="dnd-badge dnd-badge-x">✕ SAI</span>
              <span class="dnd-chip-text" style="text-decoration:line-through; opacity:0.85;">${escapeHtml(currentVal || '(Chưa ghép)')}</span>
            </div>
            <div class="dnd-slot-correct-row">
              <span class="dnd-badge-v-mini">✓ Chuẩn</span>
              <strong>${escapeHtml(pair.right)}</strong>
            </div>
          </div>
        `;
      }
    } else {
      if (currentVal) {
        slot.classList.add('filled');
        slot.innerHTML = `<span>${escapeHtml(currentVal)}</span> <small style="margin-left:8px; opacity:0.7; font-weight:bold;">✕ Bỏ</small>`;
      } else {
        slot.innerHTML = `<span style="color:var(--primary); font-size:0.82rem; font-weight:600;">👉 Chạm chọn đáp án để gắn vào đây</span>`;
      }

      slot.addEventListener('dragover', (e) => e.preventDefault());
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        if (questionStates[q.id].isAnswered) return;
        const text = e.dataTransfer.getData('text/plain');
        if (text) assignMatchOption(q, pairIdx, text, container);
      });

      slot.addEventListener('click', () => {
        if (questionStates[q.id].isAnswered) return;
        if (userMatchMap[pairIdx]) {
          delete userMatchMap[pairIdx];
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
          const targetContainer = document.getElementById('hero-body') || container;
          renderQuizizzDragDropMatch(targetContainer, q);
          return;
        }
        if (touchSelectedChip && touchSelectedChip.qid === q.id) {
          const targetContainer = document.getElementById('hero-body') || container;
          assignMatchOption(q, pairIdx, touchSelectedChip.text, targetContainer);
          touchSelectedChip = null;
          document.querySelectorAll('.dnd-qz-slot').forEach(s => s.classList.remove('slot-pulse-ready'));
        }
      });
    }

    row.appendChild(prompt);
    row.appendChild(slot);
    slotsContainer.appendChild(row);
  });

  wrapper.appendChild(slotsContainer);

  // Pool & Check Button (only when not answered)
  if (!isAnswered) {
    const poolWrapper = document.createElement('div');
    poolWrapper.style.display = 'flex';
    poolWrapper.style.flexDirection = 'column';
    poolWrapper.style.gap = '0.4rem';

    const poolTitle = document.createElement('div');
    poolTitle.style.fontSize = '0.82rem';
    poolTitle.style.fontWeight = '700';
    poolTitle.style.color = 'var(--text-secondary)';
    poolTitle.innerHTML = '💡 <strong>Đáp án lựa chọn:</strong> (Bấm chọn đáp án rồi chạm vào ô ở trên để gắn)';
    poolWrapper.appendChild(poolTitle);

    const pool = document.createElement('div');
    pool.className = 'dnd-qz-pool';

    const usedValues = Object.values(userMatchMap);
    const poolList = q.options_pool || q.pool || (q.pairs ? q.pairs.map(p => p.right) : []);

    poolList.forEach((optText, optIdx) => {
      const isUsed = usedValues.includes(optText);
      const chip = document.createElement('div');
      chip.className = 'dnd-qz-chip';
      chip.textContent = optText;
      chip.draggable = !isUsed;

      if (isUsed) {
        chip.style.opacity = '0.3';
        chip.style.cursor = 'default';
        chip.style.pointerEvents = 'none';
      }

      chip.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', optText);
      });

      chip.addEventListener('click', () => {
        if (isUsed) return;
        if (touchSelectedChip && touchSelectedChip.qid === q.id && touchSelectedChip.text === optText) {
          chip.classList.remove('selected-touch');
          touchSelectedChip = null;
          document.querySelectorAll('.dnd-qz-slot').forEach(s => s.classList.remove('slot-pulse-ready'));
          return;
        }
        document.querySelectorAll('.dnd-qz-chip').forEach(c => c.classList.remove('selected-touch'));
        chip.classList.add('selected-touch');
        touchSelectedChip = { qid: q.id, text: optText };
        document.querySelectorAll('.dnd-qz-slot:not(.filled)').forEach(s => s.classList.add('slot-pulse-ready'));
      });

      pool.appendChild(chip);
    });

    poolWrapper.appendChild(pool);
    wrapper.appendChild(poolWrapper);

    // Check Button (only in Practice Mode)
    if (!isExamMode) {
      const checkBtnWrapper = document.createElement('div');
      checkBtnWrapper.style.display = 'flex';
      checkBtnWrapper.style.justifyContent = 'flex-end';

      const checkBtn = document.createElement('button');
      checkBtn.className = 'btn-check-dnd';
      checkBtn.textContent = 'Kiểm tra kết quả ➜';
      checkBtn.addEventListener('click', () => {
        handleMatchSubmit(q);
      });

      checkBtnWrapper.appendChild(checkBtn);
      wrapper.appendChild(checkBtnWrapper);
    }
  }

  container.innerHTML = '';
  container.appendChild(wrapper);
}

function assignMatchOption(q, pairIdx, text, container) {
  if (!questionStates[q.id]) {
    questionStates[q.id] = { isAnswered: false, isCorrect: false, userSelection: {} };
  }
  const map = questionStates[q.id].userSelection;
  Object.keys(map).forEach(k => {
    if (map[k] === text) delete map[k];
  });
  map[pairIdx] = text;
  if (isExamMode) {
    updateDrawerCell(q.id);
    updateExamLiveBar();
  }
  const targetContainer = document.getElementById('hero-body') || container;
  renderQuizizzDragDropMatch(targetContainer, q);
}

function handleMatchSubmit(q) {
  const map = questionStates[q.id]?.userSelection || {};
  if (Object.keys(map).length < q.pairs.length) {
    showToast('Vui lòng ghép đầy đủ các vế câu hỏi trước khi kiểm tra!', 'warning', 'Nhắc nhở');
    
    // Rung lắc & làm nổi bật các ô còn trống để thu hút sự chú ý
    const unfilledSlots = document.querySelectorAll('.dnd-qz-slot:not(.filled)');
    unfilledSlots.forEach(slot => {
      slot.classList.remove('slot-highlight-missing');
      void slot.offsetWidth; // trigger reflow
      slot.classList.add('slot-highlight-missing');
      setTimeout(() => slot.classList.remove('slot-highlight-missing'), 1200);
    });
    return;
  }

  const isCorrect = q.pairs.every((pair, idx) => map[idx] === pair.right);
  questionStates[q.id].isAnswered = true;
  questionStates[q.id].isCorrect = isCorrect;

  // Re-render immediately to show V and X marks on slots
  const targetContainer = document.getElementById('hero-body');
  if (targetContainer) {
    renderQuizizzDragDropMatch(targetContainer, q);
  }

  if (isCorrect) {
    playSound('correct');
    fireConfetti();
    streak++;
    score += 150;
    showFeedbackBanner(true, '🎉 CHÍNH XÁC! +150 điểm', 'Bạn đã ghép đúng tất cả các vế! Đang tự chuyển câu...');
    scheduleAutoAdvance(2000);
  } else {
    playSound('wrong');
    streak = 0;
    showFeedbackBanner(false, '💡 CHƯA CHÍNH XÁC!', 'Xem chi tiết các ý đúng (✓) và sai (✕) cùng đáp án chuẩn ở trên. Đang tự chuyển câu...');
    scheduleAutoAdvance(4500);
  }

  recordStudyResult(q, isCorrect, true);
  updateScoreboard();
  updateProgressUI();
  updateDrawerCell(q.id);
  syncCurrentProgressRealtime(q, isCorrect, null);
}

// ================= TYPE 4: DRAG & DROP CATEGORIZE (2 COLUMNS) =================
function renderQuizizzDragDropCategorize(container, q) {
  if (!questionStates[q.id]) {
    questionStates[q.id] = { isAnswered: false, isCorrect: false, userSelection: {} };
  }
  const userCatMap = questionStates[q.id].userSelection || {};
  const isAnswered = questionStates[q.id].isAnswered;
  const cat1 = q.categories[0];
  const cat2 = q.categories[1];

  const wrapper = document.createElement('div');
  wrapper.className = 'dnd-qz-container';

  const grid = document.createElement('div');
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(280px, 1fr))';
  grid.style.gap = '1rem';

  [cat1, cat2].forEach(cat => {
    const box = document.createElement('div');
    box.style.background = 'var(--bg-tertiary)';
    box.style.border = '2px solid var(--border-color)';
    box.style.borderRadius = 'var(--radius-lg)';
    box.style.padding = '1rem';

    // Header with stats when answered
    const header = document.createElement('div');
    header.className = 'cat-box-header';

    const headerTitle = document.createElement('div');
    headerTitle.className = 'cat-box-title';
    headerTitle.textContent = cat.title;
    header.appendChild(headerTitle);

    const placedTexts = Object.keys(userCatMap).filter(k => userCatMap[k] === cat.title);

    if (isAnswered) {
      const correctCount = placedTexts.filter(text => {
        const itemObj = q.all_items.find(it => it.text === text);
        return itemObj && itemObj.category === cat.title;
      }).length;
      const statBadge = document.createElement('div');
      statBadge.className = `cat-stat-badge ${correctCount === cat.items.length && placedTexts.length === cat.items.length ? 'cat-stat-perfect' : 'cat-stat-partial'}`;
      statBadge.textContent = `${correctCount}/${placedTexts.length} ý đúng`;
      header.appendChild(statBadge);
    }

    box.appendChild(header);

    const dropzone = document.createElement('div');
    dropzone.className = 'cat-dropzone';
    dropzone.style.minHeight = '100px';
    dropzone.style.display = 'flex';
    dropzone.style.flexDirection = 'column';
    dropzone.style.gap = '0.5rem';

    // Placed items in this column
    if (placedTexts.length === 0 && !isAnswered) {
      const placeholder = document.createElement('div');
      placeholder.className = 'cat-empty-hint';
      placeholder.style.color = 'var(--text-muted)';
      placeholder.style.fontSize = '0.85rem';
      placeholder.style.fontStyle = 'italic';
      placeholder.style.textAlign = 'center';
      placeholder.style.padding = '1.8rem 0.5rem';
      placeholder.style.pointerEvents = 'none';
      placeholder.textContent = '👉 Chạm chọn mục bên dưới rồi chạm vào đây để xếp';
      dropzone.appendChild(placeholder);
    }

    placedTexts.forEach(itemText => {
      const chip = document.createElement('div');

      if (isAnswered) {
        const itemObj = q.all_items.find(it => it.text === itemText);
        const correctCategory = itemObj ? itemObj.category : null;
        const isItemCorrect = (correctCategory === cat.title);

        chip.className = `dnd-qz-chip dnd-chip-answered ${isItemCorrect ? 'dnd-chip-correct' : 'dnd-chip-wrong'}`;
        chip.draggable = false;

        if (isItemCorrect) {
          chip.innerHTML = `
            <div class="dnd-chip-main">
              <span class="dnd-badge dnd-badge-v">✓ ĐÚNG</span>
              <span class="dnd-chip-text">${escapeHtml(itemText)}</span>
            </div>
          `;
        } else {
          const hintTarget = correctCategory ? escapeHtml(correctCategory) : 'Để ở ngoài (Phương án gây nhiễu)';
          chip.innerHTML = `
            <div class="dnd-chip-main">
              <span class="dnd-badge dnd-badge-x">✕ SAI</span>
              <span class="dnd-chip-text">${escapeHtml(itemText)}</span>
            </div>
            <div class="dnd-chip-hint">
              <span class="dnd-hint-lead">➔ Cột đúng:</span>
              <span class="dnd-hint-target">${hintTarget}</span>
            </div>
          `;
        }
      } else {
        chip.className = 'dnd-qz-chip';
        chip.innerHTML = `<span>${escapeHtml(itemText)}</span> <small style="margin-left:8px; opacity:0.7; font-weight:bold;">✕ Bỏ</small>`;
        chip.addEventListener('click', () => {
          if (questionStates[q.id].isAnswered) return;
          delete userCatMap[itemText];
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
          const targetContainer = document.getElementById('hero-body') || container;
          renderQuizizzDragDropCategorize(targetContainer, q);
        });
      }

      dropzone.appendChild(chip);
    });

    if (!isAnswered) {
      dropzone.addEventListener('dragover', (e) => e.preventDefault());
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        if (questionStates[q.id].isAnswered) return;
        const text = e.dataTransfer.getData('text/plain');
        if (text) {
          userCatMap[text] = cat.title;
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
          const targetContainer = document.getElementById('hero-body') || container;
          renderQuizizzDragDropCategorize(targetContainer, q);
        }
      });

      box.addEventListener('click', (e) => {
        if (questionStates[q.id].isAnswered || e.target.closest('.dnd-qz-chip')) return;
        if (touchSelectedChip && touchSelectedChip.qid === q.id) {
          userCatMap[touchSelectedChip.text] = cat.title;
          touchSelectedChip = null;
          if (isExamMode) {
            updateDrawerCell(q.id);
            updateExamLiveBar();
          }
          document.querySelectorAll('.cat-dropzone').forEach(d => d.classList.remove('slot-pulse-ready'));
          const targetContainer = document.getElementById('hero-body') || container;
          renderQuizizzDragDropCategorize(targetContainer, q);
        }
      });
    }

    box.appendChild(dropzone);
    grid.appendChild(box);
  });

  wrapper.appendChild(grid);

  // Pool
  const assigned = Object.keys(userCatMap);
  const unassigned = q.all_items.filter(itemObj => !assigned.includes(itemObj.text));

  if (!isAnswered) {
    const poolWrapper = document.createElement('div');
    poolWrapper.style.display = 'flex';
    poolWrapper.style.flexDirection = 'column';
    poolWrapper.style.gap = '0.4rem';

    const poolTitle = document.createElement('div');
    poolTitle.style.fontSize = '0.82rem';
    poolTitle.style.fontWeight = '700';
    poolTitle.style.color = 'var(--text-secondary)';
    poolTitle.innerHTML = '💡 <strong>Các mục cần phân loại:</strong> (Bấm chọn mục rồi bấm vào khung cột ở trên để xếp; phương án gây nhiễu để nguyên ở ngoài)';
    poolWrapper.appendChild(poolTitle);

    const pool = document.createElement('div');
    pool.className = 'dnd-qz-pool';

    unassigned.forEach((itemObj) => {
      const chip = document.createElement('div');
      chip.className = 'dnd-qz-chip';
      chip.textContent = itemObj.text;
      chip.draggable = true;

      chip.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', itemObj.text);
      });

      chip.addEventListener('click', () => {
        if (touchSelectedChip && touchSelectedChip.qid === q.id && touchSelectedChip.text === itemObj.text) {
          chip.classList.remove('selected-touch');
          touchSelectedChip = null;
          document.querySelectorAll('.cat-dropzone').forEach(d => d.classList.remove('slot-pulse-ready'));
          return;
        }
        document.querySelectorAll('.dnd-qz-chip').forEach(c => c.classList.remove('selected-touch'));
        chip.classList.add('selected-touch');
        touchSelectedChip = { qid: q.id, text: itemObj.text };
        document.querySelectorAll('.cat-dropzone').forEach(d => d.classList.add('slot-pulse-ready'));
      });

      pool.appendChild(chip);
    });

    poolWrapper.appendChild(pool);
    wrapper.appendChild(poolWrapper);

    // Check button (only in Practice Mode)
    if (!isExamMode) {
      const checkBtnWrapper = document.createElement('div');
      checkBtnWrapper.style.display = 'flex';
      checkBtnWrapper.style.justifyContent = 'flex-end';

      const checkBtn = document.createElement('button');
      checkBtn.className = 'btn-check-dnd';
      checkBtn.textContent = 'Kiểm tra phân loại ➜';
      checkBtn.addEventListener('click', () => {
        handleCategorizeSubmit(q);
      });

      checkBtnWrapper.appendChild(checkBtn);
      wrapper.appendChild(checkBtnWrapper);
    }
  } else {
    // When answered: If there are unassigned items (such as distractors left in pool)
    if (unassigned.length > 0) {
      const poolWrapper = document.createElement('div');
      poolWrapper.style.display = 'flex';
      poolWrapper.style.flexDirection = 'column';
      poolWrapper.style.gap = '0.4rem';
      poolWrapper.style.marginTop = '1rem';

      const poolTitle = document.createElement('div');
      poolTitle.style.fontSize = '0.85rem';
      poolTitle.style.fontWeight = '700';
      poolTitle.style.color = 'var(--text-secondary)';
      poolTitle.innerHTML = '📌 <strong>Các mục để ở ngoài (không xếp vào cột):</strong>';
      poolWrapper.appendChild(poolTitle);

      const pool = document.createElement('div');
      pool.className = 'dnd-qz-pool';

      unassigned.forEach((itemObj) => {
        const isDistractor = (itemObj.category == null);
        const chip = document.createElement('div');
        chip.className = `dnd-qz-chip dnd-chip-answered ${isDistractor ? 'dnd-chip-correct' : 'dnd-chip-wrong'}`;
        chip.style.cursor = 'default';

        if (isDistractor) {
          chip.innerHTML = `
            <div class="dnd-chip-main">
              <span class="dnd-badge dnd-badge-v">✓ CHÍNH XÁC</span>
              <span class="dnd-chip-text">${escapeHtml(itemObj.text)}</span>
            </div>
            <div class="dnd-chip-hint" style="color:var(--success-text);">
              <span>Đã để ở ngoài (Phương án gây nhiễu)</span>
            </div>
          `;
        } else {
          chip.innerHTML = `
            <div class="dnd-chip-main">
              <span class="dnd-badge dnd-badge-x">✕ BỎ SÓT</span>
              <span class="dnd-chip-text">${escapeHtml(itemObj.text)}</span>
            </div>
            <div class="dnd-chip-hint">
              <span class="dnd-hint-lead">➔ Cột đúng:</span>
              <span class="dnd-hint-target">${escapeHtml(itemObj.category)}</span>
            </div>
          `;
        }
        pool.appendChild(chip);
      });

      poolWrapper.appendChild(pool);
      wrapper.appendChild(poolWrapper);
    }
  }

  container.innerHTML = '';
  container.appendChild(wrapper);
}

function handleCategorizeSubmit(q) {
  const map = questionStates[q.id]?.userSelection || {};

  // Required items are items that have a category (not null)
  const requiredItems = q.all_items.filter(it => it.category != null);
  const placedCount = Object.keys(map).length;

  if (placedCount < requiredItems.length) {
    showToast('Vui lòng phân loại các mục vào 2 cột trước khi kiểm tra (phương án gây nhiễu để nguyên ở ngoài).', 'warning', 'Nhắc nhở');
    return;
  }

  // Answer is correct if:
  // 1. Every required item is placed into its correct column
  // 2. Every distractor item (category === null) is NOT placed into any column (left outside in pool)
  const isCorrect = q.all_items.every(it => {
    if (it.category != null) {
      return map[it.text] === it.category;
    } else {
      return !map[it.text];
    }
  });

  questionStates[q.id].isAnswered = true;
  questionStates[q.id].isCorrect = isCorrect;

  // Immediately re-render with V and X marks on chips in columns and pool!
  const targetContainer = document.getElementById('hero-body');
  if (targetContainer) {
    renderQuizizzDragDropCategorize(targetContainer, q);
  }

  if (isCorrect) {
    playSound('correct');
    fireConfetti();
    streak++;
    score += 150;
    showFeedbackBanner(true, '🎉 CHÍNH XÁC! +150 điểm', 'Bạn đã phân loại chính xác các mục vào hai cột và để đúng phương án gây nhiễu ở ngoài! Đang tự chuyển câu...');
    scheduleAutoAdvance(2000);
  } else {
    playSound('wrong');
    streak = 0;
    showFeedbackBanner(false, '💡 CHƯA ĐÚNG HOÀN TOÀN!', 'Xem chi tiết các ý đúng (✓), sai (✕) và phương án gây nhiễu ở bên trên. Đang tự chuyển câu...');
    scheduleAutoAdvance(4500);
  }

  recordStudyResult(q, isCorrect, true);
  updateScoreboard();
  updateProgressUI();
  updateDrawerCell(q.id);
  syncCurrentProgressRealtime(q, isCorrect, null);
}

// ================= SHOW PREVIOUSLY ANSWERED STATE =================
function showAnsweredState(q, state) {
  if (q.type === 'single_choice') {
    const correctIdx = q.correct_answers[0];
    document.querySelectorAll('.qz-option-btn').forEach((btn, idx) => {
      btn.classList.add('qz-disabled');
      if (idx === correctIdx) {
        btn.classList.remove('qz-disabled');
        btn.classList.add('qz-correct');
      } else if (idx === state.userSelection && !state.isCorrect) {
        btn.classList.remove('qz-disabled');
        btn.classList.add('qz-wrong');
      }
    });

    if (state.isCorrect) {
      showFeedbackBanner(true, '✓ Câu này bạn đã trả lời ĐÚNG!', 'Bấm Câu tiếp theo để làm câu kế tiếp.');
    } else {
      const correctText = q.options[correctIdx];
      showFeedbackBanner(false, '✕ Câu này bạn đã trả lời SAI', `Đáp án chuẩn (bôi đỏ): <strong>${escapeHtml(correctText)}</strong>`);
    }
  } else if (q.type === 'multiple_choice') {
    document.querySelectorAll('.qz-option-btn').forEach((btn, idx) => {
      btn.classList.add('qz-disabled');
      const isUserChosen = (state.userSelection || []).includes(idx);
      const isStandard = q.correct_answers.includes(idx);
      if (isStandard) {
        btn.classList.remove('qz-disabled');
        btn.classList.add('qz-correct');
      } else if (isUserChosen && !isStandard) {
        btn.classList.remove('qz-disabled');
        btn.classList.add('qz-wrong');
      }
    });
    if (state.isCorrect) {
      showFeedbackBanner(true, '✓ Câu này bạn đã trả lời ĐÚNG!', 'Bấm Câu tiếp theo để làm câu kế tiếp.');
    } else {
      const correctAnswersText = q.correct_answers.map(i => q.options[i]).join('; ');
      showFeedbackBanner(false, '✕ Câu này bạn trả lời CHƯA ĐÚNG', `Các đáp án chuẩn (bôi đỏ) là: <strong>${escapeHtml(correctAnswersText)}</strong>`);
    }
  } else if (q.type === 'true_false') {
    if (state.isCorrect) {
      showFeedbackBanner(true, '✓ Bạn đã trả lời ĐÚNG toàn bộ mệnh đề!', 'Bấm Câu tiếp theo để tiếp tục.');
    } else {
      const keyStr = q.items.map((it, idx) => `(${idx+1}) ${it.correct ? 'ĐÚNG' : 'SAI'}`).join(' | ');
      showFeedbackBanner(false, '✕ Bạn trả lời CHƯA CHÍNH XÁC', `Đáp án chuẩn: <strong>${escapeHtml(keyStr)}</strong>`);
    }
  } else if (q.type === 'drag_drop_categorize') {
    if (state.isCorrect) {
      showFeedbackBanner(true, '✓ Bạn đã phân loại ĐÚNG tất cả các cột!', 'Bấm Câu tiếp theo để tiếp tục.');
    } else {
      showFeedbackBanner(false, '✕ Phân loại CHƯA ĐÚNG HOÀN TOÀN', 'Xem chi tiết các ý đúng (✓) và sai (✕) cùng cột chuẩn ở bên trên.');
    }
  } else if (q.type === 'drag_drop_match') {
    if (state.isCorrect) {
      showFeedbackBanner(true, '✓ Bạn đã ghép ĐÚNG tất cả các vế!', 'Bấm Câu tiếp theo để tiếp tục.');
    } else {
      showFeedbackBanner(false, '✕ Ghép vế CHƯA ĐÚNG HOÀN TOÀN', 'Xem chi tiết các ý đúng (✓) và sai (✕) cùng đáp án chuẩn ở bên trên.');
    }
  } else {
    showFeedbackBanner(state.isCorrect, state.isCorrect ? '✓ Bạn đã làm đúng câu này' : '✕ Bạn làm sai câu này', 'Bấm Câu tiếp theo để tiếp tục.');
  }
}

// ================= FEEDBACK BANNER =================
function showFeedbackBanner(isCorrect, title, sub) {
  const banner = document.getElementById('feedback-banner');
  const icon = document.getElementById('feedback-icon');
  const titleEl = document.getElementById('feedback-title');
  const subEl = document.getElementById('feedback-sub');

  banner.className = `feedback-banner ${isCorrect ? 'show-correct' : 'show-wrong'}`;
  banner.style.display = 'flex';
  icon.textContent = isCorrect ? '🎉' : '💡';
  titleEl.innerHTML = title;
  subEl.innerHTML = sub;
}

function hideFeedbackBanner() {
  const banner = document.getElementById('feedback-banner');
  banner.className = 'feedback-banner';
  banner.style.display = 'none';
}

// ================= SCORE & PROGRESS =================
function updateScoreboard() {
  if (streak > maxStreak) maxStreak = streak;
  document.getElementById('score-counter').textContent = score.toLocaleString();
  const streakPill = document.getElementById('streak-pill');
  const streakCounter = document.getElementById('streak-counter');
  streakCounter.textContent = streak;

  if (streak >= 3) {
    streakPill.classList.add('fire-boost');
    setTimeout(() => streakPill.classList.remove('fire-boost'), 500);
  }
}

function updateProgressUI() {
  const total = activeQuestions.length;
  const fill = document.getElementById('progress-bar-fill');
  const text = document.getElementById('progress-text');
  const headerProgress = document.getElementById('header-progress-label');

  if (total === 0) {
    if (fill) fill.style.width = '0%';
    if (text) text.textContent = '0 / 0 (0%)';
    if (headerProgress) headerProgress.textContent = 'Câu 0 / 0';
    return;
  }

  if (isExamMode) {
    const doneCount = activeQuestions.filter(q => hasExamDraftAnswer(q)).length;
    const pct = Math.round((doneCount / total) * 100);
    if (fill) fill.style.width = `${pct}%`;
    if (text) text.textContent = `Đã điền ${doneCount} / ${total} câu (${pct}%)`;
    return;
  }

  const answeredCount = Object.keys(questionStates).filter(qid => questionStates[qid]?.isAnswered).length;
  const percent = Math.round((answeredCount / total) * 100);

  if (fill) fill.style.width = `${percent}%`;
  if (text) text.textContent = `${answeredCount} / ${total} (${percent}%)`;

  // If completed all questions in current filtered set
  if (answeredCount === total && total > 0) {
    // Show summary after slight delay
    setTimeout(() => {
      showCompletionScreen();
    }, 1200);
  }
}

// ================= COMPLETION SCREEN =================
function showCompletionScreen() {
  document.getElementById('quizizz-arena').style.display = 'none';
  const summaryScreen = document.getElementById('summary-screen');
  summaryScreen.style.display = 'block';

  // Find all questions that are not answered correctly
  const wrongQuestions = activeQuestions.filter(q => !questionStates[q.id]?.isCorrect);
  const correctCount = activeQuestions.length - wrongQuestions.length;
  const wrongCount = wrongQuestions.length;
  const total = activeQuestions.length;
  const percent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const grade10 = total > 0 ? ((correctCount / total) * 10).toFixed(2) : '0.00';

  const scoreLabelEl = document.getElementById('final-score-label');
  const retakeExamBtn = document.getElementById('btn-retake-exam');
  const breakdownEl = document.getElementById('exam-lesson-breakdown');

  if (lastSessionWasExam) {
    document.getElementById('final-score').textContent = `${grade10} / 10`;
    if (scoreLabelEl) scoreLabelEl.textContent = 'Điểm thi (Thang 10)';
    if (retakeExamBtn) retakeExamBtn.style.display = 'inline-flex';
    renderExamLessonBreakdown(breakdownEl);
  } else {
    document.getElementById('final-score').textContent = score.toLocaleString();
    if (scoreLabelEl) scoreLabelEl.textContent = 'Tổng điểm';
    if (retakeExamBtn) retakeExamBtn.style.display = 'none';
    if (breakdownEl) breakdownEl.style.display = 'none';
  }
  document.getElementById('final-correct').textContent = `${correctCount} / ${total}`;
  document.getElementById('final-wrong').textContent = `${wrongCount} câu`;

  const titleEl = document.getElementById('summary-title');
  const descEl = document.getElementById('summary-desc');
  const btnReview = document.getElementById('btn-review-mistakes');

  if (wrongCount === 0) {
    if (btnReview) btnReview.style.display = 'none';
  } else {
    if (btnReview) {
      btnReview.style.display = 'inline-flex';
      btnReview.innerHTML = `<span>🎯</span> <span>Ôn lại ${wrongCount} câu làm sai</span>`;
    }
  }

  if (lastSessionWasExam) {
    const usedSec = Math.max(1, examTotalSeconds - examRemainingSeconds);
    const mUsed = Math.floor(usedSec / 60);
    const sUsed = usedSec % 60;
    const rankGrade = parseFloat(grade10) >= 9.0 ? 'Xuất sắc' : (parseFloat(grade10) >= 8.0 ? 'Giỏi' : (parseFloat(grade10) >= 6.5 ? 'Khá' : (parseFloat(grade10) >= 5.0 ? 'Đạt' : 'Cần ôn thêm')));
    titleEl.textContent = `🎓 Kết Quả Thi Thử: ${grade10} / 10 (${rankGrade})`;
    descEl.textContent = `Đúng ${correctCount}/${total} câu (${percent}%) • Thời gian làm bài: ${mUsed} phút ${sUsed} giây.`;
    if (parseFloat(grade10) >= 7.0) fireConfetti();
  } else if (percent >= 90) {
    titleEl.textContent = '🌟 Xuất Sắc Tuyệt Vời!';
    descEl.textContent = `Bạn đạt ${percent}% câu đúng. Kiến thức lý luận của bạn vô cùng vững vàng!`;
    fireConfetti();
  } else if (percent >= 70) {
    titleEl.textContent = '🎉 Làm Bài Rất Tốt!';
    descEl.textContent = `Bạn đạt ${percent}% câu đúng. Thành tích rất ấn tượng!`;
    fireConfetti();
  } else {
    titleEl.textContent = '📚 Hoàn Thành Luyện Tập!';
    descEl.textContent = `Bạn đạt ${percent}% câu đúng. Hãy ôn lại những câu làm sai để ghi nhớ tốt hơn nhé!`;
  }

  // Save attempt to history and leaderboard if not already saved for this session
  if (!hasSavedCurrentSessionHistory && total > 0) {
    const wrongQIds = wrongQuestions.map(q => q.id);
    const historyEntry = {
      id: 'att_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      timestamp: Date.now(),
      dateStr: new Date().toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }),
      score: score,
      correctCount: correctCount,
      wrongCount: wrongCount,
      totalQuestions: total,
      percentage: percent,
      maxStreak: maxStreak,
      lesson: currentLesson,
      lessonName: getLessonDisplayName(currentLesson),
      type: currentType,
      wrongQIds: wrongQIds
    };
    saveHistoryEntry(historyEntry);

    // Save to Leaderboard
    const playerName = getPlayerName();
    const myPid = (window.RealtimeSync && window.RealtimeSync.getPlayerId()) || localStorage.getItem('cnxhkh_player_id');
    const lbEntry = {
      id: 'lb_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      playerId: myPid,
      playerName: playerName,
      subject: currentSubject,
      score: score,
      percentage: percent,
      correctCount: correctCount,
      wrongCount: total - correctCount,
      totalQuestions: total,
      maxStreak: maxStreak,
      lesson: currentLesson,
      lessonName: getLessonDisplayName(currentLesson),
      dateStr: new Date().toLocaleDateString('vi-VN'),
      avatar: '⭐',
      isCurrentPlayer: true,
      timestamp: Date.now()
    };
    saveLeaderboardEntry(lbEntry);

    // Báo cáo hoàn thành bài thi cho realtime tracker
    if (window.RealtimeSync) {
      window.RealtimeSync.finishSession({
        finalScore: score,
        score: score,
        correctCount: correctCount,
        wrongCount: total - correctCount,
        percentage: percent,
        totalQuestions: total
      });
    }

    // Announce Rank on Summary Screen
    const rank = getPlayerRankInLeaderboard(lbEntry.id, currentLesson);
    const rankCallout = document.getElementById('summary-rank-callout');
    if (rankCallout) {
      rankCallout.style.display = 'flex';
      if (rank > 0 && rank <= 3) {
        const medal = rank === 1 ? '🥇' : (rank === 2 ? '🥈' : '🥉');
        rankCallout.innerHTML = `
          <span style="font-size: 1.6rem;">${medal}</span>
          <span>Đỉnh cao! Bạn đạt <strong>Hạng #${rank}</strong> trên Bảng xếp hạng với <strong>${score.toLocaleString()}</strong> điểm!</span>
        `;
        fireConfetti();
      } else if (rank > 0 && rank <= 10) {
        rankCallout.innerHTML = `
          <span style="font-size: 1.5rem;">🎖️</span>
          <span>Xuất sắc! Bạn lọt <strong>Top #${rank}</strong> Bảng xếp hạng với <strong>${score.toLocaleString()}</strong> điểm!</span>
        `;
      } else {
        rankCallout.innerHTML = `
          <span style="font-size: 1.3rem;">📊</span>
          <span>Điểm số <strong>${score.toLocaleString()} điểm</strong> của bạn đã được ghi nhận vào Bảng xếp hạng!</span>
        `;
      }
    }

    hasSavedCurrentSessionHistory = true;
  }

  // Render detailed review of wrong questions
  renderWrongQuestionsReview(wrongQuestions);
}

function renderWrongQuestionsReview(wrongQuestions) {
  const container = document.getElementById('wrong-review-section');
  const listEl = document.getElementById('wrong-review-list');
  const badgeEl = document.getElementById('wrong-review-badge');
  const subtitleEl = document.getElementById('wrong-review-subtitle');

  if (!container || !listEl) return;

  if (wrongQuestions.length === 0) {
    container.style.display = 'block';
    if (badgeEl) {
      badgeEl.textContent = '0 câu sai';
      badgeEl.style.background = 'var(--success-bg)';
      badgeEl.style.color = 'var(--success)';
      badgeEl.style.borderColor = 'var(--success)';
    }
    if (subtitleEl) subtitleEl.textContent = 'Bạn đã trả lời chính xác tất cả các câu hỏi!';
    listEl.innerHTML = `
      <div style="text-align:center; padding: 2rem; background: var(--bg-tertiary); border-radius: var(--radius-lg); border: 1px solid var(--border-color);">
        <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🎉</div>
        <div style="font-weight: 800; font-size: 1.15rem; color: var(--success); margin-bottom: 0.25rem;">Tuyệt vời! Không có câu nào làm sai</div>
        <div style="color: var(--text-secondary); font-size: 0.9rem;">Bạn đã nắm vững toàn bộ nội dung ôn tập.</div>
      </div>
    `;
    return;
  }

  container.style.display = 'block';
  if (badgeEl) {
    badgeEl.textContent = `${wrongQuestions.length} câu làm sai`;
    badgeEl.style.background = 'var(--danger-bg)';
    badgeEl.style.color = 'var(--danger)';
    badgeEl.style.borderColor = 'var(--danger)';
  }
  if (subtitleEl) subtitleEl.textContent = `Xem chi tiết đáp án chuẩn (bôi đỏ) cho ${wrongQuestions.length} câu bạn chưa làm đúng`;

  listEl.innerHTML = '';

  wrongQuestions.forEach((q) => {
    const userState = questionStates[q.id];
    const card = document.createElement('div');
    card.className = 'wrong-review-card';

    // Top Meta
    const topDiv = document.createElement('div');
    topDiv.className = 'wrong-card-top';

    const metaDiv = document.createElement('div');
    metaDiv.className = 'wrong-card-meta';
    metaDiv.innerHTML = `
      <span class="meta-tag lesson-tag">${escapeHtml(q.lesson)}</span>
      <span class="meta-tag type-tag">${getTypeLabel(q.type)}</span>
      <span class="meta-tag num-tag">Câu ${q.q_num}</span>
    `;

    const retryBtn = document.createElement('button');
    retryBtn.className = 'btn-retry-single-q';
    retryBtn.innerHTML = `<span>🎯</span> <span>Làm lại câu này</span>`;
    retryBtn.addEventListener('click', () => {
      retrySingleQuestion(q.id);
    });

    topDiv.appendChild(metaDiv);
    topDiv.appendChild(retryBtn);
    card.appendChild(topDiv);

    // Question Prompt
    const qText = document.createElement('div');
    qText.className = 'wrong-card-qtext';
    qText.textContent = q.question;
    card.appendChild(qText);

    // Answer Comparison Body
    const answersDiv = document.createElement('div');
    answersDiv.className = 'wrong-card-answers';

    if (q.type === 'single_choice') {
      const correctIdx = q.correct_answers[0];
      const correctText = q.options[correctIdx];
      const hasAnswered = userState && userState.isAnswered;
      const userIdx = userState?.userSelection;

      if (hasAnswered && userIdx !== undefined) {
        const userText = q.options[userIdx] || '(Không rõ)';
        answersDiv.innerHTML = `
          <div class="review-ans-box user-pick">
            <span class="ans-label">❌ Bạn đã chọn:</span>
            <span class="ans-value">${escapeHtml(userText)}</span>
          </div>
          <div class="review-ans-box correct-pick">
            <span class="ans-label">✅ Đáp án đúng chuẩn (bôi đỏ):</span>
            <span class="ans-value">${escapeHtml(correctText)}</span>
          </div>
        `;
      } else {
        answersDiv.innerHTML = `
          <div class="review-ans-box user-pick">
            <span class="ans-label">⚠️ Trạng thái:</span>
            <span class="ans-value">Chưa trả lời (Bỏ qua)</span>
          </div>
          <div class="review-ans-box correct-pick">
            <span class="ans-label">✅ Đáp án đúng chuẩn (bôi đỏ):</span>
            <span class="ans-value">${escapeHtml(correctText)}</span>
          </div>
        `;
      }
    } else if (q.type === 'multiple_choice') {
      const hasAnswered = userState && userState.isAnswered;
      const userPicks = userState?.userSelection || [];
      const correctPicks = q.correct_answers || [];

      const correctHtml = correctPicks.map(i => `<div>• ${escapeHtml(q.options[i])}</div>`).join('');
      const userHtml = userPicks.length > 0 
        ? userPicks.map(i => `<div>• ${escapeHtml(q.options[i])}</div>`).join('') 
        : '(Chưa chọn hoặc chưa chọn đủ đáp án)';

      answersDiv.innerHTML = `
        <div class="review-ans-box user-pick">
          <span class="ans-label">❌ Bạn đã chọn:</span>
          <div class="ans-value">${userHtml}</div>
        </div>
        <div class="review-ans-box correct-pick">
          <span class="ans-label">✅ Các đáp án đúng chuẩn (bôi đỏ):</span>
          <div class="ans-value">${correctHtml}</div>
        </div>
      `;
    } else if (q.type === 'true_false') {
      const userMap = userState?.userSelection || {};
      const rawMap = userState?.rawInputs || {};
      const useTextInput = isTextInputTrueFalse(q);
      let rowsHtml = '';
      q.items.forEach((it, itIdx) => {
        const userChoice = userMap[itIdx];
        const typedRaw = rawMap[itIdx] ? rawMap[itIdx].trim() : '';
        const userStr = useTextInput && typedRaw
          ? escapeHtml(typedRaw)
          : (userChoice === true ? 'ĐÚNG' : (userChoice === false ? 'SAI' : (useTextInput ? 'Chưa nhập' : 'Chưa chọn')));
        const correctStr = it.correct ? 'ĐÚNG' : 'SAI';
        const isThisItemRight = userChoice === it.correct;

        rowsHtml += `
          <tr>
            <td>${escapeHtml(it.statement)}</td>
            <td style="color:${isThisItemRight ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">
              ${isThisItemRight ? '✓' : '✕'} ${userStr}
            </td>
            <td style="color:var(--success); font-weight:800;">
              ✓ ${correctStr}
            </td>
          </tr>
        `;
      });

      answersDiv.innerHTML = `
        <table class="review-sub-table">
          <thead>
            <tr>
              <th>Mệnh đề</th>
              <th>${useTextInput ? 'Bạn đã nhập' : 'Bạn đã chọn'}</th>
              <th>Đáp án chuẩn</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      `;
    } else if (q.type === 'drag_drop_match') {
      const userMap = userState?.userSelection || {};
      let rowsHtml = '';
      q.pairs.forEach((pair, pIdx) => {
        const userMatched = userMap[pIdx] || '(Chưa ghép)';
        const isPairRight = userMap[pIdx] === pair.right;

        rowsHtml += `
          <tr>
            <td><strong>${escapeHtml(pair.left)}</strong></td>
            <td style="color:${isPairRight ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">
              ${isPairRight ? '✓' : '✕'} ${escapeHtml(userMatched)}
            </td>
            <td style="color:var(--success); font-weight:800;">
              ✓ ${escapeHtml(pair.right)}
            </td>
          </tr>
        `;
      });

      answersDiv.innerHTML = `
        <table class="review-sub-table">
          <thead>
            <tr>
              <th>Vế câu hỏi</th>
              <th>Bạn đã ghép</th>
              <th>Đáp án chuẩn ghép đúng</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      `;
    } else if (q.type === 'drag_drop_categorize') {
      const cat1 = q.categories[0];
      const cat2 = q.categories[1];
      const userMap = userState?.userSelection || {};

      const renderReviewCol = (cat) => {
        const placedInCol = Object.keys(userMap).filter(k => userMap[k] === cat.title);
        const correctItems = cat.items;
        
        let placedHtml = '';
        if (placedInCol.length > 0) {
          placedHtml = placedInCol.map(text => {
            const isRight = correctItems.includes(text);
            const trueCat = q.all_items.find(it => it.text === text)?.category || '';
            return `
              <div style="font-size:0.83rem; margin-bottom:0.35rem; display:flex; align-items:flex-start; gap:0.4rem;">
                <span style="color:${isRight ? 'var(--success)' : 'var(--danger)'}; font-weight:800; font-size:0.9rem;">${isRight ? '✓' : '✕'}</span>
                <div>
                  <span style="${isRight ? 'font-weight:600;' : 'color:var(--danger); text-decoration:line-through;'}">${escapeHtml(text)}</span>
                  ${!isRight ? `<div style="font-size:0.75rem; color:var(--text-secondary);">➔ Cột đúng: <strong style="color:var(--success);">${escapeHtml(trueCat || 'Để ở ngoài (Phương án gây nhiễu)')}</strong></div>` : ''}
                </div>
              </div>
            `;
          }).join('');
        } else {
          placedHtml = '<div style="font-size:0.8rem; color:var(--text-muted); font-style:italic;">(Chưa xếp mục nào vào đây)</div>';
        }

        return `
          <div style="background: var(--bg-secondary); border: 1.5px solid var(--border-color); border-radius: var(--radius-md); padding: 0.85rem;">
            <div style="font-weight: 800; font-size: 0.88rem; margin-bottom: 0.6rem; padding-bottom:0.35rem; border-bottom:1px solid var(--border-color); color:var(--text-primary);">
              ${escapeHtml(cat.title)}
            </div>
            <div style="font-size:0.78rem; font-weight:700; color:var(--text-secondary); margin-bottom:0.4rem;">Bạn đã xếp:</div>
            ${placedHtml}
            <div style="margin-top:0.6rem; padding-top:0.4rem; border-top:1px dashed var(--border-color);">
              <div style="font-size:0.78rem; font-weight:700; color:var(--success); margin-bottom:0.3rem;">Đáp án đúng chuẩn (${correctItems.length} mục):</div>
              ${correctItems.map(it => `<div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.2rem;">✓ ${escapeHtml(it)}</div>`).join('')}
            </div>
          </div>
        `;
      };

      answersDiv.innerHTML = `
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem; margin-top: 0.5rem;">
          ${renderReviewCol(cat1)}
          ${renderReviewCol(cat2)}
        </div>
      `;
    }

    card.appendChild(answersDiv);
    listEl.appendChild(card);
  });
}

function retrySingleQuestion(targetQid) {
  const targetQ = allQuestions.find(q => q.id === targetQid);
  if (!targetQ) return;

  const clonedQ = JSON.parse(JSON.stringify(targetQ));
  if (isShuffleOptions) {
    if (clonedQ.type === 'single_choice' || clonedQ.type === 'multiple_choice') {
      shuffleQuestionOptions(clonedQ);
    } else if (clonedQ.type === 'true_false' && clonedQ.items) {
      shuffleArray(clonedQ.items);
    } else if (clonedQ.type === 'drag_drop_match' && clonedQ.options_pool) {
      shuffleArray(clonedQ.options_pool);
    } else if (clonedQ.type === 'drag_drop_categorize' && clonedQ.all_items) {
      shuffleArray(clonedQ.all_items);
    }
  }

  activeQuestions = [clonedQ];
  questionStates = {};
  score = 0;
  streak = 0;
  maxStreak = 0;
  currentIndex = 0;
  hasSavedCurrentSessionHistory = false;

  document.getElementById('summary-screen').style.display = 'none';
  document.getElementById('quizizz-arena').style.display = 'flex';

  renderCurrentQuestion();
  renderDrawerGrid();
  updateProgressUI();
  updateScoreboard();
}

// ================= QUIZ HISTORY =================
const HISTORY_STORAGE_KEY = 'cnxhkh_quiz_history';
const MAX_HISTORY_ITEMS = 50;

function getLessonDisplayName(lessonKey) {
  if (lessonKey === 'all') return 'Tất cả bài học (Toàn bộ)';
  if (lessonKey === 'tx') return 'Bài Kiểm Tra Thường Xuyên';
  return `Bài ${lessonKey}`;
}

function getTypeDisplayName(typeKey) {
  switch (typeKey) {
    case 'single_choice': return 'Trắc nghiệm đơn';
    case 'multiple_choice': return 'Nhiều đáp án đúng';
    case 'true_false_group': return 'Đúng / Sai theo bảng';
    case 'drag_drop':
    case 'drag_drop_match':
    case 'drag_drop_categorize': return 'Kéo thả nối vế';
    default: return 'Tất cả dạng câu';
  }
}

function getHistoryList() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    console.error('Lỗi khi đọc lịch sử làm bài:', e);
    return [];
  }
}

function saveHistoryEntry(entry) {
  try {
    const list = getHistoryList();
    list.unshift(entry);
    if (list.length > MAX_HISTORY_ITEMS) {
      list.length = MAX_HISTORY_ITEMS;
    }
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Lỗi khi lưu lịch sử làm bài:', e);
  }
}

function clearAllHistory() {
  const history = getHistoryList();
  if (history.length === 0) {
    showToast('Hiện chưa có lịch sử làm bài nào để xóa.', 'info', 'Thông báo');
    return;
  }
  if (confirm('Bạn có chắc chắn muốn xóa toàn bộ lịch sử các lần làm bài? Dữ liệu đã xóa không thể khôi phục.')) {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    renderHistoryModal();
  }
}

function openHistoryModal() {
  renderHistoryModal();
  const overlay = document.getElementById('history-modal-overlay');
  if (overlay) {
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeHistoryModal() {
  const overlay = document.getElementById('history-modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function renderHistoryModal() {
  const statsContainer = document.getElementById('history-summary-stats');
  const listContainer = document.getElementById('history-list');
  if (!statsContainer || !listContainer) return;

  const history = getHistoryList();

  if (history.length === 0) {
    statsContainer.innerHTML = `
      <div class="history-stat-card"><div class="num">0</div><div class="lbl">Lượt làm</div></div>
      <div class="history-stat-card"><div class="num">0</div><div class="lbl">Điểm cao nhất</div></div>
      <div class="history-stat-card"><div class="num">0%</div><div class="lbl">Độ chính xác TB</div></div>
      <div class="history-stat-card"><div class="num">0</div><div class="lbl">Tổng câu đã làm</div></div>
    `;

    listContainer.innerHTML = `
      <div style="text-align: center; padding: 3rem 1rem; color: var(--text-secondary);">
        <div style="font-size: 3rem; margin-bottom: 0.75rem;">📭</div>
        <div style="font-weight: 700; font-size: 1.1rem; color: var(--text-primary); margin-bottom: 0.4rem;">Chưa có lịch sử làm bài nào</div>
        <div style="font-size: 0.88rem; max-width: 380px; margin: 0 auto; color: var(--text-muted); line-height: 1.5;">
          Hoàn thành một lượt làm bài trắc nghiệm để hệ thống tự động ghi nhận kết quả, điểm số và chuỗi đúng tại đây!
        </div>
      </div>
    `;
    return;
  }

  // Calculate aggregated stats
  const totalAttempts = history.length;
  const bestScore = Math.max(...history.map(h => h.score || 0));
  const sumCorrect = history.reduce((sum, h) => sum + (h.correctCount || 0), 0);
  const sumTotalQ = history.reduce((sum, h) => sum + (h.totalQuestions || 0), 0);
  const avgAccuracy = sumTotalQ > 0 ? Math.round((sumCorrect / sumTotalQ) * 100) : 0;

  statsContainer.innerHTML = `
    <div class="history-stat-card"><div class="num">${totalAttempts}</div><div class="lbl">Lượt làm</div></div>
    <div class="history-stat-card"><div class="num">${bestScore.toLocaleString()}</div><div class="lbl">Điểm cao nhất</div></div>
    <div class="history-stat-card"><div class="num">${avgAccuracy}%</div><div class="lbl">Độ chính xác TB</div></div>
    <div class="history-stat-card"><div class="num">${sumTotalQ}</div><div class="lbl">Tổng câu đã làm</div></div>
  `;

  let listHtml = '';
  history.forEach(item => {
    const badgeClass = item.percentage >= 80 ? 'badge-high' : (item.percentage >= 50 ? 'badge-med' : 'badge-low');
    const hasWrongs = item.wrongQIds && item.wrongQIds.length > 0;

    listHtml += `
      <div class="history-card" data-id="${item.id}">
        <div class="history-card-top">
          <div class="history-card-tags">
            <span class="history-tag">📅 ${escapeHtml(item.dateStr)}</span>
            <span class="history-tag">📖 ${escapeHtml(item.lessonName || getLessonDisplayName(item.lesson))}</span>
            <span class="history-tag">🏷️ ${escapeHtml(getTypeDisplayName(item.type))}</span>
          </div>
          <span class="history-percent-badge ${badgeClass}">${item.percentage}% Chính xác</span>
        </div>

        <div class="history-card-details">
          <span>🎯 Đúng: <strong style="color:var(--success); font-family:var(--font-mono);">${item.correctCount} / ${item.totalQuestions}</strong></span>
          <span>❌ Sai: <strong style="color:var(--danger); font-family:var(--font-mono);">${item.wrongCount}</strong></span>
          <span>🏆 Điểm: <strong style="color:var(--primary); font-family:var(--font-mono);">${(item.score || 0).toLocaleString()}</strong></span>
          <span>🔥 Chuỗi: <strong style="font-family:var(--font-mono);">${item.maxStreak || 0}</strong></span>
        </div>

        <div class="history-card-actions">
          <button class="btn-history-action retake" onclick="retakeLessonFromHistory('${item.lesson}')">
            <span>🔄</span> Luyện lại bài này
          </button>
          ${hasWrongs ? `
            <button class="btn-history-action retry-wrong" onclick="practiceWrongFromHistory('${item.id}')">
              <span>🎯</span> Ôn ${item.wrongQIds.length} câu sai lượt này
            </button>
          ` : ''}
        </div>
      </div>
    `;
  });

  listContainer.innerHTML = listHtml;
}

function retakeLessonFromHistory(lessonKey) {
  closeHistoryModal();
  currentLesson = lessonKey;
  localStorage.setItem('cnx_current_lesson', currentLesson);
  // Update lesson tab UI
  document.querySelectorAll('#lesson-tabs .tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lesson === lessonKey);
  });
  applyFiltersAndReset(0);
}

function practiceWrongFromHistory(attemptId) {
  const list = getHistoryList();
  const attempt = list.find(a => a.id === attemptId);
  if (!attempt || !attempt.wrongQIds || attempt.wrongQIds.length === 0) {
    showToast('Không tìm thấy danh sách câu sai của lượt làm này.', 'info', 'Thông báo');
    return;
  }

  // Find matching questions from allQuestions
  const wrongSet = new Set(attempt.wrongQIds);
  const targetQuestions = allQuestions.filter(q => wrongSet.has(q.id));
  if (targetQuestions.length === 0) {
    showToast('Không tìm thấy dữ liệu câu hỏi tương ứng trong ngân hàng câu hỏi.', 'warning', 'Thông báo');
    return;
  }

  closeHistoryModal();
  activeQuestions = JSON.parse(JSON.stringify(targetQuestions));
  questionStates = {};
  score = 0;
  streak = 0;
  maxStreak = 0;
  currentIndex = 0;
  hasSavedCurrentSessionHistory = false;

  document.getElementById('summary-screen').style.display = 'none';
  document.getElementById('quizizz-arena').style.display = 'flex';
  renderCurrentQuestion();
  renderDrawerGrid();
  updateProgressUI();
  updateScoreboard();
}

// Expose globally for inline onclick triggers
window.retakeLessonFromHistory = retakeLessonFromHistory;
window.practiceWrongFromHistory = practiceWrongFromHistory;

// ================= LEADERBOARD =================
const LEADERBOARD_STORAGE_KEY = 'cnxhkh_leaderboard';
const PLAYER_NAME_STORAGE_KEY = 'cnxhkh_player_name';
const DEFAULT_PLAYER_NAME = 'Học viên xuất sắc';
let currentLeaderboardScope = 'all';

function getPlayerName() {
  try {
    return localStorage.getItem(PLAYER_NAME_STORAGE_KEY) || DEFAULT_PLAYER_NAME;
  } catch (e) {
    return DEFAULT_PLAYER_NAME;
  }
}

function setPlayerName(name) {
  const clean = (name || '').trim();
  if (!clean) return;
  try {
    localStorage.setItem(PLAYER_NAME_STORAGE_KEY, clean);
    const list = getLeaderboardEntries();
    list.forEach(item => {
      if (item.isCurrentPlayer) {
        item.playerName = clean;
      }
    });
    localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(list));
    renderLeaderboard();
  } catch (e) {
    console.error('Lỗi khi lưu tên người chơi:', e);
  }
}

function getLeaderboardEntries() {
  try {
    const raw = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return [];
    let parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Automatically purge any mock/default entries from previous versions
    const clean = parsed.filter(e => e && e.id && !e.id.startsWith('lb_def_') && e.isCurrentPlayer !== false);
    if (clean.length !== parsed.length) {
      localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(clean));
    }
    return clean;
  } catch (e) {
    console.error('Lỗi khi đọc bảng xếp hạng:', e);
    return [];
  }
}

function saveLeaderboardEntry(entry) {
  try {
    const list = getLeaderboardEntries();
    list.push(entry);
    list.sort((a, b) => (b.score - a.score) || (b.percentage - a.percentage) || ((b.maxStreak || 0) - (a.maxStreak || 0)));
    if (list.length > 100) {
      list.length = 100;
    }
    localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(list));

    // Đồng bộ tức thì lên đám mây Firebase Realtime Database đa thiết bị
    if (window.RealtimeSync) {
      window.RealtimeSync.saveLeaderboardScore(entry);
    }
  } catch (e) {
    console.error('Lỗi khi lưu bảng xếp hạng:', e);
  }
}

function resetLeaderboard() {
  const list = getLeaderboardEntries();
  if (list.length === 0) {
    showToast('Hiện chưa có dữ liệu bảng xếp hạng nào để xóa.', 'info', 'Thông báo');
    return;
  }
  if (confirm('Bạn có chắc chắn muốn xóa toàn bộ lịch sử điểm số trên Bảng xếp hạng?')) {
    try {
      localStorage.removeItem(LEADERBOARD_STORAGE_KEY);
      renderLeaderboard();
    } catch (e) {
      console.error('Lỗi khi xóa bảng xếp hạng:', e);
    }
  }
}

function getPlayerRankInLeaderboard(entryId, scope) {
  const list = getLeaderboardEntries();
  const filtered = scope === 'all' ? list : list.filter(e => e.lesson === scope || e.lesson === 'all');
  filtered.sort((a, b) => (b.score - a.score) || (b.percentage - a.percentage) || ((b.maxStreak || 0) - (a.maxStreak || 0)));
  const idx = filtered.findIndex(e => e.id === entryId);
  return idx >= 0 ? idx + 1 : -1;
}

function openLeaderboardModal() {
  const nameInput = document.getElementById('player-name-input');
  if (nameInput) {
    nameInput.value = getPlayerName();
  }
  if (currentLesson && currentLesson !== 'all') {
    currentLeaderboardScope = currentLesson;
  } else {
    currentLeaderboardScope = 'all';
  }
  updateLeaderboardScopeTabsUI();

  // Kiểm tra trạng thái Online / Offline
  const cloudStatusEl = document.getElementById('leaderboard-cloud-status');
  const cloudIconEl = document.getElementById('cloud-status-icon');
  const cloudTextEl = document.getElementById('cloud-status-text');

  if (window.RealtimeSync && window.RealtimeSync.isConfigured()) {
    if (cloudStatusEl) {
      cloudStatusEl.className = 'leaderboard-cloud-status cloud-status-online';
      if (cloudIconEl) cloudIconEl.textContent = '🟢';
      if (cloudTextEl) cloudTextEl.textContent = 'Trực tuyến • Bảng xếp hạng đồng bộ toàn mạng (Realtime giữa các máy)';
    }

    // Đăng ký lắng nghe realtime từ Firebase
    if (currentLeaderboardUnsubscribe) {
      currentLeaderboardUnsubscribe();
    }
    currentLeaderboardUnsubscribe = window.RealtimeSync.subscribeLeaderboard(
      currentSubject,
      currentLeaderboardScope,
      function(onlineEntries) {
        renderLeaderboard(onlineEntries);
      }
    );
  } else {
    if (cloudStatusEl) {
      cloudStatusEl.className = 'leaderboard-cloud-status cloud-status-offline';
      if (cloudIconEl) cloudIconEl.textContent = '🟠';
      if (cloudTextEl) cloudTextEl.textContent = 'Cục bộ • Chưa cấu hình Firebase (Xem file firebase-config.js để kích hoạt BXH Online đa thiết bị)';
    }
    renderLeaderboard();
  }

  const overlay = document.getElementById('leaderboard-modal-overlay');
  if (overlay) {
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeLeaderboardModal() {
  if (currentLeaderboardUnsubscribe) {
    currentLeaderboardUnsubscribe();
    currentLeaderboardUnsubscribe = null;
  }
  const overlay = document.getElementById('leaderboard-modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function updateLeaderboardScopeTabsUI() {
  document.querySelectorAll('#leaderboard-scope-tabs .scope-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.scope === currentLeaderboardScope);
  });
}

function renderLeaderboard(customEntries) {
  const podiumEl = document.getElementById('leaderboard-podium');
  const tableBodyEl = document.getElementById('ranking-table-body');
  const tableWrapperEl = document.getElementById('ranking-table-wrapper');
  const emptyStateEl = document.getElementById('leaderboard-empty-state');
  const myRankBanner = document.getElementById('my-rank-banner');
  const myRankBadge = document.getElementById('my-rank-badge');
  const myRankTitle = document.getElementById('my-rank-title');
  const myRankDetails = document.getElementById('my-rank-details');

  if (!podiumEl || !tableBodyEl) return;

  let allEntries = customEntries;
  if (!allEntries || !Array.isArray(allEntries)) {
    allEntries = getLeaderboardEntries();
  }

  let filtered = currentLeaderboardScope === 'all' 
    ? allEntries 
    : allEntries.filter(e => String(e.lesson) === String(currentLeaderboardScope) || e.lesson === 'all');

  filtered.sort((a, b) => (b.score - a.score) || (b.percentage - a.percentage) || ((b.maxStreak || 0) - (a.maxStreak || 0)));

  // Nhận diện người chơi hiện tại trên thiết bị này
  const myPid = (window.RealtimeSync && window.RealtimeSync.getPlayerId()) || localStorage.getItem('cnxhkh_player_id');
  const currentName = getPlayerName().toLowerCase().trim();

  let myRankIndex = -1;
  filtered.forEach((e, idx) => {
    if ((e.playerId && e.playerId === myPid) || (e.playerName && e.playerName.toLowerCase().trim() === currentName)) {
      e.isCurrentPlayer = true;
      if (myRankIndex === -1) myRankIndex = idx;
    }
  });

  // Hiển thị banner vị trí của bạn
  if (myRankBanner && myRankIndex >= 0) {
    const myEntry = filtered[myRankIndex];
    const rankNum = myRankIndex + 1;
    myRankBanner.style.display = 'flex';
    if (myRankBadge) myRankBadge.textContent = `#${rankNum}`;
    if (myRankTitle) myRankTitle.textContent = `Thứ hạng của bạn: Hạng #${rankNum} / ${filtered.length} học viên`;
    if (myRankDetails) myRankDetails.textContent = `Điểm số: ${(myEntry.score || 0).toLocaleString()} • Độ chính xác: ${myEntry.percentage}% • Chuỗi đúng tối đa: 🔥 ${myEntry.maxStreak || 0}`;
  } else if (myRankBanner) {
    myRankBanner.style.display = 'none';
  }

  if (filtered.length === 0) {
    podiumEl.innerHTML = '';
    podiumEl.style.display = 'none';
    tableWrapperEl.style.display = 'none';
    if (emptyStateEl) {
      emptyStateEl.style.display = 'block';
      const scopeLabel = currentLeaderboardScope === 'all' ? 'bài học nào' : `Bài ${currentLeaderboardScope}`;
      emptyStateEl.innerHTML = `
        <div style="text-align: center; padding: 3.5rem 1rem; color: var(--text-secondary);">
          <div style="font-size: 3.2rem; margin-bottom: 0.75rem;">🏆</div>
          <div style="font-weight: 800; font-size: 1.15rem; color: var(--text-primary); margin-bottom: 0.4rem;">Chưa có lượt làm bài nào cho ${scopeLabel}</div>
          <div style="font-size: 0.88rem; max-width: 420px; margin: 0 auto; color: var(--text-muted); line-height: 1.5;">
            Hãy hoàn thành bài tập trắc nghiệm để ghi danh điểm số thật của bạn lên Bảng xếp hạng nhé!
          </div>
        </div>
      `;
    }
    return;
  }

  if (emptyStateEl) emptyStateEl.style.display = 'none';
  podiumEl.style.display = 'flex';

  // Render Top 3 Podium
  const top1 = filtered[0];
  const top2 = filtered.length > 1 ? filtered[1] : null;
  const top3 = filtered.length > 2 ? filtered[2] : null;

  let podiumHtml = '';

  // 2nd Place (Silver)
  if (top2) {
    podiumHtml += `
      <div class="podium-card rank-2">
        <div class="podium-avatar">
          ${top2.avatar || '🥈'}
          <span class="podium-badge">🥈</span>
        </div>
        <div class="podium-name" title="${escapeHtml(top2.playerName)}">
          ${escapeHtml(top2.playerName)}
          ${top2.isCurrentPlayer ? '<span class="current-user-tag">Bạn</span>' : ''}
        </div>
        <div class="podium-score">${(top2.score || 0).toLocaleString()}</div>
        <div class="podium-meta">🎯 ${top2.percentage}% • ${escapeHtml(top2.lessonName || ('Bài ' + top2.lesson))}</div>
      </div>
    `;
  }

  // 1st Place (Gold)
  if (top1) {
    podiumHtml += `
      <div class="podium-card rank-1">
        <span class="podium-crown">👑</span>
        <div class="podium-avatar">
          ${top1.avatar || '🥇'}
          <span class="podium-badge">🥇</span>
        </div>
        <div class="podium-name" title="${escapeHtml(top1.playerName)}">
          ${escapeHtml(top1.playerName)}
          ${top1.isCurrentPlayer ? '<span class="current-user-tag">Bạn</span>' : ''}
        </div>
        <div class="podium-score">${(top1.score || 0).toLocaleString()}</div>
        <div class="podium-meta">🎯 ${top1.percentage}% • ${escapeHtml(top1.lessonName || ('Bài ' + top1.lesson))}</div>
      </div>
    `;
  }

  // 3rd Place (Bronze)
  if (top3) {
    podiumHtml += `
      <div class="podium-card rank-3">
        <div class="podium-avatar">
          ${top3.avatar || '🥉'}
          <span class="podium-badge">🥉</span>
        </div>
        <div class="podium-name" title="${escapeHtml(top3.playerName)}">
          ${escapeHtml(top3.playerName)}
          ${top3.isCurrentPlayer ? '<span class="current-user-tag">Bạn</span>' : ''}
        </div>
        <div class="podium-score">${(top3.score || 0).toLocaleString()}</div>
        <div class="podium-meta">🎯 ${top3.percentage}% • ${escapeHtml(top3.lessonName || ('Bài ' + top3.lesson))}</div>
      </div>
    `;
  }

  podiumEl.innerHTML = podiumHtml;

  // Render Table (Rank 4+)
  const tableRows = filtered.slice(3);
  if (tableRows.length === 0) {
    tableWrapperEl.style.display = 'none';
  } else {
    tableWrapperEl.style.display = 'block';
    tableBodyEl.innerHTML = tableRows.map((entry, idx) => {
      const rankNum = idx + 4;
      const isUser = entry.isCurrentPlayer;
      return `
        <tr class="${isUser ? 'current-user-row' : ''}">
          <td style="text-align: center;">
            <span class="rank-pill">${rankNum}</span>
          </td>
          <td>
            <div class="player-cell">
              <span class="player-avatar-small">${entry.avatar || '👤'}</span>
              <span>${escapeHtml(entry.playerName)}</span>
              ${isUser ? '<span class="current-user-tag">Bạn</span>' : ''}
            </div>
          </td>
          <td style="text-align: center;">
            <span class="history-tag" style="font-size:0.75rem;">${escapeHtml(entry.lessonName || ('Bài ' + entry.lesson))}</span>
          </td>
          <td style="text-align: right; font-weight: 800; font-family: var(--font-mono); color: var(--primary);">
            ${(entry.score || 0).toLocaleString()}
          </td>
          <td style="text-align: center; font-weight: 700; color: ${entry.percentage >= 80 ? 'var(--success)' : (entry.percentage >= 50 ? '#f59e0b' : 'var(--danger)')};">
            ${entry.percentage}%
          </td>
          <td style="text-align: center; font-weight: 700;">
            🔥 ${entry.maxStreak || 0}
          </td>
          <td style="text-align: right; color: var(--text-muted); font-size: 0.8rem;">
            ${escapeHtml(entry.dateStr || '')}
          </td>
        </tr>
      `;
    }).join('');
  }
}

// ================= QUESTION NAVIGATOR DRAWER =================
function renderDrawerGrid() {
  const grid = document.getElementById('drawer-grid');
  grid.innerHTML = '';

  const legend = document.getElementById('drawer-legend');
  if (legend) {
    if (isExamMode) {
      legend.innerHTML = `
        <span><i class="dot unanswered"></i> Chưa làm</span>
        <span><i class="dot exam-done-dot"></i> Đã chọn</span>
        <span><i class="dot exam-flag-dot"></i> Đặt cờ 🚩</span>
      `;
    } else {
      legend.innerHTML = `
        <span><i class="dot unanswered"></i> Chưa làm</span>
        <span><i class="dot correct"></i> Đúng</span>
        <span><i class="dot incorrect"></i> Sai</span>
      `;
    }
  }

  activeQuestions.forEach((q, idx) => {
    const cell = document.createElement('div');
    cell.className = 'nav-cell';
    cell.id = `nav-cell-${q.id}`;
    cell.textContent = idx + 1;
    cell.title = `Câu ${idx + 1} (${q.lesson} - Câu ${q.q_num})`;

    const state = questionStates[q.id];
    if (isExamMode) {
      if (hasExamDraftAnswer(q)) cell.classList.add('exam-answered');
      if (examFlags[q.id]) cell.classList.add('exam-flagged');
    } else if (state && state.isAnswered) {
      cell.classList.add(state.isCorrect ? 'qz-done-correct' : 'qz-done-wrong');
    }

    if (idx === currentIndex) {
      cell.classList.add('current');
    }

    cell.addEventListener('click', () => {
      if (autoNextTimeout) {
        clearTimeout(autoNextTimeout);
        autoNextTimeout = null;
      }
      currentIndex = idx;
      renderCurrentQuestion();
      closeDrawer();
    });

    grid.appendChild(cell);
  });
}

function updateDrawerCell(qid) {
  const cell = document.getElementById(`nav-cell-${qid}`);
  if (!cell) return;
  if (isExamMode) {
    const q = activeQuestions.find(item => item.id === qid);
    cell.classList.toggle('exam-answered', Boolean(q && hasExamDraftAnswer(q)));
    cell.classList.toggle('exam-flagged', Boolean(examFlags[qid]));
    return;
  }
  const state = questionStates[qid];
  if (state && state.isAnswered) {
    cell.classList.remove('qz-done-correct', 'qz-done-wrong');
    cell.classList.add(state.isCorrect ? 'qz-done-correct' : 'qz-done-wrong');
  }
}

function updateDrawerCurrentHighlight() {
  document.querySelectorAll('.nav-cell').forEach((c, idx) => {
    if (idx === currentIndex) c.classList.add('current');
    else c.classList.remove('current');
  });
}

function openDrawer() {
  document.getElementById('drawer-overlay').classList.add('active');
  document.getElementById('drawer-panel').classList.add('open');
}

function closeDrawer() {
  document.getElementById('drawer-overlay').classList.remove('active');
  document.getElementById('drawer-panel').classList.remove('open');
}

// ================= NAVIGATION =================
let autoNextTimeout = null;

function scheduleAutoAdvance(delayMs) {
  if (autoNextTimeout) {
    clearTimeout(autoNextTimeout);
    autoNextTimeout = null;
  }

  const nextBtn = document.getElementById('btn-next-question');

  if (!autoAdvanceEnabled) {
    if (nextBtn) {
      nextBtn.innerHTML = `<span>Câu tiếp theo</span> <span>➜</span>`;
    }
    return;
  }

  // Update button label to indicate auto-advancing
  if (nextBtn) {
    const sec = (delayMs / 1000).toFixed(1);
    nextBtn.innerHTML = `<span>Tự chuyển câu (${sec}s)</span> <span>➜</span>`;
  }

  autoNextTimeout = setTimeout(() => {
    autoNextTimeout = null;
    goToNextQuestion();
  }, delayMs);
}

function goToNextQuestion() {
  if (autoNextTimeout) {
    clearTimeout(autoNextTimeout);
    autoNextTimeout = null;
  }
  if (currentIndex < activeQuestions.length - 1) {
    currentIndex++;
    renderCurrentQuestion();
  } else if (isExamMode) {
    showToast('Đây là câu cuối cùng của đề thi. Hãy rà soát lại các câu đặt cờ 🚩 hoặc bấm "Nộp bài chấm điểm"!', 'info', 'Cuối đề thi');
  } else {
    showCompletionScreen();
  }
}

function goToPrevQuestion() {
  if (autoNextTimeout) {
    clearTimeout(autoNextTimeout);
    autoNextTimeout = null;
  }
  if (currentIndex > 0) {
    currentIndex--;
    renderCurrentQuestion();
  }
}

// ================= EVENT LISTENERS =================
function initEventListeners() {
  // Unified Subject Selector (Đồng nhất cả Laptop & Mobile)
  const mainSubSelect = document.getElementById('main-subject-select') || document.getElementById('mobile-subject-select');
  if (mainSubSelect) {
    mainSubSelect.addEventListener('change', (e) => {
      switchSubject(e.target.value);
    });
  }

  // Unified Lesson Selector (Đồng nhất cả Laptop & Mobile)
  const mainLessonSelect = document.getElementById('main-lesson-select') || document.getElementById('mobile-lesson-select');
  if (mainLessonSelect) {
    mainLessonSelect.addEventListener('change', (e) => {
      currentSpecialVaultFilter = null;
      currentLesson = e.target.value;
      localStorage.setItem('cnx_current_lesson', currentLesson);
      updateAppSelectors();
      applyFiltersAndReset(0);
    });
  }

  initSmartStudyAndExamEvents();

  // Theme Toggle
  document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);

  // Sound Toggle
  document.getElementById('sound-toggle')?.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    const icon = document.getElementById('sound-icon');
    if (icon) icon.textContent = soundEnabled ? '🔊' : '🔇';
  });

  // Drawer Toggles
  document.getElementById('drawer-toggle-btn')?.addEventListener('click', openDrawer);
  document.getElementById('btn-open-nav-drawer')?.addEventListener('click', openDrawer);
  document.getElementById('drawer-close-btn')?.addEventListener('click', closeDrawer);
  document.getElementById('drawer-overlay')?.addEventListener('click', closeDrawer);

  // Next / Prev buttons
  document.getElementById('btn-next-question')?.addEventListener('click', goToNextQuestion);
  document.getElementById('btn-next-q')?.addEventListener('click', goToNextQuestion);
  document.getElementById('btn-prev-q')?.addEventListener('click', goToPrevQuestion);

  // Lesson Tabs
  document.getElementById('lesson-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentLesson = btn.dataset.lesson;
    localStorage.setItem('cnx_current_lesson', currentLesson);
    applyFiltersAndReset(0);
  });

  // Type Filter
  document.getElementById('type-filter')?.addEventListener('change', (e) => {
    currentType = e.target.value;
    localStorage.setItem('cnx_current_type', currentType);
    applyFiltersAndReset(0);
  });

  // Shuffle Questions Toggle
  const shuffleQuestionsToggle = document.getElementById('shuffle-questions-toggle');
  if (shuffleQuestionsToggle) {
    shuffleQuestionsToggle.checked = isShuffleQuestions;
    shuffleQuestionsToggle.addEventListener('change', (e) => {
      isShuffleQuestions = e.target.checked;
      localStorage.setItem('cnx_shuffle_questions', isShuffleQuestions);
      applyFiltersAndReset(0);
    });
  }

  // Shuffle Options Toggle
  const shuffleOptionsToggle = document.getElementById('shuffle-options-toggle');
  if (shuffleOptionsToggle) {
    shuffleOptionsToggle.checked = isShuffleOptions;
    shuffleOptionsToggle.addEventListener('change', (e) => {
      isShuffleOptions = e.target.checked;
      localStorage.setItem('cnx_shuffle_options', isShuffleOptions);
      applyFiltersAndReset(0);
    });
  }

  // Legacy Shuffle Toggle support
  document.getElementById('shuffle-toggle')?.addEventListener('change', (e) => {
    isShuffleQuestions = e.target.checked;
    isShuffleOptions = e.target.checked;
    localStorage.setItem('cnx_shuffle_questions', isShuffleQuestions);
    localStorage.setItem('cnx_shuffle_options', isShuffleOptions);
    if (shuffleQuestionsToggle) shuffleQuestionsToggle.checked = isShuffleQuestions;
    if (shuffleOptionsToggle) shuffleOptionsToggle.checked = isShuffleOptions;
    applyFiltersAndReset(0);
  });

  // Summary buttons: reload/restart in place
  document.getElementById('btn-restart-quiz')?.addEventListener('click', () => {
    applyFiltersAndReset(0);
  });

  // Reload button in header: reset & reload questions in place without full page jump
  document.getElementById('reload-page-btn')?.addEventListener('click', () => {
    const btn = document.getElementById('reload-page-btn');
    if (btn) {
      btn.classList.add('spinning');
      setTimeout(() => btn.classList.remove('spinning'), 600);
    }
    applyFiltersAndReset(0);
  });

  // Auto-advance toggle
  document.getElementById('autoadvance-toggle')?.addEventListener('change', (e) => {
    autoAdvanceEnabled = e.target.checked;
    if (!autoAdvanceEnabled && autoNextTimeout) {
      clearTimeout(autoNextTimeout);
      autoNextTimeout = null;
      const nextBtn = document.getElementById('btn-next-question');
      if (nextBtn) nextBtn.innerHTML = `<span>Câu tiếp theo</span> <span>➜</span>`;
    }
  });

  // History Modal
  document.getElementById('history-toggle-btn')?.addEventListener('click', openHistoryModal);
  document.getElementById('btn-open-history-summary')?.addEventListener('click', openHistoryModal);
  document.getElementById('history-modal-close')?.addEventListener('click', closeHistoryModal);
  document.getElementById('btn-close-history-modal')?.addEventListener('click', closeHistoryModal);
  document.getElementById('btn-clear-history')?.addEventListener('click', clearAllHistory);

  document.getElementById('history-modal-overlay')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'history-modal-overlay') {
      closeHistoryModal();
    }
  });

  // Leaderboard Modal
  document.getElementById('leaderboard-toggle-btn')?.addEventListener('click', openLeaderboardModal);
  document.getElementById('btn-open-leaderboard-summary')?.addEventListener('click', openLeaderboardModal);
  document.getElementById('leaderboard-modal-close')?.addEventListener('click', closeLeaderboardModal);
  document.getElementById('btn-close-leaderboard-modal')?.addEventListener('click', closeLeaderboardModal);
  document.getElementById('btn-reset-leaderboard')?.addEventListener('click', resetLeaderboard);

  document.getElementById('leaderboard-modal-overlay')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'leaderboard-modal-overlay') {
      closeLeaderboardModal();
    }
  });

  // Save Player Name
  document.getElementById('btn-save-player-name')?.addEventListener('click', () => {
    const input = document.getElementById('player-name-input');
    if (input) {
      const val = input.value.trim();
      if (!val) {
        showToast('Vui lòng nhập tên của bạn (tối đa 25 ký tự).', 'warning', 'Nhắc nhở');
        return;
      }
      setPlayerName(val);
      showToast('Đã cập nhật tên người chơi thành công!', 'success', 'Thành công');
    }
  });

  document.getElementById('player-name-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const val = e.target.value.trim();
      if (val) {
        setPlayerName(val);
        showToast('Đã cập nhật tên người chơi thành công!', 'success', 'Thành công');
      }
    }
  });

  // Leaderboard Scope Tabs
  document.getElementById('leaderboard-scope-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.scope-tab');
    if (!btn) return;
    currentLeaderboardScope = btn.dataset.scope;
    updateLeaderboardScopeTabsUI();
    renderLeaderboard();
  });

  document.getElementById('btn-review-mistakes')?.addEventListener('click', () => {
    const wrongQuestions = activeQuestions.filter(q => !questionStates[q.id]?.isCorrect);
    if (wrongQuestions.length === 0) {
      showToast('Tuyệt vời! Bạn không có câu nào làm sai cả.', 'success', 'Chúc mừng');
      return;
    }
    // Filter to only wrong questions
    activeQuestions = JSON.parse(JSON.stringify(wrongQuestions));
    if (isShuffleQuestions) {
      shuffleArray(activeQuestions);
    }
    if (isShuffleOptions) {
      activeQuestions.forEach(q => {
        if (q.type === 'single_choice' || q.type === 'multiple_choice') {
          shuffleQuestionOptions(q);
        } else if (q.type === 'true_false' && q.items) {
          shuffleArray(q.items);
        } else if (q.type === 'drag_drop_match' && q.options_pool) {
          shuffleArray(q.options_pool);
        } else if (q.type === 'drag_drop_categorize' && q.all_items) {
          shuffleArray(q.all_items);
        }
      });
    }
    questionStates = {};
    score = 0;
    streak = 0;
    maxStreak = 0;
    currentIndex = 0;
    hasSavedCurrentSessionHistory = false;

    document.getElementById('summary-screen').style.display = 'none';
    document.getElementById('quizizz-arena').style.display = 'flex';
    renderCurrentQuestion();
    renderDrawerGrid();
    updateProgressUI();
    updateScoreboard();
  });

  // Keyboard Navigation:
  // Escape: Close modals or question drawer
  // Space / Enter: Submit multi-choice or advance to Next Question
  // ArrowLeft / ArrowRight: Prev / Next Question
  // Keys 1-5 or A-E: Pick/toggle options A-E
  // S: Star/Bookmark question | F: Flag question in Exam Mode
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeHistoryModal();
      closeLeaderboardModal();
      closeExamSetupModal();
      closeSearchModal();
      closeMasteryModal();
      closeDrawer();
      return;
    }

    // Ignore shortcuts when typing inside inputs/selects/textareas or when any modal is open
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
      return;
    }
    if (document.querySelector('.modal-overlay.active')) {
      return;
    }

    const q = activeQuestions[currentIndex];
    if (!q) return;

    if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      toggleQuestionBookmark(q);
      return;
    }

    if ((e.key === 'f' || e.key === 'F') && isExamMode) {
      e.preventDefault();
      toggleExamFlag(q);
      return;
    }

    // If feedback banner is shown and user hits Space, Enter, or ArrowRight -> Next Question!
    const banner = document.getElementById('feedback-banner');
    const bannerVisible = banner && (banner.classList.contains('show-correct') || banner.classList.contains('show-wrong'));
    if (bannerVisible && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
      e.preventDefault();
      goToNextQuestion();
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPrevQuestion();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToNextQuestion();
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && !bannerVisible) {
      if (isExamMode) {
        e.preventDefault();
        goToNextQuestion();
        return;
      }
      if (q.type === 'multiple_choice' && !questionStates[q.id]?.isAnswered && multiSelectionBuffer.length > 0) {
        e.preventDefault();
        handleMultiChoiceSubmit(q);
        return;
      }
    }

    // Keys 1-5 / A-E for single_choice & multiple_choice
    if ((q.type === 'single_choice' || q.type === 'multiple_choice') && !questionStates[q.id]?.isAnswered) {
      const keyMap = {
        '1': 0, '2': 1, '3': 2, '4': 3, '5': 4,
        'a': 0, 'b': 1, 'c': 2, 'd': 3, 'e': 4,
        'A': 0, 'B': 1, 'C': 2, 'D': 3, 'E': 4
      };
      if (e.key in keyMap) {
        const optIdx = keyMap[e.key];
        if (optIdx < q.options.length) {
          e.preventDefault();
          if (isExamMode) {
            handleExamChoiceDraft(q, optIdx, q.type === 'multiple_choice');
          } else if (q.type === 'single_choice') {
            handleSingleChoiceAnswer(q, optIdx);
          } else {
            const btn = document.getElementById(`qz-opt-${optIdx}`);
            if (btn) handleMultiChoiceToggle(q, optIdx, btn);
          }
        }
      }
    }
  });
}

// ================= SMART STUDY VAULT, MOCK EXAM 50Q, SEARCH & MASTERY =================
function getStudyVault() {
  try {
    const raw = localStorage.getItem(STUDY_VAULT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      bookmarks: parsed.bookmarks || {},
      mistakes: parsed.mistakes || {},
      mastered: parsed.mastered || {}
    };
  } catch (e) {
    return { bookmarks: {}, mistakes: {}, mastered: {} };
  }
}

function saveStudyVault(vault) {
  try {
    localStorage.setItem(STUDY_VAULT_STORAGE_KEY, JSON.stringify(vault));
  } catch (e) {
    console.warn('Không thể lưu Study Vault:', e);
  }
}

function isQuestionBookmarked(qid) {
  const vault = getStudyVault();
  const list = vault.bookmarks[currentSubject] || [];
  return list.includes(qid);
}

function toggleQuestionBookmark(q) {
  if (!q) return;
  const vault = getStudyVault();
  if (!vault.bookmarks[currentSubject]) vault.bookmarks[currentSubject] = [];
  const list = vault.bookmarks[currentSubject];
  const idx = list.indexOf(q.id);
  let nowStarred = false;
  if (idx > -1) {
    list.splice(idx, 1);
  } else {
    list.push(q.id);
    nowStarred = true;
  }
  saveStudyVault(vault);
  updateStudyHubBadges();

  const btn = document.getElementById('btn-star-current-q');
  if (btn) {
    btn.classList.toggle('is-starred', nowStarred);
    btn.innerHTML = `<span>${nowStarred ? '★' : '☆'}</span><span>${nowStarred ? 'Đã lưu' : 'Lưu câu'}</span>`;
  }
  showToast(nowStarred ? `Đã lưu "${q.lesson} - Câu ${q.q_num}" vào tủ câu khó ⭐` : `Đã bỏ lưu "${q.lesson} - Câu ${q.q_num}"`, 'info', 'Tủ câu đã lưu');
}

function recordStudyResult(q, isCorrect, notifyGraduation = false) {
  if (!q) return;
  const subId = q.subject || currentSubject;
  const vault = getStudyVault();
  if (!vault.mastered[subId]) vault.mastered[subId] = [];
  if (!vault.mistakes[subId]) vault.mistakes[subId] = {};

  if (isCorrect) {
    if (!vault.mastered[subId].includes(q.id)) {
      vault.mastered[subId].push(q.id);
    }
    if (Object.prototype.hasOwnProperty.call(vault.mistakes[subId], q.id)) {
      const nextStreak = (vault.mistakes[subId][q.id] || 0) + 1;
      if (nextStreak >= 2) {
        delete vault.mistakes[subId][q.id];
        if (notifyGraduation) {
          showToast(`Tuyệt vời! Bạn đã làm đúng 2 lần liên tiếp và gỡ "${q.lesson} - Câu ${q.q_num}" khỏi Tủ câu hay sai!`, 'success', 'Đã khắc phục câu sai');
        }
      } else {
        vault.mistakes[subId][q.id] = nextStreak;
      }
    }
  } else {
    vault.mistakes[subId][q.id] = 0;
  }

  saveStudyVault(vault);
  updateStudyHubBadges();
}

function updateStudyHubBadges() {
  const vault = getStudyVault();
  const validIds = new Set(allQuestions.map(q => q.id));

  const mistakeMap = vault.mistakes[currentSubject] || {};
  const mistakeCount = Object.keys(mistakeMap).map(Number).filter(id => validIds.has(id)).length;

  const bmList = (vault.bookmarks[currentSubject] || []).filter(id => validIds.has(id));
  const masteredList = (vault.mastered[currentSubject] || []).filter(id => validIds.has(id));
  const unlearnedCount = Math.max(0, allQuestions.length - masteredList.length);
  const masteryPct = allQuestions.length > 0 ? Math.round((masteredList.length / allQuestions.length) * 100) : 0;

  const mEl = document.getElementById('vault-mistakes-count');
  if (mEl) mEl.textContent = mistakeCount;

  const bEl = document.getElementById('vault-bookmarks-count');
  if (bEl) bEl.textContent = bmList.length;

  const uEl = document.getElementById('vault-unlearned-count');
  if (uEl) uEl.textContent = unlearnedCount;

  const masEl = document.getElementById('mastery-summary-text');
  if (masEl) masEl.textContent = `Thuộc: ${masteredList.length}/${allQuestions.length} (${masteryPct}%)`;

  const examBtnLabel = document.getElementById('btn-exam-label');
  if (examBtnLabel) {
    const examCnt = Math.min(50, allQuestions.length || 50);
    examBtnLabel.textContent = `Thi thử (${examCnt} câu)`;
  }

  document.getElementById('btn-filter-mistakes')?.classList.toggle('active-hub-filter', currentSpecialVaultFilter === 'mistakes');
  document.getElementById('btn-filter-bookmarks')?.classList.toggle('active-hub-filter', currentSpecialVaultFilter === 'bookmarks');
  document.getElementById('btn-filter-unlearned')?.classList.toggle('active-hub-filter', currentSpecialVaultFilter === 'unlearned');

  const expandBtn = document.getElementById('btn-toggle-hub-more');
  if (expandBtn) {
    const hasExtraActive = currentSpecialVaultFilter === 'unlearned' || currentType !== 'all';
    expandBtn.classList.toggle('has-active-extra', hasExtraActive);
  }
}

function activateSpecialVaultFilter(filterType) {
  if (currentSpecialVaultFilter === filterType) {
    currentSpecialVaultFilter = null;
    updateStudyHubBadges();
    applyFiltersAndReset(0);
    return;
  }

  const vault = getStudyVault();
  const validIds = new Set(allQuestions.map(q => q.id));
  if (filterType === 'mistakes') {
    const cnt = Object.keys(vault.mistakes[currentSubject] || {}).map(Number).filter(id => validIds.has(id)).length;
    if (cnt === 0) {
      showToast('Hiện tại Tủ câu hay sai đang trống! Khi bạn làm sai câu nào, hệ thống sẽ tự gom vào đây.', 'info', 'Tủ câu hay sai');
      return;
    }
  } else if (filterType === 'bookmarks') {
    const cnt = (vault.bookmarks[currentSubject] || []).filter(id => validIds.has(id)).length;
    if (cnt === 0) {
      showToast('Bạn chưa lưu câu nào! Hãy bấm nút "☆ Lưu câu" (hoặc phím S) trên thẻ câu hỏi để đánh dấu câu khó.', 'info', 'Tủ câu đã lưu');
      return;
    }
  } else if (filterType === 'unlearned') {
    const masteredCnt = (vault.mastered[currentSubject] || []).filter(id => validIds.has(id)).length;
    if (masteredCnt >= allQuestions.length) {
      showToast('Chúc mừng! Bạn đã làm đúng 100% tất cả các câu hỏi của môn học này!', 'success', 'Đã thuộc 100%');
      return;
    }
  }

  currentSpecialVaultFilter = filterType;
  currentType = 'all';
  const typeSelect = document.getElementById('type-filter');
  if (typeSelect) typeSelect.value = 'all';
  updateStudyHubBadges();
  applyFiltersAndReset(0);
}

// -------- MOCK EXAM (50 RANDOM STRATIFIED QUESTIONS PER SUBJECT) --------
function pickStratifiedExamQuestions(questions, targetLimit = 50) {
  const limit = Math.min(targetLimit, questions.length);
  const byLesson = {};
  questions.forEach(q => {
    const key = String(q.lesson_num || 1);
    if (!byLesson[key]) byLesson[key] = [];
    byLesson[key].push(JSON.parse(JSON.stringify(q)));
  });

  const lessonKeys = Object.keys(byLesson).sort((a, b) => Number(a) - Number(b));
  lessonKeys.forEach(k => shuffleArray(byLesson[k]));

  const picked = [];
  let cursor = 0;
  while (picked.length < limit) {
    let addedInRound = false;
    for (const k of lessonKeys) {
      if (picked.length >= limit) break;
      if (cursor < byLesson[k].length) {
        picked.push(byLesson[k][cursor]);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    cursor++;
  }

  shuffleArray(picked);
  picked.forEach(q => {
    if (q.type === 'single_choice' || q.type === 'multiple_choice') {
      shuffleQuestionOptions(q);
    } else if (q.type === 'true_false' && q.items) {
      shuffleArray(q.items);
    } else if (q.type === 'drag_drop_match' && q.options_pool) {
      shuffleArray(q.options_pool);
    } else if (q.type === 'drag_drop_categorize' && q.all_items) {
      shuffleArray(q.all_items);
    }
  });

  return picked;
}

function openExamSetupModal() {
  if (allQuestions.length === 0) {
    showToast('Môn học này hiện chưa có câu hỏi để tạo đề thi thử.', 'warning', 'Chưa có đề');
    return;
  }
  const subName = (window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[currentSubject]?.name) || 'Môn hiện tại';
  const examCnt = Math.min(50, allQuestions.length);
  const subEl = document.getElementById('exam-modal-subject-name');
  if (subEl) subEl.textContent = `Môn: ${subName}`;
  const cntEl = document.getElementById('exam-question-count-preview');
  if (cntEl) cntEl.textContent = `${examCnt} câu ngẫu nhiên`;

  const overlay = document.getElementById('exam-setup-modal-overlay');
  if (overlay) {
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeExamSetupModal() {
  const overlay = document.getElementById('exam-setup-modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function setExamModeUIVisible(active) {
  isExamMode = active;
  const hubBar = document.getElementById('study-hub-bar');
  const practiceToolbar = document.getElementById('practice-control-toolbar');
  const examBar = document.getElementById('exam-live-bar');
  if (hubBar) hubBar.style.display = active ? 'none' : '';
  if (practiceToolbar) practiceToolbar.style.display = active ? 'none' : '';
  if (examBar) examBar.style.display = active ? 'flex' : 'none';
}

function stopExamTimerOnly() {
  if (examTimerInterval) {
    clearInterval(examTimerInterval);
    examTimerInterval = null;
  }
}

function formatCountdown(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function startMockExam() {
  closeExamSetupModal();
  stopExamTimerOnly();
  if (autoNextTimeout) {
    clearTimeout(autoNextTimeout);
    autoNextTimeout = null;
  }

  const minutes = parseInt(document.getElementById('exam-duration-select')?.value || '50', 10) || 50;
  examTotalSeconds = minutes * 60;
  examRemainingSeconds = examTotalSeconds;
  examFlags = {};
  examSubmitConfirmUntil = 0;
  currentSpecialVaultFilter = null;
  lastSessionWasExam = false;

  activeQuestions = pickStratifiedExamQuestions(allQuestions, 50);
  questionStates = {};
  score = 0;
  streak = 0;
  maxStreak = 0;
  currentIndex = 0;
  hasSavedCurrentSessionHistory = false;

  setExamModeUIVisible(true);
  hideFeedbackBanner();
  document.getElementById('summary-screen').style.display = 'none';
  document.getElementById('quizizz-arena').style.display = 'flex';
  const navBar = document.querySelector('.arena-nav-bar');
  if (navBar) navBar.style.display = '';

  updateExamLiveBar();
  updateScoreboard();
  renderCurrentQuestion();
  renderDrawerGrid();
  updateProgressUI();

  const timerText = document.getElementById('exam-timer-text');
  const timerBox = document.getElementById('exam-timer-box');
  if (timerText) timerText.textContent = formatCountdown(examRemainingSeconds);
  if (timerBox) timerBox.classList.remove('timer-urgent');

  examTimerInterval = setInterval(() => {
    examRemainingSeconds--;
    if (timerText) timerText.textContent = formatCountdown(examRemainingSeconds);
    if (timerBox) timerBox.classList.toggle('timer-urgent', examRemainingSeconds <= 180);

    if (examRemainingSeconds === 180) {
      showToast('Còn 3 phút nữa là hết giờ làm bài! Hãy kiểm tra các câu chưa làm và câu đặt cờ 🚩.', 'warning', 'Sắp hết giờ');
    }

    if (examRemainingSeconds <= 0) {
      stopExamTimerOnly();
      showToast('Đã hết thời gian làm bài! Hệ thống tự động thu bài và chấm điểm.', 'info', 'Hết giờ');
      submitMockExam(true);
    }
  }, 1000);

  showToast(`Đã tạo đề thi thử ${activeQuestions.length} câu ngẫu nhiên từ tất cả các bài (${minutes} phút). Chúc bạn đạt điểm cao!`, 'success', 'Bắt đầu thi thử');
}

function hasExamDraftAnswer(q) {
  const st = questionStates[q.id];
  if (!st) return false;
  if (q.type === 'single_choice') {
    return typeof st.userSelection === 'number';
  }
  if (q.type === 'multiple_choice') {
    return Array.isArray(st.userSelection) && st.userSelection.length > 0;
  }
  if (q.type === 'true_false') {
    if (isTextInputTrueFalse(q)) {
      const raw = st.rawInputs || {};
      return q.items.every((_, idx) => parseTrueFalseTextValue(raw[idx] || '') !== null);
    }
    const map = st.userSelection || {};
    return Object.keys(map).length === q.items.length;
  }
  if (q.type === 'drag_drop_match') {
    const map = st.userSelection || {};
    return Object.keys(map).length === q.pairs.length;
  }
  if (q.type === 'drag_drop_categorize') {
    const map = st.userSelection || {};
    const req = q.all_items.filter(it => it.category != null).length;
    return Object.keys(map).length >= req;
  }
  return false;
}

function handleExamChoiceDraft(q, optIdx, isMulti) {
  if (!questionStates[q.id]) {
    questionStates[q.id] = { isAnswered: false, isCorrect: false, userSelection: isMulti ? [] : null };
  }
  if (!isMulti) {
    questionStates[q.id].userSelection = optIdx;
    document.querySelectorAll('.qz-option-btn').forEach((b, idx) => {
      b.classList.toggle('qz-exam-selected', idx === optIdx);
    });
  } else {
    if (!Array.isArray(questionStates[q.id].userSelection)) {
      questionStates[q.id].userSelection = [];
    }
    const arr = questionStates[q.id].userSelection;
    const pos = arr.indexOf(optIdx);
    if (pos > -1) arr.splice(pos, 1);
    else arr.push(optIdx);
    const btn = document.getElementById(`qz-opt-${optIdx}`);
    if (btn) btn.classList.toggle('qz-multi-selected', arr.includes(optIdx));
  }

  updateDrawerCell(q.id);
  updateExamLiveBar();
  updateProgressUI();
}

function toggleExamFlag(q) {
  if (!q || !isExamMode) return;
  examFlags[q.id] = !examFlags[q.id];
  if (!examFlags[q.id]) delete examFlags[q.id];

  const btn = document.getElementById('btn-flag-current-q');
  if (btn) {
    const flagged = Boolean(examFlags[q.id]);
    btn.classList.toggle('is-flagged', flagged);
    btn.innerHTML = `<span>🚩</span><span>${flagged ? 'Đã đặt cờ' : 'Đặt cờ'}</span>`;
  }
  updateDrawerCell(q.id);
  updateExamLiveBar();
}

function updateExamLiveBar() {
  if (!isExamMode) return;
  const doneCount = activeQuestions.filter(q => hasExamDraftAnswer(q)).length;
  const flagCount = Object.keys(examFlags).filter(k => examFlags[k]).length;

  const ansChip = document.getElementById('exam-answered-chip');
  if (ansChip) ansChip.textContent = `Đã làm: ${doneCount}/${activeQuestions.length}`;
  const flagChip = document.getElementById('exam-flagged-chip');
  if (flagChip) flagChip.textContent = `🚩 Phân vân: ${flagCount}`;
}

function evaluateQuestionCorrectness(q, st) {
  if (!st) return false;
  if (q.type === 'single_choice') {
    return st.userSelection === q.correct_answers[0];
  }
  if (q.type === 'multiple_choice') {
    const userArr = Array.isArray(st.userSelection) ? [...st.userSelection].sort() : [];
    const corrArr = [...q.correct_answers].sort();
    return userArr.length === corrArr.length && userArr.every((v, i) => v === corrArr[i]);
  }
  if (q.type === 'true_false') {
    const map = st.userSelection || {};
    if (isTextInputTrueFalse(q)) {
      const raw = st.rawInputs || {};
      q.items.forEach((_, idx) => {
        const parsed = parseTrueFalseTextValue(raw[idx] || '');
        if (parsed !== null) map[idx] = parsed;
      });
    }
    return q.items.every((it, idx) => map[idx] === it.correct);
  }
  if (q.type === 'drag_drop_match') {
    const map = st.userSelection || {};
    return q.pairs.every((pair, idx) => map[idx] === pair.right);
  }
  if (q.type === 'drag_drop_categorize') {
    const map = st.userSelection || {};
    return q.all_items.every(it => it.category != null ? map[it.text] === it.category : !map[it.text]);
  }
  return false;
}

function submitMockExam(isTimeout = false) {
  if (!isExamMode) return;
  const unanswered = activeQuestions.filter(q => !hasExamDraftAnswer(q)).length;
  if (unanswered > 0 && !isTimeout && Date.now() > examSubmitConfirmUntil) {
    examSubmitConfirmUntil = Date.now() + 6000;
    showToast(`Bạn còn ${unanswered} câu chưa hoàn thành! Bấm "Nộp bài chấm điểm" thêm 1 lần nữa trong 6 giây để xác nhận nộp luôn.`, 'warning', 'Xác nhận nộp bài');
    return;
  }

  stopExamTimerOnly();
  let totalRight = 0;

  activeQuestions.forEach(q => {
    if (!questionStates[q.id]) {
      questionStates[q.id] = { isAnswered: true, isCorrect: false, userSelection: q.type === 'multiple_choice' ? [] : {} };
    }
    const isRight = evaluateQuestionCorrectness(q, questionStates[q.id]);
    questionStates[q.id].isAnswered = true;
    questionStates[q.id].isCorrect = isRight;
    if (isRight) totalRight++;
    recordStudyResult(q, isRight, false);
  });

  score = Math.round((totalRight / Math.max(1, activeQuestions.length)) * 1000);
  setExamModeUIVisible(false);
  lastSessionWasExam = true;
  updateScoreboard();
  updateAppSelectors();
  showCompletionScreen();
}

function exitMockExam() {
  stopExamTimerOnly();
  setExamModeUIVisible(false);
  examFlags = {};
  applyFiltersAndReset(0);
  showToast('Đã thoát chế độ Thi thử và quay về chế độ Luyện tập.', 'info', 'Đã thoát thi thử');
}

function renderExamLessonBreakdown(container) {
  if (!container) return;
  const byLesson = {};
  activeQuestions.forEach(q => {
    const lname = q.lesson || `Bài ${q.lesson_num || 1}`;
    if (!byLesson[lname]) byLesson[lname] = { total: 0, right: 0, num: q.lesson_num || 1 };
    byLesson[lname].total++;
    if (questionStates[q.id]?.isCorrect) byLesson[lname].right++;
  });

  const entries = Object.entries(byLesson).sort((a, b) => a[1].num - b[1].num);
  let rowsHtml = '';
  entries.forEach(([lname, info]) => {
    const pct = info.total > 0 ? Math.round((info.right / info.total) * 100) : 0;
    const statusColor = pct >= 80 ? 'var(--success)' : (pct >= 50 ? '#f59e0b' : 'var(--danger)');
    rowsHtml += `
      <div class="mastery-row">
        <div class="mastery-row-top">
          <span>📘 ${escapeHtml(lname)}</span>
          <span style="color:${statusColor};">${info.right} / ${info.total} câu đúng (${pct}%)</span>
        </div>
        <div class="mastery-track">
          <div class="mastery-fill" style="width:${pct}%;"></div>
        </div>
      </div>
    `;
  });

  container.style.display = 'block';
  container.innerHTML = `
    <div class="exam-breakdown-title">📊 Phân Tích Kết Quả Theo Từng Bài Trong Đề Thi:</div>
    ${rowsHtml}
  `;
}

// -------- QUICK SEARCH & FULL STUDY SHEET MODAL --------
function highlightMatchHtml(text, keyword) {
  const safe = escapeHtml(text || '');
  if (!keyword) return safe;
  const escapedKw = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safe.replace(new RegExp(`(${escapedKw})`, 'gi'), '<mark class="search-hl">$1</mark>');
}

function getQuestionSearchableBlob(q) {
  const parts = [q.question || '', q.lesson || ''];
  if (q.options) parts.push(...q.options);
  if (q.items) parts.push(...q.items.map(i => i.statement));
  if (q.pairs) parts.push(...q.pairs.map(p => `${p.left} ${p.right}`));
  if (q.all_items) parts.push(...q.all_items.map(i => `${i.text} ${i.category || ''}`));
  return parts.join(' ').toLowerCase();
}

function openSearchModal() {
  const lessonSelect = document.getElementById('study-search-lesson');
  if (lessonSelect) {
    let html = `<option value="all">Tất cả bài (${allQuestions.length} câu)</option>`;
    const sub = window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[currentSubject];
    (sub?.lessons || []).forEach(l => {
      if (l.id !== 'all') html += `<option value="${l.id}">${escapeHtml(l.name)} (${l.count} câu)</option>`;
    });
    lessonSelect.innerHTML = html;
  }

  const overlay = document.getElementById('search-modal-overlay');
  if (overlay) {
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  renderStudySearchResults();
  setTimeout(() => document.getElementById('study-search-input')?.focus(), 60);
}

function closeSearchModal() {
  const overlay = document.getElementById('search-modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function renderStudySearchResults() {
  const kwRaw = (document.getElementById('study-search-input')?.value || '').trim();
  const kw = kwRaw.toLowerCase();
  const lessonFilter = document.getElementById('study-search-lesson')?.value || 'all';
  const showAns = document.getElementById('study-show-answers-toggle')?.checked !== false;
  const clearBtn = document.getElementById('study-search-clear');
  if (clearBtn) clearBtn.style.display = kwRaw ? 'block' : 'none';

  const matched = allQuestions.filter(q => {
    if (lessonFilter !== 'all' && String(q.lesson_num) !== String(lessonFilter)) return false;
    if (!kw) return true;
    return getQuestionSearchableBlob(q).includes(kw);
  });

  const cntEl = document.getElementById('study-search-count');
  if (cntEl) cntEl.textContent = `${matched.length} câu`;

  const container = document.getElementById('study-search-results');
  if (!container) return;

  if (matched.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:2.5rem 1rem; color:var(--text-muted);">Không tìm thấy câu hỏi nào khớp với từ khóa <strong>"${escapeHtml(kwRaw)}"</strong>.</div>`;
    return;
  }

  container.innerHTML = matched.map(q => {
    let bodyHtml = '';
    if (q.type === 'single_choice' || q.type === 'multiple_choice') {
      bodyHtml = `<div style="display:flex; flex-direction:column; gap:0.35rem;">` +
        q.options.map((opt, idx) => {
          const isRight = showAns && q.correct_answers.includes(idx);
          return `<div class="study-sheet-opt ${isRight ? 'is-ans' : ''}">${isRight ? '✓ ' : ''}${highlightMatchHtml(opt, kwRaw)}</div>`;
        }).join('') + `</div>`;
    } else if (q.type === 'true_false') {
      bodyHtml = `<div style="display:flex; flex-direction:column; gap:0.35rem;">` +
        q.items.map(it => {
          const badge = showAns ? ` <strong style="color:${it.correct ? 'var(--success)' : 'var(--danger)'};">[${it.correct ? 'ĐÚNG' : 'SAI'}]</strong>` : '';
          return `<div class="study-sheet-opt">${highlightMatchHtml(it.statement, kwRaw)}${badge}</div>`;
        }).join('') + `</div>`;
    } else if (q.type === 'drag_drop_match') {
      bodyHtml = `<div style="display:flex; flex-direction:column; gap:0.35rem;">` +
        q.pairs.map(p => `<div class="study-sheet-opt ${showAns ? 'is-ans' : ''}">${highlightMatchHtml(p.left, kwRaw)}${showAns ? ' ➔ <strong>' + highlightMatchHtml(p.right, kwRaw) + '</strong>' : ''}</div>`).join('') + `</div>`;
    } else if (q.type === 'drag_drop_categorize') {
      bodyHtml = `<div style="display:flex; flex-direction:column; gap:0.35rem;">` +
        q.categories.map(c => `<div class="study-sheet-opt ${showAns ? 'is-ans' : ''}"><strong>${highlightMatchHtml(c.title, kwRaw)}:</strong> ${showAns ? c.items.map(it => highlightMatchHtml(it, kwRaw)).join(' • ') : '...'}</div>`).join('') + `</div>`;
    }

    const starred = isQuestionBookmarked(q.id);
    return `
      <div class="study-sheet-card">
        <div class="study-sheet-head">
          <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap;">
            <span class="badge-lesson-pill">${escapeHtml(q.lesson)} - Câu ${q.q_num}</span>
            <span class="badge-type-pill">${getTypeLabel(q.type)}</span>
          </div>
          <div style="display:flex; gap:0.4rem;">
            <button class="hero-action-pill ${starred ? 'is-starred' : ''}" onclick="toggleBookmarkFromSearch(${q.id}, this)">
              ${starred ? '★ Đã lưu' : '☆ Lưu'}
            </button>
            <button class="hero-action-pill" onclick="jumpToPracticeSingleQuestion(${q.id})">
              🎯 Làm câu này
            </button>
          </div>
        </div>
        <div class="study-sheet-q">${highlightMatchHtml(q.question, kwRaw)}</div>
        ${bodyHtml}
      </div>
    `;
  }).join('');
}

window.toggleBookmarkFromSearch = function(qid, btnEl) {
  const q = allQuestions.find(item => item.id === qid);
  if (!q) return;
  toggleQuestionBookmark(q);
  const starred = isQuestionBookmarked(qid);
  if (btnEl) {
    btnEl.classList.toggle('is-starred', starred);
    btnEl.textContent = starred ? '★ Đã lưu' : '☆ Lưu';
  }
};

window.jumpToPracticeSingleQuestion = function(qid) {
  closeSearchModal();
  if (isExamMode) {
    stopExamTimerOnly();
    setExamModeUIVisible(false);
  }
  currentSpecialVaultFilter = null;
  currentLesson = 'all';
  currentType = 'all';
  isShuffleQuestions = false;
  const sqToggle = document.getElementById('shuffle-questions-toggle');
  if (sqToggle) sqToggle.checked = false;
  updateAppSelectors();
  const idx = allQuestions.findIndex(q => q.id === qid);
  applyFiltersAndReset(Math.max(0, idx));
};

// -------- MASTERY BREAKDOWN MODAL --------
function openMasteryModal() {
  renderMasteryModalBody();
  const overlay = document.getElementById('mastery-modal-overlay');
  if (overlay) {
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeMasteryModal() {
  const overlay = document.getElementById('mastery-modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function renderMasteryModalBody() {
  const body = document.getElementById('mastery-modal-body');
  if (!body) return;
  const vault = getStudyVault();
  const masteredSet = new Set(vault.mastered[currentSubject] || []);
  const sub = window.SUBJECTS_DATABASE && window.SUBJECTS_DATABASE[currentSubject];
  const totalMastered = allQuestions.filter(q => masteredSet.has(q.id)).length;
  const totalPct = allQuestions.length > 0 ? Math.round((totalMastered / allQuestions.length) * 100) : 0;

  let html = `
    <div class="exam-setup-info-box" style="margin-bottom: 1rem;">
      <div style="display:flex; justify-content:space-between; align-items:center; font-weight:800; color:var(--text-primary);">
        <span>🏆 Tổng tiến độ môn ${escapeHtml(sub?.name || '')}</span>
        <span style="color:var(--primary);">${totalMastered} / ${allQuestions.length} câu (${totalPct}%)</span>
      </div>
      <div class="mastery-track" style="height: 12px;">
        <div class="mastery-fill" style="width:${totalPct}%;"></div>
      </div>
    </div>
  `;

  (sub?.lessons || []).forEach(l => {
    if (l.id === 'all') return;
    const lQs = allQuestions.filter(q => String(q.lesson_num) === String(l.id));
    const mCnt = lQs.filter(q => masteredSet.has(q.id)).length;
    const pct = lQs.length > 0 ? Math.round((mCnt / lQs.length) * 100) : 0;
    html += `
      <div class="mastery-row">
        <div class="mastery-row-top">
          <span>📑 ${escapeHtml(l.name)}</span>
          <span>${mCnt} / ${lQs.length} câu (${pct}%)</span>
        </div>
        <div class="mastery-track">
          <div class="mastery-fill" style="width:${pct}%;"></div>
        </div>
      </div>
    `;
  });

  body.innerHTML = html;
}

function initSmartStudyAndExamEvents() {
  const toggleMoreBtn = document.getElementById('btn-toggle-hub-more');
  const morePanel = document.getElementById('study-hub-more-panel');
  if (toggleMoreBtn && morePanel) {
    const savedExpanded = localStorage.getItem('cnx_hub_more_expanded') === 'true';
    morePanel.style.display = savedExpanded ? 'block' : 'none';
    toggleMoreBtn.classList.toggle('is-open', savedExpanded);
    toggleMoreBtn.setAttribute('aria-expanded', String(savedExpanded));

    toggleMoreBtn.addEventListener('click', () => {
      const isNowOpen = morePanel.style.display === 'none';
      morePanel.style.display = isNowOpen ? 'block' : 'none';
      toggleMoreBtn.classList.toggle('is-open', isNowOpen);
      toggleMoreBtn.setAttribute('aria-expanded', String(isNowOpen));
      localStorage.setItem('cnx_hub_more_expanded', String(isNowOpen));
    });
  }

  document.getElementById('btn-open-exam-modal')?.addEventListener('click', openExamSetupModal);
  document.getElementById('exam-setup-close')?.addEventListener('click', closeExamSetupModal);
  document.getElementById('btn-cancel-exam-setup')?.addEventListener('click', closeExamSetupModal);
  document.getElementById('btn-start-exam-now')?.addEventListener('click', startMockExam);
  document.getElementById('btn-retake-exam')?.addEventListener('click', openExamSetupModal);
  document.getElementById('btn-submit-exam')?.addEventListener('click', () => submitMockExam(false));
  document.getElementById('btn-exit-exam')?.addEventListener('click', exitMockExam);
  document.getElementById('exam-setup-modal-overlay')?.addEventListener('click', (e) => {
    if (e.target?.id === 'exam-setup-modal-overlay') closeExamSetupModal();
  });

  document.getElementById('btn-filter-mistakes')?.addEventListener('click', () => activateSpecialVaultFilter('mistakes'));
  document.getElementById('btn-filter-bookmarks')?.addEventListener('click', () => activateSpecialVaultFilter('bookmarks'));
  document.getElementById('btn-filter-unlearned')?.addEventListener('click', () => activateSpecialVaultFilter('unlearned'));

  document.getElementById('btn-open-search-modal')?.addEventListener('click', openSearchModal);
  document.getElementById('search-modal-close')?.addEventListener('click', closeSearchModal);
  document.getElementById('btn-close-search-modal')?.addEventListener('click', closeSearchModal);
  document.getElementById('search-modal-overlay')?.addEventListener('click', (e) => {
    if (e.target?.id === 'search-modal-overlay') closeSearchModal();
  });
  document.getElementById('study-search-input')?.addEventListener('input', renderStudySearchResults);
  document.getElementById('study-search-lesson')?.addEventListener('change', renderStudySearchResults);
  document.getElementById('study-show-answers-toggle')?.addEventListener('change', renderStudySearchResults);
  document.getElementById('study-search-clear')?.addEventListener('click', () => {
    const inp = document.getElementById('study-search-input');
    if (inp) {
      inp.value = '';
      inp.focus();
      renderStudySearchResults();
    }
  });

  document.getElementById('btn-open-mastery-modal')?.addEventListener('click', openMasteryModal);
  document.getElementById('mastery-modal-close')?.addEventListener('click', closeMasteryModal);
  document.getElementById('btn-close-mastery-modal')?.addEventListener('click', closeMasteryModal);
  document.getElementById('mastery-modal-overlay')?.addEventListener('click', (e) => {
    if (e.target?.id === 'mastery-modal-overlay') closeMasteryModal();
  });
  document.getElementById('btn-reset-mastery')?.addEventListener('click', () => {
    const vault = getStudyVault();
    vault.mastered[currentSubject] = [];
    saveStudyVault(vault);
    updateAppSelectors();
    renderMasteryModalBody();
    showToast('Đã đặt lại tiến độ thuộc bài của môn hiện tại.', 'info', 'Đã đặt lại');
  });
}

// Safe string escaping
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
