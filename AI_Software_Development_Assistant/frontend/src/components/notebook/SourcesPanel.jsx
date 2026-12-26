import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle, ArrowLeft, Check, ClipboardPaste, ExternalLink, FileSearch, FileText, Globe2, LoaderCircle,
  PanelLeftClose, PanelLeftOpen, Plus, Search, Shield, Sparkles, Trash2, UploadCloud, X
} from 'lucide-react';
import DocumentDropUploader from '../DocumentDropUploader.jsx';
import OfficialRagSources from '../OfficialRagSources.jsx';
import {fold} from '../WorkspaceKit.jsx';
import {Dialog, EXT, extOf, isOfficial, niceDate} from './shared.jsx';

function DocIcon({doc}) {
  const [tag, color] = isOfficial(doc) ? ['WEB', '#0f9f8f'] : (EXT[extOf(doc.filename)] || ['FILE', '#8e8a97']);
  return <span className="kw-ext" style={{'--c': color}} aria-hidden="true">{isOfficial(doc) ? <Shield size={14} /> : tag}</span>;
}

function DocRow({doc, selected, onSelect, onOpen, onDelete, canEdit, busy, duplicate}) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return undefined;
    const t = window.setTimeout(() => setConfirm(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirm]);
  return <li className={'kw-doc' + (selected ? '' : ' is-off')}>
    <button type="button" className="kw-doc-open" onClick={() => onOpen(doc)} title={`Mở ${doc.filename}`}>
      <DocIcon doc={doc} />
      <span className="kw-doc-main">
        <strong>{doc.filename}</strong>
        <span>{doc.chunkCount} đoạn · {isOfficial(doc) ? (doc.publisher || 'Nguồn web') : niceDate(doc.createdAt)}
          {duplicate && <em className="kw-dup">Trùng tên</em>}</span>
      </span>
    </button>
    {canEdit && (confirm
      ? <button type="button" className="kw-danger" disabled={busy} onClick={() => { setConfirm(false); onDelete(doc); }}>Xóa</button>
      : <button type="button" className="kw-icon" disabled={busy} onClick={() => setConfirm(true)} title="Xóa nguồn" aria-label={`Xóa ${doc.filename}`}><Trash2 size={15} /></button>)}
    <label className="kw-check" title={selected ? 'Đang dùng nguồn này' : 'Không dùng nguồn này'}>
      <input type="checkbox" checked={selected} onChange={() => onSelect(doc.id)} aria-label={`Dùng ${doc.filename}`} />
      <span aria-hidden="true"><Check size={11} /></span>
    </label>
  </li>;
}

