'use strict';
// Manual activity progress is independent of workbook / logframe indicators.
const ManualProgress=(()=>{
 const PREFIX='waves.dashboard.manual-progress.v1:';
 const max=1e9;
 const key=(y,id)=>String(y)+':'+String(id);
 const eligible=(y,e)=>['1','2','3','4'].includes(String(y))&&!!e&&!e.optional&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(e.key)&&!e.key.startsWith('existing-');
 function validate(value,writing=false){
  if(!value||!['percent','quantity'].includes(value.mode))throw Error('Pilih metode pengisian.');
  const {mode,target,actual,unit}=value;
  if(!Number.isFinite(target)||target<=0||target>max||!Number.isFinite(actual)||actual<0||actual>max||target<.001)throw Error('Target harus positif (minimal 0,001) dan realisasi tidak boleh negatif. Maksimum 1 miliar.');
  if(typeof unit!=='string'||!unit.trim()||unit.trim().length>60||/[\x00-\x1f\x7f]/.test(unit))throw Error('Masukkan satuan yang valid (1–60 karakter).');
  if(mode==='percent'&&(target!==100||unit!=='%'||actual>100||!Number.isInteger(actual)))throw Error('Pilih persentase bulat 0–100%.');
  if(writing&&mode==='percent'&&actual%10!==0)throw Error('Pilih kelipatan 10% (0%, 10%, …, 100%).');
  if(mode==='quantity'&&unit.trim()==='%')throw Error('Gunakan metode persentase untuk satuan %.');
  return {mode,target,actual,unit:unit.trim()};
 }
 function formatRatio(n){
  // Avoid rounding 99.999% to an apparently achieved 100%.
  if(n>0&&n<.01)return '<0,01%';
  if(n<100&&n>99.99)return '>99,99%';
  if(n>100&&n<100.01)return '>100%';
  return n.toLocaleString('id-ID',{maximumFractionDigits:2})+'%';
 }
 function assess(value){
  if(!value)return {label:'Belum diisi',kind:'s0',ratio:null};
  const v=validate(value),ratio=v.actual/v.target;
  return {label:v.actual>v.target?'Melampaui target':v.actual===v.target?'Tercapai':'Belum tercapai',kind:v.actual>=v.target?'s3':'s2',ratio};
 }
 function readLocal(storage,y,id){
  const raw=storage.getItem(PREFIX+key(y,id));if(raw===null)return {value:null,revision:0};
  const record=JSON.parse(raw);
  if(!record||!Number.isInteger(record.revision)||record.revision<1||typeof record.updatedAt!=='string')throw Error('Data tersimpan tidak dapat dibaca.');
  return {...record,value:record.value===null?null:validate(record.value)};
 }
 function writeLocal(storage,y,id,value,expectedRevision){
  const old=readLocal(storage,y,id);
  if(old.revision!==expectedRevision)throw Error('Progres telah berubah. Tutup editor lalu buka lagi.');
  const record={value:value===null?null:validate(value,true),revision:old.revision+1,updatedAt:new Date().toISOString()};
  storage.setItem(PREFIX+key(y,id),JSON.stringify(record));
  return record;
 }
 function summarize(records){
  let reported=0,reached=0,sum=0,errors=0;
  for(const record of records){
   if(record?.error){errors++;continue}
   if(!record?.value)continue;
   try{const a=assess(record.value);reported++;if(a.ratio>=1)reached++;sum+=Math.min(1,a.ratio)}catch{errors++}
  }
  return {count:records.length,reported,reached,missing:records.length-reported-errors,errors,sum,mean:reported?sum/reported:null,coverage:records.length?reported/records.length:null};
 }
 return {PREFIX,key,eligible,validate,formatRatio,assess,readLocal,writeLocal,summarize};
})();

