/**
 * stillpoint — box-breathing focus coach.
 *
 * This module is both the browser app and the testable core: pure logic is
 * exported at the top; DOM wiring runs only when a document exists, so
 * node:test can import this file directly.
 */

// ---------------------------------------------------------------- patterns

/** Each pattern: four phase durations in seconds — inhale, hold, exhale, hold.
 * A zero-length phase is skipped. */
export const PATTERNS = {
  box: { name: 'Box', phases: [4, 4, 4, 4], hint: '4 · 4 · 4 · 4' },
  relax: { name: '4-7-8', phases: [4, 7, 8, 0], hint: '4 · 7 · 8' },
  coherent: { name: 'Coherent', phases: [5.5, 0, 5.5, 0], hint: '5.5 · 5.5' },
};

export const PHASE_WORDS = ['breathe in', 'hold', 'breathe out', 'hold'];

/** Total seconds for one full cycle of a pattern. */
export function cycleLength(phases) {
  return phases.reduce((a, b) => a + b, 0);
}

/**
 * Where in the pattern a session is at `t` seconds.
 * @returns {{index: number, progress: number, cycle: number}} phase index
 * (0–3, zero-length phases never returned), progress through it (0–1), and
 * which cycle we're on (0-based).
 */
export function phaseAt(phases, t) {
  const cycle = cycleLength(phases);
  if (cycle <= 0) return { index: 0, progress: 0, cycle: 0 };
  const n = Math.floor(t / cycle);
  let rem = t - n * cycle;
  for (let i = 0; i < phases.length; i++) {
    if (phases[i] <= 0) continue;
    if (rem < phases[i]) return { index: i, progress: rem / phases[i], cycle: n };
    rem -= phases[i];
  }
  return { index: lastActivePhase(phases), progress: 1, cycle: n };
}

function lastActivePhase(phases) {
  for (let i = phases.length - 1; i >= 0; i--) if (phases[i] > 0) return i;
  return 0;
}

/**
 * Lung fullness 0–1 at a phase position: inhale ramps up, top hold stays
 * full, exhale ramps down, bottom hold stays empty.
 */
export function fullnessAt(index, progress) {
  if (index === 0) return progress;
  if (index === 1) return 1;
  if (index === 2) return 1 - progress;
  return 0;
}

/**
 * Position of the tracer dot on the box perimeter, in unit-square space
 * (0,0 = bottom-left, y up). One edge per phase: left ↑ inhale, top → hold,
 * right ↓ exhale, bottom ← hold. Zero-length phases still map to their
 * corner so the dot never teleports mid-edge.
 */
export function dotAt(index, progress) {
  if (index === 0) return { x: 0, y: progress };
  if (index === 1) return { x: progress, y: 1 };
  if (index === 2) return { x: 1, y: 1 - progress };
  return { x: 1 - progress, y: 0 };
}

// ---------------------------------------------------------------- sessions

/** Local YYYY-MM-DD. */
export function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Current daily streak given session day-keys: consecutive days ending
 * today or yesterday (an unbroken chain you could still extend tonight).
 */
export function streak(dayKeys, today) {
  const days = new Set(dayKeys);
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1); // yesterday counts
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

