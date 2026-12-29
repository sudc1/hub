/* =========================================================
   장안구민회관 하루 운영 체험 — UI 컨트롤러
   상태(SimState) · 3D(Scene3D 또는 2D FallbackMap) · 소리(SimAudio)를 잇습니다.
   ========================================================= */
import { ZONES, ZONE_BY_ID, MISSIONS, BOOK, MENTOR, PHASES } from '../sim/content.js';
import { Store, SimState } from '../sim/state.js';
import { SimAudio } from '../3d/audio.js';
import { isWebGLAvailable, Scene3D } from '../3d/scene.js';
import { FallbackMap } from '../3d/fallback.js';

const $ = (s, r = document) => r.querySelector(s);

const el = {
  app: $('#app'), stage: $('#stage'), canvas: $('#gl'), fallback: $('#fallback'),
  timebar: $('#timebar'), pins: $('#pins'), hint: $('#hint'), panel: $('#panel'),
  mentor: $('#mentor'), mentorText: $('#mentorText'),
  start: $('#start'), result: $('#result'), book: $('#book'), scrim: $('#scrim'), toast: $('#toast'),
  btnStart: $('#btnStart'), btnBook: $('#btnBook'), btnBookClose: $('#btnBookClose'), bookCount: $('#bookCount'),
  drCount: $('#drCount'), bookList: $('#bookList'), btnSound: $('#btnSound'), soundIcon: $('#soundIcon'), soundText: $('#soundText'),
  bootMsg: $('#bootMsg'),
};

const store = new Store();
const state = new SimState(store);
const audio = new SimAudio(state.isMuted());

let scene = null;
let fallback = null;
let use3D = false;
let started = false;
let activeZone = null;
let lastPhase = state.phaseIndex();
let resultTimer = null;
let toastTimer = null;

/* ---------- 준비 완료 표시(부트 안내 숨김) ---------- */
window.__janganReady = true;
if (window.__janganBoot) clearTimeout(window.__janganBoot);
if (el.bootMsg) el.bootMsg.hidden = true;

/* =========================================================
   안내 캐릭터 · 토스트
   ========================================================= */
function say(text, force = false) {
  if (!text) return;
  if (!force && el.mentorText.textContent === text) return;
  el.mentorText.textContent = text;
  el.mentor.classList.remove('talk');
  void el.mentor.offsetWidth;
  el.mentor.classList.add('talk');
}

function toast(msg, ms = 2800) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
}

/* =========================================================
   소리
   ========================================================= */
function updateSoundUI() {
  const muted = state.isMuted();
  el.soundIcon.textContent = muted ? '🔇' : '🔊';
  el.soundText.textContent = muted ? '소리 꺼짐' : '소리 켜짐';
  el.btnSound.setAttribute('aria-pressed', String(!muted));
  el.btnSound.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
}
el.btnSound.addEventListener('click', () => {
  audio.unlock();
  const next = !state.isMuted();
  state.setMuted(next);
  audio.setMuted(next);
  updateSoundUI();
  if (!next) audio.click();
});
// 첫 사용자 동작에서 AudioContext 활성화
window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
window.addEventListener('keydown', () => audio.unlock());

/* =========================================================
   핀 · 시간 막대 · 도감 표시
   ========================================================= */
function buildPins() {
  el.pins.innerHTML = ZONES.map((z) => `
    <button class="pin" type="button" data-zone="${z.id}" style="--zc:${z.color}" aria-label="${z.name} 구역 열기">
      <span class="pin-body"><span class="pin-num">${z.num}</span><span class="pin-label">${z.short}</span></span>
      <span class="pin-stick"></span><span class="pin-dot"></span>
    </button>`).join('');
}

function refreshPins() {
  el.pins.querySelectorAll('.pin').forEach((p) => {
    const id = p.dataset.zone;
    const z = ZONE_BY_ID[id];
    const done = state.isDone(id);
    p.classList.toggle('done', done);
    p.classList.toggle('active', activeZone === id);
    p.querySelector('.pin-num').textContent = done ? '✓' : z.num;
    p.setAttribute('aria-label', `${z.name}${done ? ' (완료)' : ''} 구역 열기`);
  });
}

