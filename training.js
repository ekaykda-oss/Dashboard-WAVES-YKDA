'use strict';

// A row represents attendance by one participant group at one event.
const trainingGender=g=>g==='F'?L('Perempuan','Female'):L('Laki-laki','Male');
const trainingYear=y=>tr('Tahun ')+y;
const trainingTitle=()=>L('Tambah pelatihan','Add training');
const trainingAttachment=()=>L('Dokumen pendukung','Supporting documents');
const trainingHeadings=()=>[L('Kode Kegiatan','Activity Code'),L('Nama Kegiatan','Activity Name'),
 L('Tanggal Kegiatan','Activity Date'),'Target',L('Progres','Progress'),'Achievement',L('Jenis Kelamin','Gender'),trainingAttachment()];
const trainingRate=r=>r.achievement??(r.target>0?100*r.progress/r.target:null);
const trainingPct=r=>trainingRate(r)==null?'—':number(trainingRate(r),2)+'%';
const trainingURL=f=>/^[a-zA-Z0-9_-]+$/.test(f.driveId||'')?'https://drive.google.com/file/d/'+f.driveId+'/view':'';
function trainingList(){
 const q=query.toLocaleLowerCase(locale());
 return Object.values(state.trainings||{}).filter(r=>(!programFilter||r.year===programFilter)&&
  [r.code,r.name,r.date,dateText(r.date),trainingGender(r.gender),trainingPct(r),...r.files.map(f=>f.name)]
    .join(' ').toLocaleLowerCase(locale()).includes(q))
  .sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt.localeCompare(a.updatedAt)||a.key.localeCompare(b.key));
}
function trainingExport(){
 return [[tr('Tahun program'),...trainingHeadings(),L('Metode','Method'),L('Tautan Drive','Drive links')],
  ...trainingList().map(r=>[r.year,r.code,r.name,r.date,r.target,r.progress,trainingPct(r),trainingGender(r.gender),
   r.files.map(f=>f.name).join('\n'),r.achievement===null?L('Otomatis','Automatic'):'Manual',r.files.map(trainingURL).join('\n')])];
}
function trainingPage(){
 const list=trainingList(),head=trainingHeadings();
 const male=list.reduce((n,r)=>n+(r.gender==='M'?r.progress:0),0);
 const female=list.reduce((n,r)=>n+(r.gender==='F'?r.progress:0),0);
 const summary='<div class="ta-totals">'+
  [[L('Total partisipasi','Total attendances'),male+female],[trainingGender('F'),female],[trainingGender('M'),male]]
   .map(([label,n])=>'<span>'+label+' <b>'+number(n)+'</b></span>').join('')+'</div>';
 const toolbar='<div class="actions wrap">'+scopeControl(programFilter)+btn('newTraining',icon('add')+trainingTitle(),'primary')+'</div>';
 const body=list.map(r=>{
  const docs=r.files.length;
  const cells=[
   '<strong>'+esc(r.code)+'</strong><small>'+trainingYear(r.year)+'</small>',
   '<b>'+esc(r.name)+'</b>'+btn('editTraining:'+r.key,icon('edit',14)+'Edit','ta-edit'),
   dateText(r.date),number(r.target),number(r.progress),
   '<span class="ta-result">'+trainingPct(r)+'</span>'+(trainingRate(r)==null?'':'<progress max="100" value="'+Math.min(100,trainingRate(r))+'" aria-label="Achievement"></progress>')+(r.achievement===null?'':'<small>Manual</small>'),
   trainingGender(r.gender),
   btn('trainingFiles:'+r.key,icon('upload',16)+L('Unggah','Upload'),'minor')+
    (docs?btn('trainingFiles:'+r.key,icon('file',14)+number(docs)+L(' berkas',docs===1?' file':' files'),'ta-edit'):'')
  ];
  return '<tr>'+cells.map((v,i)=>'<td data-label="'+head[i]+'">'+v+'</td>').join('')+'</tr>';
 }).join('');
 const count=L('Catatan pelatihan','Training records')+' <span class="ta-count">'+number(list.length)+'</span>';
 const search=query?'<div class="ta-search">'+esc(query)+btn('trainingReset',icon('close',15), 'minor',L('Hapus pencarian','Clear search'))+'</div>':'';
 return panel(count,search+summary+table(head,body,'ta-table')+
  (list.length?'':empty(query||programFilter?L('Tidak ada pelatihan yang sesuai.','No matching training records.'):L('Belum ada catatan. Pilih “Tambah pelatihan” untuk memulai.','No records yet. Select “Add training” to start.')))+
  '<p class="ta-foot">'+L('Target dan progres dalam jumlah peserta per kelompok. Peserta yang hadir di dua sesi dihitung dua kali.','Target and progress are headcounts per group. A participant attending two sessions is counted twice.')+'</p>',toolbar,'ta-panel');
}

