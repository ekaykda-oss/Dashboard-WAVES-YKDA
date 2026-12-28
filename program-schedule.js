'use strict';
// One identity (year + activity key) connects schedule and existing manual progress.
const ProgramSchedule=(()=>{
 const years=['1','2','3','4'],PREFIX='waves.dashboard.program-schedule.v1';
 const isCustom=key=>/^custom-[a-f0-9]{32}$/.test(key);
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
 const bySchedule=(a,b)=>(a.schedule?.value?.start||'z').localeCompare(b.schedule?.value?.start||'z')||(a.schedule?.value?.end||'z').localeCompare(b.schedule?.value?.end||'z')||a.year?.localeCompare(b.year)||a.name.localeCompare(b.name,uiLang);
 function localRecords(storage){
  const raw=storage.getItem(PREFIX);
  if(raw===null)return {};
  const records=JSON.parse(raw);
  if(!records||typeof records!=='object'||Array.isArray(records))throw Error(tr('Data jadwal lokal tidak dapat dibaca.'));
  for(const [id,record] of Object.entries(records)){
   if(!/^[1-4]:[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(id)||!record?.value||!Number.isInteger(record.revision)||record.revision<1)throw Error(tr('Data jadwal lokal tidak valid.'));
  }
  return records;
 }
 
return {years,onDay,onMonth,bySchedule,validRange,localRecords};
})();
let programFilter='',programAgenda='span',programAgendaView='month';
function programProgress(y,e){
 const r=manualRecord(y,e);
 if(r.error||!manualConfig().enabled)return {ratio:null,label:'—',status:tr('Belum tersedia')};
 const a=ManualProgress.assess(r.value);
 return {ratio:a.ratio,label:a.ratio===null?'—':ManualProgress.formatRatio(a.ratio*100),status:a.label};
}
function programProgressCell(y,e){
 const p=programProgress(y,e);
 return '<div class="schedule-progress"><b>'+esc(p.label)+'</b>'+(p.ratio===null?'<span class="manual-empty-track"></span>':'<progress max="1" value="'+Math.min(1,p.ratio)+'" aria-label="'+tr('Progres ')+esc(p.label)+'"></progress>')+'<small>'+esc(p.status)+'</small>'+(manualConfig().canEdit?btn('manualEdit:'+y+':'+e.key,tr('Isi progres'),'schedule-progress-edit',tr('Isi progres ')+programTitle(y,e)):'')+'</div>';
}
function scopeControl(scope){
 return choose('programFilter',[['',tr('Semua tahun')],...ProgramSchedule.years.map(y=>[y,tr('Tahun ')+y])],scope,tr('Tahun program'));
}
function programCalendar(scope=''){
 const items=programItems(scope),first=cal+'-01',offset=(new Date(first).getUTCDay()+6)%7;
 const cells=Array.from({length:Math.ceil((offset+spanDays(first,addMonth(cal,1)+'-01'))/7)*7},(_,i)=>{
  const iso=dateISO(new Date(+new Date(first)+(i-offset)*86400000));
  const list=ProgramSchedule.onDay(items,iso,programAgenda);
  const marks=ProgramSchedule.years.filter(y=>list.some(e=>e.year===y)).map(y=>'<i class="schedule-dot y'+y+'"></i>').join('');
  return btn('day:'+iso,'<b>'+Number(iso.slice(8))+'</b>'+(list.length?'<span>'+list.length+' <em>'+tr('aktivitas')+'</em></span><div class="schedule-dots">'+marks+'</div>':''),'day program-day'+(iso===selected?' sel':'')+(iso===now?' todayCell':'')+(!iso.startsWith(cal)?' faint':''),dateText(iso)+' · '+list.length+tr(' aktivitas'));
 }).join('');
 const monthItems=ProgramSchedule.onMonth(items,first,addMonth(cal,1)+'-01',programAgenda).sort(ProgramSchedule.bySchedule);
 const selectedItems=ProgramSchedule.onDay(items,selected,programAgenda).sort(ProgramSchedule.bySchedule);
 const displayItems=programAgendaView==='month'?monthItems:selectedItems;
 const agendaHeading=programAgendaView==='month'?'Agenda '+monthText(cal):'Agenda '+dateText(selected);
 return panel(tr('Kalender program · ')+monthText(cal),'<div class="schedule-legend">'+ProgramSchedule.years.map(y=>'<span><i class="schedule-dot y'+y+'"></i>'+tr('Tahun ')+y+'</span>').join('')+'</div><div class="calendar program-calendar">'+[tr('Sen'),tr('Sel'),tr('Rab'),tr('Kam'),tr('Jum'),tr('Sab'),tr('Min')].map(x=>'<strong>'+x+'</strong>').join('')+cells+'</div><div class="pad schedule-day-heading"><h3>'+esc(agendaHeading)+' ('+displayItems.length+')</h3><div class="actions wrap">'+choose('programAgendaView',[['month',tr('Agenda bulanan')],['day',tr('Agenda harian')]],programAgendaView,tr('Tampilan agenda'))+(manualConfig().canEdit?btn('scheduleNew:'+(scope||'')+':'+selected,tr('+ Tambah aktivitas'),'border'):'')+'</div></div>'+programRows(displayItems,!scope,tr('Tidak ada aktivitas sesuai pilihan tanggal dan jenis jadwal.')),'<div class="actions wrap">'+(!year?scopeControl(scope):'')+choose('programAgenda',[['span',tr('Rentang kegiatan')],['start',tr('Mulai')],['end',tr('Selesai')]],programAgenda,tr('Jenis jadwal'))+'<input type="month" aria-label="'+tr('Pilih bulan kalender program')+'" name="programMonth" min="1900-01" max="2100-12" value="'+attr(cal)+'">'+ico('prev','left',tr('Bulan sebelumnya'))+btn('today',tr('Hari ini'),'border')+ico('next','right',tr('Bulan berikutnya'))+'</div>','program-calendar-panel');
}
function programGantt(scope=''){
 const items=programItems(scope).sort((a,b)=>a.year.localeCompare(b.year)||(a.schedule?.value?.start||'z').localeCompare(b.schedule?.value?.start||'z')),scheduled=items.filter(e=>e.schedule?.value?.start&&e.schedule?.value?.end);
 const unscheduled=items.filter(e=>!scheduled.includes(e));
 let chart=empty(tr('Belum ada jadwal dengan tanggal lengkap.'));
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
   return btn('scheduleDetail:'+e.year+':'+e.key,'<span class="gName schedule-gname"><span class="schedule-year y'+e.year+'">'+L('T','Y')+e.year+'</span><span title="'+attr(name)+'">'+esc(name)+'</span><strong>'+esc(p.label)+'</strong></span><span class="track">'+todayLine+'<b class="schedule-bar y'+e.year+(p.ratio===null?' unknown':'')+'" style="left:'+pos(s.start)+'%;width:'+100*(spanDays(s.start,s.end)+1)/duration+'%">'+fill+'</b></span>','gRow schedule-grow',name+' · '+dateText(s.start)+' – '+dateText(s.end)+' · '+p.label);
  }).join('');
  chart='<div class="gantt"><div style="min-width:'+Math.max(1000,Math.round(duration*2.4+360))+'px"><div class="gRow heading"><div class="gName schedule-gname">'+tr('Aktivitas ')+'<strong>'+tr('Progres')+'</strong></div><div class="track">'+ticks+'</div></div>'+lines+'</div></div>';
 }
 return panel('Gantt Chart · '+(scope?tr('Tahun ')+scope:tr('Tahun 1–4')),'<p class="desc">'+tr('Bagian gelap pada batang jadwal menunjukkan progres manual. Tanda — berarti belum diisi. Capaian di atas 100% tetap ditampilkan dengan batang penuh.')+'</p>'+chart+(unscheduled.length?'<div class="pad"><h3>'+tr('Aktivitas belum dijadwalkan (')+unscheduled.length+')</h3></div>'+programRows(unscheduled,!scope):''),'<div class="actions wrap">'+scopeControl(scope)+'</div>','schedule-gantt');
}
