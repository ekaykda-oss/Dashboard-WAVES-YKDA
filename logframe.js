'use strict';
symbols.logframe='M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM3 9h18M3 15h18M10 9v12';
let euBook=null,euIndex=0,euLoading=false,euError='';
function euClear(){euBook=null;euIndex=0;euLoading=false;euError=''}
async function euLoad(){
 if(euLoading||!session)return;
 const ticket=epoch;
 euLoading=true;
 try{
  const {sheets}=await rpc('euSource');
  if(ticket!==epoch)return;
  if(sheets?.length!==3||sheets.some(t=>!t.values||!t.cols?.length))throw Error(tr('Data lembar kerja belum lengkap.'));
  euBook=sheets;
 }catch(e){
  if(ticket!==epoch)return;
  if(e.code==='AUTH')return resetLogin(e.message);
  euError=e.message;
 }finally{
  if(ticket===epoch){euLoading=false;if(page==='logframe')render()}
 }
}
function euLetter(n){
 let s='';
 for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;
 return s;
}
// Retain original Excel row and column IDs when inserting, filtering or hiding.
// A merged cell still has one editable value if its original first row is hidden.
function euModel(){
 const book=euBook[euIndex],t=state.eu?.[euIndex]||{};
 const allRows=t.rows||Array.from({length:book.end-book.header},(_,i)=>String(book.header+1+i));
 const allCols=t.cols||book.cols,hidden=t.hidden||[],over=t.values||{};
 const visible=x=>!hidden.includes(x),rows=allRows.filter(visible),cols=allCols.filter(visible);
 const groups={},meta={title:'A1',subtitle:'A2',foot:'A30'};
 for(const range of book.merges){
  const [a,b]=range.split(':');
  if(a[0]!==b[0])continue;
  const first=allRows.indexOf(a.slice(1)),last=allRows.indexOf(b.slice(1));
  for(let i=first;i<=last;i++)groups[allRows[i]+'~'+a[0]]=a.slice(1);
 }
 const anchor=(r,c)=>groups[r+'~'+c]||r;
 const key=(r,c)=>r==='meta'?c:anchor(r,c)+'~'+c;
 const ref=(r,c)=>r==='meta'?meta[c]:c+(r==='head'?book.header:anchor(r,c));
 const base=(r,c)=>r==='meta'&&c==='note'?book.notes.I14:book.values[ref(r,c)]??'';
 const get=(r,c)=>over[key(r,c)]??base(r,c);
 const code=['C','B','A'][euIndex],letter=c=>euLetter(cols.indexOf(c)),num=r=>book.header+1+rows.indexOf(r);
 const match=query.toLocaleLowerCase('id');
 const shown=match?rows.filter(r=>cols.some(c=>String(get(r,c)).toLocaleLowerCase('id').includes(match))):rows;
 const label=(axis,id)=>{
  if(axis==='col')return (visible(id)?letter(id):euLetter(allCols.indexOf(id)))+' · '+(get('head',id)||tr('Tanpa judul'));
  const text=(visible(code)?[code,...cols.filter(c=>c!==code)]:cols).map(c=>get(id,c)).find(x=>x!==''&&x!=null);
  return tr('Baris ')+(visible(id)?num(id):book.header+1+allRows.indexOf(id))+' · '+String(text??tr('Kosong')).slice(0,70);
 };
 return {book,version:t.version||0,over,hidden,allRows,allCols,rows,cols,shown,anchor,key,ref,get,base,num,letter,code,label};
}
function euCsv(){
 const m=euModel();
 return ['head',...m.shown].map(r=>m.cols.map(c=>m.get(r,c)));
}
const euBtn=(action,body,cls,label)=>btn('eu:'+action,body,cls,label);
function euTable(m){
 const {book,cols,shown,get,anchor,ref}=m;
 const widths=cols.map(c=>Math.max(99,Math.round((book.widths[book.cols.indexOf(c)]||22)*8.4)));
 const columns='<col style="width:60px">'+widths.map(w=>'<col style="width:'+w+'px">').join('');
 const pin=c=>c===m.code?' eu-code':'';
 const head=cols.map(c=>'<th scope="col" class="'+pin(c)+'">'+
  euBtn('edit:head:'+c,'<span>'+m.letter(c)+' '+icon('edit',12)+'</span>'+esc(get('head',c)||tr('Tanpa judul')),'eu-head')+'</th>').join('');
 function cell(r,c,i){
  const a=anchor(r,c);
  if(i&&anchor(shown[i-1],c)===a)return '';
  let span=1;
  while(i+span<shown.length&&anchor(shown[i+span],c)===a)span++;
  const pos=ref(r,c),val=get(r,c),coord=m.letter(c)+m.num(r);
  const style=book.formats[pos]||'f4';
  const hasNote=Object.hasOwn(book.notes,pos);
  return '<td rowspan="'+span+'" class="'+style+pin(c)+(hasNote?' eu-noted':'')+'">'+
   euBtn('edit:'+r+':'+c,'<span class="eu-sr">'+esc('Edit '+coord+' · '+(get('head',c)||m.letter(c))+' · ')+(val===''?tr('kosong'):'')+'</span>'+esc(val),'eu-cell'+(val===''?' is-blank':''))+
   (hasNote?euBtn('edit:meta:note',icon('notes',15)+tr(' Catatan'),'eu-note'):'')+'</td>';
 }
 const body=shown.map((r,i)=>'<tr><th class="eu-num" scope="row">'+euBtn('row:'+r,m.num(r)+icon('down',12),'',tr('Kelola baris ')+m.num(r))+
  '</th>'+cols.map(c=>cell(r,c,i)).join('')+'</tr>').join('');
 return '<div id="euGrid" tabindex="0" role="region" aria-label="'+attr(book.name)+'" data-index="'+euIndex+'" data-search="'+attr(query)+'">'+
  '<table class="eu-table" style="width:'+widths.reduce((a,b)=>a+b,60)+'px"><colgroup>'+columns+'</colgroup><thead><tr><th class="eu-num" scope="col">#</th>'+head+
  '</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function euPage(){
 if(!euBook){
  if(euError)return panel('Logframe EU',empty(euError),euBtn('retry',tr('Coba lagi'),'border'));
  if(!euLoading)euLoad();
  return '<div class="panel eu-load" role="status">'+tr('Memuat tiga lembar kerja dari Drive…')+'</div>';
 }
 const m=euModel();
 const meta=(k,label)=>euBtn('edit:meta:'+k,esc(m.get('meta',k)||label)+icon('edit',14),'eu-'+k);
 const nav=euBook.map((t,i)=>'<button type="button" aria-pressed="'+(euIndex===i)+'" data-action="eu:tab:'+i+'">'+icon('logframe',16)+esc(t.name)+'</button>').join('');
 return '<section class="panel eu"><div role="group" class="eu-nav" aria-label="'+tr('Lembar kerja')+'">'+nav+'</div>'+
  '<div class="eu-about">'+meta('title',tr('Judul lembar'))+(euIndex!==2?meta('subtitle',tr('Keterangan')):'')+'</div>'+
  '<div class="eu-bar"><div class="eu-count">'+(query?m.shown.length+tr(' dari '):'')+m.rows.length+tr(' baris · ')+m.cols.length+tr(' kolom')+
    (query?euBtn('clear',icon('close',14)+tr(' Hapus filter'),'text'):'')+'</div><div class="actions wrap">'+
    (m.hidden.length?euBtn('trash',icon('trash',16)+tr(' Terhapus (')+m.hidden.length+')','border'):'')+
    euBtn('insert:col',icon('add',16)+tr('Tambah kolom'),'border',tr('Tambah kolom'))+
    euBtn('insert:row',icon('add',16)+tr('Tambah baris'),'primary',tr('Tambah baris'))+'</div></div>'+
   (m.shown.length?euTable(m):empty(tr('Tidak ada baris yang cocok di lembar ini.')))+
   (euIndex===2?'<div class="eu-about">'+meta('foot',tr('Catatan akhir'))+'</div>':'')+
   '<p class="eu-help">'+tr('Pilih sel untuk mengedit, nomor baris untuk mengatur baris, atau judul kolom untuk mengatur kolom.')+'</p></section>';
}
function euDialog(m,title,data,body,submit){
 const attrs=Object.entries({sheet:euIndex,version:m.version,...data}).map(([k,v])=>' data-'+k+'="'+attr(v)+'"').join('');
 openDrawer(title,'<form id="euForm"'+attrs+'><p class="eu-sheet">'+esc(m.book.name)+'</p>'+body+formBottom(submit)+'</form>');
}
function euEdit(m,row,col){
 const meta=row==='meta',head=row==='head',a=m.anchor(row,col),isGroup=!meta&&!head&&m.allRows.filter(r=>m.anchor(r,col)===a).length>1;
 const label=meta?{title:tr('Judul'),subtitle:tr('Keterangan'),note:tr('Catatan sel'),foot:tr('Catatan akhir')}[col]:
   head?tr('Judul kolom ')+m.letter(col):m.letter(col)+m.num(row)+' · '+(m.get('head',col)||tr('Isi sel'));
 const controls=head?'<div class="eu-tools">'+euBtn('insert:col:'+col,icon('add',16)+tr('Sisipkan kolom'),'border')+euBtn('hide:col:'+col,icon('trash',16)+tr('Hapus kolom'),'border eu-del')+'</div>':'';
 const note=m.book.notes[m.ref(row,col)]!==undefined?euBtn('edit:meta:note',icon('notes',16)+tr(' Baca atau edit catatan'),'text'):'';
 const reset=Object.hasOwn(m.over,m.key(row,col))&&(meta||m.book.cols.includes(col)&&(head||/^\d+$/.test(a)));
 euDialog(m,meta||head?'Edit '+label.toLowerCase():tr('Edit sel'),{op:'set',row:a,col},
  (isGroup?'<p class="journal-help">'+tr('Sel gabungan. Perubahan berlaku untuk semua baris dalam kelompok ini.')+'</p>':'')+
  '<label>'+esc(label)+'<textarea name="value" rows="'+(head?3:8)+'" maxlength="'+(head?250:8000)+'">'+esc(m.get(row,col))+'</textarea></label>'+
  (reset?euBtn('original:'+row+':'+col,tr('Gunakan isi Excel asli'),'text'):'')+note+controls,tr('Simpan perubahan'));
}
function euAction(op,a,id){
 if(op==='retry'){euError='';return render()}
 if(!euBook)return;
 if(op==='tab'){euIndex=Number(a);query='';return render()}
 if(op==='clear'){query='';return render()}
 const m=euModel();
 if(op==='edit')return euEdit(m,a,id);
 if(op==='original'){dialog.querySelector('textarea').value=m.base(a,id);return}
 if(op==='row')return openDrawer(tr('Kelola baris ')+m.num(a),'<p>'+esc(m.label('row',a))+'</p><div class="eu-tools">'+
  euBtn('insert:row:'+a,icon('add')+tr('Sisipkan baris'),'primary')+euBtn('hide:row:'+a,icon('trash',16)+tr('Hapus baris'),'border eu-del')+'</div>');
 if(op==='trash'){
  const list=m.hidden.map(k=>{
   const axis=m.allRows.includes(k)?'row':'col';
   return '<div class="eu-lost"><span>'+esc((axis==='col'?tr('Kolom '):'')+m.label(axis,k))+'</span>'+euBtn('restore:'+axis+':'+k,tr('Pulihkan'),'border')+'</div>';
  }).join('');
  return openDrawer(tr('Terhapus · ')+m.book.name,list);
 }
 const isRow=a==='row',items=isRow?m.rows:m.cols,noun=isRow?tr('baris'):tr('kolom');
 if(op==='insert'){
  const placement=[['',tr('Di awal tabel')],...items.map(k=>[k,tr('Setelah ')+m.label(a,k)])];
  return euDialog(m,tr('Tambah ')+noun,{op,axis:a},(isRow?'':labelInput(tr('Judul kolom'),'value','',250,'required'))+
    '<label>'+tr('Posisi ')+noun+choose('after',placement,id||items.at(-1),tr('Posisi ')+noun)+'</label>'+
    (isRow?'<p class="journal-help">'+tr('Baris yang disisipkan di tengah sel gabungan mengikuti kelompok tersebut. Pilih akhir kelompok untuk memulai baris mandiri.')+'</p>':''),
    tr('Tambah ')+noun);
 }
 if(op==='hide'||op==='restore'){
  const verb=op==='hide'?tr('Hapus'):tr('Pulihkan');
  return euDialog(m,verb+' '+noun+'?',{op,axis:a,id},'<p>'+esc(m.label(a,id))+'</p>'+
   (op==='hide'?'<p>'+tr('Perubahan terlihat oleh seluruh tim. Anda dapat mengembalikannya dari menu Terhapus di lembar ini.')+'</p>':''),verb+' '+noun);
 }
}
async function euSave(form){
 const d=form.dataset,read=k=>form.elements.namedItem(k)?.value;
 const p={sheet:Number(d.sheet),version:Number(d.version),op:d.op};
 if(d.op==='set'){
  p.col=d.col;p.row=d.row;p.value=read('value');
  const m=euModel();
  if(String(m.get(p.row,p.col))===p.value)return dialog.close();
  if(String(m.base(p.row,p.col))===p.value)p.op='reset';
 }else{
  p.axis=d.axis;p.id=d.id;
  if(d.op==='insert'){
   p.id=d.axis[0]+newKey();p.after=read('after');
   if(d.axis==='col')p.value=read('value').trim();
  }
 }
 const task=epoch;
 await commit('logframe',p,{set:tr('Perubahan tersimpan.'),reset:tr('Isi asli dipulihkan.'),insert:tr('Ditambahkan ke lembar kerja.'),hide:tr('Dipindahkan ke Terhapus.'),restore:tr('Data dipulihkan.')}[p.op]);
 if(task!==epoch||page!=='logframe'||dialog.open||state.eu?.[p.sheet]?.version!==p.version+1)return;
 if(p.op==='insert'||p.op==='restore'){
  if(query){query='';render()}
  const target=p.axis==='row'?'row:'+p.id:'edit:head:'+p.id;
  const el=root.querySelector('[data-action="eu:'+target+'"]');
  el?.scrollIntoView({block:'center',inline:'center'});el?.focus({preventScroll:true});
 }
}
