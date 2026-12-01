import { $, $$, vcard, fixThumbs, openVideo } from './site.js';
import { QA, REVIEWS, GOOGLE, VIDEOS, LINKS } from './data.js';

const STAR = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.3 5.5 22l1.7-7.4L1.5 9.6 9 8.9z"/></svg>';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const onView = (el, fn, opts = {}) => new IntersectionObserver((es, io) => es.forEach((e) => {
  if (e.isIntersecting) { fn(e.target, true); if (opts.once !== false) io.unobserve(e.target); } else if (opts.once === false) fn(e.target, false);
}), { threshold: opts.t ?? 0.25, rootMargin: opts.m ?? '0px' }).observe(el);

// ---------- the control line: a running trace of disease activity ----------
// c = 0 is a flare (big, sudden swings), c = 1 is in control (a steady line in the controlled range)
function makeTrace(canvas, o = {}) {
  const ctx = canvas.getContext('2d');
  const N = o.n || 220, buf = new Float32Array(N);
  let W = 0, H = 0, dpr = 1, ph = 0, burst = 0, acc = 0, c = o.c ?? 0, run = false, raf = 0, onFrame = null;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; draw(); };
  const BAND = o.band ?? 0.8;
  function sample() {
    ph += 0.17;
    const wave = Math.sin(ph * 0.9) * 0.5 + Math.sin(ph * 2.3 + 1.3) * 0.3 + Math.sin(ph * 4.7 + 0.4) * 0.18 + (Math.random() - 0.5) * 0.28;
    if (Math.random() < 0.06 * (1 - c)) burst = 0.7 + Math.random() * 0.6;
    burst *= 0.85;
    const k = 1 - c, amp = k * k * 0.34 + 0.018, base = 0.44 + c * (BAND - 0.44);
    return Math.min(0.96, Math.max(0.05, base - wave * amp - burst * k * 0.5));
  }
  for (let i = 0; i < N; i++) buf[i] = sample();
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (o.showBand !== false && c > 0.02) {
      ctx.fillStyle = `rgba(29,34,39,${0.07 * c})`;
      ctx.fillRect(0, (BAND - 0.07) * H, W, 0.14 * H);
      ctx.globalAlpha = Math.min(1, c * 1.4);
      ctx.font = '500 12px "IBM Plex Sans", sans-serif'; ctx.fillStyle = '#4a535c'; ctx.textAlign = 'right';
      ctx.fillText('Controlled range', W - 16, (BAND + 0.07) * H - 8);
      ctx.globalAlpha = 1;
    }
    const step = W / (N - 1);
    const path = () => {
      ctx.beginPath(); ctx.moveTo(0, buf[0] * H);
      for (let i = 1; i < N - 1; i++) { const x = i * step, y = buf[i] * H; ctx.quadraticCurveTo(x, y, x + step / 2, (y + buf[i + 1] * H) / 2); }
      ctx.lineTo(W, buf[N - 1] * H);
    };
    ctx.lineJoin = ctx.lineCap = 'round';
    if (o.halo !== false) { path(); ctx.strokeStyle = 'rgba(251,248,245,.9)'; ctx.lineWidth = 11; ctx.stroke(); }
    path(); ctx.strokeStyle = o.color || mix('#d13a35', '#a3241f', c); ctx.lineWidth = o.width || 3.2; ctx.stroke();
    if (o.head !== false) {
      const y = buf[N - 1] * H;
      ctx.beginPath(); ctx.arc(W - 4, y, 7, 0, 7); ctx.fillStyle = '#fbf8f5'; ctx.fill();
      ctx.beginPath(); ctx.arc(W - 4, y, 4.5, 0, 7); ctx.fillStyle = mix('#d13a35', '#1d2227', c); ctx.fill();
    }
  }
  function frame() {
    acc += o.speed || 1.1;
    while (acc >= 1) { buf.copyWithin(0, 1); buf[N - 1] = sample(); acc -= 1; }
    onFrame?.();
    draw();
    if (run) raf = requestAnimationFrame(frame);
  }
  new ResizeObserver(size).observe(canvas); size();
  onView(canvas, (_, vis) => { if (still) return; if (vis && !run) { run = true; raf = requestAnimationFrame(frame); } else if (!vis) { run = false; cancelAnimationFrame(raf); } }, { once: false, t: 0 });
  return {
    set c(v) { c = v; }, get c() { return c; },
    tick(fn) { onFrame = fn; },
    settle() { for (let i = 0; i < N; i++) buf[i] = sample(); draw(); },
  };
}
function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

