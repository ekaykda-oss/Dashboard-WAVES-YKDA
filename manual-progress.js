'use strict';
// Manual activity progress is independent of workbook / logframe indicators.
const ManualProgress=(()=>{
 const PREFIX='waves.dashboard.manual-progress.v1:';
 const max=1e9;
 const key=(y,id)=>String(y)+':'+String(id);
 const eligible=(y,e)=>['1','2','3','4'].includes(String(y))&&!!e&&!e.optional&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(e.key)&&!e.key.startsWith('existing-');
 function validate(value,writing=false){
  if(!value||!['percent','quantity'].includes(value.mode))throw Error(tr('Pilih metode pengisian.'));
  const {mode,target,actual,unit}=value;
  if(!Number.isFinite(target)||target<=0||target>max||!Number.isFinite(actual)||actual<0||actual>max||target<.001)throw Error(tr('Target harus positif (minimal 0,001) dan realisasi tidak boleh negatif. Maksimum 1 miliar.'));
  if(typeof unit!=='string'||!unit.trim()||unit.trim().length>60||/[\x00-\x1f\x7f]/.test(unit))throw Error(tr('Masukkan satuan yang valid (1–60 karakter).'));
  if(mode==='percent'&&(target!==100||unit!=='%'||actual>100||!Number.isInteger(actual)))throw Error(tr('Pilih persentase bulat 0–100%.'));
  if(writing&&mode==='percent'&&actual%10!==0)throw Error(tr('Pilih kelipatan 10% (0%, 10%, …, 100%).'));
  if(mode==='quantity'&&unit.trim()==='%')throw Error(tr('Gunakan metode persentase untuk satuan %.'));
  return {mode,target,actual,unit:unit.trim()};
 }
 function formatRatio(n){
  // Avoid rounding 99.999% to an apparently achieved 100%.
  if(n>0&&n<.01)return L('<0,01%','<0.01%');
  if(n<100&&n>99.99)return L('>99,99%','>99.99%');
  if(n>100&&n<100.01)return '>100%';
  return n.toLocaleString(locale(),{maximumFractionDigits:2})+'%';
 }
 function assess(value){
  if(!value)return {label:tr('Belum diisi'),kind:'s0',ratio:null};
  const v=validate(value),ratio=v.actual/v.target;
  return {label:v.actual>v.target?tr('Melampaui target'):v.actual===v.target?tr('Tercapai'):tr('Belum tercapai'),kind:v.actual>=v.target?'s3':'s2',ratio};
 }
 function readLocal(storage,y,id){
  const raw=storage.getItem(PREFIX+key(y,id));if(raw===null)return {value:null,revision:0};
  const record=JSON.parse(raw);
  if(!record||!Number.isInteger(record.revision)||record.revision<1||typeof record.updatedAt!=='string')throw Error(tr('Data tersimpan tidak dapat dibaca.'));
  return {...record,value:record.value===null?null:validate(record.value)};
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
 return {PREFIX,key,eligible,validate,formatRatio,assess,readLocal,summarize};
})();

function manualEntry(y,k){return findRow(y+':'+k)}
function manualConfig(){return {enabled:!!session,canEdit:!!session}}
function manualRecord(y,e){return {value:e.progress||null,revision:state.revision,updatedAt:e.reportedAt}}
function manualSource(){return tr('Progres yang disimpan dapat dilihat oleh tim.')}
function manualNumber(value,unit){
 const str=value.toLocaleString(locale(),{maximumFractionDigits:10});
 return str+(unit==='%'?'%':' '+unit);
}
function manualCard(y,e,showButton=true){
 if(!ManualProgress.eligible(y,e))return '';
 const cfg=manualConfig(),r=manualRecord(y,e),v=r.value,a=ManualProgress.assess(v);
 const action=cfg.canEdit&&showButton&&!r.error?btn('manualEdit:'+y+':'+e.key,v?tr('Ubah progres'):tr('Isi progres'),'border manual-button', (v?tr('Ubah'):tr('Isi'))+tr(' progres ')+e.name):'';
 return '<section class="manual-card" aria-label="'+tr('Progres manual ')+esc(e.name)+'"><div class="manual-top"><span>'+tr('Progres aktivitas · manual')+'</span>'+action+'</div>'+
 '<div class="manual-values"><span>Target: <b>'+ (v?esc(manualNumber(v.target,v.unit)):'—')+'</b></span><span>'+tr('Realisasi: ')+'<b>'+ (v?esc(manualNumber(v.actual,v.unit)):'—')+'</b></span></div>'+
 badge(r.error?tr('Data tidak dapat dibaca'):a.label,r.error?'s4':a.kind)+
 (v?'<div class="manual-ratio"><b>'+esc(ManualProgress.formatRatio(a.ratio*100))+'</b> target</div><progress max="1" value="'+Math.min(1,a.ratio)+'" aria-label="'+esc(tr('Capaian ')+ManualProgress.formatRatio(a.ratio*100))+'"></progress>':'<div class="manual-empty-track" aria-hidden="true"></div>')+
 '<small class="manual-source">'+esc(manualSource())+(v&&r.updatedAt?tr(' · Diperbarui ')+esc(new Date(r.updatedAt).toLocaleString(locale(),{timeZone:'Asia/Jakarta',dateStyle:'short',timeStyle:'short'}))+' WIB':'')+'</small></section>';
}
function manualEditor(y,id){
 const e=manualEntry(y,id),cfg=manualConfig();
 if(!cfg.canEdit||!ManualProgress.eligible(y,e))return notify(tr('Pengisian progres belum tersedia.'));
 const r=manualRecord(y,e);if(r.error)return notify(tr('Data progres tidak dapat dibaca.'));
 const v=r.value,mode=v?.mode||'percent';
 const legacy=v?.mode==='percent'&&v.actual%10!==0;
 const choices=[['',tr('Pilih persentase…')],...Array.from({length:11},(_,i)=>[String(i*10),i*10+'%'])];
 if(legacy)choices.push([String(v.actual),v.actual+tr('% (nilai lama — pilih kelipatan 10%)')]);
 openDrawer(tr('Pengisian progres aktivitas'),'<p class="crumb">'+tr('Tahun ')+esc(y)+' · Outcome '+esc(e.outcome||'—')+'</p><h3>'+esc(e.activityTitle||e.name)+'</h3>'+
 '<form id="manualProgressForm" data-year="'+esc(y)+'" data-key="'+esc(id)+'" data-revision="'+r.revision+'">'+
 '<label>'+tr('Metode pengisian')+'<select name="manualMode">'+options([['percent',tr('Pilih persentase (kelipatan 10%)')],['quantity',tr('Target dan realisasi (jumlah / satuan)')]],mode)+'</select></label>'+
 '<div data-manual-mode="percent"'+(mode==='percent'?'':' hidden')+'><label>Target <input value="100%" disabled></label><label>'+tr('Realisasi')+'<select name="manualPercent" '+(mode==='percent'?'required':'disabled')+'>'+options(choices,mode==='percent'&&v?String(v.actual):'')+'</select></label></div>'+
 '<div data-manual-mode="quantity"'+(mode==='quantity'?'':' hidden')+'><label>'+tr('Satuan')+'<input name="manualUnit" maxlength="60" placeholder="'+tr('Contoh: orang, sesi, hektar')+'" value="'+esc(mode==='quantity'?v.unit:'')+'" '+(mode==='quantity'?'required':'disabled')+'></label><label>Target<input type="number" name="manualTarget" min="0.001" max="1000000000" step="any" value="'+esc(mode==='quantity'?v.target:'')+'" '+(mode==='quantity'?'required':'disabled')+'></label><label>'+tr('Realisasi')+'<input type="number" name="manualActual" min="0" max="1000000000" step="any" value="'+esc(mode==='quantity'?v.actual:'')+'" '+(mode==='quantity'?'required':'disabled')+'></label></div>'+
 '<div class="manual-preview" role="status" aria-live="polite"></div><p class="manual-source">'+esc(manualSource())+'</p><p class="manual-error" role="alert"></p>'+
 '<div class="actions wrap"><button class="primary" type="submit">'+tr('Simpan progres')+'</button>'+btn('close',tr('Batal'),'border')+(v?btn('manualReset:'+y+':'+id,tr('Kosongkan nilai'),'text'):'')+'</div></form>');
 manualPreview(document.querySelector('#manualProgressForm'));
}
function manualValue(form){
 const get=n=>form.elements[n].value;
 if(get('manualMode')==='percent'){
  const p=get('manualPercent');if(p==='')throw Error(tr('Pilih persentase realisasi.'));
  return ManualProgress.validate({mode:'percent',target:100,actual:Number(p),unit:'%'},true);
 }
 const target=get('manualTarget'),actual=get('manualActual');
 if(!target||!actual)throw Error(tr('Lengkapi target dan realisasi.'));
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
  preview.innerHTML='<div class="manual-values"><span>Target: <b>'+esc(manualNumber(v.target,v.unit))+'</b></span><span>'+tr('Realisasi: ')+'<b>'+esc(manualNumber(v.actual,v.unit))+'</b></span></div>'+badge(a.label,a.kind)+'<div class="manual-ratio"><b>'+esc(ManualProgress.formatRatio(a.ratio*100))+'</b> target</div><progress max="1" value="'+Math.min(1,a.ratio)+'" aria-label="'+tr('Pratinjau capaian')+'"></progress>';
 }catch{preview.textContent=tr('Lengkapi pengisian untuk melihat capaian.')}
 form.querySelector('.manual-error').textContent='';
}