/* The document itself: AI guide on top, full text below, cited passage highlighted. */
function SourceReader({doc, target, api, projectId, onBack, onAsk, notify}) {
  const [state, setState] = useState({loading: true});
  const [guiding, setGuiding] = useState(false);
  const body = useRef(null);
  const base = `/projects/${projectId}/documents/${doc.id}`;
  useEffect(() => {
    let on = true;
    setState({loading: true});
    api(`${base}/content`).then(d => { if (on) setState({data: d, guide: d.guide}); }).catch(e => { if (on) setState({error: e.message}); });
    return () => { on = false; };
  }, [api, base]);
  useLayoutEffect(() => {
    const el = body.current?.querySelector('.is-cited');
    if (el) body.current.scrollTo({top: el.offsetTop - 60, behavior: 'smooth'});
  }, [state.data, target?.chunk, target?.at]);
  async function makeGuide() {
    setGuiding(true);
    try { const guide = await api(`${base}/guide`, {method: 'POST'}); setState(s => ({...s, guide})); }
    catch (e) { notify(e.message, 'error'); } finally { setGuiding(false); }
  }
  let page = null;
  return <>
    <header className="nb-head is-reader">
      <button type="button" className="kw-icon" onClick={onBack} aria-label="Quay lại danh sách nguồn"><ArrowLeft size={17} /></button>
      <h3 title={doc.filename}>{doc.filename}</h3>
      {doc.sourceUrl && <a className="kw-icon" href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label="Mở trang gốc" title="Mở trang gốc"><ExternalLink size={15} /></a>}
    </header>
    <div className="nb-reader" ref={body}>
      {state.loading && <p className="nb-loading"><LoaderCircle size={15} className="spin" /> Đang mở nguồn…</p>}
      {state.error && <p className="nb-error"><AlertTriangle size={15} /> {state.error}</p>}
      {state.data && <>
        <section className="nb-guide">
          <h4><Sparkles size={14} /> Hướng dẫn nguồn</h4>
          {state.guide ? <>
            <p>{state.guide.summary}</p>
            <div className="nb-topics">{(state.guide.topics || []).map(t =>
              <button type="button" key={t} onClick={() => onAsk(`Tài liệu nói gì về ${t}?`, doc)}>{t}</button>)}</div>
          </> : <button type="button" className="nb-btn" disabled={guiding} onClick={makeGuide}>
            {guiding ? <><LoaderCircle size={14} className="spin" /> Đang đọc và tóm tắt…</> : <><Sparkles size={14} /> Tóm tắt nguồn này</>}
          </button>}
        </section>
        {state.data.chunks.map(c => {
          const head = c.page && c.page !== page ? c.page : null; page = c.page;
          return <React.Fragment key={c.chunk}>
            {head && <span className="nb-page">Trang {head}</span>}
            <p className={target?.chunk === c.chunk ? 'is-cited' : ''}>{c.text}</p>
          </React.Fragment>;
        })}
      </>}
    </div>
  </>;
}

function PasteText({onSave}) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  return <form className="nb-paste" onSubmit={async e => {
    e.preventDefault(); setSaving(true);
    const ok = await onSave(title.trim() || 'Văn bản đã dán', text);
    setSaving(false); if (ok) { setTitle(''); setText(''); }
  }}>
    <input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="Tên nguồn" aria-label="Tên nguồn" />
    <textarea value={text} onChange={e => setText(e.target.value)} maxLength={400000} placeholder="Dán nội dung: biên bản họp, email yêu cầu, mô tả nghiệp vụ…" aria-label="Nội dung" />
    <button type="submit" className="nb-btn is-main" disabled={saving || !text.trim()}>{saving ? <><LoaderCircle size={14} className="spin" /> Đang lập chỉ mục…</> : 'Thêm vào nguồn'}</button>
  </form>;
}

