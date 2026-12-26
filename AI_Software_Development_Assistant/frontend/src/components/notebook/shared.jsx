import React, {Fragment, useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

/* Small building blocks shared by the three columns of the notebook page. */

export const EXT = {pdf: ['PDF', '#e5484d'], docx: ['DOC', '#3d8bff'], doc: ['DOC', '#3d8bff'], txt: ['TXT', '#22a06b'], md: ['MD', '#8b6cff']};
export const extOf = name => (String(name || '').split('.').pop() || '').toLowerCase();
export const isOfficial = doc => doc.sourceType === 'OFFICIAL';
export const niceDate = s => (s ? new Date(s).toLocaleDateString('vi-VN') : '');

export function ago(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút trước`;
  if (min < 1440) return `${Math.round(min / 60)} giờ trước`;
  if (min < 43200) return `${Math.round(min / 1440)} ngày trước`;
  return niceDate(iso);
}

export const fileName = (title, ext) =>
  `${String(title || 'tai-lieu').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || 'tai-lieu'}.${ext}`;

export function download(name, content, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/* BOM so Excel opens Vietnamese correctly; a leading = + - @ must not run as a formula. */
export const toCsv = rows => '\ufeff' + rows.map(r => r.map(c => {
  const v = String(c ?? '');
  return `"${(/^[=+\-@\t]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
}).join(',')).join('\r\n');

const host = () => document.querySelector('.app-shell') || document.body;

/* Modal rendered at the app-shell level. `keep` keeps the content mounted while closed (uploads go on). */
export function Dialog({open, onClose, title, children, wide, keep}) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    ref.current?.focus();
    return () => { if (before?.isConnected) before.focus?.(); };
  }, [open]);
  if (!open && !keep) return null;
  return createPortal(<div className="nb-layer nb-backdrop" hidden={!open} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className={'nb-dialog' + (wide ? ' is-wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <header><h3>{title}</h3><button type="button" className="kw-icon" onClick={onClose} aria-label="Đóng"><X size={17} /></button></header>
      <div className="nb-dialog-body">{children}</div>
    </div>
  </div>, host());
}

/* ── citation [n]: hover shows the passage, click opens the source at that passage ── */
export function Cite({n, source, onOpen}) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !source) return;
    const w = Math.min(330, window.innerWidth - 24);
    const up = r.top > 230;
    setPos({left: Math.max(12, Math.min(window.innerWidth - w - 12, r.left - 30)), width: w, ...(up ? {bottom: window.innerHeight - r.top + 8} : {top: r.bottom + 8})});
  };
  const hide = useCallback(() => setPos(null), []);
  useEffect(() => {
    if (!pos) return undefined;
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [pos, hide]);
  if (!source) return null;
  return <>
    <button ref={ref} type="button" className="kw-cite" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onClick={() => { hide(); onOpen?.(source); }} aria-label={`Nguồn ${n}: ${source.document}`}>{n}</button>
    {pos && createPortal(<div className="nb-layer nb-cite-card" style={pos} role="tooltip">
      <b>{source.document}</b>
      <small>{[source.page && `trang ${source.page}`, source.chunk && `đoạn ${source.chunk}`, source.publisher].filter(Boolean).join(' · ')}</small>
      {source.excerpt && <p>{source.excerpt}{source.excerpt.length >= 300 ? '…' : ''}</p>}
    </div>, host())}
  </>;
}

/* ── Markdown subset, rendered as React nodes (never as HTML) ─────────────── */
function inline(text, refs, onCite, key) {
  const out = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\[(\d{1,3})\]|\*([^*\s][^*]*)\*/g;
  let last = 0; let m; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const id = `${key}-${k++}`;
    if (m[1]) out.push(<strong key={id}>{inline(m[1], refs, onCite, id)}</strong>);
    else if (m[2]) out.push(<code key={id}>{m[2]}</code>);
    else if (m[4]) out.push(<a key={id} href={m[4]} target="_blank" rel="noopener noreferrer">{m[3]}</a>);
    else if (m[5]) out.push(<Cite key={id} n={Number(m[5])} source={refs?.[Number(m[5]) - 1]} onOpen={onCite} />);
    else out.push(<em key={id}>{m[6]}</em>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
const LIST = /^(\s*)([-*•+]|\d+[.)])\s+(.*)$/;
const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());

function blocksOf(source) {
  const lines = String(source || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let para = [];
  const flush = () => { if (para.length) blocks.push({t: 'p', lines: para}); para = []; };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) { flush(); continue; }
    if (/^\s*```/.test(line)) {
      flush(); const code = [];
      for (i += 1; i < lines.length && !/^\s*```/.test(lines[i]); i += 1) code.push(lines[i]);
      blocks.push({t: 'code', text: code.join('\n')}); continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { flush(); blocks.push({t: 'h', level: h[1].length, text: h[2]}); continue; }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) { flush(); blocks.push({t: 'hr'}); continue; }
    if (line.includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '') && (lines[i + 1] || '').includes('-')) {
      flush(); const rows = [];
      const head = cells(line);
      for (i += 2; i < lines.length && lines[i].includes('|'); i += 1) rows.push(cells(lines[i]));
      i -= 1; blocks.push({t: 'table', head, rows}); continue;
    }
    const li = LIST.exec(line);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]); const deep = li[1].length >= 2;
      const prev = blocks[blocks.length - 1];
      const item = {text: li[3], sub: []};
      if (prev?.t === 'list' && deep && prev.items.length) prev.items[prev.items.length - 1].sub.push({text: li[3], ordered});
      else if (prev?.t === 'list' && prev.ordered === ordered) prev.items.push(item);
      else blocks.push({t: 'list', ordered, start: ordered ? parseInt(li[2], 10) : undefined, items: [item]});
      continue;
    }
    if (/^\s*>/.test(line)) { flush(); blocks.push({t: 'quote', text: line.replace(/^\s*>\s?/, '')}); continue; }
    para.push(line.trim());
  }
  flush();
  return blocks;
}

