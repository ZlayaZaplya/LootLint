'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const audit=require('./docs/audit.js'), parse=require('./docs/importers.js').parseJSON;
const project=()=>({items:[{id:'x',price:1},{id:'y',price:1}],tables:[{id:'t',entries:[{item:'x',weight:1}]}],economy:{processes:[]}});
test('loss of frequency invalidates global comparison without inventing a zero',()=>{
 const a=project();
 a.economy.processes=[{id:'income',currency_delta:{coins:10},runs_per_day:5}];
 const b=structuredClone(a);
 delete b.economy.processes[0].runs_per_day;
 b.policies={max_indirect_relative_change_pct:0};
 const r=audit(b,a);
 assert.equal(r.policies.status,'unverifiable');
 assert.equal(r.policies.passed,false);
 assert.equal(r.findings.find(f=>f.coverage_gap).level,'info');
 assert.equal(r.economy.currencies[0].complete,false);
 b.policies.require_complete=true;
 assert.equal(audit(b,a).findings.find(f=>f.coverage_gap).level,'error');
 b.policies={max_indirect_probability_change_pp:0};
 assert.equal(audit(b,a).policies.status,'pass');
});
test('limited search does not certify absence or hide an actual witness',()=>{
 const p=project();
 p.economy.max_cycle_checks=1;
 p.economy.processes=[{id:'normal',inputs:{x:1},outputs:{x:1}},{id:'copy',inputs:{x:1},outputs:{x:2}}];
 p.policies={forbid:['REPEATABLE_GAIN']};
 assert.equal(audit(p).policies.status,'unverifiable');
 p.economy.max_cycle_checks=2;
 assert.equal(audit(p).policies.status,'fail');
});
for(const reverse of [false,true])test('unchanged parent edge on nested '+(reverse?'addition':'removal'),()=>{
 const a=project();
 a.tables=[{id:'root',entries:[{table:'child',weight:1}]},{id:'child',entries:[{item:'x',weight:1},{item:'y',weight:1}]}];
 const b=structuredClone(a);
 b.tables[1].entries.pop();
 const r=reverse?audit(a,b):audit(b,a);
 const c=r.changes.find(c=>c.table==='root'&&c.item==='y'&&c.metric==='probability');
 assert.ok(c.impact.reasons.some(x=>x.code==='NESTED_TABLE_EDIT'));
 assert.ok(!c.impact.reasons.some(x=>x.code==='GROUP_EDGE_EDIT'));
});
test('duplicate JSON keys checked after decoding and per object',()=>{
 assert.throws(()=>parse('{"a":[{"id":1,\n"\\u0069d":2}]}'),/Duplicate JSON key.*line 2/);
 assert.deepEqual(parse('[{"a":"{}:"},{"a":2,"//":0,"//":1}]'),[{a:'{}:'},{a:2,'//':1}]);
});
test('reject monetary overflow before JSON serialization',()=>{
 const p=project();
 p.tables=Array.from({length:22},(_,i)=>({id:'t'+i,entries:[{...(i===21?{item:'x'}:{table:'t'+(i+1)}),weight:1,count:1e14}]}));
 p.items[0].price=100;
 assert.throws(()=>audit(p),/numeric range/);
});
test('decimal loop distinguishes break-even, deficit and a one-cent gain',()=>{
 const p=project();
 p.items.push({id:'z'});
 p.economy.max_cycle_steps=3;
 p.economy.processes=[
  {id:'a',inputs:{x:1},outputs:{y:1},currency_delta:{coins:0.1}},
  {id:'b',inputs:{y:1},outputs:{z:1},currency_delta:{coins:0.2}},
  {id:'c',inputs:{z:1},outputs:{x:1},currency_delta:{coins:-0.3}}];
 assert.equal(audit(p).economy.repeatable_gains.length,0);
 const last=p.economy.processes[2];
 last.currency_delta.coins=-0.29;
 const [w]=audit(p).economy.repeatable_gains;
 assert.equal(w.net_gain.currencies.coins,0.01);
 assert.equal(w.balances_after_steps.length,3);
 assert.equal(w.balances_after_steps[1].currencies.coins,0.3);
 last.outputs.x=2;
 last.currency_delta.coins=-0.30000000000000004;
 assert.equal(audit(p).economy.repeatable_gains.length,0);
 last.currency_delta.coins=-0.3;
 assert.equal(audit(p).economy.repeatable_gains[0].net_gain.items.x,1);
});
test('lost price is scoped to monetary checks',()=>{
 const a=project(),b=structuredClone(a);
 delete b.items[0].price;
 b.policies={max_indirect_changes:1};
 assert.equal(audit(b,a).policies.coverage_gaps[0].target,'t');
 b.policies={max_indirect_probability_change_pp:0};
 assert.equal(audit(b,a).policies.complete,true);
});
test('rare collection change from zero has no finite relative percent',()=>{
 const a=project();
 a.tables[0]={id:'t',mode:'collection',entries:[{item:'x',probability:0}]};
 const b=structuredClone(a);
 b.tables[0].entries[0].probability=1e-14;
 const c=audit(b,a).changes.find(x=>x.metric==='probability');
 assert.equal(c.percent,null);
 assert.ok(c.after>0&&c.after<1e-13);
});
test('explanations never splice a baseline edge onto a current descendant',()=>{
 const a=project();
 a.tables=[{id:'root',entries:[{table:'mid',weight:1}]},
  {id:'mid',entries:[{item:'x',weight:1}]},{id:'other',entries:[{item:'x',weight:1}]}];
 const b=structuredClone(a);
 b.tables[0].entries=[{item:'y',weight:1}];
 b.tables[1].entries=[{table:'other',weight:1}];
 b.tables[2].entries.push({item:'y',weight:1});
 const c=audit(b,a).changes.find(c=>c.table==='root'&&c.item==='x'&&c.metric==='probability');
 assert.ok(c.impact.reasons.some(x=>x.code==='GROUP_EDGE_EDIT'));
 assert.ok(!c.impact.reasons.some(x=>x.path.includes('other')));
});
test('thirteen distinct modified descendants produce an explicit cap notice',()=>{
 const a=project();
 a.tables[0].entries=[];
 for(let i=0;i<13;i++){
  a.tables[0].entries.push({table:'c'+i,weight:1});
  a.tables.push({id:'c'+i,entries:[{item:'x',weight:1},{item:'y',weight:1}]});
 }
 const b=structuredClone(a);
 for(const t of b.tables.slice(1))t.entries[0].weight=2;
 const c=audit(b,a).changes.find(c=>c.table==='t'&&c.item==='x'&&c.metric==='probability');
 assert.equal(c.paths_truncated,true);
 assert.equal(c.impact.reasons.filter(r=>r.path.length===2).length,12);
});
