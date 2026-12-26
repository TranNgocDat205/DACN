import ProjectRoleNotice from './components/ProjectRoleNotice.jsx';
import React, {useEffect,useState,useMemo,useCallback,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {LayoutDashboard,FolderKanban,FileText,GitBranch,Columns3,BookOpen,Users,LogOut,Plus,Search,ChevronDown,Sparkles,PanelLeftClose,PanelLeftOpen,ArrowRight,LoaderCircle,Trash2,CheckCircle2,AlertCircle,ExternalLink,Send,UploadCloud,Menu,CalendarDays,Target,Play,Edit3,X,ClipboardList,Check,Shield,Layers,Clock,Database,RefreshCw} from 'lucide-react';
import './style.css';
import CompactSidebar from './components/CompactSidebar.jsx';
import AuthExperience from './components/AuthExperience.jsx';
import LandingPage from './components/LandingPage.jsx';
import DocumentDropUploader from './components/DocumentDropUploader.jsx';
import OfficialRagSources from './components/OfficialRagSources.jsx';
import AdminPremiumWorkspace from './components/AdminPremiumWorkspace.jsx';
import './components/DayNightSkySwitch.css';
import DayNightSkySwitch from './components/DayNightSkySwitch.jsx';
import {ConflictDetector,ChangeImpactSimulator,ReleaseTraceability} from './components/EngineeringIntelligence.jsx';
import {GitCompareArrows,Network,ScanSearch,ArrowUpRight,MoveRight,CircleDot,Layers3,ChartNoAxesCombined,Route} from 'lucide-react';
import './studio-redesign.css';
import MissionControl from './components/MissionControl.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import './mission-control.css';
import { MotionSurfaceController, AiActivityOrb } from './components/PremiumMotion.jsx';
import KnowledgeWorkspace from './components/KnowledgeWorkspace.jsx';
import {useListControls,ListToolbar,useSelection,Check3,SelectionBar,InlineSelect,MenuButton,useFlip,useFlash,Odometer} from './components/WorkspaceKit.jsx';
import ActivityCenter,{logActivity,describeMutation} from './components/ActivityCenter.jsx';
import ShortcutLayer from './components/ShortcutLayer.jsx';
import {Flag,Keyboard,SunMoon,KanbanSquare,Bot} from 'lucide-react';
import './premium-experience.css';
import './nexus-v7.css';
import { AuroraRuntime, runThemeTransition, runPageTransition, runPortalTransition } from './components/MotionKit.jsx';
import './breakthrough.css';
import './aurora-motion.css';
import './pages-v3.css';
import './shell-v4.css';
import PaperPlaneComposer from './components/PaperPlaneComposer.jsx';
import ProjectBreadcrumb103 from './components/ProjectBreadcrumb103.jsx';

const API = import.meta.env.VITE_API_URL || '/api';
const displayStatus={DRAFT:'Bản nháp',ANALYZING:'Đang phân tích',APPROVED:'Đã duyệt',IN_DEVELOPMENT:'Đang phát triển',COMPLETED:'Hoàn thành',PLANNED:'Kế hoạch',ACTIVE:'Đang chạy',TODO:'Cần làm',IN_PROGRESS:'Đang làm',REVIEW:'Kiểm tra',DONE:'Hoàn tất'};
const priorities={LOW:'Thấp',MEDIUM:'Trung bình',HIGH:'Cao',CRITICAL:'Khẩn cấp'};
const tabs=[['dashboard','Tổng quan',LayoutDashboard],['requirements','Yêu cầu',FileText],['ai-conflicts','AI · Xung đột yêu cầu',ScanSearch],['ai-impact','AI · Mô phỏng thay đổi',GitCompareArrows],['ai-traceability','AI · Truy vết bàn giao',Network],['stories','User Stories',GitBranch],['sprints','Sprint',CalendarDays],['board','Kanban Board',Columns3],['documents','Tài liệu & RAG',BookOpen],['members','Thành viên',Users],['profile','Tài khoản',Edit3]];
const niceDate=s=>s?new Date(s).toLocaleDateString('vi-VN'):'';
function initialSession(){try{return JSON.parse(localStorage.getItem('devpilot-session')||'null')}catch{return null}}

function initialTheme(){
 try { return localStorage.getItem('devpilot-theme') === 'light' ? 'light' : 'dark'; }
 catch { return 'dark'; }
}
function App(){
 const [session,setSession]=useState(initialSession);
 const [commandOpen,setCommandOpen]=useState(false);
 const [focusTarget,setFocusTarget]=useState(null);
 const [showAuth,setShowAuth]=useState(()=>window.location.hash==='#login');
 const [authMode,setAuthMode]=useState('login');
 const [theme,setThemeRaw]=useState(initialTheme);
 const setTheme=useCallback(next=>runThemeTransition(()=>setThemeRaw(next)),[]);
 useEffect(()=>{try{localStorage.setItem('devpilot-theme',theme)}catch{}document.documentElement.setAttribute('data-au-theme',theme)},[theme]);
 const [projects,setProjects]=useState([]);const [projectId,setProjectId]=useState(null);
 const [page,setPageRaw]=useState(()=>initialSession()?.user?.role==='ADMIN'?'admin-overview':'dashboard');const [adminUserFilter,setAdminUserFilter]=useState(null);const [data,setData]=useState({requirements:[],stories:[],criteria:[],sprints:[],tasks:[],documents:[],members:[]});
 const orderRef=useRef([]);const pageRef=useRef('dashboard');
 const setPage=useCallback(v=>{if(typeof v==='function'){setPageRaw(v);return}const o=orderRef.current;const dir=o.indexOf(v)>=o.indexOf(pageRef.current)?'down':'up';runPageTransition(()=>setPageRaw(v),dir)},[]);
 const [aiStatus,setAiStatus]=useState(null);const [busy,setBusy]=useState(false);const [toast,setToast]=useState(null);const [mobileSideOpen,setMobileSideOpen]=useState(false);const [sidebar,setSidebar]=useState(true);const [showProjectForm,setShowProjectForm]=useState(false);
 useEffect(()=>{const handler=(e)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(session)setCommandOpen(old=>!old)} };window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[session]);
 const token=session?.token;
 const isAdmin=session?.user?.role==='ADMIN';
 const adminTabs=[['admin-overview','Admin · Tổng quan',Shield],['admin-users','Quản lý tài khoản',Users],['admin-projects','Quản lý dự án',FolderKanban],['admin-teams','Quản lý nhóm',Users],['admin-analytics','Số liệu phân tích',LayoutDashboard],['profile','Tài khoản',Edit3]];
 const visibleTabs=isAdmin?[...adminTabs,...tabs.filter(t=>t[0]!=='profile')]:tabs;
 orderRef.current=visibleTabs.map(t=>t[0]);pageRef.current=page;
 const notify=(message,type='ok')=>{setToast({message,type});window.setTimeout(()=>setToast(null),5000)};
 const api=useCallback(async(path,options={})=>{
  const body=options.body;
  let response;
  try{response=await fetch(API+path,{...options,headers:{...(body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token?{'Authorization':'Bearer '+token}:{}),...options.headers}})}
  catch{throw new Error('Không kết nối được backend. Kiểm tra Spring Boot tại cổng 8080.');}
  const text=await response.text();let result;try{result=text?JSON.parse(text):null}catch{result={error:text}}
  if(!response.ok){if(response.status===401&&token){localStorage.removeItem('devpilot-session');setSession(null);setProjects([]);setProjectId(null);setData({requirements:[],stories:[],criteria:[],sprints:[],tasks:[],documents:[],members:[]});setPage('dashboard')}throw new Error(result?.error||result?.message||`HTTP ${response.status}`)}
  return result;
 },[token]);
 const call=async(fn)=>{setBusy(true);try{return await fn()}catch(err){notify(err.message,'error')}finally{setBusy(false)}};
 const reloadProjects=useCallback(async()=>{if(!token)return;try{const r=await api('/projects');setProjects(r||[]);setProjectId(cur=>(cur&&r.some(p=>p.id===cur)?cur:(r[0]?.id??null)))}catch(e){notify(e.message,'error')}},[api,token]);
 const reload=useCallback(async()=>{if(!token||!projectId)return;
  const keys=['requirements','stories','criteria','sprints','tasks','documents','members'];
  const results=await Promise.allSettled(keys.map(k=>api(`/projects/${projectId}/${k}`)));
  setData(old=>Object.fromEntries(keys.map((k,i)=>[k,
    results[i].status==='fulfilled'?(results[i].value||[]):(old[k]||[])
  ])));
  const errors=keys.filter((k,i)=>results[i].status==='rejected');
  if(errors.length){
    console.error('DevPilot: API lỗi',errors.map(k=>({api:k,error:results[keys.indexOf(k)].reason?.message})));
    notify('Không tải được API: '+errors.join(', '),'error');
  }
 },[api,token,projectId]);
 useEffect(()=>{if(!token)return;api('/me').then(user=>{
    setSession(old=>old&&old.token===token?{...old,user}:old);
    if(user?.role!=='ADMIN')setPage(old=>old.startsWith('admin-')?'dashboard':old);
  }).catch(()=>{});},[token,api]);
 useEffect(()=>{if(session?.token){try{localStorage.setItem('devpilot-session',JSON.stringify(session))}catch{}}},[session]);
 useEffect(()=>{reloadProjects()},[reloadProjects]);useEffect(()=>{reload()},[reload]);
 // A project shared by another account must become visible without logging out.
 useEffect(()=>{if(!token)return;const refresh=()=>{if(document.visibilityState==='visible'){reloadProjects();reload()}};window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}},[token,reloadProjects,reload]);
 useEffect(()=>{setFocusTarget(f=>f&&f.page!==page?null:f)},[page]);
 const refreshAiStatus=useCallback(()=>api('/ai/status').then(setAiStatus).catch(()=>setAiStatus({status:'offline'})),[api]);
 useEffect(()=>{if(token)refreshAiStatus()},[token,refreshAiStatus]);
 /* local mode: "configured" is not "running" — the AI service now probes Ollama in /health */
 const ai=(()=>{const st=aiStatus||{};const missing=st.ollama_missing_models||[];
  if(st.status==='offline')return {label:'AI offline',bad:true,hint:'Không gọi được AI Service (cổng 8000)'};
  if(st.local_mode&&st.ollama_running===false)return {label:'Ollama chưa chạy',bad:true,hint:'Mở ứng dụng Ollama hoặc chạy: ollama serve'};
  if(st.local_mode&&missing.length)return {label:'Thiếu model AI',bad:true,hint:'Chạy: '+missing.map(m=>'ollama pull '+m).join(' ; ')};
  return st.llm_configured?{label:'AI đã kết nối',bad:false,hint:'AI sẵn sàng'}:{label:'AI demo mode',bad:false,hint:'Chưa cấu hình mô hình AI'};})();
 const project=projects.find(p=>p.id===projectId);
 const projectMembership=data.members.find(m=>m.userId===session?.user?.id);
 const projectRole=isAdmin?'ADMIN':project?.ownerId===session?.user?.id?'OWNER':(projectMembership?.role||'MEMBER');
 const isProjectViewer=projectRole==='VIEWER';
 const counts=useMemo(()=>({requirements:data.requirements.length,stories:data.stories.length,tasks:data.tasks.length,done:data.tasks.filter(t=>t.status==='DONE').length}),[data]);
 async function mutate(path,method,body,successMessage){if(isProjectViewer){notify('Tài khoản chỉ có quyền xem dự án, không thể chỉnh sửa.','error');return null;}return await call(async()=>{const result=await api(`/projects/${projectId}${path}`,{method,body:body instanceof FormData?body:(body?JSON.stringify(body):undefined)});await reload();log(path,method,body instanceof FormData?null:body);notify(typeof successMessage==='function'?successMessage(result):(successMessage||'Đã lưu thành công'));return result})}
 const uid=session?.user?.id;
 const log=(path,method,body)=>{try{const d=describeMutation(path,method,body,data);if(d)logActivity(uid,projectId,d)}catch{/* logging never blocks an action */}};
 async function bulk(ops,message){
  if(isProjectViewer){notify('Tài khoản chỉ có quyền xem dự án, không thể chỉnh sửa.','error');return false}
  const done=[];
  const ok=await call(async()=>{for(const op of ops){await api(`/projects/${projectId}${op.path}`,{method:op.method,body:op.body?JSON.stringify(op.body):undefined});done.push(op)}return true});
  if(done.length){await reload();done.forEach(op=>log(op.path,op.method,op.body))}
  if(ok){notify(message);return true}
  if(done.length)notify(`Đã xử lý ${done.length}/${ops.length}. Thao tác còn lại gặp lỗi — xem lại rồi thử tiếp.`,'error');
  return false;
 }
 /* open a page and focus a record (from Ctrl K, activity, links between pages) */
 const openItem=useCallback((target,id,kind)=>{if(target&&target!==pageRef.current)setPage(target);setFocusTarget(id||kind==='new'?{page:target,id,kind,n:Date.now()}:null)},[setPage]);
 const openNew=target=>openItem(target,null,'new');
 function logout(){localStorage.removeItem('devpilot-session');setSession(null);setProjects([]);setProjectId(null);setAdminUserFilter(null);setData({requirements:[],stories:[],criteria:[],sprints:[],tasks:[],documents:[],members:[]});setPage('dashboard')}
 if(!session)return showAuth
  ? <div className="u021-theme-root u021-auth-shell dp-premium-auth" data-theme={theme}><button className="lp-auth-back" type="button" onClick={()=>{setShowAuth(false);window.history.replaceState(null,'',window.location.pathname)}}>← Quay lại trang giới thiệu</button><div className="u021-auth-toggle"><DayNightSkySwitch theme={theme} onChange={setTheme}/></div><AuthExperience initialMode={authMode} onAuth={s=>{localStorage.setItem('devpilot-session',JSON.stringify(s));runPortalTransition(()=>{setSession(s);setPageRaw(s.user?.role==='ADMIN'?'admin-overview':'dashboard')})}} api={api}/></div>
  : <LandingPage theme={theme} onThemeChange={setTheme} onStart={()=>{setAuthMode('login');setShowAuth(true);window.history.replaceState(null,'', '#login');window.scrollTo(0,0);}} onRegister={()=>{setAuthMode('register');setShowAuth(true);window.history.replaceState(null,'', '#login');window.scrollTo(0,0);}} />;
 return <div className={'app-shell dp-studio u021-theme-root dp-next'+(isAdmin&&page.startsWith('admin-')?' admin-premium-mode':'')} data-theme={theme}>
  <MotionSurfaceController page={page} />
  <CompactSidebar
   isAdmin={isAdmin} adminTabs={adminTabs} tabs={tabs} page={page}
   onNavigate={setPage} projectName={project?.name} onCreateProject={()=>setShowProjectForm(true)}
   requirementCount={counts.requirements} badges={{requirements:counts.requirements,stories:data.stories.length,board:data.tasks.filter(t=>t.status==='IN_PROGRESS').length,documents:data.documents.length}} collapsed={!sidebar} onToggleCollapse={()=>setSidebar(v=>!v)}
   onExpand={()=>setSidebar(true)} mobileOpen={mobileSideOpen}
   onCloseMobile={()=>setMobileSideOpen(false)} onLogout={logout}
  />
  <main className="main-panel"><header className="topbar"><div className="top-left"><button className="mobile-menu icon-btn" aria-label="Mở menu" aria-expanded={mobileSideOpen} onClick={()=>setMobileSideOpen(v=>!v)}><Menu size={20}/></button><ProjectBreadcrumb103 project={project} projects={projects} page={page} tabs={tabs} adminTabs={adminTabs} isAdmin={isAdmin} onNavigate={setPage} onChangeProject={setProjectId}/></div><div className="top-right"><button type="button" className="mc-command-trigger" onClick={()=>setCommandOpen(true)} aria-label="Tìm và chuyển nhanh, Ctrl K"><Search size={16}/><span>Tìm kiếm</span><kbd>Ctrl K</kbd></button><button type="button" className="studio-top-action" onClick={()=>setPage('documents')} title="Mở kho tài liệu và AI Web Search"><BookOpen size={15}/> Knowledge</button>{project&&<ActivityCenter data={data} userId={uid} projectId={projectId} onNavigate={openItem}/>}<DayNightSkySwitch theme={theme} onChange={setTheme}/><button type="button" className={'ai-pill'+(ai.bad?' is-off':'')} title={ai.hint+' · Bấm để kiểm tra lại'} onClick={refreshAiStatus}><span className="online-dot"/><span className="connected">{ai.label}</span></button><button type="button" title="Làm mới danh sách dự án" className="studio-top-action" onClick={()=>{reloadProjects();reload();refreshAiStatus();notify("Đã làm mới danh sách dự án")}}><RefreshCw size={15}/> Làm mới</button><div className="avatar dp-hue" style={{'--hue':hueOf(session.user?.name||session.user?.email)}}>{session.user?.name?.[0]?.toUpperCase()||'U'}</div><button type="button" className="username" onClick={()=>setPage('profile')} title="Chỉnh sửa tài khoản">{session.user?.name} · {isAdmin?'Admin':'User'}</button></div></header>
   <div className="main-content" key={page}>
    {project && isProjectViewer && !page.startsWith('admin-') && <ProjectRoleNotice role="VIEWER" projectName={project.name}/>}
    {showProjectForm&&<Modal title="Tạo dự án mới" onClose={()=>setShowProjectForm(false)}><ProjectForm save={async(v)=>{const created=await call(()=>api('/projects',{method:'POST',body:JSON.stringify(v)}));if(created){setShowProjectForm(false);await reloadProjects();setProjectId(created.id);setPage('dashboard');notify('Đã tạo dự án')}}}/></Modal>}
    {page==='profile'?<AccountProfile user={session.user} api={api} notify={notify} onUpdate={user=>setSession(old=>({...old,user}))}/>:page.startsWith('admin-')&&isAdmin?<AdminPremiumWorkspace mode={page.slice(6)} api={api} notify={notify} currentId={session.user.id} userFilter={adminUserFilter} setUserFilter={setAdminUserFilter} onNavigate={setPage} onOpenProject={id=>{setProjectId(id);setPage('dashboard')}} refreshProjects={reloadProjects}/>:!project?<EmptyProject onCreate={()=>setShowProjectForm(true)}/>:
     <>{page==='dashboard'&&<MissionControl project={project} data={data} counts={counts} navigate={setPage} projects={projects} changeProject={setProjectId} aiStatus={aiStatus} onOpenCommand={()=>setCommandOpen(true)} userId={uid} onOpenItem={openItem}/>}
      {page==='requirements'&&<Requirements data={data} busy={busy} mutate={mutate} bulk={bulk} focus={focusTarget} canEdit={!isProjectViewer}/>}
      {page==='ai-conflicts'&&<ConflictDetector key={projectId} projectId={projectId} data={data} api={api} notify={notify}/>}
      {page==='ai-impact'&&<ChangeImpactSimulator key={projectId} projectId={projectId} data={data} api={api} notify={notify} onApplied={reload}/>}
      {page==='ai-traceability'&&<ReleaseTraceability key={projectId} projectId={projectId} api={api} notify={notify}/>} 
      {page==='stories'&&<Stories data={data} busy={busy} mutate={mutate} bulk={bulk} focus={focusTarget} openItem={openItem} canEdit={!isProjectViewer}/>}
      {page==='sprints'&&<Sprints data={data} busy={busy} mutate={mutate} focus={focusTarget} canEdit={!isProjectViewer}/>}
      {page==='board'&&<Board data={data} busy={busy} mutate={mutate} focus={focusTarget} userId={uid} canEdit={!isProjectViewer}/>}
      {page==='documents'&&<Documents data={data} busy={busy} api={api} projectId={projectId} reload={reload} notify={notify} call={call} token={token} canEdit={!isProjectViewer} userId={session.user?.id}/>}
      {page==='members'&&<Members data={data} project={project} session={session} mutate={mutate}/>}
     </>}
   </div>
  </main>
  <CommandPalette open={commandOpen} onClose={()=>setCommandOpen(false)} onNavigate={setPage} onOpenItem={openItem} tabs={visibleTabs} data={data} actions={[
   ...(project&&!isProjectViewer?[
    {id:'new-req',label:'Tạo yêu cầu mới',hint:'Yêu cầu · N',Icon:FileText,run:()=>openNew('requirements')},
    {id:'new-task',label:'Tạo task mới',hint:'Kanban',Icon:KanbanSquare,run:()=>openNew('board')},
    {id:'new-sprint',label:'Tạo sprint mới',hint:'Sprint',Icon:CalendarDays,run:()=>openNew('sprints')},
   ]:[]),
   ...(project?[{id:'ask',label:'Hỏi trợ lý AI về tài liệu',hint:'Tài liệu & RAG',Icon:Bot,run:()=>setPage('documents')}]:[]),
   {id:'new-project',label:'Tạo dự án mới',hint:'Dự án',Icon:Plus,run:()=>setShowProjectForm(true)},
   {id:'theme',label:theme==='dark'?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối',hint:'Giao diện',Icon:SunMoon,run:()=>setTheme(theme==='dark'?'light':'dark')},
   {id:'keys',label:'Xem phím tắt',hint:'?',Icon:Keyboard,run:()=>window.dispatchEvent(new Event('dp:shortcuts'))},
  ]}/>
  <ShortcutLayer enabled={!!session} available={visibleTabs.map(t=>t[0])} onNavigate={setPage} onCommand={()=>setCommandOpen(true)}/>
  {busy&&<div className="saving-indicator"><LoaderCircle className="spin" size={16}/> Đang xử lý...</div>}
  {toast&&<div role="alert" className={'toast '+(toast.type==='error'?'toast-error':'')}><span>{toast.type==='error'?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}</span>{toast.message}</div>}
 </div>
}
function PageTitle({eyebrow,title,subtitle,actions,meta}){return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p>{meta&&meta.length>0&&<div className="ph-meta">{meta.map(([label,value,tone],i)=><span key={label} className={'ph-chip'+(tone?' tone-'+tone:'')} style={{'--i':i}}><b>{value}</b>{label}</span>)}</div>}</div>{actions&&<div className="heading-actions">{actions}</div>}</div>}
const hueOf=(text='')=>{let h=0;for(const ch of String(text))h=(h*31+ch.charCodeAt(0))%360;return h};
function Panel({title,subtitle,children,action,className=''}){return <section className={'panel '+className}><div className="panel-header"><div><h3>{title}</h3>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>}
function Stat({icon:Icon,label,value,tone='blue'}){return <div className="stat-card"><div className={'stat-icon '+tone}><Icon size={22}/></div><div><span>{label}</span><strong>{value}</strong></div></div>}
function Empty({icon:Icon=FolderKanban,title,subtitle,action}){return <div className="empty"><div className="empty-icon"><Icon size={26}/></div><h3>{title}</h3><p>{subtitle}</p>{action}</div>}
function EmptyProject({onCreate}){return <div className="empty-project"><Empty icon={FolderKanban} title="Tạo dự án đầu tiên của bạn" subtitle="Dự án là không gian lưu trữ các yêu cầu, User Story, Sprint và tài liệu AI của nhóm." action={<button className="btn primary" onClick={onCreate}><Plus size={17}/> Tạo dự án</button>}/></div>}
function Modal({title,onClose,children}){useEffect(()=>{const esc=e=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc)},[onClose]);return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="modal"><div className="modal-title"><h2>{title}</h2><button className="icon-btn" onClick={onClose}><X size={20}/></button></div>{children}</div></div>}
function ProjectForm({save}){const [v,set]=useState({name:'',description:''});return <form className="form" onSubmit={e=>{e.preventDefault();save(v)}}><Field label="Tên dự án" required value={v.name} onChange={e=>set({...v,name:e.target.value})} placeholder="Ví dụ: E-commerce Platform"/><Field label="Mô tả"><textarea value={v.description} onChange={e=>set({...v,description:e.target.value})} placeholder="Mục tiêu và phạm vi dự án"/></Field><button className="btn primary" type="submit">Tạo dự án <ArrowRight size={17}/></button></form>}
function Field({label,children,...rest}){return <label className="field"><span>{label}</span>{children||<input {...rest}/>}</label>}
function Status({value}){return <span className={'status status-'+(value||'').toLowerCase()}><i/>{displayStatus[value]||value}</span>}
function Priority({value}){return <span className={'priority priority-'+(value||'').toLowerCase()}>{priorities[value]||value}</span>}
function Dashboard({project,data,counts,navigate,projects,changeProject}){
 const progress=counts.tasks?Math.round(counts.done/counts.tasks*100):0;
 const recent=[...data.requirements].sort((a,b)=>new Date(b.updatedAt||b.createdAt||0)-new Date(a.updatedAt||a.createdAt||0)).slice(0,5);
 const stages=[
  {key:'TODO',label:'Chờ thực hiện',color:'var(--studio-ink)'},
  {key:'IN_PROGRESS',label:'Đang triển khai',color:'var(--studio-blue)'},
  {key:'REVIEW',label:'Kiểm tra',color:'var(--studio-orange)'},
  {key:'DONE',label:'Hoàn tất',color:'var(--studio-mint)'}
 ];
 const stageCounts=stages.map(s=>({...s,count:data.tasks.filter(t=>t.status===s.key).length}));
 const metrics=[
  {label:'Yêu cầu',value:counts.requirements,icon:FileText,detail:'Phạm vi sản phẩm',target:'requirements'},
  {label:'User Stories',value:counts.stories,icon:GitBranch,detail:'Góc nhìn người dùng',target:'stories'},
  {label:'Công việc',value:counts.tasks,icon:ClipboardList,detail:'Lượng việc toàn dự án',target:'board'},
  {label:'Đã hoàn thành',value:counts.done,icon:CheckCircle2,detail:'Được ghi nhận là Done',target:'board'}
 ];
 return <div className="studio-dashboard">
  <div className="studio-dashboard-overline"><span><CircleDot size={13}/> PROJECT / CONTROL CENTER</span><span className="studio-current-date">{new Date().toLocaleDateString('vi-VN',{day:'2-digit',month:'long',year:'numeric'})}</span></div>
  <section className="studio-hero" aria-labelledby="studio-hero-title">
   <div className="studio-hero-copy">
    <div className="studio-hero-tag"><span className="studio-status-pulse"/> KHÔNG GIAN DỰ ÁN <span className="studio-hero-index">/ 01</span></div>
    <h1 id="studio-hero-title">Xây đúng thứ.<br/><em>Đi đúng hướng.</em></h1>
    <p>Biến những ý tưởng phức tạp thành sản phẩm rõ ràng. Mọi yêu cầu, tiến độ và quyết định AI — trong một không gian làm việc.</p>
    <div className="studio-hero-cta">
     <button type="button" className="studio-btn-lime" onClick={()=>navigate('ai-conflicts')}>Khám phá AI Intelligence <ArrowUpRight size={18}/></button>
     <button type="button" className="studio-btn-outline" onClick={()=>navigate('board')}>Xem Kanban <MoveRight size={17}/></button>
    </div>
   </div>
   <div className="studio-hero-visual" aria-label="Bản tóm tắt tiến độ dự án">
    <div className="studio-hero-visual-top"><span>DEVPILOT / FLOW MAP</span><span>LIVE DATA <i/></span></div>
    <div className="studio-orbit">
     <div className="studio-orbit-ring ring-outer"/><div className="studio-orbit-ring ring-inner"/>
     <div className="studio-orbit-hub"><span>PROJECT</span><strong>{String(progress).padStart(2,'0')}<small>%</small></strong><i>COMPLETE</i></div>
     <div className="studio-orbit-point point-1"><FileText size={16}/></div>
     <div className="studio-orbit-point point-2"><GitBranch size={16}/></div>
     <div className="studio-orbit-point point-3"><CheckCircle2 size={16}/></div>
    </div>
    <div className="studio-hero-visual-bottom"><span>PLAN</span><b>→</b><span>BUILD</span><b>→</b><span>VALIDATE</span><b>→</b><span>SHIP</span></div>
   </div>
   <div className="studio-hero-corner">D<span>·</span>P</div>
  </section>
  <div className="studio-project-rail">
   <div className="studio-project-current"><span className="studio-mono-label">ĐANG THEO DÕI</span><strong title={project.name}>{project.name}</strong></div>
   <label className="studio-project-select">CHUYỂN DỰ ÁN <select value={project.id} onChange={e=>changeProject(Number(e.target.value))}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  </div>
  <section className="studio-metrics" aria-label="Chỉ số dự án">
   {metrics.map((metric,i)=><button type="button" className="studio-metric" key={metric.label} onClick={()=>navigate(metric.target)} title={'Mở '+metric.label}>
    <div className="studio-metric-top"><span className="studio-metric-number">0{i+1} / METRIC</span><metric.icon size={19} strokeWidth={1.8}/></div>
    <div className="studio-metric-value">{String(metric.value).padStart(2,'0')}</div>
    <div className="studio-metric-bottom"><div><strong>{metric.label}</strong><small>{metric.detail}</small></div><ArrowUpRight size={17}/></div>
   </button>)}
  </section>
  <div className="studio-section-line"><div><span className="studio-mono-label">02 / MOMENTUM</span><h2>Toàn cảnh hoạt động</h2></div><span className="studio-section-aside">SỐ LIỆU ĐƯỢC CẬP NHẬT TỪ DỰ ÁN</span></div>
  <div className="studio-insights">
   <section className="studio-insight-card studio-progress-card">
    <div className="studio-card-header"><div><span className="studio-mono-label">DELIVERY / 01</span><h3>Nhịp độ phát triển</h3></div><Target size={19}/></div>
    <div className="studio-progress-body"><div className="studio-progress-gauge" style={{'--studio-progress':progress+'%'}}><div className="studio-progress-gauge-inner"><strong>{progress}<span>%</span></strong><small>COMPLETE</small></div></div><div className="studio-progress-copy"><span>TRẠNG THÁI HIỆN TẠI</span><strong>{counts.tasks===0?'Sẵn sàng bắt đầu':progress===100?'Đã hoàn thành':'Đang tiến hành'}</strong><p>{counts.tasks===0?'Thêm công việc vào Kanban để bắt đầu theo dõi tiến độ.':`${counts.done} trên ${counts.tasks} công việc đã hoàn thành.`}</p><button type="button" onClick={()=>navigate('sprints')}>Mở quản lý Sprint <ArrowUpRight size={16}/></button></div></div>
    <div className="studio-stage-track" role="img" aria-label={'Phân bố '+counts.tasks+' công việc theo trạng thái'}>{counts.tasks?stageCounts.filter(s=>s.count).map(s=><div key={s.key} title={`${s.label}: ${s.count}`} style={{width:(100*s.count/counts.tasks)+'%',background:s.color}}/>):<div style={{width:'100%',background:'var(--studio-hairline)'}}/>}</div>
    <div className="studio-stage-legend">{stageCounts.map(s=><div key={s.key}><i style={{background:s.color}}/><span>{s.label}</span><b>{s.count}</b></div>)}</div>
   </section>
   <section className="studio-insight-card studio-requirements-card">
    <div className="studio-card-header"><div><span className="studio-mono-label">REQUIREMENTS / 02</span><h3>Dòng yêu cầu mới nhất</h3></div><button type="button" className="studio-link-btn" onClick={()=>navigate('requirements')}>Xem tất cả <ArrowUpRight size={16}/></button></div>
    <div className="studio-recent-list">{recent.length?recent.map((r,i)=><button type="button" className="studio-recent-row" key={r.id} onClick={()=>navigate('requirements')}><span className="studio-recent-index">{String(i+1).padStart(2,'0')}</span><div><strong>{r.title}</strong><small>REQ-{String(r.id).padStart(3,'0')} {r.createdAt?'· '+niceDate(r.createdAt):''}</small></div><Status value={r.status}/><ArrowUpRight className="studio-recent-arrow" size={16}/></button>):<div className="studio-recent-empty"><FileText size={24}/><strong>Không gian cho ý tưởng đầu tiên.</strong><p>Chưa có yêu cầu nào. Tạo Requirement để biến ý tưởng thành kế hoạch rõ ràng.</p><button type="button" onClick={()=>navigate('requirements')}>Tạo Requirement <ArrowRight size={16}/></button></div>}</div>
    <div className="studio-card-footer"><span>{data.requirements.length} REQUIREMENTS IN TOTAL</span><span>DEV → PILOT / {new Date().getFullYear()}</span></div>
   </section>
  </div>
  <div className="studio-section-line studio-toolkit-heading"><div><span className="studio-mono-label">03 / INTELLIGENCE</span><h2>AI đồng hành trong từng quyết định.</h2></div><span className="studio-section-aside">3 CÔNG CỤ AI CHUYÊN SÂU</span></div>
  <div className="studio-ai-tools">
   {[
     {code:'AI / 01',title:'Phát hiện xung đột',description:'Phát hiện các yêu cầu mâu thuẫn, trùng lặp và điểm thiếu nhất quán.',icon:ScanSearch,page:'ai-conflicts',color:'violet'},
     {code:'AI / 02',title:'Mô phỏng thay đổi',description:'Thấy trước tác động đến Story, Task và Sprint trước khi quyết định.',icon:GitCompareArrows,page:'ai-impact',color:'peach'},
     {code:'AI / 03',title:'Truy vết bàn giao',description:'Theo dõi hành trình từ yêu cầu đến những điều kiện sẵn sàng release.',icon:Route,page:'ai-traceability',color:'mint'}
   ].map(tool=><button type="button" className={'studio-tool studio-tool-'+tool.color} key={tool.code} onClick={()=>navigate(tool.page)}><span className="studio-tool-top"><span>{tool.code}</span><ArrowUpRight size={18}/></span><span className="studio-tool-icon"><tool.icon size={29} strokeWidth={1.5}/></span><strong>{tool.title}</strong><span className="studio-tool-description">{tool.description}</span><span className="studio-tool-bottom">KHÁM PHÁ CÔNG CỤ <MoveRight size={17}/></span></button>)}
  </div>
  <button type="button" className="studio-knowledge-strip" onClick={()=>navigate('documents')}><span className="studio-knowledge-symbol"><BookOpen size={23}/></span><span className="studio-knowledge-copy"><small>RESEARCH ENGINE / RAG KNOWLEDGE</small><strong>Từ tài liệu đến câu trả lời có dẫn chứng.</strong></span><span className="studio-knowledge-cta">Mở AI Research <ArrowUpRight size={18}/></span></button>
  <div className="studio-dashboard-footer"><span>DEVPILOT / ENGINEERING INTELLIGENCE</span><span>DESIGNED FOR CLARITY. BUILT FOR PROGRESS.</span></div>
 </div>
}
/* ── v4 workspace pages: shared list vocabulary ──────────────────────── */
const STATUS_TONE={DRAFT:'t-slate',ANALYZING:'t-yellow',APPROVED:'t-mint',IN_DEVELOPMENT:'t-violet',COMPLETED:'t-green',PLANNED:'t-violet',ACTIVE:'t-mint',TODO:'t-slate',IN_PROGRESS:'t-violet',REVIEW:'t-yellow',DONE:'t-green'};
const PRIO_ORDER={CRITICAL:4,HIGH:3,MEDIUM:2,LOW:1};
const PRIO_TONE={CRITICAL:'t-coral',HIGH:'t-orange',MEDIUM:'t-violet',LOW:'t-mint'};
const PRIO_OPTIONS=['CRITICAL','HIGH','MEDIUM','LOW'].map(k=>[k,priorities[k],PRIO_TONE[k]]);
const statusOptions=keys=>keys.map(k=>[k,displayStatus[k],STATUS_TONE[k]]);
const REQ_STATUS=['DRAFT','ANALYZING','APPROVED','IN_DEVELOPMENT','COMPLETED'];
const TASK_STATUS=['TODO','IN_PROGRESS','REVIEW','DONE'];
const SPRINT_STATUS=['PLANNED','ACTIVE','COMPLETED'];
const ts=d=>{const t=d?new Date(d).getTime():0;return Number.isFinite(t)?t:0};
const byNewest=(a,b)=>ts(b.createdAt)-ts(a.createdAt);
const byOldest=(a,b)=>ts(a.createdAt)-ts(b.createdAt);
const byPrio=(a,b)=>(PRIO_ORDER[b.priority]||0)-(PRIO_ORDER[a.priority]||0)||byNewest(a,b);
const byText=key=>(a,b)=>String(a[key]||'').localeCompare(String(b[key]||''),'vi');
const pad3=n=>String(n).padStart(3,'0');
const scrollToEl=sel=>window.requestAnimationFrame(()=>document.querySelector(sel)?.scrollIntoView({block:'center',behavior:'smooth'}));

