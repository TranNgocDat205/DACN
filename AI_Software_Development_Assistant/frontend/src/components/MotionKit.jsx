import React, { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

/**
 * Aurora Motion Kit
 * ------------------------------------------------------------------
 * Presentation-only helpers. Nothing here reads or writes application
 * data, talks to the API, or touches authentication state.
 *
 *  - AuroraRuntime ........ pointer light, scroll progress, card spotlight,
 *                           magnetic buttons, hero parallax, sticky header state
 *  - SplitWords ........... headline word-mask reveal (keeps text accessible)
 *  - runThemeTransition ... circular reveal between day / night themes
 *  - runPageTransition .... blur + slide cross-fade between workspace pages
 *
 * Every effect degrades silently for prefers-reduced-motion, touch devices
 * and browsers without the View Transitions API.
 */

const prefersReduced = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasFinePointer = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* last known pointer position — used as the origin of the theme reveal */
const pointer = { x: 0, y: 0, known: false };

const GLOW_TARGETS = [
  '.panel', '.stat-card', '.mc-panel', '.mc-metric', '.mc-ai-card',
  '.studio-tool', '.studio-recent-row', '.task-card', '.dp-account-card', '.dp-auth-panel',
  '.lp-feature-card', '.lp-process-step', '.lp-proof-stat', '.lp-why-visual',
  '.ap-kpi', '.ap-chart-panel', '.ap-insight', '.ap-ranking'
].join(',');

const MAGNETIC_TARGETS = [
  '.lp-button', '.lp-nav-login', '.lp-mobile-cta', '.dp-auth-submit',
  '.mc-primary', '.studio-top-action', '.dp-side-ai'
].join(',');

const OFFSCREEN_TARGETS = [
  '.dp-landing section', '.dp-landing footer', '.dp-landing .lp-marquee',
  '.main-content section', '.mc-hero', '.dp-auth-stage'
].join(',');

export function AuroraRuntime() {
  const lightRef = useRef(null);
  const progressRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const light = lightRef.current;
    const bar = progressRef.current;
    const reduced = prefersReduced();
    const fine = hasFinePointer();
    let raf = 0;
    let event = null;
    let magnet = null;
    let hero = null;
    let heroAt = 0;
    let lastCard = null;
    let lastPX = -1;
    let lastPY = -1;
    let lastHX = 9;
    let lastHY = 9;
    let scrollRaf = 0;
    let scrolled = false;
    let lastP = -1;

    const frame = (now) => {
      raf = 0;
      if (!event) return;
      const { clientX: x, clientY: y, target } = event;
      /* the light follows the pointer through a compositor-only transform — no custom
         property on :root, so nothing in the document is re-styled */
      if (light) light.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';

      if (target instanceof Element) {
        /* spotlight position inside the hovered card */
        const card = target.closest(GLOW_TARGETS);
        if (card) {
          const r = card.getBoundingClientRect();
          const px = Math.round(x - r.left);
          const py = Math.round(y - r.top);
          if (card !== lastCard || px !== lastPX || py !== lastPY) {
            card.style.setProperty('--px', px + 'px');
            card.style.setProperty('--py', py + 'px');
            lastCard = card; lastPX = px; lastPY = py;
          }
        }
        /* magnetic pull on primary actions */
        const m = target.closest(MAGNETIC_TARGETS);
        if (magnet && magnet !== m) releaseMagnet(magnet);
        if (m && !reduced) {
          const r = m.getBoundingClientRect();
          const dx = (x - (r.left + r.width / 2)) / r.width;
          const dy = (y - (r.top + r.height / 2)) / r.height;
          m.style.setProperty('--mag-x', (dx * 9).toFixed(1) + 'px');
          m.style.setProperty('--mag-y', (dy * 7).toFixed(1) + 'px');
          m.classList.add('is-magnetic');
          magnet = m;
        } else magnet = null;

        /* hero parallax: the variables are inherited by the whole hero subtree, so write
           them rarely (≈16 Hz) and only when they moved enough to matter */
        if (!reduced && now - heroAt > 60) {
          if (!hero || !hero.isConnected) hero = document.querySelector('.lp-hero, .dp-auth-experience, .mc-hero');
          if (hero) {
            const r = hero.getBoundingClientRect();
            if (y >= r.top && y <= r.bottom) {
              const hx = Math.round((((x - r.left) / r.width) * 2 - 1) * 40) / 40;
              const hy = Math.round((((y - r.top) / r.height) * 2 - 1) * 40) / 40;
              if (hx !== lastHX || hy !== lastHY) {
                hero.style.setProperty('--hx', hx);
                hero.style.setProperty('--hy', hy);
                lastHX = hx; lastHY = hy;
              }
              heroAt = now;
            }
          }
        }
      }
    };

    function releaseMagnet(node) {
      node.style.removeProperty('--mag-x');
      node.style.removeProperty('--mag-y');
      node.classList.remove('is-magnetic');
    }

    const onMove = (e) => {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.known = true;
      if (!fine) return;
      event = e;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onDown = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.known = true; };

    const applyScroll = () => {
      scrollRaf = 0;
      const max = root.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar && Math.abs(p - lastP) > 0.0005) {
        bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        lastP = p;
      }
      const now = window.scrollY > 24;
      if (now !== scrolled) {
        scrolled = now;
        if (now) root.setAttribute('data-scrolled', '');
        else root.removeAttribute('data-scrolled');
      }
    };
    const onScroll = () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(applyScroll); };

    /* regions scrolled out of view stop their CSS animations ([data-au-off] in the CSS):
       a long landing page otherwise keeps ~30 infinite animations ticking off-screen */
    const offIO = 'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
          for (const e of entries) e.target.toggleAttribute('data-au-off', !e.isIntersecting);
        }, { rootMargin: '160px 0px' })
      : null;
    const watched = new Set();
    let scanT = 0;
    const scan = () => {
      scanT = 0;
      if (!offIO) return;
      watched.forEach((el) => { if (!el.isConnected) { offIO.unobserve(el); watched.delete(el); } });
      document.querySelectorAll(OFFSCREEN_TARGETS).forEach((el) => {
        if (!watched.has(el)) { watched.add(el); offIO.observe(el); }
      });
    };
    const mo = new MutationObserver(() => { if (!scanT) scanT = window.setTimeout(scan, 300); });
    mo.observe(document.getElementById('root') || document.body, { childList: true, subtree: true });
    scan();

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    applyScroll();
    root.classList.add('aurora-on');

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(scrollRaf);
      window.clearTimeout(scanT);
      mo.disconnect();
      if (offIO) offIO.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      root.classList.remove('aurora-on');
      root.removeAttribute('data-scrolled');
    };
  }, []);

  return (
    <div className="aurora-fixed" aria-hidden="true">
      <span className="aurora-progress" ref={progressRef} />
      <span className="aurora-light" ref={lightRef} />
      <CursorFX />
    </div>
  );
}

