/* =========================================================
   WebGL을 쓸 수 없거나 3D가 멈췄을 때: 2D/SVG 인터랙티브 구역 지도
   — 같은 4개 구역·미션을 그대로 체험할 수 있게 합니다.
   ========================================================= */
import { ZONES } from '../sim/content.js';

const ZC = Object.fromEntries(ZONES.map((z) => [z.id, z]));
const PILL_TXT = { lobby: '로비·안내', pool: '수영장·체육관', safety: '문화강좌·안전', plaza: '광장·주차장' };
const PILL = { // [circle x, circle y, text width]
  safety: [116, 68, 108],
  lobby:  [286, 68, 82],
  pool:   [440, 76, 112],
  plaza:  [72, 362, 98],
};
const BOX = {
  safety: [[96, 116, 152, 196]],
  lobby:  [[246, 118, 162, 246]],
  pool:   [[414, 100, 350, 216]],
  plaza:  [[44, 342, 392, 146], [450, 382, 292, 94]],
};

function zoneGroup(id) {
  const z = ZC[id];
  const [cx, cy, tw] = PILL[id];
  const px = cx - 28, pw = 28 + 8 + tw + 14;
  const boxes = BOX[id].map(([x, y, w, h]) =>
    `<rect class="fz-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="rgba(255,255,255,0.01)" stroke="rgba(11,44,94,0.28)" stroke-width="2" stroke-dasharray="8 6"/>`).join('');
  return `
  <g class="fz" data-zone="${id}" tabindex="0" role="button" aria-label="${z.name} 체험하기">
    ${boxes}
    <g class="fz-pill">
      <rect x="${px}" y="${cy - 17}" width="${pw}" height="34" rx="17" fill="#ffffff" stroke="${z.color}" stroke-width="2.5"/>
      <circle class="fz-badge" cx="${cx}" cy="${cy}" r="13.5" fill="${z.color}"/>
      <text class="fz-num" x="${cx}" y="${cy + 5.5}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${z.num}</text>
      <text x="${cx + 21}" y="${cy + 6}" font-size="16.5" font-weight="800" fill="#0b2c5e">${PILL_TXT[id]}</text>
    </g>
  </g>`;
}

