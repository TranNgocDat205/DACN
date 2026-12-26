import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDownUp, Check, ChevronDown, Filter, Search, X} from 'lucide-react';

/*
 * DevPilot workspace kit — shared list tooling for every management page.
 *   useListControls  search (accent-insensitive) + multi-facet filters + sort
 *   ListToolbar      the toolbar UI for useListControls ("/" focuses search)
 *   useSelection     multi-select with pruning when items disappear
 *   SelectionBar     floating bulk-action bar (springs up, rolling counter)
 *   InlineSelect     click a pill to change status/priority in place
 *   useFlip          FLIP choreography when a list is filtered, sorted or reordered
 *   Odometer         rolling digits
 * Motion uses transform/opacity only and is skipped under prefers-reduced-motion.
 */

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* "Hủy đơn" matches "huy don": Vietnamese users often type without accents. */
export function fold(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

/* ── list controls ──────────────────────────────────────────────────── */
export function useListControls(items, {text, facets = {}, sorts = [], defaultSort}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState({});
  const [sort, setSort] = useState(defaultSort || sorts[0]?.[0] || '');
  const toggle = useCallback((facet, value) => setActive(old => {
    const set = new Set(old[facet] || []);
    set.has(value) ? set.delete(value) : set.add(value);
    return {...old, [facet]: set};
  }), []);
  const clear = useCallback(() => { setActive({}); setQuery(''); }, []);
  const activeCount = Object.values(active).reduce((a, s) => a + (s?.size || 0), 0);
  const result = useMemo(() => {
    const q = fold(query.trim());
    let list = items.filter(item => {
      if (q && !fold(text(item)).includes(q)) return false;
      for (const [key, set] of Object.entries(active)) {
        if (!set || !set.size) continue;
        const value = facets[key]?.get(item);
        if (!set.has(value)) return false;
      }
      return true;
    });
    const sorter = sorts.find(s => s[0] === sort)?.[2];
    if (sorter) list = [...list].sort(sorter);
    return list;
  }, [items, query, active, sort, text, facets, sorts]);
  return {query, setQuery, active, toggle, clear, activeCount, sort, setSort, result, total: items.length, facets, sorts};
}

function useOutside(ref, onOut, when) {
  useEffect(() => {
    if (!when) return undefined;
    const down = e => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
    const key = e => { if (e.key === 'Escape') onOut(); };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key); };
  }, [ref, onOut, when]);
}

function FacetMenu({name, facet, selected, onToggle, counts}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false), open);
  const n = selected?.size || 0;
  return <div className={'ws-facet' + (open ? ' is-open' : '') + (n ? ' has-value' : '')} ref={ref}>
    <button type="button" className="ws-facet-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(v => !v)}>
      <Filter size={13} /> {facet.label}{n > 0 && <b>{n}</b>}<ChevronDown size={13} className="ws-chev" />
    </button>
    {open && <div className="ws-menu" role="menu">
      {facet.options.map(([value, label, tone], i) => {
        const on = !!selected?.has(value);
        return <button type="button" role="menuitemcheckbox" aria-checked={on} key={String(value)} style={{'--i': i}}
          className={'ws-menu-item' + (on ? ' is-on' : '')} onClick={() => onToggle(name, value)}>
          <span className="ws-tick" aria-hidden="true">{on && <Check size={11} />}</span>
          {tone && <i className={'ws-dot ' + tone} aria-hidden="true" />}
          <span className="ws-menu-label">{label}</span>
          {counts && <em>{counts.get(value) || 0}</em>}
        </button>;
      })}
    </div>}
  </div>;
}

