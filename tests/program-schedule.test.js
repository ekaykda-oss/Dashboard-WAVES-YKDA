const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({});
for(const f of ['manual-progress.js','program-schedule.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../web',f),'utf8'),ctx);
const S=vm.runInContext('ProgramSchedule',ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
test('annual activity identity isolates equal codes, merges schedules, and keeps unscheduled entries',()=>{
 const key='custom-'+'a'.repeat(32),value={name:'Field session',code:'A1',program:'Training',start:'2027-02-01',end:'2027-02-03'};
 const records={['2:'+key]:{value,revision:1},'2:baseline':{value:{...value,name:'Not canonical'},revision:2}};
 const result=S.combine([{key:'baseline',name:'Baseline'},{key:'unscheduled',name:'No date'}],records,'2');
 assert.equal(result.length,3);
 assert.equal(result[0].name,'Baseline');
 assert.equal(result[2].custom,true);
 assert.equal(S.combine([{key:'baseline',name:'Other year'}],records,'1')[0].schedule,undefined);
 assert.deepEqual(plain(S.onDay(result,'2027-02-02').map(e=>e.key)),['baseline',key]);
 assert.equal(S.onDay(result,'2027-02-04').length,0);
 assert.equal(S.onDay(result,'2027-02-02','start').length,0);
 assert.equal(S.onDay(result,'2027-02-03','end').length,2);
});
test('year list, calendar and Gantt render exactly the same saved progress, including unknown and zero',()=>{
 const c=vm.createContext({document:{querySelector(){return null},addEventListener(){}},console});
 for(const name of ['model.js','icons.js','year2-plan.js','manual-progress.js','program-schedule.js','program.js','app.js']){
  const source=fs.readFileSync(path.join(__dirname,'../web',name),'utf8');
  vm.runInContext(name==='app.js'?source.replace(/\nload\(\);\s*$/,''):source,c);
 }
 vm.runInContext(`
 data={mode:'drive',programDocuments:{1:{entries:[{key:'blank',name:'Not scheduled'}]},2:{entries:[{key:'zero',name:'Zero progress'},{key:'test',name:'Reported progress'}]}},
 manualProgress:{enabled:true,canEdit:true,schedules:{'2:zero':{value:{start:'2027-02-01',end:'2027-02-04'}},'2:test':{value:{start:'2027-02-01',end:'2027-02-03'}}},
 records:{'2:zero':{value:{mode:'percent',actual:0,target:100,unit:'%'}},'2:test':{value:{mode:'percent',actual:60,target:100,unit:'%'}}}}};
 year='2';cal='2027-02';selected='2027-02-02';
 `,c);
 const annual=vm.runInContext('programYearPage()',c);
 const calendar=vm.runInContext("programCalendar('')",c);
 const gantt=vm.runInContext("programGantt('')",c);
 for(const html of [annual,calendar,gantt]){
  assert.match(html,/Reported progress/);assert.match(html,/60%/);assert.match(html,/Zero progress/);assert.match(html,/0%/);
 }
 assert.match(gantt,/width:60%/);assert.match(gantt,/Aktivitas belum dijadwalkan/);assert.match(gantt,/Not scheduled/);
 assert.doesNotMatch(vm.runInContext("programGantt('1')",c),/Reported progress/);
 vm.runInContext("data.manualProgress.records['2:test'].value.actual=80",c);
 assert.match(vm.runInContext("programGantt('')",c),/width:80%/);
 assert.match(vm.runInContext("programCalendar('')",c),/80%/);
});

test('monthly agenda includes multi-day events once, supports start/end filters, and validates dates',()=>{
 const items=[
  {key:'cross',name:'Cross-month',year:'1',schedule:{value:{start:'2027-01-30',end:'2027-02-02'}}},
  {key:'single',name:'Single day',year:'3',schedule:{value:{start:'2027-02-15',end:'2027-02-15'}}},
  {key:'next',name:'Next month',year:'4',schedule:{value:{start:'2027-03-01',end:'2027-03-01'}}},
  {key:'none',name:'Unscheduled',year:'2'}
 ];
 const keys=mode=>plain(S.onMonth(items,'2027-02-01','2027-03-01',mode).map(e=>e.key));
 assert.deepEqual(keys('span'),['cross','single']);
 assert.deepEqual(keys('start'),['single']);
 assert.deepEqual(keys('end'),['cross','single']);
 assert.equal(S.validRange('',''),true);
 assert.equal(S.validRange('2028-02-29','2028-02-29'),true);
 for(const [a,b] of [['2027-02-29','2027-03-01'],['2027-02-30','2027-03-01'],['2027-02-01',''],['2027-02-02','2027-02-01'],['2101-01-01','2101-01-02']]){
  assert.equal(S.validRange(a,b),false);
 }
});

test('annual row actions preserve activity identity, permissions and related program group',()=>{
 const c=vm.createContext({document:{querySelector(){return null},addEventListener(){}},console,crypto:{randomUUID:()=> 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}});
 for(const name of ['model.js','icons.js','year2-plan.js','manual-progress.js','program-schedule.js','program.js','app.js']){
  const source=fs.readFileSync(path.join(__dirname,'../web',name),'utf8');
  vm.runInContext(name==='app.js'?source.replace(/\nload\(\);\s*$/,''):source,c);
 }
 vm.runInContext(`
  data={mode:'drive',upload:{enabled:true},programDocuments:{1:{entries:[{key:'same',name:'First',state:'ready',folder:{url:'https://drive.google.com/drive/folders/x'},outcome:'1'}]},2:{entries:[{key:'same',name:'Second',state:'missing',outcome:'2'}]}},manualProgress:{enabled:true,canEdit:true,records:{},schedules:{'1:same':{revision:1,value:{name:'First',program:'Group A',pic:'Other PIC',start:'2027-01-01',end:'2027-01-02'}}}}};
  let result;openDrawer=(title,html)=>{result={title,html}};
 `,c);
 const run=code=>vm.runInContext(code,c);
 const first=run("programRows(programItems('1'))"),second=run("programRows(programItems('2'))");
 assert.match(first,/<th[^>]*>Tindakan<\/th>/);
 assert.match(first,/data-action="programOpen:1:same"/);
 assert.match(first,/data-action="scheduleEdit:1:same"/);
 assert.match(first,/data-action="scheduleRelated:1:same"/);
 assert.match(first,/data-action="manualEdit:1:same"/);
 assert.doesNotMatch(second,/data-action="programOpen:2:same"/);
 assert.match(second,/schedule-action--upload" disabled/);
 run("handle('scheduleRelated:1:same')");
 const related=run('result.html');
 assert.match(related,/data-key="custom-aaaaaaaaaaaa4aaa8aaaaaaaaaaaaaaa"/);
 assert.match(related,/name="program"[^>]*value="Group A"/);
 assert.match(related,/name="name"[^>]*value=""/);
 assert.match(related,/name="pic"[^>]*value=""/);
 assert.match(related,/name="start"[^>]*value=""/);
 assert.match(related,/<option value="1" selected>/);
 run("handle('scheduleEdit:1:same')");
 assert.match(run('result.html'),/data-key="same" data-revision="1"/);
 run("data.manualProgress.canEdit=false");
 const readonly=run("programRows(programItems('1'))");
 assert.doesNotMatch(readonly,/data-action="schedule(Edit|Related):/);
 assert.doesNotMatch(readonly,/data-action="manualEdit:/);
});
