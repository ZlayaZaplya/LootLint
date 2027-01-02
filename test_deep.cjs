'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const audit=require('./docs/audit.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' != '+b);
const copy=x=>JSON.parse(JSON.stringify(x));
const row=(r,table,item,metric='probability')=>r.changes.find(x=>x.table===table&&x.item===item&&x.metric===metric);
const f=(r,code)=>r.findings.filter(x=>x.code===code);
const deep=which=>copy(require('./examples/deep/'+which+'.json'));
test('hidden sibling weight change propagates across unchanged parent with overlapping chances',()=>{
 const a=deep('before'),b=deep('after'),r=audit(b,a);
 const c=row(r,'root','token'),e=row(r,'root','token','expected_units');
 near(c.before,.36);near(c.after,.4133333333333333);
 near(e.before,.4);near(e.after,.4666666666666667);
 assert.equal(c.impact.kind,'indirect');assert.equal(c.flagged,false); // below relative 20%, still reported
 assert.ok(r.side_effects.includes(c));
 const cause=c.impact.reasons.find(x=>x.code==='NESTED_WEIGHT_NORMALIZATION');
 assert.deepEqual(cause.path,['root','child']);
 assert.equal(cause.before_total_weight,4);assert.equal(cause.after_total_weight,3);
 assert.deepEqual(cause.changed_siblings,[{item:'competitor',before_weight:2,after_weight:1}]);
 assert.ok(r.impact_groups.some(x=>x.cause==='child'&&x.code==='WEIGHT_NORMALIZATION'&&x.affected_count>=2));
 assert.equal(row(r,'child','competitor').impact.kind,'direct');
});
test('pinned real PR weight structure: exactly 8 untouched rows increase by 65.6716%',()=>{
 const old=[100,60,20,30,30,100,50,60,40,25,40],now=[10,60,20,30,30,10,10,60,40,25,40];
 const project=weights=>({items:weights.map((_,i)=>({id:'reward'+i})),tables:[{id:'common',entries:weights.map((weight,i)=>({item:'reward'+i,weight}))}]});
 const r=audit(project(now),project(old));
 const hidden=r.side_effects.filter(x=>x.metric==='probability'&&x.table==='common'&&x.impact.kind==='indirect');
 assert.equal(hidden.length,8);
 for(const x of hidden){near(x.percent,(555/335-1)*100);const reason=x.impact.reasons[0];assert.equal(reason.before_total_weight,555);assert.equal(reason.after_total_weight,335);assert.equal(reason.changed_sibling_count,3);}
});
test('proportional scaling and reorder do not invent effects; unresolved group fails closed',()=>{
 const p=deep('before'),q=copy(p);
 q.tables[1].entries.reverse();for(const e of q.tables[1].entries)e.weight*=7;
 const r=audit(q,p);assert.equal(r.changes.length,0);assert.equal(r.side_effects.length,0);
 q.tables.pop();assert.throws(()=>audit(q,p),/table/);
});
test('multi-hop propagation carries full dependency path and pricing changes are indirect',()=>{
 const a=deep('before');a.tables[0].entries[1].table='mid';a.tables.push({id:'mid',entries:[{table:'child',weight:1}]});
 const b=copy(a);b.tables[1].entries[1].weight=1;b.items[0].price=10;
 const r=audit(b,a);assert.deepEqual(row(r,'root','token').impact.reasons[0].path,['root','mid','child']);
 const value=r.changes.find(x=>x.table==='root'&&x.metric==='expected_value');
 assert.ok(value.impact.reasons.some(x=>x.code==='CATALOG_VALUE_EDIT'&&x.path.at(-1)==='token'));
});
test('direct edit plus unrelated weight change is classified mixed',()=>{
 const p=deep('before'),q=copy(p);q.tables[1].entries[0].weight=3;q.tables[1].entries[1].weight=1;
 // total unchanged -> no denominator effect, only direct at child.
 assert.equal(row(audit(q,p),'child','token').impact.kind,'direct');
 q.tables[1].entries[1].weight=2.5;
 assert.equal(row(audit(q,p),'child','token').impact.kind,'mixed');
});
function cycleProject(processes,opts={}){
 return {items:[{id:'a'},{id:'b'},{id:'c'}],tables:[{id:'root',entries:[{item:'a',weight:1}]}],economy:{processes,...opts}};
}
test('repeatable resource gain has executable seed and exact net witness; no repeated supersets',()=>{
 const p=cycleProject([{id:'first',inputs:{a:1},outputs:{b:2}},{id:'second',inputs:{b:1},outputs:{a:1}}]);
 const r=audit(p),w=r.economy.repeatable_gains;
 assert.equal(w.length,1);assert.deepEqual(w[0].sequence.map(x=>x.id),['first','second']);
 assert.deepEqual(w[0].starting_seed.items,{a:1});assert.deepEqual(w[0].net_gain.items,{b:1});
 assert.equal(f(r,'REPEATABLE_GAIN').length,1);
});
test('lossy, balanced, fee-bearing, one-off and input-deficit cycles are not free gain',()=>{
 for(const processes of [
  [{id:'first',inputs:{a:2},outputs:{b:1}},{id:'second',inputs:{b:1},outputs:{a:1}}],
  [{id:'first',inputs:{a:1},outputs:{b:1}},{id:'second',inputs:{b:1},outputs:{a:1}}],
  [{id:'first',inputs:{a:1},outputs:{b:2},currency_delta:{coins:-1}},{id:'second',inputs:{b:1},outputs:{a:1}}],
  [{id:'first',inputs:{a:1},outputs:{a:2},repeatable:false}],
  [{id:'first',inputs:{a:1,c:1},outputs:{b:2}},{id:'second',inputs:{b:1},outputs:{a:1}}]
 ])assert.equal(audit(cycleProject(processes)).economy.repeatable_gains.length,0);
});
test('multi-currency cycle witness is exact and bounded search reports truncation',()=>{
 const p=cycleProject([{id:'exchange1',currency_delta:{coins:-2,gems:2}},{id:'exchange2',currency_delta:{gems:-1,coins:2}}]);
 const r=audit(p);assert.ok(r.economy.repeatable_gains.some(x=>x.net_gain.currencies.gems===1));
 const q=copy(p);q.economy.max_cycle_checks=1;assert.equal(audit(q).economy.cycle_search.truncated,true);
});
test('scenario currencies include declared recipe fees and mark unknown process frequency',()=>{
 const p=deep('before');p.economy.processes[0].runs_per_day=3;
 const r=audit(p),c=r.economy.currencies.find(x=>x.currency==='coins');
 near(c.known_sources_per_day,20);near(c.known_sinks_per_day,15);near(c.known_net_per_day,5);assert.equal(c.complete,true);
 delete p.economy.recipe_rates;
 const q=audit(p).economy.currencies[0];
 assert.equal(q.complete,false);assert.ok(q.unknown_rate_processes.includes('recipe:smelt'));
});
test('upstream purchase edit changes an unchanged crafting process margin and deeper path',()=>{
 const a=deep('before'),b=deep('after'),r=audit(b,a);
 const x=r.economy_changes.find(x=>x.scope==='process'&&x.target==='polish'&&x.metric==='profit');
 assert.equal(x.impact.kind,'indirect');near(x.before,6);near(x.after,4);
 assert.ok(x.impact.reasons.some(x=>x.code==='UPSTREAM_ACQUISITION_COST'&&x.path.includes('ingot')));
 assert.ok(r.economy_changes.some(c=>c.target==='charm'&&c.metric==='acquisition_cost'&&c.impact.kind==='indirect'));
});
test('multi-output margin subtracts all input costs, missing resale remains unknown',()=>{
 const p=cycleProject([{id:'craft',inputs:{a:2},outputs:{b:2,c:1},currency_delta:{coins:-1}}]);
 Object.assign(p.items[0],{buy:3});p.items[1].sell=4;p.items[2].sell=2;
 near(audit(p).economy.processes[0].profit,3);
 delete p.items[2].sell;assert.equal(audit(p).economy.processes[0].profit,null);
});
test('structural reachability includes initial items and deterministic process chains; lost path flagged',()=>{
 const p=cycleProject([{id:'craft',inputs:{a:1},outputs:{b:1}},{id:'finish',inputs:{b:1},outputs:{c:1}}]);
 assert.deepEqual(audit(p).economy.reachability.reachable,['a','b','c']);
 const q=copy(p);q.tables[0]={id:'root',mode:'collection',entries:[]};const r=audit(q,p);
 assert.deepEqual(r.economy.reachability.unreachable,['a','b','c']);
 assert.equal(f(r,'ACQUISITION_LOST').length,3);
 assert.ok(r.economy_side_effects.some(c=>c.target==='c'&&c.metric==='reachable'));
});
test('policy catches derived effects below report threshold and refuses unverifiable constraints',()=>{
 const a=deep('before'),b=deep('after');b.policies=copy(require('./examples/deep/policies.json'));
 const r=audit(b,a,20);
 assert.ok(f(r,'POLICY_VIOLATION').some(x=>x.target==='root / token'&&x.actual>5&&x.limit===5));
 assert.equal(f(r,'POLICY_FORBIDDEN_FINDING').length,1);assert.equal(r.policies.passed,false);
 b.policies={rules:[{id:'delta',scope:'table',target:'root',item:'token',metric:'probability',max_delta_pct:5}]};
 assert.ok(f(audit(b),'POLICY_UNVERIFIABLE').length);
 b.policies={rules:[{id:'flow',scope:'currency',target:'coins',metric:'net_per_day',min:0}]};
 assert.ok(f(audit(b),'POLICY_UNVERIFIABLE').length);
});
test('policy compares from-zero and changing target membership honestly',()=>{
 const a=deep('before'),b=copy(a);
 a.tables[0].entries[0].probability=0;a.tables[0].entries[1].probability=0;
 b.policies={rules:[{id:'zero',scope:'table',target:'root',item:'token',metric:'probability',max_delta_pct:100}]};
 assert.ok(f(audit(b,a),'POLICY_VIOLATION').some(x=>x.percent===null));
 a.targets=[{id:'set',items:['token']}];b.targets=[{id:'set',items:['token','competitor']}];
 b.policies={rules:[{id:'member',scope:'table',target:'root',target_set:'set',metric:'probability',max_delta_abs:.9}]};
 assert.ok(f(audit(b,a),'POLICY_UNVERIFIABLE').some(x=>x.message.includes('membership')));
});
test('invalid economy or policy shapes rejected; intentional warnings can remain nonblocking',()=>{
 const a=deep('before');a.economy.processes.push({id:'oops',inputs:{not_real:1}});assert.throws(()=>audit(a),/economy/);
 const b=deep('before');b.policies={rules:[{id:'bad',scope:'typo',target:'root',metric:'probability',max:.5}]};assert.throws(()=>audit(b),/policies/);
 b.policies={severity:'warning',rules:[{id:'limit',scope:'table',target:'root',item:'token',metric:'probability',max:.01}]};
 assert.equal(f(audit(b),'POLICY_VIOLATION')[0].level,'warning');
});
test('rate-only edit does not turn an indirect process margin movement into a direct effect',()=>{
 const a=deep('before'),b=deep('after');b.economy.processes[0].runs_per_day=3;
 const r=audit(b,a);
 const c=r.economy_changes.find(x=>x.target==='polish'&&x.metric==='profit');
 assert.equal(c.impact.kind,'indirect');assert.ok(c.impact.reasons.every(x=>x.code!=='DIRECT_PROCESS_EDIT'));
});
test('currency unit change prevents invalid monetary comparison; probability unaffected',()=>{
 const a=deep('before'),b=deep('after');b.economy.base_currency='credits';
 b.policies={rules:[{id:'cost',scope:'item',target:'ore',metric:'acquisition_cost',max_delta_pct:50}]};
 const r=audit(b,a);assert.ok(f(r,'ECONOMY_COMPARISON_UNVERIFIABLE').length);assert.ok(f(r,'POLICY_UNVERIFIABLE').length);
 assert.ok(!r.changes.some(c=>['expected_value','net','expected_resale','opening_cost'].includes(c.metric)));
 assert.ok(row(r,'root','token'));
});
test('conditional positive witness marks unavailable seed',()=>{
 const p=cycleProject([{id:'dup',inputs:{c:1},outputs:{c:2}}]);const w=audit(p).economy.repeatable_gains[0];
 assert.equal(w.seed_items_reachable,false);assert.deepEqual(w.starting_seed.items,{c:1});
});
