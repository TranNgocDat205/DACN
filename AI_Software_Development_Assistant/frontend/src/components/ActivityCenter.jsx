import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Bell, CalendarDays, CheckCheck, FileText, GitBranch, KanbanSquare, Library, Sparkles, Users, X} from 'lucide-react';

/*
 * Activity & notifications.
 * The backend has no event log, so the feed is built from two honest sources:
 *   1. creation times of the project's records (requirements, stories, tasks, sprints, documents)
 *   2. actions made from this browser (status changes, edits, deletes, AI runs), logged locally
 * "Unread" means newer than the last time this user opened the panel for this project.
 */

const LOG_MAX = 120;
const logKey = (userId, projectId) => `devpilot-activity:${userId || 'me'}:${projectId}`;
const seenKey = (userId, projectId) => `devpilot-activity-seen:${userId || 'me'}:${projectId}`;
const read = (key, fallback) => { try { const v = JSON.parse(window.localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };

export function logActivity(userId, projectId, entry) {
  if (!projectId || !entry?.text) return;
  const list = read(logKey(userId, projectId), []);
  list.unshift({t: Date.now(), ...entry});
  write(logKey(userId, projectId), list.slice(0, LOG_MAX));
  window.dispatchEvent(new CustomEvent('dp:activity', {detail: {projectId}}));
}

const KIND = {
  requirement: [FileText, 'Yêu cầu', 'requirements'],
  story: [GitBranch, 'User story', 'stories'],
  task: [KanbanSquare, 'Task', 'board'],
  sprint: [CalendarDays, 'Sprint', 'sprints'],
  document: [Library, 'Tài liệu', 'documents'],
  member: [Users, 'Thành viên', 'members'],
  ai: [Sparkles, 'AI', 'requirements'],
};

const short = (s, n = 64) => { const t = String(s || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

export function useActivity({data, userId, projectId, limit = 60}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = e => { if (!e.detail || e.detail.projectId === projectId) setTick(t => t + 1); };
    window.addEventListener('dp:activity', on);
    return () => window.removeEventListener('dp:activity', on);
  }, [projectId]);
  return useMemo(() => {
    const ts = s => { const t = s ? new Date(s).getTime() : NaN; return Number.isFinite(t) ? t : null; };
    const derived = [
      ...(data.requirements || []).map(r => ({t: ts(r.createdAt), kind: 'requirement', title: short(r.title), text: `Yêu cầu mới «${short(r.title)}»`, page: 'requirements', ref: r.id})),
      ...(data.stories || []).map(s => ({t: ts(s.createdAt), kind: 'story', title: short(s.title), text: `User story «${short(s.title)}»`, page: 'stories', ref: s.id})),
      ...(data.tasks || []).map(t => ({t: ts(t.createdAt), kind: 'task', title: short(t.title), text: `Task mới «${short(t.title)}»`, page: 'board', ref: t.id})),
      ...(data.sprints || []).map(s => ({t: ts(s.createdAt), kind: 'sprint', title: short(s.name), text: `Sprint «${short(s.name)}» được tạo`, page: 'sprints', ref: s.id})),
      ...(data.documents || []).map(d => ({t: ts(d.createdAt), kind: 'document', text: `Tài liệu «${short(d.filename)}» được lập chỉ mục`, page: 'documents', ref: d.id})),
    ].filter(e => e.t);
    const local = read(logKey(userId, projectId), []).map(e => ({...e, local: true}));
    // a record created from this browser appears once (the local entry), not twice
    const createdHere = local.filter(e => e.created);
    const unique = derived.filter(d => !createdHere.some(l => l.kind === d.kind && l.title === d.title && Math.abs(l.t - d.t) < 10 * 60 * 1000));
    return [...local, ...unique].sort((a, b) => b.t - a.t).slice(0, limit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, userId, projectId, limit, tick]);
}

export function timeAgo(t) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 45) return 'vừa xong';
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} ngày trước`;
  return new Date(t).toLocaleDateString('vi-VN');
}
function dayLabel(t) {
  const d = new Date(t); const today = new Date();
  const start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 864e5);
  return diff === 0 ? 'Hôm nay' : diff === 1 ? 'Hôm qua' : d.toLocaleDateString('vi-VN', {weekday: 'long', day: '2-digit', month: '2-digit'});
}

export function ActivityList({events, onOpen, seen = Infinity, compact = false, empty = 'Chưa có hoạt động nào.'}) {
  if (!events.length) return <p className="ac-empty">{empty}</p>;
  let lastDay = '';
  return <ol className={'ac-list' + (compact ? ' is-compact' : '')}>
    {events.map((e, i) => {
      const [Icon, label] = KIND[e.kind] || KIND.ai;
      const day = dayLabel(e.t);
      const head = !compact && day !== lastDay; lastDay = day;
      return <React.Fragment key={`${e.t}-${i}`}>
        {head && <li className="ac-day" aria-hidden="true">{day}</li>}
        <li className={'ac-item k-' + e.kind + (e.t > seen ? ' is-new' : '')} style={{'--i': Math.min(i, 12)}}>
          <button type="button" onClick={() => onOpen?.(e)}>
            <span className="ac-icon" aria-hidden="true"><Icon size={14} /></span>
            <span className="ac-text"><b>{e.text}</b><small>{label}{e.local ? ' · bạn thực hiện' : ''} · {timeAgo(e.t)}</small></span>
            {e.t > seen && <i className="ac-new-dot" aria-label="Mới" />}
          </button>
        </li>
      </React.Fragment>;
    })}
  </ol>;
}

export default function ActivityCenter({data, userId, projectId, onNavigate}) {
  const events = useActivity({data, userId, projectId});
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => read(seenKey(userId, projectId), null));
  const panel = useRef(null);
  const button = useRef(null);
  useEffect(() => { setSeen(read(seenKey(userId, projectId), null)); }, [userId, projectId]);
  // First visit: treat only the last 3 days as new, so an old project does not light up with 99+.
  const threshold = seen ?? Date.now() - 3 * 864e5;
  const unread = events.filter(e => e.t > threshold).length;
  const [ring, setRing] = useState(false);
  const prevUnread = useRef(unread);
  useEffect(() => {
    if (unread > prevUnread.current) { setRing(true); const t = window.setTimeout(() => setRing(false), 1200); prevUnread.current = unread; return () => window.clearTimeout(t); }
    prevUnread.current = unread; return undefined;
  }, [unread]);
  const markRead = useCallback(() => { const now = Date.now(); write(seenKey(userId, projectId), now); setSeen(now); }, [userId, projectId]);
  useEffect(() => {
    if (!open) return undefined;
    const down = e => { if (!panel.current?.contains(e.target) && !button.current?.contains(e.target)) setOpen(false); };
    const key = e => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key); };
  }, [open]);
  const [panelSeen, setPanelSeen] = useState(threshold);
  function toggle() {
    if (!open) setPanelSeen(threshold); // keep "new" dots visible while the panel is open
    else markRead();
    setOpen(v => !v);
  }
  useEffect(() => { if (open) { const t = window.setTimeout(markRead, 1500); return () => window.clearTimeout(t); } return undefined; }, [open, markRead]);
  return <div className="ac">
    <button ref={button} type="button" className={'ac-bell' + (ring ? ' is-ring' : '')} onClick={toggle} aria-expanded={open}
      aria-label={unread ? `Hoạt động: ${unread} mới` : 'Hoạt động gần đây'} title="Hoạt động gần đây">
      <Bell size={16} />
      {unread > 0 && <span className="ac-badge" key={unread}>{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="ac-panel" ref={panel} role="dialog" aria-label="Hoạt động gần đây">
      <header>
        <div><h3>Hoạt động</h3><p>{projectId ? 'Thay đổi gần đây của dự án' : 'Chưa chọn dự án'}</p></div>
        <button type="button" className="ac-mark" onClick={() => { markRead(); setPanelSeen(Date.now()); }} title="Đánh dấu tất cả đã đọc"><CheckCheck size={15} /></button>
        <button type="button" className="ac-close" onClick={() => setOpen(false)} aria-label="Đóng"><X size={15} /></button>
      </header>
      <div className="ac-scroll">
        <ActivityList events={events} seen={panelSeen} onOpen={e => { setOpen(false); onNavigate?.(e.page, e.ref, e.kind); }} />
      </div>
      <footer>Thao tác bạn thực hiện trên trình duyệt này được ghi lại; thời điểm tạo dữ liệu lấy từ máy chủ.</footer>
    </div>}
  </div>;
}

/* Describe a mutation for the local activity log. */
export function describeMutation(path, method, body, data) {
  const m = /^\/(requirements|stories|sprints|tasks|members)(?:\/(\d+))?(?:\/([a-z-]+))?/.exec(path || '');
  if (!m) return null;
  const [, kind, idRaw, action] = m;
  const id = idRaw ? Number(idRaw) : null;
  const STATUS = {DRAFT: 'Bản nháp', ANALYZING: 'Đang phân tích', APPROVED: 'Đã duyệt', IN_DEVELOPMENT: 'Đang phát triển', COMPLETED: 'Hoàn thành',
    PLANNED: 'Kế hoạch', ACTIVE: 'Đang chạy', TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', REVIEW: 'Kiểm tra', DONE: 'Hoàn tất'};
  const PRIO = {LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', CRITICAL: 'Khẩn cấp'};
  const find = (list, key = 'title') => short((data[list] || []).find(x => x.id === id)?.[key] || body?.[key] || `#${id ?? ''}`);
  const only = keys => body && Object.keys(body).length && Object.keys(body).every(k => keys.includes(k));
  switch (kind) {
    case 'requirements': {
      const name = find('requirements');
      if (action === 'analyze') return {kind: 'ai', page: 'requirements', ref: id, text: `AI phân tích yêu cầu «${name}»`};
      if (action === 'generate-stories') return {kind: 'ai', page: 'requirements', ref: id, text: `AI sinh user story từ «${name}»`};
      if (method === 'POST') return {kind: 'requirement', page: 'requirements', created: true, title: short(body?.title), text: `Tạo yêu cầu «${short(body?.title)}»`};
      if (method === 'DELETE') return {kind: 'requirement', page: 'requirements', text: `Xóa yêu cầu «${name}»`};
      if (only(['status'])) return {kind: 'requirement', page: 'requirements', ref: id, text: `Yêu cầu «${name}» → ${STATUS[body.status] || body.status}`};
      if (only(['priority'])) return {kind: 'requirement', page: 'requirements', ref: id, text: `Yêu cầu «${name}» → ưu tiên ${PRIO[body.priority] || body.priority}`};
      return {kind: 'requirement', page: 'requirements', ref: id, text: `Cập nhật yêu cầu «${name}»`};
    }
    case 'stories': {
      const name = find('stories');
      if (action === 'generate-criteria') return {kind: 'ai', page: 'stories', ref: id, text: `AI sinh tiêu chí AC cho «${name}»`};
      if (method === 'DELETE') return {kind: 'story', page: 'stories', text: `Xóa user story «${name}»`};
      return {kind: 'story', page: 'stories', ref: id, text: `Cập nhật user story «${name}»`};
    }
    case 'sprints': {
      const name = find('sprints', 'name');
      if (method === 'POST') return {kind: 'sprint', page: 'sprints', created: true, title: short(body?.name), text: `Tạo sprint «${short(body?.name)}»`};
      if (method === 'DELETE') return {kind: 'sprint', page: 'sprints', text: `Xóa sprint «${name}»`};
      if (only(['status'])) return {kind: 'sprint', page: 'sprints', ref: id, text: `Sprint «${name}» → ${STATUS[body.status] || body.status}`};
      return {kind: 'sprint', page: 'sprints', ref: id, text: `Cập nhật sprint «${name}»`};
    }
    case 'tasks': {
      const name = find('tasks');
      if (method === 'POST') return {kind: 'task', page: 'board', created: true, title: short(body?.title), text: `Tạo task «${short(body?.title)}»`};
      if (method === 'DELETE') return {kind: 'task', page: 'board', text: `Xóa task «${name}»`};
      if (only(['status'])) return {kind: 'task', page: 'board', ref: id, text: `Task «${name}» → ${STATUS[body.status] || body.status}`};
      if (only(['priority'])) return {kind: 'task', page: 'board', ref: id, text: `Task «${name}» → ưu tiên ${PRIO[body.priority] || body.priority}`};
      return {kind: 'task', page: 'board', ref: id, text: `Cập nhật task «${name}»`};
    }
    case 'members':
      if (method === 'POST') return {kind: 'member', page: 'members', text: `Mời ${short(body?.email)} vào dự án`};
      if (method === 'DELETE') return {kind: 'member', page: 'members', text: 'Xóa một thành viên khỏi dự án'};
      return {kind: 'member', page: 'members', text: 'Đổi quyền thành viên'};
    default: return null;
  }
}
