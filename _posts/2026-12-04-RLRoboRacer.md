---
title: RL RoboRacer
description: A 1:10 race car that learns to race from reward alone with constrained PPO.
author: hamdanalhajeri
date: 2026-12-04 12:00:00 +0400
categories: [Projects, Robotics]
tags: [reinforcement-learning, ppo, autonomous, autodrive, f1tenth, python]
pin: false
---
{% raw %}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<link rel="stylesheet" href="/assets/rl-roboracer/rl-roboracer.css">
<div class="rlrr">
<div class="page-head">
    <span class="status">Paper writing in progress</span>
    <p class="lede">The same 1:10 race car, but it learns to race from reward alone: no teacher, no demonstrations and no driver styles.</p>
    <ul class="toc">
      <li><a href="#why">Why pure RL</a></li>
      <li><a href="#formulation">Formulation</a></li>
      <li><a href="#laps">Every circuit</a></li>
      <li><a href="#autodrive">AutoDRIVE run</a></li>
      <li><a href="#stats">Numbers</a></li>
      <li><a href="#comparison">Comparison with imitation</a></li>
    </ul>
  </div>
  <div class="read">
    <section>
      <h2 id="why">Why pure RL</h2>
      <p>The <a href="https://mohammedislam.fly.dev/roboracer/">imitation learning</a> policy is only as good as the teacher it copies. Its teacher follows a reference line within fixed grip and braking limits, so the student inherits that pace and never learns to go faster.</p>
      <p>Here a PPO agent learns to race with no teacher at all. It sees the map ahead and is rewarded for covering the lap as quickly as the track allows, under a hard limit on how often it may crash. One policy drives every track and every speed limit from 1.5 to 20 m/s.</p>
    </section>
    <section>
      <h2 id="formulation">Formulation</h2>
      <p>The task is a constrained, partially observed Markov decision process run at 20 Hz. The policy maximises return while keeping crashes per kilometre below a target $d$ on each class of track width $k$:</p>
      $$\max_{\pi}\; J_r(\pi) = \E_{\pi}\Bigl[\sum_{t \ge 0} \gamma^t r_t\Bigr] \qquad \text{s.t.} \qquad C_k(\bar\pi) \le d = 0.5\ \text{crashes per km}$$
      <h3 id="observation-and-action">Observation and action</h3>
      <p>The actor sees 118 values, all measurable on the real car: 54 LiDAR sectors, speed and yaw rate, the speed limit, its position on the map, the curvature and both wall distances at 18 points from 0.25 to 80 m ahead, and its last two actions with an estimate of the lagging wheel angle. The critic also gets values that only exist in simulation, such as slip angle, true wheel angle and tyre grip.</p>
      <p>The two actions, steering and target speed, are drawn from Beta distributions so they never leave the valid range. The deployed action is the mean:</p>
      $$u_i \sim \mathrm{Beta}(\alpha_i, \beta_i), \quad (\alpha, \beta) = 1 + \mathrm{softplus}(h), \quad a_i = 2u_i - 1$$
      <h3 id="reward-ideal-time-earned">Reward: ideal time earned</h3>
      <p>From the map alone, compute the fastest speed a point mass could hold on the centre line, and the ideal time $T^\star(s)$ to reach each point $s$:</p>
      $$v^\star(s) = \min\Bigl\{\bar v,\ \sqrt{\mu^\star g / |\kappa(s)|}\Bigr\}, \qquad T^\star(s) = \int_0^s \frac{du}{v^\star(u)}$$
      <p>The reward is the ideal time covered per second of real time, minus a small smoothness term on steering:</p>
      $$r_t = \mathrm{clip}\Bigl(\frac{T^\star(s_{t+1}) - T^\star(s_t)}{\Delta t},\, -1,\, 2\Bigr) - 0.05\,\bigl|a^{\delta}_t - a^{\delta}_{t-1}\bigr|$$
      <p>A reward of 1 means ideal pace on any track at any limit, and a metre in a hairpin earns more than a metre on a straight, in proportion to the lap time it is worth.</p>
      <h3 id="crashes-as-a-constraint">Crashes as a constraint</h3>
      <p>Touching a wall with the real car body, driving backwards or leaving the route ends the episode with a cost that grows with impact speed. Each width class has its own Lagrange multiplier:</p>
      $$c_t = \mathbf{1}[\text{crash}]\Bigl(1 + (v_t/5)^2\Bigr), \qquad \max_\theta \min_{\lambda \ge 0}\ \E_{\pi_\theta}\Bigl[\sum_t \gamma^t \bigl(r_t - \lambda_k c_t\bigr)\Bigr]$$
      <p>Every 400,000 steps, the noise-free policy does 16 test drives per class at that class's top speed limit. The multiplier moves toward the measured crash rate $\hat C_k$, and the top limit rises 10% after each test that meets the target:</p>
      $$\lambda_k \leftarrow \mathrm{clip}\Bigl(\lambda_k\, e^{\,0.2\,\mathrm{clip}((\hat C_k - d)/d,\,-1,\,1)},\ 1,\ 50\Bigr)$$
      <h3 id="training">Training</h3>
      <p>PPO with 16 parallel simulators, generalised advantage estimation ($\gamma = 0.99$, $\lambda = 0.95$) and the clipped objective. The training car uses dynamics fitted to real AutoDRIVE logs, with randomised grip and a LiDAR that sees walls slightly thinner, as AutoDRIVE does. A quarter of episodes restart just before one of the policy's recent crashes, so the corners it fails get the most practice.</p>
    </section>
  </div>
  <div class="wide">
    <section>
      <h2 id="laps">Every circuit</h2>
      <p class="read" style="margin-inline:0">The PPO policy on all 23 F1TENTH circuits at an 8 m/s limit, on the AutoDRIVE-matched car. These are recorded laps played back here, so no policy is running on this site.</p>
      <div id="replay" data-src="/assets/rl-roboracer/laps" data-cars='[["PPO","#2350a5"]]'>
        <div class="controls">
          <label>Circuit <select id="rp-track"></select></label>
          <button class="btn" id="rp-play">Play</button>
          <div class="seg" role="group" aria-label="Playback speed">
            <button data-speed="1" aria-pressed="false">1&times;</button>
            <button data-speed="4" aria-pressed="true">4&times;</button>
            <button data-speed="12" aria-pressed="false">12&times;</button>
          </div>
          <span class="byline" id="rp-meta"></span>
        </div>
        <div class="replay">
          <canvas class="main" aria-label="Map of the circuit with the PPO car"></canvas>
          <div>
            <canvas class="close" aria-label="Close-up following the car"></canvas>
            <div class="readout">
              <div><span>Race clock</span><span id="rp-time"></span></div>
              <div><span><i class="key" style="background:var(--ver)"></i>PPO</span><span id="rp-PPO"></span></div>
            </div>
          </div>
        </div>
      </div>
      <p class="byline read" style="margin:1rem 0 0">All 23 laps are clean. Monza, Spielberg and Budapest were never seen in training.</p>
    </section>
    <section>
      <h2 id="autodrive">A full run in AutoDRIVE</h2>
      <p class="read" style="margin-inline:0">Three laps of the 2026 IROS competition track in the AutoDRIVE simulator, driven start to finish by the PPO policy with an 8 m/s limit. Screen recording of the simulator from the moment it connects, cropped to the driving view.</p>
      <figure class="run-video">
        <video class="frame" controls playsinline preload="metadata" poster="/assets/rl-roboracer/ppo-autodrive-poster.webp" src="/assets/rl-roboracer/ppo-autodrive-run.mp4"></video>
        <figcaption>Laps of 9.09, 8.78 and 8.85 s with 0 collisions. The first lap starts from rest.</figcaption>
      </figure>
    </section>
  </div>
  <div class="read">
    <section>
      <h2 id="stats">Numbers</h2>
      <div class="figs">
        <div><b>280 / 280</b><span>AutoDRIVE laps with no wall contact, 7 tracks at limits of 5 to 12 m/s</span></div>
        <div><b>26&ndash;33%</b><span>faster than imitation in AutoDRIVE at 8 m/s, on every track</span></div>
        <div><b>30 / 30</b><span>clean F1TENTH laps at 16 m/s, including 3 unseen tracks</span></div>
        <div><b>8.2 m/s&sup2;</b><span>95th-percentile cornering, against about 8 the car can hold</span></div>
      </div>
      <h3 id="clean-laps-by-speed-limit-f1tenth">Clean laps by speed limit, F1TENTH</h3>
      <div class="scroll-x">
        <table>
          <caption>One lap from a standing start on the AutoDRIVE-matched car.</caption>
          <thead><tr><th>Limit (m/s)</th><th class="num">5</th><th class="num">8</th><th class="num">12</th><th class="num">16</th><th class="num">20</th></tr></thead>
          <tbody>
            <tr><td>27 training tracks</td><td class="num">27</td><td class="num">27</td><td class="num">27</td><td class="num">27</td><td class="num">25</td></tr>
            <tr><td>3 unseen tracks</td><td class="num">3</td><td class="num">3</td><td class="num">3</td><td class="num">3</td><td class="num">3</td></tr>
          </tbody>
        </table>
      </div>
      <p style="margin-top:1rem">In AutoDRIVE, raising the limit above 8 m/s changes lap times by less than 1.5% on six of the seven tracks. The straights are too short, and the corners are already at the grip limit, so what is left to gain is line choice rather than speed.</p>
      <p>What is not shown yet: the multipliers reached their cap in every run, so the crash constraint is enforced by the cap rather than met. Each result is from a single training seed, and the ideal-time reward has not yet been shown to beat a plain progress reward.</p>
    </section>
    <section>
      <h2 id="comparison">Comparison with imitation</h2>
      <h3 id="in-autodrive">In AutoDRIVE</h3>
      <p>Both policies at an 8 m/s limit on the same harness: 10 laps per track, median of laps 2 to 10. Imitation is <span class="tt">speed_8</span>, the deployed AutoDRIVE policy from the imitation tab.</p>
      <figure class="chart" id="c-ad"></figure>
      <div class="scroll-x">
        <table id="t-ad">
          <thead><tr><th>Track</th><th class="num">PPO</th><th class="num">Imitation</th><th class="num">PPO faster by</th><th class="num">Contacts</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <h3 style="margin-top:2.5rem" id="on-the-23-f1tenth-circuits">On the 23 F1TENTH circuits</h3>
      <figure>
        <div class="chart" id="c-f1"></div>
        <figcaption>One lap each at an 8 m/s limit on the AutoDRIVE-matched car, both clean on every circuit. PPO is faster on all 23, by 2% on IMS up to 32%, with a median of 23%.</figcaption>
      </figure>
      <div class="scroll-x">
        <table id="t-f1">
          <thead><tr><th>Circuit</th><th class="num">Length</th><th class="num">PPO</th><th class="num">Imitation</th><th class="num">PPO faster by</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>
  </div>
