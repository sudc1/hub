/* =========================================================
   저장(localStorage)과 체험 진행 상태 — 순수 로직 (DOM 없음)
   ========================================================= */
import { STORAGE_KEY, ZONES, MISSIONS, BOOK, PHASES } from './content.js';

export class Store {
  constructor(key = STORAGE_KEY) {
    this.key = key;
    this.available = true;
    try {
      window.localStorage.setItem('__jsim_test', '1');
      window.localStorage.removeItem('__jsim_test');
    } catch (e) {
      this.available = false;
    }
  }
  load() {
    if (!this.available) return null;
    try {
      const raw = window.localStorage.getItem(this.key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  save(data) {
    if (!this.available) return false;
    try {
      window.localStorage.setItem(this.key, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }
  clear() {
    if (!this.available) return;
    try { window.localStorage.removeItem(this.key); } catch (e) { /* ignore */ }
  }
}

export class SimState {
  constructor(store) {
    this.store = store;
    const loaded = store.load();
    this.data = SimState.blank();
    if (loaded && typeof loaded === 'object') {
      this.data = { ...this.data, ...loaded };
      this.data.book = loaded.book || {};
      this.data.missions = loaded.missions || {};
    }
    // 완료한 미션은 도감에도 열려 있게 보정
    for (const z of ZONES) {
      if (this.isDone(z.id)) this.data.book[z.id] = true;
    }
  }

  static blank() {
    return { v: 1, started: false, startedAt: null, finishedAt: null, muted: false, book: {}, missions: {} };
  }

  save() { this.store.save(this.data); }

  /* ---- 전체 ---- */
  isStarted() { return !!this.data.started; }
  start() {
    if (!this.data.started) {
      this.data.started = true;
      this.data.startedAt = Date.now();
      this.save();
    }
  }
  doneCount() { return ZONES.filter((z) => this.isDone(z.id)).length; }
  isAllDone() { return this.doneCount() === ZONES.length; }
  bookCount() { return ZONES.filter((z) => this.data.book[z.id]).length; }
  isMuted() { return !!this.data.muted; }
  setMuted(v) { this.data.muted = !!v; this.save(); }

  /* 하루 시간대 단계: 완료 수 0→아침, 1→낮, 2→노을, 3~4→저녁 */
  phaseIndex() { return Math.min(this.doneCount(), PHASES.length - 1); }
  phase() { return PHASES[this.phaseIndex()]; }

  /* ---- 미션별 진행 ---- */
  isDone(id) { return !!(this.data.missions[id] && this.data.missions[id].done); }

  ensureMission(id) {
    if (!this.data.missions[id]) {
      this.data.missions[id] = { step: 0, picked: null, answered: false, choiceOk: false, checked: [], toggled: [], accepted: [], done: false };
    }
    const m = this.data.missions[id];
    m.checked = m.checked || []; m.toggled = m.toggled || []; m.accepted = m.accepted || [];
    return m;
  }
  missionState(id) { return this.data.missions[id] || null; }

  /** 새로 시작(미완료 미션이면 진행 상태 초기화) */
  beginMission(id) {
    const m = this.ensureMission(id);
    if (!m.done && (m.step || m.picked || m.answered || m.checked.length || m.toggled.length || m.accepted.length)) {
      // 이전에 하다 만 기록이 있으면 그대로 이어서 할 수 있게 유지
    }
    return m;
  }

  stepIndex(id) { const m = this.missionState(id); return m ? (m.step || 0) : 0; }

  pick(id, optionId) { const m = this.ensureMission(id); m.picked = optionId; this.save(); }

  answerChoice(id) {
    const m = this.ensureMission(id);
    const mission = MISSIONS[id];
    const step = mission.steps[m.step || 0];
    if (step.type !== 'choice' || !m.picked) return { ok: false, fb: '' };
    const opt = step.options.find((o) => o.id === m.picked);
    m.answered = true;
    m.choiceOk = !!(opt && opt.ok);
    this.save();
    return { ok: m.choiceOk, fb: opt ? opt.fb : '' };
  }

  /** 선택 다시 하기 (오답일 때) */
  retryChoice(id) {
    const m = this.ensureMission(id);
    m.picked = null; m.answered = false; m.choiceOk = false; this.save();
  }

  toggle(id, field, itemId) {
    const m = this.ensureMission(id);
    const arr = m[field] || (m[field] = []);
    const i = arr.indexOf(itemId);
    if (i >= 0) arr.splice(i, 1); else arr.push(itemId);
    this.save();
  }
  has(id, field, itemId) {
    const m = this.missionState(id);
    return !!(m && (m[field] || []).includes(itemId));
  }

  /** 현재 단계가 완료되어 다음 단계/미션 완료로 넘어갈 수 있는지 */
  canAdvance(id) {
    const mission = MISSIONS[id];
    const m = this.ensureMission(id);
    const idx = m.step || 0;
    const step = mission.steps[idx];
    if (!step) return false;
    if (m.done) return false;
    switch (step.type) {
      case 'choice': return !!(m.answered && m.choiceOk);
      case 'confirm': return true;
      case 'checks': return step.items.every((it) => m.checked.includes(it.id));
      case 'switches': return step.items.every((it) => m.toggled.includes(it.id));
      case 'taps': return step.items.every((it) => m.accepted.includes(it.id));
      case 'cards': return step.items.every((it) => m.accepted.includes(it.id));
      default: return false;
    }
  }

  /** 다음 단계로. 마지막 단계였으면 미션 완료 처리 후 { finished:true } 반환 */
  advance(id) {
    const mission = MISSIONS[id];
    const m = this.ensureMission(id);
    if (!this.canAdvance(id)) return { advanced: false, finished: false };
    if ((m.step || 0) < mission.steps.length - 1) {
      m.step = (m.step || 0) + 1;
      m.picked = null; m.answered = false; m.choiceOk = false;
      this.save();
      return { advanced: true, finished: false };
    }
    const firstTime = !m.done;
    m.done = true;
    m.finishedAt = m.finishedAt || Date.now();
    this.data.book[id] = true;
    if (this.isAllDone() && !this.data.finishedAt) this.data.finishedAt = Date.now();
    this.save();
    return { advanced: true, finished: true, firstTime };
  }

  elapsedMs() {
    const s = this.data.startedAt || Date.now();
    const e = this.data.finishedAt || Date.now();
    return Math.max(0, e - s);
  }

  resetProgress() {
    const muted = this.data.muted;
    this.data = SimState.blank();
    this.data.muted = muted;
    this.save();
  }
}

export { ZONES, MISSIONS, BOOK, PHASES };
