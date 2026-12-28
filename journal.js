'use strict';
// Meeting percentages are historical snapshots. Manual programme reporting is separate.
let minuteFields,riskHeadings,riskTitle;
function setJournalLabels(){
 minuteFields=[
  ['activityProgress',L('Progres aktivitas (%)','Activity Progress (%)'),''],
  ['expectedOutput','Target Output',L('Target yang ingin dicapai','Planned output')],
  ['outputProgress',L('Progres output','Output Progress'),L('Hasil yang sudah dicapai','Outputs achieved to date')],
  ['updates',L('Pembaruan','Updates'),L('Informasi atau keputusan baru','New information or decisions')],
  ['nextSteps',L('Langkah berikutnya','Next Steps'),L('Tindak lanjut yang disepakati','Agreed next steps')]
 ];
 riskHeadings=uiLang==='en'?['Number','Category','Bottleneck / Issue','Root Cause','Follow-up Action','PIC & Deadline']:['Nomor','Kategori','Kendala / Masalah','Akar masalah','Tindak lanjut','PIC & Tenggat'];
 riskTitle=L('Kendala, risiko & indikator berisiko','Bottlenecks, Risks & Indicator-At-Risk');
}
setJournalLabels();
const meetingPct=m=>typeof m?.activityProgress==='number'?m.activityProgress:
 /^(?:[1-9]0|100)%$/.test(m?.activityProgress||'')?Number(m.activityProgress.slice(0,-1)):null;
