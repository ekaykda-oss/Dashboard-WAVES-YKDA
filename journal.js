'use strict';
// Narrative meeting fields are independent of the numeric indicator used by the Gantt chart.
const minuteFields=[
 ['activityProgress','Activity Progress','Perkembangan pelaksanaan kegiatan'],
 ['expectedOutput','Expected Output','Hasil yang diharapkan'],
 ['outputProgress','Output Progress','Hasil yang sudah dicapai'],
 ['updates','Updates','Informasi atau keputusan baru'],
 ['nextSteps','Next Steps','Tindak lanjut yang disepakati']
];
const riskHeadings=['Nomor','Category','Bottleneck / Issue','Root Cause','Follow-up Action','PIC & Deadline'];
const riskTitle='Bottlenecks, Risks & Indicator-At-Risk';
Object.assign(symbols,{
 risks:'M12 3 1.8 20.5h20.4L12 3ZM12 9v5m0 3h.01',
 notes:'M9 5H5v16h14V5h-4M9 3h6v4H9ZM8 11h8M8 15h6',
 history:'M3 12a9 9 0 1 0 3-6L3 9M3 4v5h5M12 7v5l3.7 2'
});
const newKey=()=>crypto.randomUUID().replaceAll('-','');
const minuteOrder=(a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt)||b.key.localeCompare(a.key);
let historyById=new Map();
function indexJournal(){
 historyById=new Map();
 for(const m of Object.values(state.minutes||{}).sort(minuteOrder)){
  if(!historyById.has(m.id))historyById.set(m.id,[]);
  historyById.get(m.id).push(m);
 }
}
const notesFor=id=>historyById.get(id)||[];
function minuteControls(e){
 const list=notesFor(e.id);
 return '<div class="note-actions">'+btn('minute:'+e.id,icon('add',15)+'Notulensi','new-note','Tambah notulensi untuk '+e.name)+
 (list.length?btn('history:'+e.id,icon('history',15)+'Riwayat ('+list.length+')','note-history','Riwayat rapat untuk '+e.name):'')+'</div>';
}
function minuteColumns(e){
 const latest=notesFor(e.id)[0];
 const when=latest?btn('history:'+e.id,icon('calendar',15)+esc(dateText(latest.date)),'note-history','Buka riwayat rapat'):'Belum ada rapat';
 return '<td class="note-date" data-label="Rapat terakhir">'+when+'</td>'+minuteFields.map(([key,label])=>
  '<td class="narrative" data-label="'+label+'">'+(latest?.[key]?btn('history:'+e.id,esc(latest[key]),'note-excerpt'):'<span class="no-copy">—</span>')+'</td>'
 ).join('');
}
function minutesPanel(e){
 const list=notesFor(e.id);
 return '<div class="meeting-head"><h3>Notulensi rapat</h3>'+btn('minute:'+e.id,icon('add',16)+'Tambah notulensi','border')+'</div>'+
 (list.length?'<p>'+btn('history:'+e.id,icon('history',17)+'Riwayat ('+list.length+') · '+esc(dateText(list[0].date)),'text')+'</p>':'<p>Belum ada catatan rapat.</p>');
}
function historyDrawer(e){
 const list=notesFor(e.id);
 const entries=list.map(m=>'<section class="minute-entry"><div class="meeting-head"><h3>'+esc(dateText(m.date))+'</h3>'+
 '<div class="actions wrap">'+btn('editMinute:'+m.key,icon('edit',16)+'Edit','border','Edit notulensi '+dateText(m.date))+
 btn('askDeleteMinute:'+m.key,icon('trash',16)+'Hapus','border danger','Hapus notulensi '+dateText(m.date))+'</div></div>'+
 '<small>Diperbarui '+esc(stamp(m.updatedAt))+'</small><dl>'+minuteFields.map(([k,label])=>'<dt>'+label+'</dt><dd>'+fmt(m[k])+'</dd>').join('')+'</dl></section>').join('');
 openDrawer('Riwayat rapat ('+list.length+')','<p class="crumb">'+esc(pathName(e))+'</p>'+btn('minute:'+e.id,icon('add',16)+'Tambah notulensi','primary')+entries);
}
function confirmMinuteDeletion(m){
 const e=findRow(m.id);
 const preview=minuteFields.map(([k])=>m[k]).find(Boolean)||'';
 openDrawer('Hapus notulensi ini?','<p class="crumb">'+esc(pathName(e))+'</p><h3>'+esc(dateText(m.date))+'</h3>'+
  '<p class="journal-help">'+esc(preview.length>180?preview.slice(0,180)+'…':preview)+'</p>'+
  '<p>Notulensi ini akan dihapus permanen dari riwayat seluruh tim. Aktivitas dan notulensi lain tetap tersimpan.</p>'+
  '<p class="err" role="alert"></p><div class="actions wrap">'+btn('history:'+e.id,'Batal','border')+
  btn('deleteMinute:'+m.key,'Hapus notulensi','primary danger')+'</div>');
}
const multi=(key,label,value,hint,required=false)=>'<label>'+esc(label)+'<textarea rows="3" maxlength="1600" name="'+key+'" placeholder="'+attr(hint)+'" '+(required?'required':'')+'>'+esc(value)+'</textarea></label>';
const formBottom=label=>'<p class="err" role="alert"></p><div class="actions wrap">'+saveButton(label)+btn('close','Batal','border')+'</div>';
const journalAttrs=record=>' data-key="'+(record?.key||newKey())+'" data-version="'+(record?.version||0)+'"';
function minuteEditor(e,m){
 if(!e)return;
 openDrawer(m?'Edit notulensi':'Tambah notulensi','<form id="minuteForm" data-id="'+attr(e.id)+'"'+journalAttrs(m)+'>'+
 '<p class="crumb">'+esc(pathName(e))+'</p>'+
 labelInput('Tanggal rapat','date',m?.date||jakarta(),10,'type="date" min="1900-01-01" max="2100-12-31" required')+
 '<p class="journal-help">Isi setidaknya satu kolom. Catatan ini tidak mengubah persentase progres kegiatan.</p>'+
 minuteFields.map(([key,label,hint])=>multi(key,label,m?.[key],hint)).join('')+formBottom('Simpan notulensi')+'</form>');
}
const riskList=()=>Object.values(state.risks||{}).filter(r=>(!programFilter||!r.year||r.year===programFilter)&&
 [r.number,r.category,r.issue,r.cause,r.followUp,r.pic,r.deadline].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>a.number-b.number);
