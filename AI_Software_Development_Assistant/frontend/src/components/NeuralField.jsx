import React, { useEffect, useRef } from 'react';

/**
 * NeuralField — a living Requirement → Story → Task graph drawn on <canvas>.
 *
 *  mode="hero"     free physics, reacts to the cursor, click sends a pulse down the graph
 *  mode="story"    nodes glide between five layouts driven by progressRef (0…1):
 *                  chaos → clusters (+conflict) → sprint board → traced tree (+impact) → shipped ring
 *  mode="project"  same physics, but built from the real requirements / stories / tasks
 *
 * Presentation only. No network, no storage, no auth. Pauses off-screen and when the tab is hidden.
 */

const PALETTE_VARS = ['--nf-req', '--nf-story', '--nf-task', '--nf-done', '--nf-line', '--nf-conflict'];
const FALLBACK = {
  '--nf-req': '155,140,255', '--nf-story': '94,224,194', '--nf-task': '255,179,138',
  '--nf-done': '206,241,127', '--nf-line': '226,232,255', '--nf-conflict': '255,110,120'
};
const BASE_R = { REQ: 7.5, STORY: 5.2, TASK: 3.6, DONE: 4.2 };
const TYPE_VAR = { REQ: '--nf-req', STORY: '--nf-story', TASK: '--nf-task', DONE: '--nf-done' };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const rng = (seed) => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- graph builders ---------- */

function demoGraph(reqCount = 6, extraTasks = 0, seed = 11) {
  const rnd = rng(seed);
  const nodes = []; const edges = [];
  const add = (n) => { n.id = nodes.length; n.seed = rnd() * 100; n.flashAt = -1; n.flashKey = 'REQ'; n.ox = 0; n.oy = 0; nodes.push(n); return n; };
  for (let i = 0; i < reqCount; i++) {
    const r = add({ type: 'REQ', depth: 0, group: i, label: 'REQ-' + String(i + 1).padStart(3, '0') });
    for (let j = 0; j < 2; j++) {
      const s = add({ type: 'STORY', depth: 1, group: i, parent: r.id });
      edges.push([r.id, s.id]);
      for (let k = 0; k < 2; k++) {
        const t = add({ type: 'TASK', depth: 2, group: i, parent: s.id });
        edges.push([s.id, t.id]);
      }
    }
  }
  for (let i = 0; i < extraTasks; i++) add({ type: 'TASK', depth: 2, group: -1, orphan: true });
  return { nodes, edges };
}

function projectGraph(data) {
  const rnd = rng(5);
  const nodes = []; const edges = [];
  const add = (n) => { n.id = nodes.length; n.seed = rnd() * 100; n.flashAt = -1; n.flashKey = 'REQ'; n.ox = 0; n.oy = 0; nodes.push(n); return n; };
  const reqMap = new Map(); const storyMap = new Map();
  (data.requirements || []).slice(0, 36).forEach((r, i) => {
    reqMap.set(r.id, add({ type: 'REQ', depth: 0, group: i, label: 'REQ-' + String(r.id).padStart(3, '0') }));
  });
  (data.stories || []).slice(0, 56).forEach((s) => {
    const p = reqMap.get(s.requirementId);
    const n = add({ type: 'STORY', depth: 1, group: p ? p.group : -1, parent: p ? p.id : undefined });
    storyMap.set(s.id, n); if (p) edges.push([p.id, n.id]);
  });
  (data.tasks || []).slice(0, 90).forEach((t) => {
    const p = storyMap.get(t.storyId);
    const n = add({ type: t.status === 'DONE' ? 'DONE' : 'TASK', depth: 2, group: p ? p.group : -1, parent: p ? p.id : undefined });
    if (p) edges.push([p.id, n.id]);
  });
  if (nodes.length < 4) return null;
  return { nodes, edges };
}

/* ---------- story layouts (computed in canvas px) ---------- */