const oldProgress=m=>m?.legacyProgress||(meetingPct(m)===null?m?.activityProgress:'')||'';
function meetingValue(m,k){
 if(k!=='activityProgress')return m?.[k];
 const x=meetingPct(m);
 return x===null?'':x+'%';
}
function meetingSelector(m){
 const pct=meetingPct(m),prior=oldProgress(m);
 const choices=[['',tr('Pilih persentase…')],...Array.from({length:10},(_,i)=>[String((i+1)*10),(i+1)*10+'%'])];
 return '<label>'+minuteFields[0][1]+choose('activityProgress',choices,pct??'',minuteFields[0][1])+'</label>'+
  (prior?'<p class="legacy-note"><b>'+L('Catatan progres sebelumnya','Previous progress note')+'</b><br>'+esc(prior)+'</p>':'');
}
function meetingCell(e,m,k){
 const pct=meetingPct(m);
 if(k==='activityProgress'&&pct!==null)return btn('history:'+e.id,'<progress max="100" value="'+pct+'"></progress>'+pct+'%','meeting-percent');
 if(k==='activityProgress'&&oldProgress(m))return btn('history:'+e.id,L('Lihat catatan lama','View previous note'),'note-history');
 return m?.[k]?btn('history:'+e.id,esc(m[k]),'note-excerpt'):'<span class="no-copy">—</span>';
}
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
 return '<div class="note-actions">'+btn('minute:'+e.id,icon('add',15)+tr('Notulensi'),'new-note',tr('Tambah notulensi untuk ')+e.name)+
 (list.length?btn('history:'+e.id,icon('history',15)+tr('Riwayat (')+list.length+')','note-history',tr('Riwayat rapat untuk ')+e.name):'')+'</div>';
}
function minuteColumns(e){
 const latest=notesFor(e.id)[0];
 const when=latest?btn('history:'+e.id,icon('calendar',15)+esc(dateText(latest.date)),'note-history',tr('Buka riwayat rapat')):tr('Belum ada rapat');
 return '<td class="note-date" data-label="'+tr('Rapat terakhir')+'">'+when+'</td>'+minuteFields.map(([key,label])=>
  '<td class="narrative" data-label="'+label+'">'+meetingCell(e,latest,key)+'</td>'
 ).join('');
}
function minutesPanel(e){
 const list=notesFor(e.id);
 return '<div class="meeting-head"><h3>'+tr('Notulensi rapat')+'</h3>'+btn('minute:'+e.id,icon('add',16)+tr('Tambah notulensi'),'border')+'</div>'+
 (list.length?'<p>'+btn('history:'+e.id,icon('history',17)+tr('Riwayat (')+list.length+') · '+esc(dateText(list[0].date)),'text')+'</p>':'<p>'+tr('Belum ada catatan rapat.')+'</p>');
}
function historyDrawer(e){
 const list=notesFor(e.id);
 const entries=list.map(m=>'<section class="minute-entry"><div class="meeting-head"><h3>'+esc(dateText(m.date))+'</h3>'+
 '<div class="actions wrap">'+btn('editMinute:'+m.key,icon('edit',16)+'Edit','border',tr('Edit notulensi ')+dateText(m.date))+
 btn('askDeleteMinute:'+m.key,icon('trash',16)+tr('Hapus'),'border danger',tr('Hapus notulensi ')+dateText(m.date))+'</div></div>'+
 '<small>'+tr('Diperbarui ')+esc(stamp(m.updatedAt))+'</small><dl>'+minuteFields.map(([k,label])=>'<dt>'+label+'</dt><dd>'+fmt(meetingValue(m,k))+(k==='activityProgress'&&oldProgress(m)?'<p class="legacy-note"><b>'+L('Catatan progres sebelumnya','Previous progress note')+'</b><br>'+esc(oldProgress(m))+'</p>':'')+'</dd>').join('')+'</dl></section>').join('');
 openDrawer(tr('Riwayat rapat (')+list.length+')','<p class="crumb">'+esc(pathName(e))+'</p>'+btn('minute:'+e.id,icon('add',16)+tr('Tambah notulensi'),'primary')+entries);
}
function confirmMinuteDeletion(m){
 const e=findRow(m.id);
 const preview=minuteFields.slice(1).map(([k])=>m[k]).find(Boolean)||oldProgress(m)||meetingValue(m,'activityProgress');
 openDrawer(tr('Hapus notulensi ini?'),'<p class="crumb">'+esc(pathName(e))+'</p><h3>'+esc(dateText(m.date))+'</h3>'+
  '<p class="journal-help">'+esc(preview.length>180?preview.slice(0,180)+'…':preview)+'</p>'+
  '<p>'+tr('Notulensi ini akan dihapus permanen dari riwayat seluruh tim. Aktivitas dan notulensi lain tetap tersimpan.')+'</p>'+
  '<p class="err" role="alert"></p><div class="actions wrap">'+btn('history:'+e.id,tr('Batal'),'border')+
  btn('deleteMinute:'+m.key,tr('Hapus notulensi'),'primary danger')+'</div>');
}
const multi=(key,label,value,hint,required=false)=>'<label>'+esc(label)+'<textarea rows="3" maxlength="1600" name="'+key+'" placeholder="'+attr(hint)+'" '+(required?'required':'')+'>'+esc(value)+'</textarea></label>';
const formBottom=label=>'<p class="err" role="alert"></p><div class="actions wrap">'+saveButton(label)+btn('close',tr('Batal'),'border')+'</div>';
const journalAttrs=record=>' data-key="'+(record?.key||newKey())+'" data-version="'+(record?.version||0)+'"';
function minuteEditor(e,m){
 if(!e)return;
 openDrawer(m?tr('Edit notulensi'):tr('Tambah notulensi'),'<form id="minuteForm" data-id="'+attr(e.id)+'"'+journalAttrs(m)+'>'+
 '<p class="crumb">'+esc(pathName(e))+'</p>'+
 labelInput(tr('Tanggal rapat'),'date',m?.date||jakarta(),10,'type="date" min="1900-01-01" max="2100-12-31" required')+
 '<p class="journal-help">'+tr('Isi setidaknya satu kolom. Catatan ini tidak mengubah persentase progres kegiatan.')+'</p>'+
 meetingSelector(m)+minuteFields.slice(1).map(([key,label,hint])=>multi(key,label,m?.[key],hint)).join('')+formBottom(tr('Simpan notulensi'))+'</form>');
}
const riskList=()=>Object.values(state.risks||{}).filter(r=>(!programFilter||!r.year||r.year===programFilter)&&
 [r.number,r.category,r.issue,r.cause,r.followUp,r.pic,r.deadline].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>a.number-b.number);