/** "3:00" for 180, "0:45" for 45. */
export function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function loadSessions(storage) {
  try {
    const parsed = JSON.parse(storage.getItem('stillpoint.sessions'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSession(storage, session) {
  const sessions = loadSessions(storage);
  sessions.push(session);
  try {
    storage.setItem('stillpoint.sessions', JSON.stringify(sessions));
  } catch {
    // Storage full or blocked — the session still happened; breathe on.
  }
  return sessions;
}

// ---------------------------------------------------------------- app

if (typeof document !== 'undefined') {
  const $ = (sel) => document.querySelector(sel);

  const els = {
    setup: $('#setup'),
    live: $('#live'),
    done: $('#done'),
    patterns: $('#patterns'),
    durations: $('#durations'),
    begin: $('#begin'),
    end: $('#end'),
    again: $('#again'),
    phaseWord: $('#phase-word'),
    clock: $('#clock'),
    box: $('#breath-box'),
    dot: $('#tracer'),
    edge: $('#edge-trace'),
    summary: $('#done-summary'),
    streakLine: $('#streak-line'),
  };

  let patternKey = 'box';
  let durationSec = 180;
  let raf = null;
  let startedAt = null;
  let startedDay = null;
  let sessionTimer = null;
  // Live MediaQueryList (not a load-time snapshot) so an OS-level toggle
  // mid-session takes effect.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Resolve storage once behind try/catch: with "block all cookies", the
  // bare localStorage identifier itself throws SecurityError.
  const store = (() => {
    try {
      return window.localStorage;
    } catch {
      return null; // no persistence — the sit still works
    }
  })();

  function show(view) {
    for (const v of [els.setup, els.live, els.done]) v.hidden = v !== view;
  }

  function renderStreak() {
    const sessions = loadSessions(store);
    const n = streak(sessions.map((s) => s.day), new Date());
    const minutes = Math.round(sessions.reduce((a, s) => a + s.seconds, 0) / 60);
    els.streakLine.textContent =
      sessions.length === 0
        ? 'Your first sit is the whole practice.'
        : `${n} day streak · ${sessions.length} sit${sessions.length === 1 ? '' : 's'} · ${minutes} quiet minute${minutes === 1 ? '' : 's'}`;
  }

  function selectChip(group, value) {
    for (const b of group.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.value === String(value)));
    }
  }

  els.patterns.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    patternKey = b.dataset.value;
    selectChip(els.patterns, patternKey);
  });

  els.durations.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    durationSec = Number(b.dataset.value);
    selectChip(els.durations, durationSec);
  });

  function frame(now) {
    const t = (now - startedAt) / 1000;
    const phases = PATTERNS[patternKey].phases;
    const { index, progress } = phaseAt(phases, t);
    const fullness = fullnessAt(index, progress);
    const { x, y } = dotAt(index, progress);

    // Only mutate the aria-live region on real phase changes — a write per
    // frame replaces the text node ~60×/s and spams screen readers.
    const word = PHASE_WORDS[index];
    if (els.phaseWord.textContent !== word) els.phaseWord.textContent = word;
    els.clock.textContent = fmtClock(durationSec - t);

    // SVG unit-square → viewBox coords (inset 20, size 160, y flipped).
    const px = 20 + x * 160;
    const py = 180 - y * 160;
    els.dot.setAttribute('cx', px);
    els.dot.setAttribute('cy', py);

    if (!reducedMotion.matches) {
      els.box.style.transform = `scale(${0.94 + fullness * 0.12})`;
    } else {
      els.box.style.transform = '';
    }
    els.box.dataset.phase = index;

    raf = requestAnimationFrame(frame);
  }

  function begin() {
    show(els.live);
    els.end.focus();
    // Paint the first state synchronously — waiting for the first rAF lets
    // the markup's placeholder clock flash for a frame.
    els.phaseWord.textContent = PHASE_WORDS[0];
    els.clock.textContent = fmtClock(durationSec);
    // Credit a midnight-straddling sit to the night it began, not the
    // morning the timer fired — else the streak silently breaks.
    startedDay = dayKey(new Date());
    startedAt = performance.now();
    raf = requestAnimationFrame(frame);
    sessionTimer = setTimeout(() => finish(true), durationSec * 1000);
  }

  function stopEngine() {
    cancelAnimationFrame(raf);
    clearTimeout(sessionTimer);
  }

  function finish(completed) {
    stopEngine();
    const seconds = Math.min(durationSec, Math.round((performance.now() - startedAt) / 1000));
    if (seconds >= 30) {
      saveSession(store, { day: startedDay, seconds, pattern: patternKey });
    }
    els.summary.textContent = completed
      ? `${fmtClock(seconds)} of ${PATTERNS[patternKey].name.toLowerCase()} breathing. Well sat.`
      : seconds >= 30
        ? `${fmtClock(seconds)} — an honest start counts.`
        : 'Even one breath is not nothing.';
    renderStreak();
    show(els.done);
    els.again.focus();
  }

  els.begin.addEventListener('click', begin);
  els.end.addEventListener('click', () => finish(false));
  els.again.addEventListener('click', () => show(els.setup));

  // Enter activates buttons on keydown, and begin()/finish() move focus to
  // the next button synchronously — swallow key auto-repeat so holding
  // Enter can't click through Begin → end early → Sit again in one press.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
  });

  selectChip(els.patterns, patternKey);
  selectChip(els.durations, durationSec);
  renderStreak();
  show(els.setup);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