<p class="byline">Joint work with <a href="https://mohammedislam.fly.dev/rl-roboracer/">Mohammed Islam</a>, Khalifa University.</p>
</div>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
<script>
renderMathInElement(document.querySelector(".rlrr"), {
  delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
  throwOnError: false,
  macros: { "\\E": "\\mathbb{E}" },
});
</script>
<script src="/assets/rl-roboracer/js/charts.js"></script>
<script src="/assets/rl-roboracer/js/replay.js"></script>
<script>
const PPO = { key: "PPO", name: "PPO", color: "#2350a5" }, IL = { key: "IL", name: "Imitation", color: "#d9772b" };
(async () => {
  const ad = await (await fetch("/assets/rl-roboracer/autodrive_8ms.json")).json();
  Charts.laps(document.getElementById("c-ad"), ad, [PPO, IL], 2, "AutoDRIVE median lap time by track, PPO against imitation");
  document.querySelector("#t-ad tbody").innerHTML = ad.map(r =>
    `<tr><td>${r.track}</td><td class="num">${r.PPO_lap.toFixed(2)} s</td><td class="num">${r.IL_lap.toFixed(2)} s</td><td class="num">${r.faster.toFixed(1)}%</td><td class="num">${r.PPO_c} / ${r.IL_c}</td></tr>`).join("");
})();
addEventListener("laps-ready", e => {
  Charts.laps(document.getElementById("c-f1"), e.detail, [PPO, IL], 20, "F1TENTH lap time by circuit, PPO against imitation");
  document.querySelector("#t-f1 tbody").innerHTML = e.detail.map(r =>
    `<tr><td>${r.track}</td><td class="num">${r.length.toFixed(0)} m</td><td class="num">${r.PPO_lap.toFixed(2)} s</td><td class="num">${r.IL_lap.toFixed(2)} s</td><td class="num">${(100 * (1 - r.PPO_lap / r.IL_lap)).toFixed(1)}%</td></tr>`).join("");
});
</script>
{% endraw %}
