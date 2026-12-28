const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),z=require('node:zlib'),crypto=require('node:crypto');
const script=fs.readFileSync(__dirname+'/../apps-script/portal/Gateway.gs','utf8');
function start(){
 const secret=crypto.randomBytes(32).toString('hex'),props={WAVES_TEAM_VERIFIER:crypto.createHash('sha256').update(secret).digest('hex'),WAVES_UPLOAD_ENABLED:'true'},cache=new Map(),files=[];
 const blob=b=>({getBytes:()=>Buffer.from(b),getDataAsString:()=>Buffer.from(b).toString()});
 const folders=path=>({getFoldersByName:name=>{let more=!name.startsWith('Year ');return {hasNext:()=>more,next:()=>{more=false;return folders(path+'/'+name)}}},getFilesByName:()=>({hasNext:()=>false}),createFile(b){files.push(path);return {getName:()=>b.name,getId:()=>1,getSize:()=>b.getBytes().length}}});
 const context=vm.createContext({
  Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'UTF-8'},computeDigest:(algo,b)=>[...new Int8Array(crypto.createHash(algo).update(b).digest())],getUuid:()=>crypto.randomUUID(),newBlob:(b,t,name)=>({...blob(b),name}),formatDate:()=>new Date().toISOString().slice(0,10),gzip:b=>blob(z.gzipSync(b.getBytes())),ungzip:b=>blob(z.gunzipSync(b.getBytes())),base64Decode:s=>Buffer.from(s,'base64'),base64Encode:b=>b.toString('base64'),base64DecodeWebSafe:s=>Buffer.from(s,'base64url')},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v,deleteProperty:k=>delete props[k],setProperties:entries=>Object.assign(props,entries)})},
  CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,hasLock:()=>true,releaseLock(){}})},
  ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},DriveApp:{getFolderById:()=>folders('root')}
 });
 vm.runInContext(script,context);
 let token='',revision=0;
 const send=(action,data={})=>{
  const r=context.doPost({postData:{type:'text/plain;charset=utf-8',contents:JSON.stringify({action,token,revision,...data})}});
  if(r.token)token=r.token;if(r.state)revision=r.state.revision;
  return r;
 };
 return {context,send,files,login:()=>send('login',{username:'WAVES',proof:secret})};
}
test('Require a server session, reject legacy upload and revoke on logout',()=>{
 const {send,context,login}=start();
 for(const action of ['sync','file','link','save','progress','delete','restore','import'])assert.equal(send(action).code,'AUTH');
 assert.equal(context.doPost({postData:{type:'application/x-www-form-urlencoded',contents:''}}).code,'AUTH');
 assert.equal(send('login',{password:'bad',username:'WAVES'}).code,'DENIED');
 const r=login();assert.equal(Object.keys(r.catalog).length,22);assert.ok(r.token);
 assert.equal(send('sync').unchanged,true);assert.equal(send('logout').ok,true);assert.equal(send('sync').code,'AUTH');
});
test('Throttle repeated login errors',()=>{
 const {send,login}=start();for(let i=0;i<5;i++)assert.equal(send('login').code,'DENIED');assert.equal(login().code,'LIMIT');
});
test('Parent relations, shared revisions, progress, upload, links and trash',()=>{
 const {send,files,login}=start();login();
 const id=i=>'3:custom-'+String(i).repeat(32);
 const save=(i,type,parent='')=>send('save',{id:id(i),type,parent,create:true,value:{name:'Row '+i,start:'2028-01-01',end:'2028-01-02'}});
 assert.ok(save(1,'program').ok);assert.ok(save(2,'subprogram',id(1)).ok);assert.ok(save(3,'activity',id(2)).ok);assert.ok(save(4,'subactivity',id(3)).ok);
 assert.equal(save(5,'subactivity',id(4)).ok,false);assert.equal(save(5,'subactivity','1:baseline').ok,false);
 const child=id(4),p=actual=>send('progress',{id:child,value:{mode:'percent',unit:'%',target:100,actual}});
 assert.equal(p(17).ok,false);assert.equal(p(70).state.items[child].progress.actual,70);
 assert.equal(send('delete',{id:id(1),revision:0}).code,'CONFLICT');
 const link=url=>send('link',{id:child,url});
 assert.equal(link('javascript:void(0)').ok,false);assert.equal(link('https://drive.google.com/file/d/example').ok,true);
 assert.equal(link('https://drive.google.com/file/d/example').ok,false);
 assert.equal(send('file',{id:child,filename:'ok.pdf',payload:'JVBERi0='}).ok,true);
 assert.equal(files[0],'root/Tahun 3/WAVES - '+id(1).slice(9));
 assert.ok(send('delete',{id:id(1)}).state.items[child].deleted);
 assert.equal(link('https://example.org').ok,false);assert.equal(send('restore',{id:child}).ok,false);
 const restored=send('restore',{id:id(1)}).state;
 assert.equal(restored.evidence[child].length,2);assert.equal(restored.items[child].progress.actual,70);assert.equal(restored.items[child].deleted,undefined);
 const sub='1:custom-'+'f'.repeat(32);
 assert.ok(send('save',{id:sub,type:'subactivity',parent:'1:baseline',create:true,value:{name:'sub'}}).ok);
 assert.ok(send('file',{id:sub,filename:'ok.pdf',payload:'JVBERi0='}).ok);
 assert.equal(files[1],'root/Tahun 1/1.1.1 Baseline Study');
 assert.equal(send('file',{id:sub,filename:'wrong.pdf',payload:'VGVzdA=='}).ok,false);
});
test('Import preserves scheduled activities and rejects an overwrite',()=>{
 const {login,send}=start();login();const body={rows:[{id:'1:baseline',value:{pic:'Tim'},progress:{mode:'quantity',unit:'sesi',actual:1,target:2}}]};
 const res=send('import',body);assert.equal(res.state.items['1:baseline'].pic,'Tim');assert.equal(send('import',body).ok,false);
});
test('Shared meeting history survives edits, concurrent additions, trash and restoration',()=>{
 const {send,login}=start(),id='1:baseline',key='a'.repeat(32);
 const data={id,key,version:0,value:{date:'2027-01-05',activityProgress:10,updates:'dua\nbaris',expectedOutput:'Modul',outputProgress:'Draf',nextSteps:'Telaah'}};
 assert.equal(send('saveMinute',data).code,'AUTH');login();
 const a=send('saveMinute',data);assert.equal(a.state.minutes[key].updates,'dua\nbaris');
 assert.equal(a.state.items[id],undefined);
 const b=send('saveMinute',{...data,key:'b'.repeat(32),revision:0});
 assert.equal(Object.keys(b.state.minutes).length,2);
 assert.equal(send('saveMinute',data).code,'STALE');
 const c=send('saveMinute',{...data,version:1,value:{...data.value,updates:'baru'}});
 assert.equal(c.state.minutes[key].updates,'baru');
 assert.equal(send('saveMinute',{...data,version:1}).code,'STALE');
 assert.equal(send('saveMinute',{...data,version:3,id:'1:stakeholder'}).ok,false);
 assert.equal(send('saveMinute',{...data,version:3,value:{date:'2027-02-29',updates:'x'}}).ok,false);
 assert.equal(send('saveMinute',{...data,version:3,value:{date:'2027-02-28'}}).ok,false);
 assert.equal(send('saveMinute',{...data,version:3,value:{...data.value,updates:'x'.repeat(1601)}}).ok,false);
 assert.equal(send('delete',{id}).ok,true);
 assert.equal(send('saveMinute',{...data,version:3}).ok,false);
 assert.equal(send('restore',{id}).state.minutes[key].updates,'baru');
 assert.equal(Object.keys(login().state.minutes).length,2);
});
test('Delete only the confirmed meeting, rejecting stale versions, wrong parents and inactive activities',()=>{
 const {send,login}=start(),id='1:baseline',key='a'.repeat(32),other='b'.repeat(32);
 const note={id,key,version:0,value:{date:'2027-02-03',updates:'First meeting'}};
 const remove=(version,extra={})=>send('deleteMinute',{id,key,version,...extra});
 assert.equal(remove(1).code,'AUTH');
 login();
 const first=send('saveMinute',note).state.minutes[key];
 send('saveMinute',{...note,key:other,value:{...note.value,updates:'Same date'}});
 send('saveMinute',{...note,id:'1:stakeholder',key:'c'.repeat(32)});
 send('saveRisk',{key,version:0,value:{category:'Risk',issue:'Keep this entry'}});
 send('progress',{id,value:{mode:'percent',target:100,actual:30,unit:'%'}});
 send('link',{id,title:'Link',url:'https://example.org/meeting'});
 assert.equal(remove(first.version,{id:'1:stakeholder'}).ok,false);
 assert.equal(remove(first.version,{key:'__proto__'}).ok,false);
 assert.equal(remove(first.version,{revision:0}).code,'CONFLICT');
 const edited=send('saveMinute',{...note,version:first.version,value:{...note.value,updates:'Changed'}}).state.minutes[key];
 assert.equal(remove(first.version).code,'CONFLICT');
 assert.equal(send('delete',{id}).ok,true);
 assert.equal(remove(edited.version).ok,false);
 const before=send('restore',{id}).state;
 assert.equal(before.minutes[key].updates,'Changed');
 const result=remove(edited.version);
 assert.equal(result.ok,true);
 delete before.minutes[key];before.revision++;
 assert.deepEqual(result.state,before);
 assert.equal(remove(edited.version).code,'CONFLICT');
 assert.equal(send('saveMinute',{...note,version:edited.version}).code,'STALE');
 assert.deepEqual(login().state,before);
 assert.equal(remove(before.minutes[other].version,{key:other}).ok,true);
 assert.equal(Object.values(login().state.minutes).some(m=>m.id===id),false);
});
test('Manual risk numbers remain stable, validate deadlines and scope; protect simultaneous edits',()=>{
 const {send,login}=start(),key='f'.repeat(32),value={category:'Bottleneck',issue:'A',cause:'B',followUp:'C',pic:'Tim',deadline:'2028-02-29',year:'4'};
 const data={key,version:0,value};
 assert.equal(send('saveRisk',data).code,'AUTH');login();
 for(const bad of [{deadline:'2027-02-29'},{year:'5'},{category:''},{issue:'   '}]){
  assert.equal(send('saveRisk',{...data,value:{...value,...bad}}).ok,false);
 }
 assert.equal(send('saveRisk',data).state.risks[key].number,1);
 const other='b'.repeat(32);
 assert.equal(send('saveRisk',{...data,key:other,value:{...value,year:''}}).state.risks[other].number,2);
 const edit=send('saveRisk',{...data,version:1,value:{...value,pic:'YKDA'}});
 assert.equal(edit.state.risks[key].number,1);assert.equal(edit.state.risks[key].pic,'YKDA');
 assert.equal(send('saveRisk',{...data,version:1}).code,'STALE');
 assert.equal(login().state.risks[key].pic,'YKDA');
});