const pinLast = {};
function updatePins() {
  if (!use3D || !scene) return;
  for (const z of ZONES) {
    const p = scene.projectAnchor(z.id);
    const pin = el.pins.querySelector(`.pin[data-zone="${z.id}"]`);
    if (!p || !pin) continue;
    const last = pinLast[z.id] || (pinLast[z.id] = { x: -9999, y: -9999, v: true });
    const visible = !p.behind && p.x > -60 && p.x < scene.width + 60 && p.y > -30 && p.y < scene.height + 60;
    if (Math.abs(p.x - last.x) > 0.4 || Math.abs(p.y - last.y) > 0.4) {
      pin.style.left = p.x.toFixed(1) + 'px';
      pin.style.top = p.y.toFixed(1) + 'px';
      last.x = p.x; last.y = p.y;
    }
    if (visible !== last.v) {
      pin.style.opacity = visible ? '1' : '0';
      pin.style.pointerEvents = visible ? 'auto' : 'none';
      last.v = visible;
    }
  }
}

function renderTimebar() {
  const done = state.doneCount();
  const cur = state.phaseIndex();
  el.timebar.innerHTML = PHASES.map((p, i) => {
    const cls = ['tb-step', i === cur ? 'on' : '', i < done ? 'done' : ''].join(' ');
    return `<span class="${cls}"><i>${p.icon}</i><b>${p.label}</b><small>${p.time}</small></span>${i < PHASES.length - 1 ? '<span class="tb-sep"></span>' : ''}`;
  }).join('');
  el.timebar.setAttribute('aria-label', `하루 진행: ${done}/4 완료, 지금은 ${PHASES[cur].label} ${PHASES[cur].time}`);
}

function updateBookUI() {
  const n = state.bookCount();
  el.bookCount.textContent = `${n}/4`;
  el.drCount.textContent = `${n}/4`;
}

function renderBookList() {
  el.bookList.innerHTML = ZONES.map((z) => {
    const b = BOOK[z.id];
    if (!state.data.book[z.id]) {
      return `<div class="bk locked"><div class="bk-top"><span class="bk-ic">🔒</span><div class="bk-t">${z.num}. ${z.short} 미션을 완료하면 열려요</div></div><p>${z.desc}</p></div>`;
    }
    return `<div class="bk" style="border-color:${z.color}55">
      <span class="bk-tag" style="color:${z.color}">🚩 실제 장안구민회관은 이런 일을 해요</span>
      <div class="bk-top"><span class="bk-ic" style="background:${z.tint}">${b.emoji}</span><h3>${b.title}</h3></div>
      <p>${b.body}</p>
      <ul>${b.points.map((p) => `<li>${p}</li>`).join('')}</ul>
    </div>`;
  }).join('');
}

function openBook() {
  renderBookList();
  el.book.classList.add('open');
  el.scrim.classList.remove('hidden');
  el.btnBookClose.focus({ preventScroll: true });
  audio.click();
}
function closeBook() {
  el.book.classList.remove('open');
  el.scrim.classList.add('hidden');
}
el.btnBook.addEventListener('click', openBook);
el.btnBookClose.addEventListener('click', closeBook);
el.scrim.addEventListener('click', closeBook);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBook(); });

/* =========================================================
   시점 오프셋(패널이 가리지 않는 쪽으로 장면 중심 이동)
   ========================================================= */
function updatePanelShift() {
  if (!el.panel) return;
  const sr = el.stage.getBoundingClientRect();
  const pr = el.panel.getBoundingClientRect();
  el.stage.style.setProperty('--panel-h', Math.round(pr.height) + 'px');
  if (!use3D || !scene) return;
  const mobile = window.innerWidth < 900;
  if (mobile) {
    const freeH = Math.max(140, pr.top - sr.top);
    const shiftY = Math.max(0, (sr.height - freeH) / 2);
    scene.setShift(0, Math.round(shiftY * 0.85));
  } else {
    const freeW = Math.max(260, pr.left - sr.left);
    const shiftX = Math.max(0, (sr.width - freeW) / 2);
    scene.setShift(Math.round(shiftX * 0.92), 0);
  }
}

/* =========================================================
   패널 렌더링
   ========================================================= */
function zoneStatusPill(id) {
  return state.isDone(id) ? '<span class="zb-st done">완료 ✓</span>' : '<span class="zb-st">도전</span>';
}