export class FallbackMap {
  constructor(container, opts = {}) {
    this.el = container;
    this.onZonePick = opts.onZonePick || (() => {});
    this.el.innerHTML = this.svg();
    this.el.querySelectorAll('.fz').forEach((g) => {
      const pick = () => this.onZonePick(g.dataset.zone);
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
  }

  svg() {
    return `
<svg viewBox="0 0 800 520" role="img" aria-label="장안구민회관 구역 지도. 구역을 눌러 체험을 시작하세요.">
  <defs>
    <linearGradient id="fbPool" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#5cc6f2"/><stop offset="1" stop-color="#1f8ed6"/>
    </linearGradient>
  </defs>
  <!-- 잔디 -->
  <rect x="18" y="18" width="764" height="484" rx="30" fill="#c9e6ac" stroke="#a9d08a" stroke-width="6"/>
  <!-- 광장 -->
  <rect x="40" y="340" width="716" height="148" rx="18" fill="#e6e0d3" stroke="#cfc7b6" stroke-width="3"/>
  <!-- 도로 -->
  <rect x="40" y="296" width="716" height="36" rx="4" fill="#8e97a2"/>
  <line x1="48" y1="314" x2="748" y2="314" stroke="#ffd35a" stroke-width="4" stroke-dasharray="22 16"/>
  <!-- 본관 -->
  <rect x="86" y="102" width="328" height="214" rx="14" fill="#f7f1e5" stroke="#2a6cb5" stroke-width="5"/>
  <rect x="76" y="86" width="348" height="36" rx="10" fill="#2a6cb5"/>
  <text x="250" y="112" text-anchor="middle" font-size="21" font-weight="800" fill="#ffffff">장안구민회관</text>
  <rect x="108" y="136" width="282" height="50" rx="6" fill="#ffd58c" stroke="#ffffff" stroke-width="5"/>
  <g stroke="#ffffff" stroke-width="3"><line x1="164" y1="136" x2="164" y2="186"/><line x1="220" y1="136" x2="220" y2="186"/><line x1="276" y1="136" x2="276" y2="186"/><line x1="332" y1="136" x2="332" y2="186"/></g>
  <rect x="250" y="204" width="134" height="70" rx="6" fill="#9bd8f5" stroke="#ffffff" stroke-width="5"/>
  <rect x="106" y="204" width="46" height="30" rx="5" fill="#12a150"/>
  <text x="129" y="225" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">비상구</text>
  <rect x="160" y="204" width="42" height="40" rx="6" fill="#f2c522"/>
  <text x="181" y="229" text-anchor="middle" font-size="13" font-weight="800" fill="#7a5b00">AED</text>
  <circle cx="228" cy="238" r="14" fill="#d93a3a"/>
  <text x="228" y="243" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">🧯</text>
  <!-- 캐노피·안내데스크 -->
  <rect x="252" y="280" width="128" height="26" rx="6" fill="#2a6cb5"/>
  <rect x="292" y="318" width="56" height="20" rx="4" fill="#ffffff" stroke="#2a6cb5" stroke-width="3"/>
  <text x="320" y="333" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0b2c5e">안내</text>
  <!-- 수영장 -->
  <rect x="418" y="102" width="204" height="214" rx="14" fill="#e4ebf0" stroke="#2a6cb5" stroke-width="5"/>
  <rect x="438" y="138" width="164" height="146" rx="12" fill="url(#fbPool)"/>
  <path d="M446 170 q 20 -10 40 0 t 40 0 t 40 0 t 40 0" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".7">
    <animate attributeName="d" dur="3s" repeatCount="indefinite"
      values="M446 170 q 20 -10 40 0 t 40 0 t 40 0 t 40 0;M446 174 q 20 10 40 0 t 40 0 t 40 0 t 40 0;M446 170 q 20 -10 40 0 t 40 0 t 40 0 t 40 0"/>
  </path>
  <path d="M446 212 q 20 -10 40 0 t 40 0 t 40 0 t 40 0" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".55">
    <animate attributeName="d" dur="3.6s" repeatCount="indefinite"
      values="M446 212 q 20 -10 40 0 t 40 0 t 40 0 t 40 0;M446 216 q 20 10 40 0 t 40 0 t 40 0 t 40 0;M446 212 q 20 -10 40 0 t 40 0 t 40 0 t 40 0"/>
  </path>
  <text x="520" y="268" text-anchor="middle" font-size="19" font-weight="800" fill="#0a6fa3" stroke="#ffffff" stroke-width="5" paint-order="stroke">수영장</text>
  <!-- 생활체육관 -->
  <rect x="634" y="102" width="130" height="214" rx="14" fill="#d99a5b" stroke="#2a6cb5" stroke-width="5"/>
  <circle cx="699" cy="232" r="30" fill="none" stroke="#ffffff" stroke-width="4"/>
  <line x1="648" y1="232" x2="750" y2="232" stroke="#ffffff" stroke-width="4"/>
  <circle cx="699" cy="170" r="15" fill="none" stroke="#f26a2e" stroke-width="5"/>
  <text x="699" y="130" text-anchor="middle" font-size="16" font-weight="800" fill="#ffffff" stroke="#6b4112" stroke-width="4" paint-order="stroke">생활체육관</text>
  <!-- 분수 화단 -->
  <circle cx="92" cy="448" r="34" fill="#d9d3c7"/>
  <circle cx="92" cy="448" r="24" fill="#5cbfee"/>
  <circle cx="92" cy="448" r="8" fill="#e9edf2"/>
  <!-- 주차장 -->
  <rect x="452" y="386" width="288" height="88" rx="12" fill="#9aa4b0"/>
  <g stroke="#f4f7fa" stroke-width="4">
    <line x1="492" y1="394" x2="492" y2="466"/><line x1="536" y1="394" x2="536" y2="466"/><line x1="580" y1="394" x2="580" y2="466"/>
    <line x1="624" y1="394" x2="624" y2="466"/><line x1="668" y1="394" x2="668" y2="466"/><line x1="712" y1="394" x2="712" y2="466"/>
  </g>
  <g>
    <rect x="500" y="410" width="28" height="50" rx="7" fill="#ff6b5e"/>
    <rect x="544" y="410" width="28" height="50" rx="7" fill="#ffffff"/>
    <rect x="632" y="410" width="28" height="50" rx="7" fill="#4d96ff"/>
    <rect x="676" y="410" width="28" height="50" rx="7" fill="#ffb703"/>
  </g>
  <!-- 나무 -->
  <g>
    <circle cx="476" cy="458" r="15" fill="#4fae62"/><circle cx="752" cy="452" r="15" fill="#57b96b"/><circle cx="286" cy="470" r="14" fill="#4fae62"/>
  </g>
  ${zoneGroup('safety')}
  ${zoneGroup('lobby')}
  ${zoneGroup('pool')}
  ${zoneGroup('plaza')}
</svg>`;
  }

  setDone(ids) {
    const set = new Set(ids);
    this.el.querySelectorAll('.fz').forEach((g) => {
      const id = g.dataset.zone;
      const done = set.has(id);
      g.classList.toggle('done', done);
      const num = g.querySelector('.fz-num');
      if (num) num.textContent = done ? '✓' : (ZC[id] ? ZC[id].num : '');
      const badge = g.querySelector('.fz-badge');
      if (badge) badge.setAttribute('fill', done ? '#12a170' : ZC[id].color);
    });
  }

  setPhase(idx) {
    this.el.classList.remove('p0', 'p1', 'p2', 'p3');
    this.el.classList.add('p' + idx);
  }

  setActive(id) {
    this.el.querySelectorAll('.fz').forEach((g) => {
      const on = g.dataset.zone === id;
      g.querySelectorAll('.fz-box').forEach((b) => {
        b.setAttribute('stroke', on ? '#0b6bd6' : 'rgba(11,44,94,0.28)');
        b.setAttribute('stroke-width', on ? '5' : '2');
        b.setAttribute('fill', on ? 'rgba(11,107,214,0.08)' : 'rgba(255,255,255,0.01)');
      });
    });
  }
}