const REQ_FACETS={
 status:{label:'Trạng thái',get:r=>r.status,options:statusOptions(REQ_STATUS)},
 priority:{label:'Ưu tiên',get:r=>r.priority,options:PRIO_OPTIONS},
 type:{label:'Loại',get:r=>r.type,options:[['FUNCTIONAL','Functional'],['NON_FUNCTIONAL','Non-functional']]},
};
const REQ_SORTS=[['new','Mới nhất',byNewest],['old','Cũ nhất',byOldest],['prio','Ưu tiên cao trước',byPrio],['title','Tên A → Z',byText('title')]];
const reqText=r=>`${r.title} ${r.description||''} REQ-${pad3(r.id)}`;

function Requirements({data,busy,mutate,bulk,focus,canEdit=true}){
 const [selected,setSelected]=useState(null);const [editing,setEditing]=useState(false);const [analysis,setAnalysis]=useState(null);
 const closeDrawer=useCallback(()=>{setSelected(null);setAnalysis(null)},[]);
 const current=data.requirements.find(r=>r.id===selected);
 const ctl=useListControls(data.requirements,{text:reqText,facets:REQ_FACETS,sorts:REQ_SORTS});
 const rows=ctl.result;
 const sel=useSelection(data.requirements.map(r=>r.id));
 const [flash,setFlash]=useFlash();
 const tableRef=useRef(null);
 useFlip(tableRef,rows.map(r=>r.id).join(','));
 useEffect(()=>{if(!focus||focus.page!=='requirements')return;if(focus.kind==='new'){setSelected(null);setEditing(true);return}setEditing(false);setAnalysis(null);setSelected(focus.id);setFlash(focus.id);scrollToEl(`[data-flip="${focus.id}"]`)},[focus]);
 const reqTotal=data.requirements.length;
 const countBy=(key,val)=>data.requirements.filter(r=>r[key]===val).length;
 const statusMix=REQ_STATUS.map(k=>[k,countBy('status',k)]).filter(([,n])=>n>0);
 const visibleIds=rows.map(r=>r.id);
 const allVisible=visibleIds.length>0&&visibleIds.every(id=>sel.has(id));
 const someVisible=visibleIds.some(id=>sel.has(id));
 const toggleAll=()=>sel.setAll(allVisible?[...sel.selected].filter(id=>!visibleIds.includes(id)):[...new Set([...sel.selected,...visibleIds])]);
 async function quick(r,patch,label){const res=await mutate(`/requirements/${r.id}`,'PUT',patch,label);if(res)setFlash(r.id)}
 async function bulkPut(patch,label){const ids=[...sel.selected];const ok=await bulk(ids.map(id=>({path:`/requirements/${id}`,method:'PUT',body:patch})),`${label} · ${ids.length} yêu cầu`);if(ok)sel.clear()}
 async function bulkDelete(){const ids=[...sel.selected];if(!window.confirm(`Xóa ${ids.length} yêu cầu? Thao tác không hoàn tác được.`))return;const ok=await bulk(ids.map(id=>({path:`/requirements/${id}`,method:'DELETE'})),`Đã xóa ${ids.length} yêu cầu`);if(ok)sel.clear()}
 return <><PageTitle eyebrow="REQUIREMENT ENGINEERING" title="Quản lý yêu cầu" subtitle="Thu thập, phân tích và biến yêu cầu thành tác vụ phát triển."
   meta={reqTotal?[['yêu cầu',reqTotal],['đã duyệt',countBy('status','APPROVED'),'mint'],['khẩn cấp',countBy('priority','CRITICAL'),'coral']]:null}
   actions={canEdit&&<button className="btn primary" onClick={()=>{setEditing(true);setSelected(null);setAnalysis(null)}}><Plus size={17}/> Thêm Requirement<kbd className="ws-kbd">N</kbd></button>}/>
  <div className="panel req-panel ws-panel">
   <ListToolbar controls={ctl} items={data.requirements} placeholder="Tìm yêu cầu, mô tả hoặc REQ-001…"/>
   {reqTotal>0&&<div className="req-mix" aria-label="Phân bố trạng thái">{statusMix.map(([k,n])=><button type="button" key={k} className={'req-mix-seg s-'+k.toLowerCase()+(ctl.active.status?.has(k)?' is-on':'')} style={{flexGrow:n}} title={`Lọc: ${displayStatus[k]} (${n})`} onClick={()=>ctl.toggle('status',k)}><em>{displayStatus[k]} · {n}</em></button>)}</div>}
   {rows.length?<div className="table-wrap"><table ref={tableRef} className={'ws-table'+(canEdit?' has-check':'')}><thead><tr>
     {canEdit&&<th className="ws-col-check"><Check3 checked={allVisible} indeterminate={someVisible} onChange={toggleAll} label="Chọn tất cả yêu cầu đang hiển thị"/></th>}
     <th>YÊU CẦU</th><th>ĐỘ ƯU TIÊN</th><th>TRẠNG THÁI</th><th>NGÀY TẠO</th><th></th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.id} data-flip={r.id} onClick={()=>{setSelected(r.id);setAnalysis(null);setEditing(false)}}
      className={'clickable'+(sel.has(r.id)?' is-selected':'')+(flash===r.id?' ws-flash':'')} data-prio={(r.priority||'').toLowerCase()}>
     {canEdit&&<td className="ws-col-check" onClick={e=>e.stopPropagation()}><Check3 checked={sel.has(r.id)} onChange={()=>sel.toggle(r.id)} label={`Chọn ${r.title}`}/></td>}
     <td><b>{r.title}</b><small><code className="req-id">REQ-{pad3(r.id)}</code> · {r.type==='FUNCTIONAL'?'Functional':'Non-functional'}{r.aiAnalysis&&<span className="ws-ai-tag"><Sparkles size={11}/> đã phân tích</span>}</small></td>
     <td>{canEdit?<InlineSelect value={r.priority} options={PRIO_OPTIONS} disabled={busy} label={`Đổi độ ưu tiên: ${r.title}`} render={v=><Priority value={v}/>} onChange={v=>quick(r,{priority:v},`Ưu tiên → ${priorities[v]}`)}/>:<Priority value={r.priority}/>}</td>
     <td>{canEdit?<InlineSelect value={r.status} options={statusOptions(REQ_STATUS)} disabled={busy} label={`Đổi trạng thái: ${r.title}`} render={v=><Status value={v}/>} onChange={v=>quick(r,{status:v},`Trạng thái → ${displayStatus[v]}`)}/>:<Status value={r.status}/>}</td>
     <td className="muted">{niceDate(r.createdAt)}</td><td><ArrowRight size={16}/></td></tr>)}</tbody></table></div>
    :<Empty icon={FileText} title={reqTotal?'Không có yêu cầu khớp bộ lọc':'Chưa có Requirement'} subtitle={reqTotal?'Bỏ bớt bộ lọc hoặc đổi từ khóa. Tìm kiếm không cần gõ dấu.':'Thêm yêu cầu để dùng phân tích AI và sinh user story.'}
      action={reqTotal?<button className="btn secondary" onClick={ctl.clear}>Xóa bộ lọc</button>:canEdit&&<button className="btn primary" onClick={()=>setEditing(true)}>Thêm yêu cầu</button>}/>}
  </div>
  {canEdit&&<SelectionBar count={sel.size} onClear={sel.clear} label="yêu cầu">
   <MenuButton label="Trạng thái" icon={<CircleDot size={14}/>} options={statusOptions(REQ_STATUS)} disabled={busy} onPick={v=>bulkPut({status:v},`Trạng thái → ${displayStatus[v]}`)}/>
   <MenuButton label="Ưu tiên" icon={<Flag size={14}/>} options={PRIO_OPTIONS} disabled={busy} onPick={v=>bulkPut({priority:v},`Ưu tiên → ${priorities[v]}`)}/>
   <button type="button" className="ws-bulk-btn is-danger" disabled={busy} onClick={bulkDelete}><Trash2 size={14}/>Xóa</button>
  </SelectionBar>}
  {editing&&<Modal title={selected?'Chỉnh sửa Requirement':'Tạo Requirement'} onClose={()=>setEditing(false)}><RequirementForm initial={current} submit={async(v)=>{const result=await mutate(selected?`/requirements/${selected}`:'/requirements',selected?'PUT':'POST',v);if(result){setEditing(false);setSelected(result.id)}}}/></Modal>}
  {current&&!editing&&<RequirementDetailDrawer requirement={current} busy={busy} analysis={analysis} mutate={mutate} onClose={closeDrawer} onEdit={()=>setEditing(true)} onAnalyze={setAnalysis}/>}
 </>}

