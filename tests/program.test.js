const test=require('node:test'),assert=require('node:assert/strict');
const {assessIndicator}=require('../web/program.js');
const i={annual:{1:{metric:{value:0,unit:'count'}},2:{metric:{value:10,unit:'count'}},3:{metric:{value:30,unit:'%'}}},actuals:{1:{value:0,unit:'count'},2:{value:12,unit:'count'},3:{value:5,unit:'count'}}};
test('no ratios for zero target or mismatched units',()=>{
 assert.equal(assessIndicator(i,1).ratio,undefined);assert.equal(assessIndicator(i,3).ratio,undefined);
 assert.equal(assessIndicator(i,2).ratio,1.2);assert.equal(assessIndicator(i,2).label,'Tercapai');
 assert.equal(assessIndicator(i,4).ratio,undefined);
});

const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {WAVES_YEAR_TWO,yearTwoActivity,yearTwoObjective}=require('../web/year2-plan.js');
test('Year 2 references preserve 13 separate folder keys and 3-7-3 outcomes',()=>{
 const entries=WAVES_YEAR_TWO.entries;
 assert.equal(entries.length,13);assert.equal(new Set(entries.map(e=>e.key)).size,13);
 assert.deepEqual(['1','2','3'].map(o=>entries.filter(e=>e.outcome===o).length),[3,7,3]);
 const fstp=entries.find(e=>e.key==='fstp');assert.equal(fstp.code,'A2.2.6');assert.equal(fstp.outcome,'3');
 assert.equal(yearTwoActivity('1',fstp),undefined);
 assert.equal(yearTwoActivity('2',{...fstp,outcome:'2'}),undefined);
 assert.equal(yearTwoObjective('3','1'),undefined);
 assert.ok(yearTwoObjective('2','1').includes('gender equality and social inclusion'));
 assert.ok(entries.find(e=>e.key==='A3.2.2').activityTitle.includes('local ordinances / resolutions, campaigns'));
});
test('Year 2 production folder rows display full titles without changing permissions or keys',()=>{
 const entries=WAVES_YEAR_TWO.entries.map(e=>({...e,state:'missing'}));
 const data={mode:'drive',programDocuments:{2:{entries,choices:[],canCreate:true}}};
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const ctx={data,year:'2',esc,icon:()=>'',btn:(action,label)=>'<button data-action="'+action+'">'+label+'</button>',panel:(title,body,badge)=>title+body+badge,badge:s=>s,empty:s=>s,link:()=>''};
 vm.createContext(ctx);
 for(const file of ['year2-plan.js','manual-progress.js','program.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../web',file),'utf8'),ctx);
 const html=vm.runInContext('annualDocuments()',ctx);
 assert.equal((html.match(/class="program-folder"/g)||[]).length,13);
 assert.equal((html.match(/class="program-objective"/g)||[]).length,3);
 for(const e of entries){
  assert.ok(html.includes(esc(e.activityTitle)),e.key);
  assert.ok(html.includes('programCreate:2:'+e.key),e.key);
 }
 ctx.data.programDocuments[2].canCreate=false;
 assert.ok(!vm.runInContext('annualDocuments()',ctx).includes('programCreate:2:'));
});
