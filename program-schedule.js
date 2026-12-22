'use strict';
// One identity (year + activity key) connects schedule and existing manual progress.
const ProgramSchedule=(()=>{
 const years=['1','2','3','4'],PREFIX='waves.dashboard.program-schedule.v1';
 const isCustom=key=>/^custom-[a-f0-9]{32}$/.test(key);
 function combine(planEntries,schedules,y){
  const byKey=new Map((planEntries||[]).filter(e=>ManualProgress.eligible(y,e)).map(e=>[e.key,{...e,custom:false}]));
  for(const [id,record] of Object.entries(schedules||{})){
   if(!id.startsWith(y+':')||!record?.value)continue;
   const key=id.slice(2),old=byKey.get(key);
   if(old)byKey.set(key,{...old,schedule:record});
   else if(isCustom(key))byKey.set(key,{key,name:record.value.name,code:record.value.code,custom:true,schedule:record});
  }
  return [...byKey.values()];
 }
 const minDate='1900-01-01',maxDate='2100-12-31';
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=minDate&&d<=maxDate&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const validRange=(start,end)=>start===''&&end===''||validDate(start)&&validDate(end)&&start<=end;
 const onDay=(items,day,mode='span')=>items.filter(e=>{
  const {start,end}=e.schedule?.value||{};
  return start&&end&&(mode==='start'?day===start:mode==='end'?day===end:day>=start&&day<=end);
 });
 // Half-open calendar month; an activity crossing a month boundary is included only once.
 const onMonth=(items,first,next,mode='span')=>items.filter(e=>{
  const {start,end}=e.schedule?.value||{};
  return validDate(start)&&validDate(end)&&(mode==='start'?start>=first&&start<next:mode==='end'?end>=first&&end<next:start<next&&end>=first);
 });
 const bySchedule=(a,b)=>(a.schedule?.value?.start||'z').localeCompare(b.schedule?.value?.start||'z')||(a.schedule?.value?.end||'z').localeCompare(b.schedule?.value?.end||'z')||a.year?.localeCompare(b.year)||a.name.localeCompare(b.name,'id');
 function localRecords(storage){
  const raw=storage.getItem(PREFIX);
  if(raw===null)return {};
  const records=JSON.parse(raw);
  if(!records||typeof records!=='object'||Array.isArray(records))throw Error('Data jadwal lokal tidak dapat dibaca.');
  for(const [id,record] of Object.entries(records)){
   if(!/^[1-4]:[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(id)||!record?.value||!Number.isInteger(record.revision)||record.revision<1)throw Error('Data jadwal lokal tidak valid.');
  }
  return records;
 }
 function saveLocal(storage,y,key,value,expected){
  const records=localRecords(storage),id=y+':'+key,current=records[id];
  if((current?.revision||0)!==expected)throw Error('Jadwal sudah berubah. Tutup editor dan buka kembali.');
  const record={value,revision:expected+1,updatedAt:new Date().toISOString()};
  records[id]=record;
  storage.setItem(PREFIX,JSON.stringify(records));
  return record;
 }
 return {years,combine,onDay,onMonth,bySchedule,validRange,isCustom,minDate,maxDate,PREFIX,localRecords,saveLocal};
})();
let programFilter='',programAgenda='span',programAgendaView='month',programSaving=false;
function programEntries(y){
 let schedules=data.manualProgress?.schedules;
 if(data.mode==='demo'){
  try{schedules=ProgramSchedule.localRecords(localStorage)}catch{notify('Jadwal lokal tidak dapat dibaca. Periksa penyimpanan browser.');schedules={};}
 }
 return ProgramSchedule.combine(data.programDocuments?.[y]?.entries,schedules,y);
}
function programItems(scope=''){
 return (scope?[scope]:ProgramSchedule.years).flatMap(y=>programEntries(y).map(e=>({...e,year:y})));
}
function programTitle(y,e){
 return e.custom?e.name:yearTwoActivity(y,e)?.activityTitle||e.name;
}
function programGroup(e){
 return e.schedule?.value?.program||(e.outcome?'Outcome '+e.outcome:'Belum dikelompokkan');
}
function programProgress(y,e){
 const r=manualRecord(y,e);
 if(r.error||!manualConfig().enabled)return {ratio:null,label:'—',status:'Belum tersedia'};
 const a=ManualProgress.assess(r.value);
 return {ratio:a.ratio,label:a.ratio===null?'—':ManualProgress.formatRatio(a.ratio*100),status:a.label};
}
// Keep the registered Drive destination and the schedule identity separate from editable names.
function programUploadAction(y,e){
 if(e.custom)return '';
 if(data.mode==='demo'&&['1','2'].includes(String(y))&&e.reference==='user-list'&&e.state==='demo')return 'upload:'+y+':'+e.key;
 if(data.mode==='drive'&&e.state==='ready'&&e.folder&&data.upload?.enabled)return 'programOpen:'+y+':'+e.key;
 return '';
}
function programActionIcon(action,symbol,label,variant,reason=''){
 const cls='schedule-action schedule-action--'+variant;
 if(action)return btn(action,icon(symbol,19),cls,label);
 const description=label+' — '+reason;
 return '<span class="schedule-disabled" title="'+attr(description)+'"><button type="button" class="'+cls+'" disabled aria-label="'+attr(description)+'">'+icon(symbol,19)+'</button></span>';
}
function programRowActions(y,e){
 const canEdit=manualConfig().canEdit,id=y+':'+e.key;
 return '<div class="schedule-actions" role="group" aria-label="'+attr('Tindakan untuk '+programTitle(y,e))+'">'+
 programActionIcon(programUploadAction(y,e),'upload','Upload dokumen','upload','Folder aktivitas belum terhubung atau upload belum tersedia')+
 programActionIcon(canEdit?'scheduleEdit:'+id:'','edit','Edit program','edit','Akses hanya baca')+
 programActionIcon(canEdit?'scheduleRelated:'+id:'','add','Tambah aktivitas','add','Akses hanya baca')+
 '</div>';
}
function scheduleRelated(y,key){
 const e=programEntries(y).find(x=>x.key===key);
 if(!e)return notify('Aktivitas tidak ditemukan.');
 // Inherit the selected group only; no dates, PIC, progress or document destination are copied.
 const group=e.schedule?.value?.program||(e.outcome?'Outcome '+e.outcome:'');
 return scheduleEditor(y,'','',group);
}
function programProgressCell(y,e){
 const p=programProgress(y,e);
 return '<div class="schedule-progress"><b>'+esc(p.label)+'</b>'+(p.ratio===null?'<span class="manual-empty-track"></span>':'<progress max="1" value="'+Math.min(1,p.ratio)+'" aria-label="Progres '+esc(p.label)+'"></progress>')+'<small>'+esc(p.status)+'</small>'+(manualConfig().canEdit?btn('manualEdit:'+y+':'+e.key,'Isi progres','schedule-progress-edit','Isi progres '+programTitle(y,e)):'')+'</div>';
}
function programRows(items,showYear=false,emptyMessage='Belum ada aktivitas terdaftar.'){
 if(!items.length)return empty(emptyMessage);
 return table([...(showYear?['Tahun']:[]),'Program / aktivitas','Jadwal','PIC','Progres','Tindakan'],items.map(e=>{
  const s=e.schedule?.value||{},y=e.year;
  const view=btn('scheduleDetail:'+y+':'+e.key,esc(programTitle(y,e)),'schedule-title');
  const period=s.start?dateText(s.start)+' – '+dateText(s.end):'Belum dijadwalkan';
  return '<tr>'+(showYear?'<td><span class="schedule-year y'+y+'">Tahun '+y+'</span></td>':'')+'<td>'+view+'<small class="schedule-meta">'+esc([e.code,programGroup(e)].filter(Boolean).join(' · '))+'</small></td><td>'+esc(period)+'</td><td>'+fmt(s.pic)+'</td><td>'+programProgressCell(y,e)+'</td><td>'+programRowActions(y,e)+'</td></tr>';
 }).join(''),'schedule-table');
}
function programYearPage(){
 const items=programItems(year),scheduled=items.filter(e=>e.schedule?.value?.start),cfg=manualConfig(),range=data.mode==='demo'?null:data.years?.[year]||tempYears[year];
 return panel('Rencana Tahun '+year,'<div class="pad"><p>'+items.length+' aktivitas · '+scheduled.length+' terjadwal · '+(items.length-scheduled.length)+' belum dijadwalkan'+(range?' · '+dateText(range[0])+' – '+dateText(range[1]):'')+'</p>'+(!cfg.enabled?'<p>Penyimpanan bersama belum aktif. Admin perlu mengaktifkan database progres privat.</p>':!cfg.canEdit?'<p>Akses hanya baca.</p>':'')+'</div>'+manualYearSummary(year,items)+programRows([...items].sort(ProgramSchedule.bySchedule)),'<div class="actions wrap">'+(cfg.canEdit?btn('scheduleNew:'+year,icon('add',17)+'Tambah program / aktivitas','primary'):'')+btn('yearDocs:'+year,icon('folder',16)+'Dokumen','border')+'</div>')+programCalendar(year);
}
function scopeControl(scope){
 return choose('programFilter',[['','Semua tahun'],...ProgramSchedule.years.map(y=>[y,'Tahun '+y])],scope,'Tahun program');
}
function programCalendar(scope=''){
 const items=programItems(scope),first=cal+'-01',offset=(new Date(first).getUTCDay()+6)%7;
 const cells=Array.from({length:Math.ceil((offset+spanDays(first,addMonth(cal,1)+'-01'))/7)*7},(_,i)=>{
  const iso=dateISO(new Date(+new Date(first)+(i-offset)*86400000));
  const list=ProgramSchedule.onDay(items,iso,programAgenda);
  const marks=ProgramSchedule.years.filter(y=>list.some(e=>e.year===y)).map(y=>'<i class="schedule-dot y'+y+'"></i>').join('');
  return btn('day:'+iso,'<b>'+Number(iso.slice(8))+'</b>'+(list.length?'<span>'+list.length+' <em>aktivitas</em></span><div class="schedule-dots">'+marks+'</div>':''),'day program-day'+(iso===selected?' sel':'')+(iso===now?' todayCell':'')+(!iso.startsWith(cal)?' faint':''),dateText(iso)+' · '+list.length+' aktivitas');
 }).join('');
 const monthItems=ProgramSchedule.onMonth(items,first,addMonth(cal,1)+'-01',programAgenda).sort(ProgramSchedule.bySchedule);
 const selectedItems=ProgramSchedule.onDay(items,selected,programAgenda).sort(ProgramSchedule.bySchedule);
 const displayItems=programAgendaView==='month'?monthItems:selectedItems;
 const agendaHeading=programAgendaView==='month'?'Agenda '+monthText(cal):'Agenda '+dateText(selected);
 return panel('Kalender program · '+monthText(cal),'<div class="schedule-legend">'+ProgramSchedule.years.map(y=>'<span><i class="schedule-dot y'+y+'"></i>Tahun '+y+'</span>').join('')+'</div><div class="calendar program-calendar">'+['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x=>'<strong>'+x+'</strong>').join('')+cells+'</div><div class="pad schedule-day-heading"><h3>'+esc(agendaHeading)+' ('+displayItems.length+')</h3><div class="actions wrap">'+choose('programAgendaView',[['month','Agenda bulanan'],['day','Agenda harian']],programAgendaView,'Tampilan agenda')+(manualConfig().canEdit?btn('scheduleNew:'+(scope||'')+':'+selected,'+ Tambah aktivitas','border'):'')+'</div></div>'+programRows(displayItems,!scope,'Tidak ada aktivitas sesuai pilihan tanggal dan jenis jadwal.'),'<div class="actions wrap">'+(!year?scopeControl(scope):'')+choose('programAgenda',[['span','Rentang kegiatan'],['start','Mulai'],['end','Selesai']],programAgenda,'Jenis jadwal')+'<input type="month" aria-label="Pilih bulan kalender program" name="programMonth" min="1900-01" max="2100-12" value="'+attr(cal)+'">'+ico('prev','left','Bulan sebelumnya')+btn('today','Hari ini','border')+ico('next','right','Bulan berikutnya')+'</div>','program-calendar-panel');
}
function programGantt(scope=''){
 const items=programItems(scope).sort((a,b)=>a.year.localeCompare(b.year)||(a.schedule?.value?.start||'z').localeCompare(b.schedule?.value?.start||'z')),scheduled=items.filter(e=>e.schedule?.value?.start&&e.schedule?.value?.end);
 const unscheduled=items.filter(e=>!scheduled.includes(e));
 let chart=empty('Belum ada jadwal dengan tanggal lengkap.');
 if(scheduled.length){
  const start=scheduled.map(e=>e.schedule.value.start).sort()[0].slice(0,7)+'-01';
  const end=addMonth(scheduled.map(e=>e.schedule.value.end).sort().at(-1).slice(0,7),1)+'-01';
  const duration=spanDays(start,end),pos=d=>100*spanDays(start,d)/duration;
  const todayLine=now>=start&&now<end?'<i class="now" style="left:'+pos(now)+'%"></i>':'';
  let ticks='';
  for(let m=start.slice(0,7);m<end.slice(0,7);m=addMonth(m,1)){
   ticks+='<span style="width:'+100*spanDays(m+'-01',addMonth(m,1)+'-01')/duration+'%">'+months[+m.slice(5)-1]+' '+m.slice(2,4)+'</span>';
  }
  const lines=scheduled.map(e=>{
   const s=e.schedule.value,p=programProgress(e.year,e),name=programTitle(e.year,e);
   const fill=p.ratio===null?'':'<i style="width:'+100*Math.min(1,p.ratio)+'%"></i>';
   return btn('scheduleDetail:'+e.year+':'+e.key,'<span class="gName schedule-gname"><span class="schedule-year y'+e.year+'">T'+e.year+'</span><span title="'+attr(name)+'">'+esc(name)+'</span><strong>'+esc(p.label)+'</strong></span><span class="track">'+todayLine+'<b class="schedule-bar y'+e.year+(p.ratio===null?' unknown':'')+'" style="left:'+pos(s.start)+'%;width:'+100*(spanDays(s.start,s.end)+1)/duration+'%">'+fill+'</b></span>','gRow schedule-grow',name+' · '+dateText(s.start)+' – '+dateText(s.end)+' · '+p.label);
  }).join('');
  chart='<div class="gantt"><div style="min-width:'+Math.max(1000,Math.round(duration*2.4+360))+'px"><div class="gRow heading"><div class="gName schedule-gname">Aktivitas <strong>Progres</strong></div><div class="track">'+ticks+'</div></div>'+lines+'</div></div>';
 }
 return panel('Gantt Chart · '+(scope?'Tahun '+scope:'Tahun 1–4'),'<p class="desc">Batang menunjukkan jadwal; bagian gelap menunjukkan progres manual. Angka menggunakan nilai aktivitas yang sama dengan menu Tahun Program. Tanda — berarti belum diisi, bukan 0%. Capaian di atas 100% tetap ditampilkan dengan batang penuh.</p>'+chart+(unscheduled.length?'<div class="pad"><h3>Aktivitas belum dijadwalkan ('+unscheduled.length+')</h3></div>'+programRows(unscheduled,!scope):''),'<div class="actions wrap">'+scopeControl(scope)+'</div>','schedule-gantt');
}
function scheduleDetail(y,key){
 const e=programEntries(y).find(x=>x.key===key);if(!e)return;
 const s=e.schedule?.value||{};
 openDrawer('Rincian aktivitas','<p class="crumb">Tahun '+esc(y)+' · '+esc(programGroup(e))+'</p><h3>'+esc(programTitle(y,e))+'</h3><dl>'+detail('Kode',e.code)+detail('PIC',s.pic)+detail('Mulai',dateText(s.start))+detail('Selesai',dateText(s.end))+'</dl>'+manualCard(y,e)+'<div class="actions wrap">'+(s.start?btn('scheduleFocus:'+y+':'+key,'Lihat di kalender','border'):'')+(manualConfig().canEdit?btn('scheduleEdit:'+y+':'+key,'Ubah rencana / jadwal','primary'):'')+(!e.custom?btn('yearDocs:'+y,'Dokumen tahun '+y,'border'):'')+'</div>');
}
function scheduleEditor(y,key='',day='',group=''){
 if(!manualConfig().canEdit)return notify('Anda tidak memiliki izin mengubah rencana program.');
 const existing=key&&programEntries(y).find(x=>x.key===key);
 if(key&&!existing)return notify('Aktivitas tidak ditemukan.');
 const s=existing?.schedule?.value||{},fixed=existing&&!existing.custom, id=key||'custom-'+crypto.randomUUID().replaceAll('-','');
 const editYear=y||programFilter||'1';
 const input=(field,label,value,max,required=false,readonly=false)=>'<label>'+label+'<input name="'+field+'" maxlength="'+max+'" value="'+attr(value||'')+'"'+(required?' required':'')+(readonly?' readonly':'')+'></label>';
 openDrawer(existing?'Edit program / aktivitas':'Tambah program / aktivitas','<form id="scheduleForm" data-key="'+attr(id)+'" data-revision="'+(existing?.schedule?.revision||0)+'">'+
 '<label>Tahun program<select name="scheduleYear"'+(existing||y?' disabled':'')+'>'+options(ProgramSchedule.years.map(n=>[n,'Tahun '+n]),editYear)+'</select></label>'+
 input('program','Nama program / kelompok kegiatan',s.program||(existing?.outcome?'Outcome '+existing.outcome:group),160)+
 (fixed?'<p class="desc">Nama dan kode aktivitas resmi dipertahankan agar dokumen dan progres tetap terhubung ke aktivitas yang benar.</p>':'')+input('name','Nama aktivitas',existing?.name,240,true,fixed)+input('code','Kode aktivitas (opsional)',existing?.code,80,false,fixed)+input('pic','PIC / penanggung jawab',s.pic,120)+
 '<div class="actions wrap"><label>Tanggal mulai<input name="start" type="date" min="'+ProgramSchedule.minDate+'" max="'+ProgramSchedule.maxDate+'" value="'+attr(s.start||day)+'"></label><label>Tanggal selesai<input name="end" type="date" min="'+ProgramSchedule.minDate+'" max="'+ProgramSchedule.maxDate+'" value="'+attr(s.end||day)+'"></label></div>'+
 '<p class="desc">Kedua tanggal dapat dikosongkan jika jadwal belum ditentukan. Isikan progres setelah aktivitas disimpan. Jadwal dan aktivitas baru tersimpan pada browser ini, bukan di Google Drive; folder tidak dibuat otomatis.</p><p class="schedule-error" role="alert"></p><div class="actions wrap"><button class="primary">Simpan aktivitas &amp; jadwal</button>'+btn('close','Batal','border')+'</div></form>');
}
async function scheduleSave(form){
 if(programSaving)return;
 if(pending){notify('Sinkronisasi sedang berlangsung, coba lagi sebentar.');return;}
 const error=form.querySelector('.schedule-error'),y=form.elements.scheduleYear.value,key=form.dataset.key,expectedRevision=Number(form.dataset.revision);
 const value=Object.fromEntries(['name','code','program','pic','start','end'].map(k=>[k,form.elements[k].value.trim()]));
 if(!value.name||!ProgramSchedule.validRange(value.start,value.end)){error.textContent='Isi nama dan kedua tanggal valid (1900–2100) yang berurutan, atau kosongkan kedua tanggal.';return;}
 const range=data.mode==='demo'?null:data.years?.[y];
 if(value.start&&range&&(value.start<range[0]||value.end>range[1])){error.textContent='Jadwal berada di luar periode resmi tahun program.';return;}
 programSaving=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{
  if(data.mode==='demo'){
   ProgramSchedule.saveLocal(localStorage,y,key,value,expectedRevision);
  }else{
  const res=await fetch('/api/program-schedule/'+encodeURIComponent(y)+'/'+encodeURIComponent(key),{method:'PUT',headers:{'X-Waves':'1','Content-Type':'application/json'},body:JSON.stringify({value,expectedRevision}),cache:'no-store'});
  const record=await res.json();
  if(!res.ok)throw Error(record.detail||'Jadwal tidak tersimpan.');
  if(!data?.manualProgress)throw Error('Sesi berakhir; muat ulang untuk memastikan hasil.');
  (data.manualProgress.schedules||={})[y+':'+key]=record;
  }
  if(value.start){cal=value.start.slice(0,7);selected=value.start;}
  dialog.close();render();notify('Aktivitas dan jadwal berhasil disimpan.');
 }catch(e){error.textContent=e.message||'Jadwal belum tersimpan.';}
 finally{programSaving=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);}
}
if(typeof module!=='undefined')module.exports=ProgramSchedule;
