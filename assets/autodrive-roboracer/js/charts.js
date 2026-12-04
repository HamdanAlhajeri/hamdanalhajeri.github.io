// Small hand-written SVG charts for the AutoDRIVE RoboRacer post, plus one shared tooltip.
// All numbers come from the project's recorded runs; see the captions on the page.
const BLUE = "#2350a5", ORANGE = "#d9772b", INK = "#18212c", GRID = "#e2e6ec", GREEN = "#2a7a3b", RED = "#b3261e", GREY = "#9aa4b1";
const esc = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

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

const legend = items => `<div class="legend">${items.map(s =>
  `<span><i class="key" style="background:${s.color}${s.dash ? ";border-radius:0;height:.18em;vertical-align:middle" : ""}"></i>${s.name}</span>`).join("")}</div>`;

// Planned and driven speed against distance along the racing line. Returns a function that
// moves a cursor to distance s, so the lap replay can drive it.
function speedProfile(el, p, length) {
  const W = 620, H = 250, L = 38, R = 10, T = 12, B = 34, vmax = 6.5;
  const x = s => L + (W - L - R) * s / length, y = v => T + (H - T - B) * (1 - v / vmax);
  let o = "";
  for (let v = 0; v <= vmax; v += 1)
    o += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  for (let s = 0; s <= length; s += 5)
    o += `<text x="${x(s)}" y="${H - 16}" text-anchor="middle">${s}</text>`;
  o += `<text x="${(L + W - R) / 2}" y="${H - 2}" text-anchor="middle">distance along the lap (m)</text>`;
  o += `<text x="10" y="${T + 4}" transform="rotate(-90 10 ${T + 4})" text-anchor="end">m/s</text>`;
  const plan = p.s.map((s, i) => `${i ? "L" : "M"}${x(s).toFixed(1)} ${y(p.planned[i]).toFixed(1)}`).join("");
  const drv = p.driven.map(([s, v], i) => `${i ? "L" : "M"}${x(s).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  o += `<path d="${plan}" fill="none" stroke="${BLUE}" stroke-width="2" stroke-dasharray="5 4"/>`;
  o += `<path d="${drv}" fill="none" stroke="${INK}" stroke-width="2"/>`;
  // Hover targets every metre.
  for (let s = 0; s < length; s += 1) {
    const i = p.s.findIndex(v => v >= s), d = p.driven.reduce((b, q) => Math.abs(q[0] - s) < Math.abs(b[0] - s) ? q : b);
    o += `<rect x="${x(s)}" y="${T}" width="${x(1) - x(0)}" height="${H - T - B}" fill="transparent" data-tip="${esc(`${s} m: planned ${p.planned[i].toFixed(2)} m/s, driven ${d[1].toFixed(2)} m/s`)}"/>`;
  }
  o += `<g id="sp-cursor" style="display:none"><line y1="${T}" y2="${H - B}" stroke="${ORANGE}" stroke-width="1.5"/><circle r="4.5" fill="${ORANGE}" stroke="#fff" stroke-width="1.5"/></g>`;
  el.innerHTML = legend([{ name: "Planned speed", color: BLUE, dash: 1 }, { name: "Driven by the car", color: INK, dash: 1 }]) +
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Planned and driven speed along the practice-track lap">${o}</svg>`;
  const cur = el.querySelector("#sp-cursor"), line = cur.querySelector("line"), dot = cur.querySelector("circle");
  return (s, v) => {
    cur.style.display = "";
    line.setAttribute("x1", x(s)); line.setAttribute("x2", x(s));
    dot.setAttribute("cx", x(s)); dot.setAttribute("cy", y(Math.min(v, vmax)));
  };
}

// Rolling lap time for every practice-track run, one row each, coloured by phase.
function progression(el, rows, phases) {
  const W = 620, rowH = 21, L = 150, R = 54, T = 24, max = 16;
  const H = T + rowH * rows.length + 6;
  const x = v => L + (W - L - R) * v / max;
  let o = "";
  for (let v = 0; v <= max; v += 2)
    o += `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - 4}" stroke="${GRID}"/><text x="${x(v)}" y="${T - 11}" text-anchor="middle">${v} s</text>`;
  rows.forEach((r, i) => {
    const cy = T + rowH * (i + .5), c = phases[r.phase].color;
    o += `<g data-tip="${esc(`Run ${r.n}, ${r.run}: ${r.change}. Rolling lap ${r.lap.toFixed(2)} s, peak ${r.peak.toFixed(2)} m/s`)}">` +
         `<rect x="0" y="${cy - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>` +
         `<text x="${L - 10}" y="${cy + 4}" text-anchor="end" style="fill:${INK};${r.best ? "font-weight:700" : ""}">${r.n}. ${esc(r.short)}</text>` +
         `<rect x="${x(0)}" y="${cy - 6}" width="${x(r.lap) - x(0)}" height="12" rx="2" fill="${c}" opacity="${r.kept === false ? .35 : 1}"/>` +
         `<text x="${x(r.lap) + 6}" y="${cy + 4}" style="${r.best ? "font-weight:700;fill:" + INK : ""}">${r.lap.toFixed(2)}</text></g>`;
  });
  el.innerHTML = legend(Object.values(phases)) +
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Rolling lap time for each practice-track run">${o}</svg>`;
}

// Top speed for each IROS 2026 track run, coloured by whether localization held.
function speedRuns(el, rows) {
  const W = 620, rowH = 30, L = 210, R = 70, T = 24, max = 10;
  const H = T + rowH * rows.length + 6;
  const x = v => L + (W - L - R) * v / max;
  let o = "";
  for (let v = 0; v <= max; v += 2)
    o += `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - 4}" stroke="${GRID}"/><text x="${x(v)}" y="${T - 11}" text-anchor="middle">${v} m/s</text>`;
  rows.forEach((r, i) => {
    const cy = T + rowH * (i + .5), c = r.lost ? RED : (r.odom === "fusion" ? GREEN : GREY);
    o += `<g data-tip="${esc(`${r.label}: top ${r.top.toFixed(2)} m/s, ${r.laps}, localization lost ${r.lost} times`)}">` +
         `<rect x="0" y="${cy - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>` +
         `<text x="${L - 10}" y="${cy + 4}" text-anchor="end" style="fill:${INK}">${esc(r.label)}</text>` +
         `<line x1="${x(0)}" x2="${x(r.top)}" y1="${cy}" y2="${cy}" stroke="${c}" stroke-width="2"/>` +
         `<circle cx="${x(r.top)}" cy="${cy}" r="6" fill="${c}" stroke="#fff" stroke-width="2"/>` +
         `<text x="${x(r.top) + 11}" y="${cy + 4}">${r.top.toFixed(2)}${r.lost ? `, lost ×${r.lost}` : ""}</text></g>`;
  });
  el.innerHTML = legend([{ name: "Wheel odometry, held", color: GREY }, { name: "Localization lost", color: RED }, { name: "IMU-fused odometry, held", color: GREEN }]) +
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Top speed on the IROS 2026 track by run">${o}</svg>`;
}

window.Charts = { speedProfile, progression, speedRuns };
tooltip();