const STORY_SORTS=[['new','Mới nhất',byNewest],['old','Cũ nhất',byOldest],['prio','Ưu tiên cao trước',byPrio],['title','Tên A → Z',byText('title')]];
function Stories({data,busy,mutate,bulk,focus,openItem,canEdit=true}){
 const [expanded,setExpanded]=useState(null);
 const acCount=useMemo(()=>{const m=new Map();data.criteria.forEach(c=>m.set(c.storyId,(m.get(c.storyId)||0)+1));return m},[data.criteria]);
 const taskCount=useMemo(()=>{const m=new Map();data.tasks.forEach(t=>t.storyId&&m.set(t.storyId,(m.get(t.storyId)||0)+1));return m},[data.tasks]);
 const reqById=useMemo(()=>new Map(data.requirements.map(r=>[r.id,r])),[data.requirements]);
 const facets=useMemo(()=>({
  priority:{label:'Ưu tiên',get:s=>s.priority,options:PRIO_OPTIONS},
  requirement:{label:'Yêu cầu nguồn',get:s=>s.requirementId,options:[...new Set(data.stories.map(s=>s.requirementId))].map(id=>[id,`REQ-${pad3(id)} · ${reqById.get(id)?.title||'(đã xóa)'}`])},
  ac:{label:'Tiêu chí AC',get:s=>acCount.get(s.id)?'has':'none',options:[['has','Đã có AC','t-mint'],['none','Chưa có AC','t-yellow']]},
 }),[data.stories,reqById,acCount]);
 const sorts=useMemo(()=>[...STORY_SORTS,['ac','Nhiều AC nhất',(a,b)=>(acCount.get(b.id)||0)-(acCount.get(a.id)||0)]],[acCount]);
 const text=useCallback(s=>`${s.title} ${s.narrative||''} US-${pad3(s.id)}`,[]);
 const ctl=useListControls(data.stories,{text,facets,sorts});
 const list=ctl.result;
 const sel=useSelection(data.stories.map(s=>s.id));
 const [flash,setFlash]=useFlash();
 const stackRef=useRef(null);
 useFlip(stackRef,list.map(s=>s.id).join(','));
 useEffect(()=>{if(!focus||focus.page!=='stories'||focus.kind==='new')return;setExpanded(focus.id);setFlash(focus.id);scrollToEl(`[data-flip="${focus.id}"]`)},[focus]);
 const withAc=data.stories.filter(s=>acCount.get(s.id)).length;
 async function bulkDelete(){const ids=[...sel.selected];if(!window.confirm(`Xóa ${ids.length} user story cùng tiêu chí AC của chúng?`))return;const ok=await bulk(ids.map(id=>({path:`/stories/${id}`,method:'DELETE'})),`Đã xóa ${ids.length} user story`);if(ok)sel.clear()}
 async function bulkAc(){const ids=[...sel.selected];const ok=await bulk(ids.map(id=>({path:`/stories/${id}/generate-criteria`,method:'POST'})),`AI đã sinh AC cho ${ids.length} user story`);if(ok)sel.clear()}
 return <><PageTitle eyebrow="AGILE PLANNING" title="User Stories" subtitle="Câu chuyện người dùng và tiêu chí nghiệm thu (Given / When / Then) do AI đề xuất."
   meta={data.stories.length?[['stories',data.stories.length],['có tiêu chí AC',withAc,'mint'],['chưa có AC',data.stories.length-withAc,'violet']]:null}/>
  {data.stories.length>0&&<div className="panel ws-panel ws-panel-flat"><ListToolbar controls={ctl} items={data.stories} placeholder="Tìm user story hoặc US-001…">
   {canEdit&&<Check3 checked={list.length>0&&list.every(s=>sel.has(s.id))} indeterminate={list.some(s=>sel.has(s.id))} onChange={()=>{const ids=list.map(s=>s.id);const all=ids.every(id=>sel.has(id));sel.setAll(all?[...sel.selected].filter(id=>!ids.includes(id)):[...new Set([...sel.selected,...ids])])}} label="Chọn tất cả story đang hiển thị"/>}
  </ListToolbar></div>}
  <div className="stack" ref={stackRef}>{data.stories.length===0?<div className="panel"><Empty icon={GitBranch} title="Chưa có User Story" subtitle="Vào Yêu cầu, mở một Requirement rồi bấm Sinh User Stories." action={openItem&&<button className="btn primary" onClick={()=>openItem('requirements')}>Mở danh sách yêu cầu</button>}/></div>
   :list.length===0?<div className="panel"><Empty icon={GitBranch} title="Không có story khớp bộ lọc" subtitle="Bỏ bớt bộ lọc hoặc đổi từ khóa." action={<button className="btn secondary" onClick={ctl.clear}>Xóa bộ lọc</button>}/></div>
   :list.map((s,si)=>{const ac=acCount.get(s.id)||0;const req=reqById.get(s.requirementId);const crit=expanded===s.id?data.criteria.filter(c=>c.storyId===s.id):[];
    return <div key={s.id} data-flip={s.id} className={'panel story-panel'+(expanded===s.id?' is-open':'')+(sel.has(s.id)?' is-selected':'')+(flash===s.id?' ws-flash':'')} data-prio={(s.priority||'').toLowerCase()} style={{'--i':si}}>
     <div className="story-head">
      {canEdit&&<Check3 checked={sel.has(s.id)} onChange={()=>sel.toggle(s.id)} label={`Chọn ${s.title}`}/>}
      <div className="story-icon"><GitBranch size={20}/></div>
      <div className="story-body">
       <span className="overline">US-{pad3(s.id)} · <button type="button" className="ws-link" onClick={()=>openItem?.('requirements',s.requirementId,'requirement')} title={req?.title}>REQ-{pad3(s.requirementId)}{req?` · ${req.title}`:''}</button></span>
       <h3>{s.title}</h3><p>{s.narrative}</p>
      </div>
      <div className="story-controls">
       <Priority value={s.priority}/>
       <span className={'ws-pill'+(ac?' is-ok':' is-warn')} title="Tiêu chí nghiệm thu"><CheckCircle2 size={12}/>{ac} AC</span>
       {taskCount.get(s.id)>0&&<span className="ws-pill" title="Task liên kết"><Columns3 size={12}/>{taskCount.get(s.id)} task</span>}
       {canEdit&&<button className="btn secondary small" disabled={busy} onClick={async()=>{const r=await mutate(`/stories/${s.id}/generate-criteria`,'POST');if(r)setExpanded(s.id)}}><Sparkles size={15}/> {ac?'Sinh lại AC':'Sinh AC'}</button>}
       <button className="icon-btn story-toggle" aria-expanded={expanded===s.id} aria-label="Xem tiêu chí nghiệm thu" onClick={()=>setExpanded(expanded===s.id?null:s.id)}><ChevronDown size={18}/></button>
      </div>
     </div>
     {expanded===s.id&&<div className="criteria-list"><h4>Acceptance Criteria ({crit.length})</h4>
      {crit.map((c,i)=><div className="criterion" key={c.id} style={{'--i':i}}><span>AC {i+1}</span><p><b>Given</b> {c.givenText}</p><p><b>When</b> {c.whenText}</p><p><b>Then</b> {c.thenText}</p></div>)}
      {crit.length===0&&<p className="muted">Chưa có Acceptance Criteria. Bấm “Sinh AC”.</p>}</div>}
    </div>})}
  </div>
  {canEdit&&<SelectionBar count={sel.size} onClear={sel.clear} label="user story">
   <button type="button" className="ws-bulk-btn" disabled={busy} onClick={bulkAc}><Sparkles size={14}/>Sinh AC (AI)</button>
   <button type="button" className="ws-bulk-btn is-danger" disabled={busy} onClick={bulkDelete}><Trash2 size={14}/>Xóa</button>
  </SelectionBar>}
 </>}