function riskPage(){
 const list=riskList();
 const body=list.map(r=>{
  const cells=['<strong>'+r.number+'</strong>','<span class="category">'+esc(r.category)+'</span><small>'+(r.year?'Tahun '+r.year:'Lintas tahun')+'</small>',
  esc(r.issue),fmt(r.cause),fmt(r.followUp),'<strong>'+fmt(r.pic)+'</strong><small>'+esc(r.deadline?dateText(r.deadline):'Tanpa tenggat')+'</small>'];
  return '<tr>'+cells.map((v,i)=>'<td data-label="'+riskHeadings[i]+'">'+v+'</td>').join('')+
  '<td>'+btn('editRisk:'+r.key,icon('edit',16)+'Edit','border','Edit entri nomor '+r.number)+'</td></tr>';
 }).join('');
 return panel('Daftar kendala dan risiko ('+list.length+')',
  '<div class="risk-sub">'+(query?btn('clearQuery',esc(query)+' '+icon('close',14),'border','Hapus pencarian'):'')+
   '<span>Entri lintas tahun ditampilkan pada setiap tahun program.</span></div>'+
   table([...riskHeadings,'Tindakan'],body,'risk-table')+
   (list.length?'':empty(query||programFilter?'Tidak ada entri yang cocok dengan filter ini.':'Belum ada entri. Pilih Tambah entri untuk mencatat kendala atau risiko.')),
   '<div class="actions wrap">'+scopeControl(programFilter)+btn('newRisk',icon('add',17)+'Tambah entri','primary')+'</div>','risk-panel');
}
function riskEditor(r){
 openDrawer(r?'Edit entri nomor '+r.number:'Tambah entri','<form id="riskForm"'+journalAttrs(r)+'>'+
 '<p class="crumb">'+esc(riskTitle)+'</p><label>Tahun program'+choose('year',[['','Lintas tahun'],...years.map(y=>[y,'Tahun '+y])],r?.year??programFilter,'Tahun program')+'</label>'+
 '<label>Category<input name="category" maxlength="100" required list="riskChoices" placeholder="Pilih atau tulis kategori"><datalist id="riskChoices"><option value="Bottleneck"><option value="Risk"><option value="Indicator-At-Risk"></datalist></label>'+
 multi('issue','Bottleneck / Issue',r?.issue,'Kendala, risiko, atau indikator yang perlu ditangani',true)+
 multi('cause','Root Cause',r?.cause,'Penyebab utama')+multi('followUp','Follow-up Action',r?.followUp,'Tindakan yang disepakati')+
 labelInput('PIC','pic',r?.pic,160)+labelInput('Deadline','deadline',r?.deadline,10,'type="date" min="1900-01-01" max="2100-12-31"')+
 '<small>Nomor ditetapkan otomatis. Category dan Bottleneck / Issue wajib diisi.</small>'+formBottom('Simpan entri')+'</form>');
 if(r)$('#riskForm').elements.namedItem('category').value=r.category;
}
function saveJournalForm(form,field){
 const minute=form.id==='minuteForm';
 const keys=minute?['date',...minuteFields.map(([k])=>k)]:['year','category','issue','cause','followUp','pic','deadline'];
 const value=Object.fromEntries(keys.map(k=>[k,field(k)]));
 if(minute&&!minuteFields.some(([k])=>value[k]))throw Error('Isi minimal satu kolom notulensi.');
 if(!minute&&(!value.category||!value.issue))throw Error('Lengkapi Category dan Bottleneck / Issue.');
 const body={key:form.dataset.key,version:Number(form.dataset.version),value};
 if(minute)body.id=form.dataset.id;
 return commit(minute?'saveMinute':'saveRisk',body,minute?'Notulensi tersimpan.':'Entri tersimpan.');
}
function journalExport(items){
 if(page==='risks'&&!year)return [[...riskHeadings.slice(0,-1),'PIC','Deadline','Tahun program'],...riskList().map(r=>[r.number,r.category,r.issue,r.cause,r.followUp,r.pic,r.deadline,r.year||'Lintas tahun'])];
 const withMinutes=page==='list'||!!year;
 const headings=['Tahun','Jenis','Induk','Nama','Kode','PIC','Mulai','Selesai','Progres','Lampiran'];
 if(withMinutes)headings.push('Tanggal rapat',...minuteFields.map(([,label])=>label));
 const grid=[headings];
 for(const e of items){
  const base=[e.year,types[e.type],e.trail.join(' / '),e.name,e.code,e.pic,e.start,e.end,programProgress(e.year,e).label,records(e.id).length];
  if(!withMinutes){grid.push(base);continue}
  const list=notesFor(e.id);
  for(const m of list.length?list:[null])grid.push([...base,m?.date,...minuteFields.map(([k])=>m?.[k])]);
 }
 return grid;
}
