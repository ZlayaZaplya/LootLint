'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),audit=require('./docs/audit.js'),importer=require('./docs/importers.js');
const before=require('./examples/economy/before.json'),after=require('./examples/economy/after.json');
const clone=structuredClone;
test('synthetic trade crosses break-even, unchanged control and reverse',()=>{
 const r=audit(after,before);
 a.deepEqual(r.review.margin_transitions.map(x=>[x.before,x.after]),[[-4,4]]);
 a.equal(audit(before,before).review.margin_transitions.length,0);
 a.deepEqual(audit(before,after).review.margin_transitions.map(x=>[x.before,x.after]),[[4,-4]]);
 a.equal(r.economy.repeatable_gains.length,0);
});
test('unknown price never produces a fictional transition or passing rule',()=>{
 const bad=clone(after);delete bad.items[1].sell;
 bad.policies={rules:[{id:'min-margin',scope:'process',target:'delivery',metric:'profit',min:0}]};
 const r=audit(bad,before);a.equal(r.economy.processes[0].profit,null);
 a.equal(r.review.margin_transitions.length,0);a.equal(r.policies.status,'unverifiable');
});
test('economy-only inputs must be explicit and probability policies unverifiable',()=>{
 a.throws(()=>audit({...before,economy_only:false}));
 const p=clone(after);p.policies={max_indirect_probability_change_pp:1};
 a.equal(audit(p,before).policies.status,'unverifiable');
});
test('split economy import agrees with same model',()=>{
 const files=[{name:'items.csv',text:'id,buy,sell\nWood,10,\nPlank,,24'},{name:'economy.json',text:JSON.stringify(after.economy)}];
 a.throws(()=>importer(files),/tables/);
 const p=importer([...files,{name:'config.json',text:'{"economy_only":true}'}]);
 a.equal(audit(p).economy.processes[0].profit,4);
});
test('native paths lose and regain reachability rather than assuming new ID',()=>{
 const x={economy_only:true,items:[{id:'base'},{id:'extra'},{id:'product'}],economy:{initial_items:['base'],processes:[]},recipes:[{id:'make',inputs:{base:1},output:'product'}]};
 const y=clone(x);y.recipes[0].inputs.extra=1;
 a.ok(audit(y,x).findings.some(z=>z.code==='ACQUISITION_LOST'&&z.target==='product'));
 a.ok(audit(x,y).findings.some(z=>z.code==='ACQUISITION_GAINED'&&z.target==='product'));
});