const SPRINT_FACETS={status:{label:'Trạng thái',get:s=>s.status,options:statusOptions(SPRINT_STATUS)}};
const byStart=(a,b)=>String(a.startDate||'9999').localeCompare(String(b.startDate||'9999'));
const byEnd=(a,b)=>String(a.endDate||'9999').localeCompare(String(b.endDate||'9999'));
const SPRINT_SORTS=[['new','Mới tạo',byNewest],['start','Ngày bắt đầu',byStart],['end','Sắp kết thúc',byEnd],['name','Tên A → Z',byText('name')]];
const sprintText=s=>`${s.name} ${s.goal||''}`;
function Sprints({data,mutate,busy,focus,canEdit=true}){
 const [modal,setModal]=useState(null);
 const sc=k=>data.sprints.filter(s=>s.status===k).length;
 const ctl=useListControls(data.sprints,{text:sprintText,facets:SPRINT_FACETS,sorts:SPRINT_SORTS});
 const list=ctl.result;
 const [flash,setFlash]=useFlash();
 const gridRef=useRef(null);
 useFlip(gridRef,list.map(s=>s.id+':'+s.status).join(','));
 useEffect(()=>{if(!focus||focus.page!=='sprints')return;if(focus.kind==='new'){setModal({});return}setFlash(focus.id);scrollToEl(`[data-flip="${focus.id}"]`)},[focus]);
 return <><PageTitle eyebrow="ITERATION MANAGEMENT" title="Quản lý Sprint" subtitle="Lên kế hoạch cho từng chu kỳ phát triển và theo dõi mục tiêu."
   meta={data.sprints.length?[['đang chạy',sc('ACTIVE'),'mint'],['kế hoạch',sc('PLANNED'),'violet'],['hoàn thành',sc('COMPLETED')]]:null}
   actions={canEdit&&<button className="btn primary" onClick={()=>setModal({})}><Plus size={16}/> Sprint mới<kbd className="ws-kbd">N</kbd></button>}/>
  {data.sprints.length>0&&<div className="panel ws-panel ws-panel-flat"><ListToolbar controls={ctl} items={data.sprints} placeholder="Tìm sprint hoặc mục tiêu…"/></div>}
  <div className="sprint-grid" ref={gridRef}>{list.map(s=>{const related=data.tasks.filter(t=>t.sprintId===s.id);const done=related.filter(t=>t.status==='DONE').length;const pct=related.length?Math.round(done/related.length*100):0;
   const end=s.endDate?new Date(s.endDate+'T23:59:59'):null;const days=end&&!isNaN(end)?Math.ceil((end-Date.now())/864e5):null;
   const due=s.status==='COMPLETED'?'Đã đóng':days==null?null:days>1?`Còn ${days} ngày`:days===1?'Còn 1 ngày':days===0?'Kết thúc hôm nay':`Quá hạn ${-days} ngày`;
   const byStatus=TASK_STATUS.map(k=>[k,related.filter(t=>t.status===k).length]);
   return <div key={s.id} data-flip={s.id} className={'panel sprint-card'+(s.status==='ACTIVE'?' is-active':'')+(days!=null&&days<0&&s.status!=='COMPLETED'?' is-late':'')+(flash===s.id?' ws-flash':'')}>
    <div className="sprint-top"><div className="sprint-glyph"><CalendarDays size={20}/></div>
     {canEdit?<InlineSelect value={s.status} options={statusOptions(SPRINT_STATUS)} disabled={busy} label={`Đổi trạng thái sprint ${s.name}`} render={v=><Status value={v}/>} onChange={async v=>{const r=await mutate(`/sprints/${s.id}`,'PUT',{status:v},`Sprint → ${displayStatus[v]}`);if(r)setFlash(s.id)}}/>:<Status value={s.status}/>}</div>
    <h3>{s.name}</h3><p>{s.goal||'Chưa có mục tiêu sprint.'}</p>
    <div className="sprint-dates"><Clock size={15}/>{s.startDate||'Chưa có ngày bắt đầu'} — {s.endDate||'...'}{due&&<em className="sprint-due">{due}</em>}</div>
    <div className="sprint-progress"><div><span>Tiến độ</span><b>{pct}%</b></div><div className="progress-track sprint-track"><div className="sprint-bar" style={{'--p':pct/100}}/></div>
     <div className="ws-split" aria-label="Task theo trạng thái">{byStatus.map(([k,n])=>n>0&&<span key={k} className={STATUS_TONE[k]} style={{flexGrow:n}} title={`${displayStatus[k]}: ${n}`}/>)}</div>
     <small>{done}/{related.length} tasks hoàn tất</small></div>
    {canEdit&&<div className="sprint-footer"><button className="btn secondary small" onClick={()=>setModal(s)}><Edit3 size={15}/> Chỉnh sửa</button><button className="btn danger-subtle small" aria-label={`Xóa sprint ${s.name}`} onClick={async()=>{if(window.confirm('Xóa Sprint? Hãy chuyển task sang sprint khác trước.'))await mutate(`/sprints/${s.id}`,'DELETE')}}><Trash2 size={15}/></button></div>}
   </div>})}
   {!data.sprints.length&&<div className="panel"><Empty icon={CalendarDays} title="Chưa có Sprint" subtitle="Tạo sprint để nhóm lên kế hoạch làm việc." action={canEdit&&<button className="btn primary" onClick={()=>setModal({})}>Tạo sprint đầu tiên</button>}/></div>}
   {data.sprints.length>0&&!list.length&&<div className="panel"><Empty icon={CalendarDays} title="Không có sprint khớp bộ lọc" subtitle="Bỏ bớt bộ lọc hoặc đổi từ khóa." action={<button className="btn secondary" onClick={ctl.clear}>Xóa bộ lọc</button>}/></div>}
  </div>
  {modal&&<Modal title={modal.id?'Chỉnh sửa Sprint':'Tạo Sprint'} onClose={()=>setModal(null)}><SprintForm initial={modal} save={async(v)=>{const r=await mutate(modal.id?`/sprints/${modal.id}`:'/sprints',modal.id?'PUT':'POST',v);if(r)setModal(null)}}/></Modal>}
 </>}

