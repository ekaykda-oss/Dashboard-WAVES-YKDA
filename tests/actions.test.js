const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const dirname=path.join(__dirname,'..');
test('public rows map exactly to all registered upload destinations and preserve program/year for new activity',()=>{
 const store=new Map(),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},location={href:''};
 const c=vm.createContext({localStorage,location,document:{querySelector(){return null},addEventListener(){}},window:{addEventListener(){}},console,crypto:{randomUUID:()=> 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}});
 for(const name of ['model.js','icons.js','year2-plan.js','demo.js','manual-progress.js','program-schedule.js','program.js','app.js']){
  let source=fs.readFileSync(path.join(dirname,name),'utf8');
  if(name==='app.js')source=source.replace(/\ndata=createDemoData\(now\);\s*all=joinData\(data\);\s*shell\(\);\s*$/,'');
  vm.runInContext(source,c);
 }
 const run=source=>vm.runInContext(source,c);
 run("data=createDemoData('2027-01-01');let result;openDrawer=(title,html)=>{result={title,html}}");
 const registry=JSON.parse(fs.readFileSync(path.join(dirname,'upload-activities.json'),'utf8'));
 const ids=JSON.parse(run("JSON.stringify(programItems().map(e=>programUploadAction(e.year,e).replace(/^upload:/,'')))"));
 assert.deepEqual(ids.sort(),Object.keys(registry).sort());
 for(const id of ids){
  run("handle("+JSON.stringify("upload:"+id)+")");
  assert.equal(location.href,'upload.html?activity='+encodeURIComponent(id));
 }
 const html=run("programRows(programItems('2'))");
 assert.match(html,/data-action="scheduleEdit:2:A1.1.2"/);
 assert.match(html,/data-action="scheduleRelated:2:A1.1.2"/);
 assert.match(html,/data-action="manualEdit:2:A1.1.2"/);
 run("handle('scheduleRelated:2:A1.1.2')");
 const related=run('result.html');
 assert.match(related,/name="program"[^>]*value="Outcome 1"/);
 assert.match(related,/<option value="2" selected>/);
 assert.match(related,/name="name"[^>]*value=""/);
 run("ProgramSchedule.saveLocal(localStorage,'3','custom-'+'a'.repeat(32),{name:'New',program:'Training',code:'',pic:'',start:'',end:''},0)");
 const custom=run("programRows(programItems('3'))");
 assert.match(custom,/schedule-action--upload" disabled/);
 assert.match(custom,/data-action="scheduleRelated:3:custom-/);
 assert.doesNotMatch(custom,/data-action="upload:/);
});
