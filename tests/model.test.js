const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {matches,aggregate,joinData,checkDue,overdue,status,addMonth,spanDays}=require('../web/model.js');
test('kosong berbeda dari nol',()=>{
 assert.deepEqual([null,0,.8,1].map(status),[0,1,2,3]);
 const t={value:null,end:'2026-12-17',target:1};
 assert.equal(overdue(t,'2026-12-18'),false);
 assert.equal(checkDue(t,'2026-12-18'),true);
 assert.equal(overdue({...t,value:0},'2026-12-18'),true);
 assert.equal(overdue({...t,value:.5},'2026-12-17'),false);
 assert.equal(overdue({...t,value:1},'2026-12-18'),false);
});
test('bobot dan cakupan',()=>{
 const s=aggregate([{group:1,value:0},{group:1,value:null},{group:2,value:1}]);
 assert.equal(s.progress,.5);assert.equal(s.coverage,.75);assert.equal(s.done,1);
 assert.equal(aggregate([]).progress,null);
});
test('tanggal kalender',()=>{
 assert.equal(addMonth('2026-12',1),'2027-01');
 assert.equal(spanDays('2028-02-01','2028-03-01'),29);
});
test('filter bertingkat',()=>{
 const t={outcome:'1',output:'1.1',value:null,end:'2026-12-17',search:'output',pic:'X'};
 assert.ok(matches(t,{pic:'X',status:'0',q:'Out',output:'1.1',month:'2026-12',deadline:'review'},'2026-12-18'));
 assert.ok(!matches(t,{status:'1'},'2026-12-18'));
});
if(process.env.WAVES_JSON)test('rekonsiliasi snapshot lokal dengan sumber Excel',()=>{
 const d=JSON.parse(fs.readFileSync(process.env.WAVES_JSON,'utf8')),items=joinData(d);
 assert.ok(Math.abs(aggregate(items).progress-d.summary.progress)<1e-10);
 assert.equal(aggregate(items).count,d.groups.length);
 assert.equal(items.length,d.tasks.length);
 assert.equal(new Set(items.map(t=>t.row)).size,items.length);
 for(const group of d.groups){
  assert.equal(items.filter(t=>t.group===group.id).length,group.refs.length);
 }
});

require('./program.test.js');