const TASK_SORTS=[['prio','Ưu tiên cao trước',byPrio],['new','Mới nhất',byNewest],['due','Hạn gần nhất',(a,b)=>String(a.dueDate||'9999').localeCompare(String(b.dueDate||'9999'))],['title','Tên A → Z',byText('title')]];
const taskText=t=>`${t.title} ${t.description||''} TASK-${pad3(t.id)}`;
function QuickAdd({status,onAdd,disabled}){
 const [open,setOpen]=useState(false);const [title,setTitle]=useState('');const ref=useRef(null);
 useEffect(()=>{if(open)ref.current?.focus()},[open]);
 if(!open)return <button className="add-card" disabled={disabled} onClick={()=>setOpen(true)}><Plus size={16}/> Thêm công việc</button>;
 return <form className="ws-quick" onSubmit={async e=>{e.preventDefault();const t=title.trim();if(!t)return;const ok=await onAdd(t,status);if(ok){setTitle('');ref.current?.focus()}}}>
  <input ref={ref} value={title} maxLength={230} onChange={e=>setTitle(e.target.value)} placeholder="Tên công việc… Enter để thêm" aria-label="Tên công việc mới" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);setTitle('')}}}/>
  <div><button type="submit" className="btn primary small" disabled={disabled||!title.trim()}>Thêm</button><button type="button" className="btn secondary small" onClick={()=>{setOpen(false);setTitle('')}}>Hủy</button></div>
 </form>;
}
function Board({data,mutate,busy,focus,userId,canEdit=true}){
 const [modal,setModal]=useState(null);const [dragging,setDragging]=useState(null);const [overCol,setOverCol]=useState(null);
 const columns=[['TODO','Cần làm'],['IN_PROGRESS','Đang thực hiện'],['REVIEW','Đang kiểm tra'],['DONE','Hoàn thành']];
 const facets=useMemo(()=>({
  sprint:{label:'Sprint',get:t=>t.sprintId||'backlog',options:[['backlog','Backlog'],...data.sprints.map(s=>[s.id,s.name,s.status==='ACTIVE'?'t-mint':''])]},
  priority:{label:'Ưu tiên',get:t=>t.priority,options:PRIO_OPTIONS},
  assignee:{label:'Người làm',get:t=>t.assigneeId||'none',options:[['none','Chưa phân công'],...data.members.map(m=>[m.userId,m.userId===userId?`${m.name} (bạn)`:m.name])]},
 }),[data.sprints,data.members,userId]);
 const ctl=useListControls(data.tasks,{text:taskText,facets,sorts:TASK_SORTS});
 const filtered=ctl.result;
 const boardRef=useRef(null);
 useFlip(boardRef,filtered.map(t=>t.id+':'+t.status).join(','));
 const [flash,setFlash]=useFlash();
 useEffect(()=>{if(!focus||focus.page!=='board')return;if(focus.kind==='new'){setModal({});return}const t=data.tasks.find(x=>x.id===focus.id);if(t){setFlash(t.id);setModal(t)}},[focus]);// eslint-disable-line react-hooks/exhaustive-deps
 const today=new Date().toISOString().slice(0,10);
 const mine=userId?data.tasks.filter(t=>t.assigneeId===userId&&t.status!=='DONE').length:0;
 async function move(id,status){const t=data.tasks.find(x=>x.id===id);if(!t||t.status===status)return;const r=await mutate(`/tasks/${id}`,'PUT',{status},`Task → ${displayStatus[status]}`);if(r)setFlash(id)}
 return <><PageTitle eyebrow="TASK MANAGEMENT" title="Kanban Board" subtitle="Kéo thả công việc qua các trạng thái, thêm nhanh ngay trong cột."
   meta={filtered.length?[['tasks',filtered.length],['đang làm',filtered.filter(t=>t.status==='IN_PROGRESS').length,'violet'],['hoàn tất',Math.round(100*filtered.filter(t=>t.status==='DONE').length/filtered.length)+'%','mint'],...(mine?[['việc của bạn',mine,'coral']]:[])]:null}
   actions={canEdit&&<button className="btn primary" onClick={()=>setModal({})}><Plus size={16}/> Tạo Task<kbd className="ws-kbd">N</kbd></button>}/>
  <div className="panel ws-panel ws-panel-flat"><ListToolbar controls={ctl} items={data.tasks} placeholder="Tìm task hoặc TASK-001…">
   {userId&&<button type="button" className={'ws-toggle'+(ctl.active.assignee?.has(userId)&&ctl.active.assignee.size===1?' is-on':'')} onClick={()=>ctl.toggle('assignee',userId)}>Việc của tôi</button>}
  </ListToolbar></div>
  <div className="kanban" ref={boardRef}>{columns.map(([status,title])=>{const items=filtered.filter(t=>t.status===status);return <div key={status}
    className={'kanban-col col-'+status.toLowerCase()+(dragging&&overCol===status?' is-over':'')}
    onDragOver={e=>{if(!canEdit)return;e.preventDefault();if(overCol!==status)setOverCol(status)}}
    onDrop={async e=>{e.preventDefault();setOverCol(null);const id=dragging;setDragging(null);if(id)await move(id,status)}}>
   <div className="kanban-head"><div><span className={'status-dot '+status.toLowerCase()}/><b>{title}</b></div><span><Odometer value={items.length}/></span></div>
   <div className="kanban-items">{items.map(task=>{const member=data.members.find(m=>m.userId===task.assigneeId);const late=task.dueDate&&task.status!=='DONE'&&task.dueDate<today;
    return <article draggable={canEdit} key={task.id} data-flip={task.id} onDragStart={e=>{setDragging(task.id);e.dataTransfer.effectAllowed='move'}} onDragEnd={()=>{setDragging(null);setOverCol(null)}}
     onClick={()=>setModal(task)} className={'task-card'+(dragging===task.id?' is-dragging':'')+(flash===task.id?' ws-flash':'')+(task.assigneeId&&task.assigneeId===userId?' is-mine':'')} data-prio={(task.priority||'').toLowerCase()}>
     <div className="task-overline">TASK-{pad3(task.id)} {canEdit?<InlineSelect value={task.priority} options={PRIO_OPTIONS} disabled={busy} label={`Đổi ưu tiên ${task.title}`} render={v=><Priority value={v}/>} onChange={async v=>{const r=await mutate(`/tasks/${task.id}`,'PUT',{priority:v},`Ưu tiên → ${priorities[v]}`);if(r)setFlash(task.id)}}/>:<Priority value={task.priority}/>}</div>
     <h4>{task.title}</h4><p>{task.description||'Chưa có mô tả.'}</p>
     <div className="task-bottom"><span><Layers size={13}/> {data.sprints.find(s=>s.id===task.sprintId)?.name||'Backlog'}</span>
      {task.dueDate&&<span className={'ws-due'+(late?' is-late':'')} title={late?'Đã quá hạn':'Hạn hoàn thành'}><Clock size={12}/>{task.dueDate.slice(8,10)}/{task.dueDate.slice(5,7)}</span>}
      <span className="tiny-avatar dp-hue" style={{'--hue':hueOf(member?.name||'')}} title={member?.name||'Chưa phân công'}>{member?.name?.[0]?.toUpperCase()||'—'}</span></div>
    </article>})}
    {canEdit&&<QuickAdd status={status} disabled={busy} onAdd={async(t,st)=>!!(await mutate('/tasks','POST',{title:t,status:st,priority:'MEDIUM'},`Đã thêm task vào “${title}”`))}/>}
   </div></div>})}</div>
  {modal&&<Modal title={modal.id?'Cập nhật Task':'Tạo Task'} onClose={()=>setModal(null)}><TaskForm data={data} initial={modal} submit={async(v)=>{const r=await mutate(modal.id?`/tasks/${modal.id}`:'/tasks',modal.id?'PUT':'POST',v);if(r)setModal(null)}} onDelete={modal.id&&canEdit?async()=>{if(window.confirm('Xóa task này?')){await mutate(`/tasks/${modal.id}`,'DELETE');setModal(null)}}:null}/></Modal>}
 </>}

