// Replays two recorded simulator laps on the AutoDRIVE practice track. Nothing is simulated
// here: the file holds each car's logged position and speed at 10 Hz, plus the track edges
// and the planned racing line, and this only draws them.
(() => {
  const root = document.getElementById("replay");
  if (!root) return;
  const CARS = [["FTG", "#d9772b"], ["PLAN", "#2350a5"]];
  const main = root.querySelector("canvas.main"), close = root.querySelector("canvas.close");
  const playBtn = document.getElementById("rp-play"), lineBox = document.getElementById("rp-line");
  const out = id => document.getElementById(id);

  let data = null, box = null, lineS = null, t = 0, last = 0, speed = 1, playing = false, visible = false;

  const resize = c => {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
  };

  function bounds(d) {
    const pts = d.left.concat(d.right), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }

  function poseAt(car, time) {
    const i = Math.min(time / data.dt, car.x.length - 1), a = Math.floor(i), b = Math.min(a + 1, car.x.length - 1), f = i - a;
    return { x: car.x[a] + (car.x[b] - car.x[a]) * f, y: car.y[a] + (car.y[b] - car.y[a]) * f,
             v: car.v[a] + (car.v[b] - car.v[a]) * f, i: Math.round(i),
             h: Math.atan2(car.y[b] - car.y[a] || car.y[a] - car.y[Math.max(a - 1, 0)], car.x[b] - car.x[a] || car.x[a] - car.x[Math.max(a - 1, 0)]) };
  }

  // Distance along the planned line closest to a point, for the speed chart's cursor.
  function sAt(x, y) {
    let best = 0, bd = Infinity;
    data.line.forEach((p, k) => { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = k; } });
    return lineS[best];
  }

  function draw(c, toPx, unit, r, trail) {
    const g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    const path = pts => pts.forEach((p, i) => { const [x, y] = toPx(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    // Road: the area between the two edges.
    g.beginPath(); path(data.left); g.closePath(); path(data.right); g.closePath();
    g.fillStyle = "#e9edf2"; g.fill("evenodd");
    g.strokeStyle = "#8a95a3"; g.lineWidth = Math.max(1, unit * 0.03);
    g.beginPath(); path(data.left); g.closePath(); g.stroke();
    g.beginPath(); path(data.right); g.closePath(); g.stroke();

    if (lineBox.checked) {
      g.beginPath(); path(data.line); g.closePath();
      g.setLineDash([unit * 0.12, unit * 0.12]); g.strokeStyle = "#2350a5"; g.globalAlpha = .45; g.lineWidth = Math.max(1, unit * 0.025);
      g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }

    // Start line across the road at the first planned point.
    const [sx, sy] = toPx(data.line[0][0], data.line[0][1]);
    g.fillStyle = "#18212c"; g.fillRect(sx - 2, sy - 2, 4, 4);

    for (const [name, color] of CARS) {
      const car = data.cars[name], p = poseAt(car, t);
      g.strokeStyle = color; g.globalAlpha = .6; g.lineWidth = Math.max(2, unit * 0.04); g.lineCap = "round"; g.beginPath();
      const from = Math.max(0, p.i - trail);
      for (let i = from; i <= p.i; i++) { const [x, y] = toPx(car.x[i], car.y[i]); i === from ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke(); g.globalAlpha = 1;
      // Car as a small arrow pointing along its heading.
      const [x, y] = toPx(p.x, p.y), [hx, hy] = toPx(p.x + Math.cos(p.h), p.y + Math.sin(p.h)), a = Math.atan2(hy - y, hx - x);
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath(); g.moveTo(r * 1.5, 0); g.lineTo(-r, r); g.lineTo(-r * .5, 0); g.lineTo(-r, -r); g.closePath();
      g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1, r * .25); g.strokeStyle = "#fff"; g.stroke();
      g.restore();
    }
  }

  function render() {
    if (!data) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    const pad = 14 * d, w = main.width, h = main.height;
    // The track is taller than wide, so turn it on its side for the wide canvas.
    const s = Math.min((w - 2 * pad) / (box.y1 - box.y0), (h - 2 * pad) / (box.x1 - box.x0));
    const ox = (w - s * (box.y1 - box.y0)) / 2, oy = (h - s * (box.x1 - box.x0)) / 2;
    draw(main, (x, y) => [ox + (y - box.y0) * s, oy + (x - box.x0) * s], s, 6 * d, 30);

    // Close-up follows the midpoint of the two cars, at least 6 m across.
    const poses = CARS.map(([n]) => poseAt(data.cars[n], t));
    const xs = poses.map(p => p.x), ys = poses.map(p => p.y);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const spread = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const cw = close.width, ch = close.height, cs = cw / Math.max(6, spread * 1.4);
    draw(close, (x, y) => [cw / 2 + (y - my) * cs, ch / 2 + (x - mx) * cs], cs, 8 * d, 20);

    out("rp-time").textContent = t.toFixed(1) + " s";
    CARS.forEach(([n], k) => {
      const car = data.cars[n], done = t >= (car.x.length - 1) * data.dt;
      out(`rp-${n}`).textContent = done ? `lap done, ${car.counter_lap.toFixed(2)} s` : poses[k].v.toFixed(2) + " m/s";
    });
    window.dispatchEvent(new CustomEvent("replay-tick", { detail: { s: sAt(poses[1].x, poses[1].y), v: poses[1].v } }));
  }

  function tick(now) {
    if (playing && visible && data) {
      t += Math.min((now - last) / 1000, .1) * speed;
      const end = Math.max(...CARS.map(([n]) => (data.cars[n].x.length - 1) * data.dt));
      if (t > end + 1.5) t = 0;
      render();
    }
    last = now;
    requestAnimationFrame(tick);
  }

  function setPlaying(v) { playing = v; playBtn.textContent = v ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", v); }
  function sizeAll() { resize(main); resize(close); render(); }

  (async () => {
    data = await (await fetch(root.dataset.src)).json();
    box = bounds(data);
    lineS = [0];
    for (let k = 1; k < data.line.length; k++) lineS.push(lineS[k - 1] + Math.hypot(data.line[k][0] - data.line[k - 1][0], data.line[k][1] - data.line[k - 1][1]));
    sizeAll();
    window.dispatchEvent(new CustomEvent("replay-ready", { detail: data }));
    setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  })();

  playBtn.addEventListener("click", () => setPlaying(!playing));
  lineBox.addEventListener("change", render);
  root.querySelectorAll("[data-speed]").forEach(b => b.addEventListener("click", () => {
    speed = +b.dataset.speed;
    root.querySelectorAll("[data-speed]").forEach(x => x.setAttribute("aria-pressed", x === b));
  }));
  addEventListener("resize", sizeAll);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(main);
  requestAnimationFrame(tick);
})();
