const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d'), video = $('video');
const COLORS = ['#43d9e0', '#8ef06b', '#c79bff', '#ff9a52'];
const PADDLE = 55, BALL = 26;

let mode = null, detector = null, audio = null, muted = false;
let hands = [], balls = [], sparks = [];
let score, combo, hits, lives = 3, countdown = 0;
let playing = false, paused = false, last = 0;
score = combo = hits = 0;
let best = 0;
try { best = Number(localStorage.getItem('airJugglerBest')) || 0; } catch {}

const say = text => { $('status').textContent = text; };

function beep(freq, length = 0.1) {
  if (muted || !audio) return;
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.15, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + length);
}

function spawn(ball = {}) {
  // Special balls only appear while a normal ball is still in play
  const safe = balls.some(b => b !== ball && b.type === 'normal');
  const roll = Math.random();
  const type = !safe ? 'normal' : roll < 0.15 ? 'bomb' : roll < 0.25 ? 'gold' : roll < 0.3 ? 'heart' : 'normal';
  const color = { bomb: '#111111', gold: '#ffc83d', heart: '#ff5d8f' }[type]
    || COLORS[Math.floor(Math.random() * COLORS.length)];
  return Object.assign(ball, {
    type, color, cooldown: 0, trail: [],
    x: 80 + Math.random() * (canvas.width - 160), y: -BALL,
    vx: (Math.random() - 0.5) * 160, vy: 0
  });
}

function start() {
  audio = audio || new AudioContext();
  audio.resume();
  score = combo = hits = 0;
  lives = 3; sparks = []; balls = [];
  balls.push(spawn());
  countdown = 3; playing = true; paused = false;
}