function storyLayouts(graph, W, H) {
  const portrait = W < 760;
  const area = portrait
    ? { x0: W * .08, x1: W * .92, y0: H * .16, y1: H * .52 }
    : { x0: W * .42, x1: W * .94, y0: H * .27, y1: H * .84 };
  const aw = area.x1 - area.x0; const ah = area.y1 - area.y0;
  const cx = area.x0 + aw / 2; const cy = area.y0 + ah / 2;
  const N = graph.nodes.length; const rnd = rng(3);

  const chaos = graph.nodes.map(() => ({ x: lerp(W * .04, W * .96, rnd()), y: lerp(H * .06, H * .94, rnd()) }));

  /* clusters: each requirement owns a small constellation */
  const cols = 3; const rows = 2;
  const clusters = new Array(N);
  const reqs = graph.nodes.filter((n) => n.type === 'REQ');
  const rScale = Math.min(aw / cols, ah / rows);
  reqs.forEach((r, i) => {
    const ccx = area.x0 + aw * ((i % cols) + .5) / cols; const ccy = area.y0 + ah * (Math.floor(i / cols) + .5) / rows;
    clusters[r.id] = { x: ccx, y: ccy };
    const kids = graph.nodes.filter((n) => n.group === r.group && n.type === 'STORY');
    kids.forEach((s, j) => {
      const a = (j / Math.max(1, kids.length)) * Math.PI * 2 + i * 1.1;
      clusters[s.id] = { x: ccx + Math.cos(a) * rScale * .27, y: ccy + Math.sin(a) * rScale * .27 };
      const tk = graph.nodes.filter((n) => n.parent === s.id);
      tk.forEach((t, k) => {
        const b = a + (k === 0 ? -.55 : .55);
        clusters[t.id] = { x: clusters[s.id].x + Math.cos(b) * rScale * .17, y: clusters[s.id].y + Math.sin(b) * rScale * .17 };
      });
    });
  });
  graph.nodes.forEach((n) => { if (!clusters[n.id]) clusters[n.id] = { x: lerp(area.x0, area.x1, rnd()), y: lerp(area.y0, area.y1, rnd()) }; });

  /* sprint board: epics + stories on a rail, tasks in four columns */
  const board = new Array(N);
  const rail = graph.nodes.filter((n) => n.depth < 2);
  rail.forEach((n, i) => { board[n.id] = { x: lerp(area.x0 + aw * .04, area.x1 - aw * .04, i / Math.max(1, rail.length - 1)), y: area.y0 + ah * .06 }; });
  const tasks = graph.nodes.filter((n) => n.depth === 2);
  tasks.forEach((n, i) => {
    const col = i % 4; const row = Math.floor(i / 4);
    board[n.id] = { x: area.x0 + aw * (col + .5) / 4, y: area.y0 + ah * (.22 + row * (.72 / Math.max(1, Math.ceil(tasks.length / 4)))) };
  });

  /* traced tree: three vertical columns */
  const tree = new Array(N);
  const ty = {};
  tasks.forEach((n, i) => { ty[n.id] = lerp(area.y0 + ah * .04, area.y1 - ah * .04, i / Math.max(1, tasks.length - 1)); tree[n.id] = { x: area.x0 + aw * .88, y: ty[n.id] }; });
  const stories = graph.nodes.filter((n) => n.depth === 1);
  stories.forEach((s) => {
    const kids = tasks.filter((t) => t.parent === s.id);
    ty[s.id] = kids.length ? kids.reduce((a, t) => a + ty[t.id], 0) / kids.length : cy;
    tree[s.id] = { x: area.x0 + aw * .5, y: ty[s.id] };
  });
  reqs.forEach((r) => {
    const kids = stories.filter((s) => s.parent === r.id);
    ty[r.id] = kids.length ? kids.reduce((a, s) => a + ty[s.id], 0) / kids.length : cy;
    tree[r.id] = { x: area.x0 + aw * .12, y: ty[r.id] };
  });
  graph.nodes.forEach((n) => { if (!tree[n.id]) tree[n.id] = { x: cx, y: cy }; });

  /* shipped: concentric rings */
  const ring = new Array(N);
  const R = Math.min(aw, ah) * .46;
  [[0, .34], [1, .66], [2, 1]].forEach(([d, f]) => {
    const list = graph.nodes.filter((n) => n.depth === d);
    list.forEach((n, i) => {
      const a = (i / list.length) * Math.PI * 2 - Math.PI / 2 + d * .18;
      ring[n.id] = { x: cx + Math.cos(a) * R * f, y: cy + Math.sin(a) * R * f };
    });
  });
  graph.nodes.forEach((n) => { if (!ring[n.id]) ring[n.id] = { x: cx, y: cy }; });

  return { layouts: [chaos, clusters, board, tree, ring], area };
}

/* ---------- component ---------- */

