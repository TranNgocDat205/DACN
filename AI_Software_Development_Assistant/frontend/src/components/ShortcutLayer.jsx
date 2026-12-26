import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Keyboard, X} from 'lucide-react';

/*
 * Global keyboard layer.
 *   /        focus the page's search box (or open Ctrl K when the page has none)
 *   ?        shortcut sheet
 *   g + key  jump to a page (a HUD shows while the second key is awaited)
 *   n        "new" on the current page (clicks its primary action)
 * Keys are ignored while typing in a field, a dialog is open, or a modifier is held.
 */
export const GO_KEYS = [
  ['d', 'dashboard', 'Tổng quan'], ['r', 'requirements', 'Yêu cầu'], ['s', 'stories', 'User Stories'],
  ['p', 'sprints', 'Sprint'], ['b', 'board', 'Kanban'], ['t', 'documents', 'Tài liệu & RAG'],
  ['c', 'ai-conflicts', 'AI · Xung đột'], ['i', 'ai-impact', 'AI · Mô phỏng'], ['v', 'ai-traceability', 'AI · Truy vết'],
  ['m', 'members', 'Thành viên'], ['a', 'profile', 'Tài khoản'],
];

const typing = el => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export default function ShortcutLayer({enabled, onNavigate, onCommand, available}) {
  const [hud, setHud] = useState(false);
  const [help, setHelp] = useState(false);
  const timer = useRef(0);
  const waiting = useRef(false);

  useEffect(() => {
    if (!enabled) return undefined;
    const stop = () => { waiting.current = false; setHud(false); window.clearTimeout(timer.current); };
    const onKey = e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (typing(document.activeElement)) return;
      if (document.querySelector('.modal-backdrop, .mc-command-backdrop, [role="dialog"][aria-modal="true"]') && !help) return;
      const k = e.key.toLowerCase();
      if (waiting.current) {
        const hit = GO_KEYS.find(([key, page]) => key === k && available.includes(page));
        stop();
        if (hit) { e.preventDefault(); onNavigate(hit[1]); }
        return;
      }
      if (e.key === '?') { e.preventDefault(); setHelp(v => !v); return; }
      if (e.key === 'Escape' && help) { setHelp(false); return; }
      if (k === '/') {
        e.preventDefault();
        const box = document.querySelector('.main-content [data-ws-search], .main-content .kw-search input');
        if (box) { box.focus(); box.select?.(); } else onCommand();
        return;
      }
      if (k === 'g') { e.preventDefault(); waiting.current = true; setHud(true); timer.current = window.setTimeout(stop, 1400); return; }
      if (k === 'n') {
        const btn = document.querySelector('.main-content .page-heading .heading-actions .btn.primary');
        if (btn) { e.preventDefault(); btn.click(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); window.clearTimeout(timer.current); };
  }, [enabled, available, onNavigate, onCommand, help]);

  useEffect(() => {
    const open = () => setHelp(true);
    window.addEventListener('dp:shortcuts', open);
    return () => window.removeEventListener('dp:shortcuts', open);
  }, []);

  const host = typeof document !== 'undefined' ? (document.querySelector('.app-shell') || document.body) : null;
  if (!host) return null;
  return createPortal(<>
    {hud && <div className="sk-hud" role="status" aria-live="polite">
      <kbd>G</kbd><span>rồi nhấn</span>
      <div className="sk-hud-keys">{GO_KEYS.filter(([, p]) => available.includes(p)).slice(0, 8).map(([k, , l]) => <span key={k}><kbd>{k.toUpperCase()}</kbd>{l}</span>)}</div>
      <i className="sk-hud-timer" aria-hidden="true" />
    </div>}
    {help && <div className="sk-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setHelp(false); }}>
      <div className="sk-sheet" role="dialog" aria-modal="true" aria-label="Phím tắt">
        <header><Keyboard size={18} /><h3>Phím tắt</h3><button type="button" onClick={() => setHelp(false)} aria-label="Đóng"><X size={16} /></button></header>
        <div className="sk-grid">
          <section>
            <h4>Chung</h4>
            <p><span><kbd>Ctrl</kbd><kbd>K</kbd></span>Tìm & lệnh nhanh</p>
            <p><span><kbd>/</kbd></span>Tìm trong trang hiện tại</p>
            <p><span><kbd>N</kbd></span>Tạo mới trên trang hiện tại</p>
            <p><span><kbd>?</kbd></span>Mở / đóng bảng này</p>
            <p><span><kbd>Esc</kbd></span>Đóng hộp thoại, menu</p>
          </section>
          <section>
            <h4>Chuyển trang · <kbd>G</kbd> rồi</h4>
            {GO_KEYS.filter(([, p]) => available.includes(p)).map(([k, , l]) => <p key={k}><span><kbd>{k.toUpperCase()}</kbd></span>{l}</p>)}
          </section>
        </div>
      </div>
    </div>}
  </>, host);
}