// Match each new position to the nearest old one to measure hand speed
function setHands(points) {
  const now = performance.now();
  hands = points.map(p => {
    const old = hands.reduce((a, h) =>
      !a || Math.hypot(h.x - p.x, h.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? h : a, null);
    const dt = old ? Math.max((now - old.t) / 1000, 0.016) : 1;
    return { x: p.x, y: p.y, t: now, vx: old ? (p.x - old.x) / dt : 0, vy: old ? (p.y - old.y) / dt : 0 };
  });
}

async function detectLoop() {
  if (mode === 'camera') {
    try {
      const found = await detector.estimateHands(video, { flipHorizontal: true });
      if (mode === 'camera') setHands(found.map(h => h.keypoints[9])); // palm centre
    } catch (err) { console.error(err); }
  }
  requestAnimationFrame(detectLoop);
}

function burst(x, y, color) {
  for (let i = 0; i < 14; i++) {
    sparks.push({ x, y, color, life: 0.6, vx: (Math.random() - 0.5) * 400, vy: (Math.random() - 0.5) * 400 });
  }
}

function hit(ball, hand) {
  burst(ball.x, ball.y, ball.color);
  if (ball.type === 'bomb') {
    lives--; combo = 0; beep(90, 0.4);
    spawn(ball);
    return;
  }
  hits++; combo++;
  const multiplier = Math.min(1 + Math.floor(combo / 5), 5);
  score += (ball.type === 'gold' ? 3 : 1) * multiplier;
  beep(300 + Math.min(combo, 20) * 30);

  const H = canvas.height;
  const lift = Math.min(Math.max(-hand.vy, 0) * 0.25, H * 0.3);
  ball.vy = -(H * 0.95 + lift);
  ball.vx = (ball.x - hand.x) * 4 + Math.max(-200, Math.min(200, hand.vx * 0.2));
  ball.cooldown = 0.25;
  if (ball.type === 'heart') lives = Math.min(lives + 1, 5);
  if (ball.type !== 'normal') Object.assign(ball, { type: 'normal', color: COLORS[0] });
  if (hits % 7 === 0 && balls.length < 5) balls.push(spawn());
}

function update(dt) {
  if (countdown > 0) { countdown -= dt; return; }
  const W = canvas.width, H = canvas.height;
  const gravity = H * Number($('level').value) * (1 + Math.min(Math.floor(hits / 15) * 0.08, 0.5));

  for (const b of balls) {
    b.vy += gravity * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.cooldown -= dt;
    b.trail = [...b.trail.slice(-7), { x: b.x, y: b.y }];
    if (b.x < BALL) { b.x = BALL; b.vx = Math.abs(b.vx); }
    if (b.x > W - BALL) { b.x = W - BALL; b.vx = -Math.abs(b.vx); }

    const hand = hands.find(h => Math.hypot(b.x - h.x, b.y - h.y) < PADDLE + BALL);
    if (hand && b.cooldown <= 0 && b.vy >= 0) hit(b, hand);

    if (b.y > H + BALL) {
      if (b.type === 'normal' || b.type === 'gold') { lives--; combo = 0; beep(150, 0.25); }
      spawn(b);
    }
  }

  if (lives <= 0) {
    playing = false;
    best = Math.max(best, score);
    try { localStorage.setItem('airJugglerBest', best); } catch {}
    say('Game over. Press a play button to go again.');
  }
}

function circle(x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
}

function label(text, x, y, size, align = 'left') {
  ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1b1540';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#fff6e9';
  ctx.fillText(text, x, y);
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.033);
  last = now;
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (mode === 'camera') {
    ctx.save();
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, W, H);
    ctx.restore();
  }
  if (playing && !paused) {
    update(dt);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    sparks = sparks.filter(s => s.life > 0);
  }
  for (const h of hands) circle(h.x, h.y, PADDLE, '#43d9e0', 0.4);
  for (const b of balls) {
    b.trail.forEach((p, i) => circle(p.x, p.y, BALL * (i + 1) / 10, b.color, 0.25));
    circle(b.x, b.y, BALL, b.color);
    const icon = { bomb: '💣', heart: '♥', gold: '★' }[b.type];
    if (icon) label(icon, b.x, b.y + 9, 26, 'center');
  }
  for (const s of sparks) circle(s.x, s.y, 4, s.color, s.life);

  label(`Score ${score}`, 16, 34, 26);
  label(`Lives ${'♥'.repeat(Math.max(lives, 0))}`, W - 16, 34, 26, 'right');
  label(`Best ${best}`, 16, 64, 18);
  if (combo >= 5) label(`Combo ${combo} (x${Math.min(1 + Math.floor(combo / 5), 5)})`, W - 16, 64, 18, 'right');
  if (playing && countdown > 0) label(Math.ceil(countdown), W / 2, H / 2, 80, 'center');
  if (paused) label('Paused', W / 2, H / 2, 48, 'center');
  if (!playing && mode) label(`Game over: ${score}`, W / 2, H / 2, 48, 'center');
  requestAnimationFrame(frame);
}

function togglePause() {
  if (playing) paused = !paused;
}

$('camBtn').onclick = async () => {
  $('camBtn').disabled = $('mouseBtn').disabled = true;
  playing = false;
  try {
    say('Allow camera access…');
    if (!video.srcObject) {
      video.srcObject = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    }
    await video.play();
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    say('Loading the hand model…');
    await tf.ready();
    if (!detector) {
      detector = await handPoseDetection.createDetector(
        handPoseDetection.SupportedModels.MediaPipeHands,
        { runtime: 'tfjs', modelType: 'lite', maxHands: 2 });
      detectLoop();
    }
    mode = 'camera'; hands = [];
    say('Show your hands and keep the balls up!');
    start();
  } catch (err) {
    console.error(err);
    say(`Camera or model failed (${err.message}). Check permission and internet, or play with the mouse.`);
  }
  $('camBtn').disabled = $('mouseBtn').disabled = false;
};

$('mouseBtn').onclick = () => {
  video.srcObject?.getTracks().forEach(track => track.stop());
  video.srcObject = null;
  mode = 'mouse'; hands = [];
  say('Move the mouse or your finger to keep the balls up.');
  start();
};

$('pauseBtn').onclick = togglePause;
$('muteBtn').onclick = () => {
  muted = !muted;
  $('muteBtn').textContent = muted ? 'Sound off' : 'Sound on';
};
document.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'p') togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) paused = true; });

canvas.addEventListener('pointermove', e => {
  if (mode !== 'mouse') return;
  const r = canvas.getBoundingClientRect();
  setHands([{ x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height }]);
});

requestAnimationFrame(frame);
