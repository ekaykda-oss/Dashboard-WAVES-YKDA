'use strict';
// Manual activity progress is independent of workbook / logframe indicators.
const ManualProgress=(()=>{
 const PREFIX='waves.dashboard.manual-progress.v1:';
 const max=1e9;
 const key=(y,id)=>String(y)+':'+String(id);
 const eligible=(y,e)=>['1','2'].includes(String(y))&&!!e&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(e.key)&&!e.key.startsWith('existing-');
 function validate(value){
  if(!value||!['percent','quantity'].includes(value.mode))throw Error('Pilih metode pengisian.');
  const {mode,target,actual,unit}=value;
  if(!Number.isFinite(target)||target<=0||target>max||!Number.isFinite(actual)||actual<0||actual>max||target<.001)throw Error('Target harus positif (minimal 0,001) dan realisasi tidak boleh negatif. Maksimum 1 miliar.');
  if(typeof unit!=='string'||!unit.trim()||unit.trim().length>60||/[\x00-\x1f\x7f]/.test(unit))throw Error('Masukkan satuan yang valid (1–60 karakter).');
  if(mode==='percent'&&(target!==100||unit!=='%'||actual>100||!Number.isInteger(actual)))throw Error('Pilih persentase bulat 0–100%.');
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
  const record={value:value===null?null:validate(value),revision:old.revision+1,updatedAt:new Date().toISOString()};
  storage.setItem(PREFIX+key(y,id),JSON.stringify(record));
  return record;
 }
 return {PREFIX,key,eligible,validate,formatRatio,assess,readLocal,writeLocal};
})();

function manualEntry(y,key){
 return data.programDocuments?.[y]?.entries?.find(e=>e.key===key);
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
function manualYearSummary(y,entries){
 const list=entries.filter(e=>ManualProgress.eligible(y,e));if(!list.length)return '';
 const values=list.map(e=>manualRecord(y,e).value),reported=values.filter(Boolean).length,reached=values.filter(v=>v&&v.actual>=v.target).length;
 return '<div class="manual-summary"><div><small>Progres manual terisi</small><strong>'+reported+' / '+list.length+'</strong></div><div><small>Target tercapai / terlampaui</small><strong>'+reached+'</strong></div><div><small>Belum diisi</small><strong>'+(list.length-reported)+'</strong></div><p>'+esc(manualSource())+' Tidak mengubah realisasi tracker Excel atau indikator logframe.</p></div>';
}
function manualEditor(y,id){
 const e=manualEntry(y,id),cfg=manualConfig();
 if(!cfg.canEdit||!ManualProgress.eligible(y,e))return notify('Pengisian progres belum tersedia.');
 const r=manualRecord(y,e);if(r.error)return notify('Data progres tidak dapat dibaca.');
 const v=r.value,mode=v?.mode||'percent';
 const choices=[['','Pilih persentase…'],...Array.from({length:101},(_,i)=>[String(i),i+'%'])];
 openDrawer('Pengisian progres aktivitas','<p class="crumb">Tahun '+esc(y)+' · Outcome '+esc(e.outcome||'—')+'</p><h3>'+esc(yearTwoActivity(y,e)?.activityTitle||e.name)+'</h3>'+
 '<form id="manualProgressForm" data-year="'+esc(y)+'" data-key="'+esc(id)+'" data-revision="'+r.revision+'">'+
 '<label>Metode pengisian<select name="manualMode">'+options([['percent','Pilih persentase (0–100%)'],['quantity','Target dan realisasi (jumlah / satuan)']],mode)+'</select></label>'+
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
  return ManualProgress.validate({mode:'percent',target:100,actual:Number(p),unit:'%'});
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
