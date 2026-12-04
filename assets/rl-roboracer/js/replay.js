// Replays recorded F1TENTH laps. Nothing is simulated here: each file holds the logged
// position and speed of each car at 10 Hz, and this only draws them.
// The cars come from data-cars on #replay as [[key, colour], ...]; default VER and HAM.
(() => {
  const root = document.getElementById("replay");
  if (!root) return;
  const CARS = JSON.parse(root.dataset.cars || '[["HAM","#d9772b"],["VER","#2350a5"]]');
  const base = root.dataset.src;
  const main = root.querySelector("canvas.main"), close = root.querySelector("canvas.close");
  const sel = document.getElementById("rp-track"), playBtn = document.getElementById("rp-play");
  const out = id => document.getElementById(id);

  let index = [], data = null, geo = null, t = 0, last = 0, speed = 4, playing = false, visible = false;

  const resize = c => {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
    return d;
  };

  // Offset the recorded centre line by the half-width to get both track edges.
  function geometry(d) {
    const n = d.cx.length, left = [], right = [];
    for (let i = 0; i < n; i++) {
      const a = (i + 1) % n, b = (i - 1 + n) % n;
      let tx = d.cx[a] - d.cx[b], ty = d.cy[a] - d.cy[b];
      const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
      left.push([d.cx[i] - ty * d.hw, d.cy[i] + tx * d.hw]);
      right.push([d.cx[i] + ty * d.hw, d.cy[i] - tx * d.hw]);
    }
    const xs = d.cx, ys = d.cy;
    return { left, right, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }

  function poseAt(car, time) {
    const i = Math.min(time / data.dt, car.x.length - 1), a = Math.floor(i), b = Math.min(a + 1, car.x.length - 1), f = i - a;
    return { x: car.x[a] + (car.x[b] - car.x[a]) * f, y: car.y[a] + (car.y[b] - car.y[a]) * f, v: car.v[Math.min(Math.round(i), car.v.length - 1)], i: Math.round(i) };
  }

  function draw(c, toPx, unit, r, trail) {
    const g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    const ring = pts => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = toPx(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
    // Road: a wide stroke along the centre, then thin edges.
    ring(data.cx.map((x, i) => [x, data.cy[i]]));
    g.strokeStyle = "#e9edf2"; g.lineWidth = Math.max(2 * data.hw * unit, 3); g.lineJoin = "round"; g.stroke();
    g.strokeStyle = "#8a95a3"; g.lineWidth = 1;
    ring(geo.left); g.stroke(); ring(geo.right); g.stroke();

    // Start line
    const [sx, sy] = toPx(data.cx[0], data.cy[0]);
    g.fillStyle = "#18212c"; g.fillRect(sx - 2, sy - 2, 4, 4);

    for (const [name, color] of CARS) {
      const car = data.cars[name], p = poseAt(car, t);
      g.strokeStyle = color; g.globalAlpha = .55; g.lineWidth = 2; g.beginPath();
      for (let i = Math.max(0, p.i - trail); i <= p.i; i++) {
        const [x, y] = toPx(car.x[i], car.y[i]);
        i === Math.max(0, p.i - trail) ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke(); g.globalAlpha = 1;
      const [x, y] = toPx(p.x, p.y);
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill();
      g.lineWidth = 1.5 * (devicePixelRatio > 1 ? 2 : 1); g.strokeStyle = "#fff"; g.stroke();
    }
  }

  function render() {
    if (!data) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    const pad = 16 * d, w = main.width, h = main.height;
    const s = Math.min((w - 2 * pad) / (geo.x1 - geo.x0), (h - 2 * pad) / (geo.y1 - geo.y0));
    const ox = (w - s * (geo.x1 - geo.x0)) / 2, oy = (h - s * (geo.y1 - geo.y0)) / 2;
    draw(main, (x, y) => [ox + (x - geo.x0) * s, h - oy - (y - geo.y0) * s], s, 5 * d, 25);

    // Close-up window follows the midpoint of the cars, at least 8 m across.
    const poses = CARS.map(([n]) => poseAt(data.cars[n], t));
    const xs = poses.map(p => p.x), ys = poses.map(p => p.y);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const spread = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const cw = close.width, ch = close.height, cs = cw / Math.max(8, spread * 1.3);
    draw(close, (x, y) => [cw / 2 + (x - mx) * cs, ch / 2 - (y - my) * cs], cs, 7 * d, 15);

    out("rp-time").textContent = t.toFixed(1) + " s";
    CARS.forEach(([n], k) => {
      const p = poses[k], car = data.cars[n], done = t >= car.lap;
      out(`rp-${n}`).textContent = done ? `finished ${car.lap.toFixed(2)} s` : p.v.toFixed(1) + " m/s";
    });
  }

  function tick(now) {
    if (playing && visible && data) {
      t += Math.min((now - last) / 1000, .1) * speed;
      const end = Math.max(...CARS.map(([n]) => data.cars[n].lap));
      if (t > end + 2 * speed) t = 0;
      render();
    }
    last = now;
    requestAnimationFrame(tick);
  }

  function setPlaying(v) { playing = v; playBtn.textContent = v ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", v); }

  async function load(slug) {
    const r = await fetch(`${base}/${slug}.json`);
    data = await r.json();
    geo = geometry(data);
    t = 0;
    const row = index.find(x => x.slug === slug);
    out("rp-meta").textContent = `${data.length.toFixed(0)} m, speed limit ${data.limit} m/s, policy ${data.policy || row.policy}`;
    render();
  }

  function sizeAll() { resize(main); resize(close); render(); }

  (async () => {
    index = await (await fetch(`${base}/index.json`)).json();
    sel.innerHTML = index.map(r => `<option value="${r.slug}">${r.track}</option>`).join("");
    sel.value = index.some(r => r.slug === "Silverstone") ? "Silverstone" : index[0].slug;
    sizeAll();
    await load(sel.value);
    window.dispatchEvent(new CustomEvent("laps-ready", { detail: index }));
    setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  })();

  sel.addEventListener("change", () => load(sel.value));
  playBtn.addEventListener("click", () => setPlaying(!playing));
  root.querySelectorAll("[data-speed]").forEach(b => b.addEventListener("click", () => {
    speed = +b.dataset.speed;
    root.querySelectorAll("[data-speed]").forEach(x => x.setAttribute("aria-pressed", x === b));
  }));
  addEventListener("resize", sizeAll);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(main);
  requestAnimationFrame(tick);
})();
