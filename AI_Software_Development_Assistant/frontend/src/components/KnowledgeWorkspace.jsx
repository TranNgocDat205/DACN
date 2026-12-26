import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle, BookOpen, Check, ChevronDown, Copy, ExternalLink, FileText, LoaderCircle, MessageSquareText, MoreHorizontal, PanelsTopLeft, Pin,
  RefreshCw, SlidersHorizontal, Sparkles, Trash2
} from 'lucide-react';
import PaperPlaneComposer from './PaperPlaneComposer.jsx';
import {AiActivityOrb} from './PremiumMotion.jsx';
import {FloatingMenu} from './WorkspaceKit.jsx';
import {Markdown, fileName, isOfficial} from './notebook/shared.jsx';
import SourcesPanel from './notebook/SourcesPanel.jsx';
import StudioPanel from './notebook/StudioPanel.jsx';
import './KnowledgeWorkspace.css';

/*
 * Tài liệu & RAG, laid out as a notebook with three columns:
 *   Nguồn     – documents of the project; the ticked ones are used by the chat and by Studio
 *   Hỏi đáp   – answers with [n] citations that open the source at the cited passage
 *   Studio    – outputs generated from the sources (audio, slides, mind map...) and notes
 * Every request goes through the authenticated backend API passed in as `api`.
 */

const MAX_HISTORY = 40;
const read = (key, fallback) => { try { return JSON.parse(window.localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };
/* Chat history is a per-browser convenience: one key per user and project. */
const historyKey = (userId, projectId) => `devpilot-rag-chat:${userId || 'me'}:${projectId}`;
function loadHistory(userId, projectId) {
  const raw = read(historyKey(userId, projectId), []);
  return Array.isArray(raw) ? raw.filter(m => m && (m.kind === 'user' || m.kind === 'ai')).slice(-MAX_HISTORY) : [];
}

const STYLES = [['default', 'Mặc định'], ['tutor', 'Hướng dẫn học'], ['analyst', 'Phân tích nghiệp vụ']];
const LENGTHS = [['short', 'Ngắn'], ['default', 'Vừa'], ['long', 'Dài']];

function AiMessage({message, onCite, onSaveNote, canEdit, saved}) {
  const [copied, setCopied] = useState(false);
  const [showSources, setShowSources] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(message.text || ''); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }
    catch { /* clipboard blocked: nothing to do */ }
  }
  const sources = message.sources || [];
  const note = message.mode === 'retrieval_only' ? 'Chưa cấu hình mô hình AI: đây là các đoạn trích truy xuất được.'
    : message.mode === 'not_found' ? 'Không có đoạn nào đủ liên quan trong các nguồn đang chọn.'
    : message.mode === 'no_documents' ? 'Các nguồn đang chọn chưa có nội dung đã lập chỉ mục.' : '';
  return <div className="kw-msg is-ai">
    <div className="kw-answer"><Markdown text={message.text} refs={sources} onCite={onCite} /></div>
    {note && <p className="kw-mode-note">{note}</p>}
    {message.warnings?.length > 0 && <p className="kw-warn"><AlertTriangle size={13} />{message.warnings.join(' · ')}</p>}
    <div className="kw-msg-actions">
      {canEdit && <button type="button" className="is-pin" disabled={saved} onClick={onSaveNote}>{saved ? <><Check size={14} /> Đã lưu</> : <><Pin size={14} /> Lưu vào ghi chú</>}</button>}
      <button type="button" onClick={copy}>{copied ? <><Check size={14} /> Đã chép</> : <><Copy size={14} /> Chép</>}</button>
      {sources.length > 0 && <button type="button" aria-expanded={showSources} onClick={() => setShowSources(v => !v)}><BookOpen size={14} /> {sources.length} đoạn nguồn <ChevronDown size={13} className={showSources ? 'is-up' : ''} /></button>}
    </div>
    {showSources && <ul className="kw-source-list">{sources.map((s, i) => <li key={i}><button type="button" onClick={() => onCite(s)}>
      <i>{i + 1}</i><span><b>{s.document}</b><small>{[s.sourceType === 'OFFICIAL_LIVE' && 'tra cứu trực tuyến', s.publisher, s.page && `trang ${s.page}`, s.chunk && `đoạn ${s.chunk}`,
        typeof s.score === 'number' && `khớp ${Math.round(Math.max(0, Math.min(1, s.score)) * 100)}%`].filter(Boolean).join(' · ')}</small></span>
      {s.sourceType === 'OFFICIAL_LIVE' && <ExternalLink size={13} />}</button></li>)}</ul>}
  </div>;
}

