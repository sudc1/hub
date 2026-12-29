/* =========================================================
   효과음 — Web Audio API 합성 (외부 음원 없음)
   첫 터치/클릭 뒤에 AudioContext를 켜고, 음소거 토글을 지원합니다.
   ========================================================= */
export class SimAudio {
  constructor(muted = false) {
    this.muted = !!muted;
    this.ctx = null;
    this.master = null;
    this.ready = false;
  }

  /** 사용자 제스처 안에서 호출: AudioContext 생성/재개 */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.85;
        this.master.connect(this.ctx.destination);
        this.ready = true;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) {
      this.ctx = null;
      this.ready = false;
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  /** 단일 음 */
  tone({ freq = 440, to = null, type = 'sine', at = 0, dur = 0.14, vol = 0.12, attack = 0.008 }) {
    if (!this.ready || this.muted) return;
    const c = this.ctx;
    const t0 = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  /** 음 목록을 이어서 재생 */
  seq(notes, opt = {}) {
    const { type = 'triangle', vol = 0.13, gap = 0.09, dur = 0.2 } = opt;
    notes.forEach((n, i) => {
      const freq = typeof n === 'number' ? n : n.f;
      const d = typeof n === 'number' ? dur : (n.d || dur);
      this.tone({ freq, type, at: i * gap, dur: d, vol, to: (typeof n === 'object' && n.to) || null });
    });
  }

  /* --- UI 효과음 --- */
  tick() { this.tone({ freq: 720, type: 'triangle', dur: 0.05, vol: 0.06 }); }
  click() { this.tone({ freq: 520, to: 640, type: 'triangle', dur: 0.08, vol: 0.08 }); }
  toggleOn() { this.tone({ freq: 660, type: 'sine', dur: 0.07, vol: 0.09 }); this.tone({ freq: 990, type: 'sine', at: 0.05, dur: 0.09, vol: 0.07 }); }
  toggleOff() { this.tone({ freq: 520, to: 380, type: 'sine', dur: 0.08, vol: 0.07 }); }
  wrong() {
    this.tone({ freq: 240, to: 190, type: 'sawtooth', dur: 0.16, vol: 0.06 });
    this.tone({ freq: 200, to: 170, type: 'sawtooth', at: 0.12, dur: 0.16, vol: 0.05 });
  }
  right() { this.seq([660, 880], { type: 'triangle', gap: 0.08, dur: 0.16, vol: 0.11 }); }
  /** 구역 포커스: 부드러운 두 음 */
  focus() {
    this.tone({ freq: 523.25, type: 'sine', dur: 0.28, vol: 0.1 });
    this.tone({ freq: 783.99, type: 'sine', at: 0.1, dur: 0.34, vol: 0.085 });
  }
  back() { this.tone({ freq: 620, to: 420, type: 'sine', dur: 0.18, vol: 0.07 }); }
  /** 미션 성공 팡파레 */
  success() {
    this.seq([
      { f: 523.25, d: 0.16 }, { f: 659.25, d: 0.16 }, { f: 783.99, d: 0.16 },
      { f: 1046.5, d: 0.46, to: 1046.5 },
    ], { type: 'triangle', vol: 0.14, gap: 0.11, dur: 0.2 });
    this.tone({ freq: 130.81, type: 'sine', at: 0.33, dur: 0.5, vol: 0.1 });
    this.tone({ freq: 261.63, type: 'sine', at: 0.33, dur: 0.5, vol: 0.08 });
  }
  /** 수료 도장 쾅 + 상승음 */
  stamp() {
    this.tone({ freq: 150, to: 60, type: 'sine', dur: 0.22, vol: 0.22 });
    this.seq([523.25, 659.25, 783.99, 1046.5, 1318.5], { type: 'triangle', gap: 0.085, dur: 0.3, vol: 0.12 });
  }
}