test('Logframe protects the source, separates sheets, retains zero and rejects stale edits',()=>{
 const {send,login,context}=start();
 assert.equal(send('euSource').code,'AUTH');
 assert.equal(send('logframe').code,'AUTH');
 assert.equal(context.doGet().loginRequired,true);
 assert.equal(login().state.eu,undefined);
 assert.equal(send('euSource').ok,false);
 const set=(sheet,version,value,extra={})=>send('logframe',{op:'set',sheet,version,row:'5',col:'A',value,...extra});
 assert.equal(set(0,0,'0').state.eu[0].values['5~A'],'0');
 assert.equal(set(0,0,'bad').code,'CONFLICT');
 assert.equal(set(1,0,'multi\nline',{revision:0}).state.eu[1].values['5~A'],'multi\nline');
 assert.equal(set(2,0,'',{row:'meta',col:'note'}).state.eu[2].values.note,'');
 assert.equal(set(1,1,'bad',{col:'I'}).ok,false);
 assert.equal(set(3,0,'bad').ok,false);
 assert.equal(set(1,1,'bad',{row:'__proto__'}).ok,false);
 assert.equal(set(0,1,'a'.repeat(8001)).ok,false);
 assert.equal(set(0,1,'',{op:'reset'}).state.eu[0].values['5~A'],undefined);
 assert.equal(send('logout').ok,true);
 assert.equal(send('euSource').code,'AUTH');
 assert.equal(login().state.eu[1].version,1);
});
test('Logframe protects stable row and column IDs through insertion, deletion and restoration',()=>{
 const {send,login}=start();login();
 const save=(version,p)=>send('logframe',{sheet:2,version,...p});
 const id='r'+'a'.repeat(32),col='c'+'b'.repeat(32);
 assert.equal(save(0,{op:'insert',axis:'row',id,after:'4'}).state.eu[2].rows[1],id);
 assert.equal(save(1,{op:'insert',axis:'row',id,after:'4'}).ok,false);
 assert.equal(save(1,{op:'insert',axis:'col',id:col,after:'A',value:'Header'}).state.eu[2].cols[1],col);
 assert.equal(save(2,{op:'set',row:id,col,value:'0%'}).ok,true);
 assert.deepEqual(save(3,{op:'hide',axis:'row',id}).state.eu[2].hidden,[id]);
 assert.equal(save(4,{op:'hide',axis:'col',id:col}).ok,true);
 assert.equal(save(5,{op:'set',row:id,col,value:'error'}).ok,false);
 assert.equal(save(5,{op:'restore',axis:'row',id}).ok,true);
 const sheet=save(6,{op:'restore',axis:'col',id:col}).state.eu[2];
 assert.deepEqual(sheet.hidden,[]);assert.equal(sheet.values[id+'~'+col],'0%');
 assert.equal(sheet.values['head~'+col],'Header');
});

