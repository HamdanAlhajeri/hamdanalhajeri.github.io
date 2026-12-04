// Replays recorded simulator laps. Nothing is simulated here: each file holds the cars' logged
// positions and speeds at 10 Hz, plus the track edges and the planned racing line, and this
// only draws them. Cars that also carry an estimated position (ex, ey) are drawn with that
// estimate as a ring joined to the true position, so localization error shows on the map.
//
// Each .replay-box sets data-src, data-cars ([[key, colour, label], ...]) and optionally
// data-rotate (turn a tall track on its side), data-follow (car the close-up follows) and
// data-tick (the car whose progress drives the speed chart).
(() => {
  const resize = c => {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
  };

  function initReplay(root) {
    const CARS = JSON.parse(root.dataset.cars), rotate = root.dataset.rotate === "1";
    const main = root.querySelector("canvas.main"), close = root.querySelector("canvas.close");
    const playBtn = root.querySelector(".rp-play"), lineBox = root.querySelector(".rp-line");
    const q = sel => root.querySelector(sel);
    let data = null, box = null, lineS = null, t = 0, last = 0, playing = false, visible = false;
    let speed = +(root.querySelector('[data-speed][aria-pressed="true"]') || { dataset: { speed: 1 } }).dataset.speed;
    let follow = root.dataset.follow || null;

    const len = car => (car.x.length - 1) * data.dt;

    function bounds(d) {
      const pts = d.left.concat(d.right), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }

    function poseAt(car, time) {
      const i = Math.min(Math.max(time, 0) / data.dt, car.x.length - 1), a = Math.floor(i), b = Math.min(a + 1, car.x.length - 1), f = i - a;
      const lerp = k => car[k][a] + (car[k][b] - car[k][a]) * f;
      const p = { x: lerp("x"), y: lerp("y"), v: lerp("v"), i: Math.round(i) };
      const a0 = Math.max(a - 1, 0);
      p.h = Math.atan2((car.y[b] - car.y[a]) || (car.y[a] - car.y[a0]), (car.x[b] - car.x[a]) || (car.x[a] - car.x[a0]));
      if (car.ex) {
        const k = Math.round(i);
        p.ex = car.ex[k]; p.ey = car.ey[k]; p.err = car.err[k];
      }
      return p;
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
      g.beginPath(); path(data.left); g.closePath(); path(data.right); g.closePath();
      g.fillStyle = "#e9edf2"; g.fill("evenodd");
      g.strokeStyle = "#8a95a3"; g.lineWidth = Math.max(1, unit * 0.03);
      g.beginPath(); path(data.left); g.closePath(); g.stroke();
      g.beginPath(); path(data.right); g.closePath(); g.stroke();

      if (lineBox.checked) {
        g.beginPath(); path(data.line); g.closePath();
        g.setLineDash([Math.max(3, unit * 0.12), Math.max(3, unit * 0.12)]); g.strokeStyle = "#2350a5"; g.globalAlpha = .45; g.lineWidth = Math.max(1, unit * 0.025);
        g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      }
      const [sx, sy] = toPx(data.line[0][0], data.line[0][1]);
      g.fillStyle = "#18212c"; g.fillRect(sx - 2, sy - 2, 4, 4);

      for (const [name, color] of CARS) {
        const car = data.cars[name], p = poseAt(car, t);
        g.strokeStyle = color; g.globalAlpha = .6; g.lineWidth = Math.max(2, unit * 0.04); g.lineCap = "round"; g.beginPath();
        const from = Math.max(0, p.i - trail);
        for (let i = from; i <= p.i; i++) { const [x, y] = toPx(car.x[i], car.y[i]); i === from ? g.moveTo(x, y) : g.lineTo(x, y); }
        g.stroke(); g.globalAlpha = 1;
        const [x, y] = toPx(p.x, p.y);
        // Estimated position: a ring, red when it is more than 1 m from the truth.
        if (p.ex != null) {
          const [ex, ey] = toPx(p.ex, p.ey), bad = p.err > 1;
          g.strokeStyle = bad ? "#b3261e" : color; g.lineWidth = Math.max(1.5, r * .3);
          g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
          g.beginPath(); g.arc(ex, ey, r * 1.1, 0, 7); g.fillStyle = "#fff"; g.fill(); g.stroke();
        }
        const [hx, hy] = toPx(p.x + Math.cos(p.h), p.y + Math.sin(p.h)), a = Math.atan2(hy - y, hx - x);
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
      const W = rotate ? box.y1 - box.y0 : box.x1 - box.x0, H = rotate ? box.x1 - box.x0 : box.y1 - box.y0;
      const s = Math.min((w - 2 * pad) / W, (h - 2 * pad) / H), ox = (w - s * W) / 2, oy = (h - s * H) / 2;
      const view = rotate ? (x, y) => [ox + (y - box.y0) * s, oy + (x - box.x0) * s]
                          : (x, y) => [ox + (x - box.x0) * s, h - oy - (y - box.y0) * s];
      draw(main, view, s, 5 * d, 30);

      // Close-up: the followed car (and its estimate), or the midpoint of all cars.
      const poses = CARS.map(([n]) => poseAt(data.cars[n], t));
      let mx, my, spread;
      const fk = CARS.findIndex(([n]) => n === follow);
      if (fk >= 0) {
        const p = poses[fk], e = p.ex != null ? Math.hypot(p.ex - p.x, p.ey - p.y) : 0;
        const k = e > 20 ? 0 : .5;  // a wildly wrong estimate stays off-screen
        mx = p.x + (p.ex != null ? (p.ex - p.x) * k : 0); my = p.y + (p.ey != null ? (p.ey - p.y) * k : 0);
        spread = e > 20 ? 0 : e;
      } else {
        const xs = poses.map(p => p.x), ys = poses.map(p => p.y);
        mx = (Math.min(...xs) + Math.max(...xs)) / 2; my = (Math.min(...ys) + Math.max(...ys)) / 2;
        spread = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      }
      const cw = close.width, ch = close.height, cs = cw / Math.max(6, spread * 1.4);
      const zoom = rotate ? (x, y) => [cw / 2 + (y - my) * cs, ch / 2 + (x - mx) * cs]
                          : (x, y) => [cw / 2 + (x - mx) * cs, ch / 2 - (y - my) * cs];
      draw(close, zoom, cs, 8 * d, 20);

      q(".rp-time").textContent = t.toFixed(1) + " s";
      CARS.forEach(([n], k) => {
        const car = data.cars[n], p = poses[k], el = q(`[data-out="${n}"]`), er = q(`[data-err="${n}"]`);
        const crashed = (car.events || []).find(e => e[1] === "collision" && e[0] <= t);
        if (el) el.textContent = car.counter_lap && t >= len(car) ? `lap done, ${car.counter_lap.toFixed(2)} s`
          : crashed ? `crashed at ${crashed[0].toFixed(1)} s` : p.v.toFixed(2) + " m/s";
        if (er) { er.textContent = p.err == null ? "–" : p.err.toFixed(2) + " m"; er.classList.toggle("bad", p.err > 1); }
      });
      const tk = CARS.findIndex(([n]) => n === root.dataset.tick);
      if (tk >= 0) window.dispatchEvent(new CustomEvent("replay-tick", { detail: { s: sAt(poses[tk].x, poses[tk].y), v: poses[tk].v } }));
    }

    function tick(now) {
      if (playing && visible && data) {
        t += Math.min((now - last) / 1000, .1) * speed;
        if (t > Math.max(...CARS.map(([n]) => len(data.cars[n]))) + 1.5) t = 0;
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
      if (root.dataset.tick) window.dispatchEvent(new CustomEvent("replay-ready", { detail: data }));
      setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    })();

    playBtn.addEventListener("click", () => setPlaying(!playing));
    lineBox.addEventListener("change", render);
    const group = attr => root.querySelectorAll(`[${attr}]`);
    group("data-speed").forEach(b => b.addEventListener("click", () => {
      speed = +b.dataset.speed;
      group("data-speed").forEach(x => x.setAttribute("aria-pressed", x === b));
    }));
    group("data-follow-car").forEach(b => b.addEventListener("click", () => {
      follow = b.dataset.followCar;
      group("data-follow-car").forEach(x => x.setAttribute("aria-pressed", x === b));
      render();
    }));
    addEventListener("resize", sizeAll);
    new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(main);
    requestAnimationFrame(tick);
  }

  document.querySelectorAll(".replay-box").forEach(initReplay);
})();
