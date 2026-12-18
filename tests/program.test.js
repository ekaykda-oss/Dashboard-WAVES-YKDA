const test=require('node:test'),assert=require('node:assert/strict');
const {assessIndicator}=require('../web/program.js');
const i={annual:{1:{metric:{value:0,unit:'count'}},2:{metric:{value:10,unit:'count'}},3:{metric:{value:30,unit:'%'}}},actuals:{1:{value:0,unit:'count'},2:{value:12,unit:'count'},3:{value:5,unit:'count'}}};
test('no ratios for zero target or mismatched units',()=>{
 assert.equal(assessIndicator(i,1).ratio,undefined);assert.equal(assessIndicator(i,3).ratio,undefined);
 assert.equal(assessIndicator(i,2).ratio,1.2);assert.equal(assessIndicator(i,2).label,'Tercapai');
 assert.equal(assessIndicator(i,4).ratio,undefined);
});
