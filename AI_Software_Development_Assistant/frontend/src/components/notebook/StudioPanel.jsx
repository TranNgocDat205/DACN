import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle, AudioLines, ChevronRight, FileDown, FilePlus2, FileText, GalleryHorizontalEnd, ListChecks, LoaderCircle, Maximize2, Minimize2,
  MoreVertical, Network, NotebookPen, PanelRightClose, PanelRightOpen, Pencil, Plus, Presentation, RotateCcw, SlidersHorizontal, Sparkles, Table2, Trash2, X
} from 'lucide-react';
import {FloatingMenu} from '../WorkspaceKit.jsx';
import {Dialog, ago} from './shared.jsx';
import {EXPORT_LABEL, ItemView, exportItem} from './viewers.jsx';

const KINDS = {
  audio: ['Tổng quan âm thanh', AudioLines, '#6d7cf5'],
  slides: ['Bản trình bày', Presentation, '#e0607e'],
  mindmap: ['Bản đồ tư duy', Network, '#a26bea'],
  report: ['Báo cáo', FileText, '#d08a1d'],
  flashcards: ['Thẻ ghi nhớ', GalleryHorizontalEnd, '#e06a3f'],
  quiz: ['Bài kiểm tra', ListChecks, '#1f9fc4'],
  table: ['Bảng dữ liệu', Table2, '#23a26d'],
  note: ['Ghi chú', NotebookPen, '#8a8f9e'],
};
const FORMATS = {
  report: [['briefing', 'Bản tóm lược', 'Ý chính, số liệu và điểm cần quyết định'], ['srs', 'Đặc tả yêu cầu (SRS)', 'Yêu cầu chức năng, phi chức năng, ràng buộc, chỗ còn thiếu'],
    ['study_guide', 'Hướng dẫn học tập', 'Khái niệm, thuật ngữ, câu hỏi ôn tập'], ['faq', 'Câu hỏi thường gặp', 'Dành cho người mới vào dự án'],
    ['timeline', 'Dòng thời gian', 'Các mốc, giai đoạn và người liên quan'], ['custom', 'Tự mô tả', 'Viết yêu cầu của bạn ở ô bên dưới']],
  audio: [['deep_dive', 'Trò chuyện chuyên sâu', 'Hai người dẫn phân tích và nối các chủ đề'], ['brief', 'Tóm lược nhanh', 'Chỉ các ý cốt lõi'],
    ['critique', 'Góp ý', 'Nhận xét điểm mạnh, chỗ thiếu'], ['debate', 'Tranh luận', 'Hai góc nhìn trái chiều']],
};
const AMOUNT = {audio: 'Độ dài', slides: 'Số trang', flashcards: 'Số thẻ', quiz: 'Số câu', table: 'Số dòng'};

function Segment({label, value, options, onChange}) {
  return <fieldset className="nb-field"><legend>{label}</legend><div className="nb-seg">{options.map(([v, text]) =>
    <button type="button" key={v} aria-pressed={value === v} className={value === v ? 'is-on' : ''} onClick={() => onChange(v)}>{text}</button>)}</div></fieldset>;
}

function Customize({kind, scope, onClose, onCreate}) {
  const [opts, setOpts] = useState({format: FORMATS[kind]?.[0][0], amount: 'standard', level: 'medium', language: 'vi', focus: ''});
  const set = (k, v) => setOpts(o => ({...o, [k]: v}));
  const needText = opts.format === 'custom' && !opts.focus.trim();
  return <Dialog open onClose={onClose} title={`Tạo ${KINDS[kind][0].toLowerCase()}`}>
    <form className="nb-form" onSubmit={e => { e.preventDefault(); if (!needText) onCreate(kind, opts); }}>
      {FORMATS[kind] && <div className="nb-formats" role="radiogroup" aria-label="Định dạng">{FORMATS[kind].map(([v, name, text]) =>
        <button type="button" key={v} role="radio" aria-checked={opts.format === v} className={opts.format === v ? 'is-on' : ''} onClick={() => set('format', v)}><b>{name}</b><span>{text}</span></button>)}</div>}
      {AMOUNT[kind] && opts.format !== 'brief' && <Segment label={AMOUNT[kind]} value={opts.amount} onChange={v => set('amount', v)} options={[['few', 'Ít'], ['standard', 'Vừa'], ['more', 'Nhiều']]} />}
      {(kind === 'quiz' || kind === 'flashcards') && <Segment label="Độ khó" value={opts.level} onChange={v => set('level', v)} options={[['easy', 'Dễ'], ['medium', 'Trung bình'], ['hard', 'Khó']]} />}
      <Segment label="Ngôn ngữ" value={opts.language} onChange={v => set('language', v)} options={[['vi', 'Tiếng Việt'], ['en', 'English']]} />
      <label className="nb-field"><span>{opts.format === 'custom' ? 'Mô tả báo cáo bạn cần' : 'Tập trung vào (không bắt buộc)'}</span>
        <textarea rows={3} maxLength={500} value={opts.focus} onChange={e => set('focus', e.target.value)} placeholder="VD: chỉ phần đăng nhập và phân quyền" /></label>
      <footer><span>{scope}</span><button type="submit" className="nb-btn is-main" disabled={needText}><Sparkles size={14} /> Tạo</button></footer>
    </form>
  </Dialog>;
}

