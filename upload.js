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
