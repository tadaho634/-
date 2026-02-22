const STORAGE_KEY = "studyQuestStateV1";

const state = loadState();
let timerId = null;
let timerMode = "up";
let runningStartTs = null;
let elapsedSec = 0;
let targetSec = 25 * 60;

const els = {
  taskForm: document.getElementById("taskForm"),
  taskTitle: document.getElementById("taskTitle"),
  taskSubject: document.getElementById("taskSubject"),
  taskDue: document.getElementById("taskDue"),
  taskList: document.getElementById("taskList"),
  taskSelect: document.getElementById("taskSelect"),
  upModeBtn: document.getElementById("upModeBtn"),
  downModeBtn: document.getElementById("downModeBtn"),
  timerDisplay: document.getElementById("timerDisplay"),
  downConfig: document.getElementById("downConfig"),
  downMinutes: document.getElementById("downMinutes"),
  startBtn: document.getElementById("startBtn"),
  stopBtn: document.getElementById("stopBtn"),
  resetBtn: document.getElementById("resetBtn"),
  rewardPreview: document.getElementById("rewardPreview"),
  levelBadge: document.getElementById("levelBadge"),
  xpText: document.getElementById("xpText"),
  coinText: document.getElementById("coinText"),
  streakText: document.getElementById("streakText"),
  xpBar: document.getElementById("xpBar"),
  nextLevelText: document.getElementById("nextLevelText"),
  todayMinutes: document.getElementById("todayMinutes"),
  doneTasks: document.getElementById("doneTasks"),
  questMinutes: document.getElementById("questMinutes"),
  questTask: document.getElementById("questTask"),
  sessionList: document.getElementById("sessionList"),
  taskItemTemplate: document.getElementById("taskItemTemplate")
};

bindEvents();
renderAll();

