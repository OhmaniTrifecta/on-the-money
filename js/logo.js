// "On the Money" logo: a marquee price tag with light bulbs around it.
export function logoSVG({ animated = true, cls = '' } = {}) {
  // bulbs along the tag outline
  const bulbs = [];
  const add = (x, y, i) => bulbs.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" class="bulb b${i % 2}"/>`);
  let i = 0;
  for (let x = 92; x <= 368; x += 23) { add(x, 40, i++); }
  for (let y = 62; y <= 140; y += 26) { add(370, y, i++); }
  for (let x = 368; x >= 92; x -= 23) { add(x, 160, i++); }
  // diagonal edges toward the point
  for (let t = 0.2; t < 1; t += 0.27) {
    add(84 - t * 52, 40 + t * 60, i++);
  }
  for (let t = 0.2; t < 1; t += 0.27) {
    add(84 - t * 52, 160 - t * 60, i++);
  }
  return `<svg class="logo ${animated ? 'logo-animated' : ''} ${cls}" viewBox="0 0 400 200" role="img" aria-label="On the Money">
  <defs>
    <linearGradient id="tagFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff4d6d"/>
      <stop offset="1" stop-color="#c9184a"/>
    </linearGradient>
    <linearGradient id="goldEdge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff3b0"/>
      <stop offset="0.5" stop-color="#ffd23f"/>
      <stop offset="1" stop-color="#f4a100"/>
    </linearGradient>
    <linearGradient id="moneyText" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffbe6"/>
      <stop offset="0.55" stop-color="#ffe066"/>
      <stop offset="1" stop-color="#ffb703"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2.2" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g transform="rotate(-6 200 100)">
    
    <path d="M86 24 H372 a16 16 0 0 1 16 16 V160 a16 16 0 0 1 -16 16 H86 L18 100 Z" fill="#1a0b3d" transform="translate(5 7)" opacity=".55"/>
    <path d="M86 24 H372 a16 16 0 0 1 16 16 V160 a16 16 0 0 1 -16 16 H86 L18 100 Z" fill="url(#goldEdge)"/>
    <path d="M90 32 H368 a10 10 0 0 1 10 10 V158 a10 10 0 0 1 -10 10 H90 L30 100 Z" fill="url(#tagFill)"/>
    <circle cx="56" cy="100" r="10" fill="#1a0b3d" stroke="url(#goldEdge)" stroke-width="4"/>
    <path d="M50 104 C 34 118, 10 112, 4 136 S 14 168, 2 182" class="tag-string"/>
    <g filter="url(#glow)">${bulbs.join('')}</g>
    <text x="232" y="83" text-anchor="middle" class="logo-small">ON THE</text>
    <text x="232" y="141" text-anchor="middle" class="logo-big-shadow">MONEY</text>
    <text x="232" y="138" text-anchor="middle" class="logo-big">MONEY</text>
    <g class="sparkle"><path d="M378 18 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z" fill="#fff3b0"/></g>
  </g>
</svg>`;
}
