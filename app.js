/* ==========================================================================
   Revisão Ciências 8º Ano — Pantoja
   Engine: Leitner Boxes (0 -> 1 -> 2), Native Scroll-Snap Swipe, Simulado & Save JSON
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'pantoja_ciencias_v1';
  const BACKUP_STORAGE_KEY = 'pantoja_ciencias_v1_backup';

  // Fallback for <dialog closedby="any"> when browser lacks native closedBy
  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    }
  }

  // Fallback for declarative command="show-modal" if browser lacks Invoker Commands
  let examPausedByDialog = false;
  let examPausedForPrint = false;

  function pauseExamForModal() {
    clearVfAutoAdvanceTimer();
    const examView = document.getElementById('view-exam');
    if (examView && !examView.hidden && activeExamObj && !examTimerPaused) {
      pauseExamTimer();
      examPausedByDialog = true;
    }
  }

  function resumeExamAfterModal() {
    if (!examPausedByDialog || examPausedForPrint) return;
    examPausedByDialog = false;
    const examView = document.getElementById('view-exam');
    if (examView && !examView.hidden && activeExamObj && examTimerPaused && !document.querySelector('dialog[open]')) {
      resumeExamTimer();
    }
  }

  window.addEventListener('afterprint', () => {
    const printArea = document.getElementById('print-study-guide-area');
    if (printArea) printArea.innerHTML = '';
    if (!examPausedForPrint) return;
    examPausedForPrint = false;
    resumeExamAfterModal();
  });

  const btnOpenReport = document.getElementById('btn-open-report');
  const dialogReport = document.getElementById('dialog-report');
  if (btnOpenReport && dialogReport) {
    btnOpenReport.addEventListener('click', () => {
      pauseExamForModal();
      updateReportTextarea();
      if (!dialogReport.open) {
        dialogReport.showModal();
      }
    });
  }

  const btnOpenGlossary = document.getElementById('btn-open-glossary');
  const dialogGlossary = document.getElementById('dialog-glossary');
  if (btnOpenGlossary && dialogGlossary) {
    btnOpenGlossary.addEventListener('click', () => {
      pauseExamForModal();
      glossaryHighlightedCardId = null;
      renderGlossaryResults();
      if (!dialogGlossary.open) {
        dialogGlossary.showModal();
      }
      document.getElementById('glossary-search-input')?.focus();
    });
  }

  dialogGlossary?.addEventListener('close', () => {
    if (!document.getElementById('view-dashboard')?.hidden) {
      renderDashboard();
    }
    resumeExamAfterModal();
  });

  // Gather the 3 Science subjects
  function getSubjectsMap() {
    return {
      quimica: window.DATA_QUIMICA,
      biologia: window.DATA_BIOLOGIA,
      fisica: window.DATA_FISICA,
    };
  }

  function getTodayString() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatDateBR(isoDate) {
    const parts = (isoDate || '').split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}`;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function createDefaultSubjectState(subjectData) {
    const cardBoxes = {};
    const cardErrorsToday = {};
    const cardErrorsTotal = {};
    const queue = [];

    for (const c of subjectData.cards) {
      cardBoxes[c.id] = 0; // Box 0: needs 2 consecutive hits
      cardErrorsToday[c.id] = 0;
      cardErrorsTotal[c.id] = 0;
      queue.push(c.id);
    }

    return {
      vfQueue: queue,
      cardBoxes,
      cardErrorsToday,
      cardErrorsTotal,
      vfCompletedToday: false,
      examsTodayCount: 0,
      passedToday: false,
      bestScoreToday: null,
      nextExamIndex: 0, // 0 to 8
      examHistory: [], // { date, examId, examTitle, score, wrongQuestionIds }
      resolvedExamErrors: {}, // { [questionId]: true }
      practiceWrongErrors: {}, // { [questionKey]: { id, examId, examTitle, number, text } }
      resolvedVfErrors: {}, // { [cardId]: true }
    };
  }

  function loadState() {
    const subjects = getSubjectsMap();
    const today = getTodayString();
    let saved = null;

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (err) {
      saved = null;
    }

    if (!saved || typeof saved !== 'object' || !saved.subjects) {
      saved = {
        student: 'Pantoja',
        grade: '8º Ano - 4º Bimestre',
        currentDay: today,
        dayNumber: 1,
        theme: 'light',
        examFocusMode: false,
        resultFocusMode: false,
        examAutoAdvance: false,
        vfAutoAdvance: false,
        examDrafts: {},
        examDraftFlags: {},
        examDraftTimers: {},
        examDraftOrders: {},
        examDraftOptionOrders: {},
        examDraftEliminated: {},
        starredItems: { cards: {}, questions: {} },
        subjects: {},
      };
    }
    if (typeof saved.dayNumber !== 'number' || Number.isNaN(saved.dayNumber) || saved.dayNumber < 1) {
      saved.dayNumber = 1;
    } else {
      saved.dayNumber = Math.floor(saved.dayNumber);
    }
    if (saved.theme !== 'dark' && saved.theme !== 'light') {
      saved.theme = 'light';
    }
    if (typeof saved.examFocusMode !== 'boolean') {
      saved.examFocusMode = false;
    }
    if (typeof saved.resultFocusMode !== 'boolean') {
      saved.resultFocusMode = false;
    }
    if (typeof saved.examAutoAdvance !== 'boolean') {
      saved.examAutoAdvance = false;
    }
    if (typeof saved.vfAutoAdvance !== 'boolean') {
      saved.vfAutoAdvance = false;
    }
    if (!saved.examDrafts || typeof saved.examDrafts !== 'object') {
      saved.examDrafts = {};
    }
    if (!saved.examDraftFlags || typeof saved.examDraftFlags !== 'object') {
      saved.examDraftFlags = {};
    }
    if (!saved.examDraftTimers || typeof saved.examDraftTimers !== 'object') {
      saved.examDraftTimers = {};
    }
    if (!saved.examDraftOrders || typeof saved.examDraftOrders !== 'object') {
      saved.examDraftOrders = {};
    }
    if (!saved.examDraftOptionOrders || typeof saved.examDraftOptionOrders !== 'object') {
      saved.examDraftOptionOrders = {};
    }
    if (!saved.examDraftEliminated || typeof saved.examDraftEliminated !== 'object') {
      saved.examDraftEliminated = {};
    }
    if (!saved.starredItems || typeof saved.starredItems !== 'object') {
      saved.starredItems = { cards: {}, questions: {} };
    } else {
      if (!saved.starredItems.cards || typeof saved.starredItems.cards !== 'object') saved.starredItems.cards = {};
      if (!saved.starredItems.questions || typeof saved.starredItems.questions !== 'object') saved.starredItems.questions = {};
    }

    for (const key of Object.keys(subjects)) {
      const subjData = subjects[key];
      if (!subjData) continue;
      if (!saved.subjects[key]) {
        saved.subjects[key] = createDefaultSubjectState(subjData);
      } else {
        // Ensure all 30 cards and subject fields exist in state (handles legacy/partial saves)
        const st = saved.subjects[key];
        if (!st.cardBoxes || typeof st.cardBoxes !== 'object') st.cardBoxes = {};
        if (!st.cardErrorsToday || typeof st.cardErrorsToday !== 'object') st.cardErrorsToday = {};
        if (!st.cardErrorsTotal || typeof st.cardErrorsTotal !== 'object') st.cardErrorsTotal = {};
        if (!st.resolvedExamErrors || typeof st.resolvedExamErrors !== 'object') st.resolvedExamErrors = {};
        if (!st.practiceWrongErrors || typeof st.practiceWrongErrors !== 'object') st.practiceWrongErrors = {};
        if (!st.resolvedVfErrors || typeof st.resolvedVfErrors !== 'object') st.resolvedVfErrors = {};
        if (!Array.isArray(st.examHistory)) {
          st.examHistory = [];
        } else {
          st.examHistory = st.examHistory.filter((h) => h && typeof h === 'object');
        }
        if (typeof st.examsTodayCount !== 'number' || Number.isNaN(st.examsTodayCount) || st.examsTodayCount < 0) st.examsTodayCount = 0;
        if (typeof st.nextExamIndex !== 'number' || Number.isNaN(st.nextExamIndex) || st.nextExamIndex < 0) {
          st.nextExamIndex = 0;
        } else {
          st.nextExamIndex = Math.floor(st.nextExamIndex);
        }
        if (typeof st.passedToday !== 'boolean') st.passedToday = false;
        if (typeof st.bestScoreToday !== 'number' || Number.isNaN(st.bestScoreToday)) st.bestScoreToday = null;
        if (typeof st.vfCompletedToday !== 'boolean') st.vfCompletedToday = false;

        for (const c of subjData.cards) {
          const rawBox = st.cardBoxes[c.id];
          st.cardBoxes[c.id] = typeof rawBox === 'number' && !Number.isNaN(rawBox)
            ? Math.min(2, Math.max(0, Math.floor(rawBox)))
            : 0;
          const rawTodayErr = st.cardErrorsToday[c.id];
          st.cardErrorsToday[c.id] = typeof rawTodayErr === 'number' && rawTodayErr > 0 ? Math.floor(rawTodayErr) : 0;
          const rawTotalErr = st.cardErrorsTotal[c.id];
          st.cardErrorsTotal[c.id] = typeof rawTotalErr === 'number' && rawTotalErr > 0 ? Math.floor(rawTotalErr) : 0;
        }
        if (!Array.isArray(st.vfQueue)) {
          rebuildQueueFromBoxes(st, subjData);
        }
      }
    }

    return saved;
  }

  function hasBackupWorthyState(state) {
    if (!state || typeof state !== 'object' || !state.subjects) return false;
    if (hasAnyProgressToday(state)) return true;
    const hasStarred = Object.values(state.starredItems?.cards || {}).some(Boolean)
      || Object.values(state.starredItems?.questions || {}).some(Boolean);
    if (hasStarred) return true;
    return Object.values(state.subjects).some((st) => {
      if (!st || typeof st !== 'object') return false;
      if (Array.isArray(st.examHistory) && st.examHistory.length > 0) return true;
      return Object.values(st.cardErrorsTotal || {}).some((n) => (n || 0) > 0);
    });
  }

  function savePreActionBackup(stateObj = appState) {
    try {
      if (hasBackupWorthyState(stateObj)) {
        localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(stateObj));
      }
    } catch (err) {
      // Ignore quota errors
    }
  }

  function isValidSavedStateObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    if (!obj.subjects || typeof obj.subjects !== 'object' || Array.isArray(obj.subjects)) return false;
    return ['quimica', 'biologia', 'fisica'].some((k) => {
      const s = obj.subjects[k];
      return Boolean(s && typeof s === 'object' && !Array.isArray(s));
    });
  }

  function getStoredPreActionBackup() {
    try {
      const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!isValidSavedStateObject(parsed)) return null;
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function hasPreActionBackup() {
    return Boolean(getStoredPreActionBackup());
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (err) {
      // Ignore quota errors
    }
  }

  // Rebuild queue placing cards with higher error count and lower box first
  function rebuildQueueFromBoxes(st, subjData) {
    const pending = subjData.cards
      .filter((c) => (st.cardBoxes[c.id] || 0) < 2)
      .sort((a, b) => {
        const errDiff = (st.cardErrorsTotal[b.id] || 0) - (st.cardErrorsTotal[a.id] || 0);
        if (errDiff !== 0) return errDiff;
        return (st.cardBoxes[a.id] || 0) - (st.cardBoxes[b.id] || 0);
      })
      .map((c) => c.id);

    st.vfQueue = pending;
    st.vfCompletedToday = pending.length === 0;
  }

  function isDayFullyFinished(state) {
    if (!state || !state.subjects) return false;
    const keys = ['quimica', 'biologia', 'fisica'];
    return keys.every((k) => {
      const st = state.subjects[k];
      return st && (st.passedToday || st.examsTodayCount >= 3);
    });
  }

  function hasAnyProgressToday(state) {
    if (!state || !state.subjects) return false;
    return Object.values(state.subjects).some((st) => {
      if (!st) return false;
      if (st.examsTodayCount > 0 || st.passedToday || st.vfCompletedToday) return true;
      return Object.values(st.cardBoxes || {}).some((b) => b > 0);
    });
  }

  // Prepare next day's spaced repetition:
  // Cards she missed previously start at Box 0 (need 2 hits) and appear at the front of the queue;
  // Since the rule requires all 30 cards to be reviewed every day, we put all 30 in the queue,
  // with previous errors prioritized at the front of the deck!
  function advanceToNextDay(shouldRender = true) {
    savePreActionBackup(appState);
    const subjects = getSubjectsMap();
    appState.dayNumber = (appState.dayNumber || 1) + 1;
    appState.currentDay = getTodayString();

    for (const key of Object.keys(subjects)) {
      const subjData = subjects[key];
      const st = appState.subjects[key];
      if (!subjData || !st) continue;

      for (const c of subjData.cards) {
        const hadErrorYesterday = (st.cardErrorsToday[c.id] || 0) > 0;
        const totalErr = st.cardErrorsTotal[c.id] || 0;
        const isEasyMastered = Boolean(c.fastTrack) && !hadErrorYesterday;
        st.cardBoxes[c.id] = isEasyMastered ? 1 : 0;
        st.cardErrorsToday[c.id] = 0;
        c._weight = (isEasyMastered ? -50 : 0) + (hadErrorYesterday ? 20 : 0) + totalErr * 3 + Math.random();
      }

      const sortedQueue = [...subjData.cards]
        .sort((a, b) => b._weight - a._weight)
        .map((c) => c.id);

      for (const c of subjData.cards) {
        delete c._weight;
      }

      st.vfQueue = sortedQueue;
      st.vfCompletedToday = false;
      st.examsTodayCount = 0;
      st.passedToday = false;
      st.bestScoreToday = null;
    }

    appState.examDrafts = {};
    appState.examDraftFlags = {};
    appState.examDraftTimers = {};
    appState.examDraftOrders = {};
    appState.examDraftOptionOrders = {};
    appState.examDraftEliminated = {};
    lastVfUndoSnapshot = null;
    studyGuideExerciseOrders = {};
    saveState();
    updateRestoreBackupButton();
    if (shouldRender) {
      renderDashboard();
    }
  }

  function checkDailyRollover() {
    const today = getTodayString();
    if (!appState.currentDay || today <= appState.currentDay) return false;

    if (isDayFullyFinished(appState)) {
      advanceToNextDay(false);
      return 'advanced';
    }
    // Preserve partial progress (or untouched state) when moving to a new calendar date
    appState.currentDay = today;
    saveState();
    return 'date-updated';
  }

  let appState = loadState();
  let activeSubjectKey = null;
  let activeExamObj = null;
  let examSessionMode = 'official'; // 'official' | 'errors' | 'practice'
  let examFocusMode = Boolean(appState.examFocusMode);
  let resultFocusMode = Boolean(appState.resultFocusMode);
  let examAutoAdvance = Boolean(appState.examAutoAdvance);
  let examAutoAdvanceTimer = null;
  let vfAutoAdvance = Boolean(appState.vfAutoAdvance);
  let vfAutoAdvanceTimer = null;
  let examCurrentIndex = 0;
  let examAccumulatedSeconds = 0;
  let examStartedAt = null;
  let examTimerPaused = false;
  let examTimerInterval = null;
  let examDraftClearedClean = false;
  function createEmptyVfSessionStats() {
    return {
      startedAt: Date.now(),
      answered: 0,
      correct: 0,
      wrong: 0,
      currentStreak: 0,
      bestStreak: 0,
      wrongCardIds: new Set(),
      wrongTopics: [],
    };
  }

  let lastVfUndoSnapshot = null;
  let currentFeedbackCardId = null;
  let currentFeedbackContext = null;
  let vfSession = { mode: 'daily', cards: null, queue: [], boxes: {}, customKind: null, customHeading: null };
  let vfSessionStats = createEmptyVfSessionStats();
  let activeResultReviewContext = null;
  let activeResultFilterMode = 'all'; // 'all' | 'wrong' | 'starred' | 'flagged'
  let activeResultSubjectFilter = 'all'; // 'all' | 'quimica' | 'biologia' | 'fisica'
  let resultSearchQuery = '';
  let activeResultCurrentIndex = 0;
  let resultVisibleObserver = null;
  let suppressExamObserverUntil = 0;
  let suppressResultObserverUntil = 0;
  let reportPreviewMode = 'report'; // 'report' | 'guide'
  let studyGuideScope = 'all'; // 'all' | 'errors' | 'starred'
  let studyGuideHideAnswers = false;
  let studyGuideSubject = 'all'; // 'all' | 'quimica' | 'biologia' | 'fisica'
  let studyGuideExerciseOrders = {};

  checkDailyRollover();

  function isStarredItem(type, key) {
    return Boolean(key && appState.starredItems?.[type]?.[key]);
  }

  function toggleStarItem(type, key) {
    if (!key) return false;
    if (!appState.starredItems || typeof appState.starredItems !== 'object') {
      appState.starredItems = { cards: {}, questions: {} };
    }
    if (!appState.starredItems[type] || typeof appState.starredItems[type] !== 'object') {
      appState.starredItems[type] = {};
    }
    const next = !appState.starredItems[type][key];
    if (next) {
      appState.starredItems[type][key] = true;
    } else {
      delete appState.starredItems[type][key];
    }
    saveState();
    return next;
  }

  function applyStarButtonVisual(btn, isStarred, compact = false) {
    if (!btn) return;
    btn.classList.toggle('is-starred', isStarred);
    btn.setAttribute('aria-pressed', isStarred ? 'true' : 'false');
    if (compact) {
      btn.textContent = isStarred ? '⭐' : '☆';
    } else {
      btn.textContent = isStarred ? '⭐ Favorita' : '☆ Favoritar';
    }
  }

  function syncVisibleStarButtons(type, key, isStarred, options = {}) {
    const { skipCounts = false } = options;
    if (type === 'cards') {
      if (currentFeedbackCardId === key) {
        applyStarButtonVisual(document.getElementById('btn-star-vf'), isStarred, false);
      }
      for (const btn of document.querySelectorAll('#vf-swipe-list .btn-star-vf-card')) {
        if (btn.dataset.starKey === key) {
          applyStarButtonVisual(btn, isStarred, true);
        }
      }
      for (const btn of document.querySelectorAll('#subject-cards-container .btn-star-toggle[data-action="toggle-star-card"]')) {
        if (btn.dataset.starKey === key) {
          applyStarButtonVisual(btn, isStarred, false);
        }
      }
      for (const pill of document.querySelectorAll('#subject-cards-container .vf-map-pill')) {
        if (pill.dataset.cardId !== key) continue;
        const existingStar = pill.querySelector('.vf-map-star');
        if (isStarred && !existingStar) {
          const starEl = document.createElement('span');
          starEl.className = 'vf-map-star';
          starEl.setAttribute('aria-hidden', 'true');
          starEl.textContent = '★';
          pill.appendChild(starEl);
        } else if (!isStarred && existingStar) {
          existingStar.remove();
        }
        const baseTitle = (pill.getAttribute('title') || '').replace(/ • ⭐ Favorita/g, '');
        const suffix = isStarred ? ' • ⭐ Favorita' : '';
        const clickMarker = ' (clique para abrir no Glossário)';
        if (baseTitle.includes(clickMarker)) {
          pill.setAttribute('title', baseTitle.replace(clickMarker, `${suffix}${clickMarker}`));
        } else {
          pill.setAttribute('title', `${baseTitle}${suffix}`);
        }
      }
    }
    if (type === 'questions') {
      const resultNav = document.getElementById('result-question-nav');
      const examNav = document.getElementById('exam-question-nav');
      const updateResultPillVisual = (pill, starred) => {
        if (!pill) return;
        pill.classList.toggle('is-starred', starred);
        const qNum = Number(pill.dataset.qIndex) + 1;
        const baseTitle = (pill.getAttribute('title') || '').replace(/ • ⭐ Favorita/g, '');
        const baseLabel = (pill.getAttribute('aria-label') || `Ir para questão ${qNum}`).replace(/ • ⭐ Favorita/g, '');
        if (starred) {
          pill.setAttribute('title', `${baseTitle} • ⭐ Favorita`);
          pill.setAttribute('aria-label', baseLabel.endsWith(')') ? `${baseLabel.slice(0, -1)} • ⭐ Favorita)` : `${baseLabel} • ⭐ Favorita`);
        } else {
          pill.setAttribute('title', baseTitle);
          pill.setAttribute('aria-label', baseLabel);
        }
      };
      for (const btn of document.querySelectorAll('#result-review-container .btn-star-q')) {
        if (btn.dataset.starKey === key) {
          applyStarButtonVisual(btn, isStarred, false);
          const card = btn.closest('.review-q-card');
          if (card) {
            card.dataset.starred = isStarred ? 'true' : 'false';
            const pill = resultNav?.querySelector(`.exam-nav-pill[data-q-index="${card.dataset.qIndex}"]`);
            updateResultPillVisual(pill, isStarred);
          }
        }
      }
      for (const btn of document.querySelectorAll('#exam-questions-container .btn-star-exam-q')) {
        if (btn.dataset.starKey === key) {
          applyStarButtonVisual(btn, isStarred, true);
          const pill = examNav?.querySelector(`.exam-nav-pill[data-q-index="${btn.dataset.qIndex}"]`);
          if (pill) pill.classList.toggle('is-starred', isStarred);
        }
      }
      for (const btn of document.querySelectorAll('#subject-cards-container .btn-star-toggle[data-action="toggle-star-question"]')) {
        if (btn.dataset.starKey === key) {
          applyStarButtonVisual(btn, isStarred, false);
        }
      }
      if (!skipCounts) {
        updateResultStarredFilterCount();
        updateStarWrongQuestionsBtn();
        const resultView = document.getElementById('view-exam-result');
        if (resultView && !resultView.hidden && activeResultFilterMode === 'starred') {
          applyResultReviewFilter('starred');
        }
      }
    }
  }

  function formatDuration(totalSeconds) {
    const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function getCurrentExamDraftKey() {
    return activeSubjectKey && activeExamObj ? `${activeSubjectKey}:${activeExamObj.id}` : '';
  }

  function hasExamDraftMarkings(draftKey) {
    if (!draftKey) return false;
    const drafts = appState.examDrafts?.[draftKey];
    const flags = appState.examDraftFlags?.[draftKey];
    const elim = appState.examDraftEliminated?.[draftKey];
    const hasAnswers = Boolean(drafts && Object.values(drafts).some((v) => v !== undefined && v !== null && v !== ''));
    const hasFlags = Boolean(flags && Object.values(flags).some(Boolean));
    const hasElim = Boolean(elim && Object.values(elim).some((arr) => Array.isArray(arr) && arr.length > 0));
    return hasAnswers || hasFlags || hasElim;
  }

  function clearExamDraftState(draftKey, clearOrder = false) {
    if (!draftKey) return;
    if (appState.examDrafts?.[draftKey]) delete appState.examDrafts[draftKey];
    if (appState.examDraftFlags?.[draftKey]) delete appState.examDraftFlags[draftKey];
    if (appState.examDraftTimers?.[draftKey]) delete appState.examDraftTimers[draftKey];
    if (appState.examDraftEliminated?.[draftKey]) delete appState.examDraftEliminated[draftKey];
    if (clearOrder && appState.examDraftOrders?.[draftKey]) delete appState.examDraftOrders[draftKey];
    if (clearOrder && appState.examDraftOptionOrders?.[draftKey]) delete appState.examDraftOptionOrders[draftKey];
  }

  function pruneDraftEntriesByValidKeys(draftKey, validKeys) {
    if (!draftKey) return;
    if (!validKeys || validKeys.size === 0) {
      clearExamDraftState(draftKey, true);
      return;
    }
    const maps = [
      appState.examDrafts?.[draftKey],
      appState.examDraftFlags?.[draftKey],
      appState.examDraftEliminated?.[draftKey],
      appState.examDraftOptionOrders?.[draftKey],
    ];
    for (const mapObj of maps) {
      if (!mapObj || typeof mapObj !== 'object') continue;
      for (const k of Object.keys(mapObj)) {
        if (!validKeys.has(k)) {
          delete mapObj[k];
        }
      }
    }
    const hasAnswers = Object.keys(appState.examDrafts?.[draftKey] || {}).length > 0;
    const hasFlags = Object.keys(appState.examDraftFlags?.[draftKey] || {}).length > 0;
    const hasElim = Object.keys(appState.examDraftEliminated?.[draftKey] || {}).length > 0;
    if (!hasAnswers && !hasFlags && !hasElim && appState.examDraftTimers?.[draftKey]) {
      delete appState.examDraftTimers[draftKey];
    }
  }

  function pruneResolvedErrorDrillDrafts() {
    const subjects = getSubjectsMap();
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;
      const pendingKeys = new Set(getPendingExamErrorQuestions(subj, st).map((q) => q._errorKey));
      pruneDraftEntriesByValidKeys(`${key}:error-drill`, pendingKeys);
    }
    const mixedKeys = new Set(collectMixedPendingExamErrors().map((q) => q._errorKey));
    pruneDraftEntriesByValidKeys('mixed:mixed-error-drill', mixedKeys);
  }

  function isValidOptionOrder(order, optionCount) {
    if (!Array.isArray(order) || order.length !== optionCount || optionCount <= 0) return false;
    const seen = new Set();
    for (const idx of order) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= optionCount || seen.has(idx)) return false;
      seen.add(idx);
    }
    return seen.size === optionCount;
  }

  function applyQuestionOptionOrder(q, order) {
    if (!q || !Array.isArray(q.options)) return q;
    const baseOptions = Array.isArray(q._origOptions) ? q._origOptions : q.options;
    const baseCorrect = typeof q._origCorrect === 'number' ? q._origCorrect : q.correct;
    if (!isValidOptionOrder(order, baseOptions.length)) {
      return q;
    }
    return {
      ...q,
      options: order.map((idx) => baseOptions[idx]),
      correct: order.indexOf(baseCorrect),
      _origOptions: [...baseOptions],
      _origCorrect: baseCorrect,
      _optOrder: [...order],
    };
  }

  function getExamQuestionStarKey(q, subjKey, baseExamId, idx) {
    const qSubjKey = q?._subjKey || subjKey;
    const qRawKey = q?._rawErrorKey || q?._errorKey || getExamQuestionKey(q, baseExamId, idx + 1);
    return `${qSubjKey}:${qRawKey}`;
  }

  function getElapsedExamSeconds() {
    if (examTimerPaused || !examStartedAt) return examAccumulatedSeconds;
    return examAccumulatedSeconds + Math.max(0, Math.floor((Date.now() - examStartedAt) / 1000));
  }

  function updateExamTimerBadge() {
    const badge = document.getElementById('exam-timer-badge');
    const stateIcon = document.getElementById('exam-timer-state');
    const btn = document.getElementById('btn-toggle-exam-timer');
    const elapsed = getElapsedExamSeconds();
    if (badge) {
      badge.textContent = `⏱️ ${formatDuration(elapsed)}`;
    }
    if (stateIcon) {
      stateIcon.textContent = examTimerPaused ? '▶️' : '⏸️';
    }
    if (btn) {
      btn.classList.toggle('is-paused', examTimerPaused);
      btn.setAttribute('aria-pressed', examTimerPaused ? 'true' : 'false');
      btn.title = examTimerPaused
        ? 'Cronômetro pausado — clique ou aperte P para retomar'
        : 'Pausar cronômetro (atalho P)';
    }
    const btnClearDraft = document.getElementById('btn-clear-exam-draft');
    if (btnClearDraft) {
      const draftKey = getCurrentExamDraftKey();
      btnClearDraft.disabled = examDraftClearedClean || !hasExamDraftMarkings(draftKey);
    }
  }

  function persistExamDraftTimer() {
    const draftKey = getCurrentExamDraftKey();
    if (!draftKey) return;
    if (examDraftClearedClean || !hasExamDraftMarkings(draftKey)) {
      if (appState.examDraftTimers?.[draftKey]) {
        delete appState.examDraftTimers[draftKey];
        saveState();
      }
      return;
    }
    if (!appState.examDraftTimers || typeof appState.examDraftTimers !== 'object') {
      appState.examDraftTimers = {};
    }
    appState.examDraftTimers[draftKey] = getElapsedExamSeconds();
    saveState();
  }

  function startExamTimer(initialSeconds = 0) {
    stopExamTimer();
    examAccumulatedSeconds = Math.max(0, Math.floor(Number(initialSeconds) || 0));
    examTimerPaused = false;
    examStartedAt = Date.now();
    updateExamTimerBadge();
    examTimerInterval = setInterval(updateExamTimerBadge, 1000);
  }

  function pauseExamTimer() {
    if (examTimerPaused) return;
    examAccumulatedSeconds = getElapsedExamSeconds();
    examStartedAt = null;
    examTimerPaused = true;
    stopExamTimer();
    persistExamDraftTimer();
    updateExamTimerBadge();
  }

  function resumeExamTimer() {
    if (!examTimerPaused && examTimerInterval) return;
    examTimerPaused = false;
    examStartedAt = Date.now();
    updateExamTimerBadge();
    if (!examTimerInterval) {
      examTimerInterval = setInterval(updateExamTimerBadge, 1000);
    }
  }

  function stopExamTimer() {
    if (examTimerInterval) {
      clearInterval(examTimerInterval);
      examTimerInterval = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    const examView = document.getElementById('view-exam');
    if (document.hidden) {
      if (examView && !examView.hidden && activeExamObj && !examTimerPaused) {
        pauseExamTimer();
      }
      return;
    }
    const rolloverResult = checkDailyRollover();
    if (rolloverResult === 'advanced') {
      if (dialogReport?.open) dialogReport.close();
      if (dialogGlossary?.open) dialogGlossary.close();
      resetTransientStudyState();
      renderDashboard();
      const dashView = document.getElementById('view-dashboard');
      if (dashView && dashView.hidden) {
        showView('view-dashboard');
      }
      showToast(`🌅 Dia ${appState.dayNumber} iniciado automaticamente! Cartões com erros foram priorizados.`);
    } else if (rolloverResult) {
      const dashView = document.getElementById('view-dashboard');
      if (dashView && !dashView.hidden) {
        renderDashboard();
      }
    }
  });

  window.addEventListener('pagehide', () => {
    const examView = document.getElementById('view-exam');
    if (examView && !examView.hidden && activeExamObj) {
      persistExamDraftTimer();
    }
  });

  // Apply theme
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    appState.theme = theme;
    saveState();
  }

  applyTheme(appState.theme || 'light');

  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    const next = appState.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  function clearExamAutoAdvanceTimer() {
    if (examAutoAdvanceTimer) {
      clearTimeout(examAutoAdvanceTimer);
      examAutoAdvanceTimer = null;
    }
  }

  function clearVfAutoAdvanceTimer() {
    if (vfAutoAdvanceTimer) {
      clearTimeout(vfAutoAdvanceTimer);
      vfAutoAdvanceTimer = null;
    }
    const bar = document.getElementById('vf-autoadvance-bar');
    if (bar) {
      bar.hidden = true;
      bar.querySelector('.vf-autoadvance-fill')?.classList.remove('is-running');
    }
  }

  function updateVfAutoAdvanceButton() {
    const btn = document.getElementById('btn-vf-fast-advance');
    if (!btn) return;
    btn.classList.toggle('is-active', vfAutoAdvance);
    btn.setAttribute('aria-pressed', vfAutoAdvance ? 'true' : 'false');
    btn.textContent = vfAutoAdvance ? '⚡ Rápido: ON' : '⚡ Rápido: OFF';
  }

  let resetReshufflePracticeConfirm = null;
  let resetClearDraftConfirm = null;

  function persistAndCloseActiveExam() {
    const examView = document.getElementById('view-exam');
    clearExamAutoAdvanceTimer();
    resetSubmitExamConfirm();
    resetClearDraftConfirm?.();
    resetReshufflePracticeConfirm?.();
    examPausedByDialog = false;
    examPausedForPrint = false;
    if (examView && !examView.hidden && activeExamObj) {
      examAccumulatedSeconds = getElapsedExamSeconds();
      examStartedAt = null;
      persistExamDraftTimer();
    }
    stopExamTimer();
    if (examVisibleObserver) {
      examVisibleObserver.disconnect();
      examVisibleObserver = null;
    }
    activeExamObj = null;
  }

  // Views switcher
  function showView(viewId, scrollToTop = true) {
    if (viewId !== 'view-flashcards') {
      clearVfAutoAdvanceTimer();
    }
    if (viewId !== 'view-exam') {
      persistAndCloseActiveExam();
    }
    if (viewId !== 'view-exam-result' && resultVisibleObserver) {
      resultVisibleObserver.disconnect();
      resultVisibleObserver = null;
    }
    const views = ['view-dashboard', 'view-flashcards', 'view-exam', 'view-exam-result'];
    for (const id of views) {
      const el = document.getElementById(id);
      if (el) el.hidden = id !== viewId;
    }
    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function resetTransientStudyState() {
    clearVfAutoAdvanceTimer();
    clearExamAutoAdvanceTimer();
    stopExamTimer();
    resetSubmitExamConfirm();
    resetClearDraftConfirm?.();
    resetReshufflePracticeConfirm?.();
    if (examVisibleObserver) {
      examVisibleObserver.disconnect();
      examVisibleObserver = null;
    }
    if (resultVisibleObserver) {
      resultVisibleObserver.disconnect();
      resultVisibleObserver = null;
    }
    suppressExamObserverUntil = 0;
    suppressResultObserverUntil = 0;
    activeSubjectKey = null;
    activeExamObj = null;
    activeResultReviewContext = null;
    examStartedAt = null;
    examAccumulatedSeconds = 0;
    examTimerPaused = false;
    examPausedByDialog = false;
    examPausedForPrint = false;
    examDraftClearedClean = false;
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    vfSession = { mode: 'daily', cards: null, queue: [], boxes: {}, customKind: null, customHeading: null };
    for (const k of Object.keys(vfMapOnlyPendingBySubj)) {
      vfMapOnlyPendingBySubj[k] = false;
    }
    openDashboardAccordions.clear();
    studyGuideExerciseOrders = {};
    glossaryAutoTestOptionOrders = {};
    glossaryAutoTestCardOrder = null;
    glossaryAutoTestExamOrder = null;
    glossaryAutoTestAnswers = {};
  }

  // ==========================================================================
  // DASHBOARD RENDERING
  // ==========================================================================
  function findExamQuestion(subjData, examId, wrongItem) {
    if (!subjData || !Array.isArray(subjData.exams)) return null;
    const exam = subjData.exams.find((ex) => ex.id === examId);
    if (exam && Array.isArray(exam.questions)) {
      if (wrongItem.id) {
        const byId = exam.questions.find((q) => q.id === wrongItem.id);
        if (byId) return byId;
      }
      const idx = Number(wrongItem.number) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < exam.questions.length) {
        return exam.questions[idx];
      }
    }
    if (wrongItem.id) {
      for (const ex of subjData.exams) {
        const byId = (ex.questions || []).find((q) => q.id === wrongItem.id);
        if (byId) return byId;
      }
    }
    return null;
  }

  function getExamQuestionKey(question, fallbackExamId, fallbackNumber) {
    return question?.id || `${fallbackExamId}#${fallbackNumber}`;
  }

  function getPendingExamErrorQuestions(subjData, st) {
    if (!subjData || !st) return [];
    const resolved = st.resolvedExamErrors || {};
    const collected = new Map();

    const resolveSourceQuestionMeta = (examId, wrongItem, fallbackTitle) => {
      const q = findExamQuestion(subjData, examId, wrongItem);
      if (!q) return null;
      let sourceNum = Number(wrongItem.number);
      let sourceExamTitle = fallbackTitle;
      let sourceExamId = examId;
      const matchedExam = subjData.exams.find((ex) => ex.id === examId);
      if (matchedExam) {
        const idx = matchedExam.questions.findIndex((cand) => cand === q || (q.id && cand.id === q.id));
        if (idx !== -1) {
          sourceNum = idx + 1;
          sourceExamTitle = matchedExam.title || sourceExamTitle;
          sourceExamId = matchedExam.id;
        }
      } else {
        for (const ex of subjData.exams) {
          const idx = ex.questions.findIndex((cand) => cand === q || (q.id && cand.id === q.id));
          if (idx !== -1) {
            sourceNum = idx + 1;
            sourceExamTitle = ex.title || sourceExamTitle;
            sourceExamId = ex.id;
            break;
          }
        }
      }
      return {
        q,
        sourceNum: Number.isInteger(sourceNum) && sourceNum > 0 ? sourceNum : 1,
        sourceExamTitle,
        sourceExamId,
      };
    };

    if (Array.isArray(st.examHistory)) {
      for (const h of st.examHistory) {
        const wrongList = Array.isArray(h.wrongQuestions) ? h.wrongQuestions : [];
        for (const w of wrongList) {
          const meta = resolveSourceQuestionMeta(h.examId, w, h.examTitle);
          if (!meta) continue;
          const qKey = getExamQuestionKey(meta.q, h.examId, w.number);
          if (resolved[qKey]) continue;
          if (!collected.has(qKey)) {
            collected.set(qKey, {
              ...meta.q,
              _errorKey: qKey,
              _sourceNumber: meta.sourceNum,
              _sourceExamId: meta.sourceExamId,
              _sourceExamTitle: meta.sourceExamTitle,
            });
          }
        }
      }
    }

    for (const [qKey, pItem] of Object.entries(st.practiceWrongErrors || {})) {
      if (!pItem || resolved[qKey] || collected.has(qKey)) continue;
      const meta = resolveSourceQuestionMeta(pItem.examId, pItem, pItem.examTitle || 'Treino Livre');
      if (!meta) continue;
      collected.set(qKey, {
        ...meta.q,
        _errorKey: qKey,
        _sourceNumber: meta.sourceNum,
        _sourceExamId: meta.sourceExamId,
        _sourceExamTitle: meta.sourceExamTitle,
      });
    }

    return Array.from(collected.values());
  }

  function getPendingVfErrorCards(subjData, st) {
    if (!subjData || !st) return [];
    const resolved = st.resolvedVfErrors || {};
    return subjData.cards
      .filter((c) => (st.cardErrorsTotal[c.id] || 0) > 0 && !resolved[c.id])
      .sort((a, b) => (st.cardErrorsTotal[b.id] || 0) - (st.cardErrorsTotal[a.id] || 0));
  }

  function getExamDraftStatus(draftKey, questions, keyResolver = (q, idx) => String(idx)) {
    const draftMap = (draftKey && appState.examDrafts && appState.examDrafts[draftKey]) || {};
    const flagsMap = (draftKey && appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    const elimMap = (draftKey && appState.examDraftEliminated && appState.examDraftEliminated[draftKey]) || {};
    let answered = 0;
    let flagged = 0;
    let eliminated = 0;
    questions.forEach((q, idx) => {
      const k = keyResolver(q, idx);
      const val = draftMap[k];
      if (val !== undefined && val !== null && val !== '') answered++;
      if (flagsMap[k]) flagged++;
      if (Array.isArray(elimMap[k]) && elimMap[k].length > 0) eliminated++;
    });
    const timer = (draftKey && Number(appState.examDraftTimers?.[draftKey])) || 0;
    return {
      answered,
      total: questions.length,
      timer,
      flagged,
      eliminated,
      hasDraft: answered > 0 || timer > 0 || flagged > 0 || eliminated > 0,
    };
  }

  function formatDraftButtonProgress(status) {
    const timerPart = status.timer > 0 ? ` • ⏱️ ${formatDuration(status.timer)}` : '';
    return `(${status.answered}/${status.total}${timerPart})`;
  }

  function getEditalExamStats() {
    const subjects = getSubjectsMap();
    let totalUniqueExams = 0;
    let doneUniqueExams = 0;
    let passedUniqueExams = 0;
    let totalAttempts = 0;
    let sumScores = 0;

    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;
      totalUniqueExams += subj.exams.length;
      for (const h of st.examHistory || []) {
        if (typeof h.score === 'number' && !Number.isNaN(h.score)) {
          totalAttempts++;
          sumScores += h.score;
        }
      }
      for (const ex of subj.exams) {
        const matches = (st.examHistory || []).filter((h) => h.examId === ex.id || h.examTitle === ex.title);
        if (matches.length > 0) {
          doneUniqueExams++;
          if (matches.some((h) => h.score >= 8 || h.passed)) passedUniqueExams++;
        }
      }
    }

    const avgScore = totalAttempts > 0 ? sumScores / totalAttempts : null;
    return { totalUniqueExams, doneUniqueExams, passedUniqueExams, totalAttempts, avgScore };
  }

  function collectMixedPendingExamErrors() {
    const subjects = getSubjectsMap();
    const mixedQuestions = [];
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;
      for (const q of getPendingExamErrorQuestions(subj, st)) {
        mixedQuestions.push({
          ...q,
          _subjKey: key,
          _subjTitle: subj.title,
          _rawErrorKey: q._errorKey,
          _errorKey: `${key}:${q._errorKey}`,
          _sourceExamTitle: `${subj.title} • ${q._sourceExamTitle}`,
        });
      }
    }
    return mixedQuestions;
  }

  function collectCompletedExamPoolBySubject() {
    const subjects = getSubjectsMap();
    const bySubject = {};
    const byPracticeKey = new Map();

    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st || !Array.isArray(st.examHistory) || st.examHistory.length === 0) continue;

      const seenExams = new Set();
      const everWrongSet = new Set();
      for (const h of st.examHistory) {
        const matched = subj.exams.find((ex) => ex.id === h.examId) || subj.exams.find((ex) => ex.title === h.examTitle);
        if (!matched) continue;
        seenExams.add(matched.id);
        for (const w of h.wrongQuestions || []) {
          const wQ = findExamQuestion(subj, matched.id, w);
          if (wQ) everWrongSet.add(getExamQuestionKey(wQ, matched.id, w.number));
        }
      }

      const pendingSet = new Set(getPendingExamErrorQuestions(subj, st).map((q) => q._errorKey));
      const items = [];
      for (const ex of subj.exams) {
        if (!seenExams.has(ex.id)) continue;
        ex.questions.forEach((q, idx) => {
          const rawKey = getExamQuestionKey(q, ex.id, idx + 1);
          const practiceKey = `${key}:${rawKey}`;
          const priority = pendingSet.has(rawKey) ? 3 : everWrongSet.has(rawKey) ? 2 : 1;
          const wrapped = {
            ...q,
            _subjKey: key,
            _subjTitle: subj.title,
            _rawErrorKey: rawKey,
            _practiceKey: practiceKey,
            _sourceNumber: idx + 1,
            _sourceExamTitle: `${subj.title} • ${ex.title}`,
            _priority: priority,
          };
          items.push(wrapped);
          byPracticeKey.set(practiceKey, wrapped);
        });
      }
      if (items.length > 0) {
        bySubject[key] = items;
      }
    }

    return { bySubject, byPracticeKey };
  }

  function getTotalPendingErrorsSummary() {
    const subjects = getSubjectsMap();
    let pendingVf = 0;
    let pendingExam = 0;
    for (const k of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[k];
      const st = appState.subjects[k];
      if (!subj || !st) continue;
      pendingVf += getPendingVfErrorCards(subj, st).length;
      pendingExam += getPendingExamErrorQuestions(subj, st).length;
    }
    return { pendingVf, pendingExam };
  }

  function collectStarredCards() {
    const subjects = getSubjectsMap();
    const starredCards = [];
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      if (!subj) continue;
      for (const c of subj.cards) {
        if (isStarredItem('cards', c.id)) {
          starredCards.push({ ...c, _subjKey: key, _subjTitle: subj.title });
        }
      }
    }
    return starredCards;
  }

  function collectStarredQuestions() {
    const subjects = getSubjectsMap();
    const starredQuestions = [];
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      if (!subj) continue;
      for (const ex of subj.exams) {
        ex.questions.forEach((q, idx) => {
          const rawKey = getExamQuestionKey(q, ex.id, idx + 1);
          const starKey = `${key}:${rawKey}`;
          if (isStarredItem('questions', starKey)) {
            starredQuestions.push({
              ...q,
              _subjKey: key,
              _subjTitle: subj.title,
              _rawErrorKey: rawKey,
              _practiceKey: starKey,
              _sourceNumber: idx + 1,
              _sourceExamTitle: `${subj.title} • ${ex.title}`,
            });
          }
        });
      }
    }
    return starredQuestions;
  }

  function renderGlobalDaySummary() {
    const subjects = getSubjectsMap();
    const globalSummaryEl = document.getElementById('global-day-summary');
    if (!globalSummaryEl) return;

    const subjectKeys = ['quimica', 'biologia', 'fisica'];
    let totalCardsAll = 0;
    let totalMasteredAll = 0;
    let totalHitsAll = 0;
    let passedSubjects = 0;
    let totalExamsToday = 0;

    for (const k of subjectKeys) {
      const subj = subjects[k];
      const st = appState.subjects[k];
      if (!subj || !st) continue;
      totalCardsAll += subj.cards.length;
      for (const c of subj.cards) {
        const b = st.cardBoxes[c.id] || 0;
        if (b >= 2) totalMasteredAll++;
        totalHitsAll += Math.min(2, b);
      }
      if (st.passedToday) passedSubjects++;
      totalExamsToday += st.examsTodayCount || 0;
    }

    const { totalUniqueExams, doneUniqueExams, passedUniqueExams, avgScore } = getEditalExamStats();
    const { pendingVf: totalPendingVfErrors, pendingExam: totalPendingExamErrors } = getTotalPendingErrorsSummary();
    const mixedErrorQuestions = totalPendingExamErrors > 0 ? collectMixedPendingExamErrors() : [];
    const mixedErrorDraft = getExamDraftStatus('mixed:mixed-error-drill', mixedErrorQuestions, (q, idx) => q._errorKey || q.id || String(idx));

    const { bySubject, byPracticeKey } = collectCompletedExamPoolBySubject();
    const hasCompletedPool = byPracticeKey.size > 0;
    const savedMixedOrder = Array.isArray(appState.examDraftOrders?.['mixed:mixed-general-practice'])
      ? appState.examDraftOrders['mixed:mixed-general-practice'].map((pKey) => byPracticeKey.get(pKey)).filter(Boolean)
      : [];
    const mixedPracticeDraft = savedMixedOrder.length > 0
      ? getExamDraftStatus('mixed:mixed-general-practice', savedMixedOrder, (q, idx) => q._practiceKey || String(idx))
      : { hasDraft: false };

    const starredCards = collectStarredCards();
    const starredQuestions = collectStarredQuestions();
    const starredByKey = new Map(starredQuestions.map((q) => [q._practiceKey, q]));
    const savedStarredOrder = Array.isArray(appState.examDraftOrders?.['mixed:starred-questions-practice'])
      ? appState.examDraftOrders['mixed:starred-questions-practice'].map((pKey) => starredByKey.get(pKey)).filter(Boolean)
      : [];
    const starredOrderMatches = savedStarredOrder.length === starredQuestions.length && starredQuestions.length > 0;
    const starredDraft = starredOrderMatches
      ? getExamDraftStatus('mixed:starred-questions-practice', savedStarredOrder, (q, idx) => q._practiceKey || String(idx))
      : { hasDraft: false };

    const mixedButtons = [];
    if (totalPendingVfErrors > 0) {
      mixedButtons.push(`<button type="button" class="outline secondary btn-xs" id="btn-mixed-vf-errors">🎯 Erros V/F (${totalPendingVfErrors})</button>`);
    }
    if (totalCardsAll > 0) {
      mixedButtons.push(`<button type="button" class="outline secondary btn-xs" id="btn-mixed-vf-challenge" title="Treino rápido misto com até 15 cards V/F equilibrados entre as 3 frentes (prioriza pendências e erros)">🃏 Desafio Misto V/F (${Math.min(15, totalCardsAll)})</button>`);
    }
    if (totalPendingExamErrors > 0) {
      const errLabel = mixedErrorDraft.hasDraft
        ? `📝 Continuar Erros de Prova ${formatDraftButtonProgress(mixedErrorDraft)}`
        : `🧠 Erros de Prova (${totalPendingExamErrors})`;
      mixedButtons.push(`<button type="button" class="outline secondary btn-xs" id="btn-mixed-exam-errors">${errLabel}</button>`);
    }
    if (hasCompletedPool) {
      const practiceLabel = mixedPracticeDraft.hasDraft
        ? `📝 Continuar Simulado Misto ${formatDraftButtonProgress(mixedPracticeDraft)}`
        : `🎲 Simulado Geral Misto (${Math.min(12, byPracticeKey.size)} Q)`;
      mixedButtons.push(`<button type="button" class="outline secondary btn-xs" id="btn-mixed-general-practice" title="Treino livre sem spoiler com questões de provas já realizadas">${practiceLabel}</button>`);
    }
    if (starredCards.length > 0) {
      mixedButtons.push(`<button type="button" class="outline secondary btn-xs" id="btn-mixed-starred-vf">⭐ Favoritas V/F (${starredCards.length})</button>`);
    }
    if (starredQuestions.length > 0) {
      const starredLabel = starredDraft.hasDraft
        ? `📝 Continuar Favoritas ${formatDraftButtonProgress(starredDraft)}`
        : `⭐ Questões Favoritas (${starredQuestions.length})`;
      mixedButtons.push(`<button type="button" class="outline secondary btn-xs" id="btn-mixed-starred-exams">${starredLabel}</button>`);
    }

    const mixedActionsHtml = mixedButtons.length > 0
      ? `<div class="global-mixed-actions">
          <small class="muted-text">🌐 <strong>Revisão mista (3 frentes):</strong></small>
          ${mixedButtons.join('')}
        </div>`
      : '';

    const avgBadge = avgScore !== null
      ? ` • 📈 <strong>${avgScore.toFixed(1).replace('.', ',')}/10</strong> média`
      : '';
    const maxSteps = totalCardsAll * 2 + subjectKeys.length * 2;
    const doneSteps = totalHitsAll + passedSubjects * 2;
    globalSummaryEl.innerHTML = `
      <div class="global-progress-row">
        <span>🎯 <strong>Meta geral do dia:</strong> ${passedSubjects}/${subjectKeys.length} frentes aprovadas</span>
        <span>🃏 <strong>${totalMasteredAll}/${totalCardsAll}</strong> V/F • 📝 <strong>${totalExamsToday}</strong> hoje • 📚 <strong>${doneUniqueExams}/${totalUniqueExams}</strong> provas (${passedUniqueExams} c/ meta)${avgBadge}</span>
      </div>
      <progress value="${doneSteps}" max="${maxSteps}"></progress>
      ${mixedActionsHtml}
    `;
    document.getElementById('btn-mixed-vf-errors')?.addEventListener('click', () => openMixedVfErrorDrill());
    document.getElementById('btn-mixed-vf-challenge')?.addEventListener('click', () => openMixedVfChallenge());
    document.getElementById('btn-mixed-exam-errors')?.addEventListener('click', () => openMixedExamErrorDrill());
    document.getElementById('btn-mixed-general-practice')?.addEventListener('click', () => openMixedCompletedPractice());
    document.getElementById('btn-mixed-starred-vf')?.addEventListener('click', () => openStarredVfPractice());
    document.getElementById('btn-mixed-starred-exams')?.addEventListener('click', () => openStarredExamPractice());
  }

  const vfMapOnlyPendingBySubj = { quimica: false, biologia: false, fisica: false };
  const openDashboardAccordions = new Set();

  let resetDashboardNextDayConfirm = null;

  function renderDashboard() {
    const subjects = getSubjectsMap();
    const container = document.getElementById('subject-cards-container');
    for (const acc of container?.querySelectorAll('details.exam-history-details[data-accordion-id]') || []) {
      const accId = acc.dataset.accordionId;
      if (!accId) continue;
      if (acc.open) openDashboardAccordions.add(accId);
      else openDashboardAccordions.delete(accId);
    }
    const dateLabel = document.getElementById('today-date-label');
    if (dateLabel) {
      dateLabel.textContent = `Dia ${appState.dayNumber || 1} (${formatDateBR(appState.currentDay)})`;
    }

    renderGlobalDaySummary();

    const nextDayBanner = document.getElementById('next-day-banner');
    if (nextDayBanner) {
      const finished = isDayFullyFinished(appState);
      nextDayBanner.hidden = !finished;
      if (finished) {
        const currentNum = appState.dayNumber || 1;
        const nextNum = currentNum + 1;
        const titleEl = document.getElementById('next-day-banner-title');
        const textEl = document.getElementById('next-day-banner-text');
        const btnNext = document.getElementById('btn-dashboard-next-day');
        if (titleEl) titleEl.textContent = `🏆 Dia ${currentNum} concluído com sucesso!`;
        if (textEl) textEl.textContent = `Amanhã o app vira sozinho para o Dia ${nextNum} (30 novos cards focados nos seus erros + próxima prova). Se quiser começar ou testar agora, clique ao lado.`;
        if (btnNext) {
          const nextBtnLabel = `🌅 Iniciar Dia ${nextNum} Agora`;
          btnNext.dataset.defaultLabel = nextBtnLabel;
          resetDashboardNextDayConfirm?.();
          btnNext.textContent = nextBtnLabel;
        }
      }
    }

    container.innerHTML = '';
    const { bySubject: completedPoolBySubj, byPracticeKey: completedPoolByKey } = collectCompletedExamPoolBySubject();

    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      if (!subj) continue;
      const st = appState.subjects[key];

      const totalCards = subj.cards.length;
      let masteredCount = 0;
      let totalHits = 0;
      for (const c of subj.cards) {
        const b = st.cardBoxes[c.id] || 0;
        if (b >= 2) masteredCount++;
        totalHits += Math.min(2, b);
      }

      const vfDone = masteredCount === totalCards;
      if (vfDone && !st.vfCompletedToday) {
        st.vfCompletedToday = true;
        saveState();
      }
      const vfUnlocked = st.vfCompletedToday || vfDone;

      let chipClass = 'chip-pending';
      let chipText = 'Pendente';
      if (st.passedToday) {
        chipClass = 'chip-done';
        chipText = `Meta Batida (${st.bestScoreToday}/10) ✅`;
      } else if (st.examsTodayCount >= 3) {
        chipClass = 'chip-progress';
        chipText = `3/3 Provas Hoje (Melhor: ${st.bestScoreToday ?? 0}/10)`;
      } else if (vfUnlocked || totalHits > 0) {
        chipClass = 'chip-progress';
        chipText = 'Em Andamento';
      }

      const nextExamIdx = st.nextExamIndex % subj.exams.length;
      const nextExamNum = nextExamIdx + 1;
      const nextExamObj = subj.exams[nextExamIdx];
      const nextDraftKey = nextExamObj ? `${key}:${nextExamObj.id}` : '';
      const nextDraftStatus = nextExamObj
        ? getExamDraftStatus(nextDraftKey, nextExamObj.questions)
        : { answered: 0, timer: 0, hasDraft: false };
      const nextDraftAnswered = nextDraftStatus.answered;
      const nextDraftTimer = nextDraftStatus.timer;
      const hasNextDraft = nextDraftStatus.hasDraft;
      const canTakeExam = vfUnlocked && !st.passedToday && st.examsTodayCount < 3;
      const pendingExamErrors = getPendingExamErrorQuestions(subj, st);
      const pendingExamErrorsCount = pendingExamErrors.length;
      const errorDrillDraft = pendingExamErrorsCount > 0
        ? getExamDraftStatus(`${key}:error-drill`, pendingExamErrors, (q, idx) => q._errorKey || q.id || String(idx))
        : { hasDraft: false };
      const pendingVfErrorsCount = getPendingVfErrorCards(subj, st).length;
      const totalCardErrors = Object.values(st.cardErrorsTotal || {}).reduce((acc, n) => acc + (n || 0), 0);
      const validScores = (st.examHistory || [])
        .map((h) => h.score)
        .filter((s) => typeof s === 'number' && !Number.isNaN(s));
      const subjAvgScore = validScores.length > 0
        ? validScores.reduce((acc, s) => acc + s, 0) / validScores.length
        : null;
      const topAttentionCards = subj.cards
        .filter((c) => (st.cardErrorsTotal[c.id] || 0) > 0)
        .sort((a, b) => {
          const aPending = !(st.resolvedVfErrors && st.resolvedVfErrors[a.id]);
          const bPending = !(st.resolvedVfErrors && st.resolvedVfErrors[b.id]);
          if (aPending !== bPending) return Number(bPending) - Number(aPending);
          return (st.cardErrorsTotal[b.id] || 0) - (st.cardErrorsTotal[a.id] || 0);
        });
      const attentionHtml = topAttentionCards.length > 0
        ? `
          <details class="exam-history-details" data-accordion-id="${key}:attention">
            <summary>🎯 Pontos de atenção V/F (${topAttentionCards.length})</summary>
            <ul class="exam-history-list">
              ${topAttentionCards
                .map((c) => {
                  const isVfResolved = Boolean(st.resolvedVfErrors && st.resolvedVfErrors[c.id]);
                  const isCardStarred = isStarredItem('cards', c.id);
                  return `
                  <li>
                    <details class="attention-card-details">
                      <summary>
                        <span>${escapeHtml(c.topic)}</span>
                        <span class="attention-count-tag${isVfResolved ? ' is-resolved' : ''}">${isVfResolved ? '✅ Revisado' : `${escapeHtml(st.cardErrorsTotal[c.id])}x erro(s)`} ▾</span>
                      </summary>
                      <div class="attention-card-body">
                        <p><strong>Afirmação (${c.answer ? 'V' : 'F'}):</strong> ${escapeHtml(c.statement)}</p>
                        <p class="muted-text">${escapeHtml(c.explanation)}</p>
                        <div class="attention-card-actions">
                          <button type="button" class="outline secondary btn-xs" data-action="inspect-vf-card" data-subject="${key}" data-card-id="${escapeHtml(c.id)}" title="Abrir este cartão no Glossário">
                            🔍 Glossário
                          </button>
                          <button type="button" class="outline secondary btn-xs btn-star-toggle${isCardStarred ? ' is-starred' : ''}" data-action="toggle-star-card" data-star-key="${escapeHtml(c.id)}" aria-pressed="${isCardStarred ? 'true' : 'false'}">
                            ${isCardStarred ? '⭐ Favorita' : '☆ Favoritar'}
                          </button>
                          <button type="button" class="outline secondary btn-xs" data-action="copy-vf-doubt" data-subject="${key}" data-card-id="${escapeHtml(c.id)}">
                            💬 Copiar dúvida
                          </button>
                        </div>
                      </div>
                    </details>
                  </li>
                `;
                })
                .join('')}
            </ul>
          </details>
        `
        : '';

      let vfBox0Count = 0;
      let vfBox1Count = 0;
      let vfBox2Count = 0;
      let vfPendingOrErrCount = 0;
      const cardStatesForMap = subj.cards.map((c) => {
        const box = st.cardBoxes[c.id] || 0;
        if (box >= 2) vfBox2Count++;
        else if (box === 1) vfBox1Count++;
        else vfBox0Count++;
        const hasPendingErr = (st.cardErrorsTotal?.[c.id] || 0) > 0 && !(st.resolvedVfErrors && st.resolvedVfErrors[c.id]);
        const isPendingOrErr = box < 2 || hasPendingErr;
        if (isPendingOrErr) vfPendingOrErrCount++;
        return { card: c, box, hasPendingErr, isPendingOrErr };
      });
      const canFilterVfMap = vfPendingOrErrCount > 0 && vfPendingOrErrCount < totalCards;
      if (!canFilterVfMap) {
        vfMapOnlyPendingBySubj[key] = false;
      }
      const onlyPendingMapActive = Boolean(vfMapOnlyPendingBySubj[key]);
      const vfMapPillsHtml = cardStatesForMap
        .map(({ card: c, box, hasPendingErr, isPendingOrErr }, idx) => {
          const isCardStarred = isStarredItem('cards', c.id);
          const boxCls = box >= 2 ? 'is-box-2' : box === 1 ? 'is-box-1' : 'is-box-0';
          const errCls = hasPendingErr ? ' has-error' : '';
          const dimCls = onlyPendingMapActive && !isPendingOrErr ? ' is-dimmed' : '';
          const boxLabel = box >= 2 ? 'Dominado (Caixa 2)' : `Caixa ${box} (${box}/2 acertos)`;
          const errLabel = hasPendingErr ? ` • ${st.cardErrorsTotal[c.id]}x erro(s)` : '';
          const starLabel = isCardStarred ? ' • ⭐ Favorita' : '';
          const starBadge = isCardStarred ? '<span class="vf-map-star" aria-hidden="true">★</span>' : '';
          return `<button type="button" class="vf-map-pill ${boxCls}${errCls}${dimCls}" data-action="inspect-vf-card" data-subject="${key}" data-card-id="${escapeHtml(c.id)}" data-pending-or-err="${isPendingOrErr ? 'true' : 'false'}" title="#${idx + 1} ${escapeHtml(c.topic)} — ${boxLabel}${errLabel}${starLabel} (clique para abrir no Glossário)"><span>${idx + 1}</span>${starBadge}</button>`;
        })
        .join('');
      const vfMapFilterBtnHtml = canFilterVfMap
        ? `<button type="button" class="outline secondary btn-xs vf-map-filter-btn${onlyPendingMapActive ? ' is-active' : ''}" data-action="toggle-vf-map-filter" data-subject="${key}" aria-pressed="${onlyPendingMapActive ? 'true' : 'false'}" title="Destacar apenas cartões que ainda faltam dominar ou têm erro pendente">⚠️ Só pendentes (${vfPendingOrErrCount})</button>`
        : '';
      const vfMapHtml = `
        <details class="exam-history-details" data-accordion-id="${key}:vf-map">
          <summary>🃏 Mapa dos ${totalCards} Cards V/F (C0: ${vfBox0Count} • C1: ${vfBox1Count} • ✅ ${vfBox2Count})</summary>
          <div class="vf-map-legend">
            <span>⬜ Caixa 0 (${vfBox0Count})</span>
            <span>🟨 Caixa 1 (${vfBox1Count})</span>
            <span>🟩 Dominados (${vfBox2Count})</span>
            <span>🔻 Borda inferior = erro pendente</span>
            ${vfMapFilterBtnHtml}
          </div>
          <div class="vf-map-grid">
            ${vfMapPillsHtml}
          </div>
        </details>
      `;

      const bestByExamId = new Map();
      (st.examHistory || []).forEach((h, idx) => {
        const matchedExam = subj.exams.find((ex) => ex.id === h.examId) || subj.exams.find((ex) => ex.title === h.examTitle);
        if (!matchedExam) return;
        const prev = bestByExamId.get(matchedExam.id);
        if (!prev || h.score > prev.score || (h.score === prev.score && idx > prev._idx)) {
          bestByExamId.set(matchedExam.id, { ...h, _idx: idx });
        }
      });
      const pendingByExamId = new Map();
      for (const pq of pendingExamErrors) {
        if (!pq?._sourceExamId) continue;
        pendingByExamId.set(pq._sourceExamId, (pendingByExamId.get(pq._sourceExamId) || 0) + 1);
      }
      const completedExamsCount = subj.exams.filter((ex) => bestByExamId.has(ex.id)).length;
      const passedExamsCount = subj.exams.filter((ex) => (bestByExamId.get(ex.id)?.score ?? -1) >= 8).length;
      const examMapHtml = `
        <details class="exam-history-details" data-accordion-id="${key}:exam-map">
          <summary>📚 Mapa das ${subj.exams.length} Provas (${completedExamsCount}/${subj.exams.length} feitas${completedExamsCount > 0 ? ` • ${passedExamsCount} c/ meta ✅` : ''})</summary>
          <div class="exam-map-grid">
            ${subj.exams
              .map((ex, idx) => {
                const best = bestByExamId.get(ex.id);
                if (best) {
                  const pillCls = best.score >= 8 ? 'is-passed' : 'is-tried';
                  const pendingCount = pendingByExamId.get(ex.id) || 0;
                  const errCls = pendingCount > 0 ? ' has-error' : '';
                  const pendingTip = pendingCount > 0 ? ` • ⚠️ ${pendingCount} pendência(s)` : '';
                  return `<button type="button" class="exam-map-pill ${pillCls}${errCls}" data-action="review-history-exam" data-subject="${key}" data-history-index="${best._idx}" title="${escapeHtml(ex.title)}: melhor nota ${best.score}/10${pendingTip} (clique para abrir gabarito)"><span>P${idx + 1}</span><small>${best.score}/10</small></button>`;
                }
                const isNext = idx === (st.nextExamIndex % subj.exams.length);
                if (isNext && canTakeExam) {
                  const nextSub = hasNextDraft ? `${nextDraftAnswered}/${ex.questions.length}` : 'Próx.';
                  const nextTip = hasNextDraft
                    ? `${ex.title}: rascunho em andamento (${nextDraftAnswered}/${ex.questions.length}) — clique para continuar`
                    : `${ex.title}: próxima prova liberada — clique para começar`;
                  return `<button type="button" class="exam-map-pill is-next" data-action="start-exam" data-subject="${key}" title="${escapeHtml(nextTip)}"><span>P${idx + 1}</span><small>${escapeHtml(nextSub)}</small></button>`;
                }
                const lockTip = isNext
                  ? (!vfUnlocked
                      ? `${ex.title}: conclua os 30 V/F antes para liberar`
                      : st.passedToday
                      ? `${ex.title}: meta de hoje já concluída`
                      : `${ex.title}: limite de 3 provas hoje atingido`)
                  : `${ex.title}: aguardando realização (sem spoiler)`;
                const nextSmall = isNext
                  ? (hasNextDraft ? `${nextDraftAnswered}/${ex.questions.length}` : 'Próx.')
                  : '🔒';
                return `<button type="button" class="exam-map-pill${isNext ? ' is-next' : ''}" disabled title="${escapeHtml(lockTip)}"><span>P${idx + 1}</span><small>${escapeHtml(nextSmall)}</small></button>`;
              })
              .join('')}
          </div>
        </details>
      `;

      const letters = ['A', 'B', 'C', 'D'];
      const examPendingHtml = pendingExamErrorsCount > 0
        ? `
          <details class="exam-history-details" data-accordion-id="${key}:exam-pending">
            <summary>🧠 Pendências de Prova (${pendingExamErrorsCount})</summary>
            <ul class="exam-history-list">
              ${pendingExamErrors
                .map((q) => {
                  const preview = q.text.length > 68 ? `${q.text.slice(0, 68)}…` : q.text;
                  const qStarKey = `${key}:${q._errorKey}`;
                  const isQStarred = isStarredItem('questions', qStarKey);
                  return `
                  <li>
                    <details class="attention-card-details">
                      <summary>
                        <span>${escapeHtml(q._sourceExamTitle || 'Prova')} • ${escapeHtml(preview)}</span>
                        <span class="attention-count-tag">⚠️ Pendente ▾</span>
                      </summary>
                      <div class="attention-card-body">
                        <p>${escapeHtml(q.text)}</p>
                        <p><strong>Gabarito:</strong> ${letters[q.correct]}) ${escapeHtml(q.options?.[q.correct] || '')}</p>
                        <p class="muted-text">${escapeHtml(q.explanation)}</p>
                        <div class="attention-card-actions">
                          <button type="button" class="outline secondary btn-xs" data-action="inspect-exam-question" data-subject="${key}" data-error-key="${escapeHtml(q._errorKey)}" title="Buscar conceitos relacionados no Glossário">
                            🔍 Glossário
                          </button>
                          <button type="button" class="outline secondary btn-xs btn-star-toggle${isQStarred ? ' is-starred' : ''}" data-action="toggle-star-question" data-star-key="${escapeHtml(qStarKey)}" aria-pressed="${isQStarred ? 'true' : 'false'}">
                            ${isQStarred ? '⭐ Favorita' : '☆ Favoritar'}
                          </button>
                          <button type="button" class="outline secondary btn-xs" data-action="copy-exam-doubt" data-subject="${key}" data-error-key="${escapeHtml(q._errorKey)}">
                            💬 Copiar dúvida
                          </button>
                        </div>
                      </div>
                    </details>
                  </li>
                `;
                })
                .join('')}
            </ul>
          </details>
        `
        : '';
      const pendingKeysNow = collectPendingExamErrorKeySet();
      const historyList = (st.examHistory || [])
        .map((h, idx) => ({ ...h, _idx: idx }))
        .reverse();
      const historyHtml = historyList.length > 0
        ? `
          <details class="exam-history-details" data-accordion-id="${key}:history">
            <summary>📜 Histórico de provas (${historyList.length})</summary>
            <ul class="exam-history-list">
              ${historyList
                .map((h) => {
                  const wrongList = Array.isArray(h.wrongQuestions) ? h.wrongQuestions : [];
                  const wrongNums = wrongList.map((w) => `Q${escapeHtml(w.number)}`).join(', ');
                  let pendingWrongCount = 0;
                  const wrongItemsHtml = wrongList
                    .map((w) => {
                      const rawQ = findExamQuestion(subj, h.examId, w);
                      const qOrder = Array.isArray(h.optionOrders) ? h.optionOrders[Number(w.number) - 1] : null;
                      const fullQ = rawQ ? applyQuestionOptionOrder(rawQ, qOrder) : null;
                      const markedIdx = Array.isArray(h.userAnswers) ? h.userAnswers[Number(w.number) - 1] : null;
                      const userAnsLine = fullQ && typeof markedIdx === 'number' && fullQ.options[markedIdx] !== undefined
                        ? `<p><strong>Sua resposta:</strong> ${letters[markedIdx]}) ${escapeHtml(fullQ.options[markedIdx])}</p>`
                        : '';
                      const ansLine = fullQ
                        ? `<p><strong>Gabarito:</strong> ${letters[fullQ.correct]}) ${escapeHtml(fullQ.options[fullQ.correct])}</p><p class="muted-text">${escapeHtml(fullQ.explanation)}</p>`
                        : '';
                      const qKey = rawQ ? getExamQuestionKey(rawQ, h.examId, w.number) : '';
                      const qStarKey = qKey ? `${key}:${qKey}` : '';
                      const isQStarred = qStarKey ? isStarredItem('questions', qStarKey) : false;
                      const isStillPending = qStarKey ? pendingKeysNow.has(qStarKey) : false;
                      if (isStillPending) pendingWrongCount++;
                      const statusBadgeHtml = qStarKey
                        ? isStillPending
                          ? '<span class="result-history-status-badge is-pending">⚠️ Pendente</span>'
                          : '<span class="result-history-status-badge is-resolved">✅ Superado</span>'
                        : '';
                      const userAnsRawIdx = fullQ && typeof markedIdx === 'number' && Array.isArray(fullQ._optOrder)
                        ? fullQ._optOrder[markedIdx]
                        : markedIdx;
                      const historyWrongActions = rawQ
                        ? `<div class="attention-card-actions history-wrong-actions">
                            <button type="button" class="outline secondary btn-xs" data-action="inspect-history-question" data-subject="${key}" data-exam-id="${escapeHtml(h.examId || '')}" data-q-id="${escapeHtml(rawQ.id || '')}" data-q-number="${escapeHtml(w.number)}" title="Buscar conceitos relacionados no Glossário">
                              🔍 Glossário
                            </button>
                            <button type="button" class="outline secondary btn-xs btn-star-toggle${isQStarred ? ' is-starred' : ''}" data-action="toggle-star-question" data-star-key="${escapeHtml(qStarKey)}" aria-pressed="${isQStarred ? 'true' : 'false'}">
                              ${isQStarred ? '⭐ Favorita' : '☆ Favoritar'}
                            </button>
                            <button type="button" class="outline secondary btn-xs" data-action="copy-history-doubt" data-subject="${key}" data-history-index="${h._idx}" data-exam-id="${escapeHtml(h.examId || '')}" data-exam-title="${escapeHtml(h.examTitle || '')}" data-q-id="${escapeHtml(rawQ.id || '')}" data-q-number="${escapeHtml(w.number)}" data-user-ans="${typeof userAnsRawIdx === 'number' ? userAnsRawIdx : ''}">
                              💬 Copiar dúvida
                            </button>
                          </div>`
                        : '';
                      return `
                        <li class="${qStarKey && !isStillPending ? 'is-resolved' : ''}">
                          <strong>Q${escapeHtml(w.number)}:</strong> ${escapeHtml(w.text)}${statusBadgeHtml}
                          ${userAnsLine}
                          ${ansLine}
                          ${historyWrongActions}
                        </li>
                      `;
                    })
                    .join('');
                  const wrongSummarySuffix = pendingWrongCount > 0
                    ? `${pendingWrongCount} pendente(s)`
                    : 'todos superados ✅';
                  const wrongDetailsHtml = wrongList.length > 0
                    ? `
                      <details class="history-wrong-details${pendingWrongCount === 0 ? ' is-all-resolved' : ''}">
                        <summary>Erros: ${wrongNums} (${wrongSummarySuffix})</summary>
                        <ul class="history-wrong-list">
                          ${wrongItemsHtml}
                        </ul>
                      </details>
                    `
                    : '';
                  const durationPart = typeof h.durationSeconds === 'number' && h.durationSeconds > 0
                    ? ` • ⏱️ ${formatDuration(h.durationSeconds)}`
                    : '';
                  const matchedExam = subj.exams.find((ex) => ex.id === h.examId) || subj.exams.find((ex) => ex.title === h.examTitle);
                  const practiceDraft = matchedExam
                    ? getExamDraftStatus(`${key}:practice-${matchedExam.id}`, matchedExam.questions)
                    : { hasDraft: false };
                  const retakeBtnLabel = practiceDraft.hasDraft
                    ? `📝 Continuar (${practiceDraft.answered}/${practiceDraft.total})`
                    : '🔁 Refazer';
                  const practiceErrBtnHtml = matchedExam && wrongList.length > 0 && wrongList.length < matchedExam.questions.length
                    ? `<button type="button" class="outline primary btn-xs" data-action="practice-history-errors" data-subject="${key}" data-history-index="${h._idx}" title="Treinar em modo livre apenas os ${wrongList.length} erro(s) desta prova">
                          🎯 Erros (${wrongList.length})
                        </button>`
                    : '';
                  return `
                  <li>
                    <div class="history-item-main">
                      <span>Dia ${escapeHtml(h.dayNumber || 1)} • ${escapeHtml(h.examTitle)}${durationPart}</span>
                      ${wrongDetailsHtml}
                    </div>
                    <div class="history-item-side">
                      <strong>${escapeHtml(h.score)}/10 ${h.passed ? '✅' : '⚠️'}</strong>
                      <div class="history-item-side-actions">
                        <button type="button" class="outline secondary btn-xs" data-action="review-history-exam" data-subject="${key}" data-history-index="${h._idx}">
                          🔍 Gabarito
                        </button>
                        ${practiceErrBtnHtml}
                        <button type="button" class="outline secondary btn-xs" data-action="retake-history-exam" data-subject="${key}" data-history-index="${h._idx}">
                          ${retakeBtnLabel}
                        </button>
                      </div>
                    </div>
                  </li>
                `;
                })
                .join('')}
            </ul>
          </details>
        `
        : '';

      const subjCompletedPool = completedPoolBySubj[key] || [];
      const subjPracticeDraftKey = `${key}:subject-practice`;
      const savedSubjPracticeOrder = Array.isArray(appState.examDraftOrders?.[subjPracticeDraftKey])
        ? appState.examDraftOrders[subjPracticeDraftKey].map((pKey) => completedPoolByKey.get(pKey)).filter(Boolean)
        : [];
      const subjPracticeDraft = savedSubjPracticeOrder.length > 0
        ? getExamDraftStatus(subjPracticeDraftKey, savedSubjPracticeOrder, (q, idx) => q._practiceKey || String(idx))
        : { hasDraft: false };

      const cardEl = document.createElement('article');
      cardEl.className = 'subject-card';
      cardEl.dataset.subject = key;

      cardEl.innerHTML = `
        <div>
          <header>
            <div class="subject-header-row">
              <h3>${escapeHtml(subj.title)}</h3>
              <span class="status-chip ${chipClass}">${escapeHtml(chipText)}</span>
            </div>
            <small class="subject-subtitle">${escapeHtml(subj.subtitle)}</small>
          </header>

          <div class="step-box">
            <div class="step-row">
              <span><strong>a) 30 Flashcards V/F</strong> (2 acertos cada)</span>
              <span><strong>${masteredCount}/${totalCards}</strong> ${vfUnlocked ? (vfDone ? '✅' : '✅ <small class="muted-text">(revisão extra)</small>') : ''}</span>
            </div>
            <progress value="${totalHits}" max="${totalCards * 2}"></progress>
            <div class="step-row">
              <span><strong>b) Provas no dia</strong> (meta ≥ 8/10)</span>
              <span><strong>${st.examsTodayCount}/3</strong> tentativas</span>
            </div>
            <div class="step-row">
              <span>Melhor nota de hoje:</span>
              <strong>${st.bestScoreToday !== null ? `${st.bestScoreToday} / 10` : '—'}</strong>
            </div>
            ${
              subjAvgScore !== null
                ? `<div class="step-row"><span>Média geral na frente:</span><strong>📈 ${subjAvgScore.toFixed(1).replace('.', ',')}/10 (${validScores.length} prova${validScores.length > 1 ? 's' : ''})</strong></div>`
                : ''
            }
            ${
              totalCardErrors > 0
                ? `<div class="step-row"><span>Erros acumulados V/F:</span><strong>${totalCardErrors}</strong></div>`
                : ''
            }
          </div>
          ${vfMapHtml}
          ${examMapHtml}
          ${attentionHtml}
          ${examPendingHtml}
          ${historyHtml}
        </div>

        <div class="subject-actions">
          <button type="button" class="${vfDone ? 'outline secondary' : 'primary'}" data-action="start-vf" data-subject="${key}"${vfDone ? ' data-needs-confirm="true"' : ''}>
            ${vfDone ? '🔄 Revisar 30 V/F Novamente' : st.vfCompletedToday ? `🔄 Continuar Revisão Extra (${masteredCount}/${totalCards})` : `🃏 Revisar Cartões V/F (${masteredCount}/${totalCards})`}
          </button>
          ${
            pendingVfErrorsCount > 0
              ? `<button type="button" class="outline secondary" data-action="start-vf-errors" data-subject="${key}">
                  🎯 Treinar Erros V/F (${pendingVfErrorsCount})
                </button>`
              : ''
          }
          <button type="button" class="${canTakeExam ? 'primary' : 'outline secondary'}" data-action="start-exam" data-subject="${key}" ${!canTakeExam ? 'disabled' : ''}>
            ${
              st.passedToday
                ? `🏆 Concluído Hoje (Nota ${st.bestScoreToday}/10)`
                : st.examsTodayCount >= 3
                ? '🔒 Limite de 3 Provas Hoje Atingido'
                : !vfUnlocked
                ? '🔒 Fazer Prova (Conclua os 30 V/F antes)'
                : hasNextDraft
                ? `📝 Continuar Prova ${nextExamNum} (${nextDraftAnswered}/${nextExamObj.questions.length}${nextDraftTimer > 0 ? ` • ⏱️ ${formatDuration(nextDraftTimer)}` : ''})`
                : `📝 Fazer Prova ${nextExamNum} (Tentativa ${st.examsTodayCount + 1}/3)`
            }
          </button>
          ${
            pendingExamErrorsCount > 0
              ? `<button type="button" class="outline secondary" data-action="start-exam-errors" data-subject="${key}">
                  ${errorDrillDraft.hasDraft ? `📝 Continuar Erros de Prova ${formatDraftButtonProgress(errorDrillDraft)}` : `🧠 Treinar Erros de Prova (${pendingExamErrorsCount})`}
                </button>`
              : ''
          }
          ${
            subjCompletedPool.length > 0
              ? `<button type="button" class="outline secondary" data-action="start-subject-practice" data-subject="${key}" title="Treino livre sem spoiler com até 10 questões das provas já realizadas nesta frente">
                  ${subjPracticeDraft.hasDraft ? `📝 Continuar Treino Livre ${formatDraftButtonProgress(subjPracticeDraft)}` : `🎲 Treino Livre (${Math.min(10, subjCompletedPool.length)} Q)`}
                </button>`
              : ''
          }
        </div>
      `;

      container.appendChild(cardEl);
      for (const acc of cardEl.querySelectorAll('details.exam-history-details[data-accordion-id]')) {
        if (openDashboardAccordions.has(acc.dataset.accordionId)) {
          acc.open = true;
        }
      }
    }
  }

  const dashRestartVfTimers = new WeakMap();

  document.getElementById('subject-cards-container').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const subjKey = btn.dataset.subject;

    if (action === 'start-vf') {
      if (btn.dataset.needsConfirm === 'true' && btn.dataset.confirmPending !== 'true') {
        const defaultLabel = btn.dataset.defaultLabel || btn.textContent;
        btn.dataset.defaultLabel = defaultLabel;
        btn.dataset.confirmPending = 'true';
        btn.textContent = '⚠️ Clique de novo p/ reiniciar 30 V/F';
        btn.classList.add('is-confirming');
        const prevTimer = dashRestartVfTimers.get(btn);
        if (prevTimer) clearTimeout(prevTimer);
        dashRestartVfTimers.set(btn, setTimeout(() => {
          btn.dataset.confirmPending = 'false';
          btn.textContent = defaultLabel;
          btn.classList.remove('is-confirming');
          dashRestartVfTimers.delete(btn);
        }, 4000));
        return;
      }
      const prevTimer = dashRestartVfTimers.get(btn);
      if (prevTimer) {
        clearTimeout(prevTimer);
        dashRestartVfTimers.delete(btn);
      }
      openFlashcards(subjKey, 'daily');
    } else if (action === 'start-vf-errors') {
      openFlashcards(subjKey, 'errors');
    } else if (action === 'start-exam') {
      openExam(subjKey);
    } else if (action === 'start-exam-errors') {
      openExamErrorDrill(subjKey);
    } else if (action === 'start-subject-practice') {
      openSubjectCompletedPractice(subjKey);
    } else if (action === 'toggle-vf-map-filter') {
      const nextActive = !vfMapOnlyPendingBySubj[subjKey];
      vfMapOnlyPendingBySubj[subjKey] = nextActive;
      btn.classList.toggle('is-active', nextActive);
      btn.setAttribute('aria-pressed', nextActive ? 'true' : 'false');
      const mapDetails = btn.closest('.exam-history-details');
      if (mapDetails) {
        for (const pill of mapDetails.querySelectorAll('.vf-map-pill')) {
          pill.classList.toggle('is-dimmed', nextActive && pill.dataset.pendingOrErr !== 'true');
        }
      }
    } else if (action === 'inspect-vf-card') {
      const subj = getSubjectsMap()[subjKey];
      const card = subj?.cards?.find((c) => c.id === btn.dataset.cardId);
      if (!subj || !card) return;
      openGlossaryWithFilter({
        source: 'cards',
        subject: subjKey,
        query: extractTopicSearchQuery(card.topic),
        highlightCardId: card.id,
      });
    } else if (action === 'inspect-exam-question') {
      const subj = getSubjectsMap()[subjKey];
      const st = appState.subjects[subjKey];
      const q = subj && st ? getPendingExamErrorQuestions(subj, st).find((item) => item._errorKey === btn.dataset.errorKey) : null;
      if (!subj || !q) return;
      openGlossaryWithFilter({
        source: 'cards',
        subject: subjKey,
        query: extractQuestionGlossaryQuery(q, subjKey),
      });
    } else if (action === 'review-history-exam') {
      openHistoryExamResult(subjKey, Number(btn.dataset.historyIndex));
    } else if (action === 'practice-history-errors') {
      openHistoryExamErrorsPractice(subjKey, Number(btn.dataset.historyIndex));
    } else if (action === 'retake-history-exam') {
      openHistoryExamPractice(subjKey, Number(btn.dataset.historyIndex));
    } else if (action === 'toggle-star-card') {
      const starKey = btn.dataset.starKey;
      const isStarred = toggleStarItem('cards', starKey);
      applyStarButtonVisual(btn, isStarred, false);
      syncVisibleStarButtons('cards', starKey, isStarred);
      renderGlobalDaySummary();
      showToast(isStarred ? '⭐ Cartão adicionado às favoritas!' : '☆ Cartão removido das favoritas.');
    } else if (action === 'toggle-star-question') {
      const starKey = btn.dataset.starKey;
      const isStarred = toggleStarItem('questions', starKey);
      applyStarButtonVisual(btn, isStarred, false);
      syncVisibleStarButtons('questions', starKey, isStarred);
      renderGlobalDaySummary();
      showToast(isStarred ? '⭐ Questão adicionada às favoritas!' : '☆ Questão removida das favoritas.');
    } else if (action === 'inspect-history-question') {
      const subj = getSubjectsMap()[subjKey];
      const q = subj ? findExamQuestion(subj, btn.dataset.examId, { id: btn.dataset.qId, number: Number(btn.dataset.qNumber) }) : null;
      if (!subj || !q) return;
      openGlossaryWithFilter({
        source: 'cards',
        subject: subjKey,
        query: extractQuestionGlossaryQuery(q, subjKey),
      });
    } else if (action === 'copy-history-doubt') {
      const subj = getSubjectsMap()[subjKey];
      const rawQ = subj ? findExamQuestion(subj, btn.dataset.examId, { id: btn.dataset.qId, number: Number(btn.dataset.qNumber) }) : null;
      if (!subj || !rawQ) return;
      const matchedExam = subj.exams.find((ex) => ex.id === btn.dataset.examId) || subj.exams.find((ex) => ex.title === btn.dataset.examTitle);
      const qIdx = Math.max(0, (Number(btn.dataset.qNumber) || 1) - 1);
      const histIdx = btn.dataset.historyIndex !== undefined && btn.dataset.historyIndex !== ''
        ? Number(btn.dataset.historyIndex)
        : NaN;
      const histEntry = !Number.isNaN(histIdx) ? appState.subjects?.[subjKey]?.examHistory?.[histIdx] : null;
      const qOrder = Array.isArray(histEntry?.optionOrders) ? histEntry.optionOrders[qIdx] : null;
      const q = applyQuestionOptionOrder(rawQ, qOrder);
      const histMarkedIdx = Array.isArray(histEntry?.userAnswers) ? histEntry.userAnswers[qIdx] : null;
      const fallbackRawAns = btn.dataset.userAns !== '' ? Number(btn.dataset.userAns) : null;
      const userAns = typeof histMarkedIdx === 'number' && !Number.isNaN(histMarkedIdx) && q.options?.[histMarkedIdx] !== undefined
        ? histMarkedIdx
        : (typeof fallbackRawAns === 'number' && !Number.isNaN(fallbackRawAns)
          ? (Array.isArray(q._optOrder) ? q._optOrder.indexOf(fallbackRawAns) : fallbackRawAns)
          : null);
      const hasUserAns = typeof userAns === 'number' && userAns >= 0 && q.options?.[userAns] !== undefined;
      const text = buildSingleQuestionWhatsAppText({
        subj,
        examObj: matchedExam || { title: btn.dataset.examTitle || 'Histórico de Prova' },
        q,
        idx: qIdx,
        userAns: hasUserAns ? userAns : null,
        hasUserAnswers: hasUserAns,
      });
      const copied = await copyTextToClipboard(text);
      showToast(copied ? '💬 Questão copiada para tirar dúvida no WhatsApp!' : '⚠️ Não foi possível copiar automaticamente.');
    } else if (action === 'copy-vf-doubt') {
      const subj = getSubjectsMap()[subjKey];
      const card = subj?.cards?.find((c) => c.id === btn.dataset.cardId);
      if (!subj || !card) return;
      const text = buildSingleVfCardWhatsAppText({
        cardObj: { ...card, _subjKey: subjKey, _subjTitle: subj.title },
        includeUserChoice: false,
      });
      const copied = await copyTextToClipboard(text);
      showToast(copied ? '💬 Cartão V/F copiado para tirar dúvida no WhatsApp!' : '⚠️ Não foi possível copiar automaticamente.');
    } else if (action === 'copy-exam-doubt') {
      const subj = getSubjectsMap()[subjKey];
      const st = appState.subjects[subjKey];
      const q = subj && st ? getPendingExamErrorQuestions(subj, st).find((item) => item._errorKey === btn.dataset.errorKey) : null;
      if (!subj || !q) return;
      const text = buildSingleQuestionWhatsAppText({
        subj,
        examObj: { title: q._sourceExamTitle || 'Pendência de Prova' },
        q,
        idx: Math.max(0, (Number(q._sourceNumber) || 1) - 1),
        userAns: null,
        hasUserAnswers: false,
      });
      const copied = await copyTextToClipboard(text);
      showToast(copied ? '💬 Questão copiada para tirar dúvida no WhatsApp!' : '⚠️ Não foi possível copiar automaticamente.');
    }
  });

  // ==========================================================================
  // FLASHCARDS V/F & NATIVE SCROLL-SNAP SWIPE (swipe-to-remove pattern)
  // ==========================================================================
  const needsScrollWorkaround = typeof CSS !== 'undefined' && !CSS.supports('scroll-initial-target', 'nearest');
  const swipeObservers = new WeakMap();

  const trackResizeObserver = needsScrollWorkaround
    ? new ResizeObserver((entries) => {
        for (const entry of entries) {
          entry.target.scrollLeft = entry.target.clientWidth;
        }
      })
    : null;

  const viewportObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const item = entry.target;
      if (entry.isIntersecting) {
        const handle = swipeObservers.get(item) ?? setupSwipeItem(item);
        handle.observer.observe(handle.content);
      } else {
        const handle = swipeObservers.get(item);
        if (handle) handle.observer.unobserve(handle.content);
      }
    }
  });

  function setupSwipeItem(item) {
    const track = item.querySelector('.SwipeableList-track');
    const content = track.querySelector('.SwipeableList-content');

    item.classList.add('is-initialized');

    if (needsScrollWorkaround) {
      track.scrollLeft = track.clientWidth;
      trackResizeObserver.observe(track);
    }

    const activateThreshold = 0.82;
    const commitThreshold = 0.25;

    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      const ratio = entry.intersectionRatio;

      // Positive offset means user pulled card RIGHT (revealing left green spacer = VERDADEIRO)
      // Negative offset means user pulled card LEFT (revealing right red spacer = FALSO)
      const direction = (entry.boundingClientRect.x - entry.rootBounds.x) > 0
        ? 'left'
        : 'right';

      if (ratio < commitThreshold) {
        commit(direction, entry);
        return;
      }

      item.classList.toggle('is-activating', ratio < activateThreshold);

      if (entry.boundingClientRect.x !== entry.rootBounds.x) {
        item.dataset.swipeDirection = direction;
      }
    }, {
      root: track,
      threshold: [commitThreshold, activateThreshold],
    });

    function commit(direction, entry) {
      if (item.classList.contains('is-removing')) return;
      viewportObserver.unobserve(item);
      if (needsScrollWorkaround) trackResizeObserver.unobserve(track);
      observer.disconnect();
      // direction === 'left' means left spacer revealed (user swiped RIGHT -> VERDADEIRO)
      // direction === 'right' means right spacer revealed (user swiped LEFT -> FALSO)
      const userAnswer = direction === 'left';
      animateAndAnswerCard(item, content, direction, entry, userAnswer);
    }

    const handle = { observer, content, track, commit };
    swipeObservers.set(item, handle);
    return handle;
  }

  async function animateAndAnswerCard(item, content, direction, entry, userAnswer) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const opts = { duration: reduce ? 120 : 240, easing: 'ease', fill: 'forwards' };

    const rect = entry.boundingClientRect;
    const x = rect.x - entry.rootBounds.x;
    const translate = direction === 'left'
      ? rect.width - x
      : -(x + rect.width);

    item.classList.add('is-removing');
    item.animate([{ height: `${rect.height}px` }, { height: '0px' }], opts);
    if (!reduce) {
      content.animate([{ translate: `${translate}px` }], opts);
    }
    await Promise.allSettled(
      item.getAnimations({ subtree: true }).map((a) => a.finished)
    );

    if (globalThis.GestureEvent) {
      item.inert = true;
      setTimeout(() => item.remove(), 5000);
    } else {
      item.remove();
    }

    handleFlashcardAnswer(userAnswer);
  }

  // Set up list delegation and MutationObserver once
  const vfSwipeList = document.getElementById('vf-swipe-list');
  if (vfSwipeList) {
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE && node.matches('.SwipeableList-item')) {
            viewportObserver.observe(node);
          }
        }
      }
    }).observe(vfSwipeList, { childList: true });

    vfSwipeList.addEventListener('click', (event) => {
      const starBtn = event.target.closest('.btn-star-vf-card');
      if (starBtn) {
        const starKey = starBtn.dataset.starKey;
        const isStarred = toggleStarItem('cards', starKey);
        syncVisibleStarButtons('cards', starKey, isStarred);
        showToast(isStarred ? '⭐ Cartão adicionado às favoritas!' : '☆ Cartão removido das favoritas.');
        return;
      }
      const button = event.target.closest('.SwipeableList-action');
      const item = button?.closest('.SwipeableList-item');
      if (!item) return;
      const handle = swipeObservers.get(item) ?? setupSwipeItem(item);
      handle.commit(button.dataset.direction, {
        boundingClientRect: handle.content.getBoundingClientRect(),
        rootBounds: handle.track.getBoundingClientRect(),
      });
    });
  }

  function getVfCardSubjectKey(cardObj) {
    return cardObj?._subjKey || activeSubjectKey;
  }

  function getVfRuntime() {
    const subj = getSubjectsMap()[activeSubjectKey] || { title: 'Revisão Mista', cards: [] };
    const st = appState.subjects[activeSubjectKey] || null;
    const isIsolated = (vfSession.mode === 'errors' || vfSession.mode === 'mixed-errors' || vfSession.mode === 'custom')
      && Array.isArray(vfSession.cards)
      && vfSession.cards.length > 0;
    if (isIsolated) {
      return {
        subj,
        st,
        isErrorMode: vfSession.mode === 'errors' || vfSession.mode === 'mixed-errors',
        isMixedErrorMode: vfSession.mode === 'mixed-errors',
        isCustomMode: vfSession.mode === 'custom',
        isIsolatedMode: true,
        cards: vfSession.cards,
        queue: vfSession.queue,
        setQueue: (q) => { vfSession.queue = q; },
        boxes: vfSession.boxes,
      };
    }
    return {
      subj,
      st,
      isErrorMode: false,
      isMixedErrorMode: false,
      isCustomMode: false,
      isIsolatedMode: false,
      cards: subj.cards,
      queue: st.vfQueue || [],
      setQueue: (q) => { st.vfQueue = q; },
      boxes: st.cardBoxes,
    };
  }

  function openCustomVfPractice(cardsList, title = 'Treino Personalizado — Glossário', modeText = null, options = {}) {
    if (!Array.isArray(cardsList) || cardsList.length === 0) {
      showToast('Selecione pelo menos 1 cartão V/F no glossário para treinar!');
      return;
    }

    const { customKind = null, customHeading = null } = options;
    persistAndCloseActiveExam();
    activeSubjectKey = 'mixed';
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    vfSessionStats = createEmptyVfSessionStats();
    vfSession = {
      mode: 'custom',
      cards: cardsList,
      queue: cardsList.map((c) => c.id),
      boxes: Object.fromEntries(cardsList.map((c) => [c.id, 0])),
      customKind,
      customHeading,
    };

    document.getElementById('vf-subject-title').textContent = title;
    const modeLabel = document.getElementById('vf-mode-label');
    if (modeLabel) {
      modeLabel.textContent = modeText || `🔍 Foco em ${cardsList.length} card(s) selecionado(s) no glossário • Progresso diário preservado`;
      modeLabel.hidden = false;
    }
    document.getElementById('vf-feedback-box').hidden = true;
    showView('view-flashcards');
    renderCurrentFlashcard();
  }

  function openMixedVfChallenge() {
    const subjects = getSubjectsMap();
    const subjectBuckets = [];
    let totalPool = 0;

    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st || !Array.isArray(subj.cards) || subj.cards.length === 0) continue;

      const items = subj.cards.map((c) => {
        const totalErr = st.cardErrorsTotal?.[c.id] || 0;
        const isPendingErr = totalErr > 0 && !(st.resolvedVfErrors && st.resolvedVfErrors[c.id]);
        const boxVal = st.cardBoxes?.[c.id] || 0;
        const isStarred = isStarredItem('cards', c.id);
        const priority = (isPendingErr ? 100 : 0) + (boxVal < 2 ? (2 - boxVal) * 20 : 0) + (isStarred ? 12 : 0) + Math.min(totalErr, 8) * 4;
        return {
          ...c,
          _subjKey: key,
          _subjTitle: subj.title,
          _priority: priority,
        };
      });

      shuffleArrayInPlace(items);
      items.sort((a, b) => b._priority - a._priority);
      totalPool += items.length;
      subjectBuckets.push(items);
    }

    if (totalPool === 0) {
      showToast('Nenhum cartão V/F disponível.');
      return;
    }

    const targetCount = Math.min(15, totalPool);
    const selected = [];
    const usedIds = new Set();
    let roundAdded = true;
    while (selected.length < targetCount && roundAdded) {
      roundAdded = false;
      for (const bucket of subjectBuckets) {
        if (selected.length >= targetCount) break;
        while (bucket.length > 0) {
          const candidate = bucket.shift();
          if (!usedIds.has(candidate.id)) {
            usedIds.add(candidate.id);
            const clean = { ...candidate };
            delete clean._priority;
            selected.push(clean);
            roundAdded = true;
            break;
          }
        }
      }
    }

    shuffleArrayInPlace(selected);
    openCustomVfPractice(
      selected,
      '🃏 Desafio Misto V/F',
      `🌐 ${selected.length} cartões equilibrados das 3 frentes (priorizando pendências e erros) • Progresso diário preservado`,
      {
        customKind: 'mixed-vf-challenge',
        customHeading: '🃏 Desafio Misto V/F concluído!',
      }
    );
  }

  function openStarredVfPractice() {
    const starredCards = collectStarredCards();
    if (starredCards.length === 0) {
      showToast('Você ainda não marcou nenhum cartão V/F com ⭐.');
      return;
    }
    openCustomVfPractice(
      starredCards,
      '⭐ Favoritas V/F',
      `⭐ Treinando ${starredCards.length} cartão(ões) favoritado(s) • Progresso diário preservado`,
      {
        customKind: 'starred-vf',
        customHeading: '⭐ Favoritas V/F concluídas!',
      }
    );
  }

  function openMixedVfErrorDrill() {
    const subjects = getSubjectsMap();
    const mixedCards = [];
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;
      for (const c of getPendingVfErrorCards(subj, st)) {
        mixedCards.push({ ...c, _subjKey: key, _subjTitle: subj.title });
      }
    }

    if (mixedCards.length === 0) {
      showToast('🎉 Não há erros V/F pendentes nas 3 frentes!');
      return;
    }

    mixedCards.sort((a, b) => {
      const errA = appState.subjects[a._subjKey]?.cardErrorsTotal[a.id] || 0;
      const errB = appState.subjects[b._subjKey]?.cardErrorsTotal[b.id] || 0;
      return errB - errA;
    });

    persistAndCloseActiveExam();
    activeSubjectKey = 'mixed';
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    vfSessionStats = createEmptyVfSessionStats();
    vfSession = {
      mode: 'mixed-errors',
      cards: mixedCards,
      queue: mixedCards.map((c) => c.id),
      boxes: Object.fromEntries(mixedCards.map((c) => [c.id, 0])),
    };

    document.getElementById('vf-subject-title').textContent = 'Revisão Mista — Erros V/F';
    const modeLabel = document.getElementById('vf-mode-label');
    if (modeLabel) {
      modeLabel.textContent = `🌐 Foco em ${mixedCards.length} card(s) pendente(s) nas 3 frentes • Progresso diário preservado`;
      modeLabel.hidden = false;
    }
    document.getElementById('vf-feedback-box').hidden = true;
    showView('view-flashcards');
    renderCurrentFlashcard();
  }

  function openFlashcards(subjKey, mode = 'daily') {
    persistAndCloseActiveExam();
    activeSubjectKey = subjKey;
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    vfSessionStats = createEmptyVfSessionStats();
    const subj = getSubjectsMap()[subjKey];
    const st = appState.subjects[subjKey];
    const modeLabel = document.getElementById('vf-mode-label');

    if (mode === 'errors') {
      const errorCards = getPendingVfErrorCards(subj, st);

      if (errorCards.length > 0) {
        vfSession = {
          mode: 'errors',
          cards: errorCards,
          queue: errorCards.map((c) => c.id),
          boxes: Object.fromEntries(errorCards.map((c) => [c.id, 0])),
        };
        document.getElementById('vf-subject-title').textContent = `${subj.title} — Treino de Erros`;
        if (modeLabel) {
          modeLabel.textContent = `🎯 Foco em ${errorCards.length} card(s) pendente(s) • Progresso diário preservado`;
          modeLabel.hidden = false;
        }
        document.getElementById('vf-feedback-box').hidden = true;
        showView('view-flashcards');
        renderCurrentFlashcard();
        return;
      }
      showToast('🎉 Não há erros V/F pendentes nesta frente!');
      return;
    }

    vfSession = { mode: 'daily', cards: null, queue: [], boxes: {} };

    // If all 30 are already mastered and she clicked "Revisar Novamente", reset boxes to 0 for a fresh practice
    const allMastered = subj.cards.every((c) => (st.cardBoxes[c.id] || 0) >= 2);
    if (allMastered) {
      st.vfCompletedToday = true;
      for (const c of subj.cards) {
        st.cardBoxes[c.id] = 0;
      }
      rebuildQueueFromBoxes(st, subj);
      // Keep daily unlock active once 30/30 was already completed today
      st.vfCompletedToday = true;
      saveState();
    } else if (!st.vfQueue || st.vfQueue.length === 0) {
      rebuildQueueFromBoxes(st, subj);
      saveState();
    }

    document.getElementById('vf-subject-title').textContent = `${subj.title} — 30 V/F`;
    if (modeLabel) {
      if (st.vfCompletedToday && !subj.cards.every((c) => (st.cardBoxes[c.id] || 0) >= 2)) {
        modeLabel.textContent = '🔄 Revisão extra • Provas do dia continuam liberadas';
        modeLabel.hidden = false;
      } else {
        modeLabel.textContent = '';
        modeLabel.hidden = true;
      }
    }
    document.getElementById('vf-feedback-box').hidden = true;
    showView('view-flashcards');
    renderCurrentFlashcard();
  }

  function updateLeitnerCounters() {
    const { cards, queue, boxes } = getVfRuntime();
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let totalPoints = 0;

    for (const c of cards) {
      const box = boxes[c.id] || 0;
      if (box === 0) b0++;
      else if (box === 1) b1++;
      else b2++;
      totalPoints += Math.min(2, box);
    }

    document.getElementById('count-box-0').textContent = b0;
    document.getElementById('count-box-1').textContent = b1;
    document.getElementById('count-box-2').textContent = b2;
    document.getElementById('vf-counter-badge').textContent = `${b2} / ${cards.length} dominados`;
    const queueBadge = document.getElementById('vf-queue-badge');
    if (queueBadge) {
      const qLen = queue.filter((id) => (boxes[id] || 0) < 2).length;
      queueBadge.textContent = `Fila: ${qLen}`;
    }
    const streakBadge = document.getElementById('vf-streak-badge');
    if (streakBadge) {
      const streak = vfSessionStats.currentStreak || 0;
      streakBadge.hidden = streak < 2;
      if (streak >= 2) {
        streakBadge.textContent = `🔥 ${streak} seguidos`;
      }
    }

    const prog = document.getElementById('vf-progress-bar');
    prog.max = cards.length * 2;
    prog.value = totalPoints;
  }

  function pulseLeitnerBox(boxNum) {
    const boxEl = document.querySelector(`.leitner-box.box-${boxNum}`);
    if (!boxEl) return;
    boxEl.classList.remove('is-pulse');
    void boxEl.offsetWidth;
    boxEl.classList.add('is-pulse');
  }

  function renderCurrentFlashcard() {
    clearVfAutoAdvanceTimer();
    updateLeitnerCounters();
    updateVfAutoAdvanceButton();
    const { subj, st, isErrorMode, isMixedErrorMode, isCustomMode, isIsolatedMode, cards, queue, setQueue, boxes } = getVfRuntime();
    const listEl = document.getElementById('vf-swipe-list');
    const feedbackBox = document.getElementById('vf-feedback-box');
    const swipeHint = document.getElementById('vf-swipe-hint');
    const keyboardHint = document.getElementById('vf-keyboard-hint');

    listEl.innerHTML = '';
    feedbackBox.hidden = true;

    // Filter queue to ensure only cards with box < 2 remain
    const filteredQueue = queue.filter((id) => (boxes[id] || 0) < 2);
    setQueue(filteredQueue);

    const skipBtn = document.getElementById('btn-skip-vf');
    if (skipBtn) {
      skipBtn.disabled = filteredQueue.length <= 1;
    }
    const shuffleBtn = document.getElementById('btn-shuffle-vf');
    if (shuffleBtn) {
      shuffleBtn.disabled = filteredQueue.length <= 1;
    }
    const undoBtn = document.getElementById('btn-undo-vf');
    if (undoBtn) {
      undoBtn.hidden = true;
    }

    if (filteredQueue.length === 0) {
      if (swipeHint) swipeHint.hidden = true;
      if (keyboardHint) keyboardHint.hidden = true;
      if (!isIsolatedMode && st) {
        st.vfCompletedToday = true;
        saveState();
      }

      const canTakeExamNow = !isIsolatedMode && st && st.vfCompletedToday && !st.passedToday && st.examsTodayCount < 3;
      const pendingVfErrorsCount = !isMixedErrorMode && !isCustomMode && st ? getPendingVfErrorCards(subj, st).length : 0;

      const accPct = vfSessionStats.answered > 0
        ? Math.round((vfSessionStats.correct / vfSessionStats.answered) * 100)
        : null;
      const topicsHtml = vfSessionStats.wrongTopics.length > 0
        ? `<p class="vf-session-topics"><strong>⚠️ Precisaram de reforço nesta sessão:</strong> ${vfSessionStats.wrongTopics.map((t) => escapeHtml(t.topic)).join(' • ')}</p>`
        : '';
      const streakHtml = vfSessionStats.bestStreak >= 2
        ? `<span>🔥 Melhor sequência: ${vfSessionStats.bestStreak}</span>`
        : '';
      const sessionDurationSecs = vfSessionStats.startedAt
        ? Math.max(1, Math.round((Date.now() - vfSessionStats.startedAt) / 1000))
        : null;
      const durationHtml = sessionDurationSecs
        ? `<span>⏱️ ${formatDuration(sessionDurationSecs)}</span>`
        : '';
      const sessionSummaryHtml = vfSessionStats.answered > 0
        ? `<div class="vf-session-summary">
            <div class="vf-session-summary-metrics">
              <span>🎯 Precisão: ${accPct}%</span>
              <span>✅ ${vfSessionStats.correct} acerto(s)</span>
              <span>❌ ${vfSessionStats.wrong} erro(s)</span>
              ${durationHtml}
              ${streakHtml}
            </div>
            ${topicsHtml}
          </div>`
        : '';

      const sessionWrongCards = cards
        .filter((c) => vfSessionStats.wrongCardIds.has(c.id))
        .map((c) => (c._subjKey ? c : { ...c, _subjKey: activeSubjectKey, _subjTitle: subj.title }));
      const sessionWrongBtnHtml = sessionWrongCards.length > 0
        ? `<button type="button" class="outline primary" id="btn-go-to-session-errors-now">🎯 Reforçar ${sessionWrongCards.length} erro(s) desta sessão</button>
           <button type="button" class="outline secondary" id="btn-copy-vf-session-errors">💬 Copiar ${sessionWrongCards.length} erro(s) p/ dúvida</button>`
        : '';

      const doneLi = document.createElement('li');
      if (isCustomMode) {
        const isMixedChallenge = vfSession.customKind === 'mixed-vf-challenge';
        const customHeading = vfSession.customHeading || '🔍 Treino pelo Glossário concluído!';
        const newChallengeBtnHtml = isMixedChallenge
          ? '<button type="button" class="primary" id="btn-new-mixed-vf-challenge">🃏 Sortear novo Desafio Misto V/F</button>'
          : '';
        doneLi.innerHTML = `
          <article style="text-align:center; padding: 2rem 1.25rem; border-top: 5px solid var(--vf-true-color);">
            <h2>${escapeHtml(customHeading)}</h2>
            <p>Você dominou todos os <strong>${cards.length} cartões selecionados</strong>.</p>
            ${sessionSummaryHtml}
            <p class="muted-text" style="margin-bottom: 1.25rem;">Seu progresso diário no painel foi preservado intacto.</p>
            <div class="grid">
              ${newChallengeBtnHtml}
              ${sessionWrongBtnHtml}
              <button type="button" class="outline secondary" id="btn-done-back-dash">← Voltar ao Painel</button>
            </div>
          </article>
        `;
      } else if (isErrorMode) {
        doneLi.innerHTML = `
          <article style="text-align:center; padding: 2rem 1.25rem; border-top: 5px solid var(--vf-true-color);">
            <h2>🎯 ${isMixedErrorMode ? 'Revisão mista de erros concluída!' : 'Treino de erros concluído!'}</h2>
            <p>Você dominou e deu baixa em todos os <strong>${cards.length} cartões pendentes ${isMixedErrorMode ? 'das 3 frentes' : `de ${escapeHtml(subj.title)}`}</strong>.</p>
            ${sessionSummaryHtml}
            <p class="muted-text" style="margin-bottom: 1.25rem;">Seu progresso principal no painel foi mantido intacto e esses erros saíram da lista de pendências.</p>
            <div class="grid">
              ${
                canTakeExamNow
                  ? '<button type="button" class="primary" id="btn-go-to-exam-now">📝 Ir para a Prova Agora</button>'
                  : ''
              }
              ${sessionWrongBtnHtml}
              <button type="button" class="outline secondary" id="btn-done-back-dash">← Voltar ao Painel</button>
            </div>
          </article>
        `;
      } else {
        doneLi.innerHTML = `
          <article style="text-align:center; padding: 2rem 1.25rem; border-top: 5px solid var(--vf-true-color);">
            <h2>🎉 Parabéns, Pantoja!</h2>
            <p>Você dominou todos os <strong>30 cartões V/F de ${escapeHtml(subj.title)}</strong> (revisão completa concluída)!</p>
            ${sessionSummaryHtml}
            <p class="muted-text" style="margin-bottom: 1.25rem;">Agora as provas de ${escapeHtml(subj.title)} estão liberadas.</p>
            <div class="grid">
              ${
                canTakeExamNow
                  ? '<button type="button" class="primary" id="btn-go-to-exam-now">📝 Ir para a Prova Agora</button>'
                  : ''
              }
              ${
                pendingVfErrorsCount > 0
                  ? `<button type="button" class="outline secondary" id="btn-go-to-errors-now">🎯 Treinar Erros V/F (${pendingVfErrorsCount})</button>`
                  : ''
              }
              ${sessionWrongBtnHtml}
              <button type="button" class="outline secondary" id="btn-done-back-dash">← Voltar ao Painel</button>
            </div>
          </article>
        `;
      }
      listEl.appendChild(doneLi);

      document.getElementById('btn-go-to-exam-now')?.addEventListener('click', () => {
        openExam(activeSubjectKey);
      });
      document.getElementById('btn-go-to-errors-now')?.addEventListener('click', () => {
        openFlashcards(activeSubjectKey, 'errors');
      });
      document.getElementById('btn-go-to-session-errors-now')?.addEventListener('click', () => {
        openCustomVfPractice(
          sessionWrongCards,
          '🎯 Reforço da Sessão V/F',
          `🎯 Praticando os ${sessionWrongCards.length} cartão(ões) com erro na sessão anterior • Progresso diário preservado`,
          {
            customKind: 'session-vf-errors',
            customHeading: '🎯 Reforço da Sessão V/F concluído!',
          }
        );
      });
      document.getElementById('btn-copy-vf-session-errors')?.addEventListener('click', async () => {
        const text = sessionWrongCards
          .map((cardObj) => buildSingleVfCardWhatsAppText({ cardObj, includeUserChoice: false }))
          .join('\n\n');
        const copied = await copyTextToClipboard(text);
        showToast(copied ? '💬 Erros da sessão copiados para tirar dúvida no WhatsApp!' : '⚠️ Não foi possível copiar automaticamente.');
      });
      document.getElementById('btn-new-mixed-vf-challenge')?.addEventListener('click', () => {
        openMixedVfChallenge();
      });
      document.getElementById('btn-done-back-dash')?.addEventListener('click', () => {
        clearVfSessionState();
        renderDashboard();
        showView('view-dashboard');
      });
      if (!document.querySelector('dialog[open]')) {
        const primaryDoneBtn = doneLi.querySelector(
          '#btn-go-to-exam-now, #btn-new-mixed-vf-challenge, #btn-go-to-errors-now, #btn-go-to-session-errors-now, #btn-done-back-dash'
        );
        primaryDoneBtn?.focus({ preventScroll: true });
      }
      return;
    }

    if (swipeHint) swipeHint.hidden = false;
    if (keyboardHint) keyboardHint.hidden = false;

    const currentCardId = filteredQueue[0];
    const cardObj = cards.find((c) => c.id === currentCardId) || subj.cards.find((c) => c.id === currentCardId);
    const cardSt = appState.subjects[getVfCardSubjectKey(cardObj)] || st;
    const currentBox = boxes[currentCardId] || 0;
    const totalErrs = cardSt?.cardErrorsTotal[currentCardId] || 0;
    const topicLabel = (isMixedErrorMode || isCustomMode) && cardObj._subjTitle
      ? `${cardObj._subjTitle} • ${cardObj.topic}`
      : cardObj.topic;
    const flagBadge = totalErrs > 0
      ? `<span class="card-flag-tag">⚠️ Reforço (${totalErrs}x)</span>`
      : cardObj.fastTrack
      ? '<span class="card-flag-tag is-fast">⚡ Fast-track</span>'
      : '';
    const isCardStarred = isStarredItem('cards', cardObj.id);

    const li = document.createElement('li');
    li.className = 'SwipeableList-item';
    li.id = `card-item-${cardObj.id}`;

    li.innerHTML = `
      <div class="SwipeableList-track">
        <div class="SwipeableList-content">
          <div>
            <div class="card-meta-top">
              <span class="card-topic-tag">${escapeHtml(topicLabel)}</span>
              <div class="card-badge-group">
                <button type="button" class="outline secondary btn-xs btn-star-toggle btn-star-vf-card${isCardStarred ? ' is-starred' : ''}" data-star-key="${escapeHtml(cardObj.id)}" aria-pressed="${isCardStarred ? 'true' : 'false'}" title="Marcar ou desmarcar como favorita/dúvida (atalho B)">${isCardStarred ? '⭐' : '☆'}</button>
                ${flagBadge}
                <span class="card-box-tag">Caixa ${currentBox} (${currentBox}/2 acertos)</span>
              </div>
            </div>
            <p class="card-statement-text SwipeableList-label">${escapeHtml(cardObj.statement)}</p>
          </div>

          <div class="vf-button-pair">
            <button type="button" class="SwipeableList-action btn-vf-false" data-direction="right">
              👈 FALSO <span class="visually-hidden">${escapeHtml(cardObj.statement)}</span>
            </button>
            <button type="button" class="SwipeableList-action btn-vf-true" data-direction="left">
              VERDADEIRO 👉 <span class="visually-hidden">${escapeHtml(cardObj.statement)}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    listEl.appendChild(li);
  }

  function handleFlashcardAnswer(userAnswerBoolean) {
    if (document.getElementById('view-flashcards')?.hidden) return;
    const { subj, st, isErrorMode, isCustomMode, isIsolatedMode, cards, queue, boxes } = getVfRuntime();
    if (!queue || queue.length === 0) return;

    const queueSnapshot = [...queue];
    const currentCardId = queue.shift();
    const cardObj = cards.find((c) => c.id === currentCardId) || subj.cards.find((c) => c.id === currentCardId);
    if (!cardObj) return;
    const cardSubjKey = getVfCardSubjectKey(cardObj);
    const cardSt = appState.subjects[cardSubjKey] || st;
    if (!cardSt) return;

    lastVfUndoSnapshot = {
      sessionSubjectKey: activeSubjectKey,
      sessionMode: vfSession.mode,
      subjKey: cardSubjKey,
      isErrorMode,
      isIsolatedMode,
      cardId: currentCardId,
      queue: queueSnapshot,
      boxValue: boxes[currentCardId] || 0,
      errToday: cardSt.cardErrorsToday[currentCardId] || 0,
      errTotal: cardSt.cardErrorsTotal[currentCardId] || 0,
      vfCompletedToday: Boolean(cardSt.vfCompletedToday),
      wasResolvedVf: Boolean(cardSt.resolvedVfErrors && cardSt.resolvedVfErrors[currentCardId]),
      statsSnapshot: {
        startedAt: vfSessionStats.startedAt,
        answered: vfSessionStats.answered,
        correct: vfSessionStats.correct,
        wrong: vfSessionStats.wrong,
        currentStreak: vfSessionStats.currentStreak,
        bestStreak: vfSessionStats.bestStreak,
        wrongCardIds: Array.from(vfSessionStats.wrongCardIds),
        wrongTopics: [...vfSessionStats.wrongTopics],
      },
    };

    const isCorrect = Boolean(userAnswerBoolean) === Boolean(cardObj.answer);
    const liveStatus = document.getElementById('vf-live-status');

    vfSessionStats.answered += 1;
    if (isCorrect) {
      vfSessionStats.correct += 1;
      vfSessionStats.currentStreak += 1;
      vfSessionStats.bestStreak = Math.max(vfSessionStats.bestStreak, vfSessionStats.currentStreak);
      const prevBox = boxes[currentCardId] || 0;
      const nextBox = prevBox + 1;
      boxes[currentCardId] = nextBox;

      if (nextBox < 2) {
        // Still needs 1 more hit: place it in the second half of the queue so it doesn't repeat immediately
        const insertAt = Math.max(1, Math.floor(queue.length * 0.6));
        queue.splice(insertAt, 0, currentCardId);
      } else if (isErrorMode || ((cardSt.cardErrorsTotal?.[currentCardId] || 0) > 0 && (isCustomMode || (cardSt.cardErrorsToday?.[currentCardId] || 0) === 0))) {
        if (!cardSt.resolvedVfErrors || typeof cardSt.resolvedVfErrors !== 'object') {
          cardSt.resolvedVfErrors = {};
        }
        cardSt.resolvedVfErrors[currentCardId] = true;
      }

      const remaining = queue.filter((id) => (boxes[id] || 0) < 2);
      const queueEmpty = remaining.length === 0;
      if (queueEmpty && !isIsolatedMode) {
        cardSt.vfCompletedToday = true;
      }

      if (liveStatus) {
        liveStatus.textContent = nextBox >= 2
          ? 'Acertou! Cartão dominado na Caixa 2.'
          : 'Acertou! Cartão subiu para a Caixa 1.';
      }

      if (!isIsolatedMode || ((isErrorMode || isCustomMode) && nextBox >= 2)) {
        saveState();
      }
      updateLeitnerCounters();
      pulseLeitnerBox(Math.min(2, nextBox));
      showCardFeedback(cardObj, userAnswerBoolean, true, nextBox, queueEmpty);
    } else {
      // Wrong answer: resets to Box 0 and goes to middle/back of queue
      vfSessionStats.wrong += 1;
      vfSessionStats.currentStreak = 0;
      if (!vfSessionStats.wrongCardIds.has(currentCardId)) {
        vfSessionStats.wrongCardIds.add(currentCardId);
        const topicLabel = cardObj._subjTitle ? `${cardObj._subjTitle} • ${cardObj.topic}` : cardObj.topic;
        vfSessionStats.wrongTopics.push({ id: currentCardId, topic: topicLabel });
      }
      boxes[currentCardId] = 0;
      cardSt.cardErrorsToday[currentCardId] = (cardSt.cardErrorsToday[currentCardId] || 0) + 1;
      cardSt.cardErrorsTotal[currentCardId] = (cardSt.cardErrorsTotal[currentCardId] || 0) + 1;
      if (cardSt.resolvedVfErrors && cardSt.resolvedVfErrors[currentCardId]) {
        delete cardSt.resolvedVfErrors[currentCardId];
      }

      const insertAt = Math.max(1, Math.min(4, queue.length));
      queue.splice(insertAt, 0, currentCardId);

      if (liveStatus) {
        liveStatus.textContent = 'Errou! Cartão voltou para a Caixa 0.';
      }

      saveState();
      updateLeitnerCounters();
      pulseLeitnerBox(0);
      showCardFeedback(cardObj, userAnswerBoolean, false, 0, false);
    }
  }

  function showCardFeedback(cardObj, userAnswerBoolean, isCorrect, nextBox, queueEmpty) {
    clearVfAutoAdvanceTimer();
    if (document.getElementById('view-flashcards')?.hidden) return;
    const swipeHint = document.getElementById('vf-swipe-hint');
    const keyboardHint = document.getElementById('vf-keyboard-hint');
    if (swipeHint) swipeHint.hidden = true;
    if (keyboardHint) keyboardHint.hidden = true;

    const feedbackBox = document.getElementById('vf-feedback-box');
    const titleEl = document.getElementById('vf-feedback-title');
    const badgeEl = document.getElementById('vf-feedback-badge');
    const topicEl = document.getElementById('vf-feedback-topic');
    const stmtEl = document.getElementById('vf-feedback-statement');
    const ansEl = document.getElementById('vf-feedback-correct-ans');
    const expContent = document.getElementById('vf-explanation-content');
    const expText = document.getElementById('vf-explanation-text');
    const btnToggleExp = document.getElementById('btn-toggle-explanation');
    const btnNextCard = document.getElementById('btn-next-card');

    feedbackBox.classList.toggle('is-correct', isCorrect);
    feedbackBox.classList.toggle('is-wrong', !isCorrect);

    if (isCorrect) {
      if (nextBox >= 2) {
        titleEl.textContent = '🌟 Dominado! Cartão concluído!';
        badgeEl.textContent = 'Caixa 2 • Dominado ✅';
      } else {
        titleEl.textContent = '✅ Acertou! Mandou bem!';
        badgeEl.textContent = 'Subiu p/ Caixa 1 (1/2)';
      }
      ansEl.textContent = `Você marcou ${userAnswerBoolean ? 'VERDADEIRO' : 'FALSO'} e acertou! 🎉`;
    } else {
      titleEl.textContent = '❌ Ops, você errou!';
      badgeEl.textContent = 'Voltou p/ Caixa 0';
      ansEl.textContent = `Você marcou ${userAnswerBoolean ? 'VERDADEIRO' : 'FALSO'}, mas o gabarito é ${cardObj.answer ? 'VERDADEIRO ✅' : 'FALSO ❌'}.`;
    }

    if (topicEl) {
      const subjLabel = cardObj._subjTitle ? `${cardObj._subjTitle} • ` : '';
      const fullTopic = `${subjLabel}${cardObj.topic || ''}`.trim();
      topicEl.textContent = fullTopic;
      topicEl.hidden = !fullTopic;
    }
    stmtEl.textContent = `"${cardObj.statement}"`;
    expText.textContent = cardObj.explanation;

    // Auto-expand explanation on wrong answers so the student immediately sees the macete; keep collapsed when right
    const showExpNow = !isCorrect;
    expContent.hidden = !showExpNow;
    btnToggleExp.textContent = showExpNow ? '🙈 Ocultar Explicação' : '💡 Ver Explicação';
    const btnUndo = document.getElementById('btn-undo-vf');
    if (btnUndo) {
      btnUndo.hidden = !lastVfUndoSnapshot;
    }
    const skipBtn = document.getElementById('btn-skip-vf');
    if (skipBtn) {
      skipBtn.disabled = true;
    }
    const shuffleBtn = document.getElementById('btn-shuffle-vf');
    if (shuffleBtn) {
      shuffleBtn.disabled = true;
    }
    currentFeedbackCardId = cardObj.id;
    currentFeedbackContext = { cardObj, userAnswerBoolean, isCorrect };
    applyStarButtonVisual(document.getElementById('btn-star-vf'), isStarredItem('cards', cardObj.id), false);
    btnNextCard.textContent = queueEmpty ? '🎉 Ver Conclusão →' : 'Próximo Card →';

    const hasOpenModal = Boolean(document.querySelector('dialog[open]'));
    feedbackBox.hidden = false;
    if (!hasOpenModal) {
      btnNextCard.focus();
    }

    if (vfAutoAdvance && isCorrect && !hasOpenModal) {
      const autoBar = document.getElementById('vf-autoadvance-bar');
      const autoFill = autoBar?.querySelector('.vf-autoadvance-fill');
      if (autoBar && autoFill) {
        autoFill.classList.remove('is-running');
        autoBar.hidden = false;
        void autoFill.offsetWidth;
        autoFill.classList.add('is-running');
      }
      vfAutoAdvanceTimer = setTimeout(() => {
        vfAutoAdvanceTimer = null;
        if (document.getElementById('view-flashcards')?.hidden || feedbackBox.hidden) return;
        lastVfUndoSnapshot = null;
        currentFeedbackCardId = null;
        currentFeedbackContext = null;
        renderCurrentFlashcard();
      }, 950);
    }
  }

  function buildSingleVfCardWhatsAppText({ cardObj, userAnswerBoolean = false, isCorrect = false, includeUserChoice = true }) {
    const subjKey = getVfCardSubjectKey(cardObj);
    const subjTitle = cardObj._subjTitle || getSubjectsMap()[subjKey]?.title || 'Ciências';
    const lines = [];
    lines.push(`❓ *DÚVIDA DE V/F — ${subjTitle.toUpperCase()}*`);
    if (cardObj.topic) {
      lines.push(`*Tópico:* ${cardObj.topic}`);
    }
    lines.push(`*Afirmação:* "${cardObj.statement}"`);
    const correctLabel = cardObj.answer ? 'VERDADEIRO' : 'FALSO';
    if (includeUserChoice) {
      const userLabel = userAnswerBoolean ? 'VERDADEIRO' : 'FALSO';
      if (isCorrect) {
        lines.push(`✅ Marquei ${userLabel} e acertei (fiquei com dúvida)`);
      } else {
        lines.push(`❌ Marquei: ${userLabel}`);
        lines.push(`✅ Gabarito: ${correctLabel}`);
      }
    } else {
      lines.push(`✅ Gabarito: ${correctLabel}`);
    }
    if (cardObj.explanation) {
      lines.push(`💡 Explicação: ${cardObj.explanation}`);
    }
    return lines.join('\n');
  }

  document.getElementById('btn-vf-fast-advance')?.addEventListener('click', () => {
    clearVfAutoAdvanceTimer();
    vfAutoAdvance = !vfAutoAdvance;
    appState.vfAutoAdvance = vfAutoAdvance;
    saveState();
    updateVfAutoAdvanceButton();
    showToast(vfAutoAdvance
      ? '⚡ Avanço rápido V/F ativado (avança só nos acertos)!'
      : '⚡ Avanço rápido V/F desativado.');
  });

  document.getElementById('btn-vf-open-glossary')?.addEventListener('click', () => {
    clearVfAutoAdvanceTimer();
    if (!currentFeedbackContext?.cardObj) return;
    const card = currentFeedbackContext.cardObj;
    const subjKey = getVfCardSubjectKey(card);
    openGlossaryWithFilter({
      source: 'cards',
      subject: subjKey,
      query: extractTopicSearchQuery(card.topic),
      highlightCardId: card.id,
    });
  });

  document.getElementById('btn-copy-vf-doubt')?.addEventListener('click', async () => {
    clearVfAutoAdvanceTimer();
    if (!currentFeedbackContext) return;
    const text = buildSingleVfCardWhatsAppText(currentFeedbackContext);
    const copied = await copyTextToClipboard(text);
    showToast(copied ? '💬 Cartão V/F copiado para tirar dúvida no WhatsApp!' : '⚠️ Não foi possível copiar automaticamente.');
  });

  document.getElementById('btn-star-vf')?.addEventListener('click', (e) => {
    clearVfAutoAdvanceTimer();
    if (!currentFeedbackCardId) return;
    const isStarred = toggleStarItem('cards', currentFeedbackCardId);
    applyStarButtonVisual(e.currentTarget, isStarred, false);
    syncVisibleStarButtons('cards', currentFeedbackCardId, isStarred);
    showToast(isStarred ? '⭐ Cartão adicionado às favoritas!' : '☆ Cartão removido das favoritas.');
  });

  document.getElementById('btn-undo-vf')?.addEventListener('click', () => {
    clearVfAutoAdvanceTimer();
    const snap = lastVfUndoSnapshot;
    if (!snap || snap.sessionSubjectKey !== activeSubjectKey || snap.sessionMode !== vfSession.mode) return;
    const { isIsolatedMode, setQueue, boxes } = getVfRuntime();
    const cardSt = appState.subjects[snap.subjKey];
    if (!cardSt || Boolean(isIsolatedMode) !== Boolean(snap.isIsolatedMode)) return;

    boxes[snap.cardId] = snap.boxValue;
    setQueue([...snap.queue]);
    cardSt.cardErrorsToday[snap.cardId] = snap.errToday;
    cardSt.cardErrorsTotal[snap.cardId] = snap.errTotal;
    if (!cardSt.resolvedVfErrors || typeof cardSt.resolvedVfErrors !== 'object') {
      cardSt.resolvedVfErrors = {};
    }
    if (snap.wasResolvedVf) {
      cardSt.resolvedVfErrors[snap.cardId] = true;
    } else {
      delete cardSt.resolvedVfErrors[snap.cardId];
    }
    if (!isIsolatedMode) {
      cardSt.vfCompletedToday = snap.vfCompletedToday;
    }
    if (snap.statsSnapshot) {
      vfSessionStats = {
        startedAt: snap.statsSnapshot.startedAt ?? vfSessionStats.startedAt ?? Date.now(),
        answered: snap.statsSnapshot.answered,
        correct: snap.statsSnapshot.correct,
        wrong: snap.statsSnapshot.wrong,
        currentStreak: snap.statsSnapshot.currentStreak || 0,
        bestStreak: snap.statsSnapshot.bestStreak || 0,
        wrongCardIds: new Set(snap.statsSnapshot.wrongCardIds),
        wrongTopics: [...snap.statsSnapshot.wrongTopics],
      };
    }
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    saveState();
    renderCurrentFlashcard();
    showToast('↩️ Última resposta desfeita!');
  });

  document.getElementById('btn-skip-vf')?.addEventListener('click', () => {
    const feedbackBox = document.getElementById('vf-feedback-box');
    if (feedbackBox && !feedbackBox.hidden) return;
    if (vfSwipeList?.querySelector('.SwipeableList-item.is-removing')) return;
    const { isIsolatedMode, queue, setQueue, boxes } = getVfRuntime();
    const pending = queue.filter((id) => (boxes[id] || 0) < 2);
    if (pending.length <= 1) {
      showToast('Já há apenas 1 cartão restante na fila.');
      return;
    }
    const skippedId = pending.shift();
    pending.push(skippedId);
    setQueue(pending);
    lastVfUndoSnapshot = null;
    if (!isIsolatedMode) {
      saveState();
    }
    renderCurrentFlashcard();
    showToast('⏭️ Cartão movido para o final da fila.');
  });

  document.getElementById('btn-shuffle-vf')?.addEventListener('click', () => {
    const feedbackBox = document.getElementById('vf-feedback-box');
    if (feedbackBox && !feedbackBox.hidden) return;
    if (vfSwipeList?.querySelector('.SwipeableList-item.is-removing')) return;
    clearVfAutoAdvanceTimer();
    const { isIsolatedMode, queue, setQueue, boxes } = getVfRuntime();
    const pending = queue.filter((id) => (boxes[id] || 0) < 2);
    if (pending.length <= 1) {
      showToast('Já há apenas 1 cartão restante na fila.');
      return;
    }
    for (let i = pending.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pending[i], pending[j]] = [pending[j], pending[i]];
    }
    setQueue(pending);
    lastVfUndoSnapshot = null;
    if (!isIsolatedMode) {
      saveState();
    }
    renderCurrentFlashcard();
    showToast('🔀 Fila de cartões embaralhada!');
  });

  document.getElementById('btn-toggle-explanation').addEventListener('click', () => {
    clearVfAutoAdvanceTimer();
    const expContent = document.getElementById('vf-explanation-content');
    const btn = document.getElementById('btn-toggle-explanation');
    const willShow = expContent.hidden;
    expContent.hidden = !willShow;
    btn.textContent = willShow ? '🙈 Ocultar Explicação' : '💡 Ver Explicação';
  });

  document.getElementById('btn-next-card').addEventListener('click', () => {
    clearVfAutoAdvanceTimer();
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    renderCurrentFlashcard();
  });

  function clearVfSessionState() {
    clearVfAutoAdvanceTimer();
    lastVfUndoSnapshot = null;
    currentFeedbackCardId = null;
    currentFeedbackContext = null;
    activeSubjectKey = null;
    vfSession = { mode: 'daily', cards: null, queue: [], boxes: {}, customKind: null, customHeading: null };
  }

  document.getElementById('btn-back-from-vf').addEventListener('click', () => {
    clearVfSessionState();
    renderDashboard();
    showView('view-dashboard');
  });

  // Keyboard shortcuts for Flashcards V/F view
  document.addEventListener('keydown', (e) => {
    const vfView = document.getElementById('view-flashcards');
    if (!vfView || vfView.hidden) return;
    if (document.querySelector('dialog[open]')) return;

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const feedbackBox = document.getElementById('vf-feedback-box');
    const feedbackOpen = feedbackBox && !feedbackBox.hidden;
    const key = e.key.toLowerCase();

    if (feedbackOpen) {
      if (e.key === 'Enter' || e.key === ' ') {
        const activeBtn = document.activeElement?.closest('button');
        if (activeBtn && activeBtn.id !== 'btn-next-card') {
          return;
        }
        e.preventDefault();
        clearVfAutoAdvanceTimer();
        lastVfUndoSnapshot = null;
        currentFeedbackCardId = null;
        currentFeedbackContext = null;
        renderCurrentFlashcard();
      } else if (key === 'a') {
        e.preventDefault();
        document.getElementById('btn-vf-fast-advance')?.click();
      } else if (key === 'e') {
        e.preventDefault();
        document.getElementById('btn-toggle-explanation')?.click();
      } else if (key === 'g') {
        e.preventDefault();
        document.getElementById('btn-vf-open-glossary')?.click();
      } else if (key === 'b') {
        e.preventDefault();
        document.getElementById('btn-star-vf')?.click();
      } else if (key === 'd') {
        e.preventDefault();
        document.getElementById('btn-copy-vf-doubt')?.click();
      } else if ((key === 'u' || key === 'z') && lastVfUndoSnapshot) {
        e.preventDefault();
        document.getElementById('btn-undo-vf')?.click();
      }
      return;
    }

    if (key === 'a') {
      e.preventDefault();
      document.getElementById('btn-vf-fast-advance')?.click();
      return;
    }

    const activeItem = vfSwipeList?.querySelector('.SwipeableList-item:not(.is-removing)');
    if (!activeItem) return;

    if (e.key === 'ArrowLeft' || key === 'f') {
      e.preventDefault();
      activeItem.querySelector('.btn-vf-false')?.click();
    } else if (e.key === 'ArrowRight' || key === 'v') {
      e.preventDefault();
      activeItem.querySelector('.btn-vf-true')?.click();
    } else if (key === 's') {
      e.preventDefault();
      document.getElementById('btn-skip-vf')?.click();
    } else if (key === 'b') {
      e.preventDefault();
      activeItem.querySelector('.btn-star-vf-card')?.click();
    }
  });

  // ==========================================================================
  // EXAM SIMULADO (10 Multiple-Choice Questions, No Immediate Spoiler)
  // ==========================================================================
  let examVisibleObserver = null;

  function getExamQuestionDraftKey(q, idx) {
    if (examSessionMode === 'errors') return q?._errorKey || q?.id || String(idx);
    if (examSessionMode === 'practice' && q?._practiceKey) return q._practiceKey;
    return String(idx);
  }

  function setCurrentExamPill(qIndex) {
    const numIdx = Number(qIndex);
    if (!Number.isNaN(numIdx) && numIdx >= 0) {
      examCurrentIndex = numIdx;
    }
    const qNav = document.getElementById('exam-question-nav');
    if (!qNav) return;
    for (const pill of qNav.querySelectorAll('.exam-nav-pill')) {
      const isCurrent = pill.dataset.qIndex === String(examCurrentIndex);
      pill.classList.toggle('is-current', isCurrent);
      if (isCurrent) {
        pill.setAttribute('aria-current', 'location');
      } else {
        pill.removeAttribute('aria-current');
      }
    }
  }

  function updateExamFocusPositionLabel() {
    const posEl = document.getElementById('exam-focus-pos');
    if (!posEl || !activeExamObj) return;
    const totalQ = activeExamObj.questions.length;
    const currentQ = activeExamObj.questions[examCurrentIndex];
    const isCurrentAnswered = Boolean(
      document.getElementById('exam-form')?.querySelector(`input[name="q_${examCurrentIndex}"]:checked`)
    );
    const draftKey = activeSubjectKey ? `${activeSubjectKey}:${activeExamObj.id}` : '';
    const savedFlags = (draftKey && appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    const isCurrentFlagged = currentQ ? Boolean(savedFlags[getExamQuestionDraftKey(currentQ, examCurrentIndex)]) : false;
    const flagSuffix = isCurrentFlagged ? ' • 🚩 Marcada' : '';
    posEl.textContent = `Questão ${examCurrentIndex + 1} de ${totalQ} • ${isCurrentAnswered ? '✅ Respondida' : '⏳ Em branco'}${flagSuffix}`;
  }

  function applyExamFocusLayout() {
    if (!activeExamObj) return;
    const totalQ = activeExamObj.questions.length;
    if (examCurrentIndex < 0 || examCurrentIndex >= totalQ) {
      examCurrentIndex = 0;
    }

    const qContainer = document.getElementById('exam-questions-container');
    if (qContainer) {
      for (const card of qContainer.querySelectorAll('.question-card')) {
        const idx = Number(card.dataset.qIndex);
        card.hidden = examFocusMode && idx !== examCurrentIndex;
      }
    }

    const btnToggle = document.getElementById('btn-toggle-exam-focus');
    if (btnToggle) {
      btnToggle.textContent = examFocusMode ? '📄 Ver todas' : '🎯 1 por vez';
      btnToggle.disabled = totalQ <= 1;
      btnToggle.setAttribute('aria-pressed', examFocusMode && totalQ > 1 ? 'true' : 'false');
    }

    const btnAutoAdv = document.getElementById('btn-toggle-exam-autoadvance');
    if (btnAutoAdv) {
      btnAutoAdv.hidden = !examFocusMode || totalQ <= 1;
      btnAutoAdv.textContent = examAutoAdvance ? '⚡ Auto-avanço: ON' : '⚡ Auto-avanço: OFF';
      btnAutoAdv.classList.toggle('is-active', examAutoAdvance);
      btnAutoAdv.setAttribute('aria-pressed', examAutoAdvance ? 'true' : 'false');
    }

    const pager = document.getElementById('exam-focus-pager');
    const prevBtn = document.getElementById('btn-exam-prev-q');
    const nextBtn = document.getElementById('btn-exam-next-q');
    if (pager) pager.hidden = !examFocusMode || totalQ <= 1;
    updateExamFocusPositionLabel();
    if (prevBtn) prevBtn.disabled = examCurrentIndex <= 0;
    if (nextBtn) nextBtn.disabled = examCurrentIndex >= totalQ - 1;

    setCurrentExamPill(examCurrentIndex);
  }

  function navigateExamToIndex(targetIdx, shouldScroll = true) {
    if (!activeExamObj) return;
    clearExamAutoAdvanceTimer();
    const totalQ = activeExamObj.questions.length;
    if (totalQ === 0) return;
    const clamped = Math.max(0, Math.min(totalQ - 1, Number(targetIdx) || 0));
    examCurrentIndex = clamped;
    applyExamFocusLayout();
    const focusedCard = document.activeElement?.closest?.('.question-card');
    if (focusedCard?.hidden && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    if (shouldScroll) {
      suppressExamObserverUntil = Date.now() + 700;
      const card = document.querySelector(`.question-card[data-q-index="${clamped}"]`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function setupExamVisibilityObserver() {
    if (examVisibleObserver) {
      examVisibleObserver.disconnect();
      examVisibleObserver = null;
    }
    if (examFocusMode) return;
    const qContainer = document.getElementById('exam-questions-container');
    if (!qContainer || typeof IntersectionObserver === 'undefined') return;

    examVisibleObserver = new IntersectionObserver(
      (entries) => {
        if (Date.now() < suppressExamObserverUntil) return;
        let bestEntry = null;
        for (const entry of entries) {
          if (entry.isIntersecting && (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio)) {
            bestEntry = entry;
          }
        }
        if (bestEntry) {
          setCurrentExamPill(bestEntry.target.dataset.qIndex);
        }
      },
      { rootMargin: '-30% 0px -45% 0px', threshold: [0.1, 0.4, 0.7] }
    );

    for (const card of qContainer.querySelectorAll('.question-card')) {
      examVisibleObserver.observe(card);
    }
  }

  let submitConfirmTimer = null;
  const DEFAULT_SUBMIT_LABEL = '✅ Entregar Prova e Ver Nota';

  function resetSubmitExamConfirm() {
    const btnSubmit = document.getElementById('btn-submit-exam');
    if (!btnSubmit) return;
    btnSubmit.dataset.confirmPending = 'false';
    if (examSessionMode === 'errors') {
      btnSubmit.textContent = '✅ Finalizar Treino de Erros';
    } else if (examSessionMode === 'practice') {
      btnSubmit.textContent = '✅ Finalizar Treino Livre';
    } else {
      btnSubmit.textContent = DEFAULT_SUBMIT_LABEL;
    }
    btnSubmit.classList.remove('is-confirming');
    if (submitConfirmTimer) {
      clearTimeout(submitConfirmTimer);
      submitConfirmTimer = null;
    }
  }

  function renderExamView({ subjKey, subj, examObj, attemptLabel, noticeHtml, mode }) {
    const prevExamView = document.getElementById('view-exam');
    if (prevExamView && !prevExamView.hidden && activeExamObj) {
      examAccumulatedSeconds = getElapsedExamSeconds();
      examStartedAt = null;
      persistExamDraftTimer();
    }
    stopExamTimer();
    clearExamAutoAdvanceTimer();
    examPausedByDialog = false;
    examPausedForPrint = false;
    examDraftClearedClean = false;
    activeSubjectKey = subjKey;
    examSessionMode = mode;
    examFocusMode = Boolean(appState.examFocusMode);
    examAutoAdvance = Boolean(appState.examAutoAdvance);
    const draftKey = `${subjKey}:${examObj.id}`;
    const savedDraft = (appState.examDrafts && appState.examDrafts[draftKey]) || {};
    const savedFlags = (appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    const savedEliminated = (appState.examDraftEliminated && appState.examDraftEliminated[draftKey]) || {};
    const savedOptOrders = (appState.examDraftOptionOrders && appState.examDraftOptionOrders[draftKey]) || {};
    const savedTimer = (appState.examDraftTimers && appState.examDraftTimers[draftKey]) || 0;

    let optionOrdersChanged = false;
    const baseExamId = examObj._sourceExamId || examObj.id;
    const orderedQuestions = (examObj.questions || []).map((q, idx) => {
      const dKey = getExamQuestionDraftKey(q, idx);
      const optLen = Array.isArray(q.options) ? q.options.length : 0;
      if (optLen <= 1) return q;
      const existingOrder = savedOptOrders[dKey];
      if (isValidOptionOrder(existingOrder, optLen)) {
        return applyQuestionOptionOrder(q, existingOrder);
      }
      const hasLegacyAnswer = savedDraft[dKey] !== undefined && savedDraft[dKey] !== null && savedDraft[dKey] !== '';
      const hasLegacyElim = Array.isArray(savedEliminated[dKey]) && savedEliminated[dKey].length > 0;
      if (hasLegacyAnswer || hasLegacyElim) {
        if (Array.isArray(q._origOptions) && typeof q._origCorrect === 'number') {
          const rest = { ...q, options: [...q._origOptions], correct: q._origCorrect };
          delete rest._optOrder;
          return rest;
        }
        return q;
      }
      const freshOrder = shuffleArrayInPlace(Array.from({ length: optLen }, (_, i) => i));
      if (!appState.examDraftOptionOrders || typeof appState.examDraftOptionOrders !== 'object') {
        appState.examDraftOptionOrders = {};
      }
      if (!appState.examDraftOptionOrders[draftKey] || typeof appState.examDraftOptionOrders[draftKey] !== 'object') {
        appState.examDraftOptionOrders[draftKey] = {};
      }
      appState.examDraftOptionOrders[draftKey][dKey] = freshOrder;
      optionOrdersChanged = true;
      return applyQuestionOptionOrder(q, freshOrder);
    });
    if (optionOrdersChanged) {
      saveState();
    }

    activeExamObj = { ...examObj, questions: orderedQuestions };
    const totalQ = activeExamObj.questions.length;
    const firstUnansweredIdx = activeExamObj.questions.findIndex((q, idx) => {
      const val = savedDraft[getExamQuestionDraftKey(q, idx)];
      return val === undefined || val === null || val === '';
    });
    const hasAnySavedAnswer = Object.values(savedDraft).some((v) => v !== undefined && v !== null && v !== '');
    examCurrentIndex = hasAnySavedAnswer && firstUnansweredIdx !== -1 ? firstUnansweredIdx : 0;

    document.getElementById('exam-subject-title').textContent = `${subj.title} — ${activeExamObj.title}`;
    document.getElementById('exam-attempt-label').textContent = attemptLabel;
    document.getElementById('exam-incomplete-msg').hidden = true;
    const noticeEl = document.getElementById('exam-simulado-notice-text');
    if (noticeEl) noticeEl.innerHTML = noticeHtml;

    resetClearDraftConfirm?.();
    resetReshufflePracticeConfirm?.();
    resetSubmitExamConfirm();

    const btnReshufflePractice = document.getElementById('btn-reshuffle-practice-exam');
    if (btnReshufflePractice) {
      const canReshuffle = mode === 'practice' && (activeExamObj.id === 'mixed-general-practice' || activeExamObj.id === 'subject-practice');
      btnReshufflePractice.hidden = !canReshuffle;
    }

    const qContainer = document.getElementById('exam-questions-container');
    const qNav = document.getElementById('exam-question-nav');
    qContainer.innerHTML = '';
    if (qNav) {
      qNav.innerHTML = '';
      qNav.style.gridTemplateColumns = totalQ < 10 ? `repeat(${Math.max(1, totalQ)}, minmax(0, 1fr))` : '';
    }

    const letters = ['A', 'B', 'C', 'D'];

    activeExamObj.questions.forEach((q, idx) => {
      const dKey = getExamQuestionDraftKey(q, idx);
      const isFlagged = Boolean(savedFlags[dKey]);
      const article = document.createElement('article');
      article.className = `question-card${isFlagged ? ' is-flagged' : ''}`;
      article.dataset.qIndex = String(idx);
      article.dataset.draftKey = dKey;
      const savedChoice = savedDraft[dKey];
      const hasSavedChoice = savedChoice !== undefined && savedChoice !== null && savedChoice !== '';
      const elimList = Array.isArray(savedEliminated[dKey]) ? savedEliminated[dKey] : [];

      const optionsHtml = q.options
        .map((optText, optIdx) => {
          const isCheckedOpt = hasSavedChoice && Number(savedChoice) === optIdx;
          const isElim = elimList.includes(optIdx) && !isCheckedOpt;
          return `
          <div class="option-row${isElim ? ' is-eliminated' : ''}" data-opt-index="${optIdx}">
            <label class="option-label">
              <input type="radio" name="q_${idx}" value="${optIdx}" ${isCheckedOpt ? 'checked' : ''}>
              <span><strong>${letters[optIdx]})</strong> ${escapeHtml(optText)}</span>
            </label>
            <button type="button" class="btn-eliminate-opt" data-q-index="${idx}" data-opt-index="${optIdx}" aria-pressed="${isElim ? 'true' : 'false'}" title="${isElim ? 'Desfazer risco desta alternativa' : 'Riscar alternativa descartada'}">
              ${isElim ? '↩️' : '✂️'}
            </button>
          </div>
        `;
        })
        .join('');

      const qStarKey = getExamQuestionStarKey(q, subjKey, baseExamId, idx);
      const isQStarred = isStarredItem('questions', qStarKey);

      article.innerHTML = `
        <div class="question-card-top">
          <span class="question-num">Questão ${idx + 1} de ${totalQ}${q._sourceExamTitle ? ` • ${escapeHtml(q._sourceExamTitle)}` : ''}</span>
          <div class="question-card-actions">
            <button type="button" class="outline secondary btn-xs btn-star-toggle btn-star-exam-q${isQStarred ? ' is-starred' : ''}" data-q-index="${idx}" data-star-key="${escapeHtml(qStarKey)}" aria-pressed="${isQStarred ? 'true' : 'false'}" title="Marcar ou desmarcar como favorita/dúvida (atalho F)">
              ${isQStarred ? '⭐' : '☆'}
            </button>
            <button type="button" class="btn-clear-question outline secondary btn-xs" data-q-index="${idx}" ${hasSavedChoice ? '' : 'hidden'} title="Desmarcar resposta desta questão">
              ↺ Limpar
            </button>
            <button type="button" class="btn-flag-question outline secondary btn-xs${isFlagged ? ' is-flagged' : ''}" data-q-index="${idx}" aria-pressed="${isFlagged ? 'true' : 'false'}">
              ${isFlagged ? '🚩 Marcada p/ revisar' : '🏳️ Revisar depois'}
            </button>
          </div>
        </div>
        <p class="question-text">${escapeHtml(q.text)}</p>
        <div class="options-group">
          ${optionsHtml}
        </div>
      `;

      qContainer.appendChild(article);

      if (qNav) {
        const navBtn = document.createElement('button');
        navBtn.type = 'button';
        navBtn.className = `exam-nav-pill${isFlagged ? ' is-flagged' : ''}${isQStarred ? ' is-starred' : ''}`;
        navBtn.dataset.qIndex = String(idx);
        navBtn.textContent = String(idx + 1);
        navBtn.setAttribute('aria-label', `Ir para a questão ${idx + 1}`);
        qNav.appendChild(navBtn);
      }
    });

    startExamTimer(savedTimer);
    updateExamNavAndProgress();
    applyExamFocusLayout();
    setupExamVisibilityObserver();
    const shouldScrollResumed = !examFocusMode && examCurrentIndex > 0;
    showView('view-exam', !shouldScrollResumed);
    if (shouldScrollResumed) {
      const resumedCard = document.querySelector(`.question-card[data-q-index="${examCurrentIndex}"]`);
      resumedCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function openExam(subjKey) {
    const subj = getSubjectsMap()[subjKey];
    const st = appState.subjects[subjKey];

    if (!st.vfCompletedToday) {
      openFlashcards(subjKey);
      return;
    }

    if (st.passedToday || st.examsTodayCount >= 3) {
      renderDashboard();
      showView('view-dashboard');
      return;
    }

    const examIdx = st.nextExamIndex % subj.exams.length;
    const examObj = subj.exams[examIdx];
    renderExamView({
      subjKey,
      subj,
      examObj,
      attemptLabel: `Tentativa ${st.examsTodayCount + 1} de 3 hoje • Meta: 8/10`,
      noticeHtml: '📝 <strong>Modo Simulado:</strong> Responda as 10 questões com calma. A nota e o gabarito comentado aparecem ao entregar a prova no final.',
      mode: 'official',
    });
  }

  function openExamErrorDrill(subjKey) {
    const subj = getSubjectsMap()[subjKey];
    const st = appState.subjects[subjKey];
    const errorQuestions = getPendingExamErrorQuestions(subj, st);
    if (errorQuestions.length === 0) {
      showToast('🎉 Não há erros de prova pendentes nesta frente!');
      renderDashboard();
      showView('view-dashboard');
      return;
    }

    renderExamView({
      subjKey,
      subj,
      examObj: {
        id: 'error-drill',
        title: 'Treino de Erros de Prova',
        questions: errorQuestions,
      },
      attemptLabel: `🧠 ${errorQuestions.length} questão(ões) errada(s) anteriormente • Não consome tentativas`,
      noticeHtml: '🧠 <strong>Treino Focado de Erros:</strong> Questões que você acertar aqui saem da lista de pendências sem gastar suas 3 provas do dia.',
      mode: 'errors',
    });
  }

  function openMixedExamErrorDrill() {
    const mixedQuestions = collectMixedPendingExamErrors();

    if (mixedQuestions.length === 0) {
      showToast('🎉 Não há erros de prova pendentes nas 3 frentes!');
      renderDashboard();
      showView('view-dashboard');
      return;
    }

    renderExamView({
      subjKey: 'mixed',
      subj: { title: 'Revisão Mista' },
      examObj: {
        id: 'mixed-error-drill',
        title: 'Erros de Prova (3 Frentes)',
        questions: mixedQuestions,
      },
      attemptLabel: `🌐 ${mixedQuestions.length} questão(ões) errada(s) nas 3 frentes • Não consome tentativas`,
      noticeHtml: '🌐 <strong>Simulado Misto de Erros:</strong> Questões que você acertar aqui saem da lista de pendências da respectiva frente sem gastar suas 3 provas do dia.',
      mode: 'errors',
    });
  }

  function shuffleArrayInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function openMixedCompletedPractice(forceFresh = false) {
    const draftKey = 'mixed:mixed-general-practice';
    const { bySubject, byPracticeKey } = collectCompletedExamPoolBySubject();
    if (byPracticeKey.size === 0) {
      showToast('Faça pelo menos 1 prova primeiro para liberar o Simulado Geral Misto (sem spoiler)!');
      return;
    }

    if (forceFresh) {
      clearExamDraftState(draftKey, true);
    }

    let selected = [];
    const savedOrder = !forceFresh && Array.isArray(appState.examDraftOrders?.[draftKey])
      ? appState.examDraftOrders[draftKey]
      : null;

    if (savedOrder && savedOrder.length > 0) {
      selected = savedOrder.map((pKey) => byPracticeKey.get(pKey)).filter(Boolean);
    }

    if (selected.length === 0) {
      const targetCount = Math.min(12, byPracticeKey.size);
      const subjectBuckets = ['quimica', 'biologia', 'fisica']
        .map((k) => {
          const items = [...(bySubject[k] || [])];
          shuffleArrayInPlace(items);
          items.sort((a, b) => b._priority - a._priority);
          return items;
        })
        .filter((b) => b.length > 0);

      const usedKeys = new Set();
      let roundAdded = true;
      while (selected.length < targetCount && roundAdded) {
        roundAdded = false;
        for (const bucket of subjectBuckets) {
          if (selected.length >= targetCount) break;
          while (bucket.length > 0) {
            const candidate = bucket.shift();
            if (!usedKeys.has(candidate._practiceKey)) {
              usedKeys.add(candidate._practiceKey);
              selected.push(candidate);
              roundAdded = true;
              break;
            }
          }
        }
      }

      shuffleArrayInPlace(selected);
      if (!appState.examDraftOrders || typeof appState.examDraftOrders !== 'object') {
        appState.examDraftOrders = {};
      }
      appState.examDraftOrders[draftKey] = selected.map((q) => q._practiceKey);
      saveState();
    }

    renderExamView({
      subjKey: 'mixed',
      subj: { title: 'Simulado Geral Misto' },
      examObj: {
        id: 'mixed-general-practice',
        title: `Revisão de Provas Feitas (${selected.length} Q)`,
        questions: selected,
      },
      attemptLabel: `🎲 ${selected.length} questão(ões) de provas já concluídas • Sem spoiler e sem gastar tentativas`,
      noticeHtml: '🎲 <strong>Simulado Geral Misto:</strong> Questões equilibradas das 3 frentes sorteadas apenas de provas já feitas (priorizando erros antigos). Acertos também dão baixa nas pendências!',
      mode: 'practice',
    });
  }

  function openSubjectCompletedPractice(subjKey, forceFresh = false) {
    const subj = getSubjectsMap()[subjKey];
    if (!subj) return;
    const draftKey = `${subjKey}:subject-practice`;
    const { bySubject, byPracticeKey } = collectCompletedExamPoolBySubject();
    const pool = bySubject[subjKey] || [];
    if (pool.length === 0) {
      showToast(`Faça pelo menos 1 prova de ${subj.title} primeiro para liberar o Treino Livre (sem spoiler)!`);
      return;
    }

    if (forceFresh) {
      clearExamDraftState(draftKey, true);
    }

    let selected = [];
    const savedOrder = !forceFresh && Array.isArray(appState.examDraftOrders?.[draftKey])
      ? appState.examDraftOrders[draftKey]
      : null;

    if (savedOrder && savedOrder.length > 0) {
      selected = savedOrder.map((pKey) => byPracticeKey.get(pKey)).filter(Boolean);
    }

    if (selected.length === 0) {
      const targetCount = Math.min(10, pool.length);
      const candidates = [...pool];
      shuffleArrayInPlace(candidates);
      candidates.sort((a, b) => b._priority - a._priority);
      selected = candidates.slice(0, targetCount);
      shuffleArrayInPlace(selected);
      if (!appState.examDraftOrders || typeof appState.examDraftOrders !== 'object') {
        appState.examDraftOrders = {};
      }
      appState.examDraftOrders[draftKey] = selected.map((q) => q._practiceKey);
      saveState();
    }

    renderExamView({
      subjKey,
      subj,
      examObj: {
        id: 'subject-practice',
        title: `Treino Livre (${selected.length} Q)`,
        questions: selected,
        _skipComparison: true,
      },
      attemptLabel: `🎲 ${selected.length} questão(ões) de provas já concluídas de ${subj.title} • Sem spoiler e sem gastar tentativas`,
      noticeHtml: `🎲 <strong>Treino Livre — ${escapeHtml(subj.title)}:</strong> Questões sorteadas apenas das provas que você já concluiu nesta frente (priorizando erros antigos). Acertos também dão baixa nas pendências!`,
      mode: 'practice',
    });
  }

  function openCustomExamPractice(questionsList, options = {}) {
    if (!Array.isArray(questionsList) || questionsList.length === 0) {
      showToast('Selecione pelo menos 1 questão de prova já feita no glossário para treinar!');
      return;
    }

    const {
      id = 'custom-glossary-practice',
      subjTitle = 'Treino pelo Glossário',
      title = `Questões Selecionadas (${questionsList.length} Q)`,
      attemptLabel = `🔍 ${questionsList.length} questão(ões) filtrada(s) no glossário • Sem gastar tentativas`,
      noticeHtml = '🔍 <strong>Treino pelo Glossário:</strong> Pratique as questões filtradas sem gastar tentativas do dia. Acertos também dão baixa nas pendências!',
      preserveDraft = false,
    } = options;

    const draftKey = `mixed:${id}`;
    if (!preserveDraft) {
      clearExamDraftState(draftKey, true);
    }
    renderExamView({
      subjKey: 'mixed',
      subj: { title: subjTitle },
      examObj: {
        id,
        title,
        questions: questionsList,
        _practiceSubjTitle: subjTitle,
      },
      attemptLabel,
      noticeHtml,
      mode: 'practice',
    });
  }

  function openStarredExamPractice() {
    const starredQuestions = collectStarredQuestions();
    if (starredQuestions.length === 0) {
      showToast('Você ainda não marcou nenhuma questão de prova com ⭐.');
      return;
    }
    const draftKey = 'mixed:starred-questions-practice';
    const byKey = new Map(starredQuestions.map((q) => [q._practiceKey, q]));
    const savedOrder = Array.isArray(appState.examDraftOrders?.[draftKey])
      ? appState.examDraftOrders[draftKey]
      : null;
    const preserved = savedOrder
      ? savedOrder.map((pKey) => byKey.get(pKey)).filter(Boolean)
      : [];
    const sameSet = preserved.length === starredQuestions.length;
    if (!sameSet) {
      clearExamDraftState(draftKey, true);
      if (!appState.examDraftOrders || typeof appState.examDraftOrders !== 'object') {
        appState.examDraftOrders = {};
      }
      appState.examDraftOrders[draftKey] = starredQuestions.map((q) => q._practiceKey);
      saveState();
    }
    const orderedQuestions = sameSet ? preserved : starredQuestions;
    openCustomExamPractice(orderedQuestions, {
      id: 'starred-questions-practice',
      subjTitle: '⭐ Questões Favoritas',
      title: `Favoritas (${orderedQuestions.length} Q)`,
      attemptLabel: `⭐ ${orderedQuestions.length} questão(ões) favoritada(s) • Sem gastar tentativas`,
      noticeHtml: '⭐ <strong>Questões Favoritas:</strong> Pratique suas questões marcadas com estrela sem gastar tentativas do dia. Acertos também dão baixa nas pendências!',
      preserveDraft: sameSet,
    });
  }

  function openSpecificExamErrorsPractice({ subjKey, subj, examObj, wrongQuestionsList }) {
    if (!Array.isArray(wrongQuestionsList) || wrongQuestionsList.length === 0) {
      showToast('🎉 Não há erros nesta prova para treinar!');
      return;
    }
    const baseExamId = examObj._sourceExamId || examObj.id;
    const practiceId = `specific-errors-${baseExamId}`;
    clearExamDraftState(`${subjKey}:${practiceId}`, true);

    renderExamView({
      subjKey,
      subj,
      examObj: {
        id: practiceId,
        title: `Erros de ${examObj.title} (${wrongQuestionsList.length} Q)`,
        questions: wrongQuestionsList,
        _sourceExamId: baseExamId,
        _isSpecificErrors: true,
        _practiceSubjTitle: subj?.title || 'Revisão Mista',
      },
      attemptLabel: `🎯 Treinando apenas os ${wrongQuestionsList.length} erro(s) desta prova • Não consome tentativas`,
      noticeHtml: '🎯 <strong>Foco nos Erros desta Prova:</strong> Refaça somente as questões que você errou acima. Acertos dão baixa na lista de pendências!',
      mode: 'practice',
    });
  }

  function openHistoryExamErrorsPractice(subjKey, historyIndex) {
    const subj = getSubjectsMap()[subjKey];
    const st = appState.subjects[subjKey];
    if (!subj || !st || !Array.isArray(st.examHistory)) return;
    const entry = st.examHistory[historyIndex];
    if (!entry) return;
    const sourceExam = subj.exams.find((ex) => ex.id === entry.examId) || subj.exams.find((ex) => ex.title === entry.examTitle);
    if (!sourceExam) return;

    const wrongById = new Set((entry.wrongQuestions || []).map((w) => w.id).filter(Boolean));
    const wrongByNum = new Set((entry.wrongQuestions || []).map((w) => Number(w.number)).filter((n) => !Number.isNaN(n)));
    const wrongQuestionsList = [];
    sourceExam.questions.forEach((q, idx) => {
      if (wrongById.has(q.id) || wrongByNum.has(idx + 1)) {
        wrongQuestionsList.push(enrichQuestionForPractice(q, idx, subjKey, subj, sourceExam));
      }
    });
    openSpecificExamErrorsPractice({
      subjKey,
      subj,
      examObj: sourceExam,
      wrongQuestionsList,
    });
  }

  function openHistoryExamPractice(subjKey, historyIndex) {
    const subj = getSubjectsMap()[subjKey];
    const st = appState.subjects[subjKey];
    if (!subj || !st || !Array.isArray(st.examHistory)) return;
    const entry = st.examHistory[historyIndex];
    if (!entry) return;
    const sourceExam = subj.exams.find((ex) => ex.id === entry.examId) || subj.exams.find((ex) => ex.title === entry.examTitle);
    if (!sourceExam) return;

    renderExamView({
      subjKey,
      subj,
      examObj: {
        id: `practice-${sourceExam.id}`,
        title: `${sourceExam.title} (Treino Livre)`,
        questions: sourceExam.questions,
        _sourceExamId: sourceExam.id,
        _sourceExamTitle: sourceExam.title,
      },
      attemptLabel: `🔁 Refazendo em modo treino livre • Não consome tentativas do dia`,
      noticeHtml: '🔁 <strong>Treino Livre:</strong> Refaça esta prova sem gastar suas 3 tentativas diárias. Questões acertadas aqui também saem da lista de pendências.',
      mode: 'practice',
    });
  }

  function updateExamNavAndProgress() {
    if (!activeExamObj) return;
    const form = document.getElementById('exam-form');
    const qNav = document.getElementById('exam-question-nav');
    const progBar = document.getElementById('exam-progress-bar');
    const total = activeExamObj.questions.length;
    const draftKey = activeSubjectKey ? `${activeSubjectKey}:${activeExamObj.id}` : '';
    const savedFlags = (draftKey && appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    const savedEliminated = (draftKey && appState.examDraftEliminated && appState.examDraftEliminated[draftKey]) || {};
    let answered = 0;
    let flaggedCount = 0;
    let eliminatedCount = 0;

    for (let i = 0; i < total; i++) {
      const dKey = getExamQuestionDraftKey(activeExamObj.questions[i], i);
      const isChecked = Boolean(form?.querySelector(`input[name="q_${i}"]:checked`));
      const isFlagged = Boolean(savedFlags[dKey]);
      if (Array.isArray(savedEliminated[dKey])) {
        eliminatedCount += savedEliminated[dKey].length;
      }
      if (isChecked) answered++;
      if (isFlagged) flaggedCount++;
      const pill = qNav?.querySelector(`.exam-nav-pill[data-q-index="${i}"]`);
      if (pill) {
        pill.classList.toggle('is-answered', isChecked);
        pill.classList.toggle('is-flagged', isFlagged);
        if (isChecked) pill.classList.remove('is-missing');
      }
    }

    const badge = document.getElementById('exam-answered-badge');
    if (badge) badge.textContent = `${answered} / ${total} respondidas`;
    const stickyStatus = document.getElementById('exam-sticky-status');
    if (stickyStatus) stickyStatus.innerHTML = `<strong>${answered} / ${total}</strong> respondidas`;
    const jumpUnanswered = document.getElementById('exam-jump-unanswered');
    if (jumpUnanswered) jumpUnanswered.hidden = answered >= total;
    const flaggedStatus = document.getElementById('exam-flagged-status');
    if (flaggedStatus) {
      flaggedStatus.hidden = flaggedCount === 0;
      flaggedStatus.textContent = `🚩 ${flaggedCount} para revisar ↻`;
    }
    if (flaggedCount === 0) {
      resetSubmitExamConfirm();
    }
    const btnClearDraft = document.getElementById('btn-clear-exam-draft');
    if (btnClearDraft) {
      btnClearDraft.disabled = answered === 0 && flaggedCount === 0 && eliminatedCount === 0;
    }
    if (progBar) {
      progBar.max = total;
      progBar.value = answered;
    }
    if (answered === total) {
      const incMsg = document.getElementById('exam-incomplete-msg');
      if (incMsg) incMsg.hidden = true;
    }
    if (examFocusMode) {
      updateExamFocusPositionLabel();
    }
  }

  function jumpToExamQuestionByPredicate(predicate) {
    if (!activeExamObj) return;
    const total = activeExamObj.questions.length;
    const qNav = document.getElementById('exam-question-nav');
    const currentPill = qNav?.querySelector('.exam-nav-pill.is-current');
    const startIdx = currentPill ? (Number(currentPill.dataset.qIndex) + 1) % total : 0;

    for (let offset = 0; offset < total; offset++) {
      const idx = (startIdx + offset) % total;
      if (predicate(idx)) {
        navigateExamToIndex(idx, true);
        return;
      }
    }
  }

  function findNextUnansweredExamIndex(fromIdx = -1) {
    if (!activeExamObj) return -1;
    const form = document.getElementById('exam-form');
    const total = activeExamObj.questions.length;
    if (!form || total === 0) return -1;
    const start = ((Number(fromIdx) + 1) % total + total) % total;
    for (let offset = 0; offset < total; offset++) {
      const idx = (start + offset) % total;
      if (!form.querySelector(`input[name="q_${idx}"]:checked`)) {
        return idx;
      }
    }
    return -1;
  }

  document.getElementById('btn-toggle-exam-focus')?.addEventListener('click', () => {
    clearExamAutoAdvanceTimer();
    const savedIndex = examCurrentIndex;
    examFocusMode = !examFocusMode;
    appState.examFocusMode = examFocusMode;
    saveState();
    applyExamFocusLayout();
    if (examFocusMode) {
      const focusedCard = document.activeElement?.closest?.('.question-card');
      if (focusedCard?.hidden && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      const activeCard = document.querySelector(`.question-card[data-q-index="${examCurrentIndex}"]`);
      activeCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      suppressExamObserverUntil = Date.now() + 700;
      const card = document.querySelector(`.question-card[data-q-index="${savedIndex}"]`);
      card?.scrollIntoView({ behavior: 'auto', block: 'center' });
      setCurrentExamPill(savedIndex);
    }
    setupExamVisibilityObserver();
  });

  document.getElementById('btn-toggle-exam-autoadvance')?.addEventListener('click', () => {
    clearExamAutoAdvanceTimer();
    examAutoAdvance = !examAutoAdvance;
    appState.examAutoAdvance = examAutoAdvance;
    saveState();
    applyExamFocusLayout();
    showToast(examAutoAdvance
      ? '⚡ Auto-avanço ativado no modo 1 por vez!'
      : '⚡ Auto-avanço desativado.');
  });

  document.getElementById('btn-toggle-exam-timer')?.addEventListener('click', () => {
    if (!activeExamObj) return;
    if (examTimerPaused) {
      resumeExamTimer();
      showToast('▶️ Cronômetro retomado!');
    } else {
      pauseExamTimer();
      showToast('⏸️ Cronômetro pausado.');
    }
  });

  document.getElementById('btn-exam-prev-q')?.addEventListener('click', () => {
    navigateExamToIndex(examCurrentIndex - 1, true);
  });

  document.getElementById('btn-exam-next-q')?.addEventListener('click', () => {
    navigateExamToIndex(examCurrentIndex + 1, true);
  });

  document.getElementById('exam-flagged-status')?.addEventListener('click', () => {
    if (!activeExamObj || !activeSubjectKey) return;
    const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
    const savedFlags = (appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    jumpToExamQuestionByPredicate((idx) => Boolean(savedFlags[getExamQuestionDraftKey(activeExamObj.questions[idx], idx)]));
  });

  document.getElementById('exam-jump-unanswered')?.addEventListener('click', () => {
    const form = document.getElementById('exam-form');
    jumpToExamQuestionByPredicate((idx) => !form?.querySelector(`input[name="q_${idx}"]:checked`));
  });

  document.getElementById('exam-question-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.exam-nav-pill');
    if (!btn) return;
    navigateExamToIndex(Number(btn.dataset.qIndex), true);
  });

  document.getElementById('exam-questions-container').addEventListener('click', (e) => {
    if (activeExamObj && !examFocusMode) {
      const clickedCard = e.target.closest('.question-card');
      if (clickedCard && !clickedCard.hidden && clickedCard.dataset.qIndex !== undefined) {
        setCurrentExamPill(Number(clickedCard.dataset.qIndex));
      }
    }

    const starBtn = e.target.closest('.btn-star-exam-q');
    if (starBtn && activeExamObj && activeSubjectKey) {
      const starKey = starBtn.dataset.starKey;
      const qIdx = Number(starBtn.dataset.qIndex);
      const isStarred = toggleStarItem('questions', starKey);
      syncVisibleStarButtons('questions', starKey, isStarred);
      applyStarButtonVisual(starBtn, isStarred, true);
      if (!Number.isNaN(qIdx)) setCurrentExamPill(qIdx);
      showToast(isStarred ? '⭐ Questão adicionada às favoritas!' : '☆ Questão removida das favoritas.');
      return;
    }

    const elimBtn = e.target.closest('.btn-eliminate-opt');
    if (elimBtn && activeExamObj && activeSubjectKey) {
      const qIdx = Number(elimBtn.dataset.qIndex);
      const optIdx = Number(elimBtn.dataset.optIndex);
      const dKey = getExamQuestionDraftKey(activeExamObj.questions[qIdx], qIdx);
      const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
      const row = elimBtn.closest('.option-row');
      const radio = row?.querySelector('input[type="radio"]');
      if (radio?.checked) {
        showToast('Desmarque ou troque sua resposta antes de riscar esta alternativa.');
        return;
      }
      if (!appState.examDraftEliminated || typeof appState.examDraftEliminated !== 'object') {
        appState.examDraftEliminated = {};
      }
      if (!appState.examDraftEliminated[draftKey] || typeof appState.examDraftEliminated[draftKey] !== 'object') {
        appState.examDraftEliminated[draftKey] = {};
      }
      const currList = Array.isArray(appState.examDraftEliminated[draftKey][dKey])
        ? [...appState.examDraftEliminated[draftKey][dKey]]
        : [];
      const pos = currList.indexOf(optIdx);
      const willEliminate = pos === -1;
      if (willEliminate) {
        currList.push(optIdx);
      } else {
        currList.splice(pos, 1);
      }
      if (currList.length > 0) {
        appState.examDraftEliminated[draftKey][dKey] = currList;
      } else {
        delete appState.examDraftEliminated[draftKey][dKey];
      }
      examDraftClearedClean = false;
      saveState();

      if (row) row.classList.toggle('is-eliminated', willEliminate);
      elimBtn.setAttribute('aria-pressed', willEliminate ? 'true' : 'false');
      elimBtn.textContent = willEliminate ? '↩️' : '✂️';
      elimBtn.title = willEliminate ? 'Desfazer risco desta alternativa' : 'Riscar alternativa descartada';
      setCurrentExamPill(qIdx);
      updateExamNavAndProgress();
      return;
    }

    const clearBtn = e.target.closest('.btn-clear-question');
    if (clearBtn && activeExamObj && activeSubjectKey) {
      const qIdx = Number(clearBtn.dataset.qIndex);
      const dKey = getExamQuestionDraftKey(activeExamObj.questions[qIdx], qIdx);
      const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
      const form = document.getElementById('exam-form');
      const checked = form?.querySelector(`input[name="q_${qIdx}"]:checked`);
      if (checked) checked.checked = false;
      if (appState.examDrafts && appState.examDrafts[draftKey]) {
        delete appState.examDrafts[draftKey][dKey];
        saveState();
      }
      const wasClearFocused = document.activeElement === clearBtn;
      clearBtn.hidden = true;
      if (wasClearFocused) {
        clearBtn.closest('.question-card')?.querySelector('input[type="radio"]')?.focus({ preventScroll: true });
      }
      setCurrentExamPill(qIdx);
      updateExamNavAndProgress();
      return;
    }

    const flagBtn = e.target.closest('.btn-flag-question');
    if (!flagBtn || !activeExamObj || !activeSubjectKey) return;

    const qIdx = Number(flagBtn.dataset.qIndex);
    const dKey = getExamQuestionDraftKey(activeExamObj.questions[qIdx], qIdx);
    const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
    if (!appState.examDraftFlags || typeof appState.examDraftFlags !== 'object') {
      appState.examDraftFlags = {};
    }
    if (!appState.examDraftFlags[draftKey]) {
      appState.examDraftFlags[draftKey] = {};
    }

    const willFlag = !appState.examDraftFlags[draftKey][dKey];
    if (willFlag) {
      appState.examDraftFlags[draftKey][dKey] = true;
    } else {
      delete appState.examDraftFlags[draftKey][dKey];
    }
    examDraftClearedClean = false;
    saveState();

    const card = flagBtn.closest('.question-card');
    if (card) card.classList.toggle('is-flagged', willFlag);
    flagBtn.classList.toggle('is-flagged', willFlag);
    flagBtn.setAttribute('aria-pressed', willFlag ? 'true' : 'false');
    flagBtn.textContent = willFlag ? '🚩 Marcada p/ revisar' : '🏳️ Revisar depois';
    resetSubmitExamConfirm();
    setCurrentExamPill(qIdx);
    updateExamNavAndProgress();
  });

  document.getElementById('exam-questions-container').addEventListener('change', (e) => {
    if (!activeExamObj || !activeSubjectKey) return;
    const radio = e.target.closest('input[type="radio"]');
    if (radio && radio.name.startsWith('q_')) {
      const qIdx = Number(radio.name.slice(2));
      const dKey = getExamQuestionDraftKey(activeExamObj.questions[qIdx], qIdx);
      const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
      if (!appState.examDrafts || typeof appState.examDrafts !== 'object') {
        appState.examDrafts = {};
      }
      if (!appState.examDrafts[draftKey]) {
        appState.examDrafts[draftKey] = {};
      }
      appState.examDrafts[draftKey][dKey] = Number(radio.value);
      examDraftClearedClean = false;
      saveState();

      const optIdx = Number(radio.value);
      const row = radio.closest('.option-row');
      if (row?.classList.contains('is-eliminated')) {
        row.classList.remove('is-eliminated');
        const elimBtn = row.querySelector('.btn-eliminate-opt');
        if (elimBtn) {
          elimBtn.setAttribute('aria-pressed', 'false');
          elimBtn.textContent = '✂️';
          elimBtn.title = 'Riscar alternativa descartada';
        }
        const elimList = appState.examDraftEliminated?.[draftKey]?.[dKey];
        if (Array.isArray(elimList)) {
          const filtered = elimList.filter((i) => i !== optIdx);
          if (filtered.length > 0) {
            appState.examDraftEliminated[draftKey][dKey] = filtered;
          } else {
            delete appState.examDraftEliminated[draftKey][dKey];
          }
          saveState();
        }
      }

      const card = radio.closest('.question-card');
      if (card) {
        card.classList.remove('is-missing');
        const clearBtn = card.querySelector('.btn-clear-question');
        if (clearBtn) clearBtn.hidden = false;
      }
      setCurrentExamPill(qIdx);
      updateExamNavAndProgress();

      if (examFocusMode && examAutoAdvance && qIdx === examCurrentIndex) {
        clearExamAutoAdvanceTimer();
        examAutoAdvanceTimer = setTimeout(() => {
          examAutoAdvanceTimer = null;
          const examView = document.getElementById('view-exam');
          if (!examView || examView.hidden || !activeExamObj || !examFocusMode || !examAutoAdvance || examCurrentIndex !== qIdx) {
            return;
          }
          const nextUnansweredIdx = findNextUnansweredExamIndex(qIdx);
          if (nextUnansweredIdx !== -1) {
            navigateExamToIndex(nextUnansweredIdx, true);
          } else {
            const submitBtn = document.getElementById('btn-submit-exam');
            submitBtn?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            submitBtn?.focus({ preventScroll: true });
            showToast('✅ Todas as questões respondidas! Clique em Entregar quando estiver pronta.');
          }
        }, 280);
      }
      return;
    }

    updateExamNavAndProgress();
  });

  document.getElementById('exam-questions-container').addEventListener('focusin', (e) => {
    if (!activeExamObj || examFocusMode) return;
    const card = e.target.closest('.question-card');
    if (card && !card.hidden && card.dataset.qIndex !== undefined) {
      setCurrentExamPill(Number(card.dataset.qIndex));
    }
  });

  // Keyboard shortcuts for Exam view
  document.addEventListener('keydown', (e) => {
    const examView = document.getElementById('view-exam');
    if (!examView || examView.hidden || !activeExamObj) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (tag === 'INPUT' && activeEl.type !== 'radio') return;

    const key = e.key.toLowerCase();
    const optionMap = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
    const codeOptionMap = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3 };
    const shiftSymbolMap = { '!': 0, '@': 1, '#': 2, '$': 3 };

    if (e.shiftKey) {
      const elimIdx = e.code in codeOptionMap
        ? codeOptionMap[e.code]
        : key in optionMap
        ? optionMap[key]
        : e.key in shiftSymbolMap
        ? shiftSymbolMap[e.key]
        : undefined;
      if (elimIdx !== undefined) {
        const elimBtn = document.querySelector(`.btn-eliminate-opt[data-q-index="${examCurrentIndex}"][data-opt-index="${elimIdx}"]`);
        if (elimBtn) {
          e.preventDefault();
          elimBtn.click();
        }
        return;
      }
    }

    if (!e.shiftKey && key in optionMap) {
      const optIdx = optionMap[key];
      const radio = document.querySelector(`#exam-form input[name="q_${examCurrentIndex}"][value="${optIdx}"]`);
      if (radio) {
        e.preventDefault();
        radio.checked = true;
        radio.focus({ preventScroll: true });
        radio.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }

    if (key === 'm') {
      e.preventDefault();
      const flaggedBtn = document.getElementById('exam-flagged-status');
      if (flaggedBtn && !flaggedBtn.hidden) {
        flaggedBtn.click();
      } else {
        showToast('🏳️ Nenhuma questão marcada para revisar.');
      }
      return;
    }

    if (key === 'r') {
      const flagBtn = document.querySelector(`.question-card[data-q-index="${examCurrentIndex}"] .btn-flag-question`);
      if (flagBtn) {
        e.preventDefault();
        flagBtn.click();
      }
      return;
    }

    if (key === 'f') {
      const starBtn = document.querySelector(`.question-card[data-q-index="${examCurrentIndex}"] .btn-star-exam-q`);
      if (starBtn) {
        e.preventDefault();
        starBtn.click();
      }
      return;
    }

    if (key === 'c') {
      const clearBtn = document.querySelector(`.question-card[data-q-index="${examCurrentIndex}"] .btn-clear-question`);
      if (clearBtn && !clearBtn.hidden) {
        e.preventDefault();
        clearBtn.click();
      }
      return;
    }

    if (e.key === 'Enter' && activeEl?.type === 'radio') {
      e.preventDefault();
      clearExamAutoAdvanceTimer();
      const radioIdx = activeEl.name?.startsWith('q_') ? Number(activeEl.name.slice(2)) : NaN;
      const baseIdx = !Number.isNaN(radioIdx) && radioIdx >= 0 && radioIdx < activeExamObj.questions.length
        ? radioIdx
        : examCurrentIndex;
      if (typeof activeEl.blur === 'function') {
        activeEl.blur();
      }
      if (baseIdx + 1 < activeExamObj.questions.length) {
        navigateExamToIndex(baseIdx + 1, true);
      } else {
        const nextUnansweredIdx = findNextUnansweredExamIndex(baseIdx);
        if (nextUnansweredIdx !== -1 && nextUnansweredIdx !== baseIdx) {
          navigateExamToIndex(nextUnansweredIdx, true);
        } else {
          const submitBtn = document.getElementById('btn-submit-exam');
          submitBtn?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          submitBtn?.focus({ preventScroll: true });
          if (nextUnansweredIdx === -1) {
            showToast('✅ Todas as questões respondidas! Clique em Entregar quando estiver pronta.');
          }
        }
      }
      return;
    }

    if (key === 'v') {
      const focusBtn = document.getElementById('btn-toggle-exam-focus');
      if (focusBtn && !focusBtn.disabled) {
        e.preventDefault();
        focusBtn.click();
      }
      return;
    }

    if (key === 'p') {
      e.preventDefault();
      document.getElementById('btn-toggle-exam-timer')?.click();
      return;
    }

    if (key === 'n') {
      e.preventDefault();
      const jumpBtn = document.getElementById('exam-jump-unanswered');
      if (jumpBtn && !jumpBtn.hidden) {
        jumpBtn.click();
      } else {
        showToast('✅ Todas as questões já estão respondidas!');
      }
      return;
    }

    if (e.key === '[' || (e.key === 'ArrowLeft' && activeEl?.type !== 'radio')) {
      e.preventDefault();
      navigateExamToIndex(examCurrentIndex - 1, true);
    } else if (e.key === ']' || (e.key === 'ArrowRight' && activeEl?.type !== 'radio')) {
      e.preventDefault();
      navigateExamToIndex(examCurrentIndex + 1, true);
    }
  });

  document.getElementById('exam-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeExamObj) return;

    const form = e.target;
    const qNav = document.getElementById('exam-question-nav');
    const userAnswers = [];
    const missingIndices = [];

    for (let i = 0; i < activeExamObj.questions.length; i++) {
      const card = form.querySelector(`.question-card[data-q-index="${i}"]`);
      const pill = qNav?.querySelector(`.exam-nav-pill[data-q-index="${i}"]`);
      const checked = form.querySelector(`input[name="q_${i}"]:checked`);
      if (!checked) {
        missingIndices.push(i);
        if (card) card.classList.add('is-missing');
        if (pill) pill.classList.add('is-missing');
      } else {
        if (card) card.classList.remove('is-missing');
        if (pill) pill.classList.remove('is-missing');
        userAnswers.push(Number(checked.value));
      }
    }

    if (missingIndices.length > 0) {
      const msgEl = document.getElementById('exam-incomplete-msg');
      msgEl.textContent = `⚠️ Falta responder a(s) questão(ões): ${missingIndices.map((idx) => idx + 1).join(', ')}`;
      msgEl.hidden = false;
      navigateExamToIndex(missingIndices[0], true);
      return;
    }

    const draftKey = activeSubjectKey ? `${activeSubjectKey}:${activeExamObj.id}` : '';
    const savedFlags = (draftKey && appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    const flaggedNumbers = [];
    activeExamObj.questions.forEach((q, idx) => {
      if (savedFlags[getExamQuestionDraftKey(q, idx)]) {
        flaggedNumbers.push(`Q${idx + 1}`);
      }
    });
    const flaggedCount = flaggedNumbers.length;
    const btnSubmit = document.getElementById('btn-submit-exam');
    if (flaggedCount > 0 && btnSubmit && btnSubmit.dataset.confirmPending !== 'true') {
      const flaggedListLabel = flaggedNumbers.join(', ');
      btnSubmit.dataset.confirmPending = 'true';
      btnSubmit.textContent = `⚠️ Marcada(s): ${flaggedListLabel} — Clique de novo para entregar`;
      btnSubmit.classList.add('is-confirming');
      showToast(`🚩 Você marcou ${flaggedListLabel} para revisar. Clique novamente para entregar mesmo assim.`);
      if (submitConfirmTimer) clearTimeout(submitConfirmTimer);
      submitConfirmTimer = setTimeout(resetSubmitExamConfirm, 5000);
      return;
    }

    resetSubmitExamConfirm();
    clearExamAutoAdvanceTimer();
    examPausedByDialog = false;
    const durationSeconds = Math.max(1, getElapsedExamSeconds());
    stopExamTimer();
    examStartedAt = null;
    examTimerPaused = false;
    if (examSessionMode === 'errors') {
      gradeAndShowErrorDrillResult(userAnswers, durationSeconds);
    } else if (examSessionMode === 'practice') {
      gradeAndShowPracticeResult(userAnswers, durationSeconds);
    } else {
      gradeAndShowExamResult(userAnswers, durationSeconds);
    }
  });

  function updateToggleAllExplanationsBtn() {
    const reviewContainer = document.getElementById('result-review-container');
    const toggleBtn = document.getElementById('btn-toggle-all-explanations');
    if (!reviewContainer || !toggleBtn) return;
    const visibleDetails = Array.from(reviewContainer.querySelectorAll('.review-q-card:not([hidden]) details'));
    toggleBtn.disabled = visibleDetails.length === 0;
    const anyClosed = visibleDetails.some((d) => !d.open);
    toggleBtn.textContent = anyClosed ? '📖 Abrir comentários' : '🙈 Recolher comentários';
  }

  function setCurrentResultPill(qIndex) {
    const numIdx = Number(qIndex);
    if (!Number.isNaN(numIdx) && numIdx >= 0) {
      activeResultCurrentIndex = numIdx;
    }
    const resultNav = document.getElementById('result-question-nav');
    if (!resultNav) return;
    for (const pill of resultNav.querySelectorAll('.exam-nav-pill')) {
      const isCurrent = pill.dataset.qIndex === String(activeResultCurrentIndex);
      pill.classList.toggle('is-current', isCurrent);
      if (isCurrent) {
        pill.setAttribute('aria-current', 'location');
      } else {
        pill.removeAttribute('aria-current');
      }
    }
  }

  function applyResultFocusLayout() {
    const reviewContainer = document.getElementById('result-review-container');
    if (!reviewContainer) return;
    const allCards = Array.from(reviewContainer.querySelectorAll('.review-q-card'));
    const visibleCards = allCards.filter((c) => !c.hidden);
    const totalVisible = visibleCards.length;
    const canFocus = totalVisible > 1;
    const isFocusActive = resultFocusMode && canFocus;

    let currentPos = visibleCards.findIndex((c) => Number(c.dataset.qIndex) === activeResultCurrentIndex);
    if (isFocusActive && currentPos === -1 && visibleCards[0]) {
      setCurrentResultPill(visibleCards[0].dataset.qIndex);
      currentPos = 0;
    }

    for (const card of allCards) {
      const hideForFocus = isFocusActive && !card.hidden && Number(card.dataset.qIndex) !== activeResultCurrentIndex;
      card.classList.toggle('is-focus-hidden', hideForFocus);
    }
    const focusedResultCard = document.activeElement?.closest?.('.review-q-card');
    if (focusedResultCard && (focusedResultCard.hidden || focusedResultCard.classList.contains('is-focus-hidden')) && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    const btnToggle = document.getElementById('btn-toggle-result-focus');
    if (btnToggle) {
      btnToggle.textContent = isFocusActive ? '📄 Ver todas' : '🎯 1 por vez';
      btnToggle.disabled = !canFocus;
      btnToggle.setAttribute('aria-pressed', isFocusActive ? 'true' : 'false');
    }

    const pager = document.getElementById('result-focus-pager');
    const prevBtn = document.getElementById('btn-result-prev-q');
    const nextBtn = document.getElementById('btn-result-next-q');
    const posEl = document.getElementById('result-focus-pos');
    if (pager) pager.hidden = !isFocusActive;
    if (isFocusActive && currentPos >= 0) {
      const activeCard = visibleCards[currentPos];
      const statusLabel = activeCard.classList.contains('is-correct') ? '✅ Acertou' : '❌ Errou';
      if (posEl) {
        posEl.textContent = `Questão ${Number(activeCard.dataset.qIndex) + 1} (${currentPos + 1} de ${totalVisible}) • ${statusLabel}`;
      }
      if (prevBtn) prevBtn.disabled = currentPos <= 0;
      if (nextBtn) nextBtn.disabled = currentPos >= totalVisible - 1;
    }
  }

  function setupResultVisibilityObserver() {
    if (resultVisibleObserver) {
      resultVisibleObserver.disconnect();
      resultVisibleObserver = null;
    }
    if (resultFocusMode) return;
    const reviewContainer = document.getElementById('result-review-container');
    if (!reviewContainer || typeof IntersectionObserver === 'undefined') return;

    resultVisibleObserver = new IntersectionObserver(
      (entries) => {
        if (Date.now() < suppressResultObserverUntil) return;
        let bestEntry = null;
        for (const entry of entries) {
          if (entry.isIntersecting && !entry.target.hidden && (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio)) {
            bestEntry = entry;
          }
        }
        if (bestEntry) {
          setCurrentResultPill(bestEntry.target.dataset.qIndex);
        }
      },
      { rootMargin: '-25% 0px -50% 0px', threshold: [0.1, 0.4, 0.7] }
    );

    for (const card of reviewContainer.querySelectorAll('.review-q-card:not([hidden])')) {
      resultVisibleObserver.observe(card);
    }
  }

  function navigateResultToStep(delta) {
    const reviewContainer = document.getElementById('result-review-container');
    if (!reviewContainer) return;
    const visibleCards = Array.from(reviewContainer.querySelectorAll('.review-q-card:not([hidden])'));
    if (visibleCards.length === 0) return;

    const currentPos = visibleCards.findIndex((c) => Number(c.dataset.qIndex) === activeResultCurrentIndex);
    const nextPos = currentPos === -1
      ? (delta >= 0 ? 0 : visibleCards.length - 1)
      : Math.max(0, Math.min(visibleCards.length - 1, currentPos + delta));
    const targetCard = visibleCards[nextPos];
    if (!targetCard) return;
    suppressResultObserverUntil = Date.now() + 700;
    setCurrentResultPill(targetCard.dataset.qIndex);
    applyResultFocusLayout();
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function updateStarWrongQuestionsBtn() {
    const btn = document.getElementById('btn-star-wrong-questions');
    const reviewContainer = document.getElementById('result-review-container');
    if (!btn || !reviewContainer) return;
    const unstarredWrong = Array.from(reviewContainer.querySelectorAll('.review-q-card.is-wrong:not([hidden])'))
      .filter((card) => card.dataset.starred !== 'true');
    btn.hidden = unstarredWrong.length === 0;
    if (unstarredWrong.length > 0) {
      btn.textContent = `⭐ Favoritar ${unstarredWrong.length} erro(s)`;
    }
  }

  function formatQuestionSourceSuffix(q, idx, fallbackHeaderTitle = '') {
    const parts = [];
    if (q?._sourceExamTitle && q._sourceExamTitle !== fallbackHeaderTitle) {
      parts.push(q._sourceExamTitle);
    }
    if (q?._sourceNumber && Number(q._sourceNumber) !== idx + 1) {
      parts.push(`orig. Q${q._sourceNumber}`);
    }
    return parts.length > 0 ? ` (${parts.join(' • ')})` : '';
  }

  function updateResultStarredFilterCount() {
    const reviewContainer = document.getElementById('result-review-container');
    const btnStarred = document.getElementById('btn-filter-starred');
    if (!reviewContainer || !btnStarred) return;
    const starredCount = reviewContainer.querySelectorAll('.review-q-card[data-starred="true"]').length;
    btnStarred.textContent = `⭐ Favoritas (${starredCount})`;
    btnStarred.disabled = starredCount === 0;
    if (starredCount === 0 && btnStarred.classList.contains('primary')) {
      applyResultReviewFilter('all');
    }
  }

  function getActiveResultFilterSummary(defaultAllLabel = 'Todas') {
    const subjects = getSubjectsMap();
    const filterLabel = activeResultFilterMode === 'wrong'
      ? 'Apenas Erros'
      : activeResultFilterMode === 'pending'
      ? '⚠️ Pendentes'
      : activeResultFilterMode === 'starred'
      ? '⭐ Favoritas'
      : activeResultFilterMode === 'flagged'
      ? '🚩 Marcadas'
      : defaultAllLabel;
    const subjLabel = activeResultSubjectFilter !== 'all'
      ? ` • ${subjects[activeResultSubjectFilter]?.title || activeResultSubjectFilter}`
      : '';
    const rawSearch = (document.getElementById('result-search-input')?.value || '').trim();
    const searchLabel = rawSearch ? ` • Busca: "${rawSearch}"` : '';
    return {
      filterLabel,
      subjLabel,
      searchLabel,
      combinedLabel: `${filterLabel}${subjLabel}${searchLabel}`,
    };
  }

  function updateResultSearchHighlights(normSearch) {
    const reviewContainer = document.getElementById('result-review-container');
    if (!reviewContainer || !activeResultReviewContext?.examObj) return;
    const questions = activeResultReviewContext.examObj.questions || [];
    for (const card of reviewContainer.querySelectorAll('.review-q-card')) {
      const qIdx = Number(card.dataset.qIndex);
      const q = questions[qIdx];
      if (!q) continue;
      const qTextEl = card.querySelector('.question-text');
      if (qTextEl) {
        qTextEl.innerHTML = highlightSearchMatch(q.text, normSearch);
      }
      for (const optLi of card.querySelectorAll('.review-opt-item[data-opt-idx]')) {
        const optIdx = Number(optLi.dataset.optIdx);
        const optSpan = optLi.querySelector('.review-opt-text');
        if (optSpan && q.options?.[optIdx] !== undefined) {
          optSpan.innerHTML = highlightSearchMatch(q.options[optIdx], normSearch);
        }
      }
      const expEl = card.querySelector('.review-exp-text');
      if (expEl) {
        expEl.innerHTML = highlightSearchMatch(q.explanation || '', normSearch);
      }
      if (normSearch && !card.hidden) {
        const expTextNorm = normalizeSearchText(q.explanation || '');
        const bodyTextNorm = normalizeSearchText(`${q.text} ${(q.options || []).join(' ')}`);
        if (expTextNorm.includes(normSearch) && !bodyTextNorm.includes(normSearch)) {
          const detailsEl = card.querySelector('details');
          if (detailsEl && !detailsEl.open) {
            detailsEl.open = true;
          }
        }
      }
    }
  }

  function applyResultReviewFilter(filterMode) {
    const reviewContainer = document.getElementById('result-review-container');
    const resultNav = document.getElementById('result-question-nav');
    const btnAll = document.getElementById('btn-filter-all');
    const btnWrong = document.getElementById('btn-filter-wrong');
    const btnPending = document.getElementById('btn-filter-pending');
    const btnStarred = document.getElementById('btn-filter-starred');
    const btnFlagged = document.getElementById('btn-filter-flagged');
    if (!reviewContainer || !btnAll || !btnWrong) return;

    const mode = filterMode === 'wrong' || filterMode === 'pending' || filterMode === 'starred' || filterMode === 'flagged'
      ? filterMode
      : 'all';
    activeResultFilterMode = mode;
    btnAll.className = mode === 'all' ? 'btn-sm primary' : 'btn-sm outline secondary';
    btnWrong.className = mode === 'wrong' ? 'btn-sm primary' : 'btn-sm outline secondary';
    if (btnPending) {
      btnPending.className = mode === 'pending' ? 'btn-sm primary' : 'btn-sm outline secondary';
    }
    if (btnStarred) {
      btnStarred.className = mode === 'starred' ? 'btn-sm primary' : 'btn-sm outline secondary';
    }
    if (btnFlagged) {
      btnFlagged.className = mode === 'flagged' ? 'btn-sm primary' : 'btn-sm outline secondary';
    }

    const breakdownEl = document.getElementById('result-subject-breakdown');
    if (breakdownEl) {
      for (const chip of breakdownEl.querySelectorAll('.result-subject-chip[data-subj-key]')) {
        const isActive = activeResultSubjectFilter !== 'all' && chip.dataset.subjKey === activeResultSubjectFilter;
        chip.classList.toggle('is-active', isActive);
        chip.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }
    }

    const normSearch = normalizeSearchText(resultSearchQuery);
    let visibleCount = 0;
    for (const card of reviewContainer.querySelectorAll('.review-q-card')) {
      const matchesSubject = activeResultSubjectFilter === 'all' || card.dataset.subjKey === activeResultSubjectFilter;
      let matchesMode = true;
      if (mode === 'wrong') {
        matchesMode = !card.classList.contains('is-correct');
      } else if (mode === 'pending') {
        matchesMode = card.dataset.pending === 'true';
      } else if (mode === 'starred') {
        matchesMode = card.dataset.starred === 'true';
      } else if (mode === 'flagged') {
        matchesMode = card.dataset.flagged === 'true';
      }
      const matchesSearch = !normSearch || (card.dataset.searchText || '').includes(normSearch);
      const isHidden = !(matchesSubject && matchesMode && matchesSearch);
      card.hidden = isHidden;
      if (!isHidden) visibleCount++;
      const pill = resultNav?.querySelector(`.exam-nav-pill[data-q-index="${card.dataset.qIndex}"]`);
      if (pill) {
        pill.classList.toggle('is-filtered-out', isHidden);
      }
    }
    const totalCardsCount = reviewContainer.querySelectorAll('.review-q-card').length;
    const emptyEl = document.getElementById('result-filter-empty');
    if (emptyEl) {
      emptyEl.hidden = visibleCount > 0;
    }
    const copyVisibleBtn = document.getElementById('btn-copy-visible-result');
    if (copyVisibleBtn) {
      copyVisibleBtn.disabled = visibleCount === 0;
    }
    const practiceVisibleBtn = document.getElementById('btn-practice-visible-result');
    if (practiceVisibleBtn) {
      practiceVisibleBtn.disabled = visibleCount === 0;
      practiceVisibleBtn.textContent = `🎯 Treinar visíveis (${visibleCount})`;
    }
    const printResultBtn = document.getElementById('btn-print-exam-result');
    if (printResultBtn) {
      printResultBtn.disabled = visibleCount === 0;
    }
    const statusEl = document.getElementById('result-filter-status');
    if (statusEl) {
      const hasActiveFilter = mode !== 'all' || activeResultSubjectFilter !== 'all' || Boolean(normSearch);
      if (hasActiveFilter && visibleCount > 0) {
        const subjects = getSubjectsMap();
        const parts = [];
        if (mode === 'wrong') parts.push('Apenas Erros');
        else if (mode === 'pending') parts.push('⚠️ Pendentes');
        else if (mode === 'starred') parts.push('⭐ Favoritas');
        else if (mode === 'flagged') parts.push('🚩 Marcadas');
        if (activeResultSubjectFilter !== 'all') {
          parts.push(subjects[activeResultSubjectFilter]?.title || activeResultSubjectFilter);
        }
        const rawSearch = (document.getElementById('result-search-input')?.value || '').trim();
        if (rawSearch) {
          parts.push(`Busca: "${rawSearch}"`);
        }
        statusEl.innerHTML = `<span>🔍 Filtro ativo (<strong>${escapeHtml(parts.join(' • '))}</strong>): exibindo <strong>${visibleCount}</strong> de <strong>${totalCardsCount}</strong> questão(ões)</span><button type="button" class="outline secondary btn-xs" id="btn-status-clear-filters">🔄 Mostrar todas</button>`;
        statusEl.hidden = false;
      } else {
        statusEl.innerHTML = '';
        statusEl.hidden = true;
      }
    }
    const firstVisibleCard = reviewContainer.querySelector('.review-q-card:not([hidden])');
    const currentCard = reviewContainer.querySelector(`.review-q-card[data-q-index="${activeResultCurrentIndex}"]`);
    if (currentCard && !currentCard.hidden) {
      setCurrentResultPill(activeResultCurrentIndex);
    } else if (firstVisibleCard) {
      setCurrentResultPill(firstVisibleCard.dataset.qIndex);
    }
    updateResultSearchHighlights(normSearch);
    applyResultFocusLayout();
    setupResultVisibilityObserver();
    updateToggleAllExplanationsBtn();
    updateStarWrongQuestionsBtn();
  }

  function resetAllResultFilters() {
    activeResultSubjectFilter = 'all';
    resultSearchQuery = '';
    const searchInput = document.getElementById('result-search-input');
    if (searchInput) searchInput.value = '';
    applyResultReviewFilter('all');
  }

  document.getElementById('result-search-input')?.addEventListener('input', (e) => {
    resultSearchQuery = e.target.value || '';
    applyResultReviewFilter(activeResultFilterMode);
  });

  document.getElementById('result-search-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (e.target.value) {
        resultSearchQuery = '';
        e.target.value = '';
        applyResultReviewFilter(activeResultFilterMode);
      } else {
        e.target.blur();
      }
    } else if (e.key === 'Enter') {
      const firstVisibleCard = document.querySelector('#result-review-container .review-q-card:not([hidden])');
      if (firstVisibleCard) {
        e.preventDefault();
        suppressResultObserverUntil = Date.now() + 700;
        setCurrentResultPill(firstVisibleCard.dataset.qIndex);
        applyResultFocusLayout();
        firstVisibleCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        e.target.blur();
      }
    }
  });

  document.getElementById('btn-clear-result-filters')?.addEventListener('click', () => {
    resetAllResultFilters();
  });

  document.getElementById('result-filter-status')?.addEventListener('click', (e) => {
    if (e.target.closest('#btn-status-clear-filters')) {
      resetAllResultFilters();
    }
  });

  document.getElementById('result-filter-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn || btn.disabled) return;
    applyResultReviewFilter(btn.dataset.filter);
  });

  document.getElementById('btn-toggle-result-focus')?.addEventListener('click', () => {
    const savedIndex = activeResultCurrentIndex;
    resultFocusMode = !resultFocusMode;
    appState.resultFocusMode = resultFocusMode;
    saveState();
    applyResultFocusLayout();
    suppressResultObserverUntil = Date.now() + 700;
    setupResultVisibilityObserver();
    if (resultFocusMode) {
      const activeCard = document.querySelector(`#result-review-container .review-q-card[data-q-index="${activeResultCurrentIndex}"]:not([hidden])`);
      activeCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      const card = document.querySelector(`#result-review-container .review-q-card[data-q-index="${savedIndex}"]:not([hidden])`);
      card?.scrollIntoView({ behavior: 'auto', block: 'center' });
      setCurrentResultPill(savedIndex);
    }
  });

  document.getElementById('btn-result-prev-q')?.addEventListener('click', () => {
    navigateResultToStep(-1);
  });

  document.getElementById('btn-result-next-q')?.addEventListener('click', () => {
    navigateResultToStep(1);
  });

  document.getElementById('btn-toggle-all-explanations')?.addEventListener('click', () => {
    const reviewContainer = document.getElementById('result-review-container');
    if (!reviewContainer) return;
    const visibleDetails = Array.from(reviewContainer.querySelectorAll('.review-q-card:not([hidden]) details'));
    if (visibleDetails.length === 0) return;
    const shouldOpen = visibleDetails.some((d) => !d.open);
    for (const d of visibleDetails) {
      d.open = shouldOpen;
    }
    updateToggleAllExplanationsBtn();
  });

  function buildVisibleResultReviewText() {
    if (!activeResultReviewContext) return '';
    const { subj, examObj, userAnswers, hasUserAnswers, wrongById, wrongByNum, score } = activeResultReviewContext;
    const letters = ['A', 'B', 'C', 'D'];
    const totalQ = examObj.questions.length;
    const reviewContainer = document.getElementById('result-review-container');
    const visibleIndices = Array.from(reviewContainer?.querySelectorAll('.review-q-card:not([hidden])') || [])
      .map((el) => Number(el.dataset.qIndex))
      .filter((n) => !Number.isNaN(n));
    if (visibleIndices.length === 0) return '';

    const { combinedLabel } = getActiveResultFilterSummary('Todas');

    const lines = [
      `📝 *GABARITO COMENTADO — ${subj.title.toUpperCase()} (${examObj.title})*`,
      `Nota: ${score}/${totalQ} • Filtro: ${combinedLabel} (${visibleIndices.length} questão(ões))`,
      '',
    ];

    for (const idx of visibleIndices) {
      const q = examObj.questions[idx];
      if (!q) continue;
      const userAns = hasUserAnswers ? userAnswers[idx] : null;
      const isRight = hasUserAnswers
        ? userAns === q.correct
        : !(wrongById.has(q.id) || wrongByNum.has(idx + 1));
      lines.push(`*Q${idx + 1}${formatQuestionSourceSuffix(q, idx, examObj?.title)}:* ${q.text}`);
      if (hasUserAnswers && q.options?.[userAns] !== undefined) {
        if (isRight) {
          lines.push(`✅ Marquei e acertei: ${letters[userAns]}) ${q.options[userAns]}`);
        } else {
          lines.push(`❌ Marquei: ${letters[userAns]}) ${q.options[userAns]}`);
          lines.push(`✅ Gabarito: ${letters[q.correct]}) ${q.options?.[q.correct] || ''}`);
        }
      } else {
        lines.push(`✅ Gabarito: ${letters[q.correct]}) ${q.options?.[q.correct] || ''}`);
      }
      if (q.explanation) {
        lines.push(`💡 ${q.explanation}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }

  function enrichQuestionForPractice(q, idx, subjKey, subj, examObj) {
    const baseExamId = examObj?._sourceExamId || examObj?.id;
    const targetSubjKey = q._subjKey || subjKey;
    const rawKey = q._rawErrorKey || getExamQuestionKey(q, baseExamId, idx + 1);
    return {
      ...q,
      _subjKey: targetSubjKey,
      _subjTitle: q._subjTitle || subj?.title,
      _rawErrorKey: rawKey,
      _practiceKey: q._practiceKey || `${targetSubjKey}:${rawKey}`,
      _sourceNumber: q._sourceNumber || (idx + 1),
      _sourceExamTitle: q._sourceExamTitle || (subjKey === 'mixed' ? undefined : examObj?.title),
    };
  }

  document.getElementById('btn-copy-visible-result')?.addEventListener('click', async () => {
    const text = buildVisibleResultReviewText();
    if (!text) return;
    const copied = await copyTextToClipboard(text);
    showToast(copied ? '📋 Questões visíveis copiadas para revisar!' : '⚠️ Não foi possível copiar automaticamente.');
  });

  document.getElementById('btn-practice-visible-result')?.addEventListener('click', () => {
    if (!activeResultReviewContext) return;
    const { subjKey, subj, examObj } = activeResultReviewContext;
    const reviewContainer = document.getElementById('result-review-container');
    const visibleIndices = Array.from(reviewContainer?.querySelectorAll('.review-q-card:not([hidden])') || [])
      .map((el) => Number(el.dataset.qIndex))
      .filter((n) => !Number.isNaN(n));
    if (visibleIndices.length === 0) return;

    const questionsToPractice = visibleIndices
      .map((idx) => {
        const q = examObj.questions[idx];
        return q ? enrichQuestionForPractice(q, idx, subjKey, subj, examObj) : null;
      })
      .filter(Boolean);
    if (questionsToPractice.length === 0) return;

    const { combinedLabel } = getActiveResultFilterSummary('Todas');
    openCustomExamPractice(questionsToPractice, {
      id: 'result-visible-practice',
      subjTitle: '🎯 Treino do Gabarito',
      title: `${examObj.title} (${questionsToPractice.length} Q)`,
      attemptLabel: `🎯 Recorte: ${combinedLabel} (${questionsToPractice.length} questão(ões)) • Sem gastar tentativas`,
      noticeHtml: `🎯 <strong>Treino do Gabarito (${escapeHtml(combinedLabel)}):</strong> Pratique exatamente as questões filtradas sem gastar tentativas do dia. Acertos também dão baixa nas pendências!`,
    });
  });

  document.getElementById('btn-print-exam-result')?.addEventListener('click', () => {
    const printArea = document.getElementById('print-study-guide-area');
    if (!printArea || !activeResultReviewContext) return;
    printArea.innerHTML = buildExamResultPrintHtml();
    window.print();
  });

  function buildSingleQuestionWhatsAppText({ subj, examObj, q, idx, userAns, hasUserAnswers }) {
    const letters = ['A', 'B', 'C', 'D'];
    const lines = [];
    const headerTitle = examObj?.title || q._sourceExamTitle || 'Revisão';
    const sourceSuffix = formatQuestionSourceSuffix(q, idx, headerTitle);
    lines.push(`❓ *DÚVIDA DE PROVA — ${subj.title.toUpperCase()} (${headerTitle})*`);
    lines.push(`*Q${idx + 1}${sourceSuffix}:* ${q.text}`);
    if (hasUserAnswers && q.options?.[userAns] !== undefined) {
      if (userAns === q.correct) {
        lines.push(`✅ Marquei e acertei: ${letters[userAns]}) ${q.options[userAns]} (fiquei com dúvida)`);
      } else {
        lines.push(`❌ Marquei: ${letters[userAns]}) ${q.options[userAns]}`);
        lines.push(`✅ Gabarito: ${letters[q.correct]}) ${q.options?.[q.correct] || ''}`);
      }
    } else {
      lines.push(`✅ Gabarito: ${letters[q.correct]}) ${q.options?.[q.correct] || ''}`);
    }
    if (q.explanation) {
      lines.push(`💡 Comentário: ${q.explanation}`);
    }
    return lines.join('\n');
  }

  function buildExamErrorsWhatsAppText({ subj, examObj, score, userAnswers, wrongQuestions }) {
    const letters = ['A', 'B', 'C', 'D'];
    const totalQ = examObj.questions.length;
    const hasUserAnswers = Array.isArray(userAnswers) && userAnswers.length === totalQ;
    const wrongById = new Set((wrongQuestions || []).map((w) => w.id).filter(Boolean));
    const wrongByNum = new Set((wrongQuestions || []).map((w) => Number(w.number)).filter((n) => !Number.isNaN(n)));

    const lines = [];
    lines.push(`❓ *DÚVIDA DE PROVA — ${subj.title.toUpperCase()} (${examObj.title})*`);
    lines.push(`Nota: ${score}/${totalQ}`);
    lines.push('');

    examObj.questions.forEach((q, idx) => {
      const userAns = hasUserAnswers ? userAnswers[idx] : null;
      const isRight = hasUserAnswers
        ? userAns === q.correct
        : !(wrongById.has(q.id) || wrongByNum.has(idx + 1));
      if (isRight) return;

      lines.push(`*Q${idx + 1}${formatQuestionSourceSuffix(q, idx, examObj?.title)}:* ${q.text}`);
      if (hasUserAnswers && q.options[userAns] !== undefined) {
        lines.push(`❌ Marquei: ${letters[userAns]}) ${q.options[userAns]}`);
      }
      lines.push(`✅ Gabarito: ${letters[q.correct]}) ${q.options[q.correct]}`);
      if (q.explanation) {
        lines.push(`💡 Comentário: ${q.explanation}`);
      }
      lines.push('');
    });

    return lines.join('\n').trim();
  }

  function getExamScoreComparisonNote(subjKey, examObj, score, excludeHistoryIndex = null) {
    if (!subjKey || subjKey === 'mixed' || !examObj || examObj._isSpecificErrors || examObj._skipComparison) return '';
    const st = appState.subjects?.[subjKey];
    const history = Array.isArray(st?.examHistory) ? st.examHistory : [];
    const baseExamId = examObj._sourceExamId || examObj.id;
    const baseExamTitle = examObj._sourceExamTitle || examObj.title;
    const prevAttempts = history.filter((h, idx) => {
      if (typeof excludeHistoryIndex === 'number' && idx >= excludeHistoryIndex) return false;
      return h.examId === baseExamId || (baseExamTitle && h.examTitle === baseExamTitle);
    });
    if (prevAttempts.length === 0) return '';

    const lastPrevScore = prevAttempts[prevAttempts.length - 1].score;
    const bestPrevScore = Math.max(...prevAttempts.map((h) => Number(h.score) || 0));
    const totalQ = examObj.questions?.length || 10;
    const diffFromLast = score - lastPrevScore;
    if (score > bestPrevScore) {
      return `🏆 Novo recorde nesta prova! (+${score - bestPrevScore} pt(s) acima do melhor ${bestPrevScore}/${totalQ})`;
    }
    if (diffFromLast > 0) {
      return `📈 Evolução: +${diffFromLast} pt(s) vs. tentativa anterior (${lastPrevScore}/${totalQ})`;
    }
    if (score === bestPrevScore && score >= Math.ceil(totalQ * 0.8)) {
      return `🔁 Manteve sua melhor nota nesta prova (${bestPrevScore}/${totalQ})`;
    }
    if (diffFromLast === 0) {
      return `➖ Mesma nota da tentativa anterior (${lastPrevScore}/${totalQ})`;
    }
    return `📊 Tentativa anterior: ${lastPrevScore}/${totalQ} • Melhor nota: ${bestPrevScore}/${totalQ}`;
  }

  function collectPendingExamErrorKeySet() {
    const subjects = getSubjectsMap();
    const pendingSet = new Set();
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects?.[key];
      if (!subj || !st) continue;
      for (const q of getPendingExamErrorQuestions(subj, st)) {
        pendingSet.add(`${key}:${q._errorKey}`);
      }
    }
    return pendingSet;
  }

  function collectResultSubjectStats({ subjKey, subj, examObj, userAnswers, hasUserAnswers, wrongById, wrongByNum }) {
    const subjects = getSubjectsMap();
    const orderKeys = ['quimica', 'biologia', 'fisica'];
    const bySubj = new Map();

    (examObj?.questions || []).forEach((q, idx) => {
      const targetKey = q._subjKey || subjKey || 'mixed';
      const title = q._subjTitle || subjects[targetKey]?.title || subj?.title || 'Ciências';
      if (!bySubj.has(targetKey)) {
        bySubj.set(targetKey, { subjKey: targetKey, title, correct: 0, total: 0 });
      }
      const entry = bySubj.get(targetKey);
      entry.total += 1;
      const userAns = hasUserAnswers ? userAnswers[idx] : null;
      const isRight = hasUserAnswers
        ? userAns === q.correct
        : !(wrongById.has(q.id) || wrongByNum.has(idx + 1));
      if (isRight) entry.correct += 1;
    });

    const stats = Array.from(bySubj.values());
    stats.sort((a, b) => {
      const idxA = orderKeys.indexOf(a.subjKey);
      const idxB = orderKeys.indexOf(b.subjKey);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
    return stats;
  }

  function buildExamResultPrintHtml() {
    if (!activeResultReviewContext) return '';
    const { subjKey, subj, examObj, userAnswers, hasUserAnswers, wrongById, wrongByNum, score, durationSeconds } = activeResultReviewContext;
    const letters = ['A', 'B', 'C', 'D'];
    const totalQ = examObj.questions.length;
    const reviewContainer = document.getElementById('result-review-container');
    const visibleIndices = new Set(
      Array.from(reviewContainer?.querySelectorAll('.review-q-card:not([hidden])') || [])
        .map((el) => Number(el.dataset.qIndex))
        .filter((n) => !Number.isNaN(n))
    );
    const { combinedLabel } = getActiveResultFilterSummary('Todas as questões');
    const subjectStats = collectResultSubjectStats({ subjKey, subj, examObj, userAnswers, hasUserAnswers, wrongById, wrongByNum });
    const breakdownLineHtml = subjectStats.length >= 2
      ? `<p class="print-guide-breakdown">Raio-X por frente: ${subjectStats.map((s) => `${escapeHtml(s.title)}: ${s.correct}/${s.total} (${s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0}%)`).join(' • ')}</p>`
      : '';
    const durPart = typeof durationSeconds === 'number' && durationSeconds > 0
      ? ` • Tempo: ${formatDuration(durationSeconds)}`
      : '';

    const itemsHtml = examObj.questions
      .map((q, idx) => {
        if (!visibleIndices.has(idx)) return '';
        const userAns = hasUserAnswers ? userAnswers[idx] : null;
        const isRight = hasUserAnswers
          ? userAns === q.correct
          : !(wrongById.has(q.id) || wrongByNum.has(idx + 1));
        const optsHtml = Array.isArray(q.options)
          ? `<ul class="print-guide-opts">
              ${q.options
                .map((optText, optIdx) => {
                  const isCorrectOpt = optIdx === q.correct;
                  const isUserWrong = hasUserAnswers && userAns === optIdx && !isCorrectOpt;
                  const cls = isCorrectOpt ? 'is-correct' : isUserWrong ? 'is-user-wrong' : '';
                  const mark = isCorrectOpt ? ' ✅' : isUserWrong ? ' ❌ (sua resposta)' : '';
                  return `<li class="${cls}">${letters[optIdx]}) ${escapeHtml(optText)}${mark}</li>`;
                })
                .join('')}
            </ul>`
          : '';
        return `
          <div class="print-guide-item">
            <p><strong>Questão ${idx + 1}${escapeHtml(formatQuestionSourceSuffix(q, idx, examObj?.title))} • ${isRight ? '✅ Acertou' : '❌ Errou'}</strong></p>
            <p>${escapeHtml(q.text)}</p>
            ${optsHtml}
            <p class="print-guide-exp">💡 ${escapeHtml(q.explanation)}</p>
          </div>
        `;
      })
      .join('');

    return `
      <header class="print-guide-header">
        <h1>📝 Gabarito Comentado — ${escapeHtml(subj.title)} (${escapeHtml(examObj.title)})</h1>
        <p>Nota: ${escapeHtml(score)}/${escapeHtml(totalQ)}${escapeHtml(durPart)} • Filtro: ${escapeHtml(combinedLabel)}</p>
        ${breakdownLineHtml}
      </header>
      <section class="print-guide-section">
        ${itemsHtml || '<p>Nenhuma questão visível para imprimir neste filtro.</p>'}
      </section>
    `;
  }

  function renderExamResultView({ subjKey, subj, st, examObj, score, passed, userAnswers, wrongQuestions, isHistoryReview = false, historyIndex = null, isErrorDrill = false, isPracticeMode = false, dayNumber = 1, durationSeconds = null, comparisonNote = '', overcameKeys = null, flaggedKeys = null }) {
    const letters = ['A', 'B', 'C', 'D'];
    const totalQ = examObj.questions.length;

    document.getElementById('result-exam-title').textContent = `${subj.title} — ${examObj.title}`;
    const heroCard = document.getElementById('result-summary-card');
    const scoreHeading = document.getElementById('result-score-heading');
    const statusMsg = document.getElementById('result-status-message');
    const ctaContainer = document.getElementById('result-cta-container');

    heroCard.className = `result-hero-card ${passed ? 'passed' : 'retry'}`;
    scoreHeading.textContent = isErrorDrill
      ? `Acertos no treino: ${score} / ${totalQ} ${score === totalQ ? '🎉' : '💪'}`
      : `Nota: ${score} / ${totalQ} ${passed ? '🎉' : '💪'}`;

    let compEl = document.getElementById('result-comparison-note');
    if (comparisonNote) {
      if (!compEl) {
        compEl = document.createElement('p');
        compEl.id = 'result-comparison-note';
        compEl.className = 'result-comparison-note';
        statusMsg.insertAdjacentElement('afterend', compEl);
      }
      compEl.textContent = comparisonNote;
      compEl.hidden = false;
    } else if (compEl) {
      compEl.textContent = '';
      compEl.hidden = true;
    }

    const overcameCount = !isHistoryReview && overcameKeys instanceof Set ? overcameKeys.size : 0;
    let overcameEl = document.getElementById('result-overcame-summary');
    if (overcameCount > 0) {
      if (!overcameEl) {
        overcameEl = document.createElement('p');
        overcameEl.id = 'result-overcame-summary';
        overcameEl.className = 'result-overcame-summary';
        (compEl || statusMsg).insertAdjacentElement('afterend', overcameEl);
      }
      overcameEl.textContent = `🎯 Você superou ${overcameCount} pendência(s) nesta tentativa!`;
      overcameEl.hidden = false;
    } else if (overcameEl) {
      overcameEl.textContent = '';
      overcameEl.hidden = true;
    }

    const attemptSwitcherEl = document.getElementById('result-attempt-switcher');
    if (attemptSwitcherEl) {
      const baseExamIdForAttempts = examObj._sourceExamId || examObj.id;
      const baseExamTitleForAttempts = examObj._sourceExamTitle || examObj.title;
      const canShowAttempts = !isErrorDrill && !isPracticeMode && subjKey !== 'mixed' && st && Array.isArray(st.examHistory);
      const matchingAttempts = canShowAttempts
        ? st.examHistory
            .map((h, idx) => ({ entry: h, idx }))
            .filter(({ entry }) => entry && (entry.examId === baseExamIdForAttempts || (baseExamTitleForAttempts && entry.examTitle === baseExamTitleForAttempts)))
        : [];
      if (matchingAttempts.length >= 2) {
        const activeIdx = isHistoryReview && typeof historyIndex === 'number'
          ? historyIndex
          : matchingAttempts[matchingAttempts.length - 1].idx;
        attemptSwitcherEl.innerHTML = `<span class="result-attempt-switcher-label">Tentativas (${matchingAttempts.length}):</span>`
          + matchingAttempts.map(({ entry, idx }) => {
              const isCurrent = idx === activeIdx;
              const durTxt = typeof entry.durationSeconds === 'number' && entry.durationSeconds > 0
                ? ` • ${formatDuration(entry.durationSeconds)}`
                : '';
              const statusIcon = entry.passed ? '✅' : '⚠️';
              return `<button type="button" class="result-attempt-pill${isCurrent ? ' is-active' : ''}" data-history-index="${idx}" data-subj-key="${escapeHtml(subjKey)}"${isCurrent ? ' aria-current="true" disabled' : ''}>Dia ${escapeHtml(entry.dayNumber || 1)} • ${escapeHtml(entry.score)}/${totalQ} ${statusIcon}${escapeHtml(durTxt)}</button>`;
            }).join('');
        attemptSwitcherEl.hidden = false;
      } else {
        attemptSwitcherEl.innerHTML = '';
        attemptSwitcherEl.hidden = true;
      }
    }

    ctaContainer.innerHTML = '';
    let durationNote = '';
    if (typeof durationSeconds === 'number' && durationSeconds > 0) {
      let pacePart = '';
      if (totalQ > 0) {
        const avgPerQ = Math.max(1, Math.round(durationSeconds / totalQ));
        const avgLabel = avgPerQ >= 60
          ? `${Math.floor(avgPerQ / 60)}m${String(avgPerQ % 60).padStart(2, '0')}s/Q`
          : `${avgPerQ}s/Q`;
        pacePart = ` • ~${avgLabel}`;
      }
      durationNote = ` (⏱️ Tempo: <strong>${formatDuration(durationSeconds)}</strong>${pacePart})`;
    }

    if (isErrorDrill) {
      const isMixedDrill = subjKey === 'mixed';
      const remainingErrors = isMixedDrill
        ? getTotalPendingErrorsSummary().pendingExam
        : getPendingExamErrorQuestions(subj, st).length;
      statusMsg.innerHTML = remainingErrors === 0
        ? `<strong>Mandou muito bem, Pantoja!</strong> Você acertou todas as <strong>${totalQ}</strong> questões que tinha errado antes ${isMixedDrill ? 'nas <strong>3 frentes</strong>' : `em <strong>${escapeHtml(subj.title)}</strong>`}!${durationNote}`
        : `Você resolveu <strong>${score}/${totalQ}</strong> questão(ões) neste treino${durationNote}. Ainda restam <strong>${remainingErrors}</strong> pendente(s) para revisar sem gastar tentativas do dia.`;
      if (remainingErrors > 0) {
        const btnRetryErrors = document.createElement('button');
        btnRetryErrors.type = 'button';
        btnRetryErrors.className = 'primary';
        btnRetryErrors.textContent = `🧠 Treinar Erros Restantes (${remainingErrors})`;
        btnRetryErrors.addEventListener('click', () => {
          if (isMixedDrill) {
            openMixedExamErrorDrill();
          } else {
            openExamErrorDrill(subjKey);
          }
        });
        ctaContainer.appendChild(btnRetryErrors);
      }
    } else if (isPracticeMode) {
      statusMsg.innerHTML = `🔁 <strong>Treino Livre concluído:</strong> você acertou <strong>${score}/${totalQ}</strong>${durationNote} sem gastar suas tentativas do dia.`;
      if (examObj.id === 'mixed-general-practice') {
        const btnNewMixed = document.createElement('button');
        btnNewMixed.type = 'button';
        btnNewMixed.className = 'primary';
        btnNewMixed.textContent = '🎲 Sortear novo Simulado Misto';
        btnNewMixed.addEventListener('click', () => openMixedCompletedPractice(true));
        ctaContainer.appendChild(btnNewMixed);
      } else if (examObj.id === 'subject-practice' && subjKey !== 'mixed') {
        const btnNewSubjPractice = document.createElement('button');
        btnNewSubjPractice.type = 'button';
        btnNewSubjPractice.className = 'primary';
        btnNewSubjPractice.textContent = `🎲 Sortear novo Treino Livre de ${subj.title}`;
        btnNewSubjPractice.addEventListener('click', () => openSubjectCompletedPractice(subjKey, true));
        ctaContainer.appendChild(btnNewSubjPractice);
      }
      const btnRetake = document.createElement('button');
      btnRetake.type = 'button';
      btnRetake.className = examObj.id === 'mixed-general-practice' || examObj.id === 'subject-practice' ? 'outline secondary' : 'primary';
      btnRetake.textContent = '🔁 Refazer este treino';
      btnRetake.addEventListener('click', () => {
        const practiceKeys = examObj.questions.map((q) => q._practiceKey).filter(Boolean);
        if (practiceKeys.length === examObj.questions.length && practiceKeys.length > 0) {
          if (!appState.examDraftOrders || typeof appState.examDraftOrders !== 'object') {
            appState.examDraftOrders = {};
          }
          appState.examDraftOrders[`${subjKey}:${examObj.id}`] = practiceKeys;
          saveState();
        }
        renderExamView({
          subjKey,
          subj,
          examObj,
          attemptLabel: `🔁 Refazendo em modo treino livre • Não consome tentativas do dia`,
          noticeHtml: '🔁 <strong>Treino Livre:</strong> Refaça estas questões sem gastar suas 3 tentativas diárias. Acertos também dão baixa nas pendências.',
          mode: 'practice',
        });
      });
      ctaContainer.appendChild(btnRetake);
    } else if (isHistoryReview) {
      statusMsg.innerHTML = `📜 <strong>Revisão do Histórico (Dia ${escapeHtml(dayNumber)}):</strong> você tirou <strong>${score}/${totalQ}</strong> nesta tentativa${durationNote}. Confira abaixo todas as questões e comentários.`;
      if (typeof historyIndex === 'number' && historyIndex >= 0) {
        const practiceDraft = getExamDraftStatus(`${subjKey}:practice-${examObj.id}`, examObj.questions);
        const btnRetakeHistory = document.createElement('button');
        btnRetakeHistory.type = 'button';
        btnRetakeHistory.className = 'primary';
        btnRetakeHistory.textContent = practiceDraft.hasDraft
          ? `📝 Continuar treino desta prova (${practiceDraft.answered}/${practiceDraft.total})`
          : '🔁 Refazer esta prova (treino livre)';
        btnRetakeHistory.addEventListener('click', () => openHistoryExamPractice(subjKey, historyIndex));
        ctaContainer.appendChild(btnRetakeHistory);
      }
    } else if (passed) {
      statusMsg.innerHTML = `<strong>Excelente, Pantoja!</strong> Você tirou <strong>${score}/${totalQ}</strong>${durationNote} (meta era ≥ 8) e concluiu <strong>${escapeHtml(subj.title)}</strong> por hoje!`;
    } else if (st.examsTodayCount < 3) {
      const remaining = 3 - st.examsTodayCount;
      statusMsg.innerHTML = `Você tirou <strong>${score}/${totalQ}</strong>${durationNote} (a meta é ≥ 8). Revise o gabarito abaixo com atenção e tente a próxima prova! Você ainda tem <strong>${remaining} tentativa(s)</strong> hoje em ${escapeHtml(subj.title)}.`;
      const btnRetry = document.createElement('button');
      btnRetry.type = 'button';
      btnRetry.className = 'primary';
      btnRetry.textContent = `📝 Fazer Próxima Prova de ${subj.title} (Tentativa ${st.examsTodayCount + 1}/3)`;
      btnRetry.addEventListener('click', () => openExam(subjKey));
      ctaContainer.appendChild(btnRetry);
    } else {
      statusMsg.innerHTML = `Você tirou <strong>${score}/${totalQ}</strong>${durationNote} e completou o limite de <strong>3 provas de hoje</strong> em ${escapeHtml(subj.title)} (Melhor nota: ${st.bestScoreToday}/${totalQ}). Revise o gabarito abaixo e mande o Relatório do Dia para o Peter ajustar a revisão de amanhã!`;
    }

    const hasUserAnswers = Array.isArray(userAnswers) && userAnswers.length === totalQ;
    const wrongById = new Set((wrongQuestions || []).map((w) => w.id).filter(Boolean));
    const wrongByNum = new Set((wrongQuestions || []).map((w) => Number(w.number)).filter((n) => !Number.isNaN(n)));
    const wrongCount = hasUserAnswers
      ? examObj.questions.filter((q, idx) => userAnswers[idx] !== q.correct).length
      : (wrongQuestions || []).length;

    const baseExamId = examObj._sourceExamId || examObj.id;
    const wrongQuestionsForPractice = [];
    examObj.questions.forEach((q, idx) => {
      const userAns = hasUserAnswers ? userAnswers[idx] : null;
      const isRight = hasUserAnswers
        ? userAns === q.correct
        : !(wrongById.has(q.id) || wrongByNum.has(idx + 1));
      if (!isRight) {
        wrongQuestionsForPractice.push(enrichQuestionForPractice(q, idx, subjKey, subj, examObj));
      }
    });

    if (!isErrorDrill && wrongQuestionsForPractice.length > 0 && !(examObj._isSpecificErrors && wrongQuestionsForPractice.length === totalQ)) {
      const btnRetryThisExamErrors = document.createElement('button');
      btnRetryThisExamErrors.type = 'button';
      btnRetryThisExamErrors.className = 'outline primary';
      btnRetryThisExamErrors.textContent = `🎯 Treinar só os ${wrongQuestionsForPractice.length} erro(s) desta prova`;
      btnRetryThisExamErrors.addEventListener('click', () => {
        openSpecificExamErrorsPractice({
          subjKey,
          subj,
          examObj,
          wrongQuestionsList: wrongQuestionsForPractice,
        });
      });
      ctaContainer.appendChild(btnRetryThisExamErrors);
    }

    if (wrongCount > 0) {
      const btnCopyErrors = document.createElement('button');
      btnCopyErrors.type = 'button';
      btnCopyErrors.className = 'outline secondary';
      btnCopyErrors.textContent = `💬 Copiar ${wrongCount} erro(s) p/ dúvida`;
      btnCopyErrors.addEventListener('click', async () => {
        const text = buildExamErrorsWhatsAppText({ subj, examObj, score, userAnswers, wrongQuestions });
        const copied = await copyTextToClipboard(text);
        showToast(copied ? '💬 Erros copiados! Só colar no WhatsApp para tirar dúvida.' : '⚠️ Não foi possível copiar automaticamente.');
      });
      ctaContainer.appendChild(btnCopyErrors);
    }

    if (!isErrorDrill && subjKey !== 'mixed' && subj && st) {
      const pendingSubjectErrors = getPendingExamErrorQuestions(subj, st).length;
      if (pendingSubjectErrors > 0) {
        const btnPracticeSubjectErrors = document.createElement('button');
        btnPracticeSubjectErrors.type = 'button';
        btnPracticeSubjectErrors.className = 'outline secondary';
        btnPracticeSubjectErrors.textContent = `🧠 Treinar Erros de Prova (${pendingSubjectErrors})`;
        btnPracticeSubjectErrors.addEventListener('click', () => openExamErrorDrill(subjKey));
        ctaContainer.appendChild(btnPracticeSubjectErrors);
      }
    }

    const btnBackDash = document.createElement('button');
    btnBackDash.type = 'button';
    btnBackDash.className = 'outline secondary';
    btnBackDash.textContent = '← Voltar ao Painel Principal';
    btnBackDash.addEventListener('click', () => {
      activeResultReviewContext = null;
      renderDashboard();
      showView('view-dashboard');
    });
    ctaContainer.appendChild(btnBackDash);

    const btnAll = document.getElementById('btn-filter-all');
    const btnWrong = document.getElementById('btn-filter-wrong');
    activeResultSubjectFilter = 'all';
    resultSearchQuery = '';
    const resultSearchInput = document.getElementById('result-search-input');
    if (resultSearchInput) resultSearchInput.value = '';
    activeResultCurrentIndex = 0;
    if (btnAll && btnWrong) {
      btnAll.textContent = `Todas (${totalQ})`;
      btnWrong.textContent = `Apenas Erros (${wrongCount})`;
      btnWrong.disabled = wrongCount === 0;
    }

    const resultNav = document.getElementById('result-question-nav');
    if (resultNav) {
      resultNav.innerHTML = '';
      resultNav.style.gridTemplateColumns = totalQ < 10 ? `repeat(${Math.max(1, totalQ)}, minmax(0, 1fr))` : '';
    }

    const reviewContainer = document.getElementById('result-review-container');
    reviewContainer.innerHTML = '';
    activeResultReviewContext = {
      subjKey,
      subj,
      examObj,
      userAnswers,
      hasUserAnswers,
      wrongById,
      wrongByNum,
      score,
      passed,
      durationSeconds,
    };

    const subjectStats = collectResultSubjectStats({ subjKey, subj, examObj, userAnswers, hasUserAnswers, wrongById, wrongByNum });
    let breakdownEl = document.getElementById('result-subject-breakdown');
    if (subjectStats.length >= 2) {
      if (!breakdownEl) {
        breakdownEl = document.createElement('div');
        breakdownEl.id = 'result-subject-breakdown';
        breakdownEl.className = 'result-subject-breakdown';
        breakdownEl.setAttribute('role', 'group');
        breakdownEl.setAttribute('aria-label', 'Filtrar gabarito por frente');
        breakdownEl.addEventListener('click', (e) => {
          const chip = e.target.closest('.result-subject-chip[data-subj-key]');
          if (!chip) return;
          const clickedKey = chip.dataset.subjKey;
          activeResultSubjectFilter = activeResultSubjectFilter === clickedKey ? 'all' : clickedKey;
          applyResultReviewFilter(activeResultFilterMode);
        });
        ctaContainer.insertAdjacentElement('beforebegin', breakdownEl);
      }
      breakdownEl.innerHTML = subjectStats
        .map((s) => {
          const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
          const cls = s.correct === s.total ? 'is-passed' : pct < 60 ? 'is-attention' : '';
          const icon = s.correct === s.total ? ' ✅' : pct < 60 ? ' ⚠️' : '';
          return `<button type="button" class="result-subject-chip ${cls}" data-subj-key="${escapeHtml(s.subjKey)}" aria-pressed="false" title="Clique para filtrar apenas questões de ${escapeHtml(s.title)}">${escapeHtml(s.title)}: ${s.correct}/${s.total} (${pct}%)${icon}</button>`;
        })
        .join('');
      breakdownEl.hidden = false;
    } else if (breakdownEl) {
      breakdownEl.innerHTML = '';
      breakdownEl.hidden = true;
    }

    const pendingKeysNow = isHistoryReview ? collectPendingExamErrorKeySet() : null;

    examObj.questions.forEach((q, idx) => {
      const userAns = hasUserAnswers ? userAnswers[idx] : null;
      const isRight = hasUserAnswers
        ? userAns === q.correct
        : !(wrongById.has(q.id) || wrongByNum.has(idx + 1));
      const qStarKey = getExamQuestionStarKey(q, subjKey, baseExamId, idx);
      const isQStarred = isStarredItem('questions', qStarKey);
      const isOvercame = isRight && overcameKeys instanceof Set && overcameKeys.has(qStarKey);
      const isFlaggedInExam = flaggedKeys instanceof Set && flaggedKeys.has(qStarKey);
      const isHistoryPending = isHistoryReview && !isRight && Boolean(pendingKeysNow?.has(qStarKey));
      const isHistoryResolved = isHistoryReview && !isRight && !isHistoryPending;

      if (resultNav) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `exam-nav-pill ${isRight ? 'is-result-correct' : 'is-result-wrong'}${isFlaggedInExam ? ' is-flagged' : ''}${isQStarred ? ' is-starred' : ''}`;
        pill.dataset.qIndex = String(idx);
        pill.textContent = String(idx + 1);
        const pillFlags = [
          isRight ? 'Acertou' : 'Errou',
          isFlaggedInExam ? '🚩 Marcada na prova' : '',
          isQStarred ? '⭐ Favorita' : '',
        ].filter(Boolean).join(' • ');
        pill.title = `Questão ${idx + 1}: ${pillFlags}`;
        pill.setAttribute('aria-label', `Ir para questão ${idx + 1} (${pillFlags})`);
        resultNav.appendChild(pill);
      }

      const card = document.createElement('article');
      card.className = `review-q-card ${isRight ? 'is-correct' : 'is-wrong'}`;
      card.dataset.qIndex = String(idx);

      const optionsReviewHtml = Array.isArray(q.options)
        ? `<ul class="review-options-list">
            ${q.options
              .map((optText, optIdx) => {
                const isCorrectOpt = optIdx === q.correct;
                const isUserOpt = hasUserAnswers && userAns === optIdx;
                const itemCls = isCorrectOpt
                  ? 'is-correct-opt'
                  : isUserOpt
                  ? 'is-user-wrong-opt'
                  : '';
                const tag = isCorrectOpt
                  ? '<span class="review-opt-tag">✅ Correta</span>'
                  : isUserOpt
                  ? '<span class="review-opt-tag">❌ Sua resposta</span>'
                  : '';
                return `<li class="review-opt-item ${itemCls}" data-opt-idx="${optIdx}"><span><strong>${letters[optIdx]})</strong> <span class="review-opt-text">${escapeHtml(optText)}</span></span>${tag}</li>`;
              })
              .join('')}
          </ul>`
        : '';

      const legacyChoiceLine = !hasUserAnswers
        ? `<p class="review-ans-line muted-text"><strong>Sua resposta:</strong> ${isRight ? 'Acertou (alternativa não registrada no histórico antigo)' : 'Errou (alternativa não registrada no histórico antigo)'}</p>`
        : '';
      const overcameBadgeHtml = isOvercame
        ? '<span class="result-overcame-badge">🎯 Erro superado!</span>'
        : '';
      const flaggedBadgeHtml = isFlaggedInExam
        ? '<span class="result-flagged-badge">🚩 Marcada na prova</span>'
        : '';
      const historyStatusBadgeHtml = isHistoryPending
        ? '<span class="result-history-status-badge is-pending">⚠️ Ainda pendente</span>'
        : isHistoryResolved
        ? '<span class="result-history-status-badge is-resolved">✅ Já superado</span>'
        : '';
      card.dataset.starred = isQStarred ? 'true' : 'false';
      card.dataset.flagged = isFlaggedInExam ? 'true' : 'false';
      card.dataset.pending = isHistoryPending ? 'true' : 'false';
      card.dataset.subjKey = q._subjKey || subjKey;
      card.dataset.searchText = normalizeSearchText(
        `questao ${idx + 1} q${idx + 1} ${q._sourceNumber ? `q${q._sourceNumber}` : ''} ${q._subjTitle || subj?.title || ''} ${q._sourceExamTitle || examObj?.title || ''} ${q.text} ${(q.options || []).join(' ')} ${q.explanation || ''}`
      );

      card.innerHTML = `
        <div class="review-q-head">
          <span class="question-num">Questão ${idx + 1}${escapeHtml(formatQuestionSourceSuffix(q, idx, examObj?.title))} • ${isRight ? '✅ Acertou' : '❌ Errou'}${overcameBadgeHtml}${historyStatusBadgeHtml}${flaggedBadgeHtml}</span>
          <div class="review-q-head-actions">
            <button type="button" class="outline secondary btn-xs btn-glossary-from-q" data-q-index="${idx}" title="Buscar conceitos relacionados no Glossário (atalho G)">
              🔍 Glossário
            </button>
            <button type="button" class="outline secondary btn-xs btn-star-toggle btn-star-q${isQStarred ? ' is-starred' : ''}" data-star-key="${escapeHtml(qStarKey)}" aria-pressed="${isQStarred ? 'true' : 'false'}" title="Marcar ou desmarcar esta questão como favorita/dúvida (atalho F)">
              ${isQStarred ? '⭐ Favorita' : '☆ Favoritar'}
            </button>
            <button type="button" class="outline secondary btn-xs btn-copy-single-q" data-q-index="${idx}" title="Copiar apenas esta questão para dúvida no WhatsApp (atalho D)">
              💬 Copiar dúvida
            </button>
          </div>
        </div>
        <p class="question-text">${escapeHtml(q.text)}</p>
        ${legacyChoiceLine}
        ${optionsReviewHtml}
        <details ${!isRight ? 'open' : ''}>
          <summary><small><strong>💡 Comentário da questão</strong></small></summary>
          <p class="muted-text review-exp-text" style="margin-top:0.4rem;">${escapeHtml(q.explanation)}</p>
        </details>
      `;

      reviewContainer.appendChild(card);
    });

    const btnPending = document.getElementById('btn-filter-pending');
    if (btnPending) {
      const pendingCount = isHistoryReview
        ? reviewContainer.querySelectorAll('.review-q-card[data-pending="true"]').length
        : 0;
      btnPending.textContent = `⚠️ Pendentes (${pendingCount})`;
      btnPending.hidden = pendingCount === 0;
      btnPending.disabled = pendingCount === 0;
    }

    const btnFlagged = document.getElementById('btn-filter-flagged');
    if (btnFlagged) {
      const flaggedCount = reviewContainer.querySelectorAll('.review-q-card[data-flagged="true"]').length;
      btnFlagged.textContent = `🚩 Marcadas (${flaggedCount})`;
      btnFlagged.hidden = flaggedCount === 0;
      btnFlagged.disabled = flaggedCount === 0;
    }

    showView('view-exam-result');
    applyResultReviewFilter('all');
    updateResultStarredFilterCount();
    updateStarWrongQuestionsBtn();
    updateToggleAllExplanationsBtn();
  }

  document.getElementById('result-attempt-switcher')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.result-attempt-pill[data-history-index]');
    if (!btn || btn.disabled) return;
    openHistoryExamResult(btn.dataset.subjKey, Number(btn.dataset.historyIndex));
  });

  document.getElementById('btn-star-wrong-questions')?.addEventListener('click', () => {
    const reviewContainer = document.getElementById('result-review-container');
    if (!reviewContainer) return;
    const unstarredWrongCards = Array.from(reviewContainer.querySelectorAll('.review-q-card.is-wrong:not([hidden])'))
      .filter((card) => card.dataset.starred !== 'true');
    if (unstarredWrongCards.length === 0) return;
    if (!appState.starredItems || typeof appState.starredItems !== 'object') {
      appState.starredItems = { cards: {}, questions: {} };
    }
    if (!appState.starredItems.questions || typeof appState.starredItems.questions !== 'object') {
      appState.starredItems.questions = {};
    }
    const addedKeys = [];
    for (const card of unstarredWrongCards) {
      const starBtn = card.querySelector('.btn-star-q');
      const starKey = starBtn?.dataset.starKey;
      if (!starKey || appState.starredItems.questions[starKey]) continue;
      appState.starredItems.questions[starKey] = true;
      addedKeys.push(starKey);
    }
    if (addedKeys.length > 0) {
      saveState();
      for (const starKey of addedKeys) {
        syncVisibleStarButtons('questions', starKey, true, { skipCounts: true });
      }
      updateResultStarredFilterCount();
      updateStarWrongQuestionsBtn();
      showToast(`⭐ ${addedKeys.length} erro(s) marcado(s) como favorita(s) para revisar!`);
    }
  });

  document.getElementById('result-question-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.exam-nav-pill');
    if (!btn) return;
    const qIdx = btn.dataset.qIndex;
    const reviewContainer = document.getElementById('result-review-container');
    const targetCard = reviewContainer?.querySelector(`.review-q-card[data-q-index="${qIdx}"]`);
    if (!targetCard) return;
    if (targetCard.hidden) {
      resetAllResultFilters();
    }
    suppressResultObserverUntil = Date.now() + 700;
    setCurrentResultPill(qIdx);
    applyResultFocusLayout();
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  document.getElementById('result-review-container')?.addEventListener('toggle', (e) => {
    if (e.target.tagName === 'DETAILS') {
      updateToggleAllExplanationsBtn();
    }
  }, true);

  document.getElementById('result-review-container')?.addEventListener('focusin', (e) => {
    const card = e.target.closest('.review-q-card');
    if (card && !card.hidden && !card.classList.contains('is-focus-hidden') && card.dataset.qIndex !== undefined) {
      setCurrentResultPill(Number(card.dataset.qIndex));
    }
  });

  document.getElementById('result-review-container')?.addEventListener('click', async (e) => {
    const interactedCard = e.target.closest('.review-q-card');
    if (interactedCard && !interactedCard.hidden && !interactedCard.classList.contains('is-focus-hidden') && interactedCard.dataset.qIndex !== undefined) {
      setCurrentResultPill(Number(interactedCard.dataset.qIndex));
    }
    const starBtn = e.target.closest('.btn-star-q');
    if (starBtn) {
      const starKey = starBtn.dataset.starKey;
      const isStarred = toggleStarItem('questions', starKey);
      syncVisibleStarButtons('questions', starKey, isStarred);
      showToast(isStarred ? '⭐ Questão adicionada às favoritas!' : '☆ Questão removida das favoritas.');
      return;
    }
    const glossaryBtn = e.target.closest('.btn-glossary-from-q');
    if (glossaryBtn && activeResultReviewContext) {
      const idx = Number(glossaryBtn.dataset.qIndex);
      const q = activeResultReviewContext.examObj?.questions?.[idx];
      if (!q) return;
      const targetSubjKey = q._subjKey || activeResultReviewContext.subjKey;
      const subjFilter = ['quimica', 'biologia', 'fisica'].includes(targetSubjKey) ? targetSubjKey : 'all';
      openGlossaryWithFilter({
        source: 'cards',
        subject: subjFilter,
        query: extractQuestionGlossaryQuery(q, subjFilter),
      });
      return;
    }
    const btn = e.target.closest('.btn-copy-single-q');
    if (!btn || !activeResultReviewContext) return;
    const idx = Number(btn.dataset.qIndex);
    const { subj, examObj, userAnswers, hasUserAnswers } = activeResultReviewContext;
    const q = examObj?.questions?.[idx];
    if (!q) return;
    const text = buildSingleQuestionWhatsAppText({
      subj,
      examObj,
      q,
      idx,
      userAns: hasUserAnswers ? userAnswers[idx] : null,
      hasUserAnswers,
    });
    const copied = await copyTextToClipboard(text);
    showToast(copied ? `💬 Questão ${idx + 1} copiada para tirar dúvida!` : '⚠️ Não foi possível copiar automaticamente.');
  });

  // Keyboard shortcuts for Exam Result / Gabarito view
  document.addEventListener('keydown', (e) => {
    const resultView = document.getElementById('view-exam-result');
    if (!resultView || resultView.hidden) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const key = e.key.toLowerCase();
    if (e.key === '/') {
      const searchInput = document.getElementById('result-search-input');
      if (searchInput) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    } else if (key === '1') {
      e.preventDefault();
      document.getElementById('btn-filter-all')?.click();
    } else if (key === '2') {
      const wrongBtn = document.getElementById('btn-filter-wrong');
      if (wrongBtn && !wrongBtn.disabled) {
        e.preventDefault();
        wrongBtn.click();
      }
    } else if (key === '3') {
      const starredBtn = document.getElementById('btn-filter-starred');
      if (starredBtn && !starredBtn.disabled) {
        e.preventDefault();
        starredBtn.click();
      }
    } else if (key === '4') {
      const flaggedBtn = document.getElementById('btn-filter-flagged');
      if (flaggedBtn && !flaggedBtn.hidden && !flaggedBtn.disabled) {
        e.preventDefault();
        flaggedBtn.click();
      }
    } else if (key === '5') {
      const pendingBtn = document.getElementById('btn-filter-pending');
      if (pendingBtn && !pendingBtn.hidden && !pendingBtn.disabled) {
        e.preventDefault();
        pendingBtn.click();
      }
    } else if (key === 'v') {
      const focusBtn = document.getElementById('btn-toggle-result-focus');
      if (focusBtn && !focusBtn.disabled) {
        e.preventDefault();
        focusBtn.click();
      }
    } else if (key === 'c') {
      const toggleExpBtn = document.getElementById('btn-toggle-all-explanations');
      if (toggleExpBtn && !toggleExpBtn.disabled) {
        e.preventDefault();
        toggleExpBtn.click();
      }
    } else if (key === 'e') {
      const activeCard = document.querySelector(`#result-review-container .review-q-card[data-q-index="${activeResultCurrentIndex}"]:not([hidden])`)
        || document.querySelector('#result-review-container .review-q-card:not([hidden])');
      const details = activeCard?.querySelector('details');
      if (details) {
        e.preventDefault();
        details.open = !details.open;
        updateToggleAllExplanationsBtn();
      }
    } else if (key === 'f') {
      const activeCard = document.querySelector(`#result-review-container .review-q-card[data-q-index="${activeResultCurrentIndex}"]:not([hidden])`)
        || document.querySelector('#result-review-container .review-q-card:not([hidden])');
      const starBtn = activeCard?.querySelector('.btn-star-q');
      if (starBtn) {
        e.preventDefault();
        starBtn.click();
      }
    } else if (key === 'd') {
      const activeCard = document.querySelector(`#result-review-container .review-q-card[data-q-index="${activeResultCurrentIndex}"]:not([hidden])`)
        || document.querySelector('#result-review-container .review-q-card:not([hidden])');
      const copyBtn = activeCard?.querySelector('.btn-copy-single-q');
      if (copyBtn) {
        e.preventDefault();
        copyBtn.click();
      }
    } else if (key === 'g') {
      const activeCard = document.querySelector(`#result-review-container .review-q-card[data-q-index="${activeResultCurrentIndex}"]:not([hidden])`)
        || document.querySelector('#result-review-container .review-q-card:not([hidden])');
      const glossaryBtn = activeCard?.querySelector('.btn-glossary-from-q');
      if (glossaryBtn) {
        e.preventDefault();
        glossaryBtn.click();
      }
    } else if (key === 'p') {
      const printBtn = document.getElementById('btn-print-exam-result');
      if (printBtn && !printBtn.disabled) {
        e.preventDefault();
        printBtn.click();
      }
    } else if (e.key === '[' || e.key === 'ArrowLeft') {
      e.preventDefault();
      navigateResultToStep(-1);
    } else if (e.key === ']' || e.key === 'ArrowRight') {
      e.preventDefault();
      navigateResultToStep(1);
    } else if (e.key === 'Escape') {
      if (activeResultFilterMode !== 'all' || activeResultSubjectFilter !== 'all' || resultSearchQuery) {
        e.preventDefault();
        resetAllResultFilters();
        showToast('🔄 Filtros do gabarito limpos.');
      }
    }
  });

  function openHistoryExamResult(subjKey, historyIndex) {
    const subj = getSubjectsMap()[subjKey];
    const st = appState.subjects[subjKey];
    if (!subj || !st || !Array.isArray(st.examHistory)) return;
    const entry = st.examHistory[historyIndex];
    if (!entry) return;
    const examObj = subj.exams.find((ex) => ex.id === entry.examId) || subj.exams.find((ex) => ex.title === entry.examTitle);
    if (!examObj) return;

    const displayExamObj = Array.isArray(entry.optionOrders) && entry.optionOrders.length === examObj.questions.length
      ? {
          ...examObj,
          questions: examObj.questions.map((q, idx) => applyQuestionOptionOrder(q, entry.optionOrders[idx])),
        }
      : examObj;

    const comparisonNote = getExamScoreComparisonNote(subjKey, displayExamObj, entry.score, historyIndex);

    renderExamResultView({
      subjKey,
      subj,
      st,
      examObj: displayExamObj,
      score: entry.score,
      passed: Boolean(entry.passed),
      userAnswers: entry.userAnswers,
      wrongQuestions: entry.wrongQuestions,
      isHistoryReview: true,
      historyIndex,
      dayNumber: entry.dayNumber || 1,
      durationSeconds: entry.durationSeconds ?? null,
      comparisonNote,
      flaggedKeys: new Set(Array.isArray(entry.flaggedQuestionKeys) ? entry.flaggedQuestionKeys : []),
    });
  }

  function collectActiveExamFlaggedStarKeys() {
    if (!activeExamObj || !activeSubjectKey) return [];
    const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
    const savedFlags = (appState.examDraftFlags && appState.examDraftFlags[draftKey]) || {};
    const baseExamId = activeExamObj._sourceExamId || activeExamObj.id;
    const keys = new Set();
    (activeExamObj.questions || []).forEach((q, idx) => {
      const dKey = getExamQuestionDraftKey(q, idx);
      if (savedFlags[dKey]) {
        keys.add(getExamQuestionStarKey(q, activeSubjectKey, baseExamId, idx));
      }
    });
    return Array.from(keys);
  }

  function gradeAndShowExamResult(userAnswers, durationSeconds = null) {
    const subj = getSubjectsMap()[activeSubjectKey];
    const st = appState.subjects[activeSubjectKey];
    const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
    const flaggedQuestionKeys = collectActiveExamFlaggedStarKeys();
    clearExamDraftState(draftKey, true);
    const pendingBefore = collectPendingExamErrorKeySet();

    let score = 0;
    const wrongQuestions = [];
    const overcameKeys = new Set();

    activeExamObj.questions.forEach((q, idx) => {
      const qKey = getExamQuestionKey(q, activeExamObj.id, idx + 1);
      if (userAnswers[idx] === q.correct) {
        score++;
        if (pendingBefore.has(`${activeSubjectKey}:${qKey}`)) {
          overcameKeys.add(`${activeSubjectKey}:${qKey}`);
        }
        if (!st.resolvedExamErrors || typeof st.resolvedExamErrors !== 'object') {
          st.resolvedExamErrors = {};
        }
        st.resolvedExamErrors[qKey] = true;
        if (st.practiceWrongErrors?.[qKey]) {
          delete st.practiceWrongErrors[qKey];
        }
      } else {
        if (st.resolvedExamErrors && st.resolvedExamErrors[qKey]) {
          delete st.resolvedExamErrors[qKey];
        }
        wrongQuestions.push({
          id: q.id,
          number: idx + 1,
          text: q.text,
        });
      }
    });

    const comparisonNote = getExamScoreComparisonNote(activeSubjectKey, activeExamObj, score);

    st.examsTodayCount += 1;
    st.nextExamIndex = (st.nextExamIndex + 1) % subj.exams.length;
    if (st.bestScoreToday === null || score > st.bestScoreToday) {
      st.bestScoreToday = score;
    }

    const passed = score >= 8;
    if (passed) {
      st.passedToday = true;
    }

    const optionOrders = activeExamObj.questions.map((q) => (Array.isArray(q._optOrder) ? [...q._optOrder] : null));
    const hasOptionOrders = optionOrders.some((o) => Array.isArray(o));

    st.examHistory.push({
      date: appState.currentDay,
      dayNumber: appState.dayNumber || 1,
      examId: activeExamObj.id,
      examTitle: activeExamObj.title,
      score,
      passed,
      durationSeconds,
      userAnswers: [...userAnswers],
      ...(hasOptionOrders ? { optionOrders } : {}),
      ...(flaggedQuestionKeys.length > 0 ? { flaggedQuestionKeys } : {}),
      wrongQuestions,
    });

    pruneResolvedErrorDrillDrafts();
    saveState();

    renderExamResultView({
      subjKey: activeSubjectKey,
      subj,
      st,
      examObj: activeExamObj,
      score,
      passed,
      userAnswers,
      wrongQuestions,
      isHistoryReview: false,
      dayNumber: appState.dayNumber || 1,
      durationSeconds,
      comparisonNote,
      overcameKeys,
      flaggedKeys: new Set(flaggedQuestionKeys),
    });
  }

  function gradeAndShowErrorDrillResult(userAnswers, durationSeconds = null) {
    const isMixedDrill = activeSubjectKey === 'mixed';
    const subj = isMixedDrill ? { title: 'Revisão Mista' } : getSubjectsMap()[activeSubjectKey];
    const st = isMixedDrill ? null : appState.subjects[activeSubjectKey];
    const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
    const flaggedQuestionKeys = collectActiveExamFlaggedStarKeys();
    clearExamDraftState(draftKey, true);
    const pendingBefore = collectPendingExamErrorKeySet();

    let score = 0;
    const wrongQuestions = [];
    const overcameKeys = new Set();

    activeExamObj.questions.forEach((q, idx) => {
      const targetSubjKey = q._subjKey || activeSubjectKey;
      const targetSt = appState.subjects[targetSubjKey];
      const qKey = q._rawErrorKey || q._errorKey || getExamQuestionKey(q, activeExamObj.id, idx + 1);
      if (userAnswers[idx] === q.correct) {
        score++;
        if (pendingBefore.has(`${targetSubjKey}:${qKey}`)) {
          overcameKeys.add(`${targetSubjKey}:${qKey}`);
        }
        if (targetSt) {
          if (!targetSt.resolvedExamErrors || typeof targetSt.resolvedExamErrors !== 'object') {
            targetSt.resolvedExamErrors = {};
          }
          targetSt.resolvedExamErrors[qKey] = true;
          if (targetSt.practiceWrongErrors?.[qKey]) {
            delete targetSt.practiceWrongErrors[qKey];
          }
        }
      } else {
        wrongQuestions.push({
          id: q.id,
          number: idx + 1,
          text: q.text,
        });
      }
    });

    pruneResolvedErrorDrillDrafts();
    saveState();

    renderExamResultView({
      subjKey: activeSubjectKey,
      subj,
      st,
      examObj: activeExamObj,
      score,
      passed: wrongQuestions.length === 0,
      userAnswers,
      wrongQuestions,
      isErrorDrill: true,
      dayNumber: appState.dayNumber || 1,
      durationSeconds,
      overcameKeys,
      flaggedKeys: new Set(flaggedQuestionKeys),
    });
  }

  function gradeAndShowPracticeResult(userAnswers, durationSeconds = null) {
    const isMixedPractice = activeSubjectKey === 'mixed';
    const subj = isMixedPractice
      ? { title: activeExamObj._practiceSubjTitle || 'Simulado Geral Misto' }
      : getSubjectsMap()[activeSubjectKey];
    const st = isMixedPractice ? null : appState.subjects[activeSubjectKey];
    const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
    const flaggedQuestionKeys = collectActiveExamFlaggedStarKeys();
    clearExamDraftState(draftKey, true);
    const pendingBefore = collectPendingExamErrorKeySet();

    const baseExamId = activeExamObj._sourceExamId || activeExamObj.id;
    let score = 0;
    const wrongQuestions = [];
    const overcameKeys = new Set();

    activeExamObj.questions.forEach((q, idx) => {
      const targetSubjKey = q._subjKey || activeSubjectKey;
      const targetSt = appState.subjects[targetSubjKey];
      const qKey = q._rawErrorKey || getExamQuestionKey(q, baseExamId, idx + 1);
      if (targetSt && (!targetSt.resolvedExamErrors || typeof targetSt.resolvedExamErrors !== 'object')) {
        targetSt.resolvedExamErrors = {};
      }
      if (userAnswers[idx] === q.correct) {
        score++;
        if (pendingBefore.has(`${targetSubjKey}:${qKey}`)) {
          overcameKeys.add(`${targetSubjKey}:${qKey}`);
        }
        if (targetSt) {
          targetSt.resolvedExamErrors[qKey] = true;
          if (targetSt.practiceWrongErrors?.[qKey]) {
            delete targetSt.practiceWrongErrors[qKey];
          }
        }
      } else {
        if (targetSt) {
          delete targetSt.resolvedExamErrors[qKey];
          if (!targetSt.practiceWrongErrors || typeof targetSt.practiceWrongErrors !== 'object') {
            targetSt.practiceWrongErrors = {};
          }
          const targetSubj = getSubjectsMap()[targetSubjKey];
          let matchedExam = null;
          let matchedNum = idx + 1;
          if (targetSubj) {
            for (const ex of targetSubj.exams) {
              const foundIdx = ex.questions.findIndex((cand, cIdx) => getExamQuestionKey(cand, ex.id, cIdx + 1) === qKey);
              if (foundIdx !== -1) {
                matchedExam = ex;
                matchedNum = foundIdx + 1;
                break;
              }
            }
          }
          const alreadyInHistory = (targetSt.examHistory || []).some((h) =>
            (h.wrongQuestions || []).some((w) => (w.id && q.id && w.id === q.id) || (h.examId === matchedExam?.id && Number(w.number) === matchedNum))
          );
          if (!alreadyInHistory) {
            targetSt.practiceWrongErrors[qKey] = {
              id: q.id,
              examId: matchedExam?.id || baseExamId,
              examTitle: matchedExam?.title || q._sourceExamTitle || activeExamObj._sourceExamTitle || activeExamObj.title,
              number: matchedNum,
              text: q.text,
            };
          }
        }
        wrongQuestions.push({
          id: q.id,
          number: idx + 1,
          text: q.text,
        });
      }
    });

    pruneResolvedErrorDrillDrafts();
    saveState();

    const comparisonNote = getExamScoreComparisonNote(activeSubjectKey, activeExamObj, score);
    const passThreshold = Math.ceil(activeExamObj.questions.length * 0.8);
    renderExamResultView({
      subjKey: activeSubjectKey,
      subj,
      st,
      examObj: activeExamObj,
      score,
      passed: score >= passThreshold,
      userAnswers,
      wrongQuestions,
      isPracticeMode: true,
      dayNumber: appState.dayNumber || 1,
      durationSeconds,
      comparisonNote,
      overcameKeys,
      flaggedKeys: new Set(flaggedQuestionKeys),
    });
  }

  document.getElementById('btn-back-from-exam').addEventListener('click', () => {
    showView('view-dashboard');
    activeSubjectKey = null;
    activeExamObj = null;
    renderDashboard();
  });

  document.getElementById('btn-back-from-result').addEventListener('click', () => {
    activeResultReviewContext = null;
    renderDashboard();
    showView('view-dashboard');
  });

  // ==========================================================================
  // DAILY REPORT & JSON SAVE / RESTORE
  // ==========================================================================
  function generateReportAndSaveText() {
    const subjects = getSubjectsMap();
    const lines = [];
    lines.push(`📊 *RELATÓRIO DE REVISÃO — PANTOJA (8º ANO)*`);
    lines.push(`📅 Dia ${appState.dayNumber || 1} (${formatDateBR(appState.currentDay)})`);

    const { totalUniqueExams, doneUniqueExams, passedUniqueExams, avgScore } = getEditalExamStats();
    const { pendingVf, pendingExam } = getTotalPendingErrorsSummary();
    const avgPart = avgScore !== null ? ` • média ${avgScore.toFixed(1).replace('.', ',')}/10` : '';
    lines.push(`📚 Edital: ${doneUniqueExams}/${totalUniqueExams} provas feitas (${passedUniqueExams} com meta ≥8${avgPart}) • Pendências: ${pendingVf} V/F, ${pendingExam} de prova`);
    lines.push('');

    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;

      const mastered = subj.cards.filter((c) => (st.cardBoxes[c.id] || 0) >= 2).length;
      const missedCards = subj.cards
        .filter((c) => (st.cardErrorsToday[c.id] || 0) > 0)
        .sort((a, b) => (st.cardErrorsToday[b.id] || 0) - (st.cardErrorsToday[a.id] || 0));

      lines.push(`🔹 *${subj.title.toUpperCase()}*`);
      lines.push(`• V/F Dominados: ${mastered}/30 ${st.vfCompletedToday ? '✅' : '⏳'}`);

      if (missedCards.length > 0) {
        const missedSummary = missedCards
          .slice(0, 6)
          .map((c) => `${c.id} (${c.topic}: ${st.cardErrorsToday[c.id]}x)`)
          .join(', ');
        const extraNote = missedCards.length > 6 ? ` (+ ${missedCards.length - 6} outro(s))` : '';
        lines.push(`• Cards V/F com erro hoje (${missedCards.length}): ${missedSummary}${extraNote}`);
      } else {
        lines.push(`• Cards V/F com erro hoje: Nenhum! 🎯`);
      }

      const todayExams = (st.examHistory || []).filter((h) => h.dayNumber === (appState.dayNumber || 1));
      if (todayExams.length > 0) {
        for (const ex of todayExams) {
          const wrongIds = (ex.wrongQuestions || []).map((w) => `Q${w.number}`).join(', ');
          const durText = typeof ex.durationSeconds === 'number' && ex.durationSeconds > 0
            ? ` [${formatDuration(ex.durationSeconds)}]`
            : '';
          lines.push(
            `• ${ex.examTitle}: Nota *${ex.score}/10*${durText} ${ex.passed ? '✅' : '⚠️'} ${
              wrongIds ? `(Errou: ${wrongIds})` : '(Gabaritou!)'
            }`
          );
        }
      } else {
        lines.push(`• Provas realizadas hoje: 0/3`);
      }
      lines.push('');
    }

    const starredCardIds = Object.keys(appState.starredItems?.cards || {}).filter((id) => appState.starredItems.cards[id]);
    const starredQuestionKeys = Object.keys(appState.starredItems?.questions || {}).filter((k) => appState.starredItems.questions[k]);
    if (starredCardIds.length > 0 || starredQuestionKeys.length > 0) {
      const starredLabels = [];
      for (const key of ['quimica', 'biologia', 'fisica']) {
        const subj = subjects[key];
        if (!subj) continue;
        for (const c of subj.cards) {
          if (appState.starredItems?.cards?.[c.id]) {
            starredLabels.push(`${c.id} (${c.topic})`);
          }
        }
        subj.exams.forEach((ex) => {
          ex.questions.forEach((q, qIdx) => {
            const qKey = `${key}:${getExamQuestionKey(q, ex.id, qIdx + 1)}`;
            if (appState.starredItems?.questions?.[qKey]) {
              starredLabels.push(`${subj.title} ${ex.title.split('—')[0].trim()} Q${qIdx + 1}`);
            }
          });
        });
      }
      if (starredLabels.length > 0) {
        const extra = starredLabels.length > 8 ? ` (+ ${starredLabels.length - 8} outro(s))` : '';
        lines.push(`⭐ *Favoritas / Dúvidas (${starredLabels.length}):* ${starredLabels.slice(0, 8).join(', ')}${extra}`);
        lines.push('');
      }
    }

    lines.push('--- SAVE_JSON_START ---');
    lines.push(JSON.stringify(appState));
    lines.push('--- SAVE_JSON_END ---');

    return lines.join('\n');
  }

  function applyStudyGuideExerciseOrder(q, cacheKey) {
    if (!q || !Array.isArray(q.options) || q.options.length <= 1) return q;
    let order = studyGuideExerciseOrders[cacheKey];
    if (!isValidOptionOrder(order, q.options.length)) {
      order = shuffleArrayInPlace(Array.from({ length: q.options.length }, (_, i) => i));
      studyGuideExerciseOrders[cacheKey] = order;
    }
    return applyQuestionOptionOrder(q, order);
  }

  function collectStudyGuideData(scope = studyGuideScope, subjectFilter = studyGuideSubject, shuffleExercises = studyGuideHideAnswers) {
    const subjects = getSubjectsMap();
    const subjectKeys = ['quimica', 'biologia', 'fisica'].includes(subjectFilter)
      ? [subjectFilter]
      : ['quimica', 'biologia', 'fisica'];
    const includeErrors = scope !== 'starred';
    const includeStarred = scope !== 'errors';
    const seenStarredCardIds = new Set();
    const seenStarredQuestionKeys = new Set();
    const subjectSections = [];

    if (includeErrors) {
      for (const key of subjectKeys) {
        const subj = subjects[key];
        const st = appState.subjects[key];
        if (!subj || !st) continue;
        const pendingVf = getPendingVfErrorCards(subj, st).map((c) => {
          const isStarred = isStarredItem('cards', c.id);
          if (isStarred) seenStarredCardIds.add(c.id);
          return { ...c, _subjKey: key, _subjTitle: subj.title, _isStarred: isStarred };
        });
        const pendingExam = getPendingExamErrorQuestions(subj, st).map((q) => {
          const starKey = `${key}:${q._errorKey}`;
          const isStarred = isStarredItem('questions', starKey);
          if (isStarred) seenStarredQuestionKeys.add(starKey);
          const enriched = enrichQuestionForPractice(q, Math.max(0, (Number(q._sourceNumber) || 1) - 1), key, subj, {
            id: q._sourceExamId,
            title: q._sourceExamTitle,
          });
          enriched._rawErrorKey = q._errorKey;
          enriched._practiceKey = starKey;
          const displayQ = shuffleExercises ? applyStudyGuideExerciseOrder(enriched, starKey) : enriched;
          return { ...displayQ, _isStarred: isStarred };
        });
        if (pendingVf.length === 0 && pendingExam.length === 0) continue;
        subjectSections.push({ key, title: subj.title, pendingVf, pendingExam });
      }
    }

    let extraStarredCards = [];
    let extraStarredQuestions = [];
    let alreadyIncludedStarredCount = 0;
    if (includeStarred) {
      const allowedKeySet = new Set(subjectKeys);
      const allStarredCards = collectStarredCards().filter((c) => allowedKeySet.has(c._subjKey));
      const allStarredQuestions = collectStarredQuestions().filter((q) => allowedKeySet.has(q._subjKey));
      const maybeShuffleStarred = (list) => (
        shuffleExercises
          ? list.map((q) => applyStudyGuideExerciseOrder(q, q._practiceKey || `${q._subjKey}:${q.id || q.text}`))
          : list
      );
      if (includeErrors) {
        extraStarredCards = allStarredCards.filter((c) => !seenStarredCardIds.has(c.id));
        extraStarredQuestions = maybeShuffleStarred(
          allStarredQuestions.filter((q) => !seenStarredQuestionKeys.has(q._practiceKey))
        );
        alreadyIncludedStarredCount =
          (allStarredCards.length - extraStarredCards.length) +
          (allStarredQuestions.length - extraStarredQuestions.length);
      } else {
        extraStarredCards = allStarredCards;
        extraStarredQuestions = maybeShuffleStarred(allStarredQuestions);
      }
    }

    return {
      scope,
      subjectSections,
      extraStarredCards,
      extraStarredQuestions,
      alreadyIncludedStarredCount,
    };
  }

  function getStudyGuideScopeMeta(scope = studyGuideScope, subjectFilter = studyGuideSubject) {
    const subjects = getSubjectsMap();
    const subjTitle = ['quimica', 'biologia', 'fisica'].includes(subjectFilter)
      ? (subjects[subjectFilter]?.title || subjectFilter)
      : '';
    const subjSuffix = subjTitle ? ` • ${subjTitle}` : '';
    if (scope === 'errors') {
      return {
        label: `Apenas Erros Pendentes${subjSuffix}`,
        emptyMsg: `🎉 Nenhum erro pendente${subjTitle ? ` em ${subjTitle}` : ''} no momento! Tudo revisado.`,
      };
    }
    if (scope === 'starred') {
      return {
        label: `Apenas Favoritas ⭐${subjSuffix}`,
        emptyMsg: `⭐ Nenhum item favoritado${subjTitle ? ` em ${subjTitle}` : ''} no momento. Use ☆ / ⭐ nos cartões, provas ou painel.`,
      };
    }
    return {
      label: `Erros pendentes + ⭐ Favoritas${subjSuffix}`,
      emptyMsg: `🎉 Nenhum erro pendente nem item favoritado${subjTitle ? ` em ${subjTitle}` : ''} no momento! Tudo revisado.`,
    };
  }

  function formatGuideExamPrefix(q, fallbackTitle = 'Prova') {
    const baseTitle = q?._sourceExamTitle || fallbackTitle;
    const numPart = q?._sourceNumber ? ` • Q${q._sourceNumber}` : '';
    return `${baseTitle}${numPart}`;
  }

  function buildStudyGuideText(scope = studyGuideScope, hideAnswers = studyGuideHideAnswers, subjectFilter = studyGuideSubject) {
    const letters = ['A', 'B', 'C', 'D'];
    const {
      subjectSections,
      extraStarredCards,
      extraStarredQuestions,
      alreadyIncludedStarredCount,
    } = collectStudyGuideData(scope, subjectFilter, hideAnswers);
    const { label, emptyMsg } = getStudyGuideScopeMeta(scope, subjectFilter);
    const modeSuffix = hideAnswers ? ' • Modo exercício (sem gabarito)' : '';
    const sections = [];

    const formatVfText = (c, prefixLabel) => {
      if (hideAnswers) {
        return `• ${prefixLabel} ( ) V  ( ) F — ${c.statement}`;
      }
      return `• ${prefixLabel} (${c.answer ? 'V' : 'F'}) ${c.statement}\n  💡 ${c.explanation}`;
    };

    const formatExamText = (q, prefixLabel) => {
      if (hideAnswers) {
        const opts = Array.isArray(q.options)
          ? q.options.map((optText, optIdx) => `  [ ] ${letters[optIdx]}) ${optText}`).join('\n')
          : '';
        return opts ? `• ${prefixLabel} ${q.text}\n${opts}` : `• ${prefixLabel} ${q.text}`;
      }
      const ansLetter = letters[q.correct] || '?';
      const ansText = q.options?.[q.correct] || '';
      return `• ${prefixLabel} ${q.text}\n  ✅ Gabarito: ${ansLetter}) ${ansText}\n  💡 ${q.explanation}`;
    };

    for (const sec of subjectSections) {
      const block = [`🔹 *${sec.title.toUpperCase()}*`];
      if (sec.pendingVf.length > 0) {
        block.push(`_Flashcards V/F pendentes (${sec.pendingVf.length}):_`);
        sec.pendingVf.forEach((c) => {
          const starMark = c._isStarred ? ' ⭐' : '';
          block.push(formatVfText(c, `[${c.topic}]${starMark}`));
        });
      }
      if (sec.pendingExam.length > 0) {
        block.push(`_Questões de Prova pendentes (${sec.pendingExam.length}):_`);
        sec.pendingExam.forEach((q) => {
          const starMark = q._isStarred ? ' ⭐' : '';
          block.push(formatExamText(q, `(${formatGuideExamPrefix(q, 'Prova')})${starMark}`));
        });
      }
      sections.push(block.join('\n'));
    }

    if (extraStarredCards.length > 0 || extraStarredQuestions.length > 0) {
      const heading = scope === 'all' && alreadyIncludedStarredCount > 0
        ? `⭐ *OUTRAS FAVORITAS / DÚVIDAS (${extraStarredCards.length + extraStarredQuestions.length})*`
        : `⭐ *FAVORITAS / DÚVIDAS (${extraStarredCards.length + extraStarredQuestions.length})*`;
      const starBlock = [heading];
      extraStarredCards.forEach((c) => {
        starBlock.push(formatVfText(c, `[${c._subjTitle} • ${c.topic}]`));
      });
      extraStarredQuestions.forEach((q) => {
        starBlock.push(formatExamText(q, `(${formatGuideExamPrefix(q, q._subjTitle || 'Prova')})`));
      });
      sections.push(starBlock.join('\n'));
    } else if (scope === 'all' && alreadyIncludedStarredCount > 0) {
      sections.push(`⭐ _Todos os ${alreadyIncludedStarredCount} item(ns) favoritado(s) já estão marcados com ⭐ acima._`);
    }

    if (sections.length === 0) {
      return `📖 *GUIA DE REVISÃO — PANTOJA (8º ANO)*\n📅 Dia ${appState.dayNumber || 1} (${formatDateBR(appState.currentDay)}) • ${label}${modeSuffix}\n\n${emptyMsg}`;
    }

    return [
      `📖 *GUIA DE REVISÃO — PANTOJA (8º ANO)*`,
      `📅 Dia ${appState.dayNumber || 1} (${formatDateBR(appState.currentDay)}) • ${label}${modeSuffix}`,
      '',
      ...sections.flatMap((s) => [s, '']),
    ].join('\n').trim();
  }

  function buildStudyGuidePrintHtml(scope = studyGuideScope, hideAnswers = studyGuideHideAnswers, subjectFilter = studyGuideSubject) {
    const letters = ['A', 'B', 'C', 'D'];
    const {
      subjectSections,
      extraStarredCards,
      extraStarredQuestions,
      alreadyIncludedStarredCount,
    } = collectStudyGuideData(scope, subjectFilter, hideAnswers);
    const { label, emptyMsg } = getStudyGuideScopeMeta(scope, subjectFilter);
    const modeSuffix = hideAnswers ? ' • Modo exercício (sem gabarito)' : '';
    const sectionBlocks = [];

    const renderVfPrintItem = (c, headerPrefix) => {
      const ansTag = hideAnswers ? '(   ) V   (   ) F' : `(${c.answer ? 'V' : 'F'})`;
      const expHtml = hideAnswers ? '' : `<p class="print-guide-exp">💡 ${escapeHtml(c.explanation)}</p>`;
      return `
        <div class="print-guide-item">
          <p><strong>${headerPrefix} ${ansTag}</strong> ${escapeHtml(c.statement)}</p>
          ${expHtml}
        </div>
      `;
    };

    const renderExamPrintItem = (q, headerPrefix) => {
      if (hideAnswers) {
        const optsHtml = Array.isArray(q.options)
          ? `<ul class="print-guide-opts">${q.options.map((optText, optIdx) => `<li>☐ ${letters[optIdx]}) ${escapeHtml(optText)}</li>`).join('')}</ul>`
          : '';
        return `
          <div class="print-guide-item">
            <p><strong>${headerPrefix}</strong> ${escapeHtml(q.text)}</p>
            ${optsHtml}
          </div>
        `;
      }
      const ansLetter = letters[q.correct] || '?';
      const ansText = q.options?.[q.correct] || '';
      return `
        <div class="print-guide-item">
          <p><strong>${headerPrefix}</strong> ${escapeHtml(q.text)}</p>
          <p><strong>Gabarito: ${ansLetter})</strong> ${escapeHtml(ansText)}</p>
          <p class="print-guide-exp">💡 ${escapeHtml(q.explanation)}</p>
        </div>
      `;
    };

    for (const sec of subjectSections) {
      const vfHtml = sec.pendingVf.length > 0
        ? `<h3>Flashcards V/F pendentes (${sec.pendingVf.length})</h3>
           ${sec.pendingVf.map((c) => renderVfPrintItem(c, `[${escapeHtml(c.topic)}]${c._isStarred ? ' ⭐' : ''}`)).join('')}`
        : '';

      const examHtml = sec.pendingExam.length > 0
        ? `<h3>Questões de Prova pendentes (${sec.pendingExam.length})</h3>
           ${sec.pendingExam.map((q) => renderExamPrintItem(q, `(${escapeHtml(formatGuideExamPrefix(q, 'Prova'))})${q._isStarred ? ' ⭐' : ''}`)).join('')}`
        : '';

      sectionBlocks.push(`<section class="print-guide-section"><h2>${escapeHtml(sec.title)}</h2>${vfHtml}${examHtml}</section>`);
    }

    if (extraStarredCards.length > 0 || extraStarredQuestions.length > 0) {
      const starCardsHtml = extraStarredCards
        .map((c) => renderVfPrintItem(c, `[${escapeHtml(c._subjTitle)} • ${escapeHtml(c.topic)}]`))
        .join('');
      const starQuestionsHtml = extraStarredQuestions
        .map((q) => renderExamPrintItem(q, `(${escapeHtml(formatGuideExamPrefix(q, q._subjTitle || 'Prova'))})`))
        .join('');
      const heading = scope === 'all' && alreadyIncludedStarredCount > 0
        ? `⭐ Outras Favoritas / Dúvidas (${extraStarredCards.length + extraStarredQuestions.length})`
        : `⭐ Favoritas / Dúvidas (${extraStarredCards.length + extraStarredQuestions.length})`;
      sectionBlocks.push(`
        <section class="print-guide-section">
          <h2>${heading}</h2>
          ${starCardsHtml}
          ${starQuestionsHtml}
        </section>
      `);
    } else if (scope === 'all' && alreadyIncludedStarredCount > 0) {
      sectionBlocks.push(`<p class="print-guide-exp">⭐ Todos os ${alreadyIncludedStarredCount} item(ns) favoritado(s) já estão marcados com ⭐ acima.</p>`);
    }

    return `
      <header class="print-guide-header">
        <h1>📖 Guia de Revisão — Pantoja (8º Ano)</h1>
        <p>Dia ${escapeHtml(appState.dayNumber || 1)} (${escapeHtml(formatDateBR(appState.currentDay))}) • ${escapeHtml(label)}${escapeHtml(modeSuffix)}</p>
      </header>
      ${sectionBlocks.length > 0 ? sectionBlocks.join('') : `<p>${escapeHtml(emptyMsg)}</p>`}
    `;
  }

  function updateRestoreBackupButton() {
    const btn = document.getElementById('btn-restore-backup');
    if (!btn) return;
    const backup = getStoredPreActionBackup();
    btn.hidden = !backup;
    if (!backup) return;
    const summary = getSaveSummaryLabel(backup);
    const label = `↩️ Restaurar backup (${summary})`;
    btn.dataset.defaultLabel = label;
    if (btn.dataset.confirmPending !== 'true') {
      btn.textContent = label;
    }
    btn.title = `Restaurar estado salvo antes da última ação crítica (${summary})`;
  }

  function updateReportTextarea() {
    const ta = document.getElementById('report-textarea');
    const labelEl = document.getElementById('report-textarea-label');
    const tabsEl = document.getElementById('report-preview-tabs');
    const scopeBarEl = document.getElementById('report-guide-scope-bar');
    const subjBarEl = document.getElementById('report-guide-subject-bar');
    const hideGuideCb = document.getElementById('report-guide-hide-answers');
    const reshuffleGuideBtn = document.getElementById('btn-reshuffle-study-guide');
    const guideData = collectStudyGuideData(studyGuideScope, studyGuideSubject, studyGuideHideAnswers);
    const guideVfCount = guideData.subjectSections.reduce((acc, s) => acc + s.pendingVf.length, 0)
      + guideData.extraStarredCards.length;
    const guideExamCount = guideData.subjectSections.reduce((acc, s) => acc + s.pendingExam.length, 0)
      + guideData.extraStarredQuestions.length;
    const hasGuideItems = guideVfCount > 0 || guideExamCount > 0;
    const hasGuideExamQuestions = guideExamCount > 0;
    if (tabsEl) {
      for (const btn of tabsEl.querySelectorAll('button[data-preview]')) {
        btn.className = btn.dataset.preview === reportPreviewMode ? 'btn-xs primary' : 'btn-xs outline secondary';
      }
    }
    if (scopeBarEl) {
      scopeBarEl.hidden = reportPreviewMode !== 'guide';
      for (const btn of scopeBarEl.querySelectorAll('button[data-scope]')) {
        btn.className = btn.dataset.scope === studyGuideScope ? 'btn-xs primary' : 'btn-xs outline secondary';
      }
    }
    if (subjBarEl) {
      subjBarEl.hidden = reportPreviewMode !== 'guide';
      for (const btn of subjBarEl.querySelectorAll('button[data-subj]')) {
        btn.className = btn.dataset.subj === studyGuideSubject ? 'btn-xs primary' : 'btn-xs outline secondary';
      }
    }
    if (hideGuideCb) {
      hideGuideCb.checked = studyGuideHideAnswers;
    }
    if (reshuffleGuideBtn) {
      reshuffleGuideBtn.hidden = !(reportPreviewMode === 'guide' && studyGuideHideAnswers && hasGuideExamQuestions);
    }
    if (labelEl) {
      const { label } = getStudyGuideScopeMeta(studyGuideScope, studyGuideSubject);
      const modeHint = studyGuideHideAnswers ? ' • Modo exercício' : ', sem JSON';
      const countParts = [];
      if (guideVfCount > 0) countParts.push(`${guideVfCount} V/F`);
      if (guideExamCount > 0) countParts.push(`${guideExamCount} Q`);
      const countsHint = countParts.length > 0 ? ` • ${countParts.join(', ')}` : '';
      labelEl.textContent = reportPreviewMode === 'guide'
        ? `Guia de Revisão (${label}${modeHint}${countsHint}):`
        : 'Resumo para WhatsApp + JSON de Save:';
    }
    const copyGuideBtn = document.getElementById('btn-copy-study-guide');
    const downloadGuideBtn = document.getElementById('btn-download-study-guide');
    const printGuideBtn = document.getElementById('btn-print-study-guide');
    const guidePracticeRow = document.getElementById('dialog-guide-practice-actions');
    const practiceGuideVfBtn = document.getElementById('btn-practice-guide-vf');
    const practiceGuideExamsBtn = document.getElementById('btn-practice-guide-exams');
    if (copyGuideBtn) {
      copyGuideBtn.textContent = studyGuideHideAnswers
        ? '📖 Copiar Exercícios (sem gabarito)'
        : '📖 Copiar Guia (sem JSON)';
      copyGuideBtn.disabled = !hasGuideItems;
    }
    if (downloadGuideBtn) downloadGuideBtn.disabled = !hasGuideItems;
    if (printGuideBtn) printGuideBtn.disabled = !hasGuideItems;
    if (practiceGuideVfBtn) {
      practiceGuideVfBtn.hidden = reportPreviewMode !== 'guide' || guideVfCount === 0;
      if (guideVfCount > 0) {
        practiceGuideVfBtn.textContent = `🎯 Treinar V/F do Guia (${guideVfCount})`;
      }
    }
    if (practiceGuideExamsBtn) {
      practiceGuideExamsBtn.hidden = reportPreviewMode !== 'guide' || guideExamCount === 0;
      if (guideExamCount > 0) {
        practiceGuideExamsBtn.textContent = `🧠 Treinar Provas do Guia (${guideExamCount})`;
      }
    }
    if (guidePracticeRow) {
      guidePracticeRow.hidden = reportPreviewMode !== 'guide' || !hasGuideItems;
    }
    if (ta) {
      ta.value = reportPreviewMode === 'guide'
        ? buildStudyGuideText(studyGuideScope, studyGuideHideAnswers, studyGuideSubject)
        : generateReportAndSaveText();
    }
    updateRestoreBackupButton();
  }

  document.getElementById('report-preview-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-preview]');
    if (!btn) return;
    reportPreviewMode = btn.dataset.preview === 'guide' ? 'guide' : 'report';
    updateReportTextarea();
  });

  document.getElementById('report-guide-scope-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-scope]');
    if (!btn) return;
    const nextScope = btn.dataset.scope;
    studyGuideScope = nextScope === 'errors' || nextScope === 'starred' ? nextScope : 'all';
    updateReportTextarea();
  });

  document.getElementById('report-guide-subject-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-subj]');
    if (!btn) return;
    const nextSubj = btn.dataset.subj;
    studyGuideSubject = ['quimica', 'biologia', 'fisica'].includes(nextSubj) ? nextSubj : 'all';
    updateReportTextarea();
  });

  document.getElementById('report-guide-hide-answers')?.addEventListener('change', (e) => {
    studyGuideHideAnswers = Boolean(e.target.checked);
    if (studyGuideHideAnswers) {
      studyGuideExerciseOrders = {};
    }
    updateReportTextarea();
  });

  document.getElementById('btn-reshuffle-study-guide')?.addEventListener('click', () => {
    studyGuideExerciseOrders = {};
    updateReportTextarea();
    showToast('🔀 Alternativas reembaralhadas para o modo exercício!');
  });

  document.getElementById('btn-practice-guide-vf')?.addEventListener('click', () => {
    const data = collectStudyGuideData(studyGuideScope, studyGuideSubject, false);
    const cardsToPractice = [
      ...data.subjectSections.flatMap((s) => s.pendingVf),
      ...data.extraStarredCards,
    ];
    if (cardsToPractice.length === 0) return;
    const { label } = getStudyGuideScopeMeta(studyGuideScope, studyGuideSubject);
    examPausedByDialog = false;
    if (dialogReport?.open) {
      dialogReport.close();
    }
    openCustomVfPractice(
      cardsToPractice,
      '📖 Treino V/F — Guia de Revisão',
      `📖 Recorte: ${label} (${cardsToPractice.length} card(s)) • Progresso diário preservado`,
      {
        customKind: 'study-guide-vf',
        customHeading: '📖 Treino V/F do Guia concluído!',
      }
    );
  });

  document.getElementById('btn-practice-guide-exams')?.addEventListener('click', () => {
    const data = collectStudyGuideData(studyGuideScope, studyGuideSubject, false);
    const questionsToPractice = [
      ...data.subjectSections.flatMap((s) =>
        s.pendingExam.map((q) => ({
          ...q,
          _sourceExamTitle:
            q._sourceExamTitle && q._subjTitle && !q._sourceExamTitle.startsWith(`${q._subjTitle} • `)
              ? `${q._subjTitle} • ${q._sourceExamTitle}`
              : q._sourceExamTitle,
        }))
      ),
      ...data.extraStarredQuestions,
    ];
    if (questionsToPractice.length === 0) return;
    const { label } = getStudyGuideScopeMeta(studyGuideScope, studyGuideSubject);
    examPausedByDialog = false;
    if (dialogReport?.open) {
      dialogReport.close();
    }
    openCustomExamPractice(questionsToPractice, {
      id: 'study-guide-practice',
      subjTitle: '📖 Guia de Revisão',
      title: `Guia de Revisão (${questionsToPractice.length} Q)`,
      attemptLabel: `📖 Recorte: ${label} (${questionsToPractice.length} questão(ões)) • Sem gastar tentativas`,
      noticeHtml: `📖 <strong>Treino do Guia (${escapeHtml(label)}):</strong> Pratique exatamente as questões filtradas sem gastar tentativas do dia. Acertos também dão baixa nas pendências!`,
    });
  });

  let toastTimer = null;
  let glossaryToastTimer = null;
  let globalToastTimer = null;

  async function copyTextToClipboard(text) {
    const content = String(text ?? '');
    if (!content) return false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(content);
        return true;
      } catch (err) {
        // Fallback below when Clipboard API is unavailable or denied
      }
    }
    const tempTa = document.createElement('textarea');
    tempTa.value = content;
    tempTa.setAttribute('readonly', '');
    tempTa.style.position = 'fixed';
    tempTa.style.left = '-9999px';
    tempTa.style.opacity = '0';
    document.body.appendChild(tempTa);
    tempTa.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    tempTa.remove();
    return ok;
  }

  function showToast(msg) {
    const isReportOpen = Boolean(dialogReport && dialogReport.open);
    const isGlossaryOpen = Boolean(dialogGlossary && dialogGlossary.open);
    const toast = isReportOpen
      ? document.getElementById('report-feedback-toast')
      : isGlossaryOpen
      ? document.getElementById('glossary-feedback-toast')
      : document.getElementById('global-toast');
    if (!toast) return;

    if (isReportOpen) {
      if (toastTimer) clearTimeout(toastTimer);
      toast.textContent = msg;
      toast.hidden = false;
      toastTimer = setTimeout(() => {
        toast.hidden = true;
        toastTimer = null;
      }, 3500);
    } else if (isGlossaryOpen) {
      if (glossaryToastTimer) clearTimeout(glossaryToastTimer);
      toast.textContent = msg;
      toast.hidden = false;
      glossaryToastTimer = setTimeout(() => {
        toast.hidden = true;
        glossaryToastTimer = null;
      }, 3500);
    } else {
      if (globalToastTimer) clearTimeout(globalToastTimer);
      toast.textContent = msg;
      toast.hidden = false;
      globalToastTimer = setTimeout(() => {
        toast.hidden = true;
        globalToastTimer = null;
      }, 3500);
    }
  }

  document.getElementById('btn-copy-report').addEventListener('click', async () => {
    const reportText = generateReportAndSaveText();
    if (reportPreviewMode !== 'report') {
      reportPreviewMode = 'report';
      updateReportTextarea();
    } else {
      updateReportTextarea();
    }
    const ta = document.getElementById('report-textarea');
    const copied = await copyTextToClipboard(reportText);
    if (copied) {
      showToast('✅ Relatório + Save JSON copiado! Só colar no WhatsApp do Peter.');
    } else {
      ta.select();
      showToast('⚠️ Selecione e copie o texto manualmente.');
    }
  });

  document.getElementById('btn-copy-study-guide')?.addEventListener('click', async () => {
    const guideText = buildStudyGuideText();
    const copied = await copyTextToClipboard(guideText);
    const successMsg = studyGuideHideAnswers
      ? '📖 Lista de exercícios (sem gabarito) copiada! Pronta para treinar ou imprimir.'
      : '📖 Guia de Revisão (sem JSON) copiado! Pronto para estudar ou imprimir.';
    showToast(copied ? successMsg : '⚠️ Não foi possível copiar automaticamente.');
  });

  document.getElementById('btn-download-study-guide')?.addEventListener('click', () => {
    const guideText = buildStudyGuideText(studyGuideScope, studyGuideHideAnswers, studyGuideSubject);
    const scopeSuffix = studyGuideScope === 'all' ? '' : `-${studyGuideScope}`;
    const subjSuffix = studyGuideSubject === 'all' ? '' : `-${studyGuideSubject}`;
    const modeSuffix = studyGuideHideAnswers ? '-exercicio' : '';
    const blob = new Blob([guideText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pantoja-guia-revisao${subjSuffix}${scopeSuffix}${modeSuffix}-dia-${appState.dayNumber || 1}-${appState.currentDay}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('💾 Guia de Revisão (.txt) baixado com sucesso!');
  });

  document.getElementById('btn-print-study-guide')?.addEventListener('click', () => {
    const printArea = document.getElementById('print-study-guide-area');
    if (!printArea) return;
    printArea.innerHTML = buildStudyGuidePrintHtml(studyGuideScope, studyGuideHideAnswers, studyGuideSubject);
    if (examPausedByDialog) {
      examPausedForPrint = true;
    }
    if (dialogReport?.open) {
      dialogReport.close();
    }
    window.print();
  });

  document.getElementById('btn-download-json').addEventListener('click', () => {
    const jsonStr = JSON.stringify(appState, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pantoja-save-dia-${appState.dayNumber || 1}-${appState.currentDay}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('💾 Arquivo JSON baixado com sucesso!');
  });

  function getSaveSummaryLabel(stateObj = appState) {
    const dayNum = stateObj?.dayNumber || 1;
    const totalHist = ['quimica', 'biologia', 'fisica'].reduce(
      (acc, k) => acc + (Array.isArray(stateObj?.subjects?.[k]?.examHistory) ? stateObj.subjects[k].examHistory.length : 0),
      0
    );
    const totalStars = Object.values(stateObj?.starredItems?.cards || {}).filter(Boolean).length
      + Object.values(stateObj?.starredItems?.questions || {}).filter(Boolean).length;
    return `Dia ${dayNum} • ${totalHist} prova(s) no histórico • ${totalStars} favorita(s)`;
  }

  function importSaveFromText(rawText) {
    if (!rawText || !rawText.trim()) {
      showToast('⚠️ Cole um JSON válido primeiro.');
      return;
    }

    let jsonCandidate = rawText.trim();
    const startMarker = '--- SAVE_JSON_START ---';
    const endMarker = '--- SAVE_JSON_END ---';
    if (jsonCandidate.includes(startMarker) && jsonCandidate.includes(endMarker)) {
      jsonCandidate = jsonCandidate.split(startMarker)[1].split(endMarker)[0].trim();
    }

    try {
      const parsed = JSON.parse(jsonCandidate);
      if (!isValidSavedStateObject(parsed)) {
        throw new Error('Formato inválido');
      }
      savePreActionBackup(appState);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      appState = loadState();
      const today = getTodayString();
      if (!appState.currentDay || appState.currentDay < today) {
        appState.currentDay = today;
      }
      examFocusMode = Boolean(appState.examFocusMode);
      resultFocusMode = Boolean(appState.resultFocusMode);
      examAutoAdvance = Boolean(appState.examAutoAdvance);
      vfAutoAdvance = Boolean(appState.vfAutoAdvance);
      resetTransientStudyState();
      saveState();
      applyTheme(appState.theme || 'light');
      renderDashboard();
      updateReportTextarea();
      const importTextarea = document.getElementById('import-json-textarea');
      if (importTextarea) importTextarea.value = '';
      showView('view-dashboard');
      const finishedHint = isDayFullyFinished(appState)
        ? ` • Dia ${appState.dayNumber || 1} concluído (use "Iniciar Dia ${(appState.dayNumber || 1) + 1}" quando quiser avançar)`
        : '';
      showToast(`✅ Save JSON carregado! ${getSaveSummaryLabel(appState)}${finishedHint}`);
    } catch (err) {
      showToast('❌ Erro ao ler o JSON. Verifique se copiou o texto completo.');
    }
  }

  function setupTwoStepConfirm(buttonEl, confirmLabel, onConfirm, shouldConfirmFn = () => true) {
    if (!buttonEl) return null;
    if (!buttonEl.dataset.defaultLabel) {
      buttonEl.dataset.defaultLabel = buttonEl.textContent;
    }
    let confirmTimer = null;

    const resetButton = () => {
      buttonEl.dataset.confirmPending = 'false';
      buttonEl.textContent = buttonEl.dataset.defaultLabel || buttonEl.textContent;
      buttonEl.classList.remove('is-confirming');
      if (confirmTimer) {
        clearTimeout(confirmTimer);
        confirmTimer = null;
      }
    };

    buttonEl.addEventListener('click', () => {
      if (!shouldConfirmFn() || buttonEl.dataset.confirmPending === 'true') {
        resetButton();
        onConfirm();
        return;
      }
      if (!buttonEl.dataset.defaultLabel) {
        buttonEl.dataset.defaultLabel = buttonEl.textContent;
      }
      buttonEl.dataset.confirmPending = 'true';
      buttonEl.textContent = typeof confirmLabel === 'function' ? confirmLabel() : confirmLabel;
      buttonEl.classList.add('is-confirming');
      confirmTimer = setTimeout(resetButton, 4000);
    });

    return resetButton;
  }

  document.getElementById('btn-import-json-text').addEventListener('click', () => {
    const raw = document.getElementById('import-json-textarea').value;
    importSaveFromText(raw);
  });

  document.getElementById('input-import-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importSaveFromText(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  resetDashboardNextDayConfirm = setupTwoStepConfirm(
    document.getElementById('btn-dashboard-next-day'),
    () => `⚠️ Clique de novo p/ iniciar Dia ${(appState.dayNumber || 1) + 1}`,
    () => {
      resetTransientStudyState();
      advanceToNextDay();
      showToast(`🌅 Dia ${appState.dayNumber} iniciado! Cartões com erros foram priorizados.`);
    }
  );

  // ==========================================================================
  // GLOSSARY / QUICK CONCEPT SEARCH MODAL
  // ==========================================================================
  let glossarySubjectFilter = 'all';
  let glossarySource = 'cards'; // 'cards' | 'exams'
  let glossaryHighlightedCardId = null;
  let lastGlossaryExportText = '';
  let lastGlossaryMatchedCards = [];
  let lastGlossaryMatchedExams = [];
  let glossaryAutoTestOptionOrders = {}; // { [starKey]: number[] }
  let glossaryAutoTestCardOrder = null; // string[] | null
  let glossaryAutoTestExamOrder = null; // string[] | null
  let glossaryAutoTestAnswers = {}; // { [itemKey]: { choice?: string | number, isCorrect?: boolean, revealed?: boolean } }

  function applyGlossaryExamOptionOrder(q, starKey) {
    if (!q || !Array.isArray(q.options) || q.options.length <= 1) return q;
    let order = glossaryAutoTestOptionOrders[starKey];
    if (!isValidOptionOrder(order, q.options.length)) {
      order = shuffleArrayInPlace(Array.from({ length: q.options.length }, (_, optIdx) => optIdx));
      glossaryAutoTestOptionOrders[starKey] = order;
    }
    return applyQuestionOptionOrder(q, order);
  }

  function normalizeSearchText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function highlightSearchMatch(text, normalizedQuery) {
    const raw = String(text ?? '');
    if (!normalizedQuery) return escapeHtml(raw);

    let norm = '';
    const starts = [];
    const ends = [];
    let origPos = 0;

    for (const ch of raw) {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (const bCh of base) {
        norm += bCh;
        starts.push(origPos);
        ends.push(origPos + ch.length);
      }
      origPos += ch.length;
    }

    const qLen = normalizedQuery.length;
    if (!norm.includes(normalizedQuery)) return escapeHtml(raw);

    let out = '';
    let lastOrigIdx = 0;
    let searchFrom = 0;

    while (searchFrom < norm.length) {
      const matchIdx = norm.indexOf(normalizedQuery, searchFrom);
      if (matchIdx === -1) break;
      const origStart = starts[matchIdx];
      const origEnd = ends[matchIdx + qLen - 1];
      if (origStart > lastOrigIdx) {
        out += escapeHtml(raw.slice(lastOrigIdx, origStart));
      }
      out += `<mark>${escapeHtml(raw.slice(origStart, origEnd))}</mark>`;
      lastOrigIdx = origEnd;
      searchFrom = matchIdx + qLen;
    }

    if (lastOrigIdx < raw.length) {
      out += escapeHtml(raw.slice(lastOrigIdx));
    }
    return out;
  }

  const GLOSSARY_STOPWORDS = new Set([
    'para', 'como', 'mais', 'menos', 'entre', 'sobre', 'porque', 'quando', 'onde', 'qual',
    'quais', 'quem', 'essa', 'esse', 'esta', 'este', 'isso', 'isto', 'aqui', 'muito', 'muita',
    'sempre', 'nunca', 'apenas', 'somente', 'cada', 'todo', 'toda', 'todos', 'todas', 'outro',
    'outra', 'outros', 'outras', 'pode', 'podem', 'fazer', 'feito', 'sendo', 'foram', 'eram',
    'estao', 'estava', 'verdadeiro', 'falso', 'correta', 'correto', 'alternativa', 'questao',
    'afirmacao', 'prova', 'gabarito', 'macete', 'exemplo', 'parte', 'maior', 'menor', 'igual',
    'mesmo', 'mesma', 'ainda', 'depois', 'antes', 'durante', 'atraves', 'pelas', 'pelos',
    'nesse', 'nessa', 'neste', 'nesta', 'desse', 'dessa', 'deste', 'desta', 'forma', 'modo',
    'causa', 'efeito', 'processo', 'sistema', 'tabela', 'grafico', 'pagina', 'apostila',
    'reforco', 'testando', 'previa',
  ]);

  function extractTopicSearchQuery(topic) {
    const cleaned = String(topic || '')
      .replace(/\([^)]*\)/g, ' ')
      .split(/\s+vs\.?\s+|[—:–,/]/i)[0]
      .trim();
    const words = cleaned
      .replace(/[^0-9A-Za-zÀ-ÿ]+/g, ' ')
      .split(/\s+/)
      .filter((w) => normalizeSearchText(w).length >= 3);
    const meaningful = words.filter((w) => !GLOSSARY_STOPWORDS.has(normalizeSearchText(w)));
    const pool = meaningful.length > 0 ? meaningful : words;
    pool.sort((a, b) => normalizeSearchText(b).length - normalizeSearchText(a).length);
    return (pool[0] || '').trim();
  }

  function extractQuestionGlossaryQuery(q, subjFilter = 'all') {
    if (!q) return '';
    const subjects = getSubjectsMap();
    const keys = subjFilter === 'all' ? ['quimica', 'biologia', 'fisica'] : [subjFilter];
    const cardHaystacks = [];
    for (const k of keys) {
      const subj = subjects[k];
      if (!subj) continue;
      for (const c of subj.cards) {
        cardHaystacks.push(normalizeSearchText(`${c.topic} ${c.statement} ${c.explanation} ${subj.title}`));
      }
    }

    const correctOpt = Array.isArray(q.options) && typeof q.correct === 'number' ? (q.options[q.correct] || '') : '';
    const rawWords = `${q.text || ''} ${correctOpt} ${q.explanation || ''}`
      .replace(/[^0-9A-Za-zÀ-ÿ]+/g, ' ')
      .split(/\s+/);

    const candidates = [];
    const seen = new Set();
    for (const rawWord of rawWords) {
      const norm = normalizeSearchText(rawWord);
      if (norm.length < 5 || GLOSSARY_STOPWORDS.has(norm) || seen.has(norm)) continue;
      seen.add(norm);
      const hitCount = cardHaystacks.reduce((acc, h) => acc + (h.includes(norm) ? 1 : 0), 0);
      if (hitCount > 0) {
        candidates.push({ rawWord, norm, hitCount });
      }
    }

    if (candidates.length === 0) return '';
    // Prefer specific scientific terms (1-6 card hits), breaking ties by word length
    candidates.sort((a, b) => {
      const aIdeal = a.hitCount <= 6 ? 1 : 0;
      const bIdeal = b.hitCount <= 6 ? 1 : 0;
      if (aIdeal !== bIdeal) return bIdeal - aIdeal;
      return b.norm.length - a.norm.length || a.hitCount - b.hitCount;
    });
    return candidates[0].rawWord;
  }

  function openGlossaryWithFilter({ source = 'cards', subject = 'all', query = '', highlightCardId = null } = {}) {
    if (!dialogGlossary) return;
    pauseExamForModal();

    glossaryHighlightedCardId = highlightCardId || null;
    glossaryAutoTestCardOrder = null;
    glossaryAutoTestExamOrder = null;
    glossaryAutoTestOptionOrders = {};
    glossaryAutoTestAnswers = {};
    glossarySource = source === 'exams' ? 'exams' : 'cards';
    const sourceTabs = document.getElementById('glossary-source-tabs');
    if (sourceTabs) {
      for (const b of sourceTabs.querySelectorAll('button[data-source]')) {
        b.className = b.dataset.source === glossarySource ? 'btn-xs primary' : 'btn-xs outline secondary';
      }
    }

    glossarySubjectFilter = ['quimica', 'biologia', 'fisica'].includes(subject) ? subject : 'all';
    const subjGroup = document.getElementById('glossary-subject-filters');
    if (subjGroup) {
      for (const b of subjGroup.querySelectorAll('button[data-subj]')) {
        b.className = b.dataset.subj === glossarySubjectFilter ? 'btn-xs primary' : 'btn-xs outline secondary';
      }
    }

    for (const id of ['glossary-only-errors', 'glossary-only-pending', 'glossary-only-starred', 'glossary-hide-answers', 'glossary-only-unanswered']) {
      const cb = document.getElementById(id);
      if (cb) cb.checked = false;
    }

    const searchInput = document.getElementById('glossary-search-input');
    if (searchInput) {
      searchInput.value = query || '';
    }

    renderGlossaryResults();

    const hasMatches = glossarySource === 'exams'
      ? lastGlossaryMatchedExams.length > 0
      : lastGlossaryMatchedCards.length > 0;
    if (!hasMatches && searchInput && searchInput.value.trim()) {
      searchInput.value = '';
      renderGlossaryResults();
    }

    if (!dialogGlossary.open) {
      dialogGlossary.showModal();
    }
    searchInput?.focus({ preventScroll: true });
    if (glossaryHighlightedCardId) {
      document.querySelector('#glossary-results-list .glossary-item.is-target-card')?.scrollIntoView({ block: 'nearest' });
    }
  }

  function collectGlossaryAutoTestSessionSummary(source = glossarySource, subjectFilter = glossarySubjectFilter) {
    const subjects = getSubjectsMap();
    const keys = ['quimica', 'biologia', 'fisica'].includes(subjectFilter)
      ? [subjectFilter]
      : ['quimica', 'biologia', 'fisica'];
    let answeredCount = 0;
    let correctCount = 0;
    const wrongItems = [];

    if (source === 'exams') {
      for (const key of keys) {
        const subj = subjects[key];
        if (!subj) continue;
        for (const examObj of subj.exams) {
          examObj.questions.forEach((q, idx) => {
            const qKey = getExamQuestionKey(q, examObj.id, idx + 1);
            const starKey = `${key}:${qKey}`;
            const savedAns = glossaryAutoTestAnswers[`exam:${starKey}`];
            if (!savedAns || typeof savedAns.choice !== 'number' || Number.isNaN(savedAns.choice)) return;
            const displayQ = applyGlossaryExamOptionOrder(q, starKey);
            if (displayQ.options?.[savedAns.choice] === undefined) return;
            answeredCount++;
            if (savedAns.choice === displayQ.correct) {
              correctCount++;
            } else {
              wrongItems.push({
                subj,
                examObj,
                qIdx: idx,
                userAns: savedAns.choice,
                question: {
                  ...displayQ,
                  _subjKey: key,
                  _subjTitle: subj.title,
                  _rawErrorKey: qKey,
                  _practiceKey: starKey,
                  _sourceNumber: idx + 1,
                  _sourceExamTitle: `${subj.title} • ${examObj.title}`,
                },
              });
            }
          });
        }
      }
      return { answeredCount, correctCount, wrongItems };
    }

    for (const key of keys) {
      const subj = subjects[key];
      if (!subj) continue;
      for (const c of subj.cards) {
        const savedAns = glossaryAutoTestAnswers[`card:${c.id}`];
        if (!savedAns || (savedAns.choice !== 'true' && savedAns.choice !== 'false')) continue;
        answeredCount++;
        const userAnswerBoolean = savedAns.choice === 'true';
        if (userAnswerBoolean === Boolean(c.answer)) {
          correctCount++;
        } else {
          wrongItems.push({
            cardObj: { ...c, _subjKey: key, _subjTitle: subj.title },
            userAnswerBoolean,
          });
        }
      }
    }
    return { answeredCount, correctCount, wrongItems };
  }

  function updateGlossaryQuizScoreLabel() {
    const countEl = document.getElementById('glossary-count-label');
    const listEl = document.getElementById('glossary-results-list');
    const quizErrBtn = document.getElementById('btn-glossary-practice-quiz-errors');
    const copyQuizErrBtn = document.getElementById('btn-glossary-copy-quiz-errors');
    if (!countEl || !listEl) return;
    const baseText = listEl.dataset.baseCountText || countEl.textContent || '';
    const hideAnswers = Boolean(document.getElementById('glossary-hide-answers')?.checked);
    if (!hideAnswers) {
      countEl.textContent = baseText;
      if (quizErrBtn) quizErrBtn.hidden = true;
      if (copyQuizErrBtn) copyQuizErrBtn.hidden = true;
      return;
    }
    const { answeredCount, correctCount, wrongItems } = collectGlossaryAutoTestSessionSummary();
    const wrongCount = wrongItems.length;
    if (quizErrBtn) {
      quizErrBtn.hidden = wrongCount === 0;
      if (wrongCount > 0) {
        quizErrBtn.textContent = `🎯 Treinar ${wrongCount} erro(s) do Auto-teste`;
      }
    }
    if (copyQuizErrBtn) {
      copyQuizErrBtn.hidden = wrongCount === 0;
      if (wrongCount > 0) {
        copyQuizErrBtn.textContent = `💬 Copiar ${wrongCount} erro(s)`;
      }
    }
    if (answeredCount === 0) {
      countEl.textContent = baseText;
      return;
    }
    const statusSuffix = wrongCount > 0 ? ` (${wrongCount} erro(s))` : ' 🎉';
    countEl.textContent = `${baseText} • Auto-teste: ${correctCount}/${answeredCount} acerto(s)${statusSuffix}`;
  }

  function getGlossarySubjectCardIdSet(subjectFilter = glossarySubjectFilter) {
    const subjects = getSubjectsMap();
    const keys = ['quimica', 'biologia', 'fisica'].includes(subjectFilter)
      ? [subjectFilter]
      : ['quimica', 'biologia', 'fisica'];
    const ids = new Set();
    for (const k of keys) {
      for (const c of subjects[k]?.cards || []) {
        ids.add(c.id);
      }
    }
    return ids;
  }

  function isGlossaryAnswerInScope(answerKey, source = glossarySource, subjectFilter = glossarySubjectFilter, cardIdSet = null) {
    if (source === 'exams') {
      if (!answerKey.startsWith('exam:')) return false;
      if (!['quimica', 'biologia', 'fisica'].includes(subjectFilter)) return true;
      return answerKey.startsWith(`exam:${subjectFilter}:`);
    }
    if (!answerKey.startsWith('card:')) return false;
    if (!['quimica', 'biologia', 'fisica'].includes(subjectFilter)) return true;
    const activeCards = cardIdSet || getGlossarySubjectCardIdSet(subjectFilter);
    return activeCards.has(answerKey.slice(5));
  }

  function updateGlossaryRevealAllBtn() {
    const toggleBtn = document.getElementById('btn-glossary-toggle-reveals');
    const resetQuizBtn = document.getElementById('btn-glossary-reset-quiz');
    const reshuffleBtn = document.getElementById('btn-glossary-reshuffle');
    const listEl = document.getElementById('glossary-results-list');
    if (!toggleBtn || !listEl) return;
    const hideAnswers = Boolean(document.getElementById('glossary-hide-answers')?.checked);
    const detailsList = Array.from(listEl.querySelectorAll('.glossary-reveal-details'));
    toggleBtn.hidden = !hideAnswers || detailsList.length === 0;
    if (!toggleBtn.hidden) {
      const anyClosed = detailsList.some((d) => !d.open);
      toggleBtn.textContent = anyClosed ? '👁️ Revelar todos' : '🙈 Ocultar todos';
    }
    if (reshuffleBtn) {
      const canReshuffle = hideAnswers && (glossarySource === 'exams' ? detailsList.length > 0 : detailsList.length > 1);
      reshuffleBtn.hidden = !canReshuffle;
      reshuffleBtn.title = glossarySource === 'cards'
        ? 'Sortear nova ordem dos cartões V/F no Auto-teste (atalho R)'
        : 'Sortear nova ordem das questões e alternativas A–D no Auto-teste (atalho R)';
    }
    if (resetQuizBtn) {
      const cardIdSet = glossarySource === 'cards' && ['quimica', 'biologia', 'fisica'].includes(glossarySubjectFilter)
        ? getGlossarySubjectCardIdSet(glossarySubjectFilter)
        : null;
      const hasSavedActivity = Object.entries(glossaryAutoTestAnswers).some(
        ([k, v]) => isGlossaryAnswerInScope(k, glossarySource, glossarySubjectFilter, cardIdSet) && v && (v.revealed || v.choice !== undefined)
      );
      const hasQuizActivity = hideAnswers && (
        detailsList.some((d) => d.open)
        || Boolean(listEl.querySelector('.glossary-quiz-options[data-quiz-result], .glossary-vf-options[data-quiz-result]'))
        || hasSavedActivity
      );
      resetQuizBtn.hidden = !hasQuizActivity;
    }
  }

  function resetGlossaryAutoTestState(listEl = document.getElementById('glossary-results-list')) {
    const cardIdSet = glossarySource === 'cards' && ['quimica', 'biologia', 'fisica'].includes(glossarySubjectFilter)
      ? getGlossarySubjectCardIdSet(glossarySubjectFilter)
      : null;
    for (const k of Object.keys(glossaryAutoTestAnswers)) {
      if (isGlossaryAnswerInScope(k, glossarySource, glossarySubjectFilter, cardIdSet)) {
        delete glossaryAutoTestAnswers[k];
      }
    }
    if (document.getElementById('glossary-only-unanswered')?.checked) {
      renderGlossaryResults();
      return;
    }
    if (!listEl) return;
    for (const d of listEl.querySelectorAll('.glossary-reveal-details')) {
      d.open = false;
    }
    for (const group of listEl.querySelectorAll('.glossary-quiz-options, .glossary-vf-options')) {
      delete group.dataset.quizResult;
    }
    for (const optBtn of listEl.querySelectorAll('.glossary-quiz-opt')) {
      optBtn.classList.remove('is-chosen-correct', 'is-chosen-wrong', 'is-revealed-correct');
    }
    updateGlossaryQuizScoreLabel();
    updateGlossaryRevealAllBtn();
  }

  function collectAttemptedExamMetadata(subj, st) {
    const seenExams = new Set();
    const wrongSet = new Set();
    if (!subj || !st || !Array.isArray(st.examHistory)) {
      return { seenExams, wrongSet };
    }
    for (const h of st.examHistory) {
      const examObj = subj.exams.find((ex) => ex.id === h.examId) || subj.exams.find((ex) => ex.title === h.examTitle);
      if (!examObj) continue;
      seenExams.add(examObj.id);
      for (const w of h.wrongQuestions || []) {
        const qObj = findExamQuestion(subj, examObj.id, w);
        if (qObj) wrongSet.add(getExamQuestionKey(qObj, examObj.id, w.number));
      }
    }
    for (const [qKey, pItem] of Object.entries(st.practiceWrongErrors || {})) {
      if (!pItem || st.resolvedExamErrors?.[qKey]) continue;
      wrongSet.add(qKey);
      const matchedExam = subj.exams.find((ex) => ex.id === pItem.examId)
        || subj.exams.find((ex) => ex.questions.some((q, idx) => getExamQuestionKey(q, ex.id, idx + 1) === qKey));
      if (matchedExam) seenExams.add(matchedExam.id);
    }
    return { seenExams, wrongSet };
  }

  function renderGlossaryResults() {
    const listEl = document.getElementById('glossary-results-list');
    const countEl = document.getElementById('glossary-count-label');
    const pendingWrap = document.getElementById('glossary-pending-wrap');
    const pendingLabel = document.getElementById('glossary-only-pending-label');
    const copyBtn = document.getElementById('btn-copy-glossary');
    const printBtn = document.getElementById('btn-print-glossary');
    const practiceVfBtn = document.getElementById('btn-glossary-practice-vf');
    const practiceExamsBtn = document.getElementById('btn-glossary-practice-exams');
    if (!listEl || !countEl) return;

    if (pendingWrap) {
      pendingWrap.hidden = false;
    }
    if (pendingLabel) {
      pendingLabel.textContent = glossarySource === 'exams' ? 'Erro pendente' : 'Falta dominar';
    }

    const query = normalizeSearchText(document.getElementById('glossary-search-input')?.value);
    const onlyErrors = Boolean(document.getElementById('glossary-only-errors')?.checked);
    const onlyPending = Boolean(document.getElementById('glossary-only-pending')?.checked);
    const onlyStarred = Boolean(document.getElementById('glossary-only-starred')?.checked);
    const hideAnswers = Boolean(document.getElementById('glossary-hide-answers')?.checked);
    const unansweredWrap = document.getElementById('glossary-unanswered-wrap');
    const unansweredCb = document.getElementById('glossary-only-unanswered');
    if (!hideAnswers && unansweredCb) {
      unansweredCb.checked = false;
    }
    if (unansweredWrap) {
      unansweredWrap.hidden = !hideAnswers;
    }
    const onlyUnanswered = Boolean(hideAnswers && unansweredCb?.checked);
    const shufflePractice = Boolean(document.getElementById('glossary-shuffle-practice')?.checked);
    if (copyBtn) {
      copyBtn.textContent = hideAnswers ? '📋 Copiar exercícios' : '📋 Copiar lista';
      copyBtn.title = hideAnswers
        ? 'Copiar os itens filtrados em modo exercício (sem gabarito)'
        : 'Copiar os itens filtrados com respostas e comentários';
    }
    const clearFiltersBtn = document.getElementById('btn-glossary-clear-filters');
    if (clearFiltersBtn) {
      clearFiltersBtn.hidden = !(query || onlyErrors || onlyPending || onlyStarred || hideAnswers || onlyUnanswered || shufflePractice || glossarySubjectFilter !== 'all');
    }
    const subjects = getSubjectsMap();
    const keys = glossarySubjectFilter === 'all' ? ['quimica', 'biologia', 'fisica'] : [glossarySubjectFilter];

    if (glossarySource === 'exams') {
      lastGlossaryMatchedCards = [];
      if (practiceVfBtn) practiceVfBtn.hidden = true;
      const letters = ['A', 'B', 'C', 'D'];
      const matches = [];
      let totalAttempted = 0;

      for (const key of keys) {
        const subj = subjects[key];
        const st = appState.subjects[key];
        if (!subj || !st || !Array.isArray(st.examHistory)) continue;

        const { seenExams, wrongSet } = collectAttemptedExamMetadata(subj, st);

        for (const examObj of subj.exams) {
          if (!seenExams.has(examObj.id)) continue;
          examObj.questions.forEach((q, idx) => {
            totalAttempted++;
            const qKey = getExamQuestionKey(q, examObj.id, idx + 1);
            const starKey = `${key}:${qKey}`;
            const wasWrong = wrongSet.has(qKey);
            const isResolved = Boolean(st.resolvedExamErrors && st.resolvedExamErrors[qKey]);
            const isStarred = isStarredItem('questions', starKey);
            if (onlyErrors && !wasWrong) return;
            if (onlyPending && !(wasWrong && !isResolved)) return;
            if (onlyStarred && !isStarred) return;
            if (onlyUnanswered) {
              const savedExamAns = glossaryAutoTestAnswers[`exam:${starKey}`];
              const hasExamChoice = Boolean(
                savedExamAns && typeof savedExamAns.choice === 'number' && !Number.isNaN(savedExamAns.choice)
              );
              if (hasExamChoice) return;
            }

            if (query) {
              const haystack = normalizeSearchText(
                `${subj.title} ${examObj.title} ${q.text} ${(q.options || []).join(' ')} ${q.explanation}`
              );
              if (!haystack.includes(query)) return;
            }

            const displayQuestion = hideAnswers
              ? applyGlossaryExamOptionOrder(q, starKey)
              : q;

            matches.push({
              subjKey: key,
              subjTitle: subj.title,
              examId: examObj.id,
              examTitle: examObj.title,
              qNumber: idx + 1,
              rawKey: qKey,
              starKey,
              isStarred,
              question: displayQuestion,
              wasWrong,
              isResolved,
            });
          });
        }
      }

      if (hideAnswers && Array.isArray(glossaryAutoTestExamOrder) && glossaryAutoTestExamOrder.length > 0) {
        const orderMap = new Map(glossaryAutoTestExamOrder.map((starKey, idx) => [starKey, idx]));
        matches.sort((a, b) =>
          (orderMap.get(a.starKey) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.starKey) ?? Number.MAX_SAFE_INTEGER)
        );
      } else {
        matches.sort((a, b) => Number(b.wasWrong && !b.isResolved) - Number(a.wasWrong && !a.isResolved) || Number(b.wasWrong) - Number(a.wasWrong));
      }
      lastGlossaryMatchedExams = matches.map(({ subjKey, subjTitle, examTitle, qNumber, rawKey, starKey, question }) => ({
        ...question,
        _subjKey: subjKey,
        _subjTitle: subjTitle,
        _rawErrorKey: rawKey,
        _practiceKey: starKey,
        _sourceNumber: qNumber,
        _sourceExamTitle: `${subjTitle} • ${examTitle}`,
      }));
      const baseCountText = `Exibindo ${matches.length} de ${totalAttempted} questões de provas já feitas`;
      listEl.dataset.baseCountText = baseCountText;
      countEl.textContent = baseCountText;
      if (copyBtn) copyBtn.disabled = matches.length === 0;
      if (printBtn) printBtn.disabled = matches.length === 0;
      if (practiceExamsBtn) {
        practiceExamsBtn.hidden = matches.length === 0;
        practiceExamsBtn.textContent = `🧠 Treinar estas questões (${matches.length})`;
      }

      lastGlossaryExportText = matches
        .map((m) => {
          if (hideAnswers) {
            const optsText = Array.isArray(m.question.options)
              ? m.question.options.map((optText, optIdx) => `[ ] ${letters[optIdx]}) ${optText}`).join('\n')
              : '';
            return optsText
              ? `${m.subjTitle} • ${m.examTitle} Q${m.qNumber}\n${m.question.text}\n${optsText}`
              : `${m.subjTitle} • ${m.examTitle} Q${m.qNumber}\n${m.question.text}`;
          }
          return `${m.subjTitle} • ${m.examTitle} Q${m.qNumber}\n${m.question.text}\nGabarito: ${letters[m.question.correct]}) ${m.question.options[m.question.correct]}\nComentário: ${m.question.explanation}`;
        })
        .join('\n\n');

      if (totalAttempted === 0) {
        listEl.innerHTML = '<p class="muted-text">As questões de prova aparecem aqui automaticamente depois que você concluir sua primeira prova (sem dar spoiler das próximas!).</p>';
        updateGlossaryRevealAllBtn();
        updateGlossaryQuizScoreLabel();
        return;
      }

      if (matches.length === 0) {
        const sessionSummary = onlyUnanswered ? collectGlossaryAutoTestSessionSummary('exams', glossarySubjectFilter) : null;
        if (onlyUnanswered && sessionSummary && sessionSummary.answeredCount > 0) {
          listEl.innerHTML = `
            <div class="glossary-empty-box">
              <p class="muted-text">🎉 <strong>Sem questões pendentes de resposta neste filtro!</strong> Você já respondeu <strong>${sessionSummary.answeredCount}</strong> questão(ões) (${sessionSummary.correctCount}/${sessionSummary.answeredCount} acerto(s)).</p>
              <div class="glossary-empty-actions">
                <button type="button" class="outline primary btn-xs" id="btn-glossary-show-answered">👁️ Ver todas as respondidas</button>
                <button type="button" class="outline secondary btn-xs" id="btn-glossary-empty-reset-quiz">🔄 Zerar Auto-teste</button>
              </div>
            </div>
          `;
        } else {
          listEl.innerHTML = '<p class="muted-text">Nenhuma questão encontrada para esse filtro.</p>';
        }
        updateGlossaryRevealAllBtn();
        updateGlossaryQuizScoreLabel();
        return;
      }

      listEl.innerHTML = matches
        .map(({ subjKey, subjTitle, examId, examTitle, qNumber, starKey, isStarred, question, wasWrong, isResolved }, matchIdx) => {
          const correctLetter = letters[question.correct] || '?';
          const correctText = question.options?.[question.correct] || '';
          const errBadge = wasWrong
            ? isResolved
              ? '<span class="glossary-ans-pill is-true">✅ Erro revisado</span>'
              : '<span class="card-flag-tag">⚠️ Erro pendente</span>'
            : '';
          const itemKey = `exam:${starKey}`;
          const savedAns = hideAnswers ? glossaryAutoTestAnswers[itemKey] : null;
          const hasSavedChoice = Boolean(
            savedAns && typeof savedAns.choice === 'number' && !Number.isNaN(savedAns.choice) && question.options?.[savedAns.choice] !== undefined
          );
          const savedResultAttr = hasSavedChoice
            ? ` data-quiz-result="${savedAns.choice === question.correct ? 'correct' : 'wrong'}"`
            : '';
          const quizOptionsHtml = hideAnswers && Array.isArray(question.options)
            ? `<div class="glossary-quiz-options" data-correct="${question.correct}"${savedResultAttr} role="group" aria-label="Alternativas para auto-teste">
                ${question.options
                  .map((optText, optIdx) => {
                    let optCls = 'glossary-quiz-opt';
                    if (hasSavedChoice) {
                      const isCorrectOpt = optIdx === question.correct;
                      const isChosenOpt = optIdx === savedAns.choice;
                      if (isCorrectOpt) {
                        optCls += savedAns.choice === question.correct ? ' is-chosen-correct' : ' is-revealed-correct';
                      } else if (isChosenOpt) {
                        optCls += ' is-chosen-wrong';
                      }
                    }
                    return `<button type="button" class="${optCls}" data-opt-idx="${optIdx}"><strong>${letters[optIdx]})</strong> ${highlightSearchMatch(optText, query)}</button>`;
                  })
                  .join('')}
              </div>`
            : '';
          const ansBodyHtml = hideAnswers
            ? `${quizOptionsHtml}
               <details class="glossary-reveal-details"${savedAns?.revealed ? ' open' : ''}>
                <summary>👁️ Revelar gabarito e comentário</summary>
                <div class="glossary-reveal-body">
                  <p class="glossary-item-stmt"><strong>Gabarito: ${correctLetter})</strong> ${highlightSearchMatch(correctText, query)}</p>
                  <p class="muted-text glossary-item-exp">${highlightSearchMatch(question.explanation, query)}</p>
                </div>
              </details>`
            : `<p class="glossary-item-stmt"><strong>${correctLetter})</strong> ${highlightSearchMatch(correctText, query)}</p>
               <p class="muted-text glossary-item-exp">${highlightSearchMatch(question.explanation, query)}</p>`;
          return `
            <article class="glossary-item" data-item-key="${escapeHtml(itemKey)}" data-match-idx="${matchIdx}">
              <div class="glossary-item-head">
                <span class="card-topic-tag">${escapeHtml(subjTitle)} • ${escapeHtml(examTitle)} Q${qNumber}</span>
                <div class="glossary-item-badges">
                  <button type="button" class="outline secondary btn-xs btn-copy-glossary-item" data-item-type="exam" data-subj-key="${escapeHtml(subjKey)}" data-exam-id="${escapeHtml(examId)}" data-q-index="${qNumber - 1}" title="Copiar questão para tirar dúvida no WhatsApp">💬</button>
                  <button type="button" class="outline secondary btn-xs btn-star-toggle btn-star-glossary${isStarred ? ' is-starred' : ''}" data-star-type="questions" data-star-key="${escapeHtml(starKey)}" aria-pressed="${isStarred ? 'true' : 'false'}" title="Favoritar / Desfavoritar">${isStarred ? '⭐' : '☆'}</button>
                  ${errBadge}
                  ${hideAnswers ? '' : `<span class="glossary-ans-pill is-true">Gabarito: ${correctLetter}</span>`}
                </div>
              </div>
              <p class="glossary-item-stmt">${highlightSearchMatch(question.text, query)}</p>
              ${ansBodyHtml}
            </article>
          `;
        })
        .join('');
      updateGlossaryRevealAllBtn();
      updateGlossaryQuizScoreLabel();
      return;
    }

    lastGlossaryMatchedExams = [];
    if (practiceExamsBtn) practiceExamsBtn.hidden = true;
    const matches = [];
    let totalScope = 0;

    for (const key of keys) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;

      for (const c of subj.cards) {
        totalScope++;
        const errCount = st.cardErrorsTotal[c.id] || 0;
        const isResolvedErr = errCount > 0 && Boolean(st.resolvedVfErrors && st.resolvedVfErrors[c.id]);
        const boxVal = st.cardBoxes[c.id] || 0;
        const isStarred = isStarredItem('cards', c.id);
        if (onlyErrors && errCount === 0) continue;
        if (onlyPending && boxVal >= 2) continue;
        if (onlyStarred && !isStarred) continue;
        if (onlyUnanswered) {
          const savedCardAns = glossaryAutoTestAnswers[`card:${c.id}`];
          const hasCardChoice = Boolean(savedCardAns && (savedCardAns.choice === 'true' || savedCardAns.choice === 'false'));
          if (hasCardChoice) continue;
        }

        if (query) {
          const haystack = normalizeSearchText(`${c.topic} ${c.statement} ${c.explanation} ${subj.title}`);
          if (!haystack.includes(query)) continue;
        }

        matches.push({ key, subjTitle: subj.title, card: c, errCount, isResolvedErr, boxVal, isStarred });
      }
    }

    if (hideAnswers && Array.isArray(glossaryAutoTestCardOrder) && glossaryAutoTestCardOrder.length > 0) {
      const orderMap = new Map(glossaryAutoTestCardOrder.map((id, idx) => [id, idx]));
      matches.sort((a, b) =>
        Number(b.card.id === glossaryHighlightedCardId) - Number(a.card.id === glossaryHighlightedCardId)
        || (orderMap.get(a.card.id) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.card.id) ?? Number.MAX_SAFE_INTEGER)
      );
    } else {
      matches.sort((a, b) =>
        Number(b.card.id === glossaryHighlightedCardId) - Number(a.card.id === glossaryHighlightedCardId)
        || Number(b.errCount > 0 && !b.isResolvedErr) - Number(a.errCount > 0 && !a.isResolvedErr)
        || b.errCount - a.errCount
      );
    }
    lastGlossaryMatchedCards = matches.map(({ key, subjTitle, card }) => ({ ...card, _subjKey: key, _subjTitle: subjTitle }));
    const baseCountText = `Exibindo ${matches.length} de ${totalScope} cartões V/F`;
    listEl.dataset.baseCountText = baseCountText;
    countEl.textContent = baseCountText;
    if (copyBtn) copyBtn.disabled = matches.length === 0;
    if (printBtn) printBtn.disabled = matches.length === 0;
    if (practiceVfBtn) {
      practiceVfBtn.hidden = matches.length === 0;
      practiceVfBtn.textContent = `🎯 Treinar estes cards (${matches.length})`;
    }

    lastGlossaryExportText = matches
      .map(({ subjTitle, card }) => (
        hideAnswers
          ? `[${subjTitle} • ${card.topic}] ( ) V  ( ) F — ${card.statement}`
          : `[${subjTitle} • ${card.topic}] (${card.answer ? 'V' : 'F'}) ${card.statement}\n→ ${card.explanation}`
      ))
      .join('\n\n');

    if (matches.length === 0) {
      const sessionSummary = onlyUnanswered ? collectGlossaryAutoTestSessionSummary('cards', glossarySubjectFilter) : null;
      if (onlyUnanswered && sessionSummary && sessionSummary.answeredCount > 0) {
        listEl.innerHTML = `
          <div class="glossary-empty-box">
            <p class="muted-text">🎉 <strong>Sem cartões pendentes de resposta neste filtro!</strong> Você já respondeu <strong>${sessionSummary.answeredCount}</strong> cartão(ões) (${sessionSummary.correctCount}/${sessionSummary.answeredCount} acerto(s)).</p>
            <div class="glossary-empty-actions">
              <button type="button" class="outline primary btn-xs" id="btn-glossary-show-answered">👁️ Ver todos os respondidos</button>
              <button type="button" class="outline secondary btn-xs" id="btn-glossary-empty-reset-quiz">🔄 Zerar Auto-teste</button>
            </div>
          </div>
        `;
      } else {
        listEl.innerHTML = '<p class="muted-text">Nenhum conceito encontrado para esse filtro.</p>';
      }
      updateGlossaryRevealAllBtn();
      updateGlossaryQuizScoreLabel();
      return;
    }

    listEl.innerHTML = matches
      .map(
        ({ key, subjTitle, card, errCount, isResolvedErr, boxVal, isStarred }, matchIdx) => {
          const isTargetCard = Boolean(glossaryHighlightedCardId && card.id === glossaryHighlightedCardId);
          const itemKey = `card:${card.id}`;
          const savedAns = hideAnswers ? glossaryAutoTestAnswers[itemKey] : null;
          const correctVfStr = card.answer ? 'true' : 'false';
          const hasSavedVfChoice = Boolean(savedAns && (savedAns.choice === 'true' || savedAns.choice === 'false'));
          const savedVfResultAttr = hasSavedVfChoice
            ? ` data-quiz-result="${savedAns.choice === correctVfStr ? 'correct' : 'wrong'}"`
            : '';
          const vfClsFor = (valStr) => {
            if (!hasSavedVfChoice) return 'glossary-quiz-opt glossary-vf-opt';
            if (valStr === correctVfStr) {
              return `glossary-quiz-opt glossary-vf-opt ${savedAns.choice === correctVfStr ? 'is-chosen-correct' : 'is-revealed-correct'}`;
            }
            if (valStr === savedAns.choice) {
              return 'glossary-quiz-opt glossary-vf-opt is-chosen-wrong';
            }
            return 'glossary-quiz-opt glossary-vf-opt';
          };
          const vfRevealHtml = hideAnswers
            ? `<div class="glossary-vf-options" data-correct="${correctVfStr}"${savedVfResultAttr} role="group" aria-label="Auto-teste Verdadeiro ou Falso">
                 <button type="button" class="${vfClsFor('false')}" data-vf-ans="false">👈 FALSO</button>
                 <button type="button" class="${vfClsFor('true')}" data-vf-ans="true">VERDADEIRO 👉</button>
               </div>
               <details class="glossary-reveal-details"${savedAns?.revealed ? ' open' : ''}>
                <summary>👁️ Revelar resposta e explicação</summary>
                <div class="glossary-reveal-body">
                  <p class="glossary-item-stmt"><span class="glossary-ans-pill ${card.answer ? 'is-true' : 'is-false'}">${card.answer ? 'VERDADEIRO ✅' : 'FALSO ❌'}</span></p>
                  <p class="muted-text glossary-item-exp">${highlightSearchMatch(card.explanation, query)}</p>
                </div>
              </details>`
            : `<p class="muted-text glossary-item-exp">${highlightSearchMatch(card.explanation, query)}</p>`;
          return `
        <article class="glossary-item${isTargetCard ? ' is-target-card' : ''}" data-item-key="${escapeHtml(itemKey)}" data-card-id="${escapeHtml(card.id)}" data-match-idx="${matchIdx}">
          <div class="glossary-item-head">
            <span class="card-topic-tag">${highlightSearchMatch(`${subjTitle} • ${card.topic}`, query)}</span>
            <div class="glossary-item-badges">
              ${isTargetCard ? '<span class="glossary-target-pill">📍 Selecionado</span>' : ''}
              <button type="button" class="outline secondary btn-xs btn-copy-glossary-item" data-item-type="card" data-subj-key="${escapeHtml(key)}" data-card-id="${escapeHtml(card.id)}" title="Copiar cartão V/F para tirar dúvida no WhatsApp">💬</button>
              <button type="button" class="outline secondary btn-xs btn-star-toggle btn-star-glossary${isStarred ? ' is-starred' : ''}" data-star-type="cards" data-star-key="${escapeHtml(card.id)}" aria-pressed="${isStarred ? 'true' : 'false'}" title="Favoritar / Desfavoritar">${isStarred ? '⭐' : '☆'}</button>
              <span class="card-box-tag">Caixa ${boxVal}/2</span>
              ${
                errCount > 0
                  ? isResolvedErr
                    ? `<span class="glossary-ans-pill is-true">✅ Revisado (${errCount}x)</span>`
                    : `<span class="card-flag-tag">⚠️ ${errCount}x erro</span>`
                  : ''
              }
              ${
                hideAnswers
                  ? ''
                  : `<span class="glossary-ans-pill ${card.answer ? 'is-true' : 'is-false'}">${card.answer ? 'VERDADEIRO ✅' : 'FALSO ❌'}</span>`
              }
            </div>
          </div>
          <p class="glossary-item-stmt">${highlightSearchMatch(card.statement, query)}</p>
          ${vfRevealHtml}
        </article>
      `;
        }
      )
      .join('');
    updateGlossaryRevealAllBtn();
    updateGlossaryQuizScoreLabel();
  }

  document.getElementById('glossary-search-input')?.addEventListener('input', () => {
    glossaryHighlightedCardId = null;
    renderGlossaryResults();
  });

  document.getElementById('glossary-search-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target.value) {
      e.preventDefault();
      e.stopPropagation();
      e.target.value = '';
      glossaryHighlightedCardId = null;
      renderGlossaryResults();
    } else if (e.key === 'Enter') {
      const firstItem = document.querySelector('#glossary-results-list .glossary-item');
      if (firstItem) {
        e.preventDefault();
        firstItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        e.target.blur();
      }
    }
  });

  document.getElementById('glossary-only-errors')?.addEventListener('change', () => {
    renderGlossaryResults();
  });

  document.getElementById('glossary-only-pending')?.addEventListener('change', () => {
    renderGlossaryResults();
  });

  document.getElementById('glossary-only-starred')?.addEventListener('change', () => {
    renderGlossaryResults();
  });

  document.getElementById('glossary-hide-answers')?.addEventListener('change', () => {
    renderGlossaryResults();
  });

  document.getElementById('glossary-only-unanswered')?.addEventListener('change', () => {
    renderGlossaryResults();
  });

  document.getElementById('glossary-shuffle-practice')?.addEventListener('change', (e) => {
    const clearFiltersBtn = document.getElementById('btn-glossary-clear-filters');
    if (clearFiltersBtn) {
      const query = normalizeSearchText(document.getElementById('glossary-search-input')?.value);
      const onlyErrors = Boolean(document.getElementById('glossary-only-errors')?.checked);
      const onlyPending = Boolean(document.getElementById('glossary-only-pending')?.checked);
      const onlyStarred = Boolean(document.getElementById('glossary-only-starred')?.checked);
      const hideAnswers = Boolean(document.getElementById('glossary-hide-answers')?.checked);
      const onlyUnanswered = Boolean(hideAnswers && document.getElementById('glossary-only-unanswered')?.checked);
      const shufflePractice = Boolean(e.target?.checked);
      clearFiltersBtn.hidden = !(query || onlyErrors || onlyPending || onlyStarred || hideAnswers || onlyUnanswered || shufflePractice || glossarySubjectFilter !== 'all');
    }
  });

  document.getElementById('glossary-results-list')?.addEventListener('toggle', (e) => {
    if (e.target.classList?.contains('glossary-reveal-details')) {
      const itemKey = e.target.closest('.glossary-item')?.dataset.itemKey;
      if (itemKey) {
        glossaryAutoTestAnswers[itemKey] = {
          ...(glossaryAutoTestAnswers[itemKey] || {}),
          revealed: Boolean(e.target.open),
        };
      }
      updateGlossaryRevealAllBtn();
    }
  }, true);

  document.getElementById('btn-glossary-toggle-reveals')?.addEventListener('click', () => {
    const listEl = document.getElementById('glossary-results-list');
    if (!listEl) return;
    const detailsList = Array.from(listEl.querySelectorAll('.glossary-reveal-details'));
    if (detailsList.length === 0) return;
    const shouldOpen = detailsList.some((d) => !d.open);
    if (!shouldOpen) {
      for (const d of detailsList) {
        d.open = false;
        const itemKey = d.closest('.glossary-item')?.dataset.itemKey;
        if (itemKey && glossaryAutoTestAnswers[itemKey]) {
          glossaryAutoTestAnswers[itemKey] = {
            ...glossaryAutoTestAnswers[itemKey],
            revealed: false,
          };
        }
      }
      updateGlossaryRevealAllBtn();
      return;
    }
    for (const d of detailsList) {
      d.open = true;
      const itemKey = d.closest('.glossary-item')?.dataset.itemKey;
      if (itemKey) {
        glossaryAutoTestAnswers[itemKey] = {
          ...(glossaryAutoTestAnswers[itemKey] || {}),
          revealed: true,
        };
      }
    }
    updateGlossaryRevealAllBtn();
  });

  document.getElementById('btn-glossary-reshuffle')?.addEventListener('click', () => {
    glossaryHighlightedCardId = null;
    const isScopedSubj = ['quimica', 'biologia', 'fisica'].includes(glossarySubjectFilter);
    if (glossarySource === 'cards') {
      const subjects = getSubjectsMap();
      const allIds = [];
      for (const key of ['quimica', 'biologia', 'fisica']) {
        for (const c of subjects[key]?.cards || []) {
          allIds.push(c.id);
        }
      }
      const activeCardIdSet = getGlossarySubjectCardIdSet(glossarySubjectFilter);
      if (!isScopedSubj) {
        glossaryAutoTestCardOrder = shuffleArrayInPlace(allIds);
      } else {
        const baseOrder = Array.isArray(glossaryAutoTestCardOrder) && glossaryAutoTestCardOrder.length === allIds.length
          ? [...glossaryAutoTestCardOrder]
          : allIds;
        const scopedIds = shuffleArrayInPlace(baseOrder.filter((id) => activeCardIdSet.has(id)));
        let scopedCursor = 0;
        glossaryAutoTestCardOrder = baseOrder.map((id) => (activeCardIdSet.has(id) ? scopedIds[scopedCursor++] : id));
      }
      for (const k of Object.keys(glossaryAutoTestAnswers)) {
        if (isGlossaryAnswerInScope(k, 'cards', glossarySubjectFilter, activeCardIdSet)) {
          delete glossaryAutoTestAnswers[k];
        }
      }
      renderGlossaryResults();
      showToast('🔀 Cartões V/F reembaralhados no Auto-teste!');
      return;
    }
    const subjects = getSubjectsMap();
    const allExamStarKeys = [];
    for (const key of ['quimica', 'biologia', 'fisica']) {
      const subj = subjects[key];
      const st = appState.subjects[key];
      if (!subj || !st) continue;
      const { seenExams } = collectAttemptedExamMetadata(subj, st);
      for (const examObj of subj.exams) {
        if (!seenExams.has(examObj.id)) continue;
        examObj.questions.forEach((q, idx) => {
          allExamStarKeys.push(`${key}:${getExamQuestionKey(q, examObj.id, idx + 1)}`);
        });
      }
    }
    if (!isScopedSubj) {
      glossaryAutoTestOptionOrders = {};
      glossaryAutoTestExamOrder = shuffleArrayInPlace(allExamStarKeys);
    } else {
      for (const starKey of Object.keys(glossaryAutoTestOptionOrders)) {
        if (starKey.startsWith(`${glossarySubjectFilter}:`)) {
          delete glossaryAutoTestOptionOrders[starKey];
        }
      }
      const baseOrder = Array.isArray(glossaryAutoTestExamOrder) && glossaryAutoTestExamOrder.length === allExamStarKeys.length
        ? [...glossaryAutoTestExamOrder]
        : allExamStarKeys;
      const scopedKeys = shuffleArrayInPlace(baseOrder.filter((sk) => sk.startsWith(`${glossarySubjectFilter}:`)));
      let scopedCursor = 0;
      glossaryAutoTestExamOrder = baseOrder.map((sk) => (sk.startsWith(`${glossarySubjectFilter}:`) ? scopedKeys[scopedCursor++] : sk));
    }
    for (const k of Object.keys(glossaryAutoTestAnswers)) {
      if (isGlossaryAnswerInScope(k, 'exams', glossarySubjectFilter)) {
        delete glossaryAutoTestAnswers[k];
      }
    }
    renderGlossaryResults();
    showToast('🔀 Questões e alternativas reembaralhadas no Auto-teste!');
  });

  document.getElementById('btn-glossary-reset-quiz')?.addEventListener('click', () => {
    resetGlossaryAutoTestState();
    showToast('🔄 Auto-teste zerado! Responda novamente para testar.');
  });

  document.getElementById('glossary-results-list')?.addEventListener('click', async (e) => {
    if (e.target.closest('#btn-glossary-show-answered')) {
      const unansweredCb = document.getElementById('glossary-only-unanswered');
      if (unansweredCb) unansweredCb.checked = false;
      renderGlossaryResults();
      return;
    }
    if (e.target.closest('#btn-glossary-empty-reset-quiz')) {
      resetGlossaryAutoTestState();
      showToast('🔄 Auto-teste zerado! Responda novamente para testar.');
      return;
    }
    const quizOptBtn = e.target.closest('.glossary-quiz-opt');
    if (quizOptBtn) {
      const group = quizOptBtn.closest('.glossary-quiz-options, .glossary-vf-options');
      const isVfQuiz = Boolean(group?.classList.contains('glossary-vf-options'));
      const isTargetBtn = (btn) => (
        isVfQuiz
          ? Boolean(group?.dataset.correct) && btn.dataset.vfAns === group.dataset.correct
          : !Number.isNaN(Number(group?.dataset.correct)) && Number(btn.dataset.optIdx) === Number(group.dataset.correct)
      );
      if (group && (isVfQuiz ? Boolean(group.dataset.correct && quizOptBtn.dataset.vfAns) : !Number.isNaN(Number(group.dataset.correct)) && !Number.isNaN(Number(quizOptBtn.dataset.optIdx)))) {
        const isCorrectChoice = isTargetBtn(quizOptBtn);
        for (const btn of group.querySelectorAll('.glossary-quiz-opt')) {
          btn.classList.remove('is-chosen-correct', 'is-chosen-wrong', 'is-revealed-correct');
          if (isTargetBtn(btn)) {
            btn.classList.add(isCorrectChoice ? 'is-chosen-correct' : 'is-revealed-correct');
          } else if (btn === quizOptBtn) {
            btn.classList.add('is-chosen-wrong');
          }
        }
        group.dataset.quizResult = isCorrectChoice ? 'correct' : 'wrong';
        const itemEl = quizOptBtn.closest('.glossary-item');
        const itemKey = itemEl?.dataset.itemKey;
        if (itemKey) {
          glossaryAutoTestAnswers[itemKey] = {
            choice: isVfQuiz ? quizOptBtn.dataset.vfAns : Number(quizOptBtn.dataset.optIdx),
            isCorrect: isCorrectChoice,
            revealed: true,
          };
        }
        updateGlossaryQuizScoreLabel();
        const details = itemEl?.querySelector('.glossary-reveal-details');
        if (details && !details.open) {
          details.open = true;
        }
        updateGlossaryRevealAllBtn();
      }
      return;
    }

    const copyBtn = e.target.closest('.btn-copy-glossary-item');
    if (copyBtn) {
      const subjects = getSubjectsMap();
      const subjKey = copyBtn.dataset.subjKey;
      const subj = subjects[subjKey];
      if (!subj) return;
      let text = '';
      if (copyBtn.dataset.itemType === 'card') {
        const card = subj.cards.find((c) => c.id === copyBtn.dataset.cardId);
        if (!card) return;
        const itemEl = copyBtn.closest('.glossary-item');
        const chosenBtn = itemEl?.querySelector('.glossary-vf-opt.is-chosen-wrong, .glossary-vf-opt.is-chosen-correct');
        const hasChoice = Boolean(chosenBtn && chosenBtn.dataset.vfAns !== undefined);
        const userAnswerBoolean = chosenBtn?.dataset.vfAns === 'true';
        text = buildSingleVfCardWhatsAppText({
          cardObj: { ...card, _subjKey: subjKey, _subjTitle: subj.title },
          userAnswerBoolean,
          isCorrect: Boolean(chosenBtn?.classList.contains('is-chosen-correct')),
          includeUserChoice: hasChoice,
        });
      } else if (copyBtn.dataset.itemType === 'exam') {
        const examObj = subj.exams.find((ex) => ex.id === copyBtn.dataset.examId);
        const qIdx = Number(copyBtn.dataset.qIndex);
        const itemEl = copyBtn.closest('.glossary-item');
        const matchIdx = itemEl ? Number(itemEl.dataset.matchIdx) : NaN;
        const displayedQ = !Number.isNaN(matchIdx) ? lastGlossaryMatchedExams[matchIdx] : null;
        const q = displayedQ ? { ...displayedQ, _sourceExamTitle: examObj?.title || displayedQ._sourceExamTitle } : examObj?.questions?.[qIdx];
        if (!examObj || !q) return;
        const chosenBtn = itemEl?.querySelector('.glossary-quiz-opt.is-chosen-wrong, .glossary-quiz-opt.is-chosen-correct');
        const userAns = chosenBtn ? Number(chosenBtn.dataset.optIdx) : null;
        const hasUserAns = typeof userAns === 'number' && !Number.isNaN(userAns) && q.options?.[userAns] !== undefined;
        text = buildSingleQuestionWhatsAppText({
          subj,
          examObj,
          q,
          idx: qIdx,
          userAns: hasUserAns ? userAns : null,
          hasUserAnswers: hasUserAns,
        });
      }
      if (!text) return;
      const copied = await copyTextToClipboard(text);
      showToast(copied ? '💬 Copiado para tirar dúvida no WhatsApp!' : '⚠️ Não foi possível copiar automaticamente.');
      return;
    }

    const starBtn = e.target.closest('.btn-star-glossary');
    if (!starBtn) return;
    const starType = starBtn.dataset.starType;
    const starKey = starBtn.dataset.starKey;
    const isStarred = toggleStarItem(starType, starKey);
    syncVisibleStarButtons(starType, starKey, isStarred);
    if (document.getElementById('glossary-only-starred')?.checked && !isStarred) {
      renderGlossaryResults();
    } else {
      applyStarButtonVisual(starBtn, isStarred, true);
    }
    showToast(isStarred ? '⭐ Adicionado às favoritas!' : '☆ Removido das favoritas.');
  });

  document.getElementById('btn-glossary-clear-filters')?.addEventListener('click', () => {
    glossaryHighlightedCardId = null;
    glossaryAutoTestOptionOrders = {};
    glossaryAutoTestCardOrder = null;
    glossaryAutoTestExamOrder = null;
    glossaryAutoTestAnswers = {};
    const searchEl = document.getElementById('glossary-search-input');
    if (searchEl) searchEl.value = '';
    for (const id of ['glossary-only-errors', 'glossary-only-pending', 'glossary-only-starred', 'glossary-hide-answers', 'glossary-only-unanswered', 'glossary-shuffle-practice']) {
      const cb = document.getElementById(id);
      if (cb) cb.checked = false;
    }
    glossarySubjectFilter = 'all';
    const subjGroup = document.getElementById('glossary-subject-filters');
    if (subjGroup) {
      for (const b of subjGroup.querySelectorAll('button[data-subj]')) {
        b.className = b.dataset.subj === 'all' ? 'btn-xs primary' : 'btn-xs outline secondary';
      }
    }
    renderGlossaryResults();
  });

  document.getElementById('glossary-source-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-source]');
    if (!btn) return;
    glossaryHighlightedCardId = null;
    glossarySource = btn.dataset.source;
    for (const b of e.currentTarget.querySelectorAll('button[data-source]')) {
      b.className = b === btn ? 'btn-xs primary' : 'btn-xs outline secondary';
    }
    renderGlossaryResults();
  });

  document.getElementById('glossary-subject-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-subj]');
    if (!btn) return;
    glossaryHighlightedCardId = null;
    glossarySubjectFilter = btn.dataset.subj;
    for (const b of e.currentTarget.querySelectorAll('button[data-subj]')) {
      b.className = b === btn ? 'btn-xs primary' : 'btn-xs outline secondary';
    }
    renderGlossaryResults();
  });

  function buildGlossaryPrintHtml() {
    const hideAnswers = Boolean(document.getElementById('glossary-hide-answers')?.checked);
    const letters = ['A', 'B', 'C', 'D'];
    const subjects = getSubjectsMap();
    const subjLabel = glossarySubjectFilter === 'all'
      ? 'Todas as frentes'
      : (subjects[glossarySubjectFilter]?.title || glossarySubjectFilter);

    if (glossarySource === 'exams') {
      const items = lastGlossaryMatchedExams;
      const itemsHtml = items
        .map((q, idx) => {
          const optsHtml = Array.isArray(q.options)
            ? `<ul class="print-guide-opts">
                ${q.options
                  .map((optText, optIdx) => {
                    const isCorrectOpt = !hideAnswers && optIdx === q.correct;
                    return `<li class="${isCorrectOpt ? 'is-correct' : ''}">${hideAnswers ? '☐ ' : ''}${letters[optIdx]}) ${escapeHtml(optText)}${isCorrectOpt ? ' ✅' : ''}</li>`;
                  })
                  .join('')}
              </ul>`
            : '';
          const expHtml = hideAnswers
            ? ''
            : `<p class="print-guide-exp">💡 ${escapeHtml(q.explanation)}</p>`;
          return `
            <div class="print-guide-item">
              <p><strong>${idx + 1}. (${escapeHtml(formatGuideExamPrefix(q, q._subjTitle || 'Prova'))})</strong> ${escapeHtml(q.text)}</p>
              ${optsHtml}
              ${expHtml}
            </div>
          `;
        })
        .join('');
      return `
        <header class="print-guide-header">
          <h1>📝 Glossário de Provas — Pantoja (8º Ano)</h1>
          <p>${escapeHtml(subjLabel)} • ${items.length} questão(ões) • ${hideAnswers ? 'Modo Exercício (sem gabarito)' : 'Com gabarito e comentários'}</p>
        </header>
        <section class="print-guide-section">
          ${itemsHtml || '<p>Nenhuma questão encontrada para imprimir.</p>'}
        </section>
      `;
    }

    const items = lastGlossaryMatchedCards;
    const itemsHtml = items
      .map((c, idx) => {
        const answerTag = hideAnswers
          ? '(   ) V   (   ) F'
          : `(${c.answer ? 'V ✅' : 'F ❌'})`;
        const expHtml = hideAnswers
          ? ''
          : `<p class="print-guide-exp">💡 ${escapeHtml(c.explanation)}</p>`;
        return `
          <div class="print-guide-item">
            <p><strong>${idx + 1}. [${escapeHtml(c._subjTitle)} • ${escapeHtml(c.topic)}] ${answerTag}</strong> ${escapeHtml(c.statement)}</p>
            ${expHtml}
          </div>
        `;
      })
      .join('');
    return `
      <header class="print-guide-header">
        <h1>🃏 Glossário V/F — Pantoja (8º Ano)</h1>
        <p>${escapeHtml(subjLabel)} • ${items.length} cartão(ões) • ${hideAnswers ? 'Modo Auto-teste (sem gabarito)' : 'Com respostas e macetes'}</p>
      </header>
      <section class="print-guide-section">
        ${itemsHtml || '<p>Nenhum cartão encontrado para imprimir.</p>'}
      </section>
    `;
  }

  document.getElementById('btn-glossary-practice-vf')?.addEventListener('click', () => {
    if (glossarySource !== 'cards' || lastGlossaryMatchedCards.length === 0) return;
    const shouldShuffle = Boolean(document.getElementById('glossary-shuffle-practice')?.checked);
    const cardsToPractice = [...lastGlossaryMatchedCards];
    if (shouldShuffle) shuffleArrayInPlace(cardsToPractice);
    examPausedByDialog = false;
    if (dialogGlossary?.open) {
      dialogGlossary.close();
    }
    openCustomVfPractice(
      cardsToPractice,
      'Treino Personalizado — Glossário',
      `🔍 Foco em ${cardsToPractice.length} card(s) selecionado(s) no glossário${shouldShuffle ? ' (embaralhados)' : ''} • Progresso diário preservado`
    );
  });

  document.getElementById('btn-glossary-practice-exams')?.addEventListener('click', () => {
    if (glossarySource !== 'exams' || lastGlossaryMatchedExams.length === 0) return;
    const shouldShuffle = Boolean(document.getElementById('glossary-shuffle-practice')?.checked);
    const questionsToPractice = [...lastGlossaryMatchedExams];
    if (shouldShuffle) shuffleArrayInPlace(questionsToPractice);
    examPausedByDialog = false;
    if (dialogGlossary?.open) {
      dialogGlossary.close();
    }
    openCustomExamPractice(questionsToPractice, {
      attemptLabel: `🔍 ${questionsToPractice.length} questão(ões) filtrada(s) no glossário${shouldShuffle ? ' (embaralhadas)' : ''} • Sem gastar tentativas`,
    });
  });

  document.getElementById('btn-glossary-practice-quiz-errors')?.addEventListener('click', () => {
    const { wrongItems } = collectGlossaryAutoTestSessionSummary();
    if (wrongItems.length === 0) return;

    const shouldShuffle = Boolean(document.getElementById('glossary-shuffle-practice')?.checked);
    if (glossarySource === 'exams') {
      const questionsToPractice = wrongItems.map((item) => item.question).filter(Boolean);
      if (questionsToPractice.length === 0) return;
      if (shouldShuffle) shuffleArrayInPlace(questionsToPractice);
      examPausedByDialog = false;
      if (dialogGlossary?.open) {
        dialogGlossary.close();
      }
      openCustomExamPractice(questionsToPractice, {
        id: 'custom-glossary-quiz-errors',
        subjTitle: '🎯 Erros do Auto-teste',
        title: `Erros do Auto-teste (${questionsToPractice.length} Q)`,
        attemptLabel: `🎯 ${questionsToPractice.length} questão(ões) errada(s) no Auto-teste${shouldShuffle ? ' (embaralhadas)' : ''} • Sem gastar tentativas`,
        noticeHtml: '🎯 <strong>Reforço do Auto-teste (Glossário):</strong> Pratique apenas as questões que você errou agora há pouco no Auto-teste, sem gastar tentativas do dia!',
      });
      return;
    }

    const cardsToPractice = wrongItems.map((item) => item.cardObj).filter(Boolean);
    if (cardsToPractice.length === 0) return;
    if (shouldShuffle) shuffleArrayInPlace(cardsToPractice);
    examPausedByDialog = false;
    if (dialogGlossary?.open) {
      dialogGlossary.close();
    }
    openCustomVfPractice(
      cardsToPractice,
      '🎯 Erros do Auto-teste — Glossário',
      `🎯 Praticando ${cardsToPractice.length} card(s) errado(s) no Auto-teste${shouldShuffle ? ' (embaralhados)' : ''} • Progresso diário preservado`,
      {
        customKind: 'glossary-quiz-errors',
        customHeading: '🎯 Erros do Auto-teste concluídos!',
      }
    );
  });

  document.getElementById('btn-glossary-copy-quiz-errors')?.addEventListener('click', async () => {
    const { wrongItems } = collectGlossaryAutoTestSessionSummary();
    if (wrongItems.length === 0) return;

    const chunks = [];
    if (glossarySource === 'exams') {
      for (const item of wrongItems) {
        const hasUserAns = typeof item.userAns === 'number' && !Number.isNaN(item.userAns) && item.question?.options?.[item.userAns] !== undefined;
        chunks.push(buildSingleQuestionWhatsAppText({
          subj: item.subj,
          examObj: item.examObj,
          q: { ...item.question, _sourceExamTitle: item.examObj.title },
          idx: item.qIdx,
          userAns: hasUserAns ? item.userAns : null,
          hasUserAnswers: hasUserAns,
        }));
      }
    } else {
      for (const item of wrongItems) {
        chunks.push(buildSingleVfCardWhatsAppText({
          cardObj: item.cardObj,
          userAnswerBoolean: item.userAnswerBoolean,
          isCorrect: false,
          includeUserChoice: true,
        }));
      }
    }
    if (chunks.length === 0) return;
    const copied = await copyTextToClipboard(chunks.join('\n\n'));
    showToast(copied ? `💬 ${chunks.length} erro(s) do Auto-teste copiado(s) para dúvida no WhatsApp!` : '⚠️ Não foi possível copiar automaticamente.');
  });

  document.getElementById('btn-print-glossary')?.addEventListener('click', () => {
    const printArea = document.getElementById('print-study-guide-area');
    const hasItems = glossarySource === 'exams'
      ? lastGlossaryMatchedExams.length > 0
      : lastGlossaryMatchedCards.length > 0;
    if (!printArea || !hasItems) return;
    printArea.innerHTML = buildGlossaryPrintHtml();
    if (examPausedByDialog) {
      examPausedForPrint = true;
    }
    if (dialogGlossary?.open) {
      dialogGlossary.close();
    }
    window.print();
  });

  document.getElementById('btn-copy-glossary')?.addEventListener('click', async () => {
    if (!lastGlossaryExportText) return;
    const hideAnswers = Boolean(document.getElementById('glossary-hide-answers')?.checked);
    const copied = await copyTextToClipboard(lastGlossaryExportText);
    showToast(
      copied
        ? hideAnswers
          ? '📋 Exercícios copiados (sem gabarito) para revisar!'
          : '📋 Lista copiada para revisar!'
        : '⚠️ Não foi possível copiar automaticamente.'
    );
  });

  resetReshufflePracticeConfirm = setupTwoStepConfirm(
    document.getElementById('btn-reshuffle-practice-exam'),
    '⚠️ Clique de novo p/ novo sorteio',
    () => {
      if (!activeExamObj || examSessionMode !== 'practice') return;
      if (activeExamObj.id === 'mixed-general-practice') {
        openMixedCompletedPractice(true);
        showToast('🎲 Novo Simulado Geral Misto sorteado!');
      } else if (activeExamObj.id === 'subject-practice' && activeSubjectKey && activeSubjectKey !== 'mixed') {
        openSubjectCompletedPractice(activeSubjectKey, true);
        showToast('🎲 Novo Treino Livre sorteado!');
      }
    }
  );

  resetClearDraftConfirm = setupTwoStepConfirm(
    document.getElementById('btn-clear-exam-draft'),
    '⚠️ Clique de novo para limpar',
    () => {
      if (!activeExamObj || !activeSubjectKey) return;
      clearExamAutoAdvanceTimer();
      const draftKey = `${activeSubjectKey}:${activeExamObj.id}`;
      clearExamDraftState(draftKey, false);
      examDraftClearedClean = true;
      startExamTimer(0);
      saveState();
      const form = document.getElementById('exam-form');
      if (form) {
        for (const input of form.querySelectorAll('input[type="radio"]:checked')) {
          input.checked = false;
        }
        for (const row of form.querySelectorAll('.option-row.is-eliminated')) {
          row.classList.remove('is-eliminated');
          const elimBtn = row.querySelector('.btn-eliminate-opt');
          if (elimBtn) {
            elimBtn.setAttribute('aria-pressed', 'false');
            elimBtn.textContent = '✂️';
            elimBtn.title = 'Riscar alternativa descartada';
          }
        }
        for (const card of form.querySelectorAll('.question-card')) {
          card.classList.remove('is-missing', 'is-flagged');
        }
        for (const flagBtn of form.querySelectorAll('.btn-flag-question')) {
          flagBtn.classList.remove('is-flagged');
          flagBtn.setAttribute('aria-pressed', 'false');
          flagBtn.textContent = '🏳️ Revisar depois';
        }
        for (const clearBtn of form.querySelectorAll('.btn-clear-question')) {
          clearBtn.hidden = true;
        }
      }
      const incMsg = document.getElementById('exam-incomplete-msg');
      if (incMsg) incMsg.hidden = true;
      resetSubmitExamConfirm();
      updateExamNavAndProgress();
    }
  );

  const resetAdvanceDayConfirm = setupTwoStepConfirm(
    document.getElementById('btn-advance-day'),
    '⚠️ Dia incompleto — Clique de novo para virar',
    () => {
      resetTransientStudyState();
      if (dialogReport?.open) {
        dialogReport.close();
      }
      advanceToNextDay(false);
      renderDashboard();
      updateReportTextarea();
      showView('view-dashboard');
      showToast(`⏭️ Dia ${appState.dayNumber} iniciado! Os cartões com mais erros foram priorizados.`);
    },
    () => !isDayFullyFinished(appState)
  );

  const resetRestoreBackupConfirm = setupTwoStepConfirm(
    document.getElementById('btn-restore-backup'),
    '⚠️ Clique de novo para restaurar backup',
    () => {
      try {
        const rawBackup = localStorage.getItem(BACKUP_STORAGE_KEY);
        if (!rawBackup) {
          showToast('⚠️ Nenhum backup automático disponível.');
          updateRestoreBackupButton();
          return;
        }
        const parsedBackup = JSON.parse(rawBackup);
        if (!isValidSavedStateObject(parsedBackup)) {
          throw new Error('Backup inválido');
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedBackup));
        localStorage.removeItem(BACKUP_STORAGE_KEY);
        appState = loadState();
        const today = getTodayString();
        if (!appState.currentDay || appState.currentDay < today) {
          appState.currentDay = today;
        }
        examFocusMode = Boolean(appState.examFocusMode);
        resultFocusMode = Boolean(appState.resultFocusMode);
        examAutoAdvance = Boolean(appState.examAutoAdvance);
        vfAutoAdvance = Boolean(appState.vfAutoAdvance);
        resetTransientStudyState();
        saveState();
        applyTheme(appState.theme || 'light');
        renderDashboard();
        updateReportTextarea();
        showView('view-dashboard');
        showToast(`↩️ Estado anterior restaurado! ${getSaveSummaryLabel(appState)}`);
      } catch (err) {
        showToast('❌ Não foi possível restaurar o backup automático.');
      }
    }
  );

  const resetAllConfirm = setupTwoStepConfirm(
    document.getElementById('btn-reset-all'),
    '⚠️ Clique de novo para ZERAR TUDO',
    () => {
      savePreActionBackup(appState);
      localStorage.removeItem(STORAGE_KEY);
      resetTransientStudyState();
      appState = loadState();
      examFocusMode = Boolean(appState.examFocusMode);
      resultFocusMode = Boolean(appState.resultFocusMode);
      examAutoAdvance = Boolean(appState.examAutoAdvance);
      vfAutoAdvance = Boolean(appState.vfAutoAdvance);
      applyTheme(appState.theme || 'light');
      renderDashboard();
      updateReportTextarea();
      showView('view-dashboard');
      showToast('🗑️ Progresso zerado (backup automático salvo na janela de Relatório).');
    }
  );

  dialogReport?.addEventListener('close', () => {
    resetRestoreBackupConfirm?.();
    resetAdvanceDayConfirm?.();
    resetAllConfirm?.();
    resumeExamAfterModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    const isTextField = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && activeEl.type !== 'checkbox' && activeEl.type !== 'radio');

    if (dialogGlossary?.open) {
      if (isTextField) return;
      const key = e.key.toLowerCase();
      if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.getElementById('glossary-search-input');
        searchInput?.focus();
        searchInput?.select();
      } else if (key === '1') {
        e.preventDefault();
        document.querySelector('#glossary-source-tabs button[data-source="cards"]')?.click();
      } else if (key === '2') {
        e.preventDefault();
        document.querySelector('#glossary-source-tabs button[data-source="exams"]')?.click();
      } else if (key === 'h') {
        const hideCb = document.getElementById('glossary-hide-answers');
        if (hideCb) {
          e.preventDefault();
          hideCb.checked = !hideCb.checked;
          hideCb.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else if (key === 'r') {
        const reshuffleBtn = document.getElementById('btn-glossary-reshuffle');
        if (reshuffleBtn && !reshuffleBtn.hidden && !reshuffleBtn.disabled) {
          e.preventDefault();
          reshuffleBtn.click();
        }
      }
      return;
    }

    if (e.key !== '/') return;
    if (document.querySelector('dialog[open]')) return;
    const dashView = document.getElementById('view-dashboard');
    if (!dashView || dashView.hidden) return;
    if (isTextField) return;
    e.preventDefault();
    document.getElementById('btn-open-glossary')?.click();
  });

  // Boot
  renderDashboard();
})();