function overviewHTML() {
  const rows = ZONES.map((z) => `
    <button class="zone-btn" type="button" data-act="zone" data-zone="${z.id}" style="--zc:${z.color}">
      <span class="zb-ic" style="background:${z.tint}">${z.emoji}</span>
      <span class="zb-tx"><b>${z.num}. ${z.name}</b><small>${z.desc} · ${z.mission}</small></span>
      ${zoneStatusPill(z.id)}
    </button>`).join('');
  const allDone = state.isAllDone();
  return `
    <div class="p-head"><span class="chip">🧭 안내</span></div>
    <h2>${allDone ? '오늘 운영을 모두 마쳤어요!' : '어느 구역부터 볼까요?'}</h2>
    <p class="sub">${allDone ? '수료 도장과 운영 리포트를 다시 볼 수 있어요.' : '회관을 끌어 돌려 보고, 구역이나 번호 핀을 눌러 체험을 시작하세요.'}</p>
    <div class="zone-list">${rows}</div>
    ${allDone ? `<div class="p-actions"><button class="primary" type="button" data-act="report">🎓 오늘의 운영 리포트 보기</button></div>` : ''}`;
}

function missionHead(z, st, stepIdx, total) {
  const dots = Array.from({ length: total }, (_, i) => `<i class="${i < stepIdx ? 'done' : i === stepIdx ? 'on' : ''}"></i>`).join('');
  return `<div class="p-head">
    <span class="chip" style="--zc:${z.color}">${z.emoji} ${z.num}. ${z.short}</span>
    <span class="steps" aria-hidden="true">${dots}</span>
    <button class="p-close" type="button" data-act="back" aria-label="구역 목록으로">✕</button>
  </div>`;
}

