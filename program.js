'use strict';
// Result indicators are never inferred from completion of tasks or presence of files.
function assessIndicator(ind,y){
 const target=ind.annual?.[y], actual=ind.actuals?.[y], metric=target?.metric;
 if(!actual)return {label:target?'Belum dilaporkan':'Target belum tersedia',kind:'s0'};
 if(!metric)return {label:'Target belum tersedia / belum terukur',kind:'s0'};
 if(metric.unit!==actual.unit)return {label:'Satuan berbeda · periksa',kind:'s4'};
 if(metric.value===0)return {label:'Target nol · tanpa rasio',kind:'s0'};
 if(metric.value<0)return {label:'Periksa arah target',kind:'s0'};
 return {label:actual.value>=metric.value?'Tercapai':'Belum tercapai',kind:actual.value>=metric.value?'s3':'s2',ratio:actual.value/metric.value};
}
function actualText(a){return a?number(a.value,2)+(a.unit==='%'?'%':a.unit==='ha'?' ha':''):'—'}
function yearMetrics(y){
 const range=data.years?.[y]||tempYears[y],items=range?all.filter(t=>t.end&&t.end>=range[0]&&t.end<=range[1]):[];
 const s=aggregate(items),inds=data.logframe?.indicators||[],targeted=inds.filter(i=>i.annual?.[y]),evaluated=targeted.filter(i=>assessIndicator(i,y).ratio!==undefined);
 return {range,items,s,targeted,evaluated,reached:evaluated.filter(i=>assessIndicator(i,y).ratio>=1).length,reported:targeted.filter(i=>i.actuals?.[y]).length};
}
function annualOverview(){
 const cards=[1,2,3,4].map(y=>{
  const m=yearMetrics(y),rank=m.s.reported?percent(m.s.progress):'—';
  return '<article class="year-card"><div class="year-head"><h3>Tahun '+y+'</h3>'+badge(m.range?'Periode ditetapkan':'Periode belum ditetapkan',m.range?'s2':'')+'</div><span class="year-kicker">Progres tugas tercatat</span><strong class="year-value">'+rank+'</strong>'+meter(m.s.reported?m.s.progress:0)+
  '<small>'+m.s.reported+' / '+m.items.length+' tugas memiliki realisasi</small><div class="year-lines"><span>Aktivitas terjadwal <b>'+m.s.count+'</b></span><span>Indikator dilaporkan <b>'+m.reported+' / '+m.targeted.length+'</b></span><span>Target terukur tercapai <b>'+m.reached+' / '+m.evaluated.length+'</b></span></div><div class="actions wrap">'+btn('annual:'+y,'Lihat capaian','border')+btn('yearDocs:'+y,icon('folder',16)+'Dokumen','text')+'</div></article>';
 }).join('');
 return panel('Capaian empat tahun','<div class="year-grid">'+cards+'</div><p class="desc">Tugas dikelompokkan menurut periode resmi dan tanggal akhir. Realisasi indikator berasal dari Annual actuals, bukan persentase pekerjaan atau jumlah dokumen. Target nol tidak masuk pembagi pencapaian.</p>');
}
function indicatorTable(inds,years){
 if(!inds.length)return empty('Tidak ada indikator pada level ini.');
 const body=inds.map(i=>'<tr><td class="indicator-title"><b class="code">'+esc(i.code)+'</b><br>'+esc(i.title)+'</td><td>'+fmt(i.baseline)+'</td><td>'+fmt(i.target)+'</td><td>'+fmt(i.current)+'</td>'+
 years.map(y=>{
  const a=assessIndicator(i,y),v=i.actuals?.[y],t=i.annual?.[y];
  return '<td class="indicator-year"><span>Target: <b>'+fmt(t?.label)+'</b></span><span>Realisasi: <b>'+esc(actualText(v))+'</b></span>'+badge(a.label,a.kind)+(a.ratio!==undefined?'<small>'+number(a.ratio*100,1)+'% target</small>'+meter(Math.min(1,Math.max(0,a.ratio))):'')+(v?.note?'<small>'+esc(v.note)+'</small>':'')+'</td>';
 }).join('')+'<td class="indicator-source">'+fmt(i.source)+(i.annualTitle?'<small>Definisi tahunan: '+esc(i.annualTitle)+'</small>':'')+(i.annualSource?'<small>Rujukan tahunan: '+esc(i.annualSource)+'</small>':'')+'</td></tr>').join('');
 return table(['Indikator','Baseline','Target akhir','Current value (tanpa tahun)',...years.map(y=>'Tahun '+y),'Sumber verifikasi'],body,'logframe-table');
}
function framework(){
 const lf=data.logframe;if(!lf)return empty('Admin belum menambahkan workbook logframe.');
 const years=year?[year]:['1','2','3','4'], indFor=level=>lf.indicators.filter(i=>i.level===level);
 const activitiesFor=level=>lf.activities.filter(a=>a.output===level);
 const levelPanel=(l,inside='')=>'<details class="lf-level" open><summary><span class="lf-label">'+esc(l.label)+'</span><span>'+esc(l.title)+'</span></summary><div class="lf-content">'+indicatorTable(indFor(l.id),years)+(l.assumptions?'<p class="desc"><b>Asumsi (draft):</b> '+esc(l.assumptions)+'</p>':'')+inside+'</div></details>';
 const acts=l=>'<div class="lf-activities"><h3>Aktivitas</h3>'+activitiesFor(l.id).map(a=>{
  const ts=activeRows().filter(t=>String(t.act.code).replace(/^A/i,'').trim()===a.code.slice(1)),s=aggregate(ts);
  return '<div class="lf-activity"><b class="code">'+esc(a.code)+'</b><div><strong>'+esc(a.title)+'</strong><small>Indikator kontribusi: '+esc(a.indicators.join(', ')||'—')+'</small>'+(a.assumptions?'<small>Asumsi: '+esc(a.assumptions)+'</small>':'')+'</div><div class="lf-progress"><b>'+ (s.reported?percent(s.progress):'—')+'</b><small>'+s.reported+'/'+ts.length+' tugas dilaporkan</small>'+meter(s.reported?s.progress:0)+'</div></div>';
 }).join('')+'</div>';
 const hasSearch=f.q&&f.q.trim().length;
 const filtered=lf.levels.filter(l=>!hasSearch||[l.title,l.label,...indFor(l.id).map(i=>i.title+' '+i.code),...activitiesFor(l.id).map(a=>a.title+' '+a.code)].join(' ').toLowerCase().includes(f.q.toLowerCase()));
 const impact=lf.levels.find(l=>l.id==='impact');
 return panel('Logical Framework Matrix · EU PRAG','<div class="pad"><p>Hierarki resmi dari workbook logframe (draft). Target tahunan ditampilkan berdasarkan kode indikator. Nilai yang kosong tidak berarti nol. Progres aktivitas dari kode tracker hanya referensi pelaksanaan, bukan bukti pencapaian indikator.</p></div>'+
 (impact&&(!hasSearch||filtered.includes(impact))?levelPanel(impact):'')+
 lf.levels.filter(l=>/^\d+$/.test(l.id)).map(l=>{
  const outs=lf.levels.filter(o=>o.id.startsWith(l.id+'.')&&(!hasSearch||filtered.includes(o)||filtered.includes(l)));
  return (!hasSearch||filtered.includes(l)||outs.length)?levelPanel(l,outs.map(o=>levelPanel(o,acts(o))).join('')):'';
 }).join(''),badge(lf.indicators.length+' indikator · '+lf.activities.length+' aktivitas','s2'),'logframe-panel');
}
function annualDocuments(){
 const years=year?[year]:['1','2','3','4'];
 return years.map(y=>{
  const info=data.programDocuments?.[y]||{entries:[],choices:[]};
  const row=e=>{const metadata=yearTwoActivity(y,e),title=metadata?.activityTitle||e.name,note=e.note||metadata?.note;
   const sameTitle=title.replace(/^Activity /,'').replace(/^(\d+\.\d+\.\d+)\. /,'$1 ').replace(/\.$/,'')===e.name;
   return '<div class="program-folder"><span class="folder-symbol">'+icon('folder',23)+'</span><div><strong>'+esc(title)+'</strong>'+(metadata&&!sameTitle&&title!==e.name?'<small>Nama folder: '+esc(e.name)+'</small>':'')+(e.code?'<small>'+esc(e.code)+'</small>':'')+(note?'<small>'+esc(note)+'</small>':'')+'</div><div class="actions wrap">'+
   (e.state==='ready'&&e.folder?btn('programOpen:'+y+':'+e.key,'Buka dan upload','border')+link(e.folder.url,'Google Drive'):
    e.state==='missing'&&info.canCreate?btn('programCreate:'+y+':'+e.key,'Buat folder','primary'):
    e.state==='demo'?btn('programDemo:'+y+':'+e.key,'Lihat folder','border')+btn('upload:'+y+':'+e.key,icon('upload',17)+'Upload','primary'):badge(e.state==='duplicate'?'Nama duplikat':e.state==='demo'?'Pratinjau':'Belum terhubung','s0'))+'</div>'+manualCard(y,e)+'</div>';};
  const list=info.entries||[],grouped=[...new Set(list.map(e=>e.outcome||'Lainnya'))];
  const blocks=grouped.map(o=>{const items=list.filter(e=>(e.outcome||'Lainnya')===o),objective=yearTwoObjective(y,o);
   return '<div class="program-category"><h3>'+esc(o==='Lainnya'?o:'Outcome '+o)+' <small>· '+items.length+' folder</small></h3>'+
    (objective?'<div class="program-objective"><b>Specific Objective '+esc(o)+'</b><p>'+esc(objective)+'</p></div>':'')+items.map(row).join('')+'</div>'}).join('');
  const choice=info.choices?.length?'<details><summary>Tambah folder aktivitas</summary>'+info.choices.map(row).join('')+'</details>':'';
  return panel('Tahun '+y+' · Dokumen', '<div class="pad">'+(info.rootUrl?link(info.rootUrl,'Buka folder induk di Google Drive'):'<p>'+ (data.mode==='demo'?(info.source==='user-list'?'Daftar folder sesuai panduan Tahun '+y+'. Isi dokumen belum terhubung ke Google Drive.':'Simulasi. Tidak terhubung ke Google Drive.'):'Folder induk belum tersedia atau akses belum dikonfirmasi.')+'</p>')+(info.error?'<p>Drive tidak dapat diperiksa; tidak ada perubahan dilakukan.</p>':'')+'</div>'+manualYearSummary(y,list)+ (blocks||empty('Belum ada folder aktivitas.'))+choice, badge(list.length+' folder / rencana','s2'),'year-docs');
 }).join('');
}
async function programRequest(y,key,method='GET'){
 if(data.mode!=='drive')throw Error('Gunakan server dengan Google Drive untuk operasi ini.');
 const res=await fetch('/api/program/'+encodeURIComponent(y)+'/'+encodeURIComponent(key),{method,headers:{'X-Waves':'1'},cache:'no-store'});
 const result=await res.json();if(!res.ok)throw Error(result.detail||'Drive belum dapat dikonfirmasi.');return result;
}
async function openProgramFolder(y,key){
 try{
  const doc=await programRequest(y,key);
  const entry=data.programDocuments[y].entries.find(e=>e.key===key);
  const sub=doc.folders?.length?'<h3>Subfolder</h3>'+doc.folders.map(x=>'<p>'+link(x.url,x.name)+'</p>').join(''):'';
  const files=doc.files?.length?table(['Berkas','Terakhir diubah'],doc.files.map(x=>'<tr><td>'+link(x.url,x.name)+'</td><td>'+stamp(x.modifiedTime)+'</td></tr>').join('')):empty('Belum ada berkas.');
  openDrawer(entry?.name||'Folder aktivitas',(entry&&yearTwoActivity(y,entry)?'<h3>Aktivitas</h3><p>'+esc(yearTwoActivity(y,entry).activityTitle)+'</p>':'')+'<p>'+link(doc.url,'Buka folder / kelola subfolder di Google Drive')+'</p>'+sub+files+
  uploadCard({id:y+':'+key,code:entry?.code||key},doc,true));
 }catch(e){notify(e.message)}
}
async function createProgramFolder(y,key){
 if(pending||typeof uploading!=='undefined'&&uploading)return;
 pending=true;
 try{await programRequest(y,key,'POST');notify('Folder tersedia di Google Drive.');pending=false;await load(true)}
 catch(e){notify(e.message)}finally{pending=false}
}
if(typeof module!=='undefined')module.exports={assessIndicator};