function manualEntry(y,key){
 return (typeof programEntries==='function'?programEntries(y):data.programDocuments?.[y]?.entries||[]).find(e=>e.key===key);
}
function manualConfig(){
 return data.mode==='demo'?{enabled:true,canEdit:true,local:true}:data.manualProgress||{enabled:false,canEdit:false};
}
function manualRecord(y,e){
 if(!ManualProgress.eligible(y,e))return {value:null,revision:0};
 try{
  return data.mode==='demo'?ManualProgress.readLocal(localStorage,y,e.key):
    data.manualProgress?.records?.[ManualProgress.key(y,e.key)]||{value:null,revision:0};
 }catch{return {value:null,revision:0,error:true}}
}
function manualSource(){
 const cfg=manualConfig();
 return cfg.local?'Simulasi · tersimpan di browser ini saja.':cfg.enabled?'Progres manual · tersimpan pada server privat.':'Penyimpanan progres manual belum diaktifkan oleh admin.';
}
function manualNumber(value,unit){
 const str=value.toLocaleString('id-ID',{maximumFractionDigits:10});
 return str+(unit==='%'?'%':' '+unit);
}
function manualCard(y,e,showButton=true){
 if(!ManualProgress.eligible(y,e))return '';
 const cfg=manualConfig(),r=manualRecord(y,e),v=r.value,a=ManualProgress.assess(v);
 const action=cfg.canEdit&&showButton&&!r.error?btn('manualEdit:'+y+':'+e.key,v?'Ubah progres':'Isi progres','border manual-button', (v?'Ubah':'Isi')+' progres '+e.name):'';
 return '<section class="manual-card" aria-label="Progres manual '+esc(e.name)+'"><div class="manual-top"><span>Progres aktivitas · manual</span>'+action+'</div>'+
 '<div class="manual-values"><span>Target: <b>'+ (v?esc(manualNumber(v.target,v.unit)):'—')+'</b></span><span>Realisasi: <b>'+ (v?esc(manualNumber(v.actual,v.unit)):'—')+'</b></span></div>'+
 badge(r.error?'Data tidak dapat dibaca':a.label,r.error?'s4':a.kind)+
 (v?'<div class="manual-ratio"><b>'+esc(ManualProgress.formatRatio(a.ratio*100))+'</b> target</div><progress max="1" value="'+Math.min(1,a.ratio)+'" aria-label="'+esc('Capaian '+ManualProgress.formatRatio(a.ratio*100))+'"></progress>':'<div class="manual-empty-track" aria-hidden="true"></div>')+
 '<small class="manual-source">'+esc(manualSource())+(v&&r.updatedAt?' · Diperbarui '+esc(new Date(r.updatedAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'short',timeStyle:'short'}))+' WIB':'')+'</small></section>';
}
function manualStats(y,entries=typeof programEntries==='function'?programEntries(y):data.programDocuments?.[y]?.entries||[]){
 const list=entries.filter(e=>ManualProgress.eligible(y,e)),cfg=manualConfig();
 const s=ManualProgress.summarize(list.map(e=>cfg.enabled?manualRecord(y,e):{error:true}));
 s.documents=list.reduce((n,e)=>n+(Number.isInteger(e.documentCount)?e.documentCount:0),0);
 s.docsChecked=list.filter(e=>Number.isInteger(e.documentCount)).length;
 s.folderCount=list.filter(e=>!e.custom).length;
 return s;
}
function manualAverage(s){
 return s.mean===null?'—':ManualProgress.formatRatio(s.mean*100);
}
function manualLower(s){
 return s.reported&&s.count?s.sum/s.count:null;
}
function manualLowerText(s){
 const lower=manualLower(s);return lower===null?'—':ManualProgress.formatRatio(lower*100);
}
function manualYearSummary(y,entries){
 const s=manualStats(y,entries);if(!s.count)return '';
 return '<div class="manual-summary"><div><small>Progres tercatat dari rencana</small><strong>'+esc(manualLowerText(s))+'</strong></div><div><small>Aktivitas dilaporkan</small><strong>'+s.reported+' / '+s.count+'</strong></div><div><small>Target tercapai / terlampaui</small><strong>'+s.reached+'</strong></div><p>'+s.missing+' belum diisi'+(s.errors?' · '+s.errors+' tidak dapat diperiksa':'')+' · '+esc(manualSource())+' · Rata-rata terlapor '+esc(manualAverage(s))+' · Tidak mengubah indikator logframe.</p></div>';
}
function manualOverview(){
 const years=['1','2','3','4'],stats=years.map(y=>manualStats(y));
 const total=stats.reduce((a,b)=>({count:a.count+b.count,reported:a.reported+b.reported,reached:a.reached+b.reached,missing:a.missing+b.missing,errors:a.errors+b.errors,sum:a.sum+b.sum,documents:a.documents+b.documents,docsChecked:a.docsChecked+b.docsChecked,folderCount:a.folderCount+b.folderCount}),{count:0,reported:0,reached:0,missing:0,errors:0,sum:0,documents:0,docsChecked:0,folderCount:0});
 total.mean=total.reported?total.sum/total.reported:null;
 const cards=years.map((y,i)=>{const s=stats[i];return '<article class="year-card manual-year"><div class="year-head"><h3>Tahun '+y+'</h3>'+badge(!s.count?'Belum ada rencana':s.errors?'Periksa data':s.reported===s.count?'Pelaporan lengkap':'Pelaporan belum lengkap',s.count&&s.reported===s.count?'s3':'s0')+'</div><span class="year-kicker">Progres tercatat dari rencana</span><strong class="year-value">'+esc(manualLowerText(s))+'</strong>'+(manualLower(s)===null?'<div class="manual-empty-track"></div>':'<progress max="1" value="'+manualLower(s)+'" aria-label="Progres tercatat '+esc(manualLowerText(s))+'"></progress>')+'<div class="year-lines"><span>Rata-rata terlapor <b>'+esc(manualAverage(s))+'</b></span><span>Aktivitas dilaporkan <b>'+s.reported+' / '+s.count+'</b></span><span>Target tercapai <b>'+s.reached+'</b></span><span>Belum diisi <b>'+s.missing+'</b></span>'+(s.errors?'<span>Tidak dapat diperiksa <b>'+s.errors+'</b></span>':'')+'<span>Berkas terlihat <b>'+(s.docsChecked?s.documents:'—')+'</b></span><span>Folder diperiksa <b>'+s.docsChecked+' / '+s.folderCount+'</b></span></div><div class="actions wrap">'+btn('year:'+y,'Lihat aktivitas','border')+'</div></article>'}).join('');
 return panel('Ringkasan progres manual · seluruh tahun','<div class="manual-portfolio"><div class="portfolio-progress"><small>Progres tercatat dari seluruh rencana</small><strong>'+esc(manualLowerText(total))+'</strong>'+(manualLower(total)===null?'<div class="manual-empty-track"></div>':'<progress max="1" value="'+manualLower(total)+'" aria-label="Progres tercatat '+esc(manualLowerText(total))+'"></progress>')+'<span>'+total.reported+' dari '+total.count+' aktivitas terdaftar telah dilaporkan · Rata-rata terlapor '+esc(manualAverage(total))+'</span></div><div><small>Aktivitas terdaftar</small><strong>'+total.count+'</strong><span>Seluruh tahun program</span></div><div><small>Target tercapai</small><strong>'+total.reached+'</strong><span>Termasuk melampaui target</span></div><div><small>Belum diisi</small><strong>'+total.missing+'</strong><span>'+(total.errors?total.errors+' tidak dapat diperiksa':'Nilai kosong bukan 0%')+'</span></div></div><p class="desc manual-document-total">Berkas terlihat: '+(total.docsChecked?total.documents:'—')+' · '+total.docsChecked+' dari '+total.folderCount+' folder diperiksa. Isi dan mutu dokumen belum diverifikasi.</p><div class="year-grid">'+cards+'</div><p class="desc">Progres tercatat = jumlah capaian terlapor (maksimum 100% per aktivitas) dibagi seluruh aktivitas terdaftar, yaitu batas bawah capaian yang dapat didokumentasikan. Rata-rata terlapor hanya memakai aktivitas yang sudah diisi. Nilai kosong tetap tidak diketahui; jika seluruh nilai kosong, tampil —. Tahun tanpa rencana terdaftar tidak dihitung. Unggahan dokumen bukan bukti kuantitatif progres: nilai realisasi berubah hanya saat disimpan. '+esc(manualSource())+'</p>','','manual-overview');
}
function manualEditor(y,id){
 const e=manualEntry(y,id),cfg=manualConfig();
 if(!cfg.canEdit||!ManualProgress.eligible(y,e))return notify('Pengisian progres belum tersedia.');
 const r=manualRecord(y,e);if(r.error)return notify('Data progres tidak dapat dibaca.');
 const v=r.value,mode=v?.mode||'percent';
 const legacy=v?.mode==='percent'&&v.actual%10!==0;
 const choices=[['','Pilih persentase…'],...Array.from({length:11},(_,i)=>[String(i*10),i*10+'%'])];
 if(legacy)choices.push([String(v.actual),v.actual+'% (nilai lama — pilih kelipatan 10%)']);
 openDrawer('Pengisian progres aktivitas','<p class="crumb">Tahun '+esc(y)+' · Outcome '+esc(e.outcome||'—')+'</p><h3>'+esc(yearTwoActivity(y,e)?.activityTitle||e.name)+'</h3>'+
 '<form id="manualProgressForm" data-year="'+esc(y)+'" data-key="'+esc(id)+'" data-revision="'+r.revision+'">'+
 '<label>Metode pengisian<select name="manualMode">'+options([['percent','Pilih persentase (kelipatan 10%)'],['quantity','Target dan realisasi (jumlah / satuan)']],mode)+'</select></label>'+
 '<div data-manual-mode="percent"'+(mode==='percent'?'':' hidden')+'><label>Target <input value="100%" disabled></label><label>Realisasi<select name="manualPercent" '+(mode==='percent'?'required':'disabled')+'>'+options(choices,mode==='percent'&&v?String(v.actual):'')+'</select></label></div>'+
 '<div data-manual-mode="quantity"'+(mode==='quantity'?'':' hidden')+'><label>Satuan<input name="manualUnit" maxlength="60" placeholder="Contoh: orang, sesi, hektar" value="'+esc(mode==='quantity'?v.unit:'')+'" '+(mode==='quantity'?'required':'disabled')+'></label><label>Target<input type="number" name="manualTarget" min="0.001" max="1000000000" step="any" value="'+esc(mode==='quantity'?v.target:'')+'" '+(mode==='quantity'?'required':'disabled')+'></label><label>Realisasi<input type="number" name="manualActual" min="0" max="1000000000" step="any" value="'+esc(mode==='quantity'?v.actual:'')+'" '+(mode==='quantity'?'required':'disabled')+'></label></div>'+
 '<div class="manual-preview" role="status" aria-live="polite"></div><p class="manual-source">'+esc(manualSource())+' Nilai manual terpisah dari data resmi.</p><p class="manual-error" role="alert"></p>'+
 '<div class="actions wrap"><button class="primary" type="submit">Simpan progres</button>'+btn('close','Batal','border')+(v?btn('manualReset:'+y+':'+id,'Kosongkan nilai','text'):'')+'</div></form>');
 manualPreview(document.querySelector('#manualProgressForm'));
}
function manualValue(form){
 const get=n=>form.elements[n].value;
 if(get('manualMode')==='percent'){
  const p=get('manualPercent');if(p==='')throw Error('Pilih persentase realisasi.');
  return ManualProgress.validate({mode:'percent',target:100,actual:Number(p),unit:'%'},true);
 }
 const target=get('manualTarget'),actual=get('manualActual');
 if(!target||!actual)throw Error('Lengkapi target dan realisasi.');
 return ManualProgress.validate({mode:'quantity',target:Number(target),actual:Number(actual),unit:get('manualUnit')});
}
function manualPreview(form){
 const mode=form.elements.manualMode.value;
 for(const box of form.querySelectorAll('[data-manual-mode]')){
  box.hidden=box.dataset.manualMode!==mode;
  for(const field of box.querySelectorAll('[name]')){field.disabled=box.hidden;field.required=!box.hidden;}
 }
 const preview=form.querySelector('.manual-preview');
 try{
  const v=manualValue(form),a=ManualProgress.assess(v);
  preview.innerHTML='<div class="manual-values"><span>Target: <b>'+esc(manualNumber(v.target,v.unit))+'</b></span><span>Realisasi: <b>'+esc(manualNumber(v.actual,v.unit))+'</b></span></div>'+badge(a.label,a.kind)+'<div class="manual-ratio"><b>'+esc(ManualProgress.formatRatio(a.ratio*100))+'</b> target</div><progress max="1" value="'+Math.min(1,a.ratio)+'" aria-label="Pratinjau capaian"></progress>';
 }catch{preview.textContent='Lengkapi pengisian untuk melihat capaian.'}
 form.querySelector('.manual-error').textContent='';
}
let manualSaving=false;
async function manualSave(form,reset=false){
 if(manualSaving)return;
 const {year:y,key,revision}=form.dataset;
 const error=form.querySelector('.manual-error');
 try{
  if(!manualConfig().canEdit||!ManualProgress.eligible(y,manualEntry(y,key)))throw Error('Pengisian tidak tersedia.');
  const v=reset?null:manualValue(form);
  manualSaving=true;
  form.querySelectorAll('button').forEach(b=>b.disabled=true);
  if(data.mode==='demo') ManualProgress.writeLocal(localStorage,y,key,v,Number(revision));
  else {
   const res=await fetch('/api/manual-progress/'+encodeURIComponent(y)+'/'+encodeURIComponent(key),{method:'PUT',headers:{'X-Waves':'1','Content-Type':'application/json'},body:JSON.stringify({value:v,expectedRevision:Number(revision)}),cache:'no-store'});
   const result=await res.json();if(!res.ok)throw Error(result.detail||'Penyimpanan gagal.');
   if(!data?.manualProgress)throw Error('Sesi berakhir. Muat ulang untuk memastikan hasil.');
   data.manualProgress.records[ManualProgress.key(y,key)]=result;
  }
  if(dialog.contains(form))dialog.close();
  render();notify(reset?'Progres dikosongkan.':'Progres berhasil disimpan.');
 }catch(e){error.textContent=e.message||'Progres tidak tersimpan.';}
 finally{manualSaving=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);}
}
function manualReset(y,key){
 const form=document.querySelector('#manualProgressForm');
 if(!form||form.dataset.year!==y||form.dataset.key!==key)return;
 if(window.confirm('Kosongkan target dan realisasi manual untuk aktivitas ini?'))manualSave(form,true);
}
if(typeof module!=='undefined')module.exports=ManualProgress;