test('Meeting progress uses ten-point increments, preserves narratives, and does not overwrite project progress',()=>{
 const {send,login,context}=start();login();
 const key='7'.repeat(32),id='1:baseline';
 const save=(activityProgress,version=0)=>send('saveMinute',{id,key,version,value:{date:'2027-03-05',activityProgress,expectedOutput:'Target'}});
 for(const bad of [0,-10,1,15,'10','30%',true,50.1,110])assert.equal(save(bad).ok,false);
 let version=0;
 for(let n=10;n<=100;n+=10){
  const r=save(n,version);assert.equal(r.state.minutes[key].activityProgress,n);
  assert.equal(r.state.items[id],undefined);version=r.state.minutes[key].version;
 }
 const prev={key,id,version,createdAt:'2026-01-01',date:'2026-01-01',activityProgress:'Original narrative'};
 const s={revision:version,items:{},minutes:{[key]:prev}};
 context.saveJournal_(s,{action:'saveMinute',revision:version,version,id,key,value:{date:prev.date,activityProgress:40,expectedOutput:'Revised'}});
 assert.equal(s.minutes[key].legacyProgress,prev.activityProgress);
 assert.equal(s.minutes[key].activityProgress,40);assert.equal(s.minutes[key].expectedOutput,'Revised');
 assert.equal(save('',version).state.minutes[key].activityProgress,null);
});
test('Old password payloads, verifier replay and old sessions cannot authenticate',()=>{
 const {send,context,login}=start();
 const verifier=context.PropertiesService.getScriptProperties().getProperty('WAVES_TEAM_VERIFIER');
 assert.equal(send('login',{username:'WAVES',password:'previous'}).code,'DENIED');
 assert.equal(send('login',{username:'WAVES',proof:verifier}).code,'DENIED');
 const oldToken='a'.repeat(64);
 context.CacheService.getScriptCache().put('portal-'+oldToken,String(Date.now()+10000));
 assert.equal(send('sync',{token:oldToken}).code,'AUTH');
 assert.ok(login().ok);
});

