'use strict';
const MAX_UPLOAD_BYTES=10*1024*1024;
const UPLOAD_EXTENSIONS=new Set(['pdf','docx','xlsx','pptx','csv','txt','jpg','jpeg','png','webp']);
function validEndpoint(value){
 try {
  const url=new URL(value);
  // No URL supplied by an uploader, query parameter, or localStorage can redirect a secret.
  return url.protocol==='https:'&&url.hostname==='script.google.com'&&!url.port&&!url.username&&!url.password&&
   !url.search&&!url.hash&&/^\/macros\/s\/[A-Za-z0-9_-]{15,250}\/exec$/.test(url.pathname)?url.href:'';
 }catch(_){return '';}
}
function validFile(file){
 if(!file||typeof file.name!=='string'||file.name.length<3||file.name.length>180||file.name!==file.name.trim()||
  /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/.test(file.name)||file.name.startsWith('.')||file.name.endsWith('.'))return false;
 return file.name.includes('.')&&UPLOAD_EXTENSIONS.has(file.name.split('.').pop().toLowerCase())&&
  Number.isSafeInteger(file.size)&&file.size>0&&file.size<=MAX_UPLOAD_BYTES;
}
function encodeBytes(bytes){
 const chunks=[];
 for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
 return btoa(chunks.join('')).replace(/\+/g,'-').replace(/\//g,'_');
}
async function initUpload(){
 const form=document.querySelector('#uploadForm'),activity=document.querySelector('#activity'),
  code=document.querySelector('#code'),file=document.querySelector('#file'),submit=document.querySelector('#submit'),
  status=document.querySelector('#connection'),destination=document.querySelector('#destination'),
  feedback=document.querySelector('#feedback'),filename=document.querySelector('#filename'),payload=document.querySelector('#payload');
 let entries={},busy=false;
 const endpoint=validEndpoint(typeof WAVES_UPLOAD_ENDPOINT==='string'?WAVES_UPLOAD_ENDPOINT:'');
 const fail=message=>{feedback.textContent=message;busy=false;filename.value='';payload.value='';submit.disabled=!endpoint;submit.textContent='Upload ke Google Drive';};
 const selectActivity=()=>{const entry=entries[activity.value];destination.textContent=entry?'Tujuan: Tahun '+entry.year+' / '+entry.name:'Pilih tahun dan aktivitas sesuai dokumen.';};
 try {
  const response=await fetch('upload-activities.json?v=1',{cache:'no-store'});
  if(!response.ok)throw Error('registry');
  entries=await response.json();
  activity.replaceChildren(new Option('Pilih aktivitas…',''));
  for(const y of ['1','2','3','4']){
   const group=document.createElement('optgroup');group.label='Tahun '+y;
   for(const [key,entry] of Object.entries(entries).filter(([,v])=>v.year===y)) group.append(new Option(entry.name,key));
   if(group.children.length)activity.append(group);
  }
  const requested=new URLSearchParams(location.search).get('activity');
  if(Object.hasOwn(entries,requested))activity.value=requested;
  selectActivity();activity.disabled=false;
 } catch(_) {
  status.textContent='Daftar aktivitas tidak dapat dimuat. Muat ulang halaman sebelum upload.';return;
 }
 activity.addEventListener('change',selectActivity);
 if(!endpoint){
  status.textContent='Upload belum diaktifkan. Admin WAVES perlu menerbitkan layanan Google Apps Script terlebih dahulu. Kode dan file belum dapat dikirim.';
  return;
 }
 form.action=endpoint;
 status.textContent='Tujuan pengiriman dikonfigurasi · Google Apps Script. Keberhasilan dikonfirmasi oleh Google setelah upload.';
 status.classList.add('ready');code.disabled=file.disabled=submit.disabled=false;
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  if(!Object.hasOwn(entries,activity.value)){fail('Pilih aktivitas yang terdaftar.');return;}
  const selectedFile=file.files[0],selectedActivity=activity.value,selectedCode=code.value;
  if(!selectedCode||selectedCode.length>128){fail('Masukkan kode akses WAVES.');return;}
  if(!validFile(selectedFile)){fail('Periksa format, nama, dan ukuran file (maksimal 10 MiB).');return;}
  busy=true;submit.disabled=true;submit.textContent='Menyiapkan dokumen…';feedback.textContent='';
  try {
   const bytes=new Uint8Array(await selectedFile.arrayBuffer());
   if(bytes.length!==selectedFile.size||file.files[0]!==selectedFile||activity.value!==selectedActivity||code.value!==selectedCode){
    fail('Pilihan berubah. Periksa dokumen dan coba kembali.');return;
   }
   filename.value=selectedFile.name;payload.value=encodeBytes(bytes);
   // Native HTTPS POST navigation: no CORS workaround, no fake success, no credentials in URL.
   // Only these four named fields are sent. Google's response is the receipt.
   submit.textContent='Mengirim dokumen ke Google…';
   HTMLFormElement.prototype.submit.call(form);
  } catch(_) {fail('Dokumen gagal disiapkan. Pilih ulang berkas dan coba kembali.');}
 });
 window.addEventListener('pageshow',event=>{
  if(event.persisted){code.value='';file.value='';filename.value='';payload.value='';busy=false;submit.disabled=false;submit.textContent='Upload ke Google Drive';feedback.textContent='';}
 });
}
if(typeof module!=='undefined')module.exports={validEndpoint,validFile,encodeBytes,MAX_UPLOAD_BYTES};
if(typeof document!=='undefined')initUpload();