export default function KnowledgeWorkspace({documents = [], busy, api, call, reload, notify, projectId, token, endpoint, canEdit = true, userId}) {
  const [excluded, setExcluded] = useState(() => new Set());
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState(() => loadHistory(userId, projectId));
  const [settings, setSettings] = useState(() => ({style: 'default', length: 'default', official: false, ...read('devpilot-rag-settings', {})}));
  const [menu, setMenu] = useState(null);
  const [pending, setPending] = useState(false);
  const [savedNotes, setSavedNotes] = useState(() => new Set());
  const [openSource, setOpenSource] = useState(null);     // {id, chunk, at}
  const [adding, setAdding] = useState(false);
  const [layout, setLayout] = useState(() => read('devpilot-rag-layout', {}));
  const [view, setView] = useState('chat');               // which column a narrow screen shows
  const [book, setBook] = useState({items: [], overview: null, llmReady: true, loading: true});
  const [openItem, setOpenItem] = useState(null);         // {id, data, error}
  const [making, setMaking] = useState(false);
  const listRef = useRef(null); const rootRef = useRef(null); const moreRef = useRef(null); const tuneRef = useRef(null);
  const knownIds = useRef(new Set());
  const running = useRef(new Set());
  const project = useRef(projectId); project.current = projectId;
  const base = `/projects/${projectId}`;
  const say = useRef(notify); say.current = notify;

  /* Columns fill the rest of the first screen, so the question box is visible without scrolling. */
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const fit = () => {
      let box = el.parentElement;
      while (box && box !== document.body) {
        const oy = getComputedStyle(box).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && box.scrollHeight > box.clientHeight) break;
        box = box.parentElement;
      }
      const inner = box && box !== document.body;
      const top = el.getBoundingClientRect().top + (inner ? box.scrollTop - box.getBoundingClientRect().top : window.scrollY);
      el.style.setProperty('--kw-h', `${Math.round(Math.min(1100, Math.max(480, (inner ? box.clientHeight : window.innerHeight) - top - 20)))}px`);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => { knownIds.current = new Set(documents.map(d => d.id)); }, [documents]);
  useEffect(() => {
    setMessages(loadHistory(userId, projectId));
    setExcluded(new Set()); setQuestion(''); setOpenSource(null); setOpenItem(null); setSavedNotes(new Set()); setAdding(false);
    setBook({items: [], overview: null, llmReady: true, loading: true}); running.current = new Set();
  }, [projectId, userId]);
  useEffect(() => { const keep = messages.filter(m => m.kind !== 'error').slice(-MAX_HISTORY); write(historyKey(userId, projectId), keep.length ? keep : null); }, [messages, userId, projectId]);
  useEffect(() => { write('devpilot-rag-settings', settings); }, [settings]);
  useEffect(() => { write('devpilot-rag-layout', layout); }, [layout]);
  useEffect(() => { const el = listRef.current; if (el && messages.length) el.scrollTo({top: el.scrollHeight, behavior: 'smooth'}); }, [messages.length, pending]);

  /* ── Studio data ─────────────────────────────────────────────── */
  const loadBook = useCallback(async () => {
    try {
      const data = await api(`/projects/${projectId}/notebook`);
      if (project.current !== projectId) return;
      (data.items || []).forEach(i => {
        if (!running.current.has(i.id) || i.status === 'running') return;
        say.current(i.status === 'ready' ? `Đã tạo xong «${i.title}».` : `Không tạo được «${i.title}»: ${i.error}`, i.status === 'ready' ? 'ok' : 'error');
      });
      running.current = new Set((data.items || []).filter(i => i.status === 'running').map(i => i.id));
      setBook({items: data.items || [], overview: data.overview, llmReady: data.llmReady !== false});
    } catch (e) { if (project.current === projectId) setBook(b => ({...b, loading: false, error: `Không tải được Studio: ${e.message}`})); }
  }, [api, projectId]);
  useEffect(() => { loadBook(); }, [loadBook, documents.length]);
  const anyRunning = book.items.some(i => i.status === 'running');
  useEffect(() => {
    if (!anyRunning) return undefined;
    const t = window.setInterval(loadBook, 2500);
    return () => window.clearInterval(t);
  }, [anyRunning, loadBook]);

  const act = async (fn, message) => {
    try { const r = await fn(); await loadBook(); if (message) notify(message); return r; }
    catch (e) { notify(e.message, 'error'); return null; }
  };
  const used = documents.filter(d => !excluded.has(d.id));
  const scopeIds = used.length === documents.length ? undefined : used.map(d => d.id);

  const generate = (kind, options) => act(() => api(`${base}/notebook/generate`, {method: 'POST', body: JSON.stringify({kind, options, documentIds: scopeIds})}));
  const showItem = useCallback(async item => {
    setView('studio'); setLayout(l => ({...l, right: false})); setOpenSource(null);
    setOpenItem({id: item.id, data: item.data ? item : null});
    if (item.data) return;
    try { const data = await api(`/projects/${projectId}/notebook/items/${item.id}`); setOpenItem(o => (o?.id === item.id ? {id: item.id, data} : o)); }
    catch (e) { setOpenItem(o => (o?.id === item.id ? {id: item.id, error: e.message} : o)); }
  }, [api, projectId]);
  const addNote = (title, content, refs) => act(() => api(`${base}/notebook/notes`, {method: 'POST', body: JSON.stringify({title, content, refs})}));
  async function saveNote(values) {
    const saved = await act(() => api(`${base}/notebook/items/${openItem.id}`, {method: 'PUT', body: JSON.stringify(values)}), 'Đã lưu ghi chú.');
    if (saved) setOpenItem({id: saved.id, data: saved});
    return !!saved;
  }
  async function saveAnswer(i) {
    const m = messages[i];
    const asked = messages[i - 1]?.kind === 'user' ? messages[i - 1].text : 'Câu trả lời';
    const ok = await addNote(asked.slice(0, 180), m.text, m.sources || []);
    if (ok) { setSavedNotes(s => new Set(s).add(m.id ?? i)); notify('Đã lưu câu trả lời vào ghi chú.'); }
  }
  async function deleteItem(item) {
    if (item.status !== 'failed' && !window.confirm(`Xóa «${item.title}»? Không khôi phục lại được.`)) return;
    running.current.delete(item.id);
    await act(() => api(`${base}/notebook/items/${item.id}`, {method: 'DELETE'}), `Đã xóa «${item.title}».`);
  }

  /* ── sources ─────────────────────────────────────────────────── */
  const cite = useCallback(source => {
    const doc = documents.find(d => d.externalId === source.documentId) || (!source.documentId && documents.find(d => d.filename === source.document));
    if (doc) { setOpenSource({id: doc.id, chunk: source.chunk, at: Date.now()}); setLayout(l => ({...l, left: false})); setView('sources'); }
    else if (source.url) window.open(source.url, '_blank', 'noopener');
    else say.current('Nguồn này không còn trong dự án.', 'error');
  }, [documents]);
  async function addText(title, text) {
    const form = new FormData();
    form.append('file', new File([text], fileName(title, 'md'), {type: 'text/markdown'}));
    const doc = await call(async () => { const d = await api(`${base}/documents`, {method: 'POST', body: form}); await reload(); return d; });
    if (doc) notify(`Đã thêm nguồn «${doc.filename}».`);
    return !!doc;
  }
  async function toSource(item) {
    const full = await act(() => api(`${base}/notebook/items/${item.id}`));
    if (full) await addText(full.title, (full.kind === 'note' ? full.data.content : full.data.markdown).replace(/\s*\[\d{1,3}\]/g, '') || full.title);
  }
  async function onUploaded(file, doc) {
    const duplicate = doc && knownIds.current.has(doc.id);
    await reload();
    notify(duplicate ? `"${file.name}" giống hệt "${doc.filename}" đã có trong dự án nên không lập chỉ mục lại.` : `Đã lập chỉ mục "${file.name}".`);
  }
  const deleteDoc = async doc => {
    const done = await call(async () => { const r = await api(`${base}/documents/${doc.id}`, {method: 'DELETE'}); await reload(); return r || {}; });
    if (done) notify(`Đã xóa "${doc.filename}" khỏi dự án và chỉ mục RAG.`);
  };
  async function keepNewest(names) {
    const groups = new Map();
    documents.forEach(d => { const k = (d.filename || '').toLowerCase(); if (names.has(k)) groups.set(k, [...(groups.get(k) || []), d]); });
    const older = [...groups.values()].flatMap(list => [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(1));
    if (!older.length || !window.confirm(`Xóa ${older.length} bản cũ trùng tên, chỉ giữ bản mới nhất của mỗi tài liệu?`)) return;
    const done = await call(async () => { for (const d of older) await api(`${base}/documents/${d.id}`, {method: 'DELETE'}); await reload(); return true; });
    if (done) notify(`Đã dọn ${older.length} bản trùng tên.`);
  }

  /* ── chat ────────────────────────────────────────────────────── */
  const canAsk = settings.official ? used.length > 0 || !documents.length : used.length > 0;
  async function ask(text, only) {
    const q = String(text ?? question).trim();
    if (!q || busy || pending) return false;
    if (!canAsk && !only) { notify('Chọn ít nhất một nguồn ở cột Nguồn để hỏi.', 'error'); return false; }
    setView('chat');
    const ids = only ? [only.id] : scopeIds;
    const history = messages.filter(m => m.kind === 'user' || m.kind === 'ai').slice(-6).map(m => ({role: m.kind, text: String(m.text || '').slice(0, 2000)}));
    setMessages(a => [...a, {kind: 'user', text: q, scope: only ? only.filename : ids ? `${ids.length}/${documents.length} nguồn` : ''}]);
    if (text === undefined) setQuestion('');
    setPending(true);
    const asked = projectId;
    let result = null;
    try {
      result = await call(() => api(`${base}/chat`, {method: 'POST', body: JSON.stringify({question: q, includeOfficialSources: settings.official,
        documentIds: ids, history, style: settings.style, length: settings.length})}));
    } finally { setPending(false); }
    if (project.current !== asked) return false;
    if (result) setMessages(a => [...a, {kind: 'ai', id: `${Date.now()}`, text: result.answer, sources: result.sources, mode: result.mode, warnings: result.warnings}]);
    else setMessages(a => [...a, {kind: 'error', text: 'Không nhận được câu trả lời. Kiểm tra AI Service rồi thử lại.', question: q}]);
    return !!result;
  }
  const submit = e => { e.preventDefault(); return ask(); };
  async function makeOverview() {
    setMaking(true);
    await act(() => api(`${base}/notebook/overview`, {method: 'POST'}));
    setMaking(false);
  }
  const overview = book.overview;
  const suggestions = useMemo(() => {
    const asked = new Set(messages.filter(m => m.kind === 'user').map(m => m.text));
    const latest = documents.find(d => !isOfficial(d)) || documents[0];
    const list = overview?.questions?.length ? overview.questions : documents.length
      ? [`Tóm tắt nội dung chính của ${latest.filename}`, 'Liệt kê các yêu cầu chức năng được mô tả trong tài liệu', 'Tài liệu nêu những rủi ro hoặc ràng buộc kỹ thuật nào?'] : [];
    return list.filter(q => !asked.has(q)).slice(0, 3);
  }, [documents, overview, messages]);
  const last = messages[messages.length - 1];
  const thinking = busy || pending;

  return <div className="kw-frame" ref={rootRef}>
    <div className="kw-switcher" role="tablist" aria-label="Khu vực">
      {[['sources', 'Nguồn', FileText], ['chat', 'Hỏi đáp', MessageSquareText], ['studio', 'Studio', PanelsTopLeft]].map(([k, label, Icon]) =>
        <button type="button" role="tab" key={k} aria-selected={view === k} className={view === k ? 'is-on' : ''} onClick={() => setView(k)}><Icon size={15} /> {label}</button>)}
    </div>
    <div className="kw" data-view={view} data-left={layout.left ? 'rail' : openSource ? 'wide' : 'normal'} data-right={layout.right ? 'rail' : openItem ? 'wide' : 'normal'}>
      <SourcesPanel documents={documents} excluded={excluded} setExcluded={setExcluded} busy={busy} canEdit={canEdit} projectId={projectId} api={api} token={token}
        endpoint={endpoint} notify={notify} reload={reload} onUploaded={onUploaded} onDelete={deleteDoc} onKeepNewest={keepNewest} onAddText={addText}
        open={openSource} setOpen={setOpenSource} collapsed={!!layout.left} setCollapsed={v => setLayout(l => ({...l, left: v}))} onAsk={ask} adding={adding} setAdding={setAdding} />

      <section className="kw-panel kw-chat" aria-label="Hỏi đáp có dẫn chứng">
        <header className="nb-head"><h3>Hỏi đáp</h3>
          <button type="button" ref={tuneRef} className="kw-icon" onClick={() => setMenu(m => (m === 'tune' ? null : 'tune'))} aria-label="Tùy chỉnh câu trả lời" title="Tùy chỉnh câu trả lời"><SlidersHorizontal size={16} /></button>
          <button type="button" ref={moreRef} className="kw-icon" onClick={() => setMenu(m => (m === 'more' ? null : 'more'))} aria-label="Thêm thao tác"><MoreHorizontal size={17} /></button>
        </header>
        {menu === 'tune' && <FloatingMenu anchor={tuneRef.current} align="end" width={290} onClose={() => setMenu(null)}><div className="ws-menu ws-menu-float nb-tune">
          {[['Phong cách', 'style', STYLES], ['Độ dài', 'length', LENGTHS]].map(([label, key, options]) => <fieldset className="nb-field" key={key}><legend>{label}</legend><div className="nb-seg">{options.map(([v, t]) =>
            <button type="button" key={v} aria-pressed={settings[key] === v} className={settings[key] === v ? 'is-on' : ''} onClick={() => setSettings(s => ({...s, [key]: v}))}>{t}</button>)}</div></fieldset>)}
          <button type="button" role="switch" aria-checked={settings.official} className={'kw-switch' + (settings.official ? ' is-on' : '')} onClick={() => setSettings(s => ({...s, official: !s.official}))}><i aria-hidden="true" /> Tra cứu thêm nguồn web chính thống</button>
          <p className="nb-hint">Tra cứu web làm câu trả lời chậm hơn.</p>
        </div></FloatingMenu>}
        {menu === 'more' && <FloatingMenu anchor={moreRef.current} align="end" width={230} onClose={() => setMenu(null)}><div className="ws-menu ws-menu-float">
          <button type="button" className="ws-menu-item" disabled={!messages.length} onClick={() => { setMenu(null); if (window.confirm('Xóa cuộc trò chuyện này trên trình duyệt?')) setMessages([]); }}><Trash2 size={14} /><span className="ws-menu-label">Xóa cuộc trò chuyện</span></button>
          <button type="button" className="ws-menu-item" disabled={making || !documents.length} onClick={() => { setMenu(null); makeOverview(); }}><RefreshCw size={14} /><span className="ws-menu-label">Tạo lại tổng quan</span></button>
        </div></FloatingMenu>}

        <div className="kw-messages" ref={listRef} aria-live="polite">
          <div className="kw-overview">
            <div className="kw-intro-orb" aria-hidden="true"><AiActivityOrb busy={making} /></div>
            {!documents.length ? <><h3>Thêm nguồn để bắt đầu</h3><p>AI đọc tài liệu của dự án, trả lời kèm trích dẫn và tạo báo cáo, trình bày, bài kiểm tra từ chính tài liệu đó.</p>
              {canEdit && <button type="button" className="nb-btn is-main" onClick={() => setAdding(true)}>Thêm nguồn</button>}</>
              : overview ? <><h3>{overview.title || 'Tổng quan'}</h3><small>{overview.documentIds?.length} nguồn{overview.stale ? ' · nguồn đã thay đổi' : ''}</small><p>{overview.summary}</p>
                {overview.topics?.length > 0 && <div className="nb-topics">{overview.topics.map(t => <button type="button" key={t} disabled={thinking} onClick={() => ask(`Trình bày về ${t} theo các nguồn.`)}>{t}</button>)}</div>}
                {overview.stale && <button type="button" className="nb-btn" disabled={making} onClick={makeOverview}>{making ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />} Cập nhật tổng quan</button>}</>
              : <><h3>Hỏi về {documents.length} nguồn của dự án</h3><p>Câu trả lời chỉ dựa trên các nguồn đang chọn. Bấm số trích dẫn để mở đúng đoạn trong tài liệu.</p>
                {book.llmReady && !book.error && <button type="button" className="nb-btn" disabled={making} onClick={makeOverview}>{making ? <><LoaderCircle size={14} className="spin" /> Đang đọc các nguồn…</> : <><Sparkles size={14} /> Tạo tổng quan các nguồn</>}</button>}</>}
          </div>
          {messages.map((m, i) => m.kind === 'user'
            ? <div key={i} className="kw-msg is-user"><div className="kw-bubble">{m.text}</div>{m.scope && <span className="kw-scope-tag"><FileText size={12} /> {m.scope}</span>}</div>
            : m.kind === 'error'
              ? <div key={i} className="kw-msg is-error"><AlertTriangle size={15} /><span>{m.text}</span>
                <button type="button" disabled={thinking} onClick={() => { setMessages(a => a.filter((_, j) => j !== i && j !== i - 1)); ask(m.question); }}>Thử lại</button></div>
              : <AiMessage key={i} message={m} onCite={cite} canEdit={canEdit} saved={savedNotes.has(m.id ?? i)} onSaveNote={() => saveAnswer(i)} />)}
          {pending && <div className="kw-msg is-typing" role="status"><div className="kw-typing"><span>Đang đọc {used.length} nguồn</span><i /><i /><i /></div></div>}
          {!pending && last?.kind !== 'error' && suggestions.length > 0 && <div className="kw-suggest">{suggestions.map(s => <button type="button" key={s} disabled={thinking} onClick={() => ask(s)}>{s}</button>)}</div>}
        </div>

        <div className="kw-compose">
          <PaperPlaneComposer key={projectId} value={question} onChange={setQuestion} onSubmit={submit} disabled={thinking || !canAsk} hideOption
            includeOfficial={settings.official} onIncludeOfficialChange={() => {}} placeholder={canAsk ? 'Đặt câu hỏi về các nguồn' : documents.length ? 'Chọn ít nhất một nguồn để hỏi' : 'Thêm nguồn để bắt đầu hỏi'} />
          <p className="kw-compose-note"><span>{used.length} nguồn{settings.official ? ' + web chính thống' : ''}</span> AI có thể sai, hãy kiểm tra lại bằng trích dẫn.</p>
        </div>
      </section>

      <StudioPanel book={book} canEdit={canEdit} sourceCount={used.length} collapsed={!!layout.right} setCollapsed={v => setLayout(l => ({...l, right: v}))}
        open={openItem?.id} openData={openItem?.data} openError={openItem?.error} onOpen={showItem} onClose={() => setOpenItem(null)} onGenerate={generate}
        onRetry={i => act(() => api(`${base}/notebook/items/${i.id}/retry`, {method: 'POST'}))} onDelete={deleteItem}
        onRename={(i, title) => act(() => api(`${base}/notebook/items/${i.id}`, {method: 'PUT', body: JSON.stringify({title})}))} onToSource={toSource}
        onNewNote={async () => { const n = await addNote('Ghi chú mới', '', []); if (n) showItem(n); }} onSaveNote={saveNote} onCite={cite} onAsk={ask} onReload={loadBook} />
    </div>
  </div>;
}
