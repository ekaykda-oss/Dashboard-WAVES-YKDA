'use strict';
const $=s=>document.querySelector(s), root=$('#root'), dialog=$('#drawer');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const logo='<div class="brand"><span class="brand-mark"><img src="ykda-logo.svg" alt="Logo YKDA" width="52" height="58"></span><span class="brand-text"><strong>WAVES</strong><small>Monitoring</small></span></div>';
const btn=(action,body,cls='',label='')=>'<button type="button" class="'+cls+'" data-action="'+attr(action)+'"'+(label?' aria-label="'+attr(label)+'" title="'+attr(label)+'"':'')+'>'+body+'</button>';
const ico=(action,id,label)=>btn(action,icon(id),'icon',label);
const badge=(s,kind='')=>'<span class="badge '+kind+'">'+esc(s)+'</span>';
const fmt=(s,alt='—')=>esc(s==null||s===''?alt:s);
const meter=x=>'<progress max="1" value="'+(x||0)+'" aria-label="Capaian '+percent(x)+'"></progress>';
const empty=message=>'<div class="empty">'+icon('info',21)+esc(message)+'</div>';
const panel=(title,inside,actions='',cls='')=>'<section class="panel '+cls+'"><div class="panelhead"><h2>'+title+'</h2>'+actions+'</div>'+inside+'</section>';
const entries=o=>Object.entries(o).map(([k,v])=>[k,v]);
const uniqueOpts=a=>unique(a.filter(Boolean)).sort((a,b)=>a.localeCompare(b,'id',{numeric:true})).map(v=>[v,v]);
const options=(items,current)=>items.map(([key,label])=>'<option value="'+attr(key)+'"'+(String(key)===String(current)?' selected':'')+'>'+esc(label)+'</option>').join('');
const choose=(name,items,current,label)=>'<select aria-label="'+attr(label)+'" name="'+name+'">'+options(items,current)+'</select>';
function table(headers,body,cls=''){
 return '<div class="tablewrap"><table class="'+cls+'"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function openDrawer(title,body){
 dialog.innerHTML='<div class="dialoghead"><h2 id="dialogtitle">'+esc(title)+'</h2>'+ico('close','close','Tutup')+'</div><div class="dialogbody">'+body+'</div>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
const tags={home:'Ringkasan',list:'Aktivitas',logframe:'Logframe EU',risks:riskTitle,calendar:'Kalender',gantt:'Gantt chart',chart:'Capaian',folder:'Dokumen',trash:'Sampah'};
const types={program:'Program',subprogram:'Subprogram',activity:'Aktivitas',subactivity:'Subaktivitas'};
const children={root:['activity','program'],program:['subprogram','activity'],subprogram:['activity'],activity:['subactivity'],subactivity:[]};
const years=ProgramSchedule.years;
let page='home',year='',now=jakarta(),cal=now.slice(0,7),selected=now,query='',session='',state=null,catalog=null,rows=[],legacy=[];
let timer,toastTimer,expires=0,working=false,syncing=false,epoch=0;
const notify=message=>{clearTimeout(toastTimer);$('#toast').textContent=message;toastTimer=setTimeout(()=>$('#toast').textContent='',4500)};
function errorMessage(message){
 const box=dialog.open?dialog.querySelector('.err'):null;
 if(box){box.textContent=message;box.scrollIntoView({block:'nearest'})}
 else if(session)notify(message);
 else $('#feedback').textContent=message;
}
async function rpc(action,body={},token=session){
 const endpoint=validEndpoint(WAVES_UPLOAD_ENDPOINT);
 if(!endpoint)throw Error('Alamat layanan tidak tersedia.');
 let result;
 try{
  const response=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'follow',
   headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,action,token}),signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw Error();
  result=await response.json();
 }catch{throw Error(action==='login'?'Koneksi ke layanan login gagal. Silakan coba lagi.':'Respons server belum diterima. Sinkronkan data sebelum mencoba lagi.')}
 if(!result?.ok)throw Object.assign(Error(result.message||'Layanan tidak dapat memproses permintaan.'),{code:result.code});
 return result;
}
function resetLogin(message=''){
 const old=session;
 epoch++;session='';expires=0;working=syncing=false;clearTimeout(timer);
 if(dialog.open)dialog.close();
 dialog.innerHTML=root.innerHTML='';root.hidden=true;$('#welcome').hidden=false;
 euClear();state=catalog=null;historyById.clear();rows=[];legacy=[];page='home';year=query=programFilter='';now=jakarta();cal=now.slice(0,7);selected=now;
 programAgenda='span';programAgendaView='month';document.body.className='';document.title='Masuk · WAVES YKDA';
 $('#signIn').reset();$('#password').type='password';eye();$('#feedback').textContent=message;$('#toast').textContent='';
 if(old)rpc('logout',{},old).catch(()=>{});
}
function checkSession(){
 if(session&&Date.now()>=expires)resetLogin('Sesi telah berakhir. Silakan masuk kembali.');
 return !!session;
}
function eye(){
 const hidden=$('#password').type==='password';
 $('#see').innerHTML=icon(hidden?'eye':'hidden');
 $('#see').setAttribute('aria-pressed',String(!hidden));$('#see').setAttribute('aria-label',hidden?'Tampilkan kata sandi':'Sembunyikan kata sandi');
}
$('#person').innerHTML=icon('user');$('#lock').innerHTML=icon('lock');eye();
$('#see').onclick=()=>{$('#password').type=$('#password').type==='password'?'text':'password';eye()};
$('#signIn').onsubmit=async event=>{
 event.preventDefault();if(working||session)return;
 const task=++epoch;
 working=true;$('#feedback').textContent='';$('#enter').disabled=true;$('#enter').textContent='Memeriksa akun…';
 try{
  const reply=await rpc('login',{username:$('#username').value.trim(),password:$('#password').value});
  if(task!==epoch)return;
  if(!reply.token||!reply.catalog||!reply.state||!Number.isFinite(reply.expires))throw Error('Respons login tidak lengkap.');
  session=reply.token;expires=reply.expires;catalog=reply.catalog;
  $('#signIn').reset();$('#password').type='password';eye();$('#welcome').hidden=true;root.hidden=false;
  applyState(reply.state);timer=setTimeout(()=>resetLogin('Sesi telah berakhir. Silakan masuk kembali.'),Math.max(0,expires-Date.now()));
  const params=new URLSearchParams(location.search);
  if(params.get('open')==='logframe')navigate('logframe');
  if(params.get('open')==='upload'){upload(params.get('activity'));history.replaceState(null,'',location.pathname)}
 }catch(error){if(task===epoch){resetLogin(error.message);$('#username').focus()}}
 finally{working=false;$('#enter').disabled=false;$('#enter').innerHTML='Masuk <span aria-hidden="true">→</span>'}
};
window.addEventListener('pagehide',()=>resetLogin());
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&checkSession())sync()});
setInterval(()=>{if(!document.hidden&&checkSession())sync()},90000);
async function sync(explicit=false){
 if(!checkSession()||working||syncing||dialog.open)return;
 const task=epoch,revision=state.revision;syncing=true;
 try{
  const reply=await rpc('sync',{revision});
  if(task!==epoch||working||dialog.open||state.revision!==revision)return;
  if(reply.state)applyState(reply.state);
  if(explicit)notify('Data sudah sinkron.');
 }catch(error){if(task===epoch){if(error.code==='AUTH')resetLogin(error.message);else notify(error.message)}}
 finally{if(task===epoch)syncing=false}
}
async function commit(action,body,success){
 if(!checkSession()||working)return;
 working=true;
 const task=epoch,formButtons=[...dialog.querySelectorAll(action==='logframe'?'button,textarea,input,select':'button')];
 formButtons.forEach(el=>el.disabled=true);
 const msg=dialog.querySelector('.err');
 if(msg)msg.textContent=action==='file'?'Mengunggah berkas…':'Menyimpan…';
 try{
  const reply=await rpc(action,{...body,revision:state.revision});
  if(task!==epoch)return;
  if(dialog.open)dialog.close();
  if(action==='save'&&body.value.start){selected=body.value.start;cal=selected.slice(0,7);programAgendaView='month'}
  if(action==='saveRisk'){
   query='';
   if(body.value.year&&programFilter&&body.value.year!==programFilter)programFilter=body.value.year;
  }
  if(action==='saveMinute')query='';
  applyState(reply.state);notify(success);
  if(action==='saveMinute'||action==='deleteMinute')historyDrawer(findRow(body.id));
  if(action==='file'||action==='link')detail(findRow(body.id),success);
 }catch(error){
  if(task!==epoch)return;
  if(error.code==='AUTH')resetLogin(error.message);
  else if(error.code==='CONFLICT'&&action==='logframe')errorMessage(error.message);
  else if(error.code==='CONFLICT'){dialog.close();notify(error.message);working=false;await sync()}
  else errorMessage(error.message);
 }finally{if(task===epoch){working=false;formButtons.forEach(el=>el.disabled=false)}}
}
const findRow=id=>rows.find(e=>e.id===id);
const programItems=(scope='')=>rows.filter(e=>!scope||e.year===scope);
const programTitle=(y,e)=>e.activityTitle||e.name;
const records=id=>state.evidence[id]||[];
function applyState(next){
 state=next;indexJournal();rows=[];
 const merged=Object.entries({...catalog,...state.items}).filter(([,r])=>!r.deleted);
 function visit(parent,depth,trail){
  for(const [id,r] of merged)if(r.parent===parent){
   const e={...r,id,depth,trail,year:id[0],key:id.slice(2),custom:!catalog[id],schedule:{value:r}};
   rows.push(e);visit(id,depth+1,[...trail,r.name]);
  }
 }
 visit('',0,[]);legacy=legacyRows();render();
}
function legacyRows(){
 try{
  const schedules=ProgramSchedule.localRecords(localStorage),ids=new Set([...Object.keys(catalog),...Object.keys(schedules)]),result=[];
  for(const id of ids){
   if(state.items[id]||records(id).length)continue;
   const value=schedules[id]?.value,progress=ManualProgress.readLocal(localStorage,id[0],id.slice(2)).value;
   if(value||progress)result.push({id,value,progress});
  }
  return result;
 }catch{return []}
}
function summary(items){
 const list=items.filter(e=>e.type==='activity');
 return ManualProgress.summarize(list.map(e=>manualRecord(e.year,e)));
}
const metric=(name,value,foot,action)=>btn(action,'<span class="khead">'+esc(name)+'</span><b class="big">'+esc(value)+'</b><span class="kfoot">'+esc(foot)+'</span>','panel kpi');
function overview(items){
 const s=summary(items),docs=items.flatMap(e=>records(e.id));
 return '<div class="metrics">'+metric('Progres aktivitas',percent(s.mean),s.reported+' dari '+s.count+' terisi','nav:chart')+
 metric('Target tercapai',s.reached,s.missing+' belum diisi','nav:list')+
 metric('Agenda terjadwal',items.filter(e=>e.start).length,items.length+' entri program','nav:calendar')+
 metric('Dokumen & tautan',docs.length,docs.filter(e=>e.kind==='link').length+' tautan','nav:folder')+'</div>';
}
const rule='<p class="desc">Rata-rata memakai progres aktivitas yang sudah diisi, dengan batas 100% per aktivitas. Progres program dan subaktivitas ditampilkan terpisah agar tidak terhitung ganda.</p>';
function byYear(){
 return panel('Capaian per tahun',rule+table(['Tahun program','Aktivitas','Sudah diisi','Tercapai','Rata-rata'],years.map(y=>{
  const s=summary(programItems(y));
  return '<tr><td>'+btn('year:'+y,'Tahun '+y,'text')+'</td><td>'+s.count+'</td><td>'+s.reported+'</td><td>'+s.reached+'</td><td>'+meter(s.mean)+' '+esc(percent(s.mean))+'</td></tr>';
 }).join('')));
}
function programRowActions(e){
 const action=(verb,symbol,label)=>btn(verb+':'+e.id,icon(symbol,18),'schedule-action schedule-action--'+symbol,label);
 return '<div class="schedule-actions" role="group" aria-label="'+esc('Tindakan untuk '+e.name)+'">'+
  action('upload','upload','Upload dokumen atau tautan')+action('edit','edit','Edit '+types[e.type].toLowerCase())+
  (children[e.type].length?action('child','add','Tambah '+children[e.type].map(k=>types[k].toLowerCase()).join(' atau ')):'')+
  action('delete','trash','Hapus '+types[e.type].toLowerCase())+'</div>';
}
const pathName=e=>['Tahun '+e.year,...e.trail,e.name].join(' / ');
const period=e=>e.start?dateText(e.start)+(e.end===e.start?'':' – '+dateText(e.end)):'Belum dijadwalkan';
function programRows(items,showYear=false,emptyMessage='Belum ada aktivitas. Gunakan tombol tambah untuk memulai.',journal=false){
 if(!items.length)return empty(emptyMessage);
 const extra=journal?['Rapat terakhir',...minuteFields.map(([,label])=>label)]:[];
 const tools=journal?'<div class="journal-guide"><span>Kolom rapat menampilkan catatan terbaru. Pilih Riwayat untuk membuka seluruh notulensi.</span><div>'+btn('showPlan',icon('left',14)+'Rencana','minor')+btn('showNotes','Kolom rapat'+icon('right',14),'minor')+'</div></div>':'';
 return tools+table([...(showYear?['Tahun']:[]),'Program / aktivitas','Jadwal','PIC','Progres','Tindakan',...extra],items.map(e=>{
  const n=records(e.id).length;
  const meta=[types[e.type],e.code,e.program||(e.outcome?'Outcome '+e.outcome:'')].filter(Boolean).join(' · ');
  return '<tr>'+(showYear?'<td><span class="schedule-year y'+e.year+'">Tahun '+e.year+'</span></td>':'')+
   '<td class="activity-name"><div class="level l'+e.depth+'"><small class="schedule-meta">'+esc(meta)+'</small>'+
   (showYear&&e.parent?'<small class="schedule-meta">'+esc(e.trail.join(' / '))+'</small>':'')+
   btn('scheduleDetail:'+e.id,esc(e.name),'schedule-title')+(n?btn('scheduleDetail:'+e.id,icon('folder',14)+n+' lampiran','ref-link'):'')+
   (journal?minuteControls(e):'')+'</div></td><td class="when">'+esc(period(e))+'</td><td class="person">'+fmt(e.pic)+'</td><td class="percent-cell">'+programProgressCell(e.year,e)+'</td><td class="row-actions">'+programRowActions(e)+'</td>'+(journal?minuteColumns(e):'')+'</tr>';
 }).join(''),'schedule-table'+(journal?' journal-table'+(showYear?' has-year':''):''));
}
function evidence(e){
 return records(e.id).slice().reverse().map(item=>{
  let host='',name=esc(item.name);
  if(item.kind==='link'){
   try{const url=new URL(item.url);if(url.protocol==='https:'&&!url.username&&!url.password){
    host=url.host;name='<a target="_blank" rel="noopener noreferrer" href="'+attr(url.href)+'">'+name+' ↗</a>';
   }}catch{}
  }
  return '<div class="reference">'+icon(item.kind==='link'?'link':'file')+'<div>'+name+
   '<small>' +esc(host||('Drive · '+item.folder+' · '+number(Math.ceil(item.bytes/1024))+' KiB'))+' · '+esc(stamp(item.at))+'</small></div></div>';
 }).join('')||'<p class="desc">Belum ada lampiran yang dicatat melalui portal.</p>';
}
function documents(items){
 const list=items.filter(e=>records(e.id).length);
 return panel('Riwayat dokumen & tautan',list.length?list.map(e=>'<div class="pad records">'+btn('scheduleDetail:'+e.id,esc(pathName(e)),'schedule-title')+evidence(e)+'</div>').join(''):empty('Belum ada dokumen atau tautan yang dicatat melalui portal.'),'<div class="actions wrap">'+scopeControl(programFilter)+btn('upload',icon('upload')+'Upload dokumen','primary')+'</div>')+
 panel('Tujuan upload',programRows(items,true));
}
function trashPage(){
 const deleted=Object.entries(state.items).filter(([k,r])=>r.deleted&&r.trashRoot===k);
 return panel('Program dan aktivitas yang dihapus',deleted.length?deleted.map(([id,e])=>'<div class="pad records"><b>'+esc('Tahun '+e.year+' · '+e.name)+'</b><p>'+esc(types[e.type])+' · '+(Object.values(state.items).filter(r=>r.deleted===e.deleted).length-1)+' turunan</p>'+
 (e.parent&&!findRow(e.parent)?'<small>Pulihkan induknya terlebih dahulu.</small>':btn('restore:'+id,'Pulihkan','border'))+'</div>').join(''):empty('Sampah kosong.'));
}
function filteredActivities(items){
 const target=query.toLocaleLowerCase('id-ID');
 return items.filter(e=>[pathName(e),e.activityTitle,e.code,e.pic,e.program,...records(e.id).map(r=>r.name),
 ...notesFor(e.id).flatMap(m=>[m.date,...minuteFields.map(([key])=>m[key])])].join(' ').toLocaleLowerCase('id-ID').includes(target));
}
function content(){
 const items=programItems(year||programFilter);
 if(year)return overview(items)+panel('Rencana Tahun '+year,programRows(items,false,undefined,true),'<div class="actions wrap">'+btn('scheduleNew:'+year,icon('add')+'Tambah program / aktivitas','primary')+btn('yearDocs:'+year,icon('folder')+'Dokumen','border')+'</div>')+programCalendar(year);
 if(page==='home')return (legacy.length?panel('Data dari versi sebelumnya','<p class="desc">Ada '+legacy.length+' catatan lokal yang belum dibagikan. Periksa dahulu sebelum mengimpornya ke akun tim.</p>',btn('review','Tinjau data','border')):'')+overview(rows)+byYear()+programCalendar(programFilter);
 if(page==='gantt')return programGantt(programFilter);
 if(page==='calendar')return programCalendar(programFilter);
 if(page==='folder')return documents(items);
 if(page==='trash')return trashPage();
 if(page==='logframe')return euPage();
 if(page==='risks')return riskPage();
 const visible=filteredActivities(items);
 return (page==='chart'?byYear():'')+panel(page==='chart'?'Progres per kegiatan':query?'Hasil pencarian · '+esc(query):'Program dan aktivitas',programRows(visible,true,'Tidak ada kegiatan yang sesuai.',page==='list'),'<div class="actions wrap">'+scopeControl(programFilter)+btn('scheduleNew',icon('add')+'Tambah','primary')+'</div>');
}
function render(){
 const oldGrid=page==='logframe'?$('#euGrid'):null;
 const keepGrid=oldGrid?.dataset?.index===String(euIndex)&&oldGrid.dataset.search===query;
 const heading=year?'Tahun '+year:tags[page];
 document.title=heading+' · WAVES YKDA';
 root.innerHTML='<aside>'+logo+'<div class="navlabel">MENU UTAMA</div><nav>'+
 Object.entries(tags).filter(([k])=>k!=='trash').map(([k,title])=>btn('nav:'+k,icon(k)+esc(title),page===k&&!year?'active':'')).join('')+
 btn('upload',icon('upload')+'Upload dokumen')+'</nav><div class="divider"></div><div class="navlabel">TAHUN PROGRAM</div><nav>'+
 years.map(y=>btn('year:'+y,icon('folder')+'Tahun '+y+'<span class="tail">'+icon('right',16)+'</span>',year===y?'active':'')).join('')+
 '</nav><div class="sidebottom">'+btn('nav:trash',icon('trash')+'Sampah',!year&&page==='trash'?'active':'')+'</div></aside><div data-action="menu" class="shade"></div>'+
 '<div class="workspace"><header>'+ico('menu','menu','Buka atau tutup navigasi')+
 '<form id="search" role="search">'+icon('search')+'<input name="q" maxlength="150" autocomplete="off" aria-label="Cari data" placeholder="'+(page==='logframe'?'Cari di lembar aktif…':page==='risks'&&!year?'Cari risiko, kategori, PIC…':'Cari kegiatan, notulensi, PIC…')+'" value="'+attr(query)+'"></form>'+
 '<div class="tools"><span class="today">'+icon('calendar',18)+dateText(now)+'</span>'+ico('sync','sync','Sinkronkan data')+
 '<div class="vline"></div><span class="acc"><strong>WAVES</strong><small>Akun tim</small></span>'+btn('logout',icon('exit',17)+'Keluar','border')+'</div></header>'+
 '<main id="main"><div class="intro"><h1>'+esc(heading)+'</h1>'+btn('csv',icon('download',16)+'Ekspor CSV','border')+'</div>'+content()+'</main></div>';
 if(keepGrid){
  const grid=$('#euGrid');
  if(grid){grid.scrollLeft=oldGrid.scrollLeft;grid.scrollTop=oldGrid.scrollTop}
 }
}
function navigate(k,y='',scope='',search=''){
 page=k;year=y;programFilter=scope;query=search;document.body.classList.remove('open');
 if(dialog.open)dialog.close();render();window.scrollTo(0,0);
}
const saveButton=label=>'<button class="primary" type="submit">'+esc(label)+'</button>';
const labelInput=(label,key,value='',max=160,attrs='')=>'<label>'+esc(label)+'<input name="'+key+'" value="'+attr(value)+'" maxlength="'+max+'" '+attrs+'></label>';
const yearField=(y,locked)=>'<label>Tahun program<select name="year" '+(locked?'disabled':'required')+'>'+options([['','Pilih tahun'],...years.map(x=>[x,'Tahun '+x])],y)+'</select></label>';
function editor(e,parent,y,date=''){
 const base=e?findRow(e.parent):parent;
 const valid=e?[e.type]:children[base?.type||'root'];
 const title=(e?'Edit ':'Tambah ')+valid.map(t=>types[t].toLowerCase()).join(' atau ');
 const fixed=!!e&&!e.custom;
 openDrawer(title,'<form id="plan" data-id="'+attr(e?.id||'')+'" data-parent="'+attr(base?.id||'')+'">'+
 (base?'<p class="crumb">'+esc(pathName(base))+'</p>':'')+
 yearField(e?.year||base?.year||y,!!(e||base||year))+
 '<label>Jenis<select name="type" '+(valid.length===1?'disabled':'')+'>'+options(valid.map(t=>[t,types[t]]),valid[0])+'</select></label>'+
 labelInput('Nama kegiatan','name',e?.name,240,fixed?'readonly':'required')+labelInput('Kode kegiatan','code',e?.code,80,fixed?'readonly':'')+
 labelInput('Kelompok program','program',e?.program||base?.program||'')+labelInput('Penanggung jawab (PIC)','pic',e?.pic,120)+
 '<div class="date-pair">'+labelInput('Mulai','start',e?.start||date,10,'type="date" min="1900-01-01" max="2100-12-31"')+
 labelInput('Selesai','end',e?.end||date,10,'type="date" min="1900-01-01" max="2100-12-31"')+'</div>'+
 '<small>Isi kedua tanggal agar kegiatan tampil di kalender dan Gantt chart.</small><p class="err" role="alert"></p><div class="actions">'+saveButton('Simpan')+btn('close','Batal','border')+'</div></form>');
}
function detail(e,message=''){
 const kids=rows.filter(x=>x.parent===e.id);
 openDrawer(types[e.type],(message?'<p class="success">'+icon('check')+esc(message)+'</p>':'')+'<p class="crumb">'+esc(['Tahun '+e.year,...e.trail].join(' / '))+'</p><h3>'+esc(programTitle(e.year,e))+'</h3>'+
 '<p>'+esc([e.code,e.program,e.note].filter(Boolean).join(' · '))+'</p><p>'+esc(period(e))+' · PIC '+fmt(e.pic)+'</p>'+programRowActions(e)+manualCard(e.year,e)+minutesPanel(e)+
 (children[e.type].length?'<h3>Kegiatan turunan ('+kids.length+')</h3>'+kids.map(k=>'<p>'+btn('scheduleDetail:'+k.id,esc(k.name),'text')+' · '+esc(programProgress(k.year,k).label)+'</p>').join('')+btn('child:'+e.id,icon('add',16)+'Tambah '+children[e.type].map(t=>types[t].toLowerCase()).join(' atau '),'border'):'')+
 '<h3>Dokumen & tautan</h3>'+evidence(e)+btn('upload:'+e.id,icon('upload')+'Upload dokumen atau tautan','primary'));
}
function upload(id){
 const e=findRow(id),scope=e?.year||year||programFilter;
 const choices=programItems(scope);
 openDrawer('Upload dokumen','<div id="target">'+yearField(scope,false)+'<label>Program / aktivitas<select name="destination">'+
 options([['','Pilih tujuan'],...choices.map(r=>[r.id,pathName(r)])],e?.id||'')+'</select></label></div>'+
 '<div id="forms" '+(e?'':'hidden')+'><p class="crumb">'+esc(e?pathName(e):'')+'</p>'+
 '<form id="fileForm"><h3>'+icon('file')+' Dokumen</h3><label>Pilih berkas<input name="document" type="file" required accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp"></label>'+
 '<small>Maksimum 10 MiB per berkas. PDF, DOCX, XLSX, PPTX, CSV, TXT, JPG, PNG, atau WebP.</small><p>'+saveButton('Upload ke Google Drive')+'</p></form>'+
 '<form id="linkForm"><h3>'+icon('link')+' Tautan dokumen</h3>'+labelInput('Judul tautan','title','',160,'placeholder="Contoh laporan lapangan"')+
 labelInput('Tautan Google Drive atau situs lain','url','',2048,'type="url" required placeholder="https://…"')+
 '<small>Tautan terlihat oleh tim. Akses ke isi dokumen mengikuti izin dari pemiliknya.</small><p>'+saveButton('Simpan tautan')+'</p></form></div>'+
 '<p class="err" role="alert"></p>'+(e?'<h3>Lampiran tercatat</h3>'+evidence(e):'<p>Pilih tahun dan kegiatan untuk melanjutkan.</p>'));
}
function deletion(e){
 const count=rows.filter(r=>{let a=r;while(a.parent){if(a.parent===e.id)return true;a=findRow(a.parent)}return false}).length;
 openDrawer('Hapus '+types[e.type].toLowerCase()+'?','<h3>'+esc(pathName(e))+'</h3><p>Entri ini'+(count?' dan '+count+' turunannya':'')+' akan dipindahkan ke Sampah dan dikeluarkan dari ringkasan, kalender, serta Gantt chart.</p><p>Dokumen di Drive tetap tersimpan. Data, progres, dan tautan bisa dipulihkan melalui Sampah.</p><p class="err" role="alert"></p><div class="actions">'+btn('close','Batal','border')+btn('trashNow:'+e.id,'Pindahkan ke Sampah','primary danger')+'</div>');
}
function csv(){
 const items=programItems(year||programFilter);
 if(page==='logframe'&&!euBook)return notify('Tunggu hingga lembar selesai dimuat.');
 const data=page==='logframe'?euCsv():journalExport(page==='list'?filteredActivities(items):items);
 const lines=data.map(row=>row.map(value=>{
  const v=String(value??'');return '"'+(/^\s*[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
 }).join(',')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF',lines],{type:'text/csv'}));link.download='WAVES-'+(page==='logframe'?euBook[euIndex].name+'-':page==='risks'?'Risiko-':page==='list'?'Aktivitas-':'')+now+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
document.addEventListener('click',ev=>{
 const value=ev.target.closest('[data-action]')?.dataset.action;
 if(!value||!checkSession()||working)return;
 const [action,b,c]=value.split(':'),id=b+':'+c,e=findRow(id);
 switch(action){
  case 'eu':return euAction(...value.split(':').slice(1));
  case 'nav':return navigate(b,'',b==='home'?'':year||'');
  case 'newRisk':return riskEditor();
  case 'editRisk':return riskEditor(state.risks[b]);
  case 'clearQuery':return navigate('risks','',programFilter);
  case 'minute':return minuteEditor(e);
  case 'history':return historyDrawer(e);
  case 'editMinute':{const m=state.minutes[b];return minuteEditor(findRow(m.id),m)}
  case 'askDeleteMinute':return confirmMinuteDeletion(state.minutes[b]);
  case 'deleteMinute':{
   const {id,key,version}=state.minutes[b];
   return commit('deleteMinute',{id,key,version},'Notulensi dihapus.');
  }
  case 'showNotes':case 'showPlan':{
   const scroller=$('.journal-table').parentElement;
   const firstNote=scroller.querySelector('.note-date');
   const sticky=scroller.querySelector('.activity-name');
   scroller.scrollLeft=action==='showPlan'?0:Math.max(0,firstNote.offsetLeft-sticky.offsetWidth);
   return;
  }
  case 'year':return navigate('list',b);
  case 'yearDocs':return navigate('folder','',b);
  case 'logout':return resetLogin('Anda sudah keluar.');
  case 'menu':return document.body.classList.toggle(matchMedia('(max-width:940px)').matches?'open':'compact');
  case 'sync':return sync(true);
  case 'csv':return csv();
  case 'close':return dialog.close();
  case 'scheduleNew':return editor(null,null,b||year||programFilter,c);
  case 'edit':return editor(e);
  case 'child':return editor(null,e);
  case 'upload':return upload(id);
  case 'manualEdit':return manualEditor(b,c);
  case 'manualReset':if(confirm('Kosongkan progres kegiatan ini?'))commit('progress',{id,value:null},'Progres dikosongkan.');return;
  case 'scheduleDetail':return detail(e);
  case 'delete':return deletion(e);
  case 'trashNow':return commit('delete',{id},'Dipindahkan ke Sampah.');
  case 'restore':return commit('restore',{id},'Berhasil dipulihkan.');
  case 'review':return openDrawer('Tinjau data lokal','<p>Catatan ini akan dibagikan dengan seluruh pengguna akun tim. Data yang sudah ada di server tidak ditimpa.</p>'+legacy.map(r=>'<p>'+esc(r.id[0]+' · '+(r.value?.name||catalog[r.id]?.name))+' · '+esc(percent(ManualProgress.assess(r.progress).ratio))+'</p>').join('')+'<p class="err"></p>'+btn('import','Impor ke akun tim','primary'));
  case 'import':return commit('import',{rows:legacy},'Data lokal berhasil dibagikan.');
  case 'day':selected=b;cal=b.slice(0,7);programAgendaView='day';break;
  case 'today':selected=now=jakarta();cal=now.slice(0,7);programAgendaView='day';break;
  case 'prev':case 'next':{
   const m=addMonth(cal,action==='prev'?-1:1);if(m<'1900-01'||m>'2100-12')return;
   cal=m;selected=cal+'-01';programAgendaView='month';break;
  }
  default:return;
 }
 render();
});
dialog.addEventListener('cancel',ev=>{if(working)ev.preventDefault()});
document.addEventListener('change',ev=>{
 if(!checkSession()||working)return;
 const t=ev.target,v=t.value;
 if(t.closest('#target')){
  if(t.name==='year'){
   const dest=$('[name=destination]');
   dest.innerHTML=options([['','Pilih tujuan'],...programItems(v).map(r=>[r.id,pathName(r)])],'');
   $('#forms').hidden=true;dialog.querySelectorAll('.reference, .dialogbody>h3').forEach(el=>el.remove());
  }else if(v)upload(v);else $('#forms').hidden=true;
  return;
 }
 if(t.name==='programFilter')programFilter=v;
 else if(t.name==='programAgenda')programAgenda=v;
 else if(t.name==='programAgendaView')programAgendaView=v;
 else if(t.name==='programMonth'&&ProgramSchedule.validRange(v+'-01',v+'-01')){cal=v;selected=v+'-01';programAgendaView='month'}
 else return;
 render();
});
dialog.addEventListener('input',ev=>{if(ev.target.form?.id==='manualProgressForm')manualPreview(ev.target.form)});
document.addEventListener('submit',async ev=>{
 ev.preventDefault();const form=ev.target;
 if(form.id==='signIn'||!checkSession()||working)return;
 const field=k=>form.elements.namedItem(k).value.trim();
 try{
  if(form.id==='euForm')return euSave(form);
  if(form.id==='search'&&page==='logframe')return navigate('logframe','','',field('q'));
  if(form.id==='search')return navigate(page==='risks'&&!year?'risks':'list','',page==='risks'?programFilter:'',field('q'));
  if(form.id==='minuteForm'||form.id==='riskForm')return saveJournalForm(form,field);
  if(form.id==='plan'){
   const value=Object.fromEntries(['name','code','program','pic','start','end'].map(k=>[k,field(k)]));
   if(!ProgramSchedule.validRange(value.start,value.end))throw Error('Periksa tanggal mulai dan selesai.');
   const id=form.dataset.id||field('year')+':custom-'+crypto.randomUUID().replaceAll('-','');
   return commit('save',{id,create:!form.dataset.id,parent:form.dataset.parent,type:field('type'),value},'Kegiatan tersimpan.');
  }
  if(form.id==='manualProgressForm')return commit('progress',{id:form.dataset.year+':'+form.dataset.key,value:manualValue(form)},'Progres diperbarui.');
  const id=$('[name=destination]').value;
  if(!findRow(id))throw Error('Pilih kegiatan terlebih dahulu.');
  if(form.id==='linkForm'){
   const link=new URL(field('url'));
   if(link.protocol!=='https:'||link.username||link.password)throw Error('Gunakan tautan HTTPS tanpa kredensial.');
   return commit('link',{id,url:link.href,title:field('title')},'Tautan berhasil disimpan.');
  }
  if(form.id==='fileForm'){
   const file=form.elements.namedItem('document').files[0];
   if(!validFile(file))throw Error('Periksa format, nama, dan batas ukuran 10 MiB.');
   const task=epoch,payload=encodeBytes(new Uint8Array(await file.arrayBuffer()));
   if(task!==epoch||!dialog.open||!form.isConnected||id!==$('[name=destination]').value)return;
   return commit('file',{id,filename:file.name,payload},'Dokumen berhasil diunggah.');
  }
 }catch(err){errorMessage(err.message)}
});