export default function NeuralField({ mode = 'hero', progressRef, data, className = '', density = 1 }) {
  const canvasRef = useRef(null);
  const dataKey = mode === 'project' && data
    ? [data.requirements, data.stories, data.tasks].map((a) => (a || []).map((x) => x.id + ':' + (x.status || '') + ':' + (x.requirementId || x.storyId || '')).join(',')).join('|')
    : '';
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return undefined;
    const ctx = canvas.getContext('2d'); if (!ctx) return undefined;
    const still = reducedMotion();
    let W = 0; let H = 0; let dpr = 1; let raf = 0; let visible = true; let last = 0; let tick = 0;
    let graph; let lay = null; let pal = {}; let sprites = {}; let palKey = '';
    const pointer = { x: -9999, y: -9999, inside: false };
    let curStage = 0; let lastImpact = -1e9; let lastShip = -1e9; let lastAmbient = 0;

    const build = () => {
      const mobile = window.innerWidth < 760;
      if (mode === 'story') graph = demoGraph(mobile ? 5 : 6, 0);
      else if (mode === 'project') graph = projectGraph(dataRef.current || {}) || demoGraph(4, 6, 21);
      else graph = demoGraph(mobile ? 4 : Math.round(7 * density), mobile ? 8 : Math.round(16 * density));
      graph.adj = graph.nodes.map(() => []);
      graph.edges.forEach(([a, b]) => { graph.adj[a].push(b); graph.adj[b].push(a); });
      const rnd = rng(9);
      graph.nodes.forEach((n) => { n.x = rnd() * (W || 600); n.y = rnd() * (H || 400); n.vx = (rnd() - .5) * .4; n.vy = (rnd() - .5) * .4; });
      lay = null;
    };

    const readPalette = () => {
      const cs = getComputedStyle(canvas);
      const next = {}; let key = '';
      PALETTE_VARS.forEach((v) => { const raw = cs.getPropertyValue(v).trim() || FALLBACK[v]; next[v] = raw; key += raw + ';'; });
      if (key !== palKey) {
        palKey = key; pal = next; sprites = {};
        Object.keys(TYPE_VAR).forEach((t) => {
          const s = document.createElement('canvas'); s.width = s.height = 96;
          const g = s.getContext('2d'); const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
          grad.addColorStop(0, `rgba(${pal[TYPE_VAR[t]]},.55)`); grad.addColorStop(.35, `rgba(${pal[TYPE_VAR[t]]},.16)`); grad.addColorStop(1, `rgba(${pal[TYPE_VAR[t]]},0)`);
          g.fillStyle = grad; g.fillRect(0, 0, 96, 96); sprites[t] = s;
        });
      }
    };

    /* adaptive quality: if frames keep taking too long, drop to 1× and skip the label text */
    let lite = false; let slow = 0; let lastDraw = 0;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height); dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.5, Math.sqrt(2400000 / (W * H)));
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (mode === 'story' && graph) lay = storyLayouts(graph, W, H);
    };

    const pulse = (startId, key, now) => {
      const seen = new Map([[startId, 0]]); const q = [startId];
      while (q.length) { const id = q.shift(); const d = seen.get(id); graph.adj[id].forEach((nb) => { if (!seen.has(nb)) { seen.set(nb, d + 1); q.push(nb); } }); }
      seen.forEach((d, id) => { const n = graph.nodes[id]; n.flashAt = now + d * 230; n.flashKey = key; });
    };

    const nearest = (x, y) => {
      let best = -1; let bd = 1e9;
      graph.nodes.forEach((n) => { const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < bd) { bd = d; best = n.id; } });
      return best;
    };

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
      pointer.inside = pointer.x > -40 && pointer.y > -40 && pointer.x < r.width + 40 && pointer.y < r.height + 40;
    };
    const onDown = (e) => {
      if (!graph || !pointer.inside) return;
      const t = e.target;
      if (t instanceof Element && t.closest('a,button,input,select,textarea,label,summary,[role="button"],[role="tab"]')) return;
      const r = canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      pulse(nearest(e.clientX - r.left, e.clientY - r.top), mode === 'story' ? 'TASK' : 'STORY', performance.now());
    };

    /* ---- simulation (hero / project) ---- */
    const physics = (dt, t) => {
      const ns = graph.nodes; const k = Math.min(W, H) / 520; const rest = [0, 92 * k, 56 * k];
      graph.edges.forEach(([a, b]) => {
        const A = ns[a]; const B = ns[b]; const dx = B.x - A.x; const dy = B.y - A.y; const d = Math.hypot(dx, dy) || 1;
        const f = (d - rest[B.depth]) * .0016 * dt; const fx = dx / d * f; const fy = dy / d * f;
        A.vx += fx; A.vy += fy; B.vx -= fx; B.vy -= fy;
      });
      const links = [];
      for (let i = 0; i < ns.length; i++) {
        const A = ns[i];
        for (let j = i + 1; j < ns.length; j++) {
          const B = ns[j]; const dx = B.x - A.x; const dy = B.y - A.y; const d2 = dx * dx + dy * dy;
          const lim = 130 * k;
          if (d2 < lim * lim) {
            const d = Math.sqrt(d2) || 1;
            if (d < 62 * k) { const f = (62 * k - d) * .0042 * dt; A.vx -= dx / d * f; A.vy -= dy / d * f; B.vx += dx / d * f; B.vy += dy / d * f; }
            links.push([A, B, d / lim]);
          }
        }
      }
      ns.forEach((n) => {
        n.vx += Math.sin(t * .00045 + n.seed * 7) * .0045 * dt; n.vy += Math.cos(t * .00039 + n.seed * 5) * .0045 * dt;
        if (pointer.inside) {
          const dx = pointer.x - n.x; const dy = pointer.y - n.y; const d = Math.hypot(dx, dy) || 1; const R = 230 * k;
          if (d < R) {
            const push = d < 84 * k ? -(84 * k - d) * .011 : (R - d) * .00042;
            n.vx += dx / d * push * dt; n.vy += dy / d * push * dt;
            n.vx += -dy / d * .004 * dt * (1 - d / R); n.vy += dx / d * .004 * dt * (1 - d / R);
          }
        }
        const m = 26; const pull = .0016 * dt;
        if (n.x < m) n.vx += pull * (m - n.x); if (n.x > W - m) n.vx -= pull * (n.x - (W - m));
        if (n.y < m) n.vy += pull * (m - n.y); if (n.y > H - m) n.vy -= pull * (n.y - (H - m));
        n.vx *= Math.pow(.96, dt); n.vy *= Math.pow(.96, dt);
        const sp = Math.hypot(n.vx, n.vy); if (sp > 2.2) { n.vx *= 2.2 / sp; n.vy *= 2.2 / sp; }
        n.x += n.vx * dt; n.y += n.vy * dt;
      });
      return links;
    };

    /* ---- story placement ---- */
    const place = (s, t) => {
      const i = Math.min(3, Math.floor(s)); const f = smooth(clamp(s - i));
      const A = lay.layouts[i]; const B = lay.layouts[i + 1];
      graph.nodes.forEach((n) => {
        const amp = lerp(14, 3.2, clamp(s * 1.4));
        let x = lerp(A[n.id].x, B[n.id].x, f) + Math.sin(t * .0007 + n.seed * 6) * amp;
        let y = lerp(A[n.id].y, B[n.id].y, f) + Math.cos(t * .0006 + n.seed * 4) * amp;
        let tx = 0; let ty = 0;
        if (pointer.inside) {
          const dx = x - pointer.x; const dy = y - pointer.y; const d = Math.hypot(dx, dy) || 1;
          if (d < 130) { const p = (1 - d / 130) * 22; tx = dx / d * p; ty = dy / d * p; }
        }
        n.ox += (tx - n.ox) * .12; n.oy += (ty - n.oy) * .12;
        n.x = x + n.ox; n.y = y + n.oy;
      });
    };

    const mix = (rgbA, rgbB, t) => { const a = rgbA.split(',').map(Number); const b = rgbB.split(',').map(Number); return a.map((v, i) => Math.round(lerp(v, b[i], t))).join(','); };

    const frame = (now) => {
      raf = 0;
      if (!visible || document.hidden) return;
      /* ~45 fps ceiling: the field is slow ambient motion, 60 fps buys nothing visible */
      if (lastDraw && now - lastDraw < 20 && mode !== 'story') { raf = requestAnimationFrame(frame); return; }
      if (lastDraw) {
        slow = now - lastDraw > 30 ? slow + 1 : Math.max(0, slow - 2);
        if (!lite && slow > 45) { lite = true; resize(); }
      }
      lastDraw = now;
      const dt = Math.min(2.4, last ? (now - last) / 16.667 : 1); last = now; tick++;
      if (tick % 24 === 1) readPalette();
      if (!graph) return;
      let s = 0; let links = [];
      if (mode === 'story') {
        if (!lay) lay = storyLayouts(graph, W, H);
        const target = clamp(progressRef ? progressRef.current : 0) * 4;
        curStage += (target - curStage) * (still ? 1 : clamp(.085 * dt));
        s = curStage; place(s, now);
        if (Math.abs(s - 3) < .3 && now - lastImpact > 2600) { lastImpact = now; const r = graph.nodes.find((n) => n.type === 'REQ'); pulse(r.id, 'CONFLICT', now); }
        if (s > 3.85 && now - lastShip > 6000) { lastShip = now; graph.nodes.filter((n) => n.type === 'REQ').forEach((r, i) => pulse(r.id, 'DONE', now + i * 120)); }
      } else {
        links = physics(dt, now);
        if (now - lastAmbient > 5200 && !pointer.inside) { lastAmbient = now; const reqs = graph.nodes.filter((n) => n.type === 'REQ'); if (reqs.length) pulse(reqs[Math.floor(Math.random() * reqs.length)].id, 'STORY', now); }
      }

      ctx.clearRect(0, 0, W, H);
      const line = pal['--nf-line'] || FALLBACK['--nf-line'];
      const ns = graph.nodes;
      const structure = mode === 'story' ? clamp(s * 1.2) : 1;
      const doneMix = mode === 'story' ? clamp(s - 3) : 0;

      /* proximity web */
      ctx.lineWidth = 1;
      links.forEach(([A, B, d]) => { const a = (1 - d) * .1; if (a > .01) { ctx.strokeStyle = `rgba(${line},${a})`; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); } });

      /* hierarchy */
      graph.edges.forEach(([a, b]) => {
        const A = ns[a]; const B = ns[b];
        const fa = Math.max(flashOf(A, now), flashOf(B, now));
        const col = fa > .05 ? pal[TYPE_VAR[A.flashKey]] || pal['--nf-conflict'] : line;
        const keyCol = A.flashKey === 'CONFLICT' ? pal['--nf-conflict'] : A.flashKey === 'DONE' ? pal['--nf-done'] : col;
        const boardFade = mode === 'story' ? 1 - .88 * clamp(1 - Math.abs(s - 2) / .7) : 1;
        const alpha = ((mode === 'story' ? .08 + .26 * structure : .24) + fa * .6) * (fa > .05 ? 1 : boardFade);
        ctx.strokeStyle = `rgba(${fa > .05 ? keyCol : line},${clamp(alpha, 0, .95)})`;
        ctx.lineWidth = 1 + fa * 1.6;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      });

      /* conflict between two requirements */
      if (mode === 'story') {
        const w = clamp(1 - Math.abs(s - 1) / .55);
        if (w > .02) {
          const reqs = ns.filter((n) => n.type === 'REQ'); const A = reqs[0]; const B = reqs[1];
          const c = pal['--nf-conflict'];
          ctx.save(); ctx.setLineDash([6, 6]); ctx.lineDashOffset = -now * .02; ctx.strokeStyle = `rgba(${c},${.85 * w})`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); ctx.restore();
          const mx = (A.x + B.x) / 2; const my = (A.y + B.y) / 2; const ring = (now % 1600) / 1600;
          ctx.strokeStyle = `rgba(${c},${(1 - ring) * .8 * w})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(mx, my, 6 + ring * 30, 0, 6.2832); ctx.stroke();
          ctx.fillStyle = `rgba(${c},${w})`; ctx.font = '600 10px "DM Mono", ui-monospace, monospace'; ctx.textAlign = 'center';
          ctx.fillText('≠ CONFLICT', mx, my - 14);
        }
        /* board headers */
        const bw = clamp(1 - Math.abs(s - 2) / .6);
        if (bw > .05 && lay.area) {
          const names = ['BACKLOG', 'SPRINT', 'DOING', 'DONE']; ctx.font = '600 10px "DM Mono", ui-monospace, monospace'; ctx.textAlign = 'center';
          names.forEach((nm, i) => { ctx.fillStyle = `rgba(${line},${.55 * bw})`; ctx.fillText(nm, lay.area.x0 + (lay.area.x1 - lay.area.x0) * (i + .5) / 4, lay.area.y0 + (lay.area.y1 - lay.area.y0) * .15); });
        }
      }

      /* nodes */
      ns.forEach((n) => {
        const f = flashOf(n, now);
        let rgb = pal[TYPE_VAR[n.type]] || FALLBACK[TYPE_VAR[n.type]];
        if (doneMix > 0) rgb = mix(rgb, pal['--nf-done'] || FALLBACK['--nf-done'], doneMix);
        if (mode === 'story' && s > 1.9 && s < 2.8 && n.depth === 2) rgb = mix(rgb, pal['--nf-done'], clamp((n.id % 4) / 3) * clamp(1 - Math.abs(s - 2.5) / .6) * .8);
        const r = BASE_R[n.type] * (1 + f * .8) * (mode === 'story' ? 1 + doneMix * .3 : 1);
        const sp = sprites[n.type === 'DONE' ? 'DONE' : n.type];
        if (sp) { ctx.globalAlpha = .55 + f * .45; const g = r * 7 + f * 18; ctx.drawImage(sp, n.x - g / 2, n.y - g / 2, g, g); ctx.globalAlpha = 1; }
        ctx.fillStyle = `rgba(${rgb},.96)`; ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 6.2832); ctx.fill();
        if (n.type === 'REQ') { ctx.strokeStyle = `rgba(${rgb},.5)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(n.x, n.y, r + 4.5, 0, 6.2832); ctx.stroke(); }
        if (f > .02) {
          const fk = n.flashKey === 'CONFLICT' ? pal['--nf-conflict'] : n.flashKey === 'DONE' ? pal['--nf-done'] : rgb;
          const prog = 1 - f; ctx.strokeStyle = `rgba(${fk},${f * .8})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(n.x, n.y, r + 4 + prog * 34, 0, 6.2832); ctx.stroke();
        }
        if (mode === 'story') {
          const w3 = clamp(1 - Math.abs(s - 3) / .45);
          if (w3 > .03 && n.group === 0) {
            const c = pal['--nf-conflict']; const beat = .65 + .35 * Math.sin(now * .006 + n.depth);
            ctx.strokeStyle = `rgba(${c},${.75 * w3 * beat})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(n.x, n.y, r + 5 + n.depth * 1.5, 0, 6.2832); ctx.stroke();
            if (n.type === 'REQ') { ctx.fillStyle = `rgba(${c},${w3})`; ctx.font = '600 10px "DM Mono", ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.fillText('▲ ĐỔI → 7 PHẦN TỬ', n.x + r + 8, n.y - 9); }
          }
        }
        if (n.label && !lite && mode !== 'project' && (mode !== 'story' || s > .75) && (mode !== 'story' || s < 3.5)) {
          const boardHide = mode === 'story' ? 1 - clamp(1 - Math.abs(s - 2) / .55) : 1;
          ctx.fillStyle = `rgba(${line},${(mode === 'story' ? clamp((s - .75) * 2) * .8 : .26) * boardHide})`; ctx.font = '500 9px "DM Mono", ui-monospace, monospace'; ctx.textAlign = 'left';
          ctx.fillText(n.label, n.x + r + 7, n.y + 3);
        }
      });

      if (pointer.inside && !lite && mode !== 'project') {
        const g = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 140);
        g.addColorStop(0, `rgba(${pal['--nf-req']},.12)`); g.addColorStop(1, `rgba(${pal['--nf-req']},0)`);
        ctx.fillStyle = g; ctx.fillRect(pointer.x - 140, pointer.y - 140, 280, 280);
      }

      if (!still || mode === 'story') raf = requestAnimationFrame(frame);
    };

    function flashOf(n, now) {
      if (n.flashAt < 0) return 0; const dt = now - n.flashAt; if (dt < 0) return 0;
      const v = 1 - dt / 900; return v > 0 ? v * v : 0;
    }

    const start = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };

    build(); resize(); readPalette();
    if (mode !== 'story') graph.nodes.forEach((n) => { n.x = Math.random() * W; n.y = Math.random() * H; });
    if (still && mode !== 'story') { for (let i = 0; i < 90; i++) physics(1, i * 16); frame(performance.now()); } else start();

    const ro = new ResizeObserver(() => { resize(); if (still && mode !== 'story') frame(performance.now()); });
    ro.observe(canvas);
    const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) start(); else { cancelAnimationFrame(raf); raf = 0; } }, { threshold: 0 });
    io.observe(canvas);
    const onVis = () => { if (!document.hidden) start(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [mode, dataKey, density, progressRef]);

  return <canvas ref={canvasRef} className={'nf-canvas ' + className} aria-hidden="true" />;
}