export function ListToolbar({controls, items = [], placeholder = 'Tìm kiếm...', children}) {
  const {query, setQuery, active, toggle, clear, activeCount, sort, setSort, result, total, facets, sorts} = controls;
  const counts = useMemo(() => Object.fromEntries(Object.entries(facets).map(([k, f]) => {
    const m = new Map();
    items.forEach(it => { const v = f.get(it); m.set(v, (m.get(v) || 0) + 1); });
    return [k, m];
  })), [facets, items]);
  const chips = Object.entries(active).flatMap(([k, set]) => [...(set || [])].map(v => [k, v]));
  return <div className="ws-toolbar">
    <div className="ws-toolbar-row">
      <label className="ws-search">
        <Search size={15} aria-hidden="true" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder={placeholder} aria-label={placeholder} data-ws-search />
        {query ? <button type="button" onClick={() => setQuery('')} aria-label="Xóa từ khóa"><X size={13} /></button> : <kbd aria-hidden="true">/</kbd>}
      </label>
      {Object.entries(facets).map(([k, f]) => <FacetMenu key={k} name={k} facet={f} selected={active[k]} onToggle={toggle} counts={counts[k]} />)}
      {sorts.length > 0 && <label className="ws-sort"><ArrowDownUp size={13} aria-hidden="true" />
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sắp xếp">
          {sorts.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>}
      {children}
      <span className="ws-count" aria-live="polite"><Odometer value={result.length} />/{total}</span>
    </div>
    {(chips.length > 0 || query) && <div className="ws-chips">
      {chips.map(([k, v]) => {
        const opt = facets[k]?.options.find(o => o[0] === v);
        return <button type="button" key={k + String(v)} className="ws-chip" onClick={() => toggle(k, v)}>
          {opt?.[2] && <i className={'ws-dot ' + opt[2]} aria-hidden="true" />}{facets[k]?.label}: {opt?.[1] ?? String(v)}<X size={11} />
        </button>;
      })}
      <button type="button" className="ws-clear" onClick={clear}>Xóa bộ lọc{activeCount ? ` (${activeCount})` : ''}</button>
    </div>}
  </div>;
}

/* ── selection ──────────────────────────────────────────────────────── */
export function useSelection(ids) {
  const [selected, setSelected] = useState(() => new Set());
  const key = ids.join(',');
  useEffect(() => {
    setSelected(old => {
      const alive = new Set(ids);
      const next = new Set([...old].filter(id => alive.has(id)));
      return next.size === old.size ? old : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const toggle = useCallback(id => setSelected(old => { const n = new Set(old); n.has(id) ? n.delete(id) : n.add(id); return n; }), []);
  const setAll = useCallback(list => setSelected(new Set(list)), []);
  const clear = useCallback(() => setSelected(new Set()), []);
  return {selected, toggle, setAll, clear, size: selected.size, has: id => selected.has(id)};
}

export function Check3({checked, indeterminate, onChange, label}) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate && !checked; }, [indeterminate, checked]);
  return <label className="ws-check" onClick={e => e.stopPropagation()} title={label}>
    <input ref={ref} type="checkbox" checked={!!checked} onChange={onChange} aria-label={label} />
    <span aria-hidden="true"><Check size={11} /></span>
  </label>;
}

export function SelectionBar({count, onClear, children, label = 'đã chọn'}) {
  const [shown, setShown] = useState(count > 0);
  const [last, setLast] = useState(count);
  useEffect(() => {
    if (count > 0) { setShown(true); setLast(count); return undefined; }
    const t = window.setTimeout(() => setShown(false), 260);
    return () => window.clearTimeout(t);
  }, [count]);
  if (!shown) return null;
  const host = document.querySelector('.app-shell') || document.body;
  return createPortal(<div className={'ws-bulk' + (count > 0 ? ' is-in' : ' is-out')} role="toolbar" aria-label="Thao tác hàng loạt">
    <span className="ws-bulk-count"><Odometer value={count || last} /> {label}</span>
    <span className="ws-bulk-sep" aria-hidden="true" />
    {children}
    <button type="button" className="ws-bulk-close" onClick={onClear} aria-label="Bỏ chọn tất cả"><X size={15} /></button>
  </div>, host);
}

/* ── menus rendered at the app-shell level (never clipped by tables) ─── */
export function FloatingMenu({anchor, onClose, children, align = 'start', width}) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const place = useCallback(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) { onClose(); return; } // anchor scrolled away
    const h = ref.current?.offsetHeight || 220;
    const w = width || ref.current?.offsetWidth || 200;
    const below = r.bottom + 6 + h < window.innerHeight - 8;
    let left = align === 'end' ? r.right - w : r.left;
    left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
    setPos({left, top: below ? r.bottom + 6 : Math.max(8, r.top - 6 - h), up: !below});
  }, [anchor, align, width, onClose]);
  useLayoutEffect(() => { place(); }, [place]);
  useOutside(ref, onClose, true);
  useEffect(() => {
    // follow the anchor while the page scrolls instead of closing under the finger
    let raf = 0;
    const follow = () => { if (!raf) raf = window.requestAnimationFrame(() => { raf = 0; place(); }); };
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => { window.cancelAnimationFrame(raf); window.removeEventListener('resize', follow); window.removeEventListener('scroll', follow, true); };
  }, [place]);
  const host = document.querySelector('.app-shell') || document.body;
  return createPortal(<div ref={ref} className={'ws-float' + (pos?.up ? ' is-up' : '')} role="menu"
    style={{left: pos?.left ?? -9999, top: pos?.top ?? -9999, width, visibility: pos ? 'visible' : 'hidden'}}
    onClick={e => e.stopPropagation()}>{children}</div>, host);
}