function trainingFileField(required){
 return '<label class="ta-file">'+trainingAttachment()+(required?'':L(' (opsional)',' (optional)'))+
  '<input name="document" type="file" '+(required?'required ':'')+'accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp">'+
  '<small>'+tr('Maksimum 10 MiB per berkas. PDF, DOCX, XLSX, PPTX, CSV, TXT, JPG, PNG, atau WebP.')+'</small></label>';
}
const trainingActions=save=>'<p role="alert" class="err"></p><div class="actions">'+btn('close',tr('Batal'),'border')+saveButton(save)+'</div>';
function trainingForm(r){
 const h=trainingHeadings(),y=r?.year||programFilter,locked=!!r?.files.length;
 const qty='type="number" required min="0" max="1000000" step="1" inputmode="numeric"';
 const choices=rows.map(a=>[a.id,trainingYear(a.year)+' · '+a.name]);
 openDrawer(r?L('Edit pelatihan','Edit training'):trainingTitle(),
  '<form id="trainingForm" class="ta-form" data-key="'+(r?.key||crypto.randomUUID().replaceAll('-',''))+'" data-version="'+(r?.version||0)+'">'+
  '<p class="journal-help">'+L('Gunakan satu baris per sesi dan jenis kelamin. Isi target khusus kelompok tersebut agar target sesi tidak terhitung dua kali.','Use one row per session and gender. Enter the target for that group only to avoid double counting.')+'</p>'+
  (r?'':'<label>'+L('Isi dari aktivitas (opsional)','Fill from activity (optional)')+'<select name="prefill">'+options([['',L('Isi manual','Enter manually')],...choices],'')+'</select></label>')+
  '<div class="ta-pair">'+yearField(y,locked)+labelInput(h[0],'code',r?.code,80,'required')+'</div>'+
  (locked?'<p class="ta-lock">'+L('Tahun mengikuti lokasi dokumen di Drive.','The year is fixed to the Drive folder.')+'</p>':'')+
  labelInput(h[1],'name',r?.name,240,'required')+
  '<div class="ta-pair">'+labelInput(h[2],'date',r?.date,10,'type="date" required min="1900-01-01" max="2100-12-31"')+
  '<label>'+h[6]+'<select name="gender" required>'+options([['',L('Pilih','Select')],['M',trainingGender('M')],['F',trainingGender('F')]],r?.gender)+'</select></label></div>'+
  '<div class="ta-pair">'+labelInput(h[3]+L(' (peserta)',' (participants)'),'target',r?.target,7,qty)+labelInput(h[4]+L(' (peserta)',' (participants)'),'progress',r?.progress,7,qty)+'</div>'+
  '<div class="ta-auto">'+labelInput('Achievement (%)','achievement',r?.achievement??'',12,'type="number" min="0" max="100000000" step="0.01" inputmode="decimal" placeholder="'+L('Otomatis','Automatic')+'"')+
   '<output id="taPreview" aria-live="polite"></output></div>'+
  '<small class="ta-hint">'+L('Biarkan kosong untuk menghitung progres ÷ target × 100%. Isi angka untuk menetapkan persentase manual.','Leave blank for progress ÷ target × 100%. Enter a number to set a manual percentage.')+'</small>'+
  trainingFileField(false)+trainingActions(L('Simpan pelatihan','Save training'))+'</form>');
 trainingPreview($('#trainingForm'));
}
function trainingPreview(form){
 const read=k=>form.elements.namedItem(k).value;
 const a=read('achievement');
 const ready=Number(read('target'))>0&&read('progress')!==''&&Number(read('progress'))>=0;
 const preview=a!==''?Number(a):ready?100*Number(read('progress'))/Number(read('target')):null;
 $('#taPreview').textContent=(a!==''?'Manual':L('Otomatis','Automatic'))+' · '+(preview==null||preview<0?'—':number(preview,2)+'%');
}
function trainingPrefill(form,id){
 const r=findRow(id);
 if(!r)return;
 for(const key of ['year','code','name'])form.elements.namedItem(key).value=r[key]||'';
 form.elements.namedItem('date').value=r.start||'';
}
function trainingFiles(r){
 const links=r.files.slice().reverse().map(f=>'<div class="reference">'+icon('file')+'<div>'+
  (trainingURL(f)?'<a href="'+attr(trainingURL(f))+'" target="_blank" rel="noopener noreferrer">'+esc(f.name)+' ↗</a>':esc(f.name))+
  '<small>'+number(Math.ceil(f.bytes/1024))+' KiB · '+esc(stamp(f.at))+'</small></div></div>').join('');
 openDrawer(trainingAttachment(),
  '<p class="crumb">'+esc(trainingYear(r.year)+' · '+r.code+' · '+trainingGender(r.gender)+' · '+dateText(r.date))+'</p>'+
  '<h3>'+esc(r.name)+'</h3>'+links+'<p class="ta-hint">'+L('Akses berkas mengikuti izin Google Drive.','File access follows Google Drive permissions.')+'</p>'+
  '<form id="trainingUpload" class="ta-form" data-key="'+r.key+'" data-version="'+r.version+'">'+trainingFileField(true)+trainingActions(tr('Upload ke Google Drive'))+'</form>');
}
async function submitTraining(form,field){
 const uploadOnly=form.id==='trainingUpload';
 const body={key:form.dataset.key,version:Number(form.dataset.version)};
 if(!uploadOnly){
  const value=Object.fromEntries(['year','code','name','date','gender'].map(k=>[k,field(k)]));
  if(!value.name||!value.code)throw Error(tr('Lengkapi isian wajib.'));
  body.value={...value,target:Number(field('target')),progress:Number(field('progress')),achievement:field('achievement')===''?null:Number(field('achievement'))};
 }
 const picker=form.elements.namedItem('document'),file=picker.files[0];
 if(uploadOnly&&!file)throw Error(tr('Pilih berkas'));
 if(file){
  if(!validFile(file))throw Error(tr('Periksa format, nama, dan batas ukuran 10 MiB.'));
  const task=epoch;
  body.filename=file.name;
  body.payload=encodeBytes(new Uint8Array(await file.arrayBuffer()));
  if(task!==epoch||!form.isConnected||!dialog.open||picker.files[0]!==file)return;
 }
 return commit(uploadOnly?'trainingFile':'saveTraining',body,uploadOnly?tr('Dokumen berhasil diunggah.'):L('Pelatihan tersimpan.','Training record saved.'));
}
function trainingDocuments(){
 const attached=trainingList().filter(r=>r.files.length);
 if(!attached.length)return '';
 return panel('Training Achievement',attached.map(r=>
  '<div class="pad records">'+btn('trainingFiles:'+r.key,icon('file')+
   esc([trainingYear(r.year),r.code,r.name,dateText(r.date),trainingGender(r.gender)].join(' · '))+
   ' ('+r.files.length+')','schedule-title')+'</div>').join(''));
}