// hero: the flare sits over daily life as a veil of inflamed red.
// The slider controls it for the whole picture; a cursor or finger calms it where it passes,
// and that local calm fades back while the disease is not under control.
function makeFlare(canvas, cards) {
  const ctx = canvas.getContext('2d');
  const mask = document.createElement('canvas'), mx = mask.getContext('2d');
  let W = 0, H = 0, dpr = 1, rects = [], c = 0, run = false, raf = 0, onFrame = null, t0 = performance.now();
  const blobs = Array.from({ length: 22 }, (_, i) => ({ x: (i % 11) / 10 + (Math.random() - 0.5) * 0.08, y: i < 11 ? 0.3 + Math.random() * 0.2 : 0.65 + Math.random() * 0.25, r: 0.07 + Math.random() * 0.1, p: Math.random() * 6.3, s: 0.5 + Math.random() }));
  const P = { x: 0, y: 0, tx: 0, ty: 0, on: false };
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr; mask.width = Math.ceil(W / 2); mask.height = Math.ceil(H / 2);
    const s = canvas.getBoundingClientRect();
    rects = cards.map((el) => { const r = el.getBoundingClientRect(); return [r.left - s.left, r.top - s.top, r.width, r.height]; });
    draw(performance.now());
  }
  function draw(now) {
    if (!W) return;
    const t = (now - t0) / 1000, k = 1 - c;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (k < 0.005) return;
    ctx.save();
    ctx.beginPath(); rects.forEach(([x, y, w, h]) => ctx.roundRect(x, y, w, h, 16)); ctx.clip();
    // washed-out veil: life is there, but muted
    ctx.fillStyle = `rgba(243,236,231,${0.5 * k})`; ctx.fillRect(0, 0, W, H);
    // inflamed patches that swell and pulse
    const R = Math.max(W, H);
    for (const b of blobs) {
      const pulse = 1 + 0.14 * Math.sin(t * 1.6 * b.s + b.p);
      const x = (b.x + Math.sin(t * 0.25 * b.s + b.p) * 0.02) * W, y = (b.y + Math.cos(t * 0.3 * b.s + b.p) * 0.03) * H;
      const r = b.r * R * pulse * (0.35 + 0.65 * k);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(196,44,40,${0.5 * k})`); g.addColorStop(0.45, `rgba(209,58,53,${0.24 * k})`); g.addColorStop(1, 'rgba(209,58,53,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // where the pointer has been, the flare is calm for a while
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0, W, H);
    ctx.restore();
  }
  function paint() {
    // calm fades back slowly: the flare returns unless it is controlled
    mx.globalCompositeOperation = 'destination-out';
    mx.fillStyle = 'rgba(0,0,0,0.012)'; mx.fillRect(0, 0, mask.width, mask.height);
    mx.globalCompositeOperation = 'source-over';
    if (!P.on) return;
    const ox = P.x, oy = P.y;
    P.x += (P.tx - P.x) * 0.35; P.y += (P.ty - P.y) * 0.35;
    const r = Math.max(60, Math.min(W, H) * 0.22) / 2;
    // stamp along the path so a quick sweep leaves an unbroken trail
    const d = Math.hypot(P.x - ox, P.y - oy) / 2, n = Math.max(1, Math.ceil(d / (r * 0.3)));
    for (let i = 1; i <= n; i++) {
      const x = (ox + (P.x - ox) * i / n) / 2, y = (oy + (P.y - oy) * i / n) / 2;
      const g = mx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${0.45 / Math.sqrt(n)})`); g.addColorStop(0.55, `rgba(0,0,0,${0.22 / Math.sqrt(n)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      mx.fillStyle = g; mx.beginPath(); mx.arc(x, y, r, 0, 7); mx.fill();
    }
  }
  function frame(now) { paint(); onFrame?.(); draw(now); if (run) raf = requestAnimationFrame(frame); }
  const stage = canvas.parentElement;
  const move = (e) => { const s = canvas.getBoundingClientRect(); P.tx = e.clientX - s.left; P.ty = e.clientY - s.top; if (!P.on) { P.x = P.tx; P.y = P.ty; } P.on = true; };
  stage.addEventListener('pointermove', move, { passive: true });
  stage.addEventListener('pointerdown', move, { passive: true });
  stage.addEventListener('pointerleave', () => { P.on = false; });
  stage.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') P.on = false; });
  new ResizeObserver(size).observe(canvas); size();
  onView(canvas, (_, vis) => { if (vis && !run) { run = true; raf = requestAnimationFrame(frame); } else if (!vis) { run = false; cancelAnimationFrame(raf); } }, { once: false, t: 0 });
  return {
    set c(v) { c = v; }, get c() { return c; },
    tick(fn) { onFrame = fn; },
    calmed() { return P.on; },
    clear() { mx.clearRect(0, 0, mask.width, mask.height); },
    redraw() { draw(performance.now()); },
  };
}

(() => {
  const cards = $$('#moments .mo');
  const flare = makeFlare($('#flare'), cards);
  const ctrl = $('#ctrl'), lbl = $('#actLbl'), sub = $('#actSub'), hint = $('#hint');
  const moments = cards.map((el) => ({ el, at: +el.dataset.at }));
  const states = [
    ['Flaring', 'Red, thick patches with heavy white scales.'],
    ['Settling', 'Treatment starts to calm the inflammation.'],
    ['In control', 'A normal and happy life, with the disease under control.'],
  ];
  let target = 0, cur = 0, user = false, shown = -1, autoId = 0;
  function apply() {
    const s = cur < 0.35 ? 0 : cur < 0.78 ? 1 : 2;
    if (s !== shown) {
      if (user && shown !== -1) navigator.vibrate?.(8);
      shown = s; lbl.textContent = states[s][0]; lbl.dataset.s = s; sub.textContent = states[s][1];
      ctrl.setAttribute('aria-valuetext', states[s][0]);
    }
    moments.forEach((m) => m.el.classList.toggle('on', cur >= m.at));
    ctrl.style.setProperty('--knob', mix('#d13a35', '#1d2227', cur));
    if (!user) ctrl.value = Math.round(cur * 100);
  }
  flare.tick(() => { cur += (target - cur) * (still ? 1 : 0.06); flare.c = cur; apply(); });
  ctrl.addEventListener('input', () => { user = true; cancelAnimationFrame(autoId); target = ctrl.value / 100; hint.classList.add('gone'); if (still) { cur = target; flare.c = cur; flare.redraw(); apply(); } });
  function play(delay) {
    cancelAnimationFrame(autoId); user = false; flare.clear();
    target = cur = 0; flare.c = 0; apply(); flare.redraw();
    if (still) { target = cur = 1; flare.c = 1; apply(); flare.redraw(); return; }
    const start = performance.now() + delay, D = 5200;
    const run = (now) => {
      if (user) return;
      const k = Math.max(0, Math.min(1, (now - start) / D));
      target = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      if (k < 1) autoId = requestAnimationFrame(run);
    };
    autoId = requestAnimationFrame(run);
  }
  $('#replay').addEventListener('click', () => { play(900); hint.classList.remove('gone'); });
  // the flare holds for a moment on first load, long enough to try calming it by hand
  play(2600);
})();

// booking band: the same line, steady
makeTrace($('#bookTrace'), { c: 1, color: 'rgba(255,255,255,.9)', halo: false, showBand: false, band: 0.9, width: 2.4, speed: 0.8 });

// ---------- WPD line fills in as you scroll ----------
(() => {
  const lines = $$('#under .fill');
  const g = window.gsap, ST = window.ScrollTrigger;
  if (still || !g || !ST) { lines.forEach((l) => l.style.setProperty('--p', '100%')); return; }
  g.registerPlugin(ST);
  lines.forEach((l) => ST.create({ trigger: l, start: 'top 88%', end: 'top 45%', scrub: 0.4, onUpdate: (s) => l.style.setProperty('--p', (s.progress * 100).toFixed(1) + '%') }));
})();

// photos ease in as they arrive
$$('.rv-img').forEach((el) => onView(el, (e) => e.classList.add('in'), { t: 0.15 }));

// ---------- conditions: tabs that walk through by themselves until touched ----------
(() => {
  const box = $('.cond-box'), tabs = $$('#condTabs [role=tab]'), panels = $$('.cond-panels .cp');
  let cur = 0, stopped = still;
  function sel(i, focus) {
    cur = (i + tabs.length) % tabs.length;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === cur); t.tabIndex = k === cur ? 0 : -1; });
    panels.forEach((p, k) => { p.hidden = k !== cur; });
    if (focus) tabs[cur].focus();
  }
  const stop = () => { stopped = true; box.classList.remove('auto'); };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { stop(); sel(i); });
    t.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (d) { e.preventDefault(); stop(); sel(cur + d, true); }
      if (e.key === 'Home') { e.preventDefault(); stop(); sel(0, true); }
      if (e.key === 'End') { e.preventDefault(); stop(); sel(tabs.length - 1, true); }
    });
    t.querySelector('i').addEventListener('animationend', () => { if (!stopped) sel(cur + 1); });
  });
  onView(box, (_, vis) => { if (!stopped) box.classList.toggle('auto', vis); }, { once: false, t: 0.35 });
})();

// ---------- biologic explainer ----------
(() => {
  const fig = $('#bio'), lbl = $('#bioLbl'); let touched = false;
  const set = (m) => { fig.dataset.mode = m; lbl.textContent = m === 'on' ? 'Low' : 'High'; $$('.seg2 button', fig).forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === m)); };
  $$('.seg2 button', fig).forEach((b) => b.addEventListener('click', () => { touched = true; set(b.dataset.m); }));
  onView(fig, () => setTimeout(() => { if (!touched) set('on'); }, 2200), { t: 0.5 });
})();

// ---------- fair price scale ----------
onView($('#scale'), (e) => e.classList.add('in'), { t: 0.6 });

// ---------- look beyond your skin (3D body) ----------
const steps = $$('#steps .step');
const dots = $('#dots');
steps.forEach((s, i) => {
  const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', s.querySelector('h3').textContent);
  d.addEventListener('click', () => goStep(i)); dots.appendChild(d);
});
let cur = -1, st = null;
let body = { setStep() {} };
new IntersectionObserver(async ([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  const { initBody } = await import('./body3d.js');
  body = initBody($('#body3d'), $('#marks'), (i) => goStep(i));
  body.setStep(Math.max(0, cur));
}, { rootMargin: '900px 0px' }).observe($('#beyond'));
function showStep(i) {
  if (i === cur) return; cur = i;
  steps.forEach((s, k) => s.classList.toggle('on', k === i));
  $$('button', dots).forEach((d, k) => d.classList.toggle('on', k === i));
  body.setStep(i);
}
let lock = null, lockTimer = 0;
const unlock = () => { lock = null; clearTimeout(lockTimer); };
['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));
function goStep(i) {
  showStep(i);
  if (!st) return;
  lock = i; clearTimeout(lockTimer); lockTimer = setTimeout(unlock, 1600);
  const y = st.start + (st.end - st.start) * ((i + 0.5) / steps.length);
  scrollTo({ top: y, behavior: 'smooth' });
}
showStep(0);
(() => {
  const g = window.gsap, ST = window.ScrollTrigger; if (!g || !ST) return;
  g.registerPlugin(ST);
  st = ST.create({
    trigger: '#beyond', start: 'top top', end: () => '+=' + innerHeight * steps.length * 0.8,
    pin: '#beyond .pin', pinSpacing: true, anticipatePin: 1,
    onUpdate: (self) => {
      const i = Math.min(steps.length - 1, Math.floor(self.progress * steps.length));
      if (lock !== null) { if (i === lock) unlock(); return; }
      showStep(i);
    },
  });
  addEventListener('load', () => ST.refresh());
})();

// ---------- Q&A ----------
const qa = $('#qaGrid');
qa.innerHTML = QA.map((q, i) => i === 0
  ? `<button class="qcard big" data-q="${i}" type="button"><img src="https://i.ytimg.com/vi/${q.id}/oar2.jpg" alt="" loading="lazy"><div class="pad"><span class="q">${q.q}</span><span class="play"><i></i>Watch the answer</span></div></button>`
  : `<button class="qcard" data-q="${i}" type="button"><span class="q">${q.q}</span><span class="play"><i></i>Answer</span></button>`).join('')
  + `<a class="qcard ask" href="${LINKS.line}" target="_blank" rel="noopener"><span class="q">Another question? Ask the doctor on LINE.</span><span class="play"><i></i>@valorclinic</span></a>`;
qa.addEventListener('click', (e) => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  const q = QA[+b.dataset.q];
  openVideo({ yt: q.id, vertical: true, html: `<div class="kicker">Psoriasis Q&amp;A</div><h3>${q.q}</h3><p>${q.a}</p><div class="by">Assoc. Prof. Premjit Juntongjin, board-certified dermatologist</div><a class="btn btn-line" href="${LINKS.line}" target="_blank" rel="noopener">Ask on LINE</a>` });
});

// ---------- Google reviews ----------
$('#gStars').innerHTML = STAR.repeat(5);
$('#gRate').textContent = GOOGLE.rating; $('#gCount').textContent = GOOGLE.count;
$('#gLink').href = LINKS.reviews; $('#gbLink').href = LINKS.reviews;
const rv = (r) => `<article class="rv"><div class="top"><span class="ini">${r.name.trim()[0].toUpperCase()}</span><div><b>${r.name}</b><small>${r.when}</small></div></div><span class="stars">${STAR.repeat(r.stars)}</span><p>${r.text}</p></article>`;
const row = $('#rvRow');
row.innerHTML = REVIEWS.map(rv).join('');
const stepW = () => row.firstElementChild.getBoundingClientRect().width + 16;
$('#rvPrev').addEventListener('click', () => row.scrollBy({ left: -stepW(), behavior: 'smooth' }));
$('#rvNext').addEventListener('click', () => row.scrollBy({ left: stepW(), behavior: 'smooth' }));

// ---------- videos ----------
const top = ['qIHhYvWqi2I', 'SKEZ26F6Dy8', '_o6Q7lav_sI', 'yuEoaf8AX5c', 'eaRhtunzobY'];
$('#vwall').innerHTML = top.map((id, i) => vcard(VIDEOS.find((v) => v.id === id), '', i ? 'hqdefault' : 'maxresdefault')).join('');

fixThumbs(document);