function loadState() {
  const defaults = {
    tasks: [],
    sessions: [],
    stats: {
      level: 1,
      xp: 0,
      coins: 0,
      streakDays: 0,
      lastStudyDate: null
    }
  };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return defaults;
  try {
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function bindEvents() {
  els.taskForm.addEventListener("submit", onTaskSubmit);
  els.upModeBtn.addEventListener("click", () => setMode("up"));
  els.downModeBtn.addEventListener("click", () => setMode("down"));
  els.downMinutes.addEventListener("input", () => {
    targetSec = Math.max(1, Number(els.downMinutes.value) || 25) * 60;
    if (!timerId && timerMode === "down") {
      els.timerDisplay.textContent = formatSec(targetSec);
    }
  });
  els.startBtn.addEventListener("click", startTimer);
  els.stopBtn.addEventListener("click", stopAndRecord);
  els.resetBtn.addEventListener("click", resetTimer);
}

function setMode(mode) {
  if (timerId) return;
  timerMode = mode;
  els.upModeBtn.classList.toggle("active", mode === "up");
  els.downModeBtn.classList.toggle("active", mode === "down");
  els.downConfig.classList.toggle("hidden", mode !== "down");
  resetTimer();
}

function onTaskSubmit(e) {
  e.preventDefault();
  const title = els.taskTitle.value.trim();
  const subject = els.taskSubject.value.trim();
  const dueDate = els.taskDue.value;
  if (!title || !subject || !dueDate) return;

  state.tasks.push({
    id: crypto.randomUUID(),
    title,
    subject,
    dueDate,
    status: "未着手"
  });

  els.taskForm.reset();
  saveState();
  renderAll();
}

function startTimer() {
  if (timerId) return;
  if (timerMode === "down") {
    targetSec = Math.max(1, Number(els.downMinutes.value) || 25) * 60;
  }
  runningStartTs = Date.now() - elapsedSec * 1000;
  timerId = setInterval(tick, 200);
  els.startBtn.disabled = true;
  els.stopBtn.disabled = false;
}

function tick() {
  elapsedSec = Math.floor((Date.now() - runningStartTs) / 1000);
  if (timerMode === "up") {
    els.timerDisplay.textContent = formatSec(elapsedSec);
    updateRewardPreview(elapsedSec);
    return;
  }

  const remaining = Math.max(0, targetSec - elapsedSec);
  els.timerDisplay.textContent = formatSec(remaining);
  updateRewardPreview(elapsedSec);
  if (remaining <= 0) {
    stopAndRecord();
  }
}

function stopAndRecord() {
  if (!timerId) return;
  clearInterval(timerId);
  timerId = null;
  els.startBtn.disabled = false;
  els.stopBtn.disabled = true;

  const sec = timerMode === "down" ? Math.min(elapsedSec, targetSec) : elapsedSec;
  if (sec < 30) {
    els.rewardPreview.textContent = "30秒未満は記録されません";
    elapsedSec = 0;
    resetTimerDisplay();
    return;
  }

  const linkedTaskId = els.taskSelect.value || null;
  state.sessions.unshift({
    id: crypto.randomUUID(),
    mode: timerMode,
    durationSec: sec,
    taskId: linkedTaskId,
    createdAt: new Date().toISOString()
  });

  applyRewards(sec);
  saveState();
  renderAll();
  elapsedSec = 0;
  resetTimerDisplay();
}

function resetTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  elapsedSec = 0;
  els.startBtn.disabled = false;
  els.stopBtn.disabled = true;
  resetTimerDisplay();
  els.rewardPreview.textContent = "";
}

function resetTimerDisplay() {
  els.timerDisplay.textContent = timerMode === "down" ? formatSec(targetSec) : "00:00:00";
}

function applyRewards(durationSec) {
  const mins = Math.floor(durationSec / 60);
  const xpGain = mins * 2;
  const coinGain = Math.floor(mins / 10);

  state.stats.xp += xpGain;
  state.stats.coins += coinGain;

  updateStreak();
  checkLevelUp();
  els.rewardPreview.textContent = `+${xpGain}XP / +${coinGain}コイン を獲得！`;
}

function updateStreak() {
  const today = new Date().toISOString().slice(0, 10);
  const last = state.stats.lastStudyDate;
  if (!last) {
    state.stats.streakDays = 1;
  } else {
    const diff = daysDiff(last, today);
    if (diff === 0) return;
    if (diff === 1) {
      state.stats.streakDays += 1;
      if (state.stats.streakDays % 3 === 0) {
        state.stats.xp += 100;
      }
    } else {
      state.stats.streakDays = 1;
    }
  }
  state.stats.lastStudyDate = today;
}

function checkLevelUp() {
  while (state.stats.xp >= xpNeededForLevel(state.stats.level)) {
    state.stats.xp -= xpNeededForLevel(state.stats.level);
    state.stats.level += 1;
  }
}

function xpNeededForLevel(level) {
  return 100 + (level - 1) * 40;
}

function renderAll() {
  renderTasks();
  renderTaskSelect();
  renderStats();
  renderSessions();
  resetTimerDisplay();
}

function renderTasks() {
  els.taskList.innerHTML = "";
  const sorted = [...state.tasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  for (const task of sorted) {
    const node = els.taskItemTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector(".task-title").textContent = `${task.title} [${task.status}]`;
    node.querySelector(".task-meta").textContent = `${task.subject} / 締切: ${task.dueDate}`;

    node.querySelector(".progress-btn").onclick = () => updateTaskStatus(task.id, "進行中");
    node.querySelector(".done-btn").onclick = () => updateTaskStatus(task.id, "完了");
    node.querySelector(".delete-btn").onclick = () => deleteTask(task.id);

    els.taskList.appendChild(node);
  }
}

function updateTaskStatus(taskId, status) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  const wasDone = task.status === "完了";
  task.status = status;
  if (!wasDone && status === "完了") {
    state.stats.xp += 50;
    checkLevelUp();
  }
  saveState();
  renderAll();
}

function deleteTask(taskId) {
  state.tasks = state.tasks.filter(t => t.id !== taskId);
  saveState();
  renderAll();
}

function renderTaskSelect() {
  const current = els.taskSelect.value;
  els.taskSelect.innerHTML = '<option value="">(未選択)</option>';
  state.tasks.forEach(task => {
    const opt = document.createElement("option");
    opt.value = task.id;
    opt.textContent = `${task.subject}: ${task.title}`;
    els.taskSelect.appendChild(opt);
  });
  if (current) els.taskSelect.value = current;
}

function renderStats() {
  const levelNeed = xpNeededForLevel(state.stats.level);
  const ratio = Math.min(100, Math.floor((state.stats.xp / levelNeed) * 100));
  const today = new Date().toISOString().slice(0, 10);

  const todayMins = state.sessions
    .filter(s => s.createdAt.slice(0, 10) === today)
    .reduce((acc, s) => acc + Math.floor(s.durationSec / 60), 0);

  const doneCount = state.tasks.filter(t => t.status === "完了").length;

  els.levelBadge.textContent = `Lv.${state.stats.level}`;
  els.xpText.textContent = String(state.stats.xp);
  els.coinText.textContent = String(state.stats.coins);
  els.streakText.textContent = String(state.stats.streakDays);
  els.xpBar.style.width = `${ratio}%`;
  els.nextLevelText.textContent = `次のレベルまで ${Math.max(0, levelNeed - state.stats.xp)}XP`;
  els.todayMinutes.textContent = String(todayMins);
  els.doneTasks.textContent = String(doneCount);
  els.questMinutes.textContent = `${todayMins >= 30 ? "✅" : "☐"} 30分勉強する`;
  els.questTask.textContent = `${doneCount >= 1 ? "✅" : "☐"} 課題を1つ完了する`;
}

function renderSessions() {
  els.sessionList.innerHTML = "";
  const latest = state.sessions.slice(0, 30);
  if (!latest.length) {
    const li = document.createElement("li");
    li.textContent = "まだ記録がありません。";
    els.sessionList.appendChild(li);
    return;
  }

  latest.forEach(s => {
    const li = document.createElement("li");
    const task = state.tasks.find(t => t.id === s.taskId);
    li.className = "task-item";
    li.textContent = `${s.mode === "up" ? "⏫" : "⏬"} ${Math.floor(s.durationSec / 60)}分 / ${new Date(s.createdAt).toLocaleString("ja-JP")}${task ? ` / ${task.title}` : ""}`;
    els.sessionList.appendChild(li);
  });
}

function updateRewardPreview(sec) {
  const mins = Math.floor(sec / 60);
  const xp = mins * 2;
  const coin = Math.floor(mins / 10);
  els.rewardPreview.textContent = `このセッション見込み: +${xp}XP / +${coin}コイン`;
}

function formatSec(totalSec) {
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const ss = String(totalSec % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function daysDiff(fromDate, toDate) {
  const from = new Date(`${fromDate}T00:00:00`);
  const to = new Date(`${toDate}T00:00:00`);
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}