/**
 * Splits a line into words wrapped in a clip mask so each word rises into view.
 * The visible words are aria-hidden; the heading carries the full aria-label.
 */
export function SplitWords({ text, start = 0, step = 70 }) {
  return (
    <>
      {text.split(' ').map((word, i, all) => (
        <React.Fragment key={i}>
          <b className="aw" aria-hidden="true">
            <b className="aw-i" style={{ '--aw-delay': start + i * step + 'ms' }}>{word}</b>
          </b>
          {i < all.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </>
  );
}

/* ---------- view transitions ---------- */

const canTransition = () =>
  typeof document !== 'undefined' &&
  typeof document.startViewTransition === 'function' &&
  !prefersReduced();

export function runThemeTransition(apply) {
  if (!canTransition()) { apply(); return; }
  const x = pointer.known ? pointer.x : window.innerWidth - 80;
  const y = pointer.known ? pointer.y : 40;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.setAttribute('data-vt', 'theme');
  let transition;
  try {
    transition = document.startViewTransition(() => { flushSync(apply); });
  } catch { root.removeAttribute('data-vt'); apply(); return; }
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 780, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {});
  transition.finished.finally(() => root.removeAttribute('data-vt'));
}

export function runPageTransition(apply, dir = 'down') {
  if (!canTransition()) { apply(); return; }
  const root = document.documentElement;
  root.setAttribute('data-vt', 'page');
  root.setAttribute('data-vt-dir', dir);
  let transition;
  try {
    transition = document.startViewTransition(() => { flushSync(apply); });
  } catch { root.removeAttribute('data-vt'); apply(); return; }
  transition.finished.finally(() => { root.removeAttribute('data-vt'); root.removeAttribute('data-vt-dir'); });
}

/** Entering the workspace: the old world recedes while the new one opens like a portal from the click. */
export function runPortalTransition(apply) {
  if (!canTransition()) { apply(); return; }
  const x = pointer.known ? pointer.x : window.innerWidth / 2;
  const y = pointer.known ? pointer.y : window.innerHeight / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.setAttribute('data-vt', 'portal');
  let transition;
  try { transition = document.startViewTransition(() => { flushSync(apply); window.scrollTo(0, 0); }); }
  catch { root.removeAttribute('data-vt'); apply(); return; }
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 1150, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {});
  transition.finished.finally(() => root.removeAttribute('data-vt'));
}

/* ---------- context-aware cursor ---------- */

const INTERACTIVE = 'a,button,[role="button"],[role="tab"],summary,select,label,.task-card,.lp-feature-card';

export function CursorFX() {
  const rootRef = React.useRef(null);
  useEffect(() => {
    if (!hasFinePointer() || prefersReduced()) return undefined;
    const el = rootRef.current; if (!el) return undefined;
    const ring = el.querySelector('.cfx-ring'); const dot = el.querySelector('.cfx-dot'); const label = el.querySelector('.cfx-label');
    let tx = -100; let ty = -100; let rx = -100; let ry = -100; let raf = 0; let shown = false;
    const loop = () => {
      rx += (tx - rx) * .2; ry += (ty - ry) * .2;
      ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      dot.style.transform = `translate3d(${tx}px,${ty}px,0)`;
      raf = Math.abs(tx - rx) + Math.abs(ty - ry) > .1 ? requestAnimationFrame(loop) : 0;
    };
    const onMove = (e) => {
      tx = e.clientX; ty = e.clientY;
      if (!shown) { shown = true; rx = tx; ry = ty; el.classList.add('is-on'); }
      const t = e.target instanceof Element ? e.target : null;
      let state = 'idle'; let text = '';
      if (t) {
        const named = t.closest('[data-cursor]');
        const hot = t.closest(INTERACTIVE);
        if (t.closest('input,textarea')) state = 'text';
        else if (hot) { state = 'link'; text = hot.getAttribute('data-cursor') || ''; }
        else if (named) { state = 'label'; text = named.getAttribute('data-cursor') || ''; }
      }
      if (el.dataset.state !== state) el.dataset.state = state;
      if (label.textContent !== text) label.textContent = text;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const onDown = () => el.classList.add('is-down');
    const onUp = () => el.classList.remove('is-down');
    const onLeave = () => { shown = false; el.classList.remove('is-on'); };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onDown); window.removeEventListener('pointerup', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);
  return <div className="cfx" ref={rootRef} data-state="idle" aria-hidden="true"><i className="cfx-ring"><span className="cfx-label"/></i><i className="cfx-dot"/></div>;
}
