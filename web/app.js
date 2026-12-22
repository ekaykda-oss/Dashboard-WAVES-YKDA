'use strict';
const $=s=>document.querySelector(s), root=$('#root'), dialog=$('#drawer');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const tags={home:'Ringkasan',list:'Aktivitas',calendar:'Kalender',gantt:'Gantt chart',chart:'Capaian',folder:'Dokumen',db:'Sumber & validasi'};
const titles={...tags,program:'Program tahunan',home:'Ringkasan program',list:'Aktivitas & tugas',chart:'Analisis capaian',folder:'Dokumen pendukung'};
const deadlineLabels={upcoming:'Tenggat mendatang',past:'Tenggat terlewat',late:'Terlambat',review:'Perlu konfirmasi',planned:'Bertenggat',missing:'Tanpa tenggat',open:'Belum selesai / belum diisi'};
const fields={q:'Cari',outcome:'Outcome',output:'Output',group:'Aktivitas',partner:'Mitra',pic:'PIC tugas',phase:'Tahap',status:'Status',deadline:'Tenggat',from:'Dari',to:'Sampai',month:'Bulan'};
const logo='<div class="brand"><span class="brand-mark"><img src="ykda-logo.svg" alt="Logo YKDA" width="52" height="58"></span><span class="brand-text"><strong>WAVES</strong><small>Monitoring</small></span></div>';
let data,all=[],rows=[],now=jakarta(),page='home',f={},year='',chart='due',tab='tree',near='upcoming',cal=now.slice(0,7),selected=now;
const tempYears={},trackerExpanded={calendar:false,gantt:false};
const yearRange=()=>data.years?.[year]||tempYears[year];
let uploading=false,openDocId=null;
let pending=false,noticeTimer,syncTimer,lastSync=0,sourceTab='summary',sourceQuery='',sort='due',agenda='end';
const btn=(action,body,cls='',label='')=>'<button type="button" class="'+cls+'" data-action="'+attr(action)+'"'+(label?' aria-label="'+attr(label)+'" title="'+attr(label)+'"':'')+'>'+body+'</button>';
const ico=(action,id,label)=>btn(action,icon(id),'icon',label);
const badge=(s,kind='')=>'<span class="badge '+kind+'">'+esc(s)+'</span>';
const stateBadge=t=>badge(STATUS[status(t.value)],'s'+status(t.value));
const fmt=(s,alt='—')=>esc(s==null||s===''?alt:s);
const meter=x=>'<progress max="1" value="'+(x||0)+'" aria-label="Capaian '+percent(x)+'"></progress>';
const empty=message=>'<div class="empty">'+icon('info',21)+esc(message)+'</div>';
const panel=(title,inside,actions='',cls='')=>'<section class="panel '+cls+'"><div class="panelhead"><h2>'+title+'</h2>'+actions+'</div>'+inside+'</section>';
const entries=o=>Object.entries(o).map(([k,v])=>[k,v]);
const uniqueOpts=a=>unique(a.filter(Boolean)).sort((a,b)=>a.localeCompare(b,'id',{numeric:true})).map(v=>[v,v]);
const options=(items,current)=>items.map(([key,label])=>'<option value="'+attr(key)+'"'+(String(key)===String(current)?' selected':'')+'>'+esc(label)+'</option>').join('');
const choose=(name,items,current,label)=>'<select aria-label="'+attr(label)+'" name="'+name+'">'+options(items,current)+'</select>';
const link=(url,label)=>/^https:\/\/(?:drive|docs)\.google\.com\//i.test(url)?'<a href="'+attr(url)+'" rel="noreferrer noopener" target="_blank">'+esc(label)+'</a>':esc(label);
const detail=(label,value)=>'<div class="pair"><dt>'+esc(label)+'</dt><dd>'+fmt(value)+'</dd></div>';
const sorted=a=>[...a].sort(byDue);
const snippet=x=>String(x||'').replace(/^\s*\d+\.\d+\.\d+\.\d+\.?\s*/, '').replace(/^\s*-\s*/,'').trim();
const yearLabel=()=>year?'Tahun '+year:'Seluruh periode';
const layout=()=>data.layout;
const field=(raw,role)=>raw?.[layout().roles[role]];
const sourceName=key=>layout().names[key]||key;
const account=()=>data.mode==='drive'?data.email:'Excel lokal';
function notify(msg){
 $('#toast').textContent=msg; clearTimeout(noticeTimer);
 noticeTimer=setTimeout(()=>$('#toast').textContent='',4200);
}
function ocean(){
 return '<svg class="ocean" aria-hidden="true" viewBox="0 0 300 140" preserveAspectRatio="none">'+Array.from({length:23},(_,i)=>'<path d="M-12 '+(106+i*2.1)+' C 92 '+(53+i*5.3)+' 138 '+(182-i*1.6)+' 219 '+(82+i*2.7)+' S 312 '+(39+i*4)+' 341 '+(38+i*5)+'"/>').join('')+'</svg>';
}
function sidebar(){
 return '<aside>'+logo+'<div class="navlabel">MENU UTAMA</div><nav>'+
 Object.keys(tags).filter(k=>k!=='db').map(k=>btn('nav:'+k,icon(k,20)+tags[k],page===k&&!year?'active':'')).join('')+
 '</nav><div class="divider"></div><div class="navlabel">TAHUN PROGRAM</div><nav>'+
 [1,2,3,4].map(y=>btn('year:'+y,icon('folder')+'Tahun '+y+'<span class="tail">'+icon('right',16)+'</span>',year==y?'active':'')).join('')+
 '</nav><div class="sidebottom">'+ocean()+btn('nav:db',icon('db')+tags.db,page==='db'?'active':'')+'</div></aside><div data-action="menu" class="shade"></div>';
}
function shell(){
 const today=new Date(now+'T00:00:00Z').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 root.innerHTML=sidebar()+'<div class="workspace"><header>'+ico('menu','menu','Buka atau tutup navigasi')+'<span class="header-brand"><img src="ykda-mark.svg" alt="Logo YKDA" width="28" height="28"></span>'+
 '<form id="search" role="search">'+icon('search')+'<input autocomplete="off" aria-label="Cari tugas atau aktivitas" name="q" placeholder="Cari aktivitas, kode, atau PIC..." value="'+attr(f.q)+'"><kbd>/</kbd></form>'+
 '<div class="tools"><span class="today">'+icon('calendar',18)+today+'</span>'+btn('alerts',icon('bell',21)+(all.some(t=>checkDue(t,now)||overdue(t,now))?'<b></b>':''),'icon bell','Perlu perhatian')+
 '<div class="vline"></div>'+btn('account','<span class="avatar">'+(data.email?esc(data.email.slice(0,2).toUpperCase()):'W')+'</span><span class="acc"><strong>'+esc(data.email?.split('@')[0]||'Konsorsium')+'</strong><small>'+esc(account())+'</small></span>'+icon('down',16),'account','Akun dan sumber data')+'</div></header><main id="main"></main></div>';
 render();
}
function activeRows(){
 const mapping=yearRange();
 return year?all.filter(t=>mapping && t.end>=mapping[0] && t.end<=mapping[1]):all;
}
function render(){
 rows=activeRows().filter(t=>matches(t,f,now));
 const filters=entries(f).filter(([,v])=>v);
 const range=yearRange();
 const scope=year?yearLabel()+(range?' · '+range.map(dateText).join(' – ')+(tempYears[year]?' · sementara':''):''):'Seluruh periode';
 const subtitle=page==='db'?'Validasi sumber dan rujukan sel':('Konsorsium WAVES <i>·</i> '+scope);
 const chapters={home:summary,list:activities,calendar:calendarView,gantt:ganttView,chart:analytics,folder:documents,db:sources,program:programYearPage};
 const chips=filters.map(([k,v])=>btn('remove:'+k,esc(fields[k]+' • '+(k==='status'?STATUS[v]:k==='deadline'?deadlineLabels[v]:k==='month'?monthText(v):k==='group'?'D'+v:v))+icon('close',14),'chip')).join('');
 const controls=['program','calendar','gantt'].includes(page)?syncControl():page==='db'?syncControl():btn('filters',icon('filter',17)+'Filter'+(filters.length?' ('+filters.length+')':''),'border')+btn('export',icon('download',18)+'Ekspor CSV','primary');
 $('#main').innerHTML='<div class="intro"><div><h1>'+titles[page]+'</h1><p>'+subtitle+(data.mode==='drive'?' <i>·</i> <span id="last">Sinkron '+esc(stamp(data.synced))+'</span>':'')+'</p></div><div class="actions">'+controls+'</div></div>'+
 ((filters.length||year)&&page!=='db'?'<div class="chips">'+(year?btn('reset',yearLabel()+icon('close',14),'chip'):'')+(year&&tempYears[year]?btn('editYear','Ubah periode','text'):'')+chips+btn('reset','Hapus filter','text')+'</div>':'')+
 (year&&!range&&page!=='program'&&page!=='db'&&page!=='folder'&&!(page==='list'&&tab==='framework'&&data.logframe)&&page!=='home'?panel('Tahun '+year,yearForm()):chapters[page]());
 document.title=titles[page]+' · WAVES';
}
function yearForm(){
 const [from,to]=tempYears[year]||['',''];
 return '<form id="yearForm" class="pad"><p>Periode resmi belum dipetakan. Tentukan rentang sementara berdasarkan tanggal akhir tugas. Pilihan ini hanya berlaku di tab ini dan hilang saat dimuat ulang. Tugas tanpa tenggat tetap tersedia di seluruh periode.</p><div class="actions wrap"><label>Mulai<input name="start" type="date" required value="'+from+'"></label><label>Akhir<input name="end" type="date" required value="'+to+'"></label></div><p id="yearError" role="alert"></p><div class="actions wrap"><button class="primary">Tampilkan hierarki</button>'+btn('reset','Seluruh periode','border')+'</div></form>';
}
function kpi(action,title,value,sub,ic,color){
 return btn(action,'<span class="khead"><span class="tile '+color+'">'+icon(ic,20)+'</span>'+title+'</span><strong class="big">'+value+'</strong><span class="kfoot">'+sub+'</span>','kpi panel');
}
function summary(){
 const stats=aggregate(rows),dates=rows.filter(t=>t.end).length,review=rows.filter(t=>checkDue(t,now)).length,late=rows.filter(t=>overdue(t,now)).length;
 const hero=btn('nav:chart',ocean()+'<span class="khead">'+icon('target',21)+'Capaian tercatat '+icon('info',16)+'</span><span class="heroValues"><strong class="big">'+percent(stats.progress)+'</strong><span>Target 100%</span></span>'+meter(stats.progress)+'<span class="kfoot">'+stats.reported+' dari '+rows.length+' tugas dilaporkan</span>','panel kpi hero');
 const tracker=(data.logframe?annualOverview():'')+'<div class="metrics">'+hero+
 kpi('tree','Total aktivitas',stats.count,unique(rows.map(t=>t.outcome)).length+' outcome &nbsp;·&nbsp; '+unique(rows.map(t=>t.output)).length+' output','layers','violet')+
 kpi('due:planned','Tugas bertenggat',dates+'<em> / '+rows.length+'</em>',(rows.length-dates)+' tanpa tanggal akhir','calendar','mint')+
 kpi('attention','Perlu perhatian',review+late,review+' perlu konfirmasi · '+late+' terlambat','clock','amber')+'</div>'+
 '<div class="charts">'+barChart()+donut()+'</div>'+upcoming();
 const structured=Object.keys(data.programDocuments||{}).length>0;
 return structured?manualOverview()+programCalendar(programFilter)+teamControl()+'<details class="tracker-section"><summary>Data tracker Excel &amp; logframe'+(data.mode==='demo'?' · simulasi':' · sumber resmi terpisah')+'</summary>'+tracker+'</details>':programCalendar(programFilter)+tracker;
}
function barChart(){
 const periods=unique(all.map(dueMonth).filter(Boolean)).sort();
 const timeline=[];
 for(let m=periods[0];m && m<=periods.at(-1)&&timeline.length<60;m=addMonth(m,1))timeline.push(m);
 const outcomes=unique(all.map(t=>t.outcome)).sort();
 const ticks=timeline.map(m=>{const items=rows.filter(t=>dueMonth(t)===m);return {m,items,stats:aggregate(items)}});
 const isDue=chart==='due',step=isDue?Math.max(1,Math.ceil(Math.max(0,...ticks.map(t=>t.items.length))/4)):25;
 const legend=isDue?outcomes.map((o,i)=>btn('outcome:'+o,'<i class="sw c'+i+'"></i>Outcome '+esc(o),'legend')).join(''):'<span class="legend"><i class="sw c0"></i>Capaian tercatat</span>';
 const axis='<div class="axis">'+[4,3,2,1,0].map(k=>'<span>'+step*k+(isDue?'':'%')+'</span>').join('')+'</div>';
 const bars=ticks.map(({m,items,stats},i)=>{
  const nums=outcomes.map(o=>items.filter(t=>t.outcome===o).length);
  const label=monthText(m)+' · '+items.length+' tugas · '+(isDue?nums.map((n,i)=>'O'+outcomes[i]+' = '+n).join(', '):percent(stats.progress)+' ('+stats.reported+' dilaporkan)');
  const height=isDue?items.length/(4*step):stats.progress||0;
  const content='<span class="colBar" style="height:'+100*height+'%">'+(isDue?nums.map((n,i)=>'<b class="c'+i+'" style="flex:'+n+'"></b>').join(''):'<b class="c0" style="flex:1"></b>')+'</span>'+
   '<span class="barLabel">'+months[+m.slice(5)-1]+(!i||m.endsWith('01')?' <small>'+m.slice(0,4)+'</small>':'')+'</span>'+
   '<span class="hoverValue">'+(isDue?items.length:percent(stats.progress))+'</span>';
  return btn('month:'+m,content,'bar',label);
 }).join('');
 const plot=timeline.length?'<div class="plotwrap"><div class="plot" style="--cols:'+timeline.length+'">'+axis+'<div class="gridbars">'+bars+'</div></div></div>':empty('Belum ada tenggat.');
 return panel(isDue?'Tenggat per bulan':'Capaian per bulan','<div class="legends">'+legend+'</div>'+plot,
 choose('chart',[['due','Jumlah tugas'],['progress','Capaian (%)']],chart,'Metrik grafik'),'barchart');
}
function partnerOrder(){return unique(all.map(t=>t.partner)).sort((x,y)=>all.filter(t=>t.partner===y).length-all.filter(t=>t.partner===x).length)}
function donut(){
 const pieces=partnerOrder().map(label=>({label,n:rows.filter(t=>t.partner===label).length}));
 let pos=0;
 const paths=pieces.map(({label,n},i)=>{
  const amount=rows.length?100*n/rows.length:0,start=pos;pos+=amount;
  return n?'<circle data-action="partner:'+i+'" class="stroke'+i+'" cx="76" cy="76" r="63" pathLength="100" stroke-dasharray="'+(amount>1?amount-0.7:amount*0.8)+' 100" stroke-dashoffset="'+(-start)+'"><title>'+esc(label)+' · '+n+'</title></circle>':'';
 }).join('');
 const legend=pieces.map(({label,n},i)=>btn('partner:'+i,'<i class="sw c'+i+'"></i><span>'+esc(label)+'</span><b>'+n+'</b>','legend')).join('');
 return panel('Tugas per mitra','<div class="donutbody"><div class="donut"><svg viewBox="0 0 152 152"><circle cx="76" cy="76" r="63" stroke="#E4E8E7"/>'+paths+'</svg><div><strong>'+rows.length+'</strong><small>Tugas</small></div></div><div class="donutleg">'+legend+'</div></div>',ico('partners','info','Cara menghitung mitra'),'share');
}
function table(headers,body,cls=''){
 return '<div class="tablewrap"><table class="'+cls+'"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function taskTable(items,mini=false){
 if(!items.length) return empty('Tidak ada tugas yang sesuai.');
 return table(['Kode','Nama tugas','Mitra',...(mini?[]:['PIC tugas','Mulai']),'Tenggat','Status',...(mini?[]:['Capaian']),''],items.map(t=>{
  const late=overdue(t,now),needs=checkDue(t,now);
  return '<tr data-action="task:'+t.row+'"><td>'+btn('task:'+t.row,esc(t.code||'K'+t.row),'code')+'</td><td><span title="'+attr(t.title)+'" class="cut">'+fmt(snippet(t.title))+'</span></td><td>'+esc(t.partner)+'</td>'+
  (mini?'':'<td>'+fmt(t.pic)+'</td><td>'+dateText(t.start)+'</td>')+'<td class="'+(needs||late?'red':t.end===now?'orange':'')+'">'+dateText(t.end)+(needs?' · Periksa':late?' · Terlambat':'')+'</td><td>'+stateBadge(t)+'</td>'+(mini?'':'<td>'+percent(t.value)+'</td>')+'<td>'+icon('right',16)+'</td></tr>';
 }).join(''),'tasks'+(mini?' mini':''));
}
function upcoming(){
 const items=sorted(rows.filter(t=>near==='upcoming'?t.end>=now&&t.value!==1:t.end&&t.end<now&&t.value!==1));
 if(near==='past')items.reverse();
 return panel(near==='upcoming'?'Tenggat terdekat':'Tenggat terlewat',taskTable(items.slice(0,6),true),
 '<div class="actions">'+choose('near',[['upcoming','Mendatang'],['past','Terlewat']],near,'Waktu tenggat')+btn('upcoming','Lihat semua','text')+'</div>','upcoming');
}
function tabs(id,opts,current){
 return '<div class="tabs">'+opts.map(([k,v])=>btn(id+':'+k,esc(v),current===k?'sel':'')).join('')+'</div>';
}
function activityLine(g){
 const items=rows.filter(t=>t.group===g.id),s=aggregate(items);
 return btn('group:'+g.id,'<b class="code">'+esc(g.code)+'</b><span>'+esc(g.title)+'<small>'+esc(g.partner)+' · Dashboard '+g.id+' · '+items.length+' tugas</small></span><span>'+percent(s.progress)+meter(s.progress)+'</span>'+icon('right',16),'activity');
}
function activities(){
 const opts=[...(data.logframe?[['framework','Logframe EU']]:[]),['tree','Hierarki tugas'],['table','Tugas ('+rows.length+')'],['ind','Indikator'],['extra','Baris tambahan']];
 let inside='';
 if(tab==='framework'&&data.logframe){inside=framework()}else if(tab==='table'){
  const items=sort==='due'?sorted(rows):sort==='source'?rows:[...rows].sort((a,b)=>a.act.code.localeCompare(b.act.code));
  inside=panel('Daftar tugas',taskTable(items),choose('sort',[['due','Urut tenggat'],['group','Kode aktivitas'],['source','Baris Excel']],sort,'Urutkan tugas'));
 }else if(tab==='tree'){
  inside=unique(rows.map(t=>t.outcome)).sort().map(o=>{
   const items=rows.filter(t=>t.outcome===o);
   const headline=Object.values(data.partners).flat().map(r=>field(r.fields,'code')).find(v=>String(v).toUpperCase().startsWith('OUTCOME '+o+' '));
   return panel('Outcome '+esc(o),(headline?'<p class="desc">'+esc(headline)+'</p>':'')+
    unique(items.map(t=>t.output)).sort().map(out=>{
     const gs=unique(items.filter(t=>t.output===out).map(t=>t.act));
     return '<details open><summary>Output '+esc(out)+' <small>'+gs.length+' aktivitas</small></summary>'+gs.map(activityLine).join('')+'</details>';
    }).join(''),badge(items.length+' tugas','s2'),'tree');
  }).join('')||empty('Tidak ada aktivitas yang sesuai.');
 }else if(tab==='ind'){
  inside=panel('Target dan indikator aktivitas',data.groups.filter(g=>rows.some(t=>t.group===g.id)).map(g=>{
   const a=data.master[g.parent]||{};
   return '<details><summary>'+esc(g.code+' · '+g.title)+'</summary>'+rawDetails(a,layout().indicatorFields)+btn('group:'+g.id,'Rincian aktivitas','text bottom')+'</details>';
  }).join('')||empty('Tidak ada hasil.'))+
  panel('Logframe konsorsium',sourceTable(entries(data.master).filter(([,r])=>['Output','Indicator'].includes(field(r,'kind'))).map(([row,fields])=>({row,fields})),'master'),'','raw');
 }else{
  const ks=entries(data.master).filter(([n,r])=>n>=layout().dataStart&&!['Task','Activity','Indicator','Output'].includes(field(r,'kind')));
  inside=panel('Baris di luar KPI','<p class="desc">Jadwal tambahan tidak masuk pembagi capaian. Filter tugas tidak berlaku.</p>'+
   sourceTable(ks.map(([row,fields])=>({row,fields})),'master'))+
   entries(data.partners).map(([name,list])=>panel('Baris tambahan · '+esc(name),sourceTable(list.filter(r=>!r.source&&!r.mixed?.length),name))).join('');
 }
 return tabs('tab',opts,tab)+inside;
}
function calendarView(){
 return programCalendar(programFilter)+'<details data-trackerview="calendar" class="tracker-section"'+(trackerExpanded.calendar?' open':'')+'><summary>Kalender tugas tracker Excel</summary>'+trackerCalendarView()+'</details>';
}
function trackerCalendarView(){
 const first=cal+'-01',offset=(new Date(first).getUTCDay()+6)%7;
 const cells=Array.from({length:Math.ceil((offset+spanDays(first,addMonth(cal,1)+'-01'))/7)*7},(_,i)=>{
  const iso=dateISO(new Date(+new Date(first)+(i-offset)*86400000));
  const list=agendaFor(iso);
  return btn('day:'+iso,'<b>'+Number(iso.slice(8))+'</b>'+(list.length?'<span>'+list.length+' <em>tugas</em></span>':''),'day'+(iso===selected?' sel':'')+(iso===now?' todayCell':'')+(!iso.startsWith(cal)?' faint':''),dateText(iso)+' · '+list.length+' tugas');
 }).join('');
 return panel(monthText(cal),'<div class="calendar">'+['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x=>'<strong>'+x+'</strong>').join('')+cells+'</div>',
 '<div class="actions">'+choose('agenda',[['end','Tenggat'],['start','Mulai'],['span','Rentang']],agenda,'Jenis jadwal')+ico('prev','left','Bulan sebelumnya')+btn('today','Hari ini','border')+ico('next','right','Bulan berikutnya')+'</div>')+
 panel('Jadwal '+dateText(selected),taskTable(agendaFor(selected),true));
}
function agendaFor(day){
 return rows.filter(t=>agenda==='span'?t.start && t.end && day>=t.start && day<=t.end:t[agenda]===day);
}
function ganttView(){
 return programGantt(programFilter)+'<details data-trackerview="gantt" class="tracker-section"'+(trackerExpanded.gantt?' open':'')+'><summary>Gantt tugas tracker Excel</summary>'+trackerGanttView()+'</details>';
}
function trackerGanttView(){
 const tasks=sorted(rows.filter(t=>t.start&&t.end));
 if(!tasks.length)return empty('Tidak ada rentang tanggal yang lengkap.');
 const start=tasks.map(t=>t.start).sort()[0].slice(0,7)+'-01',end=addMonth(tasks.at(-1).end.slice(0,7),1)+'-01';
 const total=spanDays(start,end);
 const position=x=>100*spanDays(start,x)/total;
 const line=(now>=start&&now<end)?'<i class="now" style="left:'+position(now)+'%"></i>':'';
 let ticks='';
 for(let m=start.slice(0,7);m<end.slice(0,7);m=addMonth(m,1)){
  ticks+='<span style="width:'+100*spanDays(m+'-01',addMonth(m,1)+'-01')/total+'%">'+months[+m.slice(5)-1]+' '+m.slice(2,4)+'</span>';
 }
 const lines=tasks.map(t=>btn('task:'+t.row,'<span class="gName">'+esc(t.code||'K'+t.row)+' · '+esc(snippet(t.title))+'</span><span class="track">'+line+'<b class="c'+((Number(t.outcome)-1)%6)+'" style="left:'+position(t.start)+'%;width:'+100*(spanDays(t.start,t.end)+1)/total+'%"></b></span>','gRow',t.title+' · '+dateText(t.start)+' – '+dateText(t.end))).join('');
 return panel('Rentang tugas','<p class="desc">'+tasks.length+' tugas memiliki tanggal lengkap. '+(rows.length-tasks.length)+' tugas lainnya tersedia di daftar. Warna mengikuti outcome, garis merah menandai hari ini.</p><div class="gantt"><div style="min-width:'+Math.max(1050,Math.round(total*2.4+280))+'px"><div class="gRow heading"><div class="gName">Tugas</div><div class="track">'+ticks+'</div></div>'+lines+'</div></div>',btn('table','Daftar tugas','text'));
}
function resultsTable(key,label){
 const vals=unique(rows.map(t=>t[key]||'—')).sort();
 return panel(label,table([label,'Tugas','Dilaporkan','Selesai','Target','Capaian tercatat'],vals.map(v=>{
  const items=rows.filter(t=>(t[key]||'—')===v),s=aggregate(items);
  return '<tr><td>'+btn('analyze:'+key+':'+vals.indexOf(v),v==='—'?'Belum diisi':esc(v),'text')+'</td><td>'+items.length+'</td><td>'+s.reported+'</td><td>'+s.done+'</td><td>100%</td><td>'+percent(s.progress)+meter(s.progress)+'</td></tr>';
 }).join('')));
}
function analytics(){
 const s=aggregate(rows);
 return panel('Status tugas','<div class="states">'+STATUS.map((l,i)=>btn('state:'+i,badge(l,'s'+i)+'<strong>'+rows.filter(t=>status(t.value)===i).length+'</strong>')).join('')+
 btn('due:late',badge('Terlambat','s4')+'<strong>'+rows.filter(t=>overdue(t,now)).length+'</strong>')+'</div><p class="desc">Terlambat adalah penanda tambahan untuk tugas dengan realisasi di bawah target setelah tenggat. Tugas tanpa laporan yang lewat tenggat memerlukan konfirmasi.</p>',btn('method','Metode hitung','text'))+
 panel('Target dan realisasi','<div class="pad"><h2>'+percent(s.progress)+' dari target 100%</h2>'+meter(s.progress)+'<p>Cakupan pelaporan berbobot '+percent(s.coverage)+' · '+s.reported+' dari '+rows.length+' tugas memiliki isian.</p></div>')+
 barChart()+resultsTable('partner','Mitra')+resultsTable('pic','PIC tugas')+resultsTable('outcome','Outcome')+
 panel('Bulan tenggat',table(['Periode','Tugas','Dilaporkan','Selesai','Target','Capaian'],unique(rows.map(dueMonth)).sort().map(m=>{
  const items=rows.filter(t=>dueMonth(t)===m),s=aggregate(items);
  return '<tr><td>'+btn(m?'month:'+m:'due:missing',m?monthText(m):'Tanpa tenggat','text')+'</td><td>'+items.length+'</td><td>'+s.reported+'</td><td>'+s.done+'</td><td>100%</td><td>'+percent(s.progress)+'</td></tr>';
 }).join('')));
}
function syncControl(){
 return btn('sync',icon('sync',16)+(pending?'Memeriksa…':'Sinkronkan'),'border');
}
function teamControl(){
 const t=data.teamUpload||{};
 return panel('Google Drive utama & unggahan tim','<div class="pad"><p>'+ (t.connected?'Koneksi pemilik aktif. Tim dapat mengunggah melalui portal dengan kode akses.':t.enabled?'Koneksi pemilik belum aktif. Pemilik perlu mengaktifkan sesi Google.':'Unggahan tim belum dikonfigurasi pada server.')+'</p><div class="actions wrap">'+(t.canConnect?btn(t.connected?'teamDisconnect':'teamConnect',t.connected?'Putuskan akses tim':'Hubungkan Drive utama','border'):'')+'<a class="border" href="/team.html">Portal upload tim</a></div><p class="desc">Portal tidak memberikan akses baca Drive. Kode akses dimasukkan saat unggah, bukan password akun Google.</p></div>');
}
async function teamConnection(connect){
 if(pending||uploading)return;
 pending=true;
 try{
  const res=await fetch('/api/team/'+(connect?'connect':'disconnect'),{method:'POST',headers:{'X-Waves':'1'},cache:'no-store'});
  const result=await res.json();if(!res.ok)throw Error(result.detail||'Koneksi belum berhasil.');
  data.teamUpload=result;render();notify(connect?'Koneksi Drive utama aktif untuk sesi ini.':'Akses tim diputus.');
 }catch(e){notify(e.message)}finally{pending=false}
}
const uploadExtensions='.pdf,.docx,.xlsx,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp';
function uploadCard(g,doc,program=false){
 const max=data.upload?.maxBytes||0, enabled=data.mode==='drive'&&data.upload?.enabled&&doc?.canUpload;
 const note=!data.upload?.enabled?'Aktif setelah admin mengaktifkan upload server.':!doc||doc.error?'Folder belum terpetakan atau akses belum tersedia.':'Akun ini tidak memiliki izin menambah berkas.';
 return '<div class="upload-card"><div class="upload-heading">'+icon('upload',21)+'<div><strong>Upload dokumen</strong><p>Dokumen disimpan langsung ke folder Drive aktivitas ini.</p></div></div>'+
 (enabled?'<form class="upload-form" data-upload-activity="'+attr(g.id)+'" data-program="'+(program?'yes':'no')+'"><label class="upload-label">Kode akses upload<input name="uploadCode" type="password" required minlength="24" maxlength="128" autocomplete="off" placeholder="Kode dari admin WAVES"></label><label class="upload-label">Pilih dokumen <input type="file" name="files" multiple required accept="'+uploadExtensions+'" aria-label="Pilih dokumen aktivitas '+attr(g.code)+'"></label><p class="upload-help">PDF, Word, Excel, PowerPoint, CSV, TXT, JPG, PNG, WEBP · maksimum '+Math.round(max/1048576)+' MiB per berkas · hingga 10 berkas sekali pilih.</p><button type="submit" class="primary">'+icon('upload',17)+'Upload ke Google Drive</button><progress class="upload-progress" max="100" value="0" hidden aria-label="Kemajuan pengiriman"></progress><div class="upload-status" role="status" aria-live="polite"></div></form>':
 '<button type="button" class="border" disabled>'+icon('upload',16)+'Upload ke Google Drive</button><p class="upload-help">'+esc(note)+'</p>')+'</div>';
}
function docBody(g){
 const doc=data.documents?.[g.id];
 if(!doc)return uploadCard(g,doc)+'<p class="desc">Folder belum dipetakan untuk aktivitas ini.</p>';
 if(doc.error)return uploadCard(g,doc)+empty('Folder tidak dapat diperiksa. Verifikasi akses atau pemetaan.');
 return '<div class="pad">'+link(doc.url,'Buka folder Google Drive')+'<p>'+(!doc.required.length?'Daftar persyaratan belum ditentukan.':doc.missing.length?'Belum ditemukan sesuai nama persis — '+esc(doc.missing.join(', ')):'Semua nama berkas yang disyaratkan ditemukan. Isi belum diverifikasi.')+'</p></div>'+
 uploadCard(g,doc)+(doc.files.length?table(['Nama','Terakhir diubah'],doc.files.map(x=>'<tr><td>'+link(x.url,x.name)+'</td><td>'+stamp(x.modifiedTime)+'</td></tr>').join('')):empty('Tidak ada berkas yang terlihat.'));
}
function sendDocument(id,file,digest,onProgress,program=false,code=''){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();
  xhr.open('POST',program?'/api/program/'+id.split(':').map(encodeURIComponent).join('/')+'/documents':'/api/activities/'+encodeURIComponent(id)+'/documents');
  xhr.timeout=200000;
  xhr.responseType='json';
  xhr.setRequestHeader('Content-Type','application/octet-stream');
  xhr.setRequestHeader('X-Waves','1');
  xhr.setRequestHeader('X-Waves-Upload-Code',code);
  xhr.setRequestHeader('X-Waves-Filename',encodeURIComponent(file.name.normalize('NFC')));
  xhr.setRequestHeader('X-Waves-Source',digest);
  xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(100*e.loaded/e.total))};
  xhr.onload=()=>xhr.status===201&&xhr.response?.file?resolve(xhr.response.file):reject(new Error(xhr.response?.detail||'Unggahan belum dikonfirmasi. Periksa Drive sebelum mengulang.'));
  xhr.onerror=xhr.ontimeout=xhr.onabort=()=>reject(new Error('Koneksi terputus. Periksa Drive sebelum mengulang.'));
  xhr.send(file);
 });
}
async function uploadSelected(form){
 if(uploading||pending){notify('Tunggu proses sebelumnya.');return}
 const files=Array.from(form.elements.files.files),max=data.upload?.maxBytes||0,id=form.dataset.uploadActivity,digest=data.digest;
 const code=form.elements.uploadCode.value;
 const status=form.querySelector('.upload-status'),bar=form.querySelector('.upload-progress'),submit=form.querySelector('button[type=submit]');
 const describe=x=>{status.textContent=x};
 if(!/^[A-Za-z0-9_-]{24,128}$/.test(code)){describe('Masukkan kode akses upload dari admin.');return}
 if(!files.length||files.length>10){describe('Pilih 1 hingga 10 berkas.');return}
 const allowed=uploadExtensions.split(',');
 for(const file of files){
  if(file.size<1||file.size>max||!allowed.includes('.'+file.name.split('.').pop().toLowerCase())){
   describe('Tidak sesuai format atau ukuran: '+file.name);return;
  }
 }
 uploading=true;submit.disabled=true;form.elements.uploadCode.disabled=true;form.elements.files.disabled=true;bar.hidden=false;
 const sent=[];let failure='';const program=form.dataset.program==='yes';
 try{
  for(const [i,file] of files.entries()){
   bar.value=0;
   describe('Mengirim '+(i+1)+'/'+files.length+' · '+file.name);
   try{
    const result=await sendDocument(id,file,digest,pct=>{
     bar.value=pct;
     describe(pct===100?'Menunggu konfirmasi Google Drive · '+file.name:'Mengirim '+(i+1)+'/'+files.length+' · '+pct+'% · '+file.name);
    },program,code);
    sent.push(result.name);
   }catch(err){failure=file.name+' · '+err.message;break}
  }
 }finally{
  uploading=false;submit.disabled=false;form.elements.uploadCode.disabled=false;form.elements.uploadCode.value='';form.elements.files.disabled=false;bar.hidden=true;
 }
 const message=(sent.length?sent.length+' dokumen berhasil disimpan. ':'')+(failure?failure:'Daftar folder sedang diperbarui.');
 describe(message);notify(message);
 if(sent.length){openDocId=id;page='folder';await load(false,true);if(program)await openProgramFolder(...id.split(':'));notify(message)}
}
function documents(){
 const structured=data.logframe||Object.keys(data.programDocuments||{}).length;
 return teamControl()+(structured?annualDocuments():'')+panel('Pustaka program','<div class="pad">'+data.links.map(l=>'<p>'+link(l.url,'Tautan sumber')+' · '+esc(l.sheet+'!'+l.cell)+'</p>').join('')+
 '<p>Keberadaan berkas tidak mengubah capaian. Daftar persyaratan dan izin Drive menentukan berkas yang bisa diperiksa.</p><p>'+esc(data.changes||'Belum ada riwayat perubahan dalam sesi ini.')+'</p></div>',syncControl())+
 (structured?'':panel('Folder aktivitas tracker',unique(rows.map(t=>t.act)).map(g=>'<details data-doc-activity="'+attr(g.id)+'"'+(String(g.id)===String(openDocId)?' open':'')+'><summary>'+esc(g.code+' · '+g.title)+' '+badge(data.documents?.[g.id]?.error?'Periksa akses':data.documents?.[g.id]?data.documents[g.id].files.length+' berkas':'Belum dipetakan')+'</summary>'+docBody(g)+'</details>').join('')||empty('Tidak ada hasil.')));
}
function rawDetails(raw={},keys,header=layout().headers.master){
 return '<dl>'+(keys||Object.keys(raw)).map(k=>detail(k+' · '+(header[k]||''),raw[k])).join('')+'</dl>';
}
function sourceTable(items,sheet){
 return table(['Baris','Tahap / kode','Rincian','Mulai','Akhir','PIC','Keterangan'],items.map(r=>{
  const a=r.fields,ref=r.source?'K'+r.source:r.mixed?.length?'Rujukan campuran':'';
  return '<tr data-action="raw:'+sheet+':'+r.row+'"><td>'+btn('raw:'+sheet+':'+r.row,'#'+r.row,'code')+'</td><td>'+fmt(field(a,'code'))+'</td><td><span class="cut">'+fmt(layout().titleFields.map(k=>a[k]).find(Boolean))+'</span></td><td>'+fmt(field(a,'start'))+'</td><td>'+fmt(field(a,'end'))+'</td><td>'+fmt(field(a,'pic'))+'</td><td>'+esc(ref)+(r.hidden?' · Tersembunyi':'')+((r.changes||[]).length?' · Beda '+r.changes.join(', '):'')+'</td></tr>';
 }).join(''));
}
function sources(){
 const tabsList=[['summary','Validasi'],['master',sourceName('master')],...Object.keys(data.partners).map(k=>[k,k]),['dash',sourceName('dash')]];
 const diffs=Object.values(data.partners).flat().filter(r=>r.changes.some(c=>[layout().roles.start,layout().roles.end].includes(c)));
 let content;
 if(sourceTab==='summary'){
  content=panel('Sumber data','<div class="pad"><b>'+esc(data.filename)+'</b><p>'+esc(account())+' · '+(data.synced?'Sinkronisasi terakhir '+stamp(data.synced):'Salinan tetap dari Excel, tanpa sinkronisasi Drive.')+'</p><p class="hash">SHA-256 · '+esc(data.digest)+'</p><p>'+esc(data.changes||'')+'</p></div>',syncControl())+
  panel('Pemeriksaan data','<div class="pad"><p>'+data.groups.length+' aktivitas dan '+all.length+' tugas unik berdasarkan rujukan rumus ringkasan. '+all.filter(t=>!t.pic).length+' tugas belum mencantumkan PIC.</p>'+
  '<p>'+diffs.length+' baris mitra dengan satu rujukan kalender memiliki tanggal tertulis yang berbeda atau mengisi tanggal kosong. Nilai mitra disajikan terpisah. Baris tersembunyi diberi penanda.</p><p>Daftar di bawah memakai semua baris sumber. Satu tugas dapat memiliki beberapa catatan.</p></div>'+
  table(['Baris','Catatan'],data.issues.map(([r,msg])=>'<tr><td>'+btn('task:'+r,'K'+r,'code')+'</td><td>'+esc(msg)+'</td></tr>').join('')),btn('method','Metode hitung','text'));
 }else if(sourceTab==='dash'){
  content=panel('Dashboard Excel',table(['Baris','Aktivitas','Tugas','Target','Capaian','Pelaporan','Rumus'],data.groups.map(g=>'<tr><td>'+btn('group:'+g.id,'D'+g.id,'code')+'</td><td><span class="cut">'+esc(g.title)+'</span></td><td>'+g.refs.length+'</td><td>'+percent(g.target)+'</td><td>'+percent(g.progress)+'</td><td>'+percent(g.reported/g.refs.length)+'</td><td>'+btn('raw:dash:'+g.id,'Lihat rumus','text')+'</td></tr>').join('')));
 }else{
  const list=sourceTab==='master'?entries(data.master).filter(([i])=>i>=layout().dataStart).map(([row,fields])=>({row,fields})):data.partners[sourceTab];
  const filtered=list.filter(r=>[r.row,...Object.values(r.fields)].join(' ').toLowerCase().includes(sourceQuery.toLowerCase()));
  content=panel(esc(sourceName(sourceTab)),sourceTable(filtered,sourceTab),'<form id="sourceSearch" class="actions"><input name="term" aria-label="Cari dalam lembar" placeholder="Cari dalam lembar" value="'+attr(sourceQuery)+'"><button class="border">Cari</button></form>');
 }
 return tabs('source',tabsList,sourceTab)+content;
}
function openDrawer(title,body){
 dialog.innerHTML='<div class="dialoghead"><h2 id="dialogtitle">'+esc(title)+'</h2>'+ico('close','close','Tutup')+'</div><div class="dialogbody">'+body+'</div>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function taskDetail(n){
 const t=all.find(t=>t.row===+n);if(!t)return;
 const raw=data.master[n],partners=entries(data.partners).flatMap(([s,list])=>list.filter(r=>r.source===+n).map(r=>btn('raw:'+s+':'+r.row,esc(s)+' #'+r.row+(r.changes.length?' · Beda '+r.changes.join(', '):''),'border')));
 openDrawer('Tugas · K'+n,'<p class="crumb">Outcome '+t.outcome+' / Output '+t.output+' / '+esc(t.act.code)+'</p><h3>'+esc(t.title)+'</h3>'+
 stateBadge(t)+' '+(checkDue(t,now)?badge('Tenggat lewat · perlu konfirmasi','s4'):overdue(t,now)?badge('Terlambat','s4'):'')+
 '<dl>'+detail('Mitra',t.partner)+detail('Tahap',t.phase)+detail('PIC tugas',t.pic)+detail('PIC aktivitas',field(data.master[t.act.parent],'pic'))+detail('Tanggal mulai',dateText(t.start))+detail('Tanggal akhir',dateText(t.end))+detail('Target',percent(t.target))+detail('Realisasi',percent(t.value))+detail('Catatan',field(raw,'note'))+'</dl>'+
 btn('group:'+t.group,'Aktivitas induk · D'+t.group,'primary')+'<h3>Dokumen aktivitas</h3>'+docBody(t.act)+
 '<h3>Rujukan Excel</h3><div class="actions wrap">'+btn('raw:master:'+n,esc(sourceName('master'))+' #'+n,'border')+partners.join('')+'</div>'+
 data.issues.filter(x=>x[0]===+n).map(x=>'<p>'+esc(x[1])+'</p>').join(''));
}
function groupDetail(n){
 const g=data.groups.find(g=>g.id===+n),a=data.master[g.parent]||{};
 if(!g)return;
 openDrawer(g.label+' · D'+n,'<p class="crumb">Outcome '+g.outcome+' / Output '+g.output+' / '+esc(g.partner)+'</p><h3>'+esc(g.title)+'</h3>'+
 '<p>Seluruh aktivitas · '+percent(g.progress)+' dari '+percent(g.target)+' · '+g.reported+' dari '+g.refs.length+' tugas dilaporkan</p>'+meter(g.progress)+
 rawDetails(a,layout().activityFields)+
 '<h3>Seluruh tugas</h3>'+all.filter(t=>t.group===g.id).map(t=>btn('task:'+t.row,'<span>'+esc(t.title)+'<small>K'+t.row+' · '+dateText(t.end)+'</small></span>'+stateBadge(t),'item')).join('')+
 '<h3>Dokumen</h3>'+docBody(g)+'<div class="actions wrap">'+btn('raw:dash:'+n,'Dashboard #'+n,'border')+(g.parent?btn('raw:master:'+g.parent,'Kalender #'+g.parent,'border'):'')+'</div>');
}
function filters(){
 const pick=(k,opts)=>'<label>'+fields[k]+choose(k,[['','Semua'],...opts],f[k],fields[k])+'</label>';
 openDrawer('Filter tugas','<form id="filterForm">'+pick('outcome',uniqueOpts(all.map(t=>t.outcome)))+pick('output',uniqueOpts(all.map(t=>t.output)))+
 pick('group',data.groups.map(g=>[g.id,g.code+' · '+g.title]))+pick('partner',uniqueOpts(all.map(t=>t.partner)))+pick('pic',[['—','Belum diisi'],...uniqueOpts(all.map(t=>t.pic))])+
 pick('phase',uniqueOpts(all.map(t=>t.phase)))+pick('status',Object.entries(STATUS))+pick('deadline',entries(deadlineLabels))+
 '<div class="actions">'+['from','to'].map(k=>'<label>'+fields[k]+' tanggal akhir<input type="date" name="'+k+'" value="'+attr(f[k])+'"></label>').join('')+'</div><p>Filter memakai tanggal akhir tugas. Pembagi ketercapaian mengikuti tugas yang dipilih pada setiap aktivitas.</p><div class="actions">'+btn('reset','Atur ulang','border')+'<button class="primary">Terapkan filter</button></div></form>');
}
function exportCSV(){
 const sanitize=x=>{let v=String(x??'');if(/^[\s]*[=+@-]|^[\t\r\n]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
 const grid=[['Baris kalender','Baris Dashboard','Outcome','Output','Aktivitas','Nama aktivitas','Kode tugas','Tugas','Mitra','PIC tugas','Mulai','Tenggat','Status','Penanda','Target (%)','Realisasi (%)','Catatan','Sumber','Tanggal evaluasi WIB','SHA-256'],
 ...rows.map(t=>[t.row,t.group,t.outcome,t.output,t.act.code,t.act.title,t.code,t.title,t.partner,t.pic,t.start,t.end,STATUS[status(t.value)],overdue(t,now)?'Terlambat':checkDue(t,now)?'Perlu konfirmasi':'',100*t.target,t.value==null?'':100*t.value,field(data.master[t.row],'note'),field(data.master[t.row],'reference'),now,data.digest])];
 const blob=new Blob(['\uFEFF'+grid.map(r=>r.map(sanitize).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='WAVES-'+now+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function showInfo(){
 openDrawer('Metode hitung','<h3>Capaian tercatat</h3><p>Setiap aktivitas mendapat bobot sama. Capaian aktivitas adalah jumlah realisasi numerik dibagi seluruh tugas terkait. Nilai kosong tidak menambah pembilang. Hasil 0% tanpa laporan belum memberi informasi tentang pelaksanaan.</p><h3>Pelaporan</h3><p>Rata-rata proporsi tugas yang memiliki angka per aktivitas. Grafik bulanan memakai bulan tenggat, bukan waktu realisasi. Filter menghitung ulang rumus pada tugas yang tampil. Rincian induk menampilkan aktivitas lengkap.</p><h3>Status</h3><p>Kosong berarti belum diisi. Nilai 0 berarti belum dimulai. Antara 0 dan 100% berarti berjalan. Tepat 100% berarti selesai. Progres tugas berbeda dari volume indikator.</p><p>Tenggat sebelum hari ini (WIB) dengan nilai di bawah target ditandai terlambat. Tanpa nilai perlu konfirmasi. Dokumen tidak mengubah progres.</p><h3>Hierarki</h3><p>Kode menentukan outcome dan output. Identitas baris mempertahankan aktivitas dengan kode berulang. Baris pembanding tidak menambah jumlah tugas. PIC tugas ditampilkan sesuai sumber.</p>');
}
function navigate(k){
 page=k; dialog.close();document.body.classList.remove('open');shell();window.scrollTo(0,0);
}
function toList(extra={}){
 f={...f,...extra};tab='table';navigate('list');
}
function handle(action){
 const [a,b,c]=action.split(':');
 if(a==='menu'){document.body.classList.toggle(innerWidth<=940?'open':'compact');return}
 if(a==='close')return dialog.close();
 if(a==='nav'){year='';f={};programFilter='';if(b==='list'&&data.logframe)tab='framework';return navigate(b)}
 if(a==='raw'){
  const r=data.partners[b]?.find(r=>r.row===+c),raw=r?.fields||(b==='master'?data.master[c]:data.dashboard[c]);
  return openDrawer(sourceName(b)+' · #'+c,(r?.source?btn('raw:master:'+r.source,esc(sourceName('master'))+' #'+r.source,'border'):'')+
   (r?.mixed.length?'<p>Rujukan campuran · '+esc(r.mixed.join(', '))+'</p>':'')+rawDetails(raw,null,layout().headers[b==='dash'?'dash':'master']));
 }
 if(a==='task')return taskDetail(b);
 if(a==='group')return groupDetail(b);
 if(a==='filters')return filters();
 if(a==='export')return exportCSV();
 if(a==='sync')return load(true);
 if(a==='logout')return logout();
 if(a==='partners')return openDrawer('Pembagian tugas','<p>Setiap tugas dihitung sekali menurut label mitra pemantauan dari sumber, termasuk label gabungan.</p>');
 if(a==='account')return openDrawer('Akun dan sumber','<h3>'+esc(account())+'</h3><p>'+esc(data.filename)+'</p><p>'+(data.synced?'Sinkronisasi terakhir '+stamp(data.synced):'Berkas Excel lokal. Integrasi Google tersedia di aplikasi server.')+'</p><div class="actions wrap">'+btn('nav:db','Sumber & validasi','border')+(data.mode==='drive'?btn('logout','Keluar','primary'):'')+'</div>');
 if(a==='method')return showInfo();
 if(a==='alerts'||a==='attention'){
  const arr=a==='alerts'?all:rows;
  return openDrawer('Perlu perhatian','<p>'+ (a==='alerts'?'Seluruh program':'Sesuai filter')+' · '+dateText(now)+'</p>'+['review','late','missing'].map(d=>btn((a==='alerts'?'global':'due')+':'+d,deadlineLabels[d]+'<strong>'+arr.filter(t=>matches(t,{deadline:d},now)).length+'</strong>','item')).join('')+'<p>Konfirmasikan tugas yang melewati tenggat tanpa laporan kepada PIC. Status sebenarnya belum diketahui.</p>');
 }
 if(a==='global'){f={};year='';return toList({deadline:b})}
 if(a==='editYear')return openDrawer(yearLabel(),yearForm());
 if(a==='annual'){year=b;f={};tab=data.logframe?'framework':'tree';return navigate('list')}
 if(a==='yearDocs'){year=b;f={};return navigate('folder')}
 if(a==='teamConnect'||a==='teamDisconnect')return teamConnection(a==='teamConnect');
 if(a==='scheduleNew')return scheduleEditor(b,'',c);
 if(a==='scheduleEdit')return scheduleEditor(b,c);
 if(a==='scheduleRelated')return scheduleRelated(b,c);
 if(a==='scheduleDetail')return scheduleDetail(b,c);
 if(a==='scheduleFocus'){const entry=programEntries(b).find(e=>e.key===c),start=entry?.schedule?.value?.start;if(!start)return notify('Aktivitas belum dijadwalkan.');dialog.close();year='';f={};programFilter=b;cal=start.slice(0,7);selected=start;programAgenda='span';programAgendaView='day';return navigate('calendar')}
 if(a==='manualEdit')return manualEditor(b,c);
 if(a==='manualReset')return manualReset(b,c);
 if(a==='programDemo')return openDrawer('Folder aktivitas · pratinjau','<p>Simulasi folder. Tidak ada dokumen nyata atau izin Google di pratinjau publik.</p><button class="border" disabled>Upload ke Google Drive</button>');
 if(a==='programOpen')return openProgramFolder(b,c);
 if(a==='programCreate')return createProgramFolder(b,c);
 if(a==='year'){year=b;f={};programFilter='';const first=programEntries(b).map(e=>e.schedule?.value?.start).filter(Boolean).sort()[0]||data.years?.[b]?.[0];if(first){cal=first.slice(0,7);selected=first;}return navigate('program')}
 if(a==='tree'){tab='tree';return navigate('list')}
 if(a==='table')return toList();
 if(a==='due')return toList({deadline:b});
 if(a==='state')return toList({status:b});
 if(a==='outcome')return toList({outcome:b});
 if(a==='month')return toList({month:b});
 if(a==='partner'){
  const ordered=partnerOrder();
  return toList({partner:ordered[+b]});
 }
 if(a==='analyze')return toList({[b]:unique(rows.map(t=>t[b]||'—')).sort()[+c]});
 if(a==='upcoming')return toList(near==='upcoming'?{deadline:'upcoming'}:{deadline:'past'});
 if(a==='tab')tab=b;
 if(a==='source'){sourceTab=b;sourceQuery=''}
 if(a==='prev'||a==='next'){cal=addMonth(cal,a==='prev'?-1:1);selected=cal+'-01';programAgendaView='month'}
 if(a==='today'||a==='day'){selected=a==='today'?now:b;cal=selected.slice(0,7);programAgendaView='day'}
 if(a==='remove'){delete f[b];return shell()}
 if(a==='reset'){f={};year='';return navigate(page==='program'?'home':page)}
 render();
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');
 if(el)handle(el.dataset.action);
 if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close();
});
document.addEventListener('toggle',e=>{if(e.target.matches?.('details[data-trackerview]')&&e.target.isConnected)trackerExpanded[e.target.dataset.trackerview]=e.target.open;},true);
document.addEventListener('change',e=>{
 if(e.target.form?.id==='manualProgressForm')return manualPreview(e.target.form);
 const {name,value}=e.target;
 if(name==='programFilter'){programFilter=value;if(value&&page!=='gantt'){const first=programEntries(value).map(e=>e.schedule?.value?.start).filter(Boolean).sort()[0];if(first){cal=first.slice(0,7);selected=first;}}}
 else if(name==='programAgenda')programAgenda=value;
 else if(name==='programAgendaView')programAgendaView=value;
 else if(name==='programMonth'&&/^\d{4}-\d{2}$/.test(value)){cal=value;selected=cal+'-01';programAgendaView='month';}
 else if(name==='chart')chart=value;
 else if(name==='near')near=value;
 else if(name==='agenda')agenda=value;
 else if(name==='sort')sort=value;
 else return;
 render();
});
document.addEventListener('input', e=>{if(e.target.form?.id==='manualProgressForm')return manualPreview(e.target.form);if(e.target.form?.id==='filterForm')e.target.form.elements.to.setCustomValidity('')});
document.addEventListener('submit',e=>{
 e.preventDefault();
 if(e.target.id==='scheduleForm')return scheduleSave(e.target);
 if(e.target.id==='manualProgressForm')return manualSave(e.target);
 if(e.target.matches('.upload-form'))return uploadSelected(e.target);
 const values=Object.fromEntries(new FormData(e.target));
 if(e.target.id==='search'){if(data.logframe){f={q:values.q.trim()};tab='framework';return navigate('list')}return toList({q:values.q.trim()})}
 if(e.target.id==='yearForm'){
  const {start,end}=values;
  const invalid=entries({...tempYears,...data.years}).some(([k,pair])=>k!==year&& (k<year?pair[1]>=start:pair[0]<=end));
  if(end<start||invalid){$('#yearError').textContent='Pastikan urutan tahun benar dan rentang tidak bertumpuk.';return}
  tempYears[year]=[start,end];f={};tab='tree';cal=start.slice(0,7);selected=start;navigate('list');return;
 }
 if(e.target.id==='filterForm'){
  if(values.from&&values.to&&values.from>values.to){e.target.elements.to.setCustomValidity('Tanggal awal melebihi tanggal akhir.');e.target.elements.to.reportValidity();return}
  f={...f,...values};dialog.close();shell();
 }
 if(e.target.id==='sourceSearch'){sourceQuery=values.term;render()}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')document.body.classList.remove('open');
 if(e.key==='/'&&!dialog.open&&$('#search input')&&!e.target.matches('input,select,textarea')){e.preventDefault();$('#search input').focus()}
});
function login(message){
 clearInterval(syncTimer);dialog.close();data=null;all=[];rows=[];f={};year='';dialog.replaceChildren();clearTimeout(noticeTimer);$('#toast').textContent='';
 root.innerHTML='<div class="login"><div>'+logo+'<h1>Pemantauan program</h1><p>'+esc(message)+'</p><a class="primary" href="/auth/login">Masuk dengan Google</a><p>Akses terbatas bagi akun yang terdaftar dan memiliki izin atas berkas program.</p><p><a class="primary" href="/team.html">Upload tim dengan kode akses</a></p></div></div>';
}
async function logout(){
 try{const res=await fetch('/auth/logout',{method:'POST',headers:{'X-Waves':'1'}});if(!res.ok)throw Error();location.replace('/')}
 catch{notify('Gagal keluar. Periksa koneksi dan ulangi.')}
}
async function load(manual=false,afterUpload=false){
 if(pending||uploading||manualSaving||programSaving||dialog.querySelector('#manualProgressForm, #scheduleForm')&&dialog.open)return;
 pending=true;
 try{
   if(manual)notify('Memeriksa perubahan…');
   const res=await fetch('/api/data',{cache:'no-store',headers:{'X-Waves':'1'}});
   if(res.status===401)return login(location.search.includes('denied')?'Akun atau izin tidak memenuhi persyaratan.':'Masuk untuk membuka data konsorsium.');
   if(res.status===403)return login('Akses berkas ditolak. Periksa izin Drive dan cakupan OAuth.');
   if(!res.ok)throw Error((await res.json()).detail||'Sinkronisasi tidak berhasil.');
   const next=await res.json();
  const redraw=!data||manual||afterUpload||!!$('#stale')||data.digest!==next.digest||data.docDigest!==next.docDigest||JSON.stringify(data.manualProgress)!==JSON.stringify(next.manualProgress)||JSON.stringify(data.teamUpload)!==JSON.stringify(next.teamUpload)||now!==jakarta();
  data=next;lastSync=Date.now();now=jakarta();pending=false;
  if(redraw){all=joinData(data);dialog.close();shell()}
  else if(page==='db'&&!dialog.open&&!document.activeElement.matches('input'))render();
  if($('#last'))$('#last').textContent='Sinkron '+stamp(data.synced);
  if(manual)notify(data.changes||'Data telah diperiksa.');
  if(!syncTimer)syncTimer=setInterval(()=>{if(!document.hidden)load()},data.interval*1000);
 }catch(e){
  const msg=e.message||'Sumber tidak dapat dimuat.';
  if(!data)root.innerHTML='<div class="loading">'+esc(msg)+btn('sync','Coba lagi','border')+btn('logout','Keluar','border')+'</div>';
  else {notify('Data lama · '+msg);if(!$('#stale'))$('#main').insertAdjacentHTML('beforebegin','<div id="stale">Sinkronisasi gagal. Data terakhir '+esc(stamp(data.synced))+'</div>')}
 }finally{pending=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data&&Date.now()-lastSync>30000)load()});
load();
