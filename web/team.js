'use strict';
const accessForm=document.querySelector('#access-form'),uploadForm=document.querySelector('#upload-form'),status=document.querySelector('#team-status'),select=document.querySelector('#destination'),bar=document.querySelector('#team-progress'),input=document.querySelector('#access-code');
let code='',destinations=[],maxBytes=0,busy=false;
const headers=()=>({'X-Waves':'1','X-Waves-Upload-Code':code});
const say=text=>{status.textContent=text};
function clear(){
 code='';destinations=[];maxBytes=0;input.value='';select.replaceChildren();uploadForm.reset();uploadForm.hidden=true;accessForm.hidden=false;bar.hidden=true;say('');input.focus();
}
document.querySelector('#clear-session').addEventListener('click',()=>{if(!busy)clear()});
window.addEventListener('pagehide',()=>{code='';input.value=''});
accessForm.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 code=input.value;input.value='';
 if(!/^[A-Za-z0-9_-]{24,128}$/.test(code)){code='';say('Kode akses tidak valid.');return}
 busy=true;accessForm.querySelector('button').disabled=true;say('Memeriksa koneksi dan tujuan…');
 try{
  const response=await fetch('/api/team/destinations',{method:'POST',headers:headers(),cache:'no-store'});
  const result=await response.json();if(!response.ok)throw Error(result.detail||'Akses ditolak.');
  destinations=result.destinations;maxBytes=result.maxBytes;
  if(!destinations.length)throw Error('Belum ada folder tahun yang dipetakan. Hubungi admin.');
  select.replaceChildren(new Option('Pilih aktivitas…',''));
  for(const [i,d] of destinations.entries())select.append(new Option((d.kind==='program'?'Tahun '+d.year:'Tracker')+' · '+d.title,String(i)));
  document.querySelector('#limit').textContent='Maksimum '+Math.round(maxBytes/1048576)+' MiB per berkas. PDF, Word, Excel, PowerPoint, CSV, TXT dan foto.';
  accessForm.hidden=true;uploadForm.hidden=false;say('Pilih aktivitas dan dokumen.');
 }catch(err){code='';say(err.message)}finally{busy=false;accessForm.querySelector('button').disabled=false}
});
function send(d,file,onProgress){
 return new Promise((resolve,reject)=>{
  const x=new XMLHttpRequest();
  x.open('POST','/api/team/upload/'+[d.kind,d.year,d.key].map(encodeURIComponent).join('/'));
  x.responseType='json';x.timeout=200000;
  for(const [k,v] of Object.entries(headers()))x.setRequestHeader(k,v);
  x.setRequestHeader('Content-Type','application/octet-stream');
  x.setRequestHeader('X-Waves-Filename',encodeURIComponent(file.name.normalize('NFC')));
  x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded*100/e.total))};
  x.onload=()=>x.status===201&&x.response?.file?resolve(x.response.file):reject(Error(x.response?.detail||'Hasil upload belum dikonfirmasi.'));
  x.onerror=x.ontimeout=x.onabort=()=>reject(Error('Koneksi terputus. Hubungi admin sebelum mengulang.'));
  x.send(file);
 });
}
uploadForm.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!code)return;
 const destination=destinations[Number(select.value)],files=Array.from(uploadForm.elements.files.files);
 if(select.value===''||!destination||!files.length||files.length>10||files.some(f=>f.size<1||f.size>maxBytes)){say('Pilih aktivitas dan 1–10 berkas sesuai batas ukuran.');return}
 busy=true;const fields=[...uploadForm.querySelectorAll('button,input,select')];fields.forEach(x=>x.disabled=true);bar.hidden=false;
 let n=0,failed='';
 try{
  for(const file of files){
   say('Mengirim '+file.name);bar.value=0;
   try{await send(destination,file,p=>{bar.value=p;say(p===100?'Menunggu konfirmasi Drive…':'Mengirim '+file.name+' · '+p+'%')});n++}
   catch(err){failed=file.name+' · '+err.message;break}
  }
 }finally{busy=false;fields.forEach(x=>x.disabled=false);bar.hidden=true;uploadForm.elements.files.value='';}
 say(n+' / '+files.length+' dokumen dikonfirmasi tersimpan. '+failed);
});