function riskPage(){
 const list=riskList();
 const body=list.map(r=>{
  const cells=['<strong>'+r.number+'</strong>','<span class="category">'+esc(r.category)+'</span><small>'+(r.year?tr('Tahun ')+r.year:tr('Lintas tahun'))+'</small>',
  esc(r.issue),fmt(r.cause),fmt(r.followUp),'<strong>'+fmt(r.pic)+'</strong><small>'+esc(r.deadline?dateText(r.deadline):tr('Tanpa tenggat'))+'</small>'];
  return '<tr>'+cells.map((v,i)=>'<td data-label="'+riskHeadings[i]+'">'+v+'</td>').join('')+
  '<td>'+btn('editRisk:'+r.key,icon('edit',16)+'Edit','border',tr('Edit entri nomor ')+r.number)+'</td></tr>';
 }).join('');
 return panel(tr('Daftar kendala dan risiko (')+list.length+')',
  '<div class="risk-sub">'+(query?btn('clearQuery',esc(query)+' '+icon('close',14),'border',tr('Hapus pencarian')):'')+
   '<span>'+tr('Entri lintas tahun ditampilkan pada setiap tahun program.')+'</span></div>'+
   table([...riskHeadings,tr('Tindakan')],body,'risk-table')+
   (list.length?'':empty(query||programFilter?tr('Tidak ada entri yang cocok dengan filter ini.'):tr('Belum ada entri. Pilih Tambah entri untuk mencatat kendala atau risiko.'))),
   '<div class="actions wrap">'+scopeControl(programFilter)+btn('newRisk',icon('add',17)+tr('Tambah entri'),'primary')+'</div>','risk-panel');
}
function riskEditor(r){
 openDrawer(r?tr('Edit entri nomor ')+r.number:tr('Tambah entri'),'<form id="riskForm"'+journalAttrs(r)+'>'+
 '<p class="crumb">'+esc(riskTitle)+'</p><label>'+tr('Tahun program')+choose('year',[['',tr('Lintas tahun')],...years.map(y=>[y,tr('Tahun ')+y])],r?.year??programFilter,tr('Tahun program'))+'</label>'+
 '<label>'+riskHeadings[1]+'<input name="category" maxlength="100" required list="riskChoices" placeholder="'+tr('Pilih atau tulis kategori')+'"><datalist id="riskChoices"><option value="'+L('Kendala','Bottleneck')+'"><option value="'+L('Risiko','Risk')+'"><option value="'+L('Indikator berisiko','Indicator-At-Risk')+'"></datalist></label>'+
 multi('issue',riskHeadings[2],r?.issue,tr('Kendala, risiko, atau indikator yang perlu ditangani'),true)+
 multi('cause',riskHeadings[3],r?.cause,tr('Penyebab utama'))+multi('followUp',riskHeadings[4],r?.followUp,tr('Tindakan yang disepakati'))+
 labelInput('PIC','pic',r?.pic,160)+labelInput(L('Tenggat','Deadline'),'deadline',r?.deadline,10,'type="date" min="1900-01-01" max="2100-12-31"')+
 '<small>'+tr('Nomor ditetapkan otomatis. Kategori dan kendala wajib diisi.')+'</small>'+formBottom(tr('Simpan entri'))+'</form>');
 if(r)$('#riskForm').elements.namedItem('category').value=r.category;
}
function saveJournalForm(form,field){
 const minute=form.id==='minuteForm';
 const keys=minute?['date',...minuteFields.map(([k])=>k)]:['year','category','issue','cause','followUp','pic','deadline'];
 const value=Object.fromEntries(keys.map(k=>[k,field(k)]));
 if(minute){
  const raw=value.activityProgress;
  if(raw&&!/^(?:[1-9]0|100)$/.test(raw))throw Error(L('Pilih 10% hingga 100% dalam kelipatan 10%.','Choose 10% to 100% in steps of 10%.'));
  value.activityProgress=raw?Number(raw):null;
 }
 if(minute&&!minuteFields.some(([k])=>value[k])&&!oldProgress(state.minutes?.[form.dataset.key]))throw Error(tr('Isi minimal satu kolom notulensi.'));
 if(!minute&&(!value.category||!value.issue))throw Error(tr('Lengkapi kategori dan kendala.'));
 const body={key:form.dataset.key,version:Number(form.dataset.version),value};
 if(minute)body.id=form.dataset.id;
 return commit(minute?'saveMinute':'saveRisk',body,minute?tr('Notulensi tersimpan.'):tr('Entri tersimpan.'));
}
function journalExport(items){
 if(page==='risks'&&!year)return [[...riskHeadings.slice(0,-1),'PIC','Deadline',tr('Tahun program')],...riskList().map(r=>[r.number,r.category,r.issue,r.cause,r.followUp,r.pic,r.deadline,r.year||tr('Lintas tahun')])];
 const withMinutes=page==='list'||!!year;
 const headings=[tr('Tahun'),tr('Jenis'),tr('Induk'),tr('Nama'),tr('Kode'),'PIC',tr('Mulai'),tr('Selesai'),tr('Progres'),tr('Lampiran')];
 if(withMinutes)headings.push(tr('Tanggal rapat'),...minuteFields.map(([,label])=>label));
 const legacyColumn=withMinutes&&items.some(e=>notesFor(e.id).some(oldProgress));
 if(legacyColumn)headings.push(L('Catatan progres sebelumnya','Previous progress note'));
 const grid=[headings];
 for(const e of items){
  const base=[e.year,types[e.type],e.trail.join(' / '),e.name,e.code,e.pic,e.start,e.end,programProgress(e.year,e).label,records(e.id).length];
  if(!withMinutes){grid.push(base);continue}
  const list=notesFor(e.id);
  for(const m of list.length?list:[null])grid.push([...base,m?.date,...minuteFields.map(([k])=>meetingValue(m,k)),...(legacyColumn?[oldProgress(m)]:[])]);
 }
 return grid;
}