/**
 * Render the requirement detail at the app-shell level instead of inside
 * .main-content (which uses a transform page-entry animation). A fixed
 * backdrop inside that animated element is incorrectly confined to its box.
 * Portal keeps the existing theme CSS variables and covers the viewport.
 */
function RequirementDetailDrawer({requirement, busy, analysis, mutate, onClose, onEdit, onAnalyze}) {
 const closeButton=React.useRef(null);
 useEffect(()=>{
   const previousOverflow=document.body.style.overflow;
   const previousFocus=document.activeElement;
   document.body.style.overflow='hidden';
   const handleKeyDown=e=>{if(e.key==='Escape'){e.preventDefault();onClose()}};
   document.addEventListener('keydown',handleKeyDown);
   closeButton.current?.focus();
   return ()=>{
     document.removeEventListener('keydown',handleKeyDown);
     document.body.style.overflow=previousOverflow;
     if(previousFocus?.isConnected) previousFocus.focus();
   };
 },[onClose]);
 const portalHost=document.querySelector('#root .app-shell');
 if(!portalHost)return null;
 return createPortal(
  <div className="drawer-backdrop requirement-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
   <aside className="detail-drawer requirement-detail-drawer" role="dialog" aria-modal="true" aria-labelledby="requirement-drawer-title">
    <div className="drawer-header">
     <span className="eyebrow">REQ-{String(requirement.id).padStart(3,'0')}</span>
     <button type="button" ref={closeButton} className="icon-btn" aria-label="Đóng chi tiết yêu cầu" onClick={onClose}><X size={20}/></button>
    </div>
    <h2 id="requirement-drawer-title">{requirement.title}</h2>
    <div className="row-tags"><Status value={requirement.status}/><Priority value={requirement.priority}/></div>
    <h4>Mô tả nghiệp vụ</h4>
    <p className="description-text">{requirement.description||'Chưa có mô tả.'}</p>
    <div className="drawer-actions">
     <button type="button" className="btn secondary" onClick={onEdit}><Edit3 size={16}/> Chỉnh sửa</button>
     <button type="button" className="btn danger-subtle" aria-label="Xóa yêu cầu" onClick={async()=>{
       if(window.confirm('Xóa Requirement này? (Không thể xóa nếu có User Story liên quan)')){
         const result=await mutate(`/requirements/${requirement.id}`,'DELETE');
         // Existing project delete API returns no content on success.
         if(result!==null)onClose();
       }
     }}><Trash2 size={16}/></button>
    </div>
    <div className="ai-section">
     <h3><Sparkles size={20}/> AI Requirement Assistant</h3>
     <p>Phân tích yêu cầu, phát hiện điểm mơ hồ và tạo User Story.</p>
     <button type="button" disabled={busy} className="btn primary full" onClick={async()=>{
       const result=await mutate(`/requirements/${requirement.id}/analyze`,'POST');
       if(result)onAnalyze(result);
     }}><Sparkles size={17}/> Phân tích yêu cầu bằng AI</button>
     <button type="button" disabled={busy} className="btn secondary full" onClick={async()=>{
       const stories=await mutate(`/requirements/${requirement.id}/generate-stories`,'POST');
       if(stories)window.alert(`Đã tạo ${stories.length} User Story. Xem tại mục User Stories.`);
     }}><GitBranch size={17}/> Sinh User Stories</button>
     {(analysis||requirement.aiAnalysis)&&<AnalysisView data={analysis||safeJSON(requirement.aiAnalysis)}/>}
    </div>
   </aside>
  </div>,portalHost
 );
}

