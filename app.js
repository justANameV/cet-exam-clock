(() => {
  'use strict';

  const STORAGE_HISTORY_KEY = 'cet6_exam_history_v1';
  const STORAGE_PREFS_KEY = 'cet6_exam_prefs_v1';
  const STORAGE_SESSION_KEY = 'cet6_exam_session_v1';

  const EXAM_MODES = {
    cet4: {
      id: 'cet4',
      badge: 'CET-4',
      title: '英语四级考场模拟',
      sessionLabel: '标准上午场',
      defaultStartTime: '09:00',
      listeningRecMin: 25,
      stages: [
        { id: 'prep', name: '试音与发卷', fullTitle: '考前试音与贴条形码', durationMin: 10, defaultModule: null },
        { id: 'writing', name: 'Part I 写作', fullTitle: 'Part I 写作 (Writing)', durationMin: 30, defaultModule: 'writing' },
        { id: 'listening', name: 'Part II 听力', fullTitle: 'Part II 听力理解 (1–25题 · 25m)', durationMin: 25, defaultModule: 'listening' },
        { id: 'collect', name: '收答题卡 1', fullTitle: '收答题卡 1（停止听力作答）', durationMin: 5, defaultModule: null },
        { id: 'reading_trans', name: '阅读与翻译', fullTitle: 'Part III 阅读 & Part IV 翻译', durationMin: 70, defaultModule: 'secA' }
      ]
    },
    cet6: {
      id: 'cet6',
      badge: 'CET-6',
      title: '英语六级考场模拟',
      sessionLabel: '标准下午场',
      defaultStartTime: '15:00',
      listeningRecMin: 30,
      stages: [
        { id: 'prep', name: '试音与发卷', fullTitle: '考前试音与发卷准备', durationMin: 10, defaultModule: null },
        { id: 'writing', name: 'Part I 写作', fullTitle: 'Part I 写作 (Writing)', durationMin: 30, defaultModule: 'writing' },
        { id: 'listening', name: 'Part II 听力', fullTitle: 'Part II 听力理解 (1–25题 · 30m)', durationMin: 30, defaultModule: 'listening' },
        { id: 'collect', name: '收答题卡 1', fullTitle: '收答题卡 1（停止听力作答）', durationMin: 5, defaultModule: null },
        { id: 'reading_trans', name: '阅读与翻译', fullTitle: 'Part III 阅读 & Part IV 翻译', durationMin: 70, defaultModule: 'secA' }
      ]
    }
  };

  function getExamConfig() {
    return EXAM_MODES[state.examLevel] || EXAM_MODES.cet6;
  }

  function getModuleDefs() {
    const cfg = getExamConfig();
    return [
      { id: 'writing', title: 'Part I 写作', recMin: 30, questions: ['写作'] },
      { id: 'listening', title: 'Part II 听力理解', recMin: cfg.listeningRecMin, range: [1, 25] },
      { id: 'secA', title: '阅读 · 选词填空', recMin: 7, range: [26, 35] },
      { id: 'secB', title: '阅读 · 长篇匹配', recMin: 13, range: [36, 45] },
      { id: 'secC1', title: '阅读 · 仔细阅读 P1', recMin: 12, range: [46, 50] },
      { id: 'secC2', title: '阅读 · 仔细阅读 P2', recMin: 13, range: [51, 55] },
      { id: 'translation', title: 'Part IV 段落翻译', recMin: 25, questions: ['翻译'] }
    ];
  }

  // State
  const state = {
    examLevel: 'cet6', // 'cet4' | 'cet6'
    startTimeStr: '15:00',
    skipPrep: false,
    speed: 1,
    tickMode: 'quartz', // 'quartz' | 'sweep'
    running: false,
    finished: false,
    elapsedExamSec: 0,
    lastWallMs: null,
    lastSaveWallMs: 0,
    activeModuleId: 'writing',
    lastStageId: null,
    alertedFlags: new Set(),
    wakeLockSentinel: null,
    wakeLockEnabled: false,
    modules: {}
  };

  // DOM Elements
  const el = {
    html: document.documentElement,
    metaTheme: document.getElementById('meta-theme-color'),
    alertBanner: document.getElementById('visual-alert-banner'),
    alertText: document.getElementById('visual-alert-text'),
    brandBadge: document.getElementById('brand-badge'),
    brandTitle: document.getElementById('brand-title'),
    examWindowLabel: document.getElementById('exam-window-label'),
    stagePill: document.getElementById('stage-pill'),
    stageTitle: document.getElementById('stage-title'),
    stageTimeRange: document.getElementById('stage-time-range'),
    timelineStages: document.getElementById('timeline-stages'),
    btnStartPause: document.getElementById('btn-start-pause'),
    btnSkipStage: document.getElementById('btn-skip-stage'),
    btnReset: document.getElementById('btn-reset'),
    btnSettings: document.getElementById('btn-settings'),
    btnTickMode: document.getElementById('btn-tick-mode'),
    btnTheme: document.getElementById('btn-theme'),
    themeIcon: document.getElementById('theme-icon'),
    themeLabel: document.getElementById('theme-label'),
    btnWakeLock: document.getElementById('btn-wakelock'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnHistory: document.getElementById('btn-history'),
    btnFinishExam: document.getElementById('btn-finish-exam'),
    analogCard: document.querySelector('.analog-card'),
    digitalCard: document.querySelector('.digital-card'),
    handHour: document.getElementById('hand-hour'),
    handMinute: document.getElementById('hand-minute'),
    handSecondGroup: document.getElementById('hand-second-group'),
    analogAmPm: document.getElementById('analog-ampm'),
    digitalSimTime: document.getElementById('digital-sim-time'),
    digitalStageRem: document.getElementById('digital-stage-rem'),
    digitalTotalRem: document.getElementById('digital-total-rem'),
    urgencyBadge: document.getElementById('urgency-badge'),
    stageProgressText: document.getElementById('stage-progress-text'),
    stageProgressFill: document.getElementById('stage-progress-fill'),
    activeModulePace: document.getElementById('active-module-pace'),
    modulesGrid: document.getElementById('modules-grid'),
    doneQuestionsCount: document.getElementById('done-questions-count'),
    settingsModal: document.getElementById('settings-modal'),
    inputExamLevel: document.getElementById('input-exam-level'),
    inputStartTime: document.getElementById('input-start-time'),
    inputSkipPrep: document.getElementById('input-skip-prep'),
    inputSpeed: document.getElementById('input-speed'),
    btnApplySettings: document.getElementById('btn-apply-settings'),
    historyModal: document.getElementById('history-modal'),
    historyModalBody: document.getElementById('history-modal-body'),
    btnClearHistory: document.getElementById('btn-clear-history')
  };

  let alertTimeoutId = null;

  // Helpers
  function pad2(n) {
    return String(Math.floor(n)).padStart(2, '0');
  }

  function formatHMS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600) % 24;
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
  }

  function formatDurationMMSS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
    }
    return `${pad2(mins)}:${pad2(secs)}`;
  }

  function parseStartTimeSec(str) {
    const [h, m] = (str || '15:00').split(':').map(Number);
    return (h || 15) * 3600 + (m || 0) * 60;
  }

  function getActiveStages() {
    const baseStages = getExamConfig().stages;
    const stages = state.skipPrep ? baseStages.slice(1) : baseStages;
    let offset = 0;
    return stages.map((st) => {
      const durationSec = st.durationMin * 60;
      const startOffsetSec = offset;
      const endOffsetSec = offset + durationSec;
      offset = endOffsetSec;
      return { ...st, durationSec, startOffsetSec, endOffsetSec };
    });
  }

  function getTotalExamDurationSec() {
    const stages = getActiveStages();
    return stages[stages.length - 1].endOffsetSec;
  }

  function getCurrentStageInfo() {
    const stages = getActiveStages();
    const t = Math.min(state.elapsedExamSec, getTotalExamDurationSec());
    for (let i = 0; i < stages.length; i++) {
      if (t < stages[i].endOffsetSec || i === stages.length - 1) {
        return { stage: stages[i], index: i, stages };
      }
    }
    return { stage: stages[0], index: 0, stages };
  }

  function getModuleQuestions(def) {
    if (def.questions) return def.questions.map((q) => ({ id: q, label: q }));
    const list = [];
    for (let i = def.range[0]; i <= def.range[1]; i++) {
      list.push({ id: String(i), label: String(i) });
    }
    return list;
  }

  function initModulesState() {
    state.modules = {};
    getModuleDefs().forEach((def) => {
      const qs = getModuleQuestions(def);
      state.modules[def.id] = {
        elapsedSec: 0,
        completed: false,
        doneQuestions: new Set(),
        totalQuestions: qs.length
      };
    });
    state.activeModuleId = state.skipPrep ? 'writing' : 'writing';
  }

  // Build SVG Clock Face
  function buildAnalogFace() {
    const ticksGroup = document.getElementById('clock-ticks');
    const numbersGroup = document.getElementById('clock-numbers');
    ticksGroup.innerHTML = '';
    numbersGroup.innerHTML = '';

    for (let i = 0; i < 60; i++) {
      const angle = (i * 6 * Math.PI) / 180;
      const isMajor = i % 5 === 0;
      const rOuter = 135;
      const rInner = isMajor ? 120 : 128;
      const x1 = 160 + rInner * Math.sin(angle);
      const y1 = 160 - rInner * Math.cos(angle);
      const x2 = 160 + rOuter * Math.sin(angle);
      const y2 = 160 - rOuter * Math.cos(angle);

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1.toFixed(2));
      line.setAttribute('y1', y1.toFixed(2));
      line.setAttribute('x2', x2.toFixed(2));
      line.setAttribute('y2', y2.toFixed(2));
      line.setAttribute('class', isMajor ? 'tick-major' : 'tick-minor');
      ticksGroup.appendChild(line);
    }

    for (let num = 1; num <= 12; num++) {
      const angle = (num * 30 * Math.PI) / 180;
      const r = 102;
      const x = 160 + r * Math.sin(angle);
      const y = 160 - r * Math.cos(angle);

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', x.toFixed(2));
      text.setAttribute('y', y.toFixed(2));
      text.setAttribute('class', 'clock-number');
      text.textContent = String(num);
      numbersGroup.appendChild(text);
    }
  }

  // Visual Alert Banner (100% silent)
  function showVisualAlert(message, level = 'info') {
    el.alertText.textContent = message;
    el.alertBanner.className = 'visual-alert-banner';
    if (level === 'warn') el.alertBanner.classList.add('is-warn');
    if (level === 'danger') el.alertBanner.classList.add('is-danger');
    el.alertBanner.hidden = false;

    if (alertTimeoutId) clearTimeout(alertTimeoutId);
    alertTimeoutId = setTimeout(() => {
      el.alertBanner.hidden = true;
    }, 5500);
  }

  // Render Timeline Stages
  function renderTimeline() {
    const cfg = getExamConfig();
    const startSec = parseStartTimeSec(state.startTimeStr);
    const totalDur = getTotalExamDurationSec();
    const prefix = state.startTimeStr === cfg.defaultStartTime && !state.skipPrep ? cfg.sessionLabel : '模拟考场';
    el.brandBadge.textContent = cfg.badge;
    el.brandTitle.textContent = cfg.title;
    el.examWindowLabel.textContent = `${prefix} ${formatHMS(startSec).slice(0, 5)} – ${formatHMS(startSec + totalDur).slice(0, 5)}`;

    const { stage, index, stages } = getCurrentStageInfo();
    el.timelineStages.innerHTML = '';

    stages.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-step';
      if (idx === index && !state.finished) btn.classList.add('is-active');
      if (state.elapsedExamSec >= st.endOffsetSec) btn.classList.add('is-done');

      const sTime = formatHMS(startSec + st.startOffsetSec).slice(0, 5);
      const eTime = formatHMS(startSec + st.endOffsetSec).slice(0, 5);

      btn.innerHTML = `
        <span class="stage-step-name">${st.name}</span>
        <span class="stage-step-meta">${sTime}–${eTime} (${st.durationMin}m)</span>
      `;
      btn.addEventListener('click', () => jumpToStage(idx));
      el.timelineStages.appendChild(btn);
    });

    el.stageTitle.textContent = state.finished ? '考试已结束' : stage.fullTitle;
    const curStart = formatHMS(startSec + stage.startOffsetSec).slice(0, 5);
    const curEnd = formatHMS(startSec + stage.endOffsetSec).slice(0, 5);
    el.stageTimeRange.textContent = `${curStart} – ${curEnd}`;

    if (state.finished) {
      el.stagePill.textContent = '已交卷';
    } else if (!state.running && state.elapsedExamSec === 0) {
      el.stagePill.textContent = '待开考';
    } else if (!state.running) {
      el.stagePill.textContent = '已暂停';
    } else {
      el.stagePill.textContent = '进行中';
    }
  }

  // Render Clocks
  function renderClocks() {
    const startSec = parseStartTimeSec(state.startTimeStr);
    const totalDur = getTotalExamDurationSec();
    const clampedElapsed = Math.min(state.elapsedExamSec, totalDur);
    const flooredElapsed = Math.floor(clampedElapsed);
    const simSec = startSec + clampedElapsed;
    const displaySimSec = startSec + flooredElapsed;

    // Analog Clock Angles
    const simSecInDay = simSec % 86400;
    const hrs = Math.floor(simSecInDay / 3600);
    const mins = Math.floor((simSecInDay % 3600) / 60);
    const rawSecs = simSecInDay % 60;
    const secs = state.tickMode === 'quartz' ? Math.floor(rawSecs) : rawSecs;

    const secAngle = secs * 6;
    const minAngle = mins * 6 + secs * 0.1;
    const hourAngle = ((hrs % 12) * 30) + (mins * 0.5);

    el.handHour.setAttribute('transform', `rotate(${hourAngle.toFixed(2)} 160 160)`);
    el.handMinute.setAttribute('transform', `rotate(${minAngle.toFixed(2)} 160 160)`);
    el.handSecondGroup.setAttribute('transform', `rotate(${secAngle.toFixed(2)} 160 160)`);
    el.analogAmPm.textContent = hrs >= 12 ? '下午 PM' : '上午 AM';

    // Digital Clock Readouts (aligned on whole seconds so simTime + totalRem == examEnd)
    el.digitalSimTime.textContent = formatHMS(displaySimSec);

    const { stage } = getCurrentStageInfo();
    const stageRem = Math.max(0, stage.endOffsetSec - flooredElapsed);
    const totalRem = Math.max(0, totalDur - flooredElapsed);

    el.digitalStageRem.textContent = formatDurationMMSS(stageRem);
    el.digitalTotalRem.textContent = formatHMS(totalRem);

    const pct = Math.min(100, Math.max(0, ((clampedElapsed - stage.startOffsetSec) / stage.durationSec) * 100));
    el.stageProgressFill.style.width = `${pct.toFixed(1)}%`;
    el.stageProgressText.textContent = `当前阶段进度 ${Math.round(pct)}%`;

    // Active Module Pace
    const activeMod = getModuleDefs().find((m) => m.id === state.activeModuleId);
    if (activeMod && state.modules[activeMod.id]) {
      const mState = state.modules[activeMod.id];
      el.activeModulePace.textContent = `当前：${activeMod.title} (${formatDurationMMSS(mState.elapsedSec)} / ${activeMod.recMin}m)`;
    } else {
      el.activeModulePace.textContent = '当前：无进行中模块';
    }

    // Visual Urgency State
    updateUrgencyVisuals(stage, stageRem, totalRem);
  }

  function updateUrgencyVisuals(stage, stageRem, totalRem) {
    let urgency = 'normal';
    let badgeText = '节奏正常';

    if (state.finished || totalRem <= 0) {
      urgency = 'danger';
      badgeText = '考试结束';
    } else if (stage.id === 'collect') {
      urgency = 'danger';
      badgeText = '收答题卡 1';
    } else if (stageRem <= 60) {
      urgency = 'danger';
      badgeText = '本阶段不足 1 分钟';
    } else if (stageRem <= 300 || (stage.id === 'reading_trans' && stageRem <= 900)) {
      urgency = 'warn';
      badgeText = stageRem <= 300 ? '本阶段不足 5 分钟' : '距交卷不足 15 分钟';
    }

    el.analogCard.classList.remove('urgency-warn', 'urgency-danger');
    el.digitalCard.classList.remove('urgency-warn', 'urgency-danger');
    el.urgencyBadge.classList.remove('is-warn', 'is-danger');

    if (urgency === 'warn') {
      el.analogCard.classList.add('urgency-warn');
      el.digitalCard.classList.add('urgency-warn');
      el.urgencyBadge.classList.add('is-warn');
    } else if (urgency === 'danger') {
      el.analogCard.classList.add('urgency-danger');
      el.digitalCard.classList.add('urgency-danger');
      el.urgencyBadge.classList.add('is-danger');
    }
    el.urgencyBadge.textContent = badgeText;

    // One-shot silent banner alerts on stage change or thresholds
    if (state.running && !state.finished) {
      if (state.lastStageId && state.lastStageId !== stage.id) {
        showVisualAlert(`进入阶段：${stage.fullTitle}`, stage.id === 'collect' ? 'danger' : 'info');
      }
      state.lastStageId = stage.id;

      const warnKey15 = `${stage.id}_15m`;
      const warnKey5 = `${stage.id}_5m`;
      const warnKey1 = `${stage.id}_1m`;

      if (stage.id === 'reading_trans' && stageRem <= 900 && !state.alertedFlags.has(warnKey15)) {
        state.alertedFlags.add(warnKey15);
        showVisualAlert('提醒：距离考试结束还有 15 分钟，请留意涂卡与翻译进度', 'warn');
      }
      if (stageRem <= 300 && !state.alertedFlags.has(warnKey5)) {
        state.alertedFlags.add(warnKey5);
        showVisualAlert(`提醒：${stage.name} 剩余不足 5 分钟`, 'warn');
      }
      if (stageRem <= 60 && !state.alertedFlags.has(warnKey1)) {
        state.alertedFlags.add(warnKey1);
        showVisualAlert(`提醒：${stage.name} 仅剩不足 1 分钟！`, 'danger');
      }
    }
  }

  // Render Modules & Question Tracker
  function renderModules() {
    el.modulesGrid.innerHTML = '';
    let totalDone = 0;

    getModuleDefs().forEach((def) => {
      const mState = state.modules[def.id];
      totalDone += mState.doneQuestions.size;

      const card = document.createElement('article');
      card.className = 'module-card';
      if (state.activeModuleId === def.id && !mState.completed) card.classList.add('is-working');
      if (mState.completed) card.classList.add('is-completed');

      const overBudget = mState.elapsedSec > def.recMin * 60;
      const isWorking = state.activeModuleId === def.id;

      card.innerHTML = `
        <div class="module-top">
          <div>
            <div class="module-title">${def.title}</div>
            <div class="module-rec">建议 ${def.recMin} 分钟 · 已完成 ${mState.doneQuestions.size}/${mState.totalQuestions}</div>
          </div>
          <span class="module-timer ${overBudget ? 'over-budget' : ''}" id="mod-timer-${def.id}">
            ${formatDurationMMSS(mState.elapsedSec)}
          </span>
        </div>
        <div class="question-bubbles"></div>
        <div class="module-actions">
          <button type="button" class="module-btn ${isWorking ? 'is-active' : ''}" data-action="focus" data-mod="${def.id}">
            ${isWorking ? '计时中' : '切到此题型'}
          </button>
          <button type="button" class="module-btn ${mState.completed ? 'is-done-btn' : ''}" data-action="complete" data-mod="${def.id}">
            ${mState.completed ? '已完成 ✓' : '标记完成'}
          </button>
        </div>
      `;

      const bubblesWrap = card.querySelector('.question-bubbles');
      getModuleQuestions(def).forEach((q) => {
        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.className = 'q-bubble';
        if (mState.doneQuestions.has(q.id)) qBtn.classList.add('is-done');
        qBtn.textContent = q.label;
        qBtn.addEventListener('click', () => toggleQuestion(def.id, q.id));
        bubblesWrap.appendChild(qBtn);
      });

      card.querySelector('[data-action="focus"]').addEventListener('click', () => {
        syncExamProgress();
        state.activeModuleId = def.id;
        saveSessionState();
        renderModules();
        renderClocks();
      });

      card.querySelector('[data-action="complete"]').addEventListener('click', () => {
        toggleModuleComplete(def.id);
      });

      el.modulesGrid.appendChild(card);
    });

    el.doneQuestionsCount.textContent = String(totalDone);
  }

  function updateModuleTimersInPlace() {
    getModuleDefs().forEach((def) => {
      const mState = state.modules[def.id];
      const timerEl = document.getElementById(`mod-timer-${def.id}`);
      if (!timerEl) return;
      timerEl.textContent = formatDurationMMSS(mState.elapsedSec);
      timerEl.classList.toggle('over-budget', mState.elapsedSec > def.recMin * 60);
    });
  }

  function toggleQuestion(modId, qId) {
    syncExamProgress();
    const mState = state.modules[modId];
    if (mState.doneQuestions.has(qId)) {
      mState.doneQuestions.delete(qId);
      mState.completed = false;
    } else {
      mState.doneQuestions.add(qId);
      if (state.activeModuleId !== modId) {
        state.activeModuleId = modId;
      }
      if (mState.doneQuestions.size === mState.totalQuestions) {
        mState.completed = true;
      }
    }
    saveSessionState();
    renderModules();
    renderClocks();
  }

  function toggleModuleComplete(modId) {
    syncExamProgress();
    const defs = getModuleDefs();
    const def = defs.find((m) => m.id === modId);
    const mState = state.modules[modId];
    if (mState.completed) {
      mState.completed = false;
    } else {
      mState.completed = true;
      getModuleQuestions(def).forEach((q) => mState.doneQuestions.add(q.id));
      // Advance to next uncompleted module
      const idx = defs.findIndex((m) => m.id === modId);
      const nextMod = defs.slice(idx + 1).find((m) => !state.modules[m.id].completed);
      if (nextMod) state.activeModuleId = nextMod.id;
    }
    saveSessionState();
    renderModules();
    renderClocks();
  }

  // Exam Control
  function toggleStartPause() {
    if (state.finished) {
      resetExam();
      return;
    }
    if (state.running) {
      syncExamProgress();
      state.running = false;
      state.lastWallMs = null;
    } else {
      state.running = true;
      state.lastWallMs = Date.now();
    }
    el.btnStartPause.textContent = state.running ? '暂停计时' : '继续模拟';

    if (state.running && !state.lastStageId) {
      state.lastStageId = getCurrentStageInfo().stage.id;
    }
    saveSessionState();
    renderTimeline();
    renderClocks();
  }

  function jumpToStage(targetIndex) {
    const stages = getActiveStages();
    if (targetIndex < 0 || targetIndex >= stages.length) return;
    syncExamProgress();
    const target = stages[targetIndex];
    state.elapsedExamSec = target.startOffsetSec;
    if (state.running) {
      state.lastWallMs = Date.now();
    }
    state.finished = false;
    state.lastStageId = target.id;
    if (target.defaultModule) {
      state.activeModuleId = target.defaultModule;
    }
    saveSessionState();
    renderTimeline();
    renderClocks();
    renderModules();
  }

  function skipToNextStage() {
    const { index, stages } = getCurrentStageInfo();
    if (index + 1 < stages.length) {
      jumpToStage(index + 1);
    } else {
      finishExam();
    }
  }

  function resetExam() {
    state.running = false;
    state.finished = false;
    state.elapsedExamSec = 0;
    state.lastWallMs = null;
    state.lastStageId = null;
    state.alertedFlags.clear();
    el.btnStartPause.textContent = '开始模拟';
    initModulesState();
    clearSessionState();
    renderTimeline();
    renderClocks();
    renderModules();
  }

  function finishExam() {
    if (state.finished) {
      openHistoryModal();
      return;
    }
    syncExamProgress();
    state.running = false;
    state.finished = true;
    state.lastWallMs = null;
    el.btnStartPause.textContent = '重新开始';
    clearSessionState();
    saveCurrentReport();
    showVisualAlert('模拟结束！已为你生成本次做题用时复盘报告', 'info');
    renderTimeline();
    renderClocks();
    renderModules();
    openHistoryModal();
  }

  // History & Reporting
  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveCurrentReport() {
    const history = loadHistory();
    let doneCount = 0;
    const modulesReport = getModuleDefs().map((def) => {
      const m = state.modules[def.id];
      doneCount += m.doneQuestions.size;
      return {
        title: def.title,
        recMin: def.recMin,
        actualSec: Math.round(m.elapsedSec),
        done: m.doneQuestions.size,
        total: m.totalQuestions
      };
    });

    history.unshift({
      id: Date.now(),
      examLevel: getExamConfig().badge,
      dateStr: new Date().toLocaleString('zh-CN', { hour12: false }),
      totalElapsedSec: Math.round(state.elapsedExamSec),
      doneCount,
      modules: modulesReport
    });

    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history.slice(0, 20)));
  }

  function openHistoryModal() {
    const history = loadHistory();
    if (history.length === 0) {
      el.historyModalBody.innerHTML = '<p class="tracker-subtitle">暂无模考复盘记录。点击「提前交卷并复盘」或完成一次模拟后即可在此查看各模块耗时分析。</p>';
    } else {
      el.historyModalBody.innerHTML = history.map((entry, idx) => {
        const rows = entry.modules.map((m) => {
          const diffSec = m.actualSec - m.recMin * 60;
          const diffSign = diffSec > 0 ? `+${Math.round(diffSec / 60)}m` : `${Math.round(diffSec / 60)}m`;
          return `
            <tr>
              <td>${m.title}</td>
              <td>${m.done}/${m.total}</td>
              <td>${m.recMin}m</td>
              <td>${formatDurationMMSS(m.actualSec)}</td>
              <td style="color:${diffSec > 60 ? 'var(--danger-color)' : 'var(--ok-color)'}">${diffSign}</td>
            </tr>
          `;
        }).join('');

        const levelTag = entry.examLevel ? `[${entry.examLevel}] ` : '';
        return `
          <div class="history-entry">
            <div class="history-entry-head">
              <span>${idx === 0 ? '最新记录 · ' : ''}${levelTag}${entry.dateStr}</span>
              <span>总用时 ${formatHMS(entry.totalElapsedSec)} · 完成 ${entry.doneCount}/57</span>
            </div>
            <table class="report-table">
              <thead>
                <tr><th>模块</th><th>完成</th><th>建议</th><th>实际</th><th>偏差</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `;
      }).join('');
    }
    el.historyModal.hidden = false;
  }

  // Session Persistence & Wall-Clock Sync
  function saveSessionState() {
    try {
      const serializedModules = {};
      Object.keys(state.modules).forEach((id) => {
        const m = state.modules[id];
        serializedModules[id] = {
          elapsedSec: m.elapsedSec,
          completed: m.completed,
          doneQuestions: Array.from(m.doneQuestions)
        };
      });
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({
        examLevel: state.examLevel,
        startTimeStr: state.startTimeStr,
        skipPrep: state.skipPrep,
        speed: state.speed,
        running: state.running,
        finished: state.finished,
        elapsedExamSec: state.elapsedExamSec,
        lastWallMs: state.lastWallMs,
        activeModuleId: state.activeModuleId,
        lastStageId: state.lastStageId,
        alertedFlags: Array.from(state.alertedFlags),
        modules: serializedModules
      }));
      state.lastSaveWallMs = Date.now();
    } catch {
      // Ignore storage quota errors
    }
  }

  function clearSessionState() {
    try {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    } catch {
      // Ignore
    }
  }

  function restoreSessionState() {
    try {
      const raw = localStorage.getItem(STORAGE_SESSION_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || saved.finished) return false;

      if (saved.examLevel && EXAM_MODES[saved.examLevel]) {
        state.examLevel = saved.examLevel;
        applyExamLevelUI();
      }
      if (saved.startTimeStr) state.startTimeStr = saved.startTimeStr;
      if (typeof saved.skipPrep === 'boolean') state.skipPrep = saved.skipPrep;
      if (saved.speed) state.speed = Number(saved.speed) || 1;

      initModulesState();
      if (saved.modules) {
        Object.keys(state.modules).forEach((id) => {
          const sm = saved.modules[id];
          if (sm) {
            state.modules[id].elapsedSec = Number(sm.elapsedSec) || 0;
            state.modules[id].completed = Boolean(sm.completed);
            state.modules[id].doneQuestions = new Set(Array.isArray(sm.doneQuestions) ? sm.doneQuestions : []);
          }
        });
      }

      state.elapsedExamSec = Number(saved.elapsedExamSec) || 0;
      state.running = Boolean(saved.running);
      state.lastWallMs = saved.lastWallMs ? Number(saved.lastWallMs) : null;
      if (saved.activeModuleId && state.modules[saved.activeModuleId]) {
        state.activeModuleId = saved.activeModuleId;
      }
      state.lastStageId = saved.lastStageId || null;
      state.alertedFlags = new Set(Array.isArray(saved.alertedFlags) ? saved.alertedFlags : []);

      if (state.running) {
        el.btnStartPause.textContent = '暂停计时';
        syncExamProgress();
      } else if (state.elapsedExamSec > 0) {
        el.btnStartPause.textContent = '继续模拟';
      }
      return true;
    } catch {
      return false;
    }
  }

  function allocateModuleElapsed(fromExamSec, toExamSec, initialStageId) {
    if (toExamSec <= fromExamSec) return;
    const stages = getActiveStages();
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i];
      if (st.id === 'prep' || st.id === 'collect') continue;
      const overlapStart = Math.max(fromExamSec, st.startOffsetSec);
      const overlapEnd = Math.min(toExamSec, st.endOffsetSec);
      if (overlapEnd > overlapStart) {
        const overlapSec = overlapEnd - overlapStart;
        // If we are still in the stage where timing started, credit user's chosen activeModuleId;
        // if sleep/elapsed crossed into a later stage, credit that stage's default module (unless already in reading_trans)
        let targetModId = st.defaultModule;
        if (st.id === initialStageId && state.activeModuleId && state.modules[state.activeModuleId]) {
          targetModId = state.activeModuleId;
        } else if (st.id === 'reading_trans' && initialStageId === 'reading_trans' && state.activeModuleId) {
          targetModId = state.activeModuleId;
        }
        if (targetModId && state.modules[targetModId]) {
          state.modules[targetModId].elapsedSec += overlapSec;
        }
      }
    }
  }

  function syncExamProgress() {
    if (!state.running || state.finished) return false;
    const nowWall = Date.now();
    if (state.lastWallMs === null) {
      state.lastWallMs = nowWall;
      return false;
    }
    const deltaWallSec = (nowWall - state.lastWallMs) / 1000;
    if (deltaWallSec <= 0) {
      state.lastWallMs = nowWall;
      return false;
    }

    const dtSec = deltaWallSec * state.speed;
    const prevElapsed = state.elapsedExamSec;
    const prevStageId = getCurrentStageInfo().stage.id;
    const totalDur = getTotalExamDurationSec();
    const nextElapsed = Math.min(totalDur, prevElapsed + dtSec);

    allocateModuleElapsed(prevElapsed, nextElapsed, prevStageId);
    state.elapsedExamSec = nextElapsed;
    state.lastWallMs = nowWall;

    if (state.elapsedExamSec >= totalDur) {
      state.running = false;
      state.finished = true;
      state.lastWallMs = null;
      el.btnStartPause.textContent = '重新开始';
      clearSessionState();
      saveCurrentReport();
      showVisualAlert('模拟结束！已为你生成本次做题用时复盘报告', 'info');
      renderTimeline();
      renderClocks();
      renderModules();
      openHistoryModal();
      return true;
    }

    const curStage = getCurrentStageInfo().stage;
    if (curStage.id !== prevStageId) {
      if (curStage.defaultModule) {
        state.activeModuleId = curStage.defaultModule;
      }
      renderTimeline();
      renderModules();
      saveSessionState();
      return true;
    }

    if (nowWall - state.lastSaveWallMs >= 5000) {
      saveSessionState();
    }
    return false;
  }

  // Animation Loop (uses Date.now() anchor via syncExamProgress so sleep/screen-off never loses time)
  function tick() {
    if (state.running && !state.finished) {
      syncExamProgress();
      renderClocks();
      updateModuleTimersInPlace();
    }
    requestAnimationFrame(tick);
  }

  // Preferences & Utilities
  function setTheme(theme) {
    el.html.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    el.themeIcon.textContent = isDark ? '☀' : '☾';
    el.themeLabel.textContent = isDark ? '浅色' : '深色';
    el.metaTheme.setAttribute('content', isDark ? '#0f141c' : '#f6f4ef');
    savePrefs();
  }

  function setViewMode(mode) {
    el.html.setAttribute('data-view', mode);
    document.querySelectorAll('[data-view-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.viewMode === mode);
    });
    savePrefs();
  }

  function hasExamProgress() {
    if (state.elapsedExamSec > 0) return true;
    return Object.values(state.modules).some((m) => m.doneQuestions.size > 0);
  }

  function applyExamLevelUI() {
    document.querySelectorAll('[data-exam-level]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.examLevel === state.examLevel);
    });
    if (el.inputExamLevel) {
      el.inputExamLevel.value = state.examLevel;
    }
  }

  function switchExamLevel(nextLevel, { useDefaultStart = true, skipConfirm = false, silent = false } = {}) {
    if (!EXAM_MODES[nextLevel] || nextLevel === state.examLevel) return;
    if (!skipConfirm && hasExamProgress()) {
      const ok = window.confirm('切换四六级模式将重置当前计时与做题进度，确定切换吗？');
      if (!ok) return;
    }
    state.examLevel = nextLevel;
    const cfg = getExamConfig();
    if (useDefaultStart) {
      state.startTimeStr = cfg.defaultStartTime;
    }
    applyExamLevelUI();
    savePrefs();
    resetExam();
    if (!silent) {
      showVisualAlert(`已切换至 ${cfg.badge}（${cfg.sessionLabel} ${cfg.defaultStartTime} 开考，听力 ${cfg.listeningRecMin} 分钟）`, 'info');
    }
  }

  function savePrefs() {
    localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify({
      examLevel: state.examLevel,
      theme: el.html.getAttribute('data-theme'),
      view: el.html.getAttribute('data-view'),
      tickMode: state.tickMode,
      startTimeStr: state.startTimeStr,
      skipPrep: state.skipPrep
    }));
  }

  function loadPrefs() {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      if (prefs.examLevel && EXAM_MODES[prefs.examLevel]) {
        state.examLevel = prefs.examLevel;
        state.startTimeStr = EXAM_MODES[prefs.examLevel].defaultStartTime;
      }
      applyExamLevelUI();
      if (prefs.theme) setTheme(prefs.theme);
      if (prefs.view) setViewMode(prefs.view);
      if (prefs.tickMode) {
        state.tickMode = prefs.tickMode;
        el.btnTickMode.textContent = state.tickMode === 'quartz' ? '石英跳秒' : '机械扫秒';
      }
      if (prefs.startTimeStr) {
        state.startTimeStr = prefs.startTimeStr;
        el.inputStartTime.value = prefs.startTimeStr;
      }
      if (typeof prefs.skipPrep === 'boolean') {
        state.skipPrep = prefs.skipPrep;
        el.inputSkipPrep.checked = prefs.skipPrep;
      }
    } catch {
      // Ignore malformed prefs
    }
  }

  async function toggleWakeLock() {
    if (!('wakeLock' in navigator)) {
      showVisualAlert('当前浏览器不支持屏幕常亮 API，建议在系统设置中延长息屏时间', 'warn');
      return;
    }
    if (state.wakeLockEnabled && state.wakeLockSentinel) {
      await state.wakeLockSentinel.release();
      state.wakeLockSentinel = null;
      state.wakeLockEnabled = false;
      el.btnWakeLock.setAttribute('aria-pressed', 'false');
    } else {
      try {
        state.wakeLockSentinel = await navigator.wakeLock.request('screen');
        state.wakeLockEnabled = true;
        el.btnWakeLock.setAttribute('aria-pressed', 'true');
        showVisualAlert('已开启屏幕常亮，做题期间不会自动息屏', 'info');
      } catch {
        showVisualAlert('无法开启屏幕常亮（可能处于省电模式）', 'warn');
      }
    }
  }

  // Event Listeners
  function bindEvents() {
    el.btnStartPause.addEventListener('click', toggleStartPause);
    el.btnSkipStage.addEventListener('click', skipToNextStage);
    el.btnReset.addEventListener('click', resetExam);
    el.btnFinishExam.addEventListener('click', finishExam);

    el.btnTickMode.addEventListener('click', () => {
      state.tickMode = state.tickMode === 'quartz' ? 'sweep' : 'quartz';
      el.btnTickMode.textContent = state.tickMode === 'quartz' ? '石英跳秒' : '机械扫秒';
      savePrefs();
      renderClocks();
    });

    el.btnTheme.addEventListener('click', () => {
      const next = el.html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      setTheme(next);
    });

    document.querySelectorAll('[data-exam-level]').forEach((btn) => {
      btn.addEventListener('click', () => switchExamLevel(btn.dataset.examLevel));
    });

    document.querySelectorAll('[data-view-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setViewMode(btn.dataset.viewMode));
    });

    el.btnWakeLock.addEventListener('click', toggleWakeLock);

    el.btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    });

    el.btnSettings.addEventListener('click', () => {
      el.inputExamLevel.value = state.examLevel;
      el.inputStartTime.value = state.startTimeStr;
      el.inputSkipPrep.checked = state.skipPrep;
      el.inputSpeed.value = String(state.speed);
      el.settingsModal.hidden = false;
    });

    el.inputExamLevel.addEventListener('change', () => {
      const cfg = EXAM_MODES[el.inputExamLevel.value];
      if (cfg) el.inputStartTime.value = cfg.defaultStartTime;
    });

    el.btnApplySettings.addEventListener('click', () => {
      const nextLevel = el.inputExamLevel.value;
      if (EXAM_MODES[nextLevel]) {
        state.examLevel = nextLevel;
        applyExamLevelUI();
      }
      state.startTimeStr = el.inputStartTime.value || getExamConfig().defaultStartTime;
      state.skipPrep = el.inputSkipPrep.checked;
      state.speed = Number(el.inputSpeed.value) || 1;
      el.settingsModal.hidden = true;
      savePrefs();
      resetExam();
    });

    el.btnHistory.addEventListener('click', openHistoryModal);
    el.btnClearHistory.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_HISTORY_KEY);
      openHistoryModal();
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.closeModal).hidden = true;
      });
    });

    const handleWakeSync = () => {
      if (state.running && !state.finished) {
        syncExamProgress();
        renderTimeline();
        renderClocks();
        updateModuleTimersInPlace();
      }
    };

    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState === 'visible') {
        handleWakeSync();
        if (state.wakeLockEnabled && 'wakeLock' in navigator) {
          try {
            state.wakeLockSentinel = await navigator.wakeLock.request('screen');
          } catch {
            // Ignore
          }
        }
      } else if (state.running && !state.finished) {
        syncExamProgress();
        saveSessionState();
      }
    });

    window.addEventListener('pageshow', handleWakeSync);
    window.addEventListener('focus', handleWakeSync);
    window.addEventListener('pagehide', () => {
      if (state.running && !state.finished) {
        syncExamProgress();
        saveSessionState();
      }
    });

    // Heartbeat fallback when rAF is throttled in background tabs
    setInterval(() => {
      if (state.running && !state.finished) {
        syncExamProgress();
      }
    }, 1000);
  }

  function registerOfflineSW() {
    const isSecure = window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    if (isSecure && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  // Boot
  buildAnalogFace();
  loadPrefs();
  initModulesState();
  restoreSessionState();
  bindEvents();
  renderTimeline();
  renderClocks();
  renderModules();
  registerOfflineSW();
  requestAnimationFrame(tick);
})();