function ItemRow({item, canEdit, onOpen, onRetry, onDelete, onRename, onToSource}) {
  const [menu, setMenu] = useState(false);
  const [name, setName] = useState(null);
  const more = useRef(null);
  const [label, Icon, colour] = KINDS[item.kind] || KINDS.note;
  const running = item.status === 'running'; const failed = item.status === 'failed';
  const pick = fn => () => { setMenu(false); fn(); };
  const submit = () => { const t = name.trim(); setName(null); if (t && t !== item.title) onRename(item, t); };
  return <li className={'nb-item' + (running ? ' is-running' : '') + (failed ? ' is-failed' : '')} style={{'--k': colour}}>
    <span className="nb-item-icon" aria-hidden="true">{running ? <LoaderCircle size={18} className="spin" /> : failed ? <AlertTriangle size={18} /> : <Icon size={18} />}</span>
    {name !== null
      ? <input className="nb-rename" value={name} autoFocus maxLength={200} aria-label="Tên mới" onChange={e => setName(e.target.value)} onBlur={submit}
          onKeyDown={e => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') { e.stopPropagation(); setName(null); } }} />
      : <button type="button" className="nb-item-main" disabled={running || failed} onClick={() => onOpen(item)}>
        <strong>{item.title}</strong>
        <small>{running ? 'Đang tạo, bạn có thể làm việc khác…' : failed ? item.error
          : item.kind === 'note' ? (item.preview || 'Ghi chú trống') : `${label} · ${item.documents?.length || 0} nguồn · ${ago(item.createdAt)}`}</small>
      </button>}
    {failed && canEdit && <button type="button" className="kw-icon" onClick={() => onRetry(item)} aria-label="Thử lại" title="Thử lại"><RotateCcw size={15} /></button>}
    {canEdit && <button type="button" ref={more} className="kw-icon" onClick={() => setMenu(v => !v)} aria-label={`Thao tác với ${item.title}`} aria-expanded={menu}><MoreVertical size={16} /></button>}
    {menu && <FloatingMenu anchor={more.current} align="end" width={190} onClose={() => setMenu(false)}><div className="ws-menu ws-menu-float">
      <button type="button" className="ws-menu-item" onClick={pick(() => setName(item.title))}><Pencil size={14} /><span className="ws-menu-label">Đổi tên</span></button>
      {(item.kind === 'note' || item.kind === 'report') && !failed && !running && <button type="button" className="ws-menu-item" onClick={pick(() => onToSource(item))}><FilePlus2 size={14} /><span className="ws-menu-label">Chuyển thành nguồn</span></button>}
      <button type="button" className="ws-menu-item" onClick={pick(() => onDelete(item))}><Trash2 size={14} /><span className="ws-menu-label">{running ? 'Hủy và xóa' : 'Xóa'}</span></button>
    </div></FloatingMenu>}
  </li>;
}

function OpenItem({item, error, canEdit, onClose, onCite, onAsk, onSaveNote}) {
  const [full, setFull] = useState(false);
  const svg = useRef(null); const wrap = useRef(null);
  useEffect(() => { if (full) wrap.current?.focus({preventScroll: true}); }, [full]);
  const leave = fn => (...a) => { setFull(false); fn(...a); };
  const [label] = item ? KINDS[item.kind] : [''];
  const c = item?.coverage;
  const content = <>
    <header className="nb-head is-reader">
      <span className="nb-crumb"><button type="button" onClick={onClose}>Studio</button><ChevronRight size={14} /><b>{label}</b></span>
      {item && <button type="button" className="kw-icon" onClick={() => exportItem(item, svg.current)} aria-label={EXPORT_LABEL[item.kind]} title={EXPORT_LABEL[item.kind]}><FileDown size={16} /></button>}
      {item && <button type="button" className="kw-icon nb-expand" onClick={() => setFull(v => !v)} aria-label={full ? 'Thu nhỏ' : 'Mở rộng'} title={full ? 'Thu nhỏ' : 'Mở rộng'}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>}
      <button type="button" className="kw-icon" onClick={full ? () => setFull(false) : onClose} aria-label="Đóng"><X size={17} /></button>
    </header>
    {error ? <p className="nb-error"><AlertTriangle size={15} /> {error}</p>
      : !item ? <p className="nb-loading"><LoaderCircle size={15} className="spin" /> Đang mở…</p>
      : <div className={'nb-view is-' + item.kind}>
        <h3 className="nb-title">{item.title}</h3>
        {c && <p className="nb-cover-note">{c.used < c.total
          ? `Dựa trên ${c.used}/${c.total} đoạn tiêu biểu của ${c.documents}/${c.totalDocuments} nguồn, vì toàn bộ nội dung vượt quá sức chứa của mô hình.`
          : `Dựa trên toàn bộ ${c.total} đoạn của ${c.totalDocuments} nguồn.`} AI có thể sai, hãy kiểm tra với nguồn.</p>}
        <ItemView key={item.id + item.updatedAt} item={item} svgRef={svg} canEdit={canEdit} onCite={leave(onCite)} onAsk={leave(onAsk)} onSave={onSaveNote} />
      </div>}
  </>;
  return full
    ? createPortal(<div className="nb-layer nb-full" ref={wrap} tabIndex={-1} role="dialog" aria-modal="true" aria-label={item.title} onKeyDown={e => { if (e.key === 'Escape') setFull(false); }}>{content}</div>, document.querySelector('.app-shell') || document.body)
    : content;
}

export default function StudioPanel({
  book, canEdit, sourceCount, collapsed, setCollapsed, open, openData, openError, onOpen, onClose, onGenerate, onRetry, onDelete, onRename, onToSource,
  onNewNote, onSaveNote, onCite, onAsk, onReload,
}) {
  const [custom, setCustom] = useState(null);
  const blocked = !canEdit ? 'Tài khoản chỉ có quyền xem dự án' : !sourceCount ? 'Chọn ít nhất một nguồn' : !book.llmReady ? 'Chưa cấu hình mô hình AI' : '';
  const start = kind => (kind === 'report' ? setCustom(kind) : onGenerate(kind, {}));
  if (collapsed) return <section className="kw-panel kw-studio-col is-rail" aria-label="Studio">
    <button type="button" className="kw-icon" onClick={() => setCollapsed(false)} aria-label="Mở cột Studio" title="Mở cột Studio"><PanelRightOpen size={18} /></button>
    {Object.entries(KINDS).filter(([k]) => k !== 'note').map(([k, [label, Icon, colour]]) => <button type="button" key={k} className="kw-icon" style={{color: colour}} title={blocked || `Tạo ${label.toLowerCase()}`}
      aria-label={`Tạo ${label.toLowerCase()}`} disabled={!!blocked} onClick={() => { setCollapsed(false); start(k); }}><Icon size={18} /></button>)}
  </section>;
  return <section className="kw-panel kw-studio-col" aria-label="Studio">
    {open ? <OpenItem key={open} item={openData} error={openError} canEdit={canEdit} onClose={onClose} onCite={onCite} onAsk={onAsk} onSaveNote={onSaveNote} />
      : <>
        <header className="nb-head"><h3>Studio</h3>
          <button type="button" className="kw-icon nb-collapse" onClick={() => setCollapsed(true)} aria-label="Thu gọn cột Studio" title="Thu gọn"><PanelRightClose size={17} /></button></header>
        <div className="nb-studio">
          <div className="nb-tiles">{Object.entries(KINDS).filter(([k]) => k !== 'note').map(([k, [label, Icon, colour]]) =>
            <div key={k} className="nb-tile" style={{'--k': colour}}>
              <button type="button" className="nb-tile-main" disabled={!!blocked} title={blocked || `Tạo ${label.toLowerCase()} từ ${sourceCount} nguồn`} onClick={() => start(k)}><Icon size={18} /><span>{label}</span></button>
              {k !== 'report' && <button type="button" className="kw-icon" disabled={!!blocked} onClick={() => setCustom(k)} aria-label={`Tùy chỉnh ${label.toLowerCase()}`} title="Tùy chỉnh"><SlidersHorizontal size={14} /></button>}
            </div>)}</div>
          {blocked && canEdit && <p className="nb-hint">{blocked === 'Chưa cấu hình mô hình AI' ? 'Chưa cấu hình mô hình AI: bật Ollama hoặc đặt AI_API_KEY trong ai-service/.env để dùng Studio.' : `${blocked} ở cột Nguồn để tạo nội dung.`}</p>}
          {book.error && <p className="nb-error"><AlertTriangle size={15} /> <span>{book.error}</span> <button type="button" className="kw-link" onClick={onReload}>Tải lại</button></p>}
          {book.items.length > 0
            ? <ul className="nb-items">{book.items.map(i => <ItemRow key={i.id} item={i} canEdit={canEdit} onOpen={onOpen} onRetry={onRetry} onDelete={onDelete} onRename={onRename} onToSource={onToSource} />)}</ul>
            : !book.error && !book.loading && <div className="nb-studio-empty"><Sparkles size={20} /><p>Nội dung bạn tạo và ghi chú sẽ nằm ở đây. Cả nhóm dự án cùng xem được.</p></div>}
          {canEdit && <button type="button" className="nb-btn nb-add-note" onClick={onNewNote}><Plus size={16} /> Thêm ghi chú</button>}
        </div>
      </>}
    {custom && <Customize kind={custom} scope={`Dùng ${sourceCount} nguồn đang chọn`} onClose={() => setCustom(null)} onCreate={(k, o) => { setCustom(null); onGenerate(k, o); }} />}
  </section>;
}