export default function SourcesPanel({
  documents, excluded, setExcluded, busy, canEdit, projectId, api, token, endpoint, notify, reload,
  onUploaded, onDelete, onKeepNewest, onAddText, open, setOpen, collapsed, setCollapsed, onAsk, adding, setAdding,
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('upload');
  const duplicates = useMemo(() => {
    const seen = new Map();
    documents.forEach(d => { const k = (d.filename || '').toLowerCase(); seen.set(k, (seen.get(k) || 0) + 1); });
    return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
  }, [documents]);
  const visible = documents.filter(d => !query.trim() || fold(d.filename).includes(fold(query.trim())));
  const allOn = visible.length > 0 && visible.every(d => !excluded.has(d.id));
  const toggle = id => setExcluded(old => { const n = new Set(old); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setExcluded(old => {
    const n = new Set(old);
    visible.forEach(d => (allOn ? n.add(d.id) : n.delete(d.id)));
    return n;
  });
  const openDoc = open && documents.find(d => d.id === open.id);

  const dialog = canEdit && <Dialog open={adding} keep onClose={() => setAdding(false)} title="Thêm nguồn" wide>
    <div className="kw-tabs is-three" role="tablist">
      {[['upload', 'Tải tệp lên', UploadCloud], ['web', 'Tìm trên web', Globe2], ['text', 'Dán văn bản', ClipboardPaste]].map(([k, label, Icon]) =>
        <button type="button" role="tab" key={k} aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}><Icon size={15} /> {label}</button>)}
    </div>
    <div hidden={tab !== 'upload'}>
      <DocumentDropUploader key={projectId} projectId={projectId} endpoint={endpoint} token={token} onUploaded={onUploaded} onError={m => notify(m, 'error')} />
      <p className="nb-hint">Có thể đóng cửa sổ này, tệp vẫn tiếp tục được tải và lập chỉ mục.</p>
    </div>
    {adding && tab === 'web' && <OfficialRagSources projectId={projectId} api={api} documents={documents} onImported={reload} notify={notify} canEdit />}
    <div hidden={tab !== 'text'}><PasteText onSave={onAddText} /></div>
  </Dialog>;

  if (collapsed) return <section className="kw-panel kw-sources-col is-rail" aria-label="Nguồn">
    <button type="button" className="kw-icon" onClick={() => setCollapsed(false)} aria-label="Mở cột Nguồn" title="Mở cột Nguồn"><PanelLeftOpen size={18} /></button>
    {canEdit && <button type="button" className="kw-icon" onClick={() => setAdding(true)} aria-label="Thêm nguồn" title="Thêm nguồn"><Plus size={18} /></button>}
    <span className="nb-rail-list">{documents.slice(0, 12).map(d => <button type="button" key={d.id} title={d.filename} aria-label={`Mở ${d.filename}`}
      onClick={() => { setCollapsed(false); setOpen({id: d.id}); }}><DocIcon doc={d} /></button>)}</span>
    {dialog}
  </section>;

  return <section className="kw-panel kw-sources-col" aria-label="Nguồn">
    {openDoc
      ? <SourceReader key={openDoc.id} doc={openDoc} target={open} api={api} projectId={projectId} notify={notify} onBack={() => setOpen(null)} onAsk={onAsk} />
      : <>
        <header className="nb-head"><h3>Nguồn</h3>
          <button type="button" className="kw-icon nb-collapse" onClick={() => setCollapsed(true)} aria-label="Thu gọn cột Nguồn" title="Thu gọn"><PanelLeftClose size={17} /></button></header>
        <div className="nb-sources">
          {canEdit
            ? <button type="button" className="nb-btn is-wide" onClick={() => setAdding(true)}><Plus size={16} /> Thêm nguồn</button>
            : <p className="kw-readonly"><Shield size={14} /> Bạn có quyền xem: hỏi đáp được, nhưng không thêm nguồn hoặc tạo nội dung.</p>}
          {duplicates.size > 0 && canEdit && <div className="kw-dup-banner" role="status">
            <AlertTriangle size={15} /><span>Có tài liệu trùng tên, câu trả lời có thể lặp nguồn.</span>
            <button type="button" disabled={busy} onClick={() => onKeepNewest(duplicates)}>Giữ bản mới</button>
          </div>}
          {documents.length > 5 && <label className="kw-search"><Search size={15} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm nguồn" aria-label="Tìm nguồn" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Xóa từ khóa"><X size={13} /></button>}</label>}
          {documents.length > 0 && <label className="nb-all"><span>Chọn tất cả</span>
            <span className="kw-check"><input type="checkbox" checked={allOn} onChange={toggleAll} disabled={!visible.length} /><span aria-hidden="true"><Check size={11} /></span></span></label>}
          {visible.length
            ? <ul className="kw-docs">{visible.map(doc => <DocRow key={doc.id} doc={doc} selected={!excluded.has(doc.id)} onSelect={toggle}
                onOpen={d => setOpen({id: d.id})} onDelete={onDelete} canEdit={canEdit} busy={busy} duplicate={duplicates.has((doc.filename || '').toLowerCase())} />)}</ul>
            : <div className="kw-empty-list">{documents.length ? <FileSearch size={22} /> : <FileText size={22} />}
              <b>{documents.length ? 'Không có nguồn khớp từ khóa' : 'Chưa có nguồn nào'}</b>
              <span>{documents.length ? 'Thử từ khóa khác.' : 'Thêm PDF, DOCX, TXT, MD, trang web chính thống hoặc dán văn bản.'}</span></div>}
        </div>
      </>}
    {dialog}
  </section>;
}