function safeJSON(s){try{return JSON.parse(s)}catch{return {summary:s}}}
function RequirementForm({initial,submit}){const [v,set]=useState({title:initial?.title||'',description:initial?.description||'',priority:initial?.priority||'MEDIUM',type:initial?.type||'FUNCTIONAL',status:initial?.status||'DRAFT'});return <form className="form" onSubmit={e=>{e.preventDefault();submit(v)}}><Field label="Tên Requirement"><input required maxLength={200} value={v.title} onChange={e=>set({...v,title:e.target.value})} placeholder="VD: Đăng nhập bằng email"/></Field><Field label="Mô tả yêu cầu"><textarea required rows={5} value={v.description} onChange={e=>set({...v,description:e.target.value})} placeholder="Mô tả chi tiết về chức năng, điều kiện..."/></Field><div className="form-cols"><Field label="Độ ưu tiên"><select value={v.priority} onChange={e=>set({...v,priority:e.target.value})}>{Object.entries(priorities).map(([key,val])=><option key={key} value={key}>{val}</option>)}</select></Field><Field label="Loại yêu cầu"><select value={v.type} onChange={e=>set({...v,type:e.target.value})}><option value="FUNCTIONAL">Functional</option><option value="NON_FUNCTIONAL">Non-functional</option></select></Field></div><Field label="Trạng thái"><select value={v.status} onChange={e=>set({...v,status:e.target.value})}>{['DRAFT','ANALYZING','APPROVED','IN_DEVELOPMENT','COMPLETED'].map(s=><option key={s} value={s}>{displayStatus[s]}</option>)}</select></Field><button type="submit" className="btn primary">Lưu Requirement <Check size={17}/></button></form>}
function AnalysisView({data}){if(!data)return null;const groups=[['functionalRequirements','Yêu cầu chức năng'],['nonFunctionalRequirements','Yêu cầu phi chức năng'],['ambiguities','Điểm chưa rõ'],['missingInformation','Thông tin còn thiếu'],['risks','Rủi ro'],['suggestions','Đề xuất']];return <div className="analysis-result"><div className="analysis-mode"><Sparkles size={15}/> {data.mode==='demo_rule_based'?'Minh họa (chưa cấu hình AI API)':'Kết quả phân tích AI'}</div><p>{data.summary}</p>{groups.map(([field,label])=>Array.isArray(data[field])&&data[field].length>0&&<section key={field}><strong>{label}</strong><ul>{data[field].map((x,i)=><li key={i}>{typeof x==='string'?x:JSON.stringify(x)}</li>)}</ul></section>)}</div>}
function SprintForm({initial,save}){const [v,set]=useState({name:initial?.name||'',goal:initial?.goal||'',startDate:initial?.startDate||'',endDate:initial?.endDate||'',status:initial?.status||'PLANNED'});return <form className="form" onSubmit={e=>{e.preventDefault();save(v)}}><Field label="Tên Sprint"><input required value={v.name} onChange={e=>set({...v,name:e.target.value})} placeholder="Sprint 01"/></Field><Field label="Mục tiêu"><textarea value={v.goal} onChange={e=>set({...v,goal:e.target.value})} placeholder="Mục tiêu của Sprint..."/></Field><div className="form-cols"><Field label="Bắt đầu"><input type="date" value={v.startDate} onChange={e=>set({...v,startDate:e.target.value})}/></Field><Field label="Kết thúc"><input type="date" value={v.endDate} onChange={e=>set({...v,endDate:e.target.value})}/></Field></div><Field label="Trạng thái"><select value={v.status} onChange={e=>set({...v,status:e.target.value})}>{['PLANNED','ACTIVE','COMPLETED'].map(s=><option key={s} value={s}>{displayStatus[s]}</option>)}</select></Field><button className="btn primary" type="submit">Lưu Sprint</button></form>}
function TaskForm({data,initial,submit,onDelete}){const [v,set]=useState({title:initial?.title||'',description:initial?.description||'',priority:initial?.priority||'MEDIUM',status:initial?.status||'TODO',sprintId:initial?.sprintId||'',storyId:initial?.storyId||'',assigneeId:initial?.assigneeId||'',dueDate:initial?.dueDate||''});return <form className="form" onSubmit={e=>{e.preventDefault();submit(v)}}><Field label="Tiêu đề Task"><input required maxLength={230} value={v.title} onChange={e=>set({...v,title:e.target.value})} placeholder="VD: Tạo API đăng nhập"/></Field><Field label="Mô tả"><textarea value={v.description} onChange={e=>set({...v,description:e.target.value})}/></Field><div className="form-cols"><Field label="Trạng thái"><select value={v.status} onChange={e=>set({...v,status:e.target.value})}>{['TODO','IN_PROGRESS','REVIEW','DONE'].map(s=><option key={s} value={s}>{displayStatus[s]}</option>)}</select></Field><Field label="Ưu tiên"><select value={v.priority} onChange={e=>set({...v,priority:e.target.value})}>{Object.entries(priorities).map(([k,val])=><option key={k} value={k}>{val}</option>)}</select></Field></div><div className="form-cols"><Field label="Sprint"><select value={v.sprintId} onChange={e=>set({...v,sprintId:e.target.value})}><option value="">Backlog</option>{data.sprints.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><Field label="User Story"><select value={v.storyId} onChange={e=>set({...v,storyId:e.target.value})}><option value="">Không liên kết</option>{data.stories.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></Field></div><div className="form-cols"><Field label="Người thực hiện"><select value={v.assigneeId} onChange={e=>set({...v,assigneeId:e.target.value})}><option value="">Chưa phân công</option>{data.members.map(m=><option key={m.userId} value={m.userId}>{m.name}</option>)}</select></Field><Field label="Hạn hoàn thành"><input type="date" value={v.dueDate} onChange={e=>set({...v,dueDate:e.target.value})}/></Field></div><div className="form-buttons"><button type="submit" className="btn primary">Lưu Task</button>{onDelete&&<button type="button" className="btn danger-subtle" onClick={onDelete}><Trash2 size={17}/> Xóa</button>}</div></form>}
function Documents({data,busy,api,projectId,reload,notify,call,token,canEdit,userId}){
 const official=data.documents.filter(d=>d.sourceType==='OFFICIAL').length;
 const chunks=data.documents.reduce((a,d)=>a+(Number(d.chunkCount)||0),0);
 return <><PageTitle eyebrow="KNOWLEDGE BASE" title="Tài liệu & RAG" subtitle="Hỏi đáp có trích dẫn trên tài liệu dự án, rồi tạo báo cáo, bài trình bày, bản đồ tư duy và bài kiểm tra từ chính tài liệu đó."
   meta={data.documents.length?[['tài liệu',data.documents.length],['đoạn đã lập chỉ mục',chunks,'violet'],['nguồn chính thống',official,'mint']]:null}/>
  <KnowledgeWorkspace documents={data.documents} busy={busy} api={api} call={call} reload={reload} notify={notify}
   projectId={projectId} token={token} endpoint={`${API}/projects/${projectId}/documents`} canEdit={canEdit} userId={userId}/>
 </>;
}
function Members({data,project,session,mutate}) {
 const [email,setEmail]=useState('');
 const [newRole,setNewRole]=useState('MEMBER');
 const canManage=project.ownerId===session.user.id||session.user?.role==='ADMIN';
 const roleLabels={OWNER:'Chủ dự án',MEMBER:'Thành viên chỉnh sửa',VIEWER:'Chỉ xem'};
 return <>
  <PageTitle eyebrow="PROJECT TEAM" title="Thành viên & phân quyền" subtitle="JWT xác định tài khoản; Backend kiểm tra quyền từ database trong từng yêu cầu." meta={data.members.length?[['thành viên',data.members.length],['chỉnh sửa',data.members.filter(m=>m.role!=='VIEWER').length,'violet'],['chỉ xem',data.members.filter(m=>m.role==='VIEWER').length]]:null}/>
  {canManage&&<div className="panel members-invite">
   <div><h3>Mời thành viên</h3><p>Người được mời cần đăng ký tài khoản trước khi tham gia dự án.</p></div>
   <form onSubmit={async(e)=>{e.preventDefault();const r=await mutate('/members','POST',{email,role:newRole});if(r)setEmail('')}}>
    <input required type="email" placeholder="email@company.com" value={email} onChange={e=>setEmail(e.target.value)}/>
    <select className="dp-member-role-select" aria-label="Quyền thành viên mới" value={newRole} onChange={e=>setNewRole(e.target.value)}>
     <option value="MEMBER">Chỉnh sửa</option><option value="VIEWER">Chỉ xem</option>
    </select>
    <button className="btn primary" type="submit"><Plus size={16}/> Thêm thành viên</button>
   </form>
  </div>}
  <Panel title="Phân quyền dự án" subtitle={`${data.members.length} thành viên · Quyền được kiểm tra ở Backend`}>
   <div className="member-list">{data.members.map(m=><div className="member" key={m.userId}>
    <div className="avatar big dp-hue" style={{'--hue':hueOf(m.name||m.email)}}>{m.name?.[0]?.toUpperCase()||'U'}</div>
    <div className="member-name"><strong>{m.name}</strong><span>{m.email}</span></div>
    {canManage&&m.userId!==project.ownerId?
     <div className="dp-member-tools">
      <select className="dp-member-role-select" aria-label={`Quyền của ${m.name}`} value={m.role==='VIEWER'?'VIEWER':'MEMBER'} onChange={e=>mutate(`/members/${m.userId}/role`,'PUT',{role:e.target.value})}>
       <option value="MEMBER">Chỉnh sửa</option><option value="VIEWER">Chỉ xem</option>
      </select>
      <button type="button" className="dp-member-remove" onClick={()=>{if(window.confirm(`Xóa ${m.name} khỏi dự án?`))mutate(`/members/${m.userId}`,'DELETE')}}>Xóa</button>
     </div>
    :<span className={'role-pill role-'+(m.role||'member').toLowerCase()}>{roleLabels[m.role]||'Thành viên'}</span>}
   </div>)}</div>
  </Panel>
 </>;
}


createRoot(document.getElementById('root')).render(<><App/><AuroraRuntime/></>);

function AccountProfile({user,api,notify,onUpdate}){
 const [name,setName]=React.useState(user?.name||'');
 const [currentPassword,setCurrentPassword]=React.useState('');
 const [newPassword,setNewPassword]=React.useState('');
 const [confirm,setConfirm]=React.useState('');
 const [saving,setSaving]=React.useState(false);
 async function saveProfile(e){e.preventDefault();setSaving(true);try{const updated=await api('/me',{method:'PUT',body:JSON.stringify({name})});onUpdate(updated);notify('Đã cập nhật hồ sơ')}catch(err){notify(err.message,'error')}finally{setSaving(false)}}
 async function changePassword(e){e.preventDefault();if(newPassword!==confirm){notify('Mật khẩu xác nhận không khớp','error');return}setSaving(true);try{await api('/me/change-password',{method:'POST',body:JSON.stringify({currentPassword,newPassword})});setCurrentPassword('');setNewPassword('');setConfirm('');notify('Đã đổi mật khẩu')}catch(err){notify(err.message,'error')}finally{setSaving(false)}}
 return <div className="dp-account-page"><span className="dp-account-eyebrow">ACCOUNT · SECURITY</span><h1>Hồ sơ & bảo mật</h1><p>Quản lý thông tin và mật khẩu tài khoản DevPilot AI.</p>
 <div className="dp-account-id"><div className="avatar big dp-hue" style={{'--hue':hueOf(user?.name||user?.email)}}>{(user?.name||'U')[0].toUpperCase()}</div><div><strong>{user?.name}</strong><span>{user?.email}</span></div><em>{user?.role==='ADMIN'?'Quản trị viên':'Người dùng'}</em></div>
 <div className="dp-account-grid"><form onSubmit={saveProfile} className="dp-account-card"><h2>Thông tin cá nhân</h2><label>Họ tên<input required minLength={2} maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label><label>Email<input value={user.email||''} disabled/></label><button disabled={saving} type="submit">Lưu thay đổi</button></form>
 <form onSubmit={changePassword} className="dp-account-card"><h2>Đổi mật khẩu</h2><label>Mật khẩu hiện tại<input required type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></label><label>Mật khẩu mới<input required type="password" autoComplete="new-password" minLength={10} value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label><label>Xác nhận mật khẩu mới<input required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><small>Ít nhất 10 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</small><button disabled={saving} type="submit">Đổi mật khẩu</button></form></div></div>
}
