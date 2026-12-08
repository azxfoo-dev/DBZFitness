// Small SVG line charts. No libraries: a scale, gridlines, a line, and optional
// numbered markers (form unlocks), dots, PR ticks and a tap crosshair.

const DAY = 86400000;
const trimZeros = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
const attr = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function short(n) {
  if (n >= 1e6) return trimZeros((n / 1e6).toFixed(n >= 1e7 ? 0 : 2)) + 'M';
  if (n >= 1e4) return Math.round(n / 1e3) + 'k';
  if (n >= 1e3) return trimZeros((n / 1e3).toFixed(1)) + 'k';
  return trimZeros((Math.round(n * 10) / 10).toString());
}

export function niceScale(min, max, count = 4) {
  if (max - min < 1e-9) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi, ticks };
}

export function dateLabel(day, span, long = false) {
  const d = new Date(day * DAY);
  if (long) return d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return d.toLocaleDateString('en-AU', span > 330 ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * o.pts [{x: epoch day, y}], o.markers [{key, n, x, y, color, sel}], o.dots [{x, y, color}],
 * o.prDays [epoch day], o.sel {x, y}, o.baseline (dashed line), o.step (stepped line), o.yMin
 */
export function lineChart(o) {
  const { pts, W = 360, H = 220, ml = 46, mr = 14, mt = 16, mb = 26, id = 'c', yFmt = short,
    yMin = 0, baseline = null, markers = [], dots = [], prDays = [], sel = null, step = false, label = 'Chart' } = o;
  const x0 = pts[0].x;
  let x1 = pts[pts.length - 1].x;
  if (x1 === x0) x1 += 1;
  const ys = pts.map((p) => p.y);
  if (baseline !== null) ys.push(baseline);
  const sc = niceScale(yMin, Math.max(...ys) * 1.04 + 1e-9);
  const pw = W - ml - mr, ph = H - mt - mb;
  const X = (x) => ml + ((x - x0) / (x1 - x0)) * pw;
  const Y = (y) => mt + ph - ((y - sc.lo) / (sc.hi - sc.lo)) * ph;
  const base = mt + ph;
  const span = x1 - x0;

  // thin out very long series
  const stride = Math.max(1, Math.ceil(pts.length / 240));
  const draw = pts.filter((_, i) => i % stride === 0 || i === pts.length - 1);
  let line = '';
  draw.forEach((p, i) => {
    if (i === 0) line = `M${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`;
    else if (step) line += `H${X(p.x).toFixed(1)}V${Y(p.y).toFixed(1)}`;
    else line += `L${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`;
  });
  const area = `${line}L${X(draw[draw.length - 1].x).toFixed(1)},${base}L${X(draw[0].x).toFixed(1)},${base}Z`;

  const grid = sc.ticks.map((t) => `<line class="gl" x1="${ml}" x2="${W - mr}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/>` +
    `<text x="${ml - 6}" y="${(Y(t) + 3.5).toFixed(1)}" text-anchor="end">${yFmt(t)}</text>`).join('');
  const xt = [0, 1, 2, 3, 4].map((i) => {
    const x = x0 + (span * i) / 4;
    const anchor = i === 0 ? 'start' : i === 4 ? 'end' : 'middle';
    return `<text x="${X(x).toFixed(1)}" y="${H - 7}" text-anchor="${anchor}">${dateLabel(Math.round(x), span)}</text>`;
  }).join('');

  const base0 = baseline === null ? '' :
    `<line class="bl" x1="${ml}" x2="${W - mr}" y1="${Y(baseline).toFixed(1)}" y2="${Y(baseline).toFixed(1)}"/>` +
    `<text class="bt" x="${W - mr}" y="${(Y(baseline) - 4).toFixed(1)}" text-anchor="end">start</text>`;
  const prs = prDays.filter((d) => d >= x0 && d <= x1).map((d) => `<path class="prt" d="M${X(d).toFixed(1)},${base - 1}l-3,-5h6z"/>`).join('');
  const dts = dots.map((d) => `<circle cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="3.4" fill="${attr(d.color || 'var(--gold)')}" stroke="var(--bg)" stroke-width="1"/>`).join('');
  const mks = markers.map((m) => {
    const x = X(m.x).toFixed(1), y = Y(m.y).toFixed(1);
    return `<g class="mk ${m.sel ? 'sel' : ''}" data-ms="${attr(m.key)}">
      <line x1="${x}" x2="${x}" y1="${y}" y2="${base}" stroke="${attr(m.color)}" stroke-dasharray="2 3" opacity=".6"/>
      <circle cx="${x}" cy="${y}" r="13" fill="transparent"/>
      <circle cx="${x}" cy="${y}" r="7.5" fill="${attr(m.color)}" stroke="var(--bg)" stroke-width="1.5"/>
      <text x="${x}" y="${(+y + 3.2).toFixed(1)}" text-anchor="middle" class="mn">${m.n}</text></g>`;
  }).join('');
  const cross = sel ? `<line class="xh" x1="${X(sel.x).toFixed(1)}" x2="${X(sel.x).toFixed(1)}" y1="${mt}" y2="${base}"/>` +
    `<circle cx="${X(sel.x).toFixed(1)}" cy="${Y(sel.y).toFixed(1)}" r="4" fill="var(--aura)" stroke="var(--bg)" stroke-width="1.5"/>` : '';

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${attr(label)}"
      data-x0="${x0}" data-x1="${x1}" data-ml="${ml}" data-pw="${pw}" data-w="${W}">
    <defs><linearGradient id="${id}-a" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--aura)" stop-opacity=".32"/><stop offset="1" stop-color="var(--aura)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${xt}${base0}
    <path d="${area}" fill="url(#${id}-a)"/>
    <path d="${line}" fill="none" stroke="var(--aura)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <rect class="hit" x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="transparent" data-chart="${id}"/>
    ${prs}${cross}${dts}${mks}
  </svg>`;
}
