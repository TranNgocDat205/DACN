import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft, ArrowRight, Check, Maximize2, Minus, Pause, Play, Plus, RotateCcw, Save, Shuffle, SkipBack, SkipForward, Volume2, X
} from 'lucide-react';
import {Cite, Markdown, VoiceHint, download, fileName, toCsv, useSpeech} from './shared.jsx';

/* One viewer per Studio output. Each gets {item, refs, onCite, onAsk}. */

const langOf = item => (item.options?.language === 'en' ? 'en' : 'vi');
const SourceMark = ({n, refs, onCite}) => (n ? <Cite n={n} source={refs[n - 1]} onOpen={onCite} /> : null);

/* ── report ─────────────────────────────────────────────────────────────── */
function Report({item, refs, onCite}) {
  return <article className="nb-doc"><Markdown text={item.data.markdown} refs={refs} onCite={onCite} /></article>;
}

/* ── audio: two hosts, read by the voices of the browser ─────────────────── */
function Audio({item}) {
  const lines = item.data.lines;
  const speech = useSpeech(lines, langOf(item));
  const list = useRef(null);
  useEffect(() => {
    const row = list.current?.children[speech.index];
    if (row && speech.playing) list.current.scrollTo({top: row.offsetTop - list.current.clientHeight / 3, behavior: 'smooth'});
  }, [speech.index, speech.playing]);
  return <div className="nb-audio">
    <div className="nb-player">
      <div className={'nb-wave' + (speech.playing ? ' is-on' : '')} aria-hidden="true">{Array.from({length: 28}, (_, i) => <i key={i} style={{'--i': i, '--h': .25 + .75 * Math.abs(Math.sin(i * 1.7))}} />)}</div>
      <input type="range" min={0} max={lines.length - 1} value={speech.index} onChange={e => speech.seek(Number(e.target.value))} aria-label="Vị trí trong cuộc trò chuyện" />
      <div className="nb-player-row">
        <span>{speech.index + 1} / {lines.length}</span>
        <button type="button" className="kw-icon" onClick={() => speech.seek(speech.index - 1)} aria-label="Câu trước"><SkipBack size={17} /></button>
        <button type="button" className="nb-play" disabled={!speech.supported} onClick={speech.playing ? speech.pause : speech.play} aria-label={speech.playing ? 'Tạm dừng' : 'Phát'}>{speech.playing ? <Pause size={20} /> : <Play size={20} />}</button>
        <button type="button" className="kw-icon" onClick={() => speech.seek(speech.index + 1)} aria-label="Câu sau"><SkipForward size={17} /></button>
        <select value={speech.rate} onChange={e => speech.setRate(Number(e.target.value))} aria-label="Tốc độ">{[.8, 1, 1.2, 1.5].map(r => <option key={r} value={r}>{r}×</option>)}</select>
      </div>
    </div>
    <VoiceHint speech={speech} />
    <ol className="nb-lines" ref={list}>{lines.map((l, i) => <li key={i} className={(l.speaker === 'B' ? 'is-b' : '') + (i === speech.index && speech.playing ? ' is-now' : '')}>
      <button type="button" onClick={() => speech.playFrom(i)}><b>{l.speaker === 'B' ? 'Người dẫn 2' : 'Người dẫn 1'}</b><span>{l.text}</span></button></li>)}</ol>
  </div>;
}

