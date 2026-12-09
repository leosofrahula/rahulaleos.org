/* ============================================================
   LEO CLUB OF RAHULA COLLEGE — intro emblem reveal
   Runs on the first page load of a session, then gets out of the way.
   Skippable by click / key, and disabled for reduced-motion users.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'rl_intro_seen';
  const DURATION = 3050;      // ms until the curtain starts lifting
  const root = document.documentElement;

  // Reduced motion, or already seen this session → do nothing at all.
  let seen = false;
  try { seen = sessionStorage.getItem(KEY) === '1'; } catch (e) { /* storage blocked → play it */ }
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Keep mobile browsing instant — the reveal is a desktop treat.
  const smallScreen = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
  if (seen || reduce || smallScreen) return;

  // Lock the page immediately so the hero never flashes before the curtain
  root.classList.add('intro-on');

  const LETTERS = [
    ['R', 1.35], ['A', 1.42], ['H', 1.49], ['U', 1.56], ['L', 1.63], ['A', 1.70],
    ['', 0],
    ['L', 1.88], ['E', 1.95], ['O', 2.02], ['S', 2.09],
  ];

  const rays = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * 30).toString();
    return `<line class="intro__ray" style="--a:${angle}deg;animation-delay:${(1.05 + i * 0.045).toFixed(2)}s"
              x1="120" y1="8" x2="120" y2="26"></line>`;
  }).join('');

  const word = LETTERS.map(([ch, delay]) =>
    ch === ''
      ? '<span class="sp"></span>'
      : `<span style="animation-delay:${delay}s">${ch}</span>`
  ).join('');

  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('role', 'presentation');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <div class="intro__glow"></div>
    <div class="intro__stage">
      <svg class="intro__ring" viewBox="0 0 240 240" aria-hidden="true">
        <defs>
          <linearGradient id="introRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FBE3A6"/>
            <stop offset="45%" stop-color="#F5B325"/>
            <stop offset="100%" stop-color="#E8A20C"/>
          </linearGradient>
        </defs>
        <circle class="intro__ring__track" cx="120" cy="120" r="105"></circle>
        <circle class="intro__ring__inner" cx="120" cy="120" r="118"></circle>
        ${rays}
        <circle class="intro__ring__draw" cx="120" cy="120" r="105"></circle>
      </svg>
      <div class="intro__emblem">
        <img src="/assets/img/leo-logo.png" alt="">
        <span class="intro__shine"></span>
      </div>
    </div>
    <div class="intro__word">${word}</div>
    <div class="intro__tag">Embrace Humanity</div>
    <div class="intro__bar"><i></i></div>
    <div class="intro__skip">Click to skip</div>`;
  let mounted = false;
  let finished = false;

  function mount() {
    if (mounted || finished) return;
    if (!document.body) return;      // body not parsed yet
    document.body.appendChild(el);
    mounted = true;
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });

  function finish() {
    if (finished) return;
    finished = true;
    el.classList.add('intro--done');
    try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ }
    window.setTimeout(() => {
      el.remove();
      root.classList.remove('intro-on');
    }, 1000);
  }

  // Curtain lifts, then the hero (already loading behind it) is revealed.
  const timer = window.setTimeout(finish, DURATION);

  // Skip on click / key / scroll intent
  const skip = () => { window.clearTimeout(timer); finish(); };
  el.addEventListener('click', skip);
  window.addEventListener('keydown', skip, { once: true });
  window.addEventListener('wheel', skip, { once: true, passive: true });
  window.addEventListener('touchstart', skip, { once: true, passive: true });

  // Never trap the user if something goes wrong
  window.setTimeout(() => { if (!mounted) { root.classList.remove('intro-on'); return; } if (!finished) finish(); }, 6000);
})();
