'use strict';
const $=s=>document.querySelector(s), root=$('#root'), dialog=$('#drawer');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const logo='<div class="brand"><span class="brand-mark"><img src="ykda-logo.svg" alt="Logo YKDA" width="52" height="58"></span><span class="brand-text"><strong>WAVES</strong><small>Monitoring</small></span></div>';
const btn=(action,body,cls='',label='')=>'<button type="button" class="'+cls+'" data-action="'+attr(action)+'"'+(label?' aria-label="'+attr(label)+'" title="'+attr(label)+'"':'')+'>'+body+'</button>';
const ico=(action,id,label)=>btn(action,icon(id),'icon',label);
const badge=(s,kind='')=>'<span class="badge '+kind+'">'+esc(s)+'</span>';
const fmt=(s,alt='—')=>esc(s==null||s===''?alt:s);
const meter=x=>'<progress max="1" value="'+(x||0)+'" aria-label="'+tr('Capaian ')+percent(x)+'"></progress>';
const empty=message=>'<div class="empty">'+icon('info',21)+esc(message)+'</div>';
const panel=(title,inside,actions='',cls='')=>'<section class="panel '+cls+'"><div class="panelhead"><h2>'+title+'</h2>'+actions+'</div>'+inside+'</section>';
const entries=o=>Object.entries(o).map(([k,v])=>[k,v]);
const uniqueOpts=a=>unique(a.filter(Boolean)).sort((a,b)=>a.localeCompare(b,uiLang,{numeric:true})).map(v=>[v,v]);
const options=(items,current)=>items.map(([key,label])=>'<option value="'+attr(key)+'"'+(String(key)===String(current)?' selected':'')+'>'+esc(label)+'</option>').join('');
const choose=(name,items,current,label)=>'<select aria-label="'+attr(label)+'" name="'+name+'">'+options(items,current)+'</select>';
function table(headers,body,cls=''){
 return '<div class="tablewrap"><table class="'+cls+'"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function openDrawer(title,body){
 dialog.innerHTML='<div class="dialoghead"><h2 id="dialogtitle">'+esc(title)+'</h2>'+ico('close','close',tr('Tutup'))+'</div><div class="dialogbody">'+body+'</div>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
let tags,types;
function setMenuLabels(){
 tags={home:tr('Ringkasan'),list:tr('Aktivitas'),training:'Training Achievement',logframe:'Logframe EU',risks:riskTitle,calendar:tr('Kalender'),gantt:'Gantt chart',chart:tr('Capaian'),folder:tr('Dokumen'),trash:tr('Sampah')};
 types={program:'Program',subprogram:tr('Subprogram'),activity:L('Aktivitas','Activity'),subactivity:tr('Subaktivitas')};
}
setMenuLabels();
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
 if(!endpoint)throw Error(tr('Alamat layanan tidak tersedia.'));
 let result;
 try{
  const response=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'follow',
   headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,action,token}),signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw Error();
  result=await response.json();
 }catch{throw Error(action==='login'?tr('Koneksi ke layanan login gagal. Silakan coba lagi.'):tr('Respons server belum diterima. Sinkronkan data sebelum mencoba lagi.'))}
 if(!result?.ok)throw Object.assign(Error(serverMessage(result.message)||tr('Layanan tidak dapat memproses permintaan.')),{code:result.code});
 return result;
}
function resetLogin(message=''){
 const old=session;
 epoch++;session='';expires=0;working=syncing=false;clearTimeout(timer);
 if(dialog.open)dialog.close();
 dialog.innerHTML=root.innerHTML='';root.hidden=true;$('#welcome').hidden=false;
 euClear();state=catalog=null;historyById.clear();rows=[];legacy=[];page='home';year=query=programFilter='';now=jakarta();cal=now.slice(0,7);selected=now;
 programAgenda='span';programAgendaView='month';document.body.className='';document.title=tr('Masuk · WAVES YKDA');
 $('#signIn').reset();$('#password').type='password';eye();$('#feedback').textContent=message;$('#toast').textContent='';
 if(old)rpc('logout',{},old).catch(()=>{});
}
function checkSession(){
 if(session&&Date.now()>=expires)resetLogin(tr('Sesi telah berakhir. Silakan masuk kembali.'));
 return !!session;
}
function eye(){
 const hidden=$('#password').type==='password';
 $('#see').innerHTML=icon(hidden?'eye':'hidden');
 $('#see').setAttribute('aria-pressed',String(!hidden));$('#see').setAttribute('aria-label',hidden?tr('Tampilkan kata sandi'):tr('Sembunyikan kata sandi'));
}
updateLoginLabels();
$('#person').innerHTML=icon('user');$('#lock').innerHTML=icon('lock');eye();
$('#see').onclick=()=>{$('#password').type=$('#password').type==='password'?'text':'password';eye()};
$('#signIn').onsubmit=async event=>{
 event.preventDefault();if(working||session)return;
 const task=++epoch;
 working=true;$('#feedback').textContent='';$('#enter').disabled=true;$('#enter').textContent=tr('Memeriksa akun…');
 try{
  const reply=await rpc('login',{username:$('#username').value.trim(),proof:await loginProof($('#password').value)});
  if(task!==epoch)return;
  if(!reply.token||!reply.catalog||!reply.state||!Number.isFinite(reply.expires))throw Error(tr('Respons login tidak lengkap.'));
  session=reply.token;expires=reply.expires;catalog=reply.catalog;
  $('#signIn').reset();$('#password').type='password';eye();$('#welcome').hidden=true;root.hidden=false;
  applyState(reply.state);timer=setTimeout(()=>resetLogin(tr('Sesi telah berakhir. Silakan masuk kembali.')),Math.max(0,expires-Date.now()));
  const params=new URLSearchParams(location.search);
  if(params.get('open')==='logframe')navigate('logframe');
  if(params.get('open')==='upload'){upload(params.get('activity'));history.replaceState(null,'',location.pathname)}
 }catch(error){if(task===epoch){resetLogin(error.message);$('#username').focus()}}
 finally{working=false;$('#enter').disabled=false;$('#enter').innerHTML=L('Masuk','Sign in')+' <span aria-hidden="true">→</span>'}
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
  if(explicit)notify(tr('Data sudah sinkron.'));
 }catch(error){if(task===epoch){if(error.code==='AUTH')resetLogin(error.message);else notify(error.message)}}
 finally{if(task===epoch)syncing=false}
}
async function commit(action,body,success){
 if(!checkSession()||working)return;
 working=true;
 const task=epoch,formButtons=[...dialog.querySelectorAll(action==='logframe'?'button,textarea,input,select':(action==='trainingFile'||action==='saveTraining')?'button,input:not(:disabled),select:not(:disabled)':'button')];
 formButtons.forEach(el=>el.disabled=true);
 const msg=dialog.querySelector('.err');
 if(msg)msg.textContent=body.payload?tr('Mengunggah berkas…'):tr('Menyimpan…');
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
  if(action==='saveTraining'){
   query='';
   if(programFilter)programFilter=body.value.year;
  }
  applyState(reply.state);notify(success);
  if(action==='saveMinute'||action==='deleteMinute')historyDrawer(findRow(body.id));
  if(action==='trainingFile')trainingFiles(state.trainings[body.key]);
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
function overview(items,scope=''){
 const s=summary(items),docs=items.flatMap(e=>records(e.id));
 // Keep this scope independent of the calendar and of the training table's search.
 const trainings=trainingList(scope,''),stats=trainingStats(trainings);
 return '<div class="metrics">'+metric(tr('Progres aktivitas'),percent(s.mean),s.reported+tr(' dari ')+s.count+tr(' terisi'),'nav:chart')+
 metric(tr('Target tercapai'),s.reached,s.missing+tr(' belum diisi'),'nav:list')+
 metric(tr('Agenda terjadwal'),items.filter(e=>e.start).length,items.length+tr(' entri program'),'nav:calendar')+
 metric(tr('Dokumen & tautan'),docs.length+stats.documents,docs.filter(e=>e.kind==='link').length+tr(' tautan'),'nav:folder')+'</div>'+
 trainingOverview(trainings,stats,scope);
}
const rule=()=>'<p class="desc">'+tr('Rata-rata memakai progres aktivitas yang sudah diisi, dengan batas 100% per aktivitas. Progres program dan subaktivitas ditampilkan terpisah agar tidak terhitung ganda.')+' '+
 L('Kolom Training Achievement menampilkan rata-rata per baris, termasuk capaian di atas 100%.','Training Achievement averages the reported rows, including results above 100%.')+'</p>';
function byYear(){
 const headings=[tr('Tahun program'),tr('Aktivitas'),tr('Sudah diisi'),tr('Tercapai'),L('Rata-rata aktivitas','Activity average'),'Training Achievement (%)'];
 return panel(tr('Capaian per tahun'),rule()+table(headings,years.map(y=>{
  const s=summary(programItems(y));
  const cells=[btn('year:'+y,tr('Tahun ')+y,'text'),s.count,s.reported,s.reached,meter(s.mean)+' '+esc(percent(s.mean)),trainingYearResult(y)];
  return '<tr>'+cells.map((cell,i)=>'<td data-label="'+attr(headings[i])+'">'+cell+'</td>').join('')+'</tr>';
 }).join(''),'ta-years'));
}
function programRowActions(e){
 const action=(verb,symbol,label)=>btn(verb+':'+e.id,icon(symbol,18),'schedule-action schedule-action--'+symbol,label);
 return '<div class="schedule-actions" role="group" aria-label="'+esc(tr('Tindakan untuk ')+e.name)+'">'+
  action('upload','upload',tr('Upload dokumen atau tautan'))+action('edit','edit','Edit '+types[e.type].toLowerCase())+
  (children[e.type].length?action('child','add',tr('Tambah ')+children[e.type].map(k=>types[k].toLowerCase()).join(tr(' atau '))):'')+
  action('delete','trash',tr('Hapus ')+types[e.type].toLowerCase())+'</div>';
}
const pathName=e=>[tr('Tahun ')+e.year,...e.trail,e.name].join(' / ');
const period=e=>e.start?dateText(e.start)+(e.end===e.start?'':' – '+dateText(e.end)):tr('Belum dijadwalkan');
function programRows(items,showYear=false,emptyMessage=tr('Belum ada aktivitas. Gunakan tombol tambah untuk memulai.'),journal=false){
 if(!items.length)return empty(emptyMessage);
 const extra=journal?[tr('Rapat terakhir'),...minuteFields.map(([,label])=>label)]:[];
 const tools=journal?'<div class="journal-guide"><span>'+tr('Kolom rapat menampilkan catatan terbaru. Pilih Riwayat untuk membuka seluruh notulensi.')+'</span><div>'+btn('showPlan',icon('left',14)+tr('Rencana'),'minor')+btn('showNotes',tr('Kolom rapat')+icon('right',14),'minor')+'</div></div>':'';
 return tools+table([...(showYear?[tr('Tahun')]:[]),tr('Program / aktivitas'),tr('Jadwal'),'PIC',tr('Progres'),tr('Tindakan'),...extra],items.map(e=>{
  const n=records(e.id).length;
  const meta=[types[e.type],e.code,e.program||(e.outcome?'Outcome '+e.outcome:'')].filter(Boolean).join(' · ');
  return '<tr>'+(showYear?'<td><span class="schedule-year y'+e.year+'">'+tr('Tahun ')+e.year+'</span></td>':'')+
   '<td class="activity-name"><div class="level l'+e.depth+'"><small class="schedule-meta">'+esc(meta)+'</small>'+
   (showYear&&e.parent?'<small class="schedule-meta">'+esc(e.trail.join(' / '))+'</small>':'')+
   btn('scheduleDetail:'+e.id,esc(e.name),'schedule-title')+(n?btn('scheduleDetail:'+e.id,icon('folder',14)+n+tr(' lampiran'),'ref-link'):'')+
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
 }).join('')||'<p class="desc">'+tr('Belum ada lampiran yang dicatat melalui portal.')+'</p>';
}
function documents(items){
 const list=items.filter(e=>records(e.id).length);
 return panel(tr('Riwayat dokumen & tautan'),list.length?list.map(e=>'<div class="pad records">'+btn('scheduleDetail:'+e.id,esc(pathName(e)),'schedule-title')+evidence(e)+'</div>').join(''):empty(tr('Belum ada dokumen atau tautan yang dicatat melalui portal.')),'<div class="actions wrap">'+scopeControl(programFilter)+btn('upload',icon('upload')+tr('Upload dokumen'),'primary')+'</div>')+
 trainingDocuments()+panel(tr('Tujuan upload'),programRows(items,true));
}
function trashPage(){
 const deleted=Object.entries(state.items).filter(([k,r])=>r.deleted&&r.trashRoot===k);
 return panel(tr('Program dan aktivitas yang dihapus'),deleted.length?deleted.map(([id,e])=>'<div class="pad records"><b>'+esc(tr('Tahun ')+e.year+' · '+e.name)+'</b><p>'+esc(types[e.type])+' · '+(Object.values(state.items).filter(r=>r.deleted===e.deleted).length-1)+tr(' turunan')+'</p>'+
 (e.parent&&!findRow(e.parent)?'<small>'+tr('Pulihkan induknya terlebih dahulu.')+'</small>':btn('restore:'+id,tr('Pulihkan'),'border'))+'</div>').join(''):empty(tr('Sampah kosong.')));
}
function filteredActivities(items){
 const target=query.toLocaleLowerCase(locale());
 return items.filter(e=>[pathName(e),e.activityTitle,e.code,e.pic,e.program,...records(e.id).map(r=>r.name),
 ...notesFor(e.id).flatMap(m=>[m.date,oldProgress(m),...minuteFields.map(([key])=>meetingValue(m,key))])].join(' ').toLocaleLowerCase(locale()).includes(target));
}
function content(){
 const items=programItems(year||programFilter);
 if(year)return overview(items,year)+panel(tr('Rencana Tahun ')+year,programRows(items,false,undefined,true),'<div class="actions wrap">'+btn('scheduleNew:'+year,icon('add')+tr('Tambah program / aktivitas'),'primary')+btn('yearDocs:'+year,icon('folder')+tr('Dokumen'),'border')+'</div>')+programCalendar(year);
 if(page==='home')return (legacy.length?panel(tr('Data dari versi sebelumnya'),'<p class="desc">'+tr('Ada ')+legacy.length+tr(' catatan lokal yang belum dibagikan. Periksa dahulu sebelum mengimpornya ke akun tim.')+'</p>',btn('review',tr('Tinjau data'),'border')):'')+overview(rows)+byYear()+programCalendar(programFilter);
 if(page==='gantt')return programGantt(programFilter);
 if(page==='calendar')return programCalendar(programFilter);
 if(page==='folder')return documents(items);
 if(page==='trash')return trashPage();
 if(page==='logframe')return euPage();
 if(page==='risks')return riskPage();
 if(page==='training')return trainingPage();
 const visible=filteredActivities(items);
 return (page==='chart'?byYear():'')+panel(page==='chart'?tr('Progres per kegiatan'):query?tr('Hasil pencarian · ')+esc(query):tr('Program dan aktivitas'),programRows(visible,true,tr('Tidak ada kegiatan yang sesuai.'),page==='list'),'<div class="actions wrap">'+scopeControl(programFilter)+btn('scheduleNew',icon('add')+tr('Tambah'),'primary')+'</div>');
}
function render(){
 const breakdown=$('#trainingBreakdown');
 const keepTraining=breakdown?.open&&breakdown.dataset.scope===year;
 const oldGrid=page==='logframe'?$('#euGrid'):null;
 const keepGrid=oldGrid?.dataset?.index===String(euIndex)&&oldGrid.dataset.search===query;
 const heading=year?tr('Tahun ')+year:tags[page];
 document.title=heading+' · WAVES YKDA';
 root.innerHTML='<aside>'+logo+'<div class="navlabel">'+tr('MENU UTAMA')+'</div><nav>'+
 Object.entries(tags).filter(([k])=>k!=='trash').map(([k,title])=>btn('nav:'+k,icon(k)+esc(title),page===k&&!year?'active':'')).join('')+
 btn('upload',icon('upload')+tr('Upload dokumen'))+'</nav><div class="divider"></div><div class="navlabel">'+tr('TAHUN PROGRAM')+'</div><nav>'+
 years.map(y=>btn('year:'+y,icon('folder')+tr('Tahun ')+y+'<span class="tail">'+icon('right',16)+'</span>',year===y?'active':'')).join('')+
 '</nav><div class="sidebottom">'+btn('nav:trash',icon('trash')+tr('Sampah'),!year&&page==='trash'?'active':'')+'</div></aside><div data-action="menu" class="shade"></div>'+
 '<div class="workspace"><header>'+ico('menu','menu',tr('Buka atau tutup navigasi'))+
 '<form id="search" role="search">'+icon('search')+'<input name="q" maxlength="150" autocomplete="off" aria-label="'+tr('Cari data')+'" placeholder="'+(page==='training'?L('Cari pelatihan, kode, dokumen…','Search training, code, documents…'):page==='logframe'?tr('Cari di lembar aktif…'):page==='risks'&&!year?tr('Cari risiko, kategori, PIC…'):tr('Cari kegiatan, notulensi, PIC…'))+'" value="'+attr(query)+'"></form>'+
 '<div class="tools"><span class="today">'+icon('calendar',18)+dateText(now)+'</span>'+ico('sync','sync',tr('Sinkronkan data'))+
 '<div class="vline"></div><span class="acc"><strong>WAVES</strong><small>'+tr('Akun tim')+'</small></span>'+languagePicker()+btn('logout',icon('exit',17)+'<span class="logout-name">'+L('Keluar','Log out')+'</span>','border',L('Keluar','Log out'))+'</div></header>'+
 '<main id="main"><div class="intro"><h1>'+esc(heading)+'</h1>'+btn('csv',icon('download',16)+tr('Ekspor CSV'),'border')+'</div>'+content()+'</main></div>';
 if(keepTraining&&$('#trainingBreakdown'))$('#trainingBreakdown').open=true;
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
const yearField=(y,locked)=>'<label>'+tr('Tahun program')+'<select name="year" '+(locked?'disabled':'required')+'>'+options([['',tr('Pilih tahun')],...years.map(x=>[x,tr('Tahun ')+x])],y)+'</select></label>';
function editor(e,parent,y,date=''){
 const base=e?findRow(e.parent):parent;
 const valid=e?[e.type]:children[base?.type||'root'];
 const title=(e?'Edit ':tr('Tambah '))+valid.map(t=>types[t].toLowerCase()).join(tr(' atau '));
 const fixed=!!e&&!e.custom;
 openDrawer(title,'<form id="plan" data-id="'+attr(e?.id||'')+'" data-parent="'+attr(base?.id||'')+'">'+
 (base?'<p class="crumb">'+esc(pathName(base))+'</p>':'')+
 yearField(e?.year||base?.year||y,!!(e||base||year))+
 '<label>'+tr('Jenis')+'<select name="type" '+(valid.length===1?'disabled':'')+'>'+options(valid.map(t=>[t,types[t]]),valid[0])+'</select></label>'+
 labelInput(tr('Nama kegiatan'),'name',e?.name,240,fixed?'readonly':'required')+labelInput(tr('Kode kegiatan'),'code',e?.code,80,fixed?'readonly':'')+
 labelInput(tr('Kelompok program'),'program',e?.program||base?.program||'')+labelInput(tr('Penanggung jawab (PIC)'),'pic',e?.pic,120)+
 '<div class="date-pair">'+labelInput(tr('Mulai'),'start',e?.start||date,10,'type="date" min="1900-01-01" max="2100-12-31"')+
 labelInput(tr('Selesai'),'end',e?.end||date,10,'type="date" min="1900-01-01" max="2100-12-31"')+'</div>'+
 '<small>'+tr('Isi kedua tanggal agar kegiatan tampil di kalender dan Gantt chart.')+'</small><p class="err" role="alert"></p><div class="actions">'+saveButton(tr('Simpan'))+btn('close',tr('Batal'),'border')+'</div></form>');
}
function detail(e,message=''){
 const kids=rows.filter(x=>x.parent===e.id);
 openDrawer(types[e.type],(message?'<p class="success">'+icon('check')+esc(message)+'</p>':'')+'<p class="crumb">'+esc([tr('Tahun ')+e.year,...e.trail].join(' / '))+'</p><h3>'+esc(programTitle(e.year,e))+'</h3>'+
 '<p>'+esc([e.code,e.program,e.note].filter(Boolean).join(' · '))+'</p><p>'+esc(period(e))+' · PIC '+fmt(e.pic)+'</p>'+programRowActions(e)+manualCard(e.year,e)+minutesPanel(e)+
 (children[e.type].length?'<h3>'+tr('Kegiatan turunan (')+kids.length+')</h3>'+kids.map(k=>'<p>'+btn('scheduleDetail:'+k.id,esc(k.name),'text')+' · '+esc(programProgress(k.year,k).label)+'</p>').join('')+btn('child:'+e.id,icon('add',16)+tr('Tambah ')+children[e.type].map(t=>types[t].toLowerCase()).join(tr(' atau ')),'border'):'')+
 '<h3>'+tr('Dokumen & tautan')+'</h3>'+evidence(e)+btn('upload:'+e.id,icon('upload')+tr('Upload dokumen atau tautan'),'primary'));
}
function upload(id){
 const e=findRow(id),scope=e?.year||year||programFilter;
 const choices=programItems(scope);
 openDrawer(tr('Upload dokumen'),'<div id="target">'+yearField(scope,false)+'<label>'+tr('Program / aktivitas')+'<select name="destination">'+
 options([['',tr('Pilih tujuan')],...choices.map(r=>[r.id,pathName(r)])],e?.id||'')+'</select></label></div>'+
 '<div id="forms" '+(e?'':'hidden')+'><p class="crumb">'+esc(e?pathName(e):'')+'</p>'+
 '<form id="fileForm"><h3>'+icon('file')+tr(' Dokumen')+'</h3><label>'+tr('Pilih berkas')+'<input name="document" type="file" required accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp"></label>'+
 '<small>'+tr('Maksimum 10 MiB per berkas. PDF, DOCX, XLSX, PPTX, CSV, TXT, JPG, PNG, atau WebP.')+'</small><p>'+saveButton(tr('Upload ke Google Drive'))+'</p></form>'+
 '<form id="linkForm"><h3>'+icon('link')+tr(' Tautan dokumen')+'</h3>'+labelInput(tr('Judul tautan'),'title','',160,'placeholder="'+tr('Contoh laporan lapangan')+'"')+
 labelInput(tr('Tautan Google Drive atau situs lain'),'url','',2048,'type="url" required placeholder="https://…"')+
 '<small>'+tr('Tautan terlihat oleh tim. Akses ke isi dokumen mengikuti izin dari pemiliknya.')+'</small><p>'+saveButton(tr('Simpan tautan'))+'</p></form></div>'+
 '<p class="err" role="alert"></p>'+(e?'<h3>'+tr('Lampiran tercatat')+'</h3>'+evidence(e):'<p>'+tr('Pilih tahun dan kegiatan untuk melanjutkan.')+'</p>'));
}
function deletion(e){
 const count=rows.filter(r=>{let a=r;while(a.parent){if(a.parent===e.id)return true;a=findRow(a.parent)}return false}).length;
 openDrawer(tr('Hapus ')+types[e.type].toLowerCase()+'?','<h3>'+esc(pathName(e))+'</h3><p>'+tr('Entri ini')+(count?tr(' dan ')+count+tr(' turunannya'):'')+tr(' akan dipindahkan ke Sampah dan dikeluarkan dari ringkasan, kalender, serta Gantt chart.')+'</p><p>'+tr('Dokumen di Drive tetap tersimpan. Data, progres, dan tautan bisa dipulihkan melalui Sampah.')+'</p><p class="err" role="alert"></p><div class="actions">'+btn('close',tr('Batal'),'border')+btn('trashNow:'+e.id,tr('Pindahkan ke Sampah'),'primary danger')+'</div>');
}
function csv(){
 const items=programItems(year||programFilter);
 if(page==='logframe'&&!euBook)return notify(tr('Tunggu hingga lembar selesai dimuat.'));
 const data=page==='training'?trainingExport():page==='logframe'?euCsv():journalExport(page==='list'?filteredActivities(items):items);
 const lines=data.map(row=>row.map(value=>{
  const v=String(value??'');return '"'+(/^\s*[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
 }).join(',')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF',lines],{type:'text/csv'}));link.download='WAVES-'+(page==='training'?'Training-Achievement-':page==='logframe'?euBook[euIndex].name+'-':page==='risks'?tr('Risiko-'):page==='list'?tr('Aktivitas-'):'')+now+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
document.addEventListener('click',ev=>{
 const value=ev.target.closest('[data-action]')?.dataset.action;
 if(!value||working)return;
 if(value.startsWith('lang:'))return switchLanguage(value.slice(5));
 if(!checkSession())return;
 const [action,b,c]=value.split(':'),id=b+':'+c,e=findRow(id);
 switch(action){
  case 'eu':return euAction(...value.split(':').slice(1));
  case 'nav':return navigate(b,'',b==='home'?'':year||'');
  case 'newTraining':return trainingForm();
  case 'trainingScope':return navigate('training','',b||'');
  case 'editTraining':return trainingForm(state.trainings[b]);
  case 'trainingFiles':return trainingFiles(state.trainings[b]);
  case 'trainingReset':return navigate('training','',programFilter);
  case 'newRisk':return riskEditor();
  case 'editRisk':return riskEditor(state.risks[b]);
  case 'clearQuery':return navigate('risks','',programFilter);
  case 'minute':return minuteEditor(e);
  case 'history':return historyDrawer(e);
  case 'editMinute':{const m=state.minutes[b];return minuteEditor(findRow(m.id),m)}
  case 'askDeleteMinute':return confirmMinuteDeletion(state.minutes[b]);
  case 'deleteMinute':{
   const {id,key,version}=state.minutes[b];
   return commit('deleteMinute',{id,key,version},tr('Notulensi dihapus.'));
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
  case 'logout':return resetLogin(tr('Anda sudah keluar.'));
  case 'menu':return document.body.classList.toggle(matchMedia('(max-width:940px)').matches?'open':'compact');
  case 'sync':return sync(true);
  case 'csv':return csv();
  case 'close':return dialog.close();
  case 'scheduleNew':return editor(null,null,b||year||programFilter,c);
  case 'edit':return editor(e);
  case 'child':return editor(null,e);
  case 'upload':return upload(id);
  case 'manualEdit':return manualEditor(b,c);
  case 'manualReset':if(confirm(tr('Kosongkan progres kegiatan ini?')))commit('progress',{id,value:null},tr('Progres dikosongkan.'));return;
  case 'scheduleDetail':return detail(e);
  case 'delete':return deletion(e);
  case 'trashNow':return commit('delete',{id},tr('Dipindahkan ke Sampah.'));
  case 'restore':return commit('restore',{id},tr('Berhasil dipulihkan.'));
  case 'review':return openDrawer(tr('Tinjau data lokal'),'<p>'+tr('Catatan ini akan dibagikan dengan seluruh pengguna akun tim. Data yang sudah ada di server tidak ditimpa.')+'</p>'+legacy.map(r=>'<p>'+esc(r.id[0]+' · '+(r.value?.name||catalog[r.id]?.name))+' · '+esc(percent(ManualProgress.assess(r.progress).ratio))+'</p>').join('')+'<p class="err"></p>'+btn('import',tr('Impor ke akun tim'),'primary'));
  case 'import':return commit('import',{rows:legacy},tr('Data lokal berhasil dibagikan.'));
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
 if(t.name==='prefill'&&t.form?.id==='trainingForm')return trainingPrefill(t.form,v);
 if(t.closest('#target')){
  if(t.name==='year'){
   const dest=$('[name=destination]');
   dest.innerHTML=options([['',tr('Pilih tujuan')],...programItems(v).map(r=>[r.id,pathName(r)])],'');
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
dialog.addEventListener('input',ev=>{
 if(ev.target.form?.id==='manualProgressForm')manualPreview(ev.target.form);
 if(ev.target.form?.id==='trainingForm')trainingPreview(ev.target.form);
});
document.addEventListener('submit',async ev=>{
 ev.preventDefault();const form=ev.target;
 if(form.id==='signIn'||!checkSession()||working)return;
 const field=k=>form.elements.namedItem(k).value.trim();
 try{
  if(form.id==='trainingForm'||form.id==='trainingUpload')return await submitTraining(form,field);
  if(form.id==='search'&&page==='training')return navigate('training','',programFilter,field('q'));
  if(form.id==='euForm')return euSave(form);
  if(form.id==='search'&&page==='logframe')return navigate('logframe','','',field('q'));
  if(form.id==='search')return navigate(page==='risks'&&!year?'risks':'list','',page==='risks'?programFilter:'',field('q'));
  if(form.id==='minuteForm'||form.id==='riskForm')return saveJournalForm(form,field);
  if(form.id==='plan'){
   const value=Object.fromEntries(['name','code','program','pic','start','end'].map(k=>[k,field(k)]));
   if(!ProgramSchedule.validRange(value.start,value.end))throw Error(tr('Periksa tanggal mulai dan selesai.'));
   const id=form.dataset.id||field('year')+':custom-'+crypto.randomUUID().replaceAll('-','');
   return commit('save',{id,create:!form.dataset.id,parent:form.dataset.parent,type:field('type'),value},tr('Kegiatan tersimpan.'));
  }
  if(form.id==='manualProgressForm')return commit('progress',{id:form.dataset.year+':'+form.dataset.key,value:manualValue(form)},tr('Progres diperbarui.'));
  const id=$('[name=destination]').value;
  if(!findRow(id))throw Error(tr('Pilih kegiatan terlebih dahulu.'));
  if(form.id==='linkForm'){
   const link=new URL(field('url'));
   if(link.protocol!=='https:'||link.username||link.password)throw Error(tr('Gunakan tautan HTTPS tanpa kredensial.'));
   return commit('link',{id,url:link.href,title:field('title')},tr('Tautan berhasil disimpan.'));
  }
  if(form.id==='fileForm'){
   const file=form.elements.namedItem('document').files[0];
   if(!validFile(file))throw Error(tr('Periksa format, nama, dan batas ukuran 10 MiB.'));
   const task=epoch,payload=encodeBytes(new Uint8Array(await file.arrayBuffer()));
   if(task!==epoch||!dialog.open||!form.isConnected||id!==$('[name=destination]').value)return;
   return commit('file',{id,filename:file.name,payload},tr('Dokumen berhasil diunggah.'));
  }
 }catch(err){errorMessage(err.message)}
});