/* ── slides ─────────────────────────────────────────────────────────────── */
function SlideFace({slide, index, total, title, refs, onCite}) {
  return <div className={'nb-slide' + (index === 0 ? ' is-cover' : '')}>
    <span className="nb-slide-kicker">{title}</span>
    <h4>{slide.title}</h4>
    <ul>{slide.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
    <footer><span>{index + 1} / {total}</span>{refs && <SourceMark n={slide.source} refs={refs} onCite={onCite} />}</footer>
  </div>;
}
function Slides({item, refs, onCite}) {
  const slides = item.data.slides;
  const speech = useSpeech(useMemo(() => slides.map(s => ({text: s.notes || [s.title, ...s.bullets].join('. ')})), [slides]), langOf(item));
  const [present, setPresent] = useState(false);
  const stage = useRef(null);
  const at = speech.index;
  const go = d => speech.seek(at + d);
  const keys = e => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
    else if (e.key === 'Escape' && present) { e.stopPropagation(); setPresent(false); }
  };
  useEffect(() => { if (present) stage.current?.focus(); }, [present]);
  const controls = <div className="nb-steps">
    <button type="button" className="kw-icon" disabled={at === 0} onClick={() => go(-1)} aria-label="Trang trước"><ArrowLeft size={17} /></button>
    <span>{at + 1} / {slides.length}</span>
    <button type="button" className="kw-icon" disabled={at === slides.length - 1} onClick={() => go(1)} aria-label="Trang sau"><ArrowRight size={17} /></button>
    <button type="button" className="nb-btn" disabled={!speech.supported} onClick={speech.playing ? speech.pause : speech.play}>{speech.playing ? <><Pause size={14} /> Dừng thuyết minh</> : <><Volume2 size={14} /> Phát kèm thuyết minh</>}</button>
    <button type="button" className="nb-btn" onClick={() => setPresent(v => !v)}>{present ? <><X size={14} /> Thoát</> : <><Maximize2 size={14} /> Trình chiếu</>}</button>
  </div>;
  return <div className="nb-slides" tabIndex={-1} onKeyDown={keys}>
    <SlideFace slide={slides[at]} index={at} total={slides.length} title={item.title} refs={refs} onCite={onCite} />
    {controls}
    <VoiceHint speech={speech} />
    {slides[at].notes && <div className="nb-notes"><b>Lời thuyết minh</b><p>{slides[at].notes}</p></div>}
    <div className="nb-thumbs">{slides.map((s, i) => <button type="button" key={i} className={i === at ? 'is-on' : ''} onClick={() => speech.seek(i)}><small>{i + 1}</small><span>{s.title}</span></button>)}</div>
    {present && createPortal(<div className="nb-layer nb-present" ref={stage} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Trình chiếu" onKeyDown={keys}>
      <SlideFace slide={slides[at]} index={at} total={slides.length} title={item.title} />{controls}</div>, document.querySelector('.app-shell') || document.body)}
  </div>;
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const slidesHtml = item => `<!doctype html><html lang="${langOf(item)}"><meta charset="utf-8"><title>${esc(item.title)}</title><style>
@page{size:33.87cm 19.05cm;margin:0}*{box-sizing:border-box}body{margin:0;background:#dfe3ee;font-family:"Segoe UI",Arial,sans-serif;color:#1b2140}
section{width:33.87cm;height:19.05cm;margin:0 auto 16px;padding:2cm 2.4cm;background:#fff;position:relative;page-break-after:always;overflow:hidden}
section:first-of-type{background:#2b2a6b;color:#fff}small{color:#6a63c9;font-size:13pt}section:first-of-type small{color:#c9c4ff}h2{font-size:34pt;margin:.5cm 0 .8cm;line-height:1.2}
li{font-size:20pt;line-height:1.45;margin-bottom:.25cm}i{position:absolute;right:2.4cm;bottom:1.2cm;font-style:normal;font-size:12pt;opacity:.6}
@media print{body{background:none}section{margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>
${item.data.slides.map((s, i) => `<section><small>${esc(item.title)}</small><h2>${esc(s.title)}</h2><ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul><i>${i + 1}</i></section>`).join('\n')}</html>`;

/* ── mind map ───────────────────────────────────────────────────────────── */
const BRANCH = ['#6d5ef0', '#0f9f8f', '#d9683f', '#2f7de1', '#c24b8d', '#8a7a14', '#4f8a3a'];
let ruler;
function wrapLabel(text, max) {
  ruler = ruler || document.createElement('canvas').getContext('2d');
  ruler.font = '600 13px "Segoe UI", Arial, sans-serif';
  const lines = []; let cur = '';
  text.split(/\s+/).forEach(w => { const t = cur ? `${cur} ${w}` : w; if (!cur || ruler.measureText(t).width <= max) cur = t; else { lines.push(cur); cur = w; } });
  if (cur) lines.push(cur);
  return {lines, width: Math.max(...lines.map(l => ruler.measureText(l).width))};
}
function MindMap({item, onAsk, svgRef}) {
  const root = item.data.root;
  const [closed, setClosed] = useState(() => {
    const s = new Set(); let total = 0;
    const count = n => { total += 1; n.children.forEach(count); }; count(root);
    if (total > 24) root.children.forEach((c, i) => { if (i > 1 && c.children.length) s.add(`0.${i}`); });
    return s;
  });
  const [view, setView] = useState({x: 0, y: 0, k: 1});
  const box = useRef(null); const drag = useRef(null);
  const {nodes, links, width, height} = useMemo(() => {
    const list = []; const edges = []; const cols = [];
    let y = 0;
    const walk = (n, id, depth, colour) => {
      const label = wrapLabel(n.title, depth === 0 ? 190 : 210);
      const node = {id, title: n.title, depth, colour, lines: label.lines, w: Math.ceil(label.width) + 26 + (n.children.length ? 20 : 0), h: label.lines.length * 17 + 15, kids: n.children.length};
      cols[depth] = Math.max(cols[depth] || 0, node.w);
      const kids = closed.has(id) ? [] : n.children.map((c, i) => walk(c, `${id}.${i}`, depth + 1, depth === 0 ? BRANCH[i % BRANCH.length] : colour));
      if (kids.length) {
        node.y = (kids[0].y + kids[kids.length - 1].y) / 2;
        kids.forEach(k => edges.push([node, k]));
      } else { node.y = y + node.h / 2; y += node.h + (depth === 1 ? 18 : 10); }
      list.push(node); return node;
    };
    walk(root, '0', 0, '#5a4cbb');
    const left = []; cols.reduce((x, w, i) => { left[i] = x; return x + w + 54; }, 12);
    list.forEach(n => { n.x = left[n.depth]; });
    const top = Math.min(...list.map(n => n.y - n.h / 2)) - 12;
    list.forEach(n => { n.y -= top; });
    return {nodes: list, links: edges, width: left[cols.length - 1] + cols[cols.length - 1] + 12, height: Math.max(...list.map(n => n.y + n.h / 2)) + 12};
  }, [root, closed]);
  const fit = useCallback(() => {
    const el = box.current; if (!el) return;
    const k = Math.min(1.1, Math.max(.35, Math.min(el.clientWidth / width, el.clientHeight / height)));
    setView({k, x: (el.clientWidth - width * k) / 2, y: (el.clientHeight - height * k) / 2});
  }, [width, height]);
  useEffect(() => { fit(); const ro = new ResizeObserver(fit); ro.observe(box.current); return () => ro.disconnect(); }, [fit]);
  const zoom = useCallback((f, cx, cy) => setView(v => {
    const el = box.current; const x = cx ?? el.clientWidth / 2; const y = cy ?? el.clientHeight / 2;
    const k = Math.min(2.5, Math.max(.3, v.k * f)); const r = k / v.k;
    return {k, x: x - (x - v.x) * r, y: y - (y - v.y) * r};
  }), []);
  useEffect(() => {
    const el = box.current;
    const wheel = e => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.12 : .89, e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', wheel, {passive: false});
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);
  const flip = id => setClosed(o => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return <div className="nb-map" ref={box}
    onPointerDown={e => { if (e.target.closest('[data-node]')) return; drag.current = {x: e.clientX - view.x, y: e.clientY - view.y}; e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={e => { if (drag.current) { const {x, y} = drag.current; setView(v => ({...v, x: e.clientX - x, y: e.clientY - y})); } }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
    <svg ref={svgRef} width="100%" height="100%" data-w={width} data-h={height} role="group" aria-label={`Bản đồ tư duy: ${item.title}`}>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        {links.map(([a, b]) => { const x1 = a.x + a.w; const mid = (x1 + b.x) / 2;
          return <path key={b.id} d={`M${x1} ${a.y}C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`} fill="none" stroke={b.colour} strokeWidth="1.8" strokeOpacity=".55" />; })}
        {nodes.map(n => <g key={n.id} data-node transform={`translate(${n.x} ${n.y - n.h / 2})`}>
          <g className="nb-node" role="button" tabIndex={0} aria-label={`Hỏi về ${n.title}`} onClick={() => onAsk(`Trình bày về "${n.title}" theo các nguồn.`)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAsk(`Trình bày về "${n.title}" theo các nguồn.`); } }}>
            <title>Bấm để hỏi về chủ đề này</title>
            <rect width={n.w} height={n.h} rx="10" fill={n.depth === 0 ? n.colour : 'var(--mc-surface)'} stroke={n.colour} strokeWidth={n.depth < 2 ? 1.8 : 1} />
            <text fontFamily="'Segoe UI', Arial, sans-serif" fontSize="13" fontWeight={n.depth < 2 ? 700 : 500} fill={n.depth === 0 ? '#ffffff' : 'var(--mc-text)'}>
              {n.lines.map((l, i) => <tspan key={i} x="12" y={20 + i * 17}>{l}</tspan>)}</text>
          </g>
          {n.kids > 0 && <g className="nb-fold" role="button" tabIndex={0} aria-label={closed.has(n.id) ? `Mở nhánh ${n.title}` : `Thu nhánh ${n.title}`} transform={`translate(${n.w - 13} ${n.h / 2})`}
            onClick={() => flip(n.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(n.id); } }}>
            <circle r="12" fill="transparent" /><circle r="8" fill={n.depth === 0 ? '#ffffff' : n.colour} />
            <path d={closed.has(n.id) ? 'M-3.5 0H3.5M0 -3.5V3.5' : 'M-3.5 0H3.5'} stroke={n.depth === 0 ? n.colour : '#ffffff'} strokeWidth="1.8" strokeLinecap="round" /></g>}
        </g>)}
      </g>
    </svg>
    <div className="nb-map-tools">
      <button type="button" className="kw-icon" onClick={() => zoom(1.2)} aria-label="Phóng to"><Plus size={16} /></button>
      <button type="button" className="kw-icon" onClick={() => zoom(.83)} aria-label="Thu nhỏ"><Minus size={16} /></button>
      <button type="button" className="kw-icon" onClick={fit} aria-label="Vừa khung" title="Vừa khung"><Maximize2 size={15} /></button>
    </div>
  </div>;
}
function mapSvg(svg) {
  const copy = svg.cloneNode(true);
  const {w, h} = svg.dataset;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', w); copy.setAttribute('height', h); copy.setAttribute('viewBox', `0 0 ${w} ${h}`);
  copy.firstElementChild.removeAttribute('transform');
  const css = getComputedStyle(svg);
  return new XMLSerializer().serializeToString(copy).replace(/var\((--[\w-]+)\)/g, (_, name) => css.getPropertyValue(name).trim() || '#888');
}

/* ── flashcards ─────────────────────────────────────────────────────────── */
function Flashcards({item, refs, onCite}) {
  const cards = item.data.cards;
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [at, setAt] = useState(0);
  const [back, setBack] = useState(false);
  const [marks, setMarks] = useState({});
  const root = useRef(null);
  useEffect(() => { root.current?.focus({preventScroll: true}); }, []);
  const done = at >= order.length;
  const card = !done && cards[order[at]];
  const step = d => { setBack(false); setAt(v => Math.max(0, Math.min(order.length, v + d))); };
  const mark = known => { setMarks(m => ({...m, [order[at]]: known})); step(1); };
  const missed = order.filter(i => marks[i] === false);
  const restart = list => { setOrder(list); setMarks({}); setAt(0); setBack(false); };
  const known = order.filter(i => marks[i]).length;
  return <div className="nb-cards" ref={root} tabIndex={-1} onKeyDown={e => {
    if (e.target.closest('.kw-cite')) return;
    if (e.key === ' ' || e.key === 'Enter') { if (e.target === e.currentTarget && !done) { e.preventDefault(); setBack(b => !b); } }
    else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1);
  }}>
    <div className="nb-progress" aria-hidden="true"><i style={{transform: `scaleX(${at / order.length})`}} /></div>
    {done ? <div className="nb-result"><b>{known}/{order.length}</b><h4>thẻ bạn đã nhớ</h4>
      <div>{missed.length > 0 && <button type="button" className="nb-btn is-main" onClick={() => restart(missed)}>Ôn lại {missed.length} thẻ chưa nhớ</button>}
        <button type="button" className="nb-btn" onClick={() => restart(cards.map((_, i) => i))}><RotateCcw size={14} /> Học lại từ đầu</button></div></div>
      : <>
        <button type="button" key={order[at]} className={'nb-flip' + (back ? ' is-back' : '')} onClick={() => setBack(b => !b)} aria-label={back ? 'Xem câu hỏi' : 'Xem đáp án'}>
          <span className="nb-face" aria-hidden={back}><p>{card.front}</p><small>Bấm để xem đáp án</small></span>
          <span className="nb-face is-answer" aria-hidden={!back}><p>{card.back}</p></span>
        </button>
        <div className="nb-steps">
          <button type="button" className="kw-icon" disabled={at === 0} onClick={() => step(-1)} aria-label="Thẻ trước"><ArrowLeft size={17} /></button>
          <span>{at + 1} / {order.length}</span>
          <button type="button" className="kw-icon" onClick={() => step(1)} aria-label="Thẻ sau"><ArrowRight size={17} /></button>
          {back && <SourceMark n={card.source} refs={refs} onCite={onCite} />}
          <button type="button" className="kw-icon" onClick={() => restart([...order].sort(() => Math.random() - .5))} aria-label="Trộn thẻ" title="Trộn thẻ"><Shuffle size={16} /></button>
        </div>
        <div className="nb-know"><button type="button" className="nb-btn is-bad" onClick={() => mark(false)}><X size={15} /> Chưa nhớ</button>
          <button type="button" className="nb-btn is-good" onClick={() => mark(true)}><Check size={15} /> Đã nhớ</button></div>
      </>}
  </div>;
}

/* ── quiz ───────────────────────────────────────────────────────────────── */
function Quiz({item, refs, onCite, onAsk}) {
  const all = item.data.questions;
  const [set, setSet] = useState(() => all.map((_, i) => i));
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState({});
  const restart = list => { setSet(list); setPicked({}); setAt(0); };
  const wrong = set.filter(i => picked[i] !== all[i].answer);
  if (at >= set.length) return <div className="nb-cards"><div className="nb-result"><b>{set.length - wrong.length}/{set.length}</b><h4>câu trả lời đúng</h4>
    <div>{wrong.length > 0 && <button type="button" className="nb-btn is-main" onClick={() => restart(wrong)}>Làm lại {wrong.length} câu sai</button>}
      <button type="button" className="nb-btn" onClick={() => restart(all.map((_, i) => i))}><RotateCcw size={14} /> Làm lại toàn bộ</button></div></div>
    {wrong.length > 0 && <ul className="nb-review">{wrong.map(i => <li key={i}><b>{all[i].question}</b><span>{all[i].options[all[i].answer]} <SourceMark n={all[i].source} refs={refs} onCite={onCite} /></span></li>)}</ul>}</div>;
  const id = set[at]; const q = all[id]; const answer = picked[id]; const answered = answer !== undefined;
  return <div className="nb-cards">
    <div className="nb-progress" aria-hidden="true"><i style={{transform: `scaleX(${at / set.length})`}} /></div>
    <p className="nb-count">Câu {at + 1} / {set.length}</p>
    <h4 className="nb-question">{q.question}</h4>
    <div className="nb-options" role="group" aria-label="Các lựa chọn">{q.options.map((o, i) => <button type="button" key={i} disabled={answered} onClick={() => setPicked(p => ({...p, [id]: i}))}
      className={answered ? (i === q.answer ? 'is-right' : i === answer ? 'is-wrong' : '') : ''}><i>{'ABCDEF'[i]}</i><span>{o}</span>{answered && i === q.answer && <Check size={16} />}{answered && i === answer && i !== q.answer && <X size={16} />}</button>)}</div>
    <div aria-live="polite">{answered && <div className="nb-explain"><b>{answer === q.answer ? 'Đúng.' : 'Chưa đúng.'}</b> {q.explanation} <SourceMark n={q.source} refs={refs} onCite={onCite} />
      <button type="button" className="kw-link" onClick={() => onAsk(`Giải thích kỹ hơn: ${q.question}`)}>Hỏi thêm trong khung chat</button></div>}</div>
    <div className="nb-steps"><button type="button" className="kw-icon" disabled={at === 0} onClick={() => setAt(at - 1)} aria-label="Câu trước"><ArrowLeft size={17} /></button>
      <button type="button" className={'nb-btn' + (answered ? ' is-main' : '')} onClick={() => setAt(at + 1)}>{at === set.length - 1 ? 'Xem kết quả' : answered ? 'Câu tiếp theo' : 'Bỏ qua'} <ArrowRight size={14} /></button></div>
  </div>;
}

/* ── table ──────────────────────────────────────────────────────────────── */
function Table({item, refs, onCite}) {
  const {columns, rows} = item.data;
  const [sort, setSort] = useState(null);
  const shown = useMemo(() => (sort ? [...rows].sort((a, b) => sort.dir * String(a.cells[sort.col]).localeCompare(String(b.cells[sort.col]), 'vi', {numeric: true})) : rows), [rows, sort]);
  return <div className="nb-doc"><div className="nb-table-wrap is-data"><table>
    <thead><tr>{columns.map((c, i) => <th key={i} aria-sort={sort?.col === i ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort(s => (s?.col === i ? (s.dir > 0 ? {col: i, dir: -1} : null) : {col: i, dir: 1}))}>{c}{sort?.col === i ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>)}<th>Nguồn</th></tr></thead>
    <tbody>{shown.map((r, i) => <tr key={i}>{r.cells.map((c, j) => <td key={j}>{c || '–'}</td>)}<td><SourceMark n={r.source} refs={refs} onCite={onCite} /></td></tr>)}</tbody>
  </table></div></div>;
}

/* ── note ───────────────────────────────────────────────────────────────── */
function Note({item, refs, onCite, canEdit, onSave}) {
  const [editing, setEditing] = useState(() => canEdit && !item.data.content);
  const [title, setTitle] = useState(item.title);
  const [text, setText] = useState(item.data.content);
  const [saving, setSaving] = useState(false);
  if (!editing) return <article className="nb-doc">
    {item.data.content ? <Markdown text={item.data.content} refs={refs} onCite={onCite} /> : <p className="kw-faint">Ghi chú này chưa có nội dung.</p>}
    {canEdit && <button type="button" className="nb-btn" onClick={() => { setTitle(item.title); setText(item.data.content); setEditing(true); }}>Sửa ghi chú</button>}
  </article>;
  return <form className="nb-note" onSubmit={async e => { e.preventDefault(); setSaving(true); const ok = await onSave({title: title.trim() || 'Ghi chú', content: text}); setSaving(false); if (ok) setEditing(false); }}>
    <input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} aria-label="Tiêu đề ghi chú" />
    <textarea value={text} onChange={e => setText(e.target.value)} maxLength={60000} autoFocus aria-label="Nội dung ghi chú" placeholder="Viết ghi chú. Dùng được **đậm**, # tiêu đề và danh sách." />
    <div className="nb-steps"><button type="submit" className="nb-btn is-main" disabled={saving}><Save size={14} /> Lưu ghi chú</button>
      <button type="button" className="nb-btn" onClick={() => setEditing(false)}>Hủy</button></div>
  </form>;
}

const VIEWS = {report: Report, audio: Audio, slides: Slides, mindmap: MindMap, flashcards: Flashcards, quiz: Quiz, table: Table, note: Note};
export function ItemView(props) {
  const View = VIEWS[props.item.kind];
  return View ? <View {...props} refs={props.item.refs || []} /> : null;
}

const sourcesList = item => (item.refs?.length ? `\n\n---\nNguồn:\n${item.refs.map((r, i) => `[${i + 1}] ${r.document}${r.page ? `, trang ${r.page}` : ''}`).join('\n')}\n` : '\n');
/* What "Tải xuống" gives for each kind. */
export function exportItem(item, svg) {
  const d = item.data;
  if (item.kind === 'report') download(fileName(item.title, 'md'), `# ${item.title}\n\n${d.markdown}${sourcesList(item)}`);
  else if (item.kind === 'note') download(fileName(item.title, 'md'), `# ${item.title}\n\n${d.content}${sourcesList(item)}`);
  else if (item.kind === 'audio') download(fileName(item.title, 'txt'), d.lines.map(l => `${l.speaker === 'B' ? 'Người dẫn 2' : 'Người dẫn 1'}: ${l.text}`).join('\n\n'));
  else if (item.kind === 'slides') download(fileName(item.title, 'html'), slidesHtml(item), 'text/html;charset=utf-8');
  else if (item.kind === 'mindmap' && svg) download(fileName(item.title, 'svg'), mapSvg(svg), 'image/svg+xml');
  else if (item.kind === 'flashcards') download(fileName(item.title, 'csv'), toCsv([['Mặt trước', 'Mặt sau'], ...d.cards.map(c => [c.front, c.back])]), 'text/csv;charset=utf-8');
  else if (item.kind === 'quiz') download(fileName(item.title, 'csv'), toCsv([['Câu hỏi', 'A', 'B', 'C', 'D', 'Đáp án', 'Giải thích'],
    ...d.questions.map(q => [q.question, ...[0, 1, 2, 3].map(i => q.options[i] || ''), 'ABCDEF'[q.answer], q.explanation])]), 'text/csv;charset=utf-8');
  else if (item.kind === 'table') download(fileName(item.title, 'csv'), toCsv([d.columns, ...d.rows.map(r => r.cells)]), 'text/csv;charset=utf-8');
}
export const EXPORT_LABEL = {report: 'Tải Markdown', note: 'Tải Markdown', audio: 'Tải lời thoại', slides: 'Tải HTML (in ra PDF được)', mindmap: 'Tải ảnh SVG', flashcards: 'Tải CSV', quiz: 'Tải CSV', table: 'Tải CSV (mở bằng Excel)'};
