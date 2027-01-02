'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {playerPlan,dependencyGraph,traceGraph,timeline}=require('./docs/lab.js');
const audit=require('./docs/audit.js');
test('coverage counts zero prices and reports missing data separately',()=>{
 const r=audit({items:[{id:'x',price:0},{id:'y',sell:0}],tables:[{id:'t',entries:[{item:'y',weight:1}]}]});
 assert.deepEqual(r.coverage.price,{known:1,total:2,missing:['y']});
 assert.equal(r.coverage.expected_value.known,0);
 assert.equal(r.coverage.flow.total,0);
});
test('player forecast is based on first success and stable for rare events',()=>{
 const p=playerPlan(.5,3,2,.875);
 assert.equal(p.mean,2);assert.equal(p.minutes,4);
 assert.equal(p.attempts_for_goal,3);assert.equal(p.chance,.875);
 assert.equal(playerPlan(1,1,1,.99).attempts_for_goal,1);
 assert.equal(playerPlan(0,3,1,.8).mean,null);
 assert.ok(playerPlan(1e-18,1000,1,.5).chance>0);
 for(const invalid of [0,1.2,NaN,-4])assert.throws(()=>playerPlan(.2,invalid,1,.5));
});
test('graphs follow loot and crafting, ignore inactive edges and terminate on cycles',()=>{
 const g=dependencyGraph({tables:[{id:'a',entries:[{item:'x',weight:1},{item:'y',probability:0}]}],
 recipes:[{id:'b',inputs:{x:1},output:'z'}],economy:{processes:[{id:'p',inputs:{z:1},outputs:{x:1}}]}});
 assert.equal(traceGraph(g,'table / a').links.length,5);
 assert.equal(traceGraph(g,'table / a',2).truncated,true);
});
test('cumulative drift can cross a threshold while all adjacent changes stay below',()=>{
 const series=[1,2,10].map(id=>({name:id,data:require('./examples/history/'+id+'.json')}));
 const history=timeline(series,20,audit);
 assert.ok(history.every(x=>!x.adjacent.rows.some(r=>r.flagged)));
 assert.equal(history[1].cumulative.rows[0].percent,25);
 assert.equal(history[1].cumulative.rows[0].flagged,true);
 assert.throws(()=>timeline([],20,audit));
});
test('history distinguishes a renamed table from a numeric change',()=>{
 const a=require('./examples/history/1.json'),b=structuredClone(a);
 b.tables[0].id='New';
 const result=timeline([{name:'A',data:a},{name:'B',data:b}],20,audit)[0].adjacent;
 assert.deepEqual(result.removed_tables,['Cache']);
 assert.deepEqual(result.added_tables,['New']);
 assert.equal(result.rows.length,0);
});
test('cyclic initial table cannot masquerade as a clean timeline',()=>{
 const a={items:[],tables:[{id:'loop',entries:[{table:'loop',weight:1}]}]};
 assert.throws(()=>timeline([{name:'A',data:a},{name:'B',data:a}],20,audit),/loop/);
});
