'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const base=path.join(__dirname,'../apps-script');
const {validEndpoint,validFile,encodeBytes,MAX_UPLOAD_BYTES}=require(path.join(base,'site/upload.js'));
const registry=JSON.parse(fs.readFileSync(path.join(base,'site/upload-activities.json'),'utf8'));
const source=fs.readFileSync(path.join(base,'Code.gs'),'utf8');
const key='1:stakeholder', testCode='MOCK_CODE_NOT_REAL';
const iterator=a=>{let i=0;return {hasNext:()=>i<a.length,next:()=>a[i++]};};
function folder(name){
 const children=[],files=[];
 return {name,children,files,getFoldersByName(n){return iterator(children.filter(x=>x.name===n));},
 getFilesByName(n){return iterator(files.filter(x=>x.getName()===n));},
 createFolder(n){const f=folder(n);children.push(f);return f;},
 createFile(b){const f={getId:()=>'mock-created-id',getName:()=>b.name,getSize:()=>b.bytes.length};files.push(f);return f;}};
}
function setup(){
 const store=new Map([['WAVES_UPLOAD_ENABLED','true'],['WAVES_MAIN_FOLDER_ID','mock-root-id'],['WAVES_UPLOAD_CODE',testCode]]);
 const root=folder('WAVES'),year=root.createFolder('Tahun 1'),dest=year.createFolder(registry[key].name);
 const other=year.createFolder(registry['1:baseline'].name);let rootCalls=0,locked=false;
 const ctx=vm.createContext({console,Date,JSON,Math,Number,Object,Array,Set,Error,
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>store.get(k)||null,setProperty:(k,v)=>store.set(k,v)})},
  LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},releaseLock:()=>{locked=false;}})},
  DriveApp:{getFolderById:id=>{rootCalls++;assert.equal(id,'mock-root-id');return root;}},
  Utilities:{formatDate:()=> '2026-12-19',base64DecodeWebSafe:s=>Array.from(Buffer.from(s,'base64url')),
   newBlob:(bytes,mime,name)=>({bytes,mime,name,getDataAsString:()=>Buffer.from(bytes).toString('utf8')})},
  HtmlService:{createHtmlOutput:html=>({html,setTitle(title){this.title=title;return this;},addMetaTag(){return this;}})}
 });
 vm.runInContext(source,ctx);
 return {ctx,store,root,year,dest,other,rootCalls:()=>rootCalls,run:(s)=>vm.runInContext(s,ctx)};
}
function request(activity=key,code=testCode,name='laporan.pdf',raw='%PDF-example'){
 const payload=Buffer.from(raw).toString('base64url')+'='.repeat((4-Buffer.from(raw).toString('base64url').length%4)%4);
 const fields={activity,access:code,filename:name,payload};
 const parameters=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,[v]]));
 return {contentLength:500,postData:{type:'application/x-www-form-urlencoded'},parameters};
}
const post=(s,e)=>{s.ctx.e=e;return s.run('doPost(e)');};
test('Dashboard registry contains exactly 9 Year 1 and 13 Year 2 folders and equals server list',()=>{
 const s=setup(),server=JSON.parse(s.run('JSON.stringify(WAVES_ACTIVITIES)'));assert.deepEqual(server,registry);
 assert.equal(Object.keys(registry).filter(k=>k.startsWith('1:')).length,9);assert.equal(Object.keys(registry).filter(k=>k.startsWith('2:')).length,13);
});
test('Only configured standard Apps Script production URL accepted',()=>{
 const good='https://script.google.com/macros/s/abcdefghijklmnop/exec';assert.equal(validEndpoint(good),good);
 for(const x of ['',good+'?secret=1',good.replace('exec','dev'),good.replace('script.google.com','evil.example'),good.replace('https','http'),good.replace('script.google.com','script.google.com.evil.com')])assert.equal(validEndpoint(x),'');
});
test('Client file bounds and filename/extension validation',()=>{
 assert.ok(validFile({name:'Rapat.pdf',size:MAX_UPLOAD_BYTES}));assert.ok(!validFile({name:'a.pdf',size:MAX_UPLOAD_BYTES+1}));
 for(const name of ['../a.pdf','a.exe','.a.pdf','a.pdf ','a\x00.pdf','a'])assert.ok(!validFile({name,size:10}));
 assert.equal(encodeBytes(new Uint8Array([255,255,255])),'____');
});
test('Unauthenticated status page does not access Drive or expose IDs',()=>{
 const s=setup();assert.match(s.run('doGet()').title,/Portal/);assert.equal(s.rootCalls(),0);
});
test('Correct code writes only to exact mapped activity; returns confirmation without link/ID',()=>{
 const s=setup(),r=post(s,request());assert.match(r.title,/berhasil/);
 assert.equal(s.dest.files.length,1);assert.equal(s.other.files.length,0);assert.ok(!r.html.includes('mock-created-id'));
 assert.ok(!r.html.includes(testCode));assert.ok(!r.html.includes('mock-root-id'));
});
test('Incorrect code, case mismatch, disabled upload, and missing root fail closed',()=>{
 const s=setup();assert.match(post(s,request(key,'WRONG')).title,/Kode akses salah/);
 assert.match(post(s,request(key,testCode.toLowerCase())).title,/Kode akses salah/);assert.equal(s.rootCalls(),0);
 s.store.set('WAVES_UPLOAD_ENABLED','false');assert.match(post(s,request()).title,/belum aktif/);assert.equal(s.dest.files.length,0);
 s.store.set('WAVES_UPLOAD_ENABLED','true');s.store.delete('WAVES_MAIN_FOLDER_ID');assert.match(post(s,request()).title,/belum aktif/);
});
test('No arbitrary folder ID or unexpected form field',()=>{
 const s=setup();assert.match(post(s,request('arbitrary-drive-id')).title,/tidak ditemukan/);
 const e=request();e.parameters.folderId=['victim'];assert.match(post(s,e).title,/Permintaan tidak valid/);
 assert.equal(s.rootCalls(),0);
});
test('Missing, ambiguous annual, and duplicate activity folder refuse to write',()=>{
 const s=setup();s.root.createFolder('Year 1');assert.match(post(s,request()).title,/Folder belum siap/);assert.equal(s.dest.files.length,0);
 s.root.children.pop();s.year.createFolder(registry[key].name);assert.match(post(s,request()).title,/Folder belum siap/);
 s.year.children.pop();s.year.children.splice(0,1);assert.match(post(s,request()).title,/Folder belum siap/);
});
test('Duplicate names never overwrite and incorrect signature rejects',()=>{
 const s=setup();assert.match(post(s,request(key,testCode,'bad.pdf','not-pdf')).title,/Format berkas/);
 assert.match(post(s,request()).title,/berhasil/);assert.match(post(s,request()).title,/sudah ada/);assert.equal(s.dest.files.length,1);
});
test('Lock and global wrong-code throttle are enforced',()=>{
 const s=setup();for(let i=0;i<12;i++)assert.match(post(s,request(key,'wrong')).title,/Kode akses salah/);
 assert.match(post(s,request()).title,/dibatasi sementara/);assert.equal(s.rootCalls(),0);
});
test('Daily limits and malformed base64 rejected',()=>{
 const s=setup();s.store.set('WAVES_DAILY_STATE',JSON.stringify({day:'2026-12-19',count:200,bytes:100}));assert.match(post(s,request()).title,/harian/);
 s.store.delete('WAVES_DAILY_STATE');const e=request();e.parameters.payload=['a==='];assert.match(post(s,e).title,/Berkas tidak valid/);
 assert.equal(s.dest.files.length,0);
});
test('Manual folder setup creates activity subfolders only for existing unambiguous years',()=>{
 const s=setup();s.run('prepareActivityFolders_()');assert.equal(s.root.children.length,1);
 assert.equal(s.year.children.length,9);s.run('prepareActivityFolders_()');assert.equal(s.year.children.length,9);
});
