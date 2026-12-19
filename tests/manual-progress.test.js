const test=require('node:test'),assert=require('node:assert/strict'),P=require('../web/manual-progress.js');
const percent=actual=>({mode:'percent',target:100,actual,unit:'%'});
const quantity=(target,actual)=>({mode:'quantity',target,actual,unit:'orang'});
test('manual zero and unknown distinct; ratios not rounded into achieved status',()=>{
 assert.equal(P.assess(null).label,'Belum diisi');
 assert.equal(P.assess(percent(0)).ratio,0);
 assert.equal(P.assess(percent(0)).label,'Belum tercapai');
 assert.equal(P.assess(quantity(50,45)).ratio,.9);
 assert.equal(P.assess(percent(100)).label,'Tercapai');
 assert.equal(P.assess(quantity(10,12)).ratio,1.2);
 assert.equal(P.assess(quantity(10,12)).label,'Melampaui target');
 assert.equal(P.formatRatio(99.999),'>99,99%');
 for(const v of [quantity(0,0),quantity(5,-1),percent(101),percent(2.5),percent(NaN),{...quantity(2,1),unit:' '},{...quantity(2,1),unit:'%'}])assert.throws(()=>P.validate(v));
});
test('local persistence isolates duplicate codes and years, revision conflict and clear',()=>{
 const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
 assert.equal(P.readLocal(storage,1,'baseline').value,null);
 P.writeLocal(storage,1,'baseline',percent(20),0);
 P.writeLocal(storage,1,'stakeholder',percent(100),0);
 P.writeLocal(storage,2,'baseline',quantity(50,45),0);
 assert.equal(P.readLocal(storage,1,'baseline').value.actual,20);
 assert.equal(P.readLocal(storage,1,'stakeholder').value.actual,100);
 assert.equal(P.readLocal(storage,2,'baseline').value.actual,45);
 assert.throws(()=>P.writeLocal(storage,1,'baseline',percent(100),0));
 const reset=P.writeLocal(storage,1,'baseline',null,1);assert.equal(reset.revision,2);
 assert.equal(P.readLocal(storage,1,'baseline').value,null);
 assert.equal(P.eligible(3,{key:'baseline'}),true);assert.equal(P.eligible(3,{key:'baseline',optional:true}),false);
});

test('ten-point entry, legacy data safe, equal activity weights and missing distinguished',()=>{
 assert.throws(()=>P.validate(percent(95),true));
 assert.equal(P.validate(percent(95)).actual,95);
 assert.deepEqual(P.summarize([{value:percent(20)},{value:quantity(10,12)},{value:null},{error:true}]),{count:4,reported:2,reached:1,missing:1,errors:1,sum:1.2,mean:.6,coverage:.5});
 assert.equal(P.summarize([{value:percent(0)}]).mean,0);
 assert.equal(P.summarize([{value:null}]).mean,null);
});