/* options: [[value, label, toneClass]] — renders the current value with `render`. */
export function InlineSelect({value, options, onChange, render, disabled, label}) {
  const [anchor, setAnchor] = useState(null);
  const [focus, setFocus] = useState(0);
  const listRef = useRef(null);
  const open = !!anchor;
  const close = useCallback(() => setAnchor(null), []);
  useEffect(() => {
    if (!open) return;
    const i = Math.max(0, options.findIndex(o => o[0] === value));
    setFocus(i);
    window.requestAnimationFrame(() => listRef.current?.querySelectorAll('button')[i]?.focus({preventScroll: true}));
  }, [open, options, value]);
  function choose(v) { close(); if (v !== value) onChange(v); }
  function key(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = (focus + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      setFocus(n); listRef.current?.querySelectorAll('button')[n]?.focus({preventScroll: true});
    }
  }
  return <>
    <button type="button" className={'ws-inline' + (open ? ' is-open' : '')} disabled={disabled} aria-haspopup="menu" aria-expanded={open}
      aria-label={label} onClick={e => { e.stopPropagation(); setAnchor(open ? null : e.currentTarget); }}>
      {render(value)}<ChevronDown size={12} className="ws-chev" aria-hidden="true" />
    </button>
    {open && <FloatingMenu anchor={anchor} onClose={close}>
      <div className="ws-menu ws-menu-float" ref={listRef} onKeyDown={key}>
        {options.map(([v, l, tone], i) => <button type="button" role="menuitemradio" aria-checked={v === value} key={v} style={{'--i': i}}
          className={'ws-menu-item' + (v === value ? ' is-on' : '')} onClick={() => choose(v)}>
          <i className={'ws-dot ' + (tone || '')} aria-hidden="true" /><span className="ws-menu-label">{l}</span>{v === value && <Check size={13} />}
        </button>)}
      </div>
    </FloatingMenu>}
  </>;
}

/* Button that opens a FloatingMenu of choices (used in the bulk bar). */
export function MenuButton({label, icon, options, onPick, disabled}) {
  const [anchor, setAnchor] = useState(null);
  const close = useCallback(() => setAnchor(null), []);
  return <>
    <button type="button" className="ws-bulk-btn" disabled={disabled} aria-haspopup="menu" aria-expanded={!!anchor}
      onClick={e => setAnchor(anchor ? null : e.currentTarget)}>{icon}{label}<ChevronDown size={12} className="ws-chev" /></button>
    {anchor && <FloatingMenu anchor={anchor} onClose={close}>
      <div className="ws-menu ws-menu-float">
        {options.map(([v, l, tone], i) => <button type="button" key={v} style={{'--i': i}} className="ws-menu-item" onClick={() => { close(); onPick(v); }}>
          <i className={'ws-dot ' + (tone || '')} aria-hidden="true" /><span className="ws-menu-label">{l}</span>
        </button>)}
      </div>
    </FloatingMenu>}
  </>;
}

/* ── FLIP choreography ───────────────────────────────────────────────── */
/* Children marked data-flip="<id>" glide to their new place when `signature` changes
   (filter, sort, move between Kanban columns). Positions are measured relative to
   the container, so page scrolling never triggers motion. */
export function useFlip(ref, signature) {
  const last = useRef(new Map());
  const lastSig = useRef(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const base = root.getBoundingClientRect();
    const nodes = [...root.querySelectorAll('[data-flip]')];
    const now = new Map();
    nodes.forEach(n => {
      const r = n.getBoundingClientRect();
      now.set(n.dataset.flip, {x: r.left - base.left + root.scrollLeft, y: r.top - base.top + root.scrollTop});
    });
    const changed = lastSig.current !== null && lastSig.current !== signature;
    if (changed && !reducedMotion() && nodes.length < 240) {
      let fresh = 0;
      nodes.forEach(n => {
        const before = last.current.get(n.dataset.flip);
        const after = now.get(n.dataset.flip);
        if (before) {
          const dx = before.x - after.x; const dy = before.y - after.y;
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
            n.animate([{transform: `translate(${dx}px, ${dy}px)`}, {transform: 'translate(0, 0)'}],
              {duration: 460, easing: 'cubic-bezier(.2, .85, .25, 1)'});
          }
        } else {
          n.animate([{opacity: 0, transform: 'translateY(10px) scale(.97)'}, {opacity: 1, transform: 'none'}],
            {duration: 380, delay: Math.min(fresh++, 8) * 35, easing: 'cubic-bezier(.2, .85, .25, 1)', fill: 'backwards'});
        }
      });
    }
    last.current = now;
    lastSig.current = signature;
  });
}

/* ── rolling digits ─────────────────────────────────────────────────── */
export function Odometer({value}) {
  const text = String(value ?? 0);
  if (!/^\d+$/.test(text)) return <span className="ws-odo-plain">{text}</span>;
  return <span className="ws-odo" aria-label={text}>
    {text.split('').map((d, i) => <span className="ws-odo-col" key={text.length - i} aria-hidden="true">
      <span className="ws-odo-strip" style={{transform: `translateY(${-Number(d) * 10}%)`}}>
        {'0123456789'.split('').map(n => <span key={n}>{n}</span>)}
      </span>
    </span>)}
  </span>;
}

/* Highlight a row/card briefly after an inline change. */
export function useFlash() {
  const [flash, setFlash] = useState(null);
  const timer = useRef(0);
  const trigger = useCallback(id => {
    window.clearTimeout(timer.current);
    setFlash(id);
    timer.current = window.setTimeout(() => setFlash(null), 1100);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [flash, trigger];
}