function missionHTML(id) {
  const z = ZONE_BY_ID[id];
  const mission = MISSIONS[id];
  const st = state.ensureMission(id);

  if (state.isDone(id)) {
    const next = ZONES.find((zz) => !state.isDone(zz.id));
    const b = BOOK[id];
    const allDone = state.isAllDone();
    return `
      ${missionHead(z, st, mission.steps.length - 1, mission.steps.length)}
      <div class="done-box">
        <div class="done-ic">${mission.doneIcon}</div>
        <h2>미션 완료!</h2>
        <p>${mission.doneText}</p>
      </div>
      <div class="bk" style="border-color:${z.color}55">
        <span class="bk-tag" style="color:${z.color}">📚 사업 도감에 열림</span>
        <div class="bk-top"><span class="bk-ic" style="background:${z.tint}">${b.emoji}</span><h3>${b.title}</h3></div>
        <p>${b.body}</p>
      </div>
      <div class="p-actions">
        ${allDone
          ? `<button class="primary" type="button" data-act="report">🎓 오늘의 운영 리포트 보기</button>`
          : (next ? `<button class="primary" type="button" data-act="zone" data-zone="${next.id}">다음: ${next.emoji} ${next.short} →</button>` : '')}
        <button class="ghost" type="button" data-act="back" aria-label="구역 목록">${allDone ? '목록' : '구역 목록'}</button>
      </div>`;
  }

  const stepIdx = Math.min(st.step || 0, mission.steps.length - 1);
  const step = mission.steps[stepIdx];
  const can = state.canAdvance(id);
  const head = missionHead(z, st, stepIdx, mission.steps.length);
  let body = '';

  if (step.type === 'choice') {
    const opts = step.options.map((o) => {
      let cls = 'opt';
      if (st.answered) {
        if (o.id === st.picked) cls += o.ok ? ' right' : ' wrong';
        else cls += ' dim';
      }
      return `<button class="${cls}" type="button" data-act="opt" data-opt="${o.id}" ${st.answered ? 'disabled' : ''}>${o.label}${o.desc ? `<small>${o.desc}</small>` : ''}</button>`;
    }).join('');
    const picked = st.answered ? step.options.find((o) => o.id === st.picked) : null;
    body = `
      <h2>${z.mission}</h2>
      <div class="ask"><small>${step.speaker}</small>${step.question}</div>
      <div class="opts">${opts}</div>
      ${st.answered && picked
        ? `<div class="fb ${st.choiceOk ? 'ok' : 'bad'}">${picked.fb}</div>`
        : `<p class="sub" style="margin-top:8px">💡 ${step.hint}</p>`}
      <div class="p-actions">
        ${st.answered && st.choiceOk ? `<button class="primary" type="button" data-act="advance">${stepIdx < mission.steps.length - 1 ? '계속하기 →' : '완료하기'}</button>` : ''}
        ${st.answered && !st.choiceOk ? `<button class="primary" type="button" data-act="retry">다시 골라 보기</button>` : ''}
      </div>`;
  } else if (step.type === 'confirm') {
    body = `
      <h2>${step.title}</h2>
      <div class="rep" style="margin:8px 0 6px">
        ${step.lines.map(([k, v]) => `<div class="rep-row"><span style="flex:none;min-width:72px;color:var(--sub);font-weight:700;font-size:14px">${k}</span><b style="font-weight:700">${v}</b></div>`).join('')}
      </div>
      <p class="sub">버튼을 누르면 접수 처리가 완료돼요.</p>
      <div class="p-actions"><button class="primary" type="button" data-act="advance">${step.button}</button></div>`;
  } else if (step.type === 'checks') {
    body = `
      <h2>${step.title}</h2>
      <p class="sub">${step.intro}</p>
      <div class="metrics">
        ${step.items.map((it) => {
          const on = st.checked.includes(it.id);
          return `<button class="metric ${on ? 'on' : ''}" type="button" data-act="toggle" data-field="checked" data-item="${it.id}" aria-pressed="${on}">
            <span class="mi">${it.emoji}</span><b>${it.value}</b><span>${it.label}</span><em>${it.note}</em>
          </button>`;
        }).join('')}
      </div>
      <div class="p-actions"><button class="primary" type="button" data-act="advance" ${can ? '' : 'disabled'}>${step.button}</button></div>`;
  } else if (step.type === 'switches') {
    body = `
      <h2>${step.title}</h2>
      <p class="sub">${step.intro}</p>
      <div class="tiles">
        ${step.items.map((it) => {
          const on = st.toggled.includes(it.id);
          return `<button class="tile sw ${on ? 'on' : ''}" type="button" role="switch" aria-checked="${on}" data-act="toggle" data-field="toggled" data-item="${it.id}">
            <span class="ic">${it.emoji}</span>
            <span class="tx">${it.label}<small>${it.desc}</small></span>
            <span class="sw-track" aria-hidden="true"></span>
          </button>`;
        }).join('')}
      </div>
      <div class="p-actions"><button class="primary" type="button" data-act="advance" ${can ? '' : 'disabled'}>${step.button}</button></div>`;
  } else if (step.type === 'taps') {
    body = `
      <h2>${step.title}</h2>
      <p class="sub">${step.intro}</p>
      <div class="tiles">
        ${step.items.map((it) => {
          const on = st.accepted.includes(it.id);
          return `<button class="tile ${on ? 'on' : ''}" type="button" data-act="toggle" data-field="accepted" data-item="${it.id}" aria-pressed="${on}">
            <span class="ic">${it.emoji}</span>
            <span class="tx">${it.label}<small>${it.desc}</small></span>
            <span class="st">${on ? '✓ ' + it.ok : '눌러서 확인'}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="p-actions"><button class="primary" type="button" data-act="advance" ${can ? '' : 'disabled'}>${step.button}</button></div>`;
  } else if (step.type === 'cards') {
    body = `
      <h2>${step.title}</h2>
      <p class="sub">${step.intro}</p>
      <div class="tiles">
        ${step.items.map((it) => {
          const on = st.accepted.includes(it.id);
          return `<button class="tile ${on ? 'on' : ''}" type="button" data-act="toggle" data-field="accepted" data-item="${it.id}" aria-pressed="${on}">
            <span class="ic">${it.emoji}</span>
            <span class="tx"><small style="color:${z.color};font-weight:800">${it.label}</small>${it.text}<small>${on ? '✓ ' + it.ok : '눌러서 ‘' + it.action + '’'}</small></span>
            <span class="st">${on ? '완료' : '처리'}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="p-actions"><button class="primary" type="button" data-act="advance" ${can ? '' : 'disabled'}>${step.button}</button></div>`;
  }

  return head + body;
}

function renderPanel() {
  const keep = el.panel.scrollTop;
  el.panel.innerHTML = activeZone ? missionHTML(activeZone) : overviewHTML();
  el.panel.scrollTop = keep;
  requestAnimationFrame(updatePanelShift);
}

/* =========================================================
   구역 선택 · 미션 동작
   ========================================================= */
function selectZone(id) {
  if (!ZONE_BY_ID[id]) return;
  if (!started) return;
  const changed = activeZone !== id;
  activeZone = id;
  hideHint();
  state.beginMission(id);
  if (changed) audio.focus();
  if (use3D && scene) { scene.focusZone(id); scene.setRing(id); }
  else if (fallback) fallback.setActive(id);

  const done = state.isDone(id);
  const st = state.missionState(id);
  if (done) {
    say(MENTOR.zoneDone[id]);
  } else if (changed) {
    const progressed = st && ((st.step || 0) > 0 || st.answered || st.checked.length || st.toggled.length || st.accepted.length);
    say(progressed ? '이어서 하고 있구나! 하던 곳부터 이어 가자.' : MENTOR.zoneStart[id]);
  }
  refreshPins();
  renderPanel();
}

function goOverview() {
  if (!started) return;
  activeZone = null;
  audio.back();
  if (use3D && scene) { scene.focusOverview(); scene.setRing(null); }
  else if (fallback) fallback.setActive(null);
  say(state.isAllDone() ? MENTOR.allDone : MENTOR.overview);
  refreshPins();
  renderPanel();
}

function retryChoice() {
  state.retryChoice(activeZone);
  audio.click();
  say('자, 다시 살펴보자! 힌트를 잘 읽어 봐.');
  renderPanel();
}

function advanceStep() {
  const id = activeZone;
  if (!id) return;
  const mission = MISSIONS[id];
  const st = state.ensureMission(id);
  const stepIdx = st.step || 0;
  if (!state.canAdvance(id)) { audio.wrong(); say(MENTOR.needMore); return; }
  const res = state.advance(id);
  if (!res.advanced) return;
  if (res.finished) {
    onMissionComplete(id, res.firstTime || state.isAllDone());
    return;
  }
  audio.click();
  const next = mission.steps[st.step];
  if (next) {
    if (next.type === 'confirm') say('내용을 잘 확인하고 접수 버튼을 눌러 줘!');
    else if (next.type === 'switches') say('수치 확인 완료! 이제 안전 수칙 스위치를 모두 켜 줘!');
    else if (next.type === 'cards') say('좋아! 이제 오늘의 시민 만족도 카드를 한 장씩 확인해서 처리하자.');
    else say('다음 단계야!');
  }
  renderPanel();
}

function onMissionComplete(id) {
  audio.success();
  if (use3D && scene) scene.celebrate(id);

  const newPhase = state.phaseIndex();
  if (use3D && scene) scene.setPhase(newPhase);
  else if (fallback) {
    fallback.setPhase(newPhase);
    fallback.setDone(ZONES.filter((z) => state.isDone(z.id)).map((z) => z.id));
  }
  const phaseChanged = newPhase !== lastPhase;

  refreshPins();
  renderTimebar();
  updateBookUI();
  renderPanel();

  say(MENTOR.zoneDone[id]);
  toast(`📚 사업 도감에 ‘${BOOK[id].title}’ 카드가 열렸어요!`, 3000);
  if (phaseChanged) {
    setTimeout(() => toast(`${PHASES[newPhase].icon} 시간이 ${PHASES[newPhase].label}(${PHASES[newPhase].time})으로 바뀌었어요!`, 2600), 1400);
  }
  lastPhase = newPhase;

  if (state.isAllDone()) {
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
      say(MENTOR.allDone);
      showResult();
    }, 1100);
  }
}

/* =========================================================
   결과(운영 리포트 · 수료 도장)
   ========================================================= */
function fmtElapsed(ms) {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60), s = total % 60;
  return m > 0 ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`;
}

function todayText() {
  try {
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());
  } catch (e) { return ''; }
}

function showResult() {
  const elapsed = fmtElapsed(state.elapsedMs());
  clearTimeout(toastTimer);
  el.toast.classList.remove('show');
  const reportRows = ZONES.map((z) => `
    <div class="rep-row"><i>${z.emoji}</i><div><b>${z.mission}</b><span>${MISSIONS[z.id].report || MISSIONS[z.id].doneText}</span></div></div>`).join('');
  const bookRows = ZONES.map((z) => {
    const b = BOOK[z.id];
    return `<div class="rep-row"><i>${b.emoji}</i><div><b>${b.title}</b><span>${b.points[0]}</span></div></div>`;
  }).join('');

  el.result.querySelector('.result-card').innerHTML = `
    <img class="mark" src="assets/sudc-logo.png" alt="수원도시공사 SUWON URBAN DEVELOPMENT CORPORATION">
    <span class="pill">오늘의 운영 리포트</span>
    <h2 id="resultTitle">장안구민회관 하루 운영을 마쳤어요!</h2>
    <p class="date">${todayText()} · 수원도시공사 장안구민회관</p>
    <div class="stamp" role="img" aria-label="수료 도장: 장안구민회관 하루 운영 체험 수료"><b>수료</b><span>장안구민회관</span><small>하루 운영 체험</small></div>
    <div class="stats">
      <div class="stat"><b>4/4</b><span>미션 완료</span></div>
      <div class="stat"><b>${state.bookCount()}/4</b><span>사업 도감</span></div>
      <div class="stat"><b>${elapsed}</b><span>체험 시간</span></div>
    </div>
    <div class="result-grid">
      <div class="rep">
        <h3>🕘 오늘의 운영 기록</h3>
        ${reportRows}
      </div>
      <div class="rep">
        <h3>📚 모은 사업 도감 카드</h3>
        ${bookRows}
      </div>
    </div>
    <div class="p-actions">
      <button class="primary" type="button" data-act="restart">다시 하기 🔄</button>
      <button class="ghost" type="button" data-act="close-result">더 둘러보기</button>
    </div>
    <p class="fine">시범판입니다. 프로그램·수치·안내 내용은 실제 운영과 다를 수 있는 체험용 예시이며, 진행 상황은 이 브라우저에만 저장됩니다.</p>`;

  el.result.classList.remove('hidden');
  el.result.scrollTop = 0;
  if (use3D && scene) scene.setAutoSpin(false);
  audio.stamp();
}

function closeResult() {
  el.result.classList.add('hidden');
}

function restart() {
  state.resetProgress();
  state.start();
  lastPhase = 0;
  activeZone = null;
  closeResult();
  if (use3D && scene) { scene.setPhase(0, true); scene.focusOverview(); scene.setRing(null); }
  else if (fallback) { fallback.setPhase(0); fallback.setActive(null); fallback.setDone([]); }
  refreshPins(); renderTimebar(); updateBookUI(); renderPanel();
  say('좋아, 처음부터 다시 시작해 보자! 오늘도 아침 9시야.', true);
}

el.result.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  if (btn.dataset.act === 'restart') { audio.click(); restart(); }
  else if (btn.dataset.act === 'close-result') { audio.back(); closeResult(); renderPanel(); say('구역을 한 번 더 눌러 보거나, 사업 도감을 열어 볼 수 있어!'); }
});

/* =========================================================
   패널 클릭 처리
   ========================================================= */
el.panel.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const id = activeZone;

  if (act === 'zone') { selectZone(btn.dataset.zone); return; }
  if (act === 'back') { goOverview(); return; }
  if (act === 'report') { showResult(); return; }
  if (!id) return;

  if (act === 'opt') {
    if (state.missionState(id) && state.missionState(id).answered) return;
    state.pick(id, btn.dataset.opt);
    const res = state.answerChoice(id);
    if (res.ok) audio.right(); else audio.wrong();
    say(res.fb || '');
    renderPanel();
    return;
  }
  if (act === 'retry') { retryChoice(); return; }
  if (act === 'advance') { advanceStep(); return; }
  if (act === 'toggle') {
    const field = btn.dataset.field, item = btn.dataset.item;
    state.toggle(id, field, item);
    const on = state.has(id, field, item);
    if (on) audio.toggleOn(); else audio.toggleOff();
    // 모두 채우면 안내
    if (on && state.canAdvance(id)) {
      const st = state.ensureMission(id);
      const mission = MISSIONS[id];
      const step = mission.steps[st.step || 0];
      if (step.type === 'checks') say('수치 세 가지 모두 적정 범위야! 아래 버튼을 눌러 다음 단계로 가자.');
      else if (step.type === 'switches') say('안전 수칙 스위치 완료! 아래 점검 완료 버튼을 눌러 줘.');
      else if (step.type === 'taps') say('세 곳 모두 이상 없음! 점검 결과를 제출해 줘.');
      else if (step.type === 'cards') say('시민 의견 세 장 모두 처리했어! 아래 버튼을 눌러 정리하자.');
      audio.right();
    } else if (on && field === 'checked') {
      const st = state.ensureMission(id);
      say(`좋아, ${st.checked.length}/3 확인했어. 나머지도 눌러 봐!`);
    }
    renderPanel();
    return;
  }
});

/* =========================================================
   핀 클릭
   ========================================================= */
el.pins.addEventListener('click', (e) => {
  const pin = e.target.closest('.pin');
  if (!pin) return;
  selectZone(pin.dataset.zone);
});

/* =========================================================
   시작 · 3D/2D 전환
   ========================================================= */
el.hint.addEventListener('click', hideHint);
function hideHint() { el.hint.classList.add('gone'); }

el.btnStart.addEventListener('click', () => {
  audio.unlock();
  state.start();
  started = true;
  el.start.classList.add('hidden');
  if (use3D && scene) scene.setAutoSpin(false);
  lastPhase = state.phaseIndex();
  refreshPins();
  renderTimebar();
  renderPanel();
  audio.focus();
  say(MENTOR.welcome, true);
  setTimeout(hideHint, 9000);
});

function switchToFallback(reason) {
  use3D = false;
  scene = null;
  el.canvas.classList.add('hidden');
  el.pins.classList.add('hidden');
  el.fallback.classList.remove('hidden');
  if (!fallback) {
    fallback = new FallbackMap(el.fallback, { onZonePick: (id) => selectZone(id) });
  }
  fallback.setDone(ZONES.filter((z) => state.isDone(z.id)).map((z) => z.id));
  fallback.setPhase(state.phaseIndex());
  if (reason) console.warn('[jangan-sim] 3D 대신 2D 지도로 표시합니다:', reason);
}

function init3D() {
  try {
    if (!isWebGLAvailable()) throw new Error('WebGL을 사용할 수 없음');
    scene = new Scene3D(el.canvas, {
      onZonePick: (id) => selectZone(id),
      onFrame: updatePins,
      onInteract: (type) => { if (type === 'down' || type === 'zoom') hideHint(); },
      onContextLost: () => { switchToFallback('WebGL 컨텍스트 손실'); renderPanel(); },
    });
    use3D = true;
  } catch (err) {
    switchToFallback(err && err.message ? err.message : err);
  }
}

/* =========================================================
   시작
   ========================================================= */
function init() {
  buildPins();
  updateSoundUI();
  init3D();

  if (use3D && scene) {
    scene.setPhase(state.phaseIndex(), true);
    scene.setAutoSpin(!state.isStarted());
  } else if (fallback) {
    fallback.setPhase(state.phaseIndex());
  }

  if (state.isStarted()) {
    started = true;
    el.start.classList.add('hidden');
    say('다시 만나서 반가워! 이어서 체험해 보자.', true);
  } else {
    started = false;
    say('안녕! 나는 장안구민회관 안내 도우미 장안이야. ‘체험 시작’을 누르면 함께 회관을 둘러보자!', true);
  }

  refreshPins();
  renderTimebar();
  updateBookUI();
  renderPanel();
  updatePanelShift();

  window.addEventListener('resize', () => { requestAnimationFrame(updatePanelShift); });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => requestAnimationFrame(updatePanelShift));
    ro.observe(el.panel);
    ro.observe(el.stage);
  }
  // 첫 프레임 뒤 핀 위치 한번 더
  requestAnimationFrame(() => { updatePins(); updatePanelShift(); });

  // 디버그·검증용 참조
  window.__jsim = { state, get scene() { return scene; }, get use3D() { return use3D; }, get activeZone() { return activeZone; } };
}

init();