const trainingRow={year:'2',code:'A1.1.2',name:'Lokakarya',date:'2027-02-08',gender:'F',target:30,progress:27,achievement:null};
test('Training groups retain individual edits, zero values, overachievement and shared updates',()=>{
 const {send,login}=start(),key='5'.repeat(32),key2='6'.repeat(32);
 const first={key,value:trainingRow,version:0};
 assert.equal(send('saveTraining',first).code,'AUTH');
 assert.equal(send('trainingFile',{key}).code,'AUTH');
 login();
 const a=send('saveTraining',first).state.trainings[key];
 assert.equal(a.version,1);assert.equal(a.achievement,null);
 const other={...trainingRow,gender:'M',progress:0,target:0,achievement:0};
 assert.ok(send('saveTraining',{...first,key:key2,revision:0,value:other}).ok);
 assert.equal(send('saveTraining',first).code,'STALE');
 const edit={...first,version:1,value:{...trainingRow,progress:36,achievement:120.75},revision:1};
 const s=send('saveTraining',edit).state;
 assert.equal(s.trainings[key2].gender,'M');assert.equal(s.trainings[key2].progress,0);
 assert.equal(s.trainings[key].achievement,120.75);assert.equal(s.trainings[key].version,2);
 assert.equal(send('saveTraining',edit).code,'STALE');
 assert.deepEqual(send('sync',{revision:0}).state,s);
 assert.deepEqual(login().state,s);assert.deepEqual(s.items,{});assert.deepEqual(s.evidence,{});
});
test('Reject malformed training data before uploads or team state writes',()=>{
 const {send,login,files}=start();const initial=login().state;
 const row={key:'a'.repeat(32),value:trainingRow,version:0,filename:'test.pdf',payload:'JVBERi0='};
 for(const bad of [{year:'5'},{year:1},{code:' '},{name:''},{gender:'X'},{date:'2027-02-29'},{target:-1},{progress:2.5},{target:'5'},{achievement:0.001},{achievement:-1},{achievement:'70%'}]){
  assert.equal(send('saveTraining',{...row,value:{...trainingRow,...bad}}).ok,false);
 }
 for(const bad of [{key:'../x'},{filename:'../x.pdf'},{filename:'x.exe'},{payload:'VGVzdA=='},{payload:null},{version:2}]){
  assert.equal(send('saveTraining',{...row,...bad}).ok,false);
 }
 assert.equal(send('trainingFile',row).ok,false);assert.equal(files.length,0);assert.deepEqual(login().state,initial);
});
test('Training files stay in the correct private folder across uploads and edits',()=>{
 const {context,send,login}=start();login();
 const created=[],files=[],dirs=new Map();
 function folder(path){
  const f={getFoldersByName(n){let child=dirs.get(path+'/'+n);return {hasNext:()=>!!child,next(){const d=child;child=null;return d}}},
   createFolder(n){const p=path+'/'+n;created.push(p);return folder(p)},
   getFilesByName(n){return {hasNext:()=>files.includes(path+'/'+n)}},
   createFile(b){files.push(path+'/'+b.name);return {getId:()=>'file_'+files.length,getName:()=>b.name,getSize:()=>b.getBytes().length}}};
  dirs.set(path,f);return f;
 }
 const root=folder('root');folder('root/Tahun 2');context.DriveApp.getFolderById=()=>root;
 const key='e'.repeat(32),row={key,value:trainingRow,version:0},file={key,filename:'notes.pdf',payload:'JVBERi0='};
 const props=context.PropertiesService.getScriptProperties();
 props.setProperty('WAVES_UPLOAD_ENABLED','false');
 assert.equal(send('saveTraining',{...row,...file}).ok,false);
 props.setProperty('WAVES_UPLOAD_ENABLED','true');
 assert.equal(send('saveTraining',{...row,...file,value:{...trainingRow,year:'1'}}).ok,false);
 assert.equal(created.length,0);
 const first=send('saveTraining',{...row,...file}).state.trainings[key];
 assert.deepEqual(files,['root/Tahun 2/Training Achievement/TA-'+key+'/notes.pdf']);
 assert.equal(first.files[0].driveId,'file_1');assert.ok(!JSON.stringify(first).includes(file.payload));
 assert.equal(send('trainingFile',{...file,version:1}).ok,false);
 assert.equal(send('trainingFile',{...file,filename:'other.pdf',version:0}).code,'STALE');
 assert.equal(send('trainingFile',{...file,filename:'other.pdf',version:1,id:'1:baseline',value:{year:'1'}}).ok,true);
 assert.equal(send('saveTraining',{...row,version:2,value:{...trainingRow,year:'1'}}).ok,false);
 const saved=send('saveTraining',{...row,version:2,value:{...trainingRow,name:'Renamed'}}).state;
 assert.equal(files.length,2);assert.equal(created.length,2);assert.equal(saved.trainings[key].files.length,2);
 assert.equal(saved.trainings[key].files[1].driveId,'file_2');assert.deepEqual(saved.evidence,{});
 assert.deepEqual(login().state,saved);
});