export function Markdown({text, refs, onCite}) {
  const rich = (value, key) => inline(value, refs, onCite, key);
  return blocksOf(text).map((b, i) => {
    if (b.t === 'h') return React.createElement(`h${Math.min(6, b.level + 2)}`, {key: i, 'data-level': b.level}, rich(b.text, i));
    if (b.t === 'hr') return <hr key={i} />;
    if (b.t === 'code') return <pre key={i}><code>{b.text}</code></pre>;
    if (b.t === 'quote') return <blockquote key={i}>{rich(b.text, i)}</blockquote>;
    if (b.t === 'table') return <div className="nb-table-wrap" key={i}><table><thead><tr>{b.head.map((c, j) => <th key={j}>{rich(c, `${i}h${j}`)}</th>)}</tr></thead>
      <tbody>{b.rows.map((r, j) => <tr key={j}>{b.head.map((_, k) => <td key={k}>{rich(r[k] || '', `${i}-${j}-${k}`)}</td>)}</tr>)}</tbody></table></div>;
    if (b.t === 'list') return React.createElement(b.ordered ? 'ol' : 'ul', {key: i, start: b.start}, b.items.map((it, j) => <li key={j}>
      {rich(it.text, `${i}-${j}`)}
      {it.sub.length > 0 && React.createElement(it.sub[0].ordered ? 'ol' : 'ul', null, it.sub.map((s, k) => <li key={k}>{rich(s.text, `${i}-${j}-${k}`)}</li>))}
    </li>));
    return <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{rich(l, `${i}-${j}`)}</Fragment>)}</p>;
  });
}

/* ── read aloud with the voices of the browser ─────────────────────────────── */
export function useSpeech(parts, lang = 'vi') {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  const [voices, setVoices] = useState([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRateState] = useState(1);
  const run = useRef(0);
  const live = useRef({}); live.current = {parts, rate, voices};
  const keep = useRef(null); // Chrome drops the end event of an utterance that was garbage collected
  useEffect(() => {
    if (!synth) return undefined;
    const load = () => setVoices(synth.getVoices().filter(v => v.lang.toLowerCase().replace('_', '-').startsWith(lang)));
    load(); synth.addEventListener?.('voiceschanged', load);
    return () => { synth.removeEventListener?.('voiceschanged', load); run.current += 1; synth.cancel(); };
  }, [synth, lang]);
  const speak = useCallback(i => {
    const {parts: list, rate: speed, voices: usable} = live.current;
    if (!synth) return;
    const token = ++run.current;
    synth.cancel();
    if (i >= list.length) { setPlaying(false); setIndex(0); return; }
    setIndex(i); setPlaying(true);
    const role = list[i].speaker === 'B' ? 1 : 0;
    const u = new window.SpeechSynthesisUtterance(list[i].text || ' ');
    u.lang = lang === 'en' ? 'en-US' : 'vi-VN'; u.rate = speed;
    if (usable.length) u.voice = usable[role % usable.length];
    if (usable.length < 2) u.pitch = role ? 1.25 : .9; // one voice only: tell the hosts apart by pitch
    const next = () => { if (token === run.current) speak(i + 1); };
    u.onend = next;
    u.onerror = e => { if (token === run.current && e.error !== 'interrupted' && e.error !== 'canceled') setPlaying(false); };
    keep.current = u;
    synth.speak(u);
  }, [synth, lang]);
  const pause = useCallback(() => { run.current += 1; synth?.cancel(); setPlaying(false); }, [synth]);
  const setRate = value => { setRateState(value); live.current.rate = value; if (playing) speak(index); };
  const seek = i => { const at = Math.max(0, Math.min(parts.length - 1, i)); if (playing) speak(at); else setIndex(at); };
  return {supported: !!synth, hasVoice: voices.length > 0, playing, index, rate, setRate, play: () => speak(index), playFrom: speak, pause, seek};
}

export function VoiceHint({speech}) {
  if (!speech.supported) return <p className="nb-hint">Trình duyệt này không hỗ trợ đọc thành tiếng. Bạn vẫn đọc được lời thoại bên dưới.</p>;
  if (!speech.hasVoice) return <p className="nb-hint">Máy này chưa có giọng đọc phù hợp nên có thể phát âm sai. Mở trang bằng Microsoft Edge (có sẵn giọng tiếng Việt), hoặc cài thêm giọng nói trong cài đặt Windows.</p>;
  return null;
}
