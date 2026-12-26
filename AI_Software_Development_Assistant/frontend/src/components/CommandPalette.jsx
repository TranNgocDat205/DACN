import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, CalendarDays, CornerDownLeft, FileText, GitBranch, KanbanSquare, Library, Search, X, Zap} from 'lucide-react';
import {fold} from './WorkspaceKit.jsx';

/*
 * Ctrl/⌘ K — command palette.
 * Empty query: quick actions + pages. With a query: actions, pages and every record of the
 * project (requirements, stories, tasks, sprints, documents), matched without accents
 * ("huy don" finds "Hủy đơn") and ranked: prefix > word start > anywhere.
 * Choosing a record opens its page and focuses that record.
 */
const TYPE = {
  action: ['Hành động', Zap], page: ['Trang', ArrowRight], requirement: ['Yêu cầu', FileText], story: ['User story', GitBranch],
  task: ['Task', KanbanSquare], sprint: ['Sprint', CalendarDays], document: ['Tài liệu', Library],
};

function score(hay, q) {
  if (!q) return 1;
  const h = fold(hay);
  const i = h.indexOf(q);
  if (i < 0) return 0;
  if (i === 0) return 3;
  if (/\s|[-_·#/]/.test(h[i - 1])) return 2;
  return 1;
}
function Highlight({text, q}) {
  if (!q) return text;
  const i = fold(text).indexOf(q);
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export default function CommandPalette({open, onClose, onNavigate, onOpenItem, tabs, data, actions = []}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef(null);
  const previousFocus = useRef(null);
  const dialog = useRef(null);
  const listRef = useRef(null);
  const [bar, setBar] = useState(null);

  const items = useMemo(() => {
    const pad = n => String(n).padStart(3, '0');
    return [
      ...actions.map(a => ({type: 'action', id: a.id, label: a.label, description: a.hint, Icon: a.Icon, run: a.run})),
      ...tabs.map(([page, label, Icon]) => ({type: 'page', id: page, page, label, description: 'Chuyển đến phân hệ', Icon})),
      ...(data.requirements || []).map(r => ({type: 'requirement', id: r.id, page: 'requirements', label: r.title, description: `REQ-${pad(r.id)}`})),
      ...(data.stories || []).map(s => ({type: 'story', id: s.id, page: 'stories', label: s.title, description: `US-${pad(s.id)}`})),
      ...(data.tasks || []).map(t => ({type: 'task', id: t.id, page: 'board', label: t.title, description: `TASK-${pad(t.id)}`})),
      ...(data.sprints || []).map(s => ({type: 'sprint', id: s.id, page: 'sprints', label: s.name, description: s.goal || 'Sprint'})),
      ...(data.documents || []).map(d => ({type: 'document', id: d.id, page: 'documents', label: d.filename, description: `${d.chunkCount || 0} đoạn`})),
    ];
  }, [actions, tabs, data]);

  const q = fold(query.trim());
  const results = useMemo(() => {
    if (!q) return items.filter(i => i.type === 'action' || i.type === 'page').slice(0, 14);
    const order = Object.keys(TYPE);
    const scored = items.map(i => ({i, s: Math.max(score(i.label, q) * 2, score(i.description || '', q))})).filter(x => x.s > 0);
    // grouped by type (actions first), best matches first inside a group, at most 5 per group
    return order.flatMap(t => scored.filter(x => x.i.type === t).sort((a, b) => b.s - a.s).slice(0, 5).map(x => x.i)).slice(0, 18);
  }, [items, q]);

  useEffect(() => {
    if (open) { previousFocus.current = document.activeElement; setQuery(''); setIndex(0); requestAnimationFrame(() => input.current?.focus()); }
    else previousFocus.current?.focus?.();
  }, [open]);
  useEffect(() => setIndex(0), [query]);

  /* the highlight bar glides between results instead of jumping */
  useLayoutEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${index}"]`);
    if (!el) { setBar(null); return; }
    setBar({y: el.offsetTop, h: el.offsetHeight});
    const box = listRef.current;
    if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop - 8;
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + 8;
  }, [index, results, open]);

  if (!open) return null;
  const choose = item => {
    onClose();
    if (item.type === 'action') { item.run?.(); return; }
    if (item.type === 'page') { onNavigate(item.page); return; }
    onOpenItem ? onOpenItem(item.page, item.id, item.type) : onNavigate(item.page);
  };
  const onKeyDown = e => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(v => Math.min(results.length - 1, v + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(v => Math.max(0, v - 1)); }
    if (e.key === 'Enter' && results[index]) { e.preventDefault(); choose(results[index]); }
    if (e.key === 'Tab') {
      const f = Array.from(dialog.current?.querySelectorAll('button:not([disabled]), input:not([disabled])') || []);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  let lastType = '';
  return <div className="mc-command-backdrop cp" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="mc-command-panel cp-panel" ref={dialog} role="dialog" aria-modal="true" aria-label="Tìm kiếm và lệnh nhanh" onKeyDown={onKeyDown}>
      <div className="mc-command-search"><Search size={20} />
        <input ref={input} aria-label="Tìm trang, dữ liệu hoặc lệnh" placeholder="Tìm yêu cầu, task, tài liệu… hoặc gõ lệnh (gõ không dấu cũng được)" value={query} onChange={e => setQuery(e.target.value)} />
        <button type="button" id="mc-command-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
      </div>
      <div className="mc-command-results cp-results" role="listbox" aria-label="Kết quả" ref={listRef}>
        {bar && <span className="cp-bar" aria-hidden="true" style={{transform: `translateY(${bar.y}px)`, height: bar.h}} />}
        {results.length ? results.map((item, i) => {
          const [typeLabel, TypeIcon] = TYPE[item.type];
          const head = item.type !== lastType; lastType = item.type;
          const Icon = item.Icon || TypeIcon;
          return <React.Fragment key={`${item.type}-${item.id}`}>
            {head && <span className="cp-group">{typeLabel}</span>}
            <button role="option" aria-selected={i === index} type="button" data-idx={i} className={'cp-item' + (index === i ? ' selected' : '')}
              onMouseMove={() => index !== i && setIndex(i)} onClick={() => choose(item)}>
              <span className={'mc-command-result-icon cp-icon t-' + item.type}><Icon size={16} /></span>
              <span className="cp-text"><strong><Highlight text={item.label || ''} q={q} /></strong><small><Highlight text={item.description || ''} q={q} /></small></span>
              {i === index && <CornerDownLeft size={15} className="cp-enter" />}
            </button>
          </React.Fragment>;
        }) : <p className="mc-command-noresults">Không tìm thấy “{query}”. Thử từ khóa ngắn hơn.</p>}
      </div>
      <div className="mc-command-help"><span><kbd>↑</kbd><kbd>↓</kbd> Di chuyển</span><span><kbd>Enter</kbd> Mở</span><span><kbd>Esc</kbd> Thoát</span><span><kbd>?</kbd> Phím tắt</span></div>
    </div>
  </div>;
}
