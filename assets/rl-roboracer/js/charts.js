// Small hand-written SVG charts plus one shared tooltip. Data comes from the data-* JSON
// on each .chart element, or from the page's recorded result files.
const VER = "#2350a5", HAM = "#d9772b", INK = "#18212c", GRID = "#e2e6ec";

function tooltip() {
  let tip = document.getElementById("tip");
  if (!tip) { tip = document.createElement("div"); tip.id = "tip"; document.body.appendChild(tip); }
  document.addEventListener("pointermove", e => {
    const t = e.target.closest && e.target.closest("[data-tip]");
    tip.style.opacity = t ? 1 : 0;
    if (!t) return;
    tip.textContent = t.dataset.tip;
    const w = tip.offsetWidth;
    tip.style.left = Math.min(e.clientX + 12, innerWidth - w - 8) + "px";
    tip.style.top = e.clientY - 34 + "px";
  });
}

const esc = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// Grouped vertical bars: {groups: [...], series: [{name, color, values}], unit}
function bars(el, d) {
  const W = 620, H = 270, L = 34, R = 8, T = 10, B = 28;
  const max = Math.ceil(Math.max(...d.series.flatMap(s => s.values)));
  const y = v => T + (H - T - B) * (1 - v / max);
  const gw = (W - L - R) / d.groups.length, bw = 22, gap = 2;
  let o = "";
  for (let v = 0; v <= max; v += max > 5 ? 2 : 1)
    o += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  d.groups.forEach((g, i) => {
    const cx = L + gw * (i + .5), n = d.series.length, x0 = cx - (n * bw + (n - 1) * gap) / 2;
    d.series.forEach((s, j) => {
      const v = s.values[i], x = x0 + j * (bw + gap), top = y(v), base = y(0);
      o += `<g data-tip="${esc(`${g}, ${s.name}: ${v.toFixed(2)} ${d.unit}`)}"><rect x="${x - 1}" y="${T}" width="${bw + 2}" height="${base - T}" fill="transparent"/>` +
           `<path d="M${x} ${base}V${top + 4}Q${x} ${top} ${x + 4} ${top}H${x + bw - 4}Q${x + bw} ${top} ${x + bw} ${top + 4}V${base}Z" fill="${s.color}"/></g>` +
           `<text x="${x + bw / 2}" y="${top - 5}" text-anchor="middle">${v.toFixed(2)}</text>`;
    });
    o += `<text x="${cx}" y="${H - 8}" text-anchor="middle" style="fill:${INK};font-size:13px">${g}</text>`;
  });
  el.innerHTML = legend(d.series) + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(d.label)}">${o}</svg>`;
}

const legend = series => series.length < 2 ? "" :
  `<div class="legend">${series.map(s => `<span><i class="key" style="background:${s.color}"></i>${s.name}</span>`).join("")}</div>`;

// Horizontal dots on a shared scale: {rows: [{label, value}], min, max, ref, refLabel}
function dots(el, d) {
  const W = 620, rowH = 34, L = 200, R = 40, T = 24;
  const H = T + rowH * d.rows.length + 8;
  const x = v => L + (W - L - R) * (v - d.min) / (d.max - d.min);
  let o = "";
  for (let v = d.min; v <= d.max + 1e-9; v += d.step)
    o += `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - 8}" stroke="${GRID}"/><text x="${x(v)}" y="${T - 11}" text-anchor="middle">${v.toFixed(1)}</text>`;
  o += `<line x1="${x(d.ref)}" x2="${x(d.ref)}" y1="${T - 6}" y2="${H - 8}" stroke="${INK}" stroke-dasharray="3 3"/>`;
  d.rows.forEach((r, i) => {
    const cy = T + rowH * (i + .5);
    o += `<g data-tip="${esc(`${r.label}: ${r.value.toFixed(3)} times the greedy guard count`)}"><rect x="0" y="${cy - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>` +
         `<text x="${L - 12}" y="${cy + 4}" text-anchor="end" style="fill:${INK};font-size:13px">${r.label}</text>` +
         `<line x1="${x(d.ref)}" x2="${x(r.value)}" y1="${cy}" y2="${cy}" stroke="${VER}" stroke-width="2"/>` +
         `<circle cx="${x(r.value)}" cy="${cy}" r="6" fill="${VER}" stroke="#fff" stroke-width="2"/>` +
         `<text x="${x(r.value) + 11}" y="${cy + 4}">${r.value.toFixed(3)}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(d.label)}">${o}</svg>`;
}

// Dumbbell of VER and HAM lap times for circuits raced at the same speed limit.
function laps(el, rows, cars = [{ key: "VER", name: "Verstappen style", color: VER }, { key: "HAM", name: "Hamilton style", color: HAM }], step = 20, label = "Lap time by circuit for both driver styles") {
  const [A, Bc] = cars;
  const W = 620, rowH = 22, L = 112, R = 16, T = 26;
  const H = T + rowH * rows.length + 8;
  const vals = rows.flatMap(r => [r[A.key + "_lap"], r[Bc.key + "_lap"]]);
  const min = Math.floor(Math.min(...vals) / step) * step, max = Math.ceil(Math.max(...vals) / step) * step;
  const x = v => L + (W - L - R) * (v - min) / (max - min);
  let o = "";
  for (let v = min; v <= max; v += step)
    o += `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - 8}" stroke="${GRID}"/><text x="${x(v)}" y="${T - 11}" text-anchor="middle">${v} s</text>`;
  rows.forEach((r, i) => {
    const cy = T + rowH * (i + .5), a = r[A.key + "_lap"], b = r[Bc.key + "_lap"];
    o += `<g data-tip="${esc(`${r.track}: ${A.name} ${a.toFixed(2)} s, ${Bc.name} ${b.toFixed(2)} s`)}"><rect x="0" y="${cy - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>` +
         `<text x="${L - 10}" y="${cy + 4}" text-anchor="end" style="fill:${INK}">${r.track}</text>` +
         `<line x1="${x(a)}" x2="${x(b)}" y1="${cy}" y2="${cy}" stroke="#c6cdd6" stroke-width="2"/>` +
         `<circle cx="${x(b)}" cy="${cy}" r="5" fill="${Bc.color}" stroke="#fff" stroke-width="1.5"/>` +
         `<circle cx="${x(a)}" cy="${cy}" r="5" fill="${A.color}" stroke="#fff" stroke-width="1.5"/></g>`;
  });
  el.innerHTML = legend(cars) + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${o}</svg>`;
}

window.Charts = { bars, dots, laps, tooltip };
tooltip();
