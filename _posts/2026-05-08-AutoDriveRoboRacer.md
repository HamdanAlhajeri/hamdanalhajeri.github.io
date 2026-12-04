---
title: AutoDRIVE RoboRacer
description: A 1:10 autonomous race car built on AVLite, raced in the AutoDRIVE simulator and now being brought up on a real Jetson car.
author: hamdanalhajeri
date: 2026-05-08 12:00:00 +0400
categories: [Projects, Robotics]
tags: [ros2, avlite, autodrive, lidar, slam, jetson, docker, autonomous, python]
pin: false
---
{% raw %}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<link rel="stylesheet" href="/assets/autodrive-roboracer/autodrive-roboracer.css">
<div class="adrr">
  <div class="page-head">
    <span class="status">Simulator racing works. Real car in commissioning</span>
    <p class="lede">A 1:10 race car that drives itself with only a LiDAR, wheel encoders and an IMU. We built it on AVLite, raced it in the AutoDRIVE simulator, and are now bringing it up on a real car with a Jetson.</p>
    <ul class="toc">
      <li><a href="#stack">The stack</a></li>
      <li><a href="#modes">Two ways round</a></li>
      <li><a href="#faster">Getting faster</a></li>
      <li><a href="#localization">Localization</a></li>
      <li><a href="#iros">IROS 2026 track</a></li>
      <li><a href="#plugin">AVLite plugin</a></li>
      <li><a href="#car">Real car</a></li>
    </ul>
  </div>

  <div class="figs">
    <div><b>7.80 s</b><span>best rolling lap on the practice track, down from 15.31 s</span></div>
    <div><b>6.61 m/s</b><span>peak speed on that lap, with no collisions</span></div>
    <div><b>9.27 m/s</b><span>top speed on the IROS 2026 track, localization never lost</span></div>
    <div><b>0.16 m</b><span>mean position error at that speed, from LiDAR, wheels and IMU</span></div>
  </div>

  <section>
    <h2 id="stack">The stack</h2>
    <p>Everything runs as AVLite plugins, so the same code drives the simulator now and the real car later. On Windows the Unity simulator runs natively and Docker runs ROS 2 Humble with three services. The controller and the actuator each run at 20 Hz on their own timers.</p>
    <ol class="pipeline">
      <li><b>Simulator</b>AutoDRIVE in Unity sends LiDAR, wheel encoders, IMU and lap counters over Socket.IO.</li>
      <li><b>Bridge</b>Turns them into ROS topics, and zeroes any command older than 0.5 s.</li>
      <li><b>AVLite</b>Our plugins: Follow the Gap, or a mapped racing line followed with Pure Pursuit.</li>
      <li><b>Actuator</b>Turns steering angle and acceleration into throttle and steering, with its own timeouts.</li>
      <li><b>Recording</b>Every run saves telemetry and plots, and a live view shows where the car thinks it is.</li>
    </ol>
    <p>One command, <span class="tt">.\avlite.ps1</span>, starts the stack, records laps, runs test sweeps and opens the live view. A lap test resets the simulator, starts recording before the car moves, and stops on the lap limit, a collision or a timeout.</p>
  </section>

  <section>
    <h2 id="modes">Two ways round</h2>
    <p>The car has two driving modes. <b>Follow the Gap</b> needs no map: on each scan it finds the widest opening in the LiDAR and steers into it. The <b>planned</b> mode first builds a map from recorded laps, plans a racing line with AVLite's race planner, and follows it with Pure Pursuit. Pure Pursuit steers towards a point a lookahead distance $L$ ahead, which sits $y$ to the side of the car:</p>
    $$\kappa = \frac{2\,|y|}{L^2}, \qquad \delta = \arctan(\kappa \, \ell)$$
    <p>where $\ell$ is the wheelbase. The planned speed at each point is the lowest of the speed cap, the corner limit $\sqrt{a_\text{lat} / |\kappa|}$, and what braking and acceleration allow from the points before and after it.</p>
    <div class="replay-box" data-src="/assets/autodrive-roboracer/practice-laps.json" data-rotate="1" data-tick="PLAN"
         data-cars='[["FTG","#d9772b"],["PLAN","#2350a5"]]'>
      <div class="controls">
        <button class="btn rp-play" aria-pressed="false">Play</button>
        <span class="seg" role="group" aria-label="Playback speed">
          <button data-speed="0.5" aria-pressed="false">0.5×</button><button data-speed="1" aria-pressed="true">1×</button><button data-speed="2" aria-pressed="false">2×</button>
        </span>
        <label><input type="checkbox" class="rp-line" checked> Racing line</label>
      </div>
      <div class="replay">
        <canvas class="main" aria-label="Whole practice track with both recorded laps"></canvas>
        <div>
          <canvas class="close" aria-label="Close-up that follows the two cars"></canvas>
          <div class="readout">
            <div><span>Time</span><span class="rp-time">0.0 s</span></div>
            <div><span><i class="key" style="background:#d9772b"></i>Follow the Gap</span><span data-out="FTG"></span></div>
            <div><span><i class="key" style="background:#2350a5"></i>Planned line</span><span data-out="PLAN"></span></div>
          </div>
        </div>
      </div>
      <p class="caption">The fastest lap from two recorded runs, started together. Orange: Follow the Gap with a 3 m/s cap (17 September), 14.25 s. Blue: the planned line (21 October), 10.16 s. Positions are replayed from the logs at 10 Hz; lap times are the simulator's own timer.</p>
    </div>
    <figure>
      <div class="chart" id="c-speed"></div>
      <figcaption>Speed along the same planned lap. The plan ranges from 1.77 to 5.70 m/s. The car trails it out of the corners and stays under it, topping out at 5.0 m/s. The orange cursor follows the blue car in the replay above.</figcaption>
    </figure>
  </section>

  <section>
    <h2 id="faster">Getting faster</h2>
    <p>Raising the speed setting never took the car past about 5 m/s. Four other limits were holding it back, and none of them was the throttle:</p>
    <ul>
      <li><b>Planner physics on a short lap.</b> With 1.0 m/s² acceleration and 1.5 m/s² braking the plan never asks for much more than 5 m/s, so a 10 or a 20 m/s ceiling gives the same plan.</li>
      <li><b>A commissioning cap</b> of 2.5 m/s that stays on until braking has been measured.</li>
      <li><b>Speed-loop lag.</b> The car trailed the plan by about 1.2 m/s on the straights.</li>
      <li><b>A hidden clamp</b> in the actuator that cut every acceleration command to −3…+2 m/s².</li>
    </ul>
    <p>We fixed them one at a time. Braking was measured before the cap came off. The speed loop gained feedforward from the plan's own acceleration, $a_\text{ff} = \tfrac{d(v^2)}{2\,ds}$. A <span class="tt">sweep</span> command then raised the cornering, braking and acceleration limits one by one, each time keeping the fastest value that still passed.</p>
    <figure>
      <div class="chart" id="c-prog"></div>
      <figcaption>Rolling lap time (laps after the first) for every test, in order. Faded bars are sweep values that were slower and not kept. Every run finished its laps with no collision or reset. Hover for details.</figcaption>
    </figure>
    <div class="scroll-x">
      <table>
        <caption>Where the 5.98 s came from, practice track, runs 3 to 16</caption>
        <thead><tr><th>Phase</th><th class="num">Runs</th><th class="num">Rolling lap</th><th class="num">Gain</th></tr></thead>
        <tbody>
          <tr><td>Braking measured, higher acceleration and braking limits</td><td class="num">3 → 5</td><td class="num">13.78 → 10.86 s</td><td class="num">2.92 s</td></tr>
          <tr><td>Speed tracking: loop gain, then feedforward</td><td class="num">5 → 7</td><td class="num">10.86 → 9.62 s</td><td class="num">1.24 s</td></tr>
          <tr><td>Cornering limit 3.0 → 5.0 m/s²</td><td class="num">7 → 13</td><td class="num">9.62 → 8.03 s</td><td class="num">1.59 s</td></tr>
          <tr><td>Braking 3.5, acceleration 2.5 then 3.0 m/s²</td><td class="num">13 → 16</td><td class="num">8.03 → 7.80 s</td><td class="num">0.23 s</td></tr>
        </tbody>
      </table>
    </div>
    <p>Some of the hardest problems were bugs, not tuning. The car once hit a wall on lap 2 because the system clock jumped back 2.1 s and paused the actuator's timer, so the car kept a 1.8 s old command. The actuator now runs on a steady clock, with a regression test. At a 12 m/s ceiling the car looked as if it had teleported and "reset" itself, and every controller step overran. A speed-aware continuity check and a spatial index for the obstacle check cut the median step from 76.7 ms to 4.6 ms.</p>
  </section>

  <section>
    <h2 id="localization">Localization</h2>
    <p>The laps above used the simulator's true position. A real car has no such thing, so the car now localizes itself: AVLite matches each LiDAR scan against the map (ICP), starting from wheel odometry. The live view below runs in a browser next to the simulator. It draws the simulator's true position in green and the car's own estimate in red, with the error between them.</p>
    <figure class="run-video wide-video">
      <video class="frame" controls muted loop playsinline preload="metadata" poster="/assets/autodrive-roboracer/live-map-poster.webp" src="/assets/autodrive-roboracer/live-map.mp4"></video>
      <figcaption>Recorded on 4 December 2026, in real time: the simulator (left) and the live map (right). The car steers on its own estimate, with October's 3.0 m/s² cornering limit. It drove 5 laps with no collisions; best lap 10.17 s. The position error stayed mostly under 0.5 m and peaked at 0.74 m.</figcaption>
    </figure>
    <p>Localization now limits speed. With the 5.0 m/s² cornering limit that gave the 7.80 s lap, two runs on the estimated position hit the wall after the first lap on the same day. The fastest laps still need a localizer that keeps up.</p>
  </section>

  <section>
    <h2 id="iros">IROS 2026 track</h2>
    <p>We built a replica of the IROS 2026 RoboRacer track in the simulator and drove it with localization on. On wheel odometry alone the car lost its position 14 times at 6.9 m/s. Between two parallel walls the LiDAR cannot pin down where the car is along the corridor, so the estimate follows the wheels. The simulated wheels misread speed in a way that depends on acceleration: about 0.62 of true speed under hard braking, about 0.9 at cruise and up to 1.19 under hard acceleration.</p>
    <p>The IMU's forward acceleration is accurate, so speed now comes from the integrated IMU, pulled back towards the wheel speed with a gain that fades as acceleration grows. At cruise the wheels dominate; when braking or accelerating, the IMU does:</p>
    $$\dot{\hat v} = a_\text{imu} + k(a)\,\bigl(v_\text{wheel} - \hat v\bigr), \qquad k(a) = \frac{3.0}{1 + (a / 0.3)^2}$$
    <div class="replay-box" data-src="/assets/autodrive-roboracer/iros-laps.json" data-follow="WHL"
         data-cars='[["WHL","#d9772b"],["FUS","#2350a5"]]'>
      <div class="controls">
        <button class="btn rp-play" aria-pressed="false">Play</button>
        <span class="seg" role="group" aria-label="Playback speed">
          <button data-speed="1" aria-pressed="false">1×</button><button data-speed="2" aria-pressed="true">2×</button><button data-speed="4" aria-pressed="false">4×</button>
        </span>
        <span class="seg" role="group" aria-label="Close-up follows">
          <button data-follow-car="WHL" aria-pressed="true">Follow wheels only</button><button data-follow-car="FUS" aria-pressed="false">Follow IMU fusion</button>
        </span>
        <label><input type="checkbox" class="rp-line" checked> Racing line</label>
      </div>
      <div class="replay">
        <canvas class="main" aria-label="Whole IROS 2026 track with both recorded runs"></canvas>
        <div>
          <canvas class="close" aria-label="Close-up that follows one car and its estimated position"></canvas>
          <div class="readout">
            <div><span>Time</span><span class="rp-time">0.0 s</span></div>
            <div><span><i class="key" style="background:#d9772b"></i>Wheels only</span><span data-out="WHL"></span></div>
            <div><span>&emsp;position error</span><span data-err="WHL"></span></div>
            <div><span><i class="key" style="background:#2350a5"></i>IMU fusion</span><span data-out="FUS"></span></div>
            <div><span>&emsp;position error</span><span data-err="FUS"></span></div>
          </div>
        </div>
      </div>
      <p class="caption">The first 100 s of two recorded runs on the IROS track, started together. Arrows are the true positions; rings are where each car thinks it is, joined to the truth, and turn red when more than 1 m off. Orange: wheel odometry only (7 m/s ceiling, 2.0 m/s² acceleration). Its estimate slips more than 1 m off four times, and the last slip ends in a crash at 96 s. Blue: IMU-fused odometry (10 m/s ceiling, 3.0 m/s²). It reaches 8.0 m/s, completes two laps, and its error never passes 0.6 m.</p>
    </div>
    <figure>
      <div class="chart" id="c-iros"></div>
      <figcaption>Top speed for each 240 s run on the IROS track (20 and 21 November). With IMU fusion, localization held at every speed tried, up to 9.27 m/s. That run did 5 clean laps of 41.8 to 43.3 s, with 0.16 m mean error and 0.48 m p95. One run per setting, simulator only.</figcaption>
    </figure>
  </section>

  <section>
    <h2 id="plugin">AVLite plugin</h2>
    <p>The simulator bridge and Follow the Gap are being packaged as an AVLite community plugin, so anyone with AVLite and the AutoDRIVE simulator can install them and drive. To test the install guide, we followed it step by step on a fresh AVLite install and fixed the two problems it turned up. The run below is the result.</p>
    <figure class="run-video">
      <video class="frame" controls muted playsinline preload="metadata" poster="/assets/autodrive-roboracer/plugin-run-poster.webp" src="/assets/autodrive-roboracer/plugin-run.mp4"></video>
      <figcaption>Follow the Gap from the plugin on a fresh AVLite install: 4 laps, no collisions, best lap 14.51 s.</figcaption>
    </figure>
  </section>

  <section>
    <h2 id="car">Real car</h2>
    <p>The real car is our senior design project: a 1:10 F1TENTH-style car with a Jetson, a LiDAR and a VESC motor controller, running the same ROS 2 stack. Its plan is cautious by design:</p>
    <ol class="pipeline">
      <li><b>Map</b>Drive one slow autonomous lap while SLAM Toolbox maps the track, then stop.</li>
      <li><b>Check</b>While stopped, build and validate the map, racing line and localization.</li>
      <li><b>Ready</b>Report READY. Nothing moves yet.</li>
      <li><b>Race</b>Start only on an explicit race-start from the laptop.</li>
    </ol>
    <p>18 of the 23 hardware measurements are in, including the steering servo centre and the 0.314 m wheelbase, and the car stays under a 1.0 m/s commissioning cap. A floor run on 24 November, mapping a narrow test loop at 0.8 m/s, showed two problems:</p>
    <ul>
      <li><b>The motor did not follow the speed command at first.</b> With 0.8 m/s commanded, it turned at 25 to 670 erpm instead of about 3700 for 27 s, then caught up within seconds. This points to the VESC's start-up or speed loop, not the planner.</li>
      <li><b>The corridor was too tight for the steering.</b> Every sharp turn sat at the minimum radius of 1.40 m, in a corridor about 1.1 to 1.7 m wide. Follow the Gap turned in late and stopped at the inside wall.</li>
    </ul>
    <p>Next: log the VESC's duty cycle and current with the wheels off the ground, measure the real steering angles, and map a wider track at 0.4 to 0.5 m/s. The real car has not yet done a full autonomous lap.</p>
  </section>

  <section>
    <h2 id="lessons">Three habits</h2>
    <ul>
      <li><b>Measure before changing a limit.</b> The braking cap came off only after braking was measured, and the cornering limit rose only as far as a sweep showed it was safe.</li>
      <li><b>Add a regression test with each fix.</b> The clock jump, the stale-command stop and the controller overruns each have one.</li>
      <li><b>Keep conservative caps until evidence lifts them.</b> The real car's 1.0 m/s cap stays on until its measurements are complete.</li>
    </ul>
    <p>Code: <a href="https://github.com/HamdanAlhajeri/autodrive-roboracer">autodrive-roboracer</a> (simulator, AVLite plugins and the Jetson runtime) and <a href="https://github.com/HamdanAlhajeri/SDP">SDP</a>.</p>
  </section>
</div>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
<script>
renderMathInElement(document.querySelector(".adrr"), {
  delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
  throwOnError: false,
});
</script>
<script src="/assets/autodrive-roboracer/js/charts.js"></script>
<script src="/assets/autodrive-roboracer/js/replay.js"></script>
<script>
(() => {
  const P = {
    ftg: { name: "Follow the Gap", color: "#d9772b" },
    cap: { name: "Planned, 2.5 m/s cap", color: "#9aa4b1" },
    brk: { name: "Braking measured", color: "#6f8fc9" },
    trk: { name: "Speed tracking", color: "#2350a5" },
    swp: { name: "Limit sweep", color: "#18212c" },
  };
  const runs = [
    [1, "corner-v1-2p5", "Follow the Gap 2.5", "Reactive Follow the Gap, 2.5 m/s", 15.31, 2.49, "ftg"],
    [2, "preview-v2-3p0", "Follow the Gap 3.0", "Reactive, 3.0 m/s, corner preview", 15.53, 2.98, "ftg"],
    [3, "preview-v2-3p0-planned", "Planned, capped", "Mapped planner, 2.5 m/s commissioning cap", 13.78, 2.50, "cap"],
    [4, "ceiling-12-a2-b3", "Braking measured", "Braking calibrated; accel 2.0, brake 3.0 m/s²", 11.03, 4.51, "brk"],
    [5, "a2-b3", "Same, rerun", "Same profile, rerun on 21 Oct", 10.86, 4.47, "brk"],
    [6, "valpha3-b", "Speed gain 3", "Speed gain 1.0 → 3.0", 10.14, 5.14, "trk"],
    [7, "A-valpha2", "Feedforward, gain 2", "Acceleration feedforward on, gain 2.0", 9.62, 5.47, "trk"],
    [8, "A-valpha3", "Feedforward, gain 3", "Feedforward, gain 3.0 (slower, not kept)", 9.86, 5.53, "trk", false],
    [9, "A-valpha4", "Feedforward, gain 4", "Feedforward, gain 4.0 (slower, not kept)", 9.87, 5.53, "trk", false],
    [10, "B-lat3p5", "Cornering 3.5", "Cornering 3.0 → 3.5 m/s²", 9.08, 5.60, "swp"],
    [11, "B-lat4p0", "Cornering 4.0", "Cornering 4.0 m/s²", 8.61, 5.73, "swp"],
    [12, "B-lat4p5", "Cornering 4.5", "Cornering 4.5 m/s²", 8.38, 5.81, "swp"],
    [13, "B-lat5p0", "Cornering 5.0", "Cornering 5.0 m/s²", 8.03, 5.91, "swp"],
    [14, "C-brk3p5", "Braking 3.5", "Braking 3.0 → 3.5 m/s²", 8.02, 6.00, "swp"],
    [15, "D-acc2p5", "Acceleration 2.5", "Acceleration 2.0 → 2.5 m/s²", 7.94, 6.29, "swp"],
    [16, "D-acc3p0", "Acceleration 3.0", "Acceleration 3.0 m/s² (best)", 7.80, 6.61, "swp"],
  ].map(([n, run, short, change, lap, peak, phase, kept]) => ({ n, run, short, change, lap, peak, phase, kept, best: n === 16 }));
  Charts.progression(document.getElementById("c-prog"), runs, P);

  Charts.speedRuns(document.getElementById("c-iros"), [
    { label: "Wheels, 2.5 m/s cap", top: 2.49, odom: "wheels", lost: 0, laps: "laps of about 112 s" },
    { label: "Wheels, 7 m/s, accel 1.0", top: 4.76, odom: "wheels", lost: 0, laps: "3 clean laps, about 73 s" },
    { label: "Wheels, 7 m/s, accel 2.0", top: 5.99, odom: "wheels", lost: 6, laps: "1 crash" },
    { label: "Wheels, 7 m/s, accel 3.0", top: 6.89, odom: "wheels", lost: 14, laps: "1 clean lap, 3 respawns" },
    { label: "IMU fusion, 7 m/s", top: 6.78, odom: "fusion", lost: 0, laps: "4 clean laps, about 56 s" },
    { label: "IMU fusion, 10 m/s", top: 8.09, odom: "fusion", lost: 0, laps: "4 clean laps, about 52 s" },
    { label: "IMU fusion, 12 m/s", top: 9.27, odom: "fusion", lost: 0, laps: "5 clean laps, 41.8 to 43.3 s" },
  ]);

  addEventListener("replay-ready", e => {
    const move = Charts.speedProfile(document.getElementById("c-speed"), e.detail.profile, Math.ceil(e.detail.length));
    addEventListener("replay-tick", t => move(t.detail.s, t.detail.v));
  });
})();
</script>
{% endraw %}
