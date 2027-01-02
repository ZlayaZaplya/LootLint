'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const audit=require('./docs/audit.js'),build=require('./tools/field-models.cjs'),convert=require('./docs/importers.js');
const pair=name=>['before','after'].map(v=>structuredClone(build(name,v)));
const transition=p=>p.review.margin_transitions;
const bound=target=>({rules:[{id:'check-margin',scope:'process',target,metric:'profit',min:0}]});
test('all six bundled fixtures match the pinned projections',()=>{
 for(const game of ['ss14','mindustry','endless-sky'])for(const side of ['before','after']){
  const p=require('./examples/field/models/'+game+'/'+side+'.json');
  assert.deepEqual(p,build(game,side));
  const r=audit(p);assert.equal(r.tables.length,0);assert.ok(!r.findings.some(f=>f.code==='NO_DROP'));
 }
});
test('empty or omitted tables require explicit economy scope, cannot hide conflicting data',()=>{
 const [a]=pair('ss14');
 for(const change of [{economy_only:false},{economy_only:'true'},{economy:null},{roots:[]},{targets:[]},{tables:[{id:'t'}]}])
  assert.throws(()=>audit({...a,...change}));
 assert.throws(()=>audit(a,{items:a.items,tables:[{id:'t',mode:'collection',entries:[]}]}),/same economy_only/);
 assert.throws(()=>audit({items:[],tables:[]}));
});
test('split CSV and economy JSON require explicit opt-in to omit tables',()=>{
 const [a]=pair('ss14');
 const files=[{name:'items.csv',text:'id,buy,sell\nCrateFunArtSupplies,500,\nBountyCrayon payout,,4000'},{name:'economy.json',text:JSON.stringify(a.economy)}];
 assert.throws(()=>convert(files),/tables/);
 const p=convert([...files,{name:'config.json',text:'{"economy_only":true}'}]);
 assert.equal(audit(p).economy.processes[0].profit,2500);
});
test('excluded probability limits cannot silently pass',()=>{
 const [a,b]=pair('ss14');b.policies={max_indirect_probability_change_pp:2};
 assert.equal(audit(b,a).policies.status,'unverifiable');
});
test('SS14 one order reaches break-even, never a gain loop',()=>{
 const [a,b]=pair('ss14'),r=audit(b,a);
 assert.equal(r.economy.processes[0].input_cost,1500);
 assert.deepEqual(transition(r).map(x=>[x.before,x.after,x.to]),[[2500,0,'even']]);
 assert.deepEqual(r.economy.repeatable_gains,[]);
 assert.ok(!audit(a).findings.some(f=>f.code.includes('GAIN')));
 assert.equal(transition(audit(a,a)).length,0);
});
test('missing crate price cannot imply a zero cost, numeric shift or a crossing',()=>{
 const [a,b]=pair('ss14');delete b.items[0].buy;b.policies=bound('BountyCrayon');
 const r=audit(b,a);assert.equal(r.economy.processes[0].profit,null);
 assert.equal(r.policies.status,'unverifiable');assert.deepEqual(transition(r),[]);
 assert.ok(!r.findings.some(f=>f.code==='ECONOMY_SHIFT'&&f.metric==='profit'));
});
test('Endless Sky keeps four reversals even above the largest reporting threshold',()=>{
 const [a,b]=pair('endless-sky');
 const r=audit(b,a,10000);
 assert.deepEqual(transition(r).map(x=>[x.before,x.after]),[[-51,84],[-15,55],[-60,83],[-43,148]]);
 assert.equal(r.review.counts.flagged,0);
 assert.equal(r.economy_side_effects.length,20);
 assert.equal(r.economy_changes.filter(c=>c.target.includes('Menkar')).length,0);
 assert.ok(r.economy_changes.every(c=>c.impact.kind==='indirect'&&c.impact.reasons[0].code==='UPSTREAM_SELL_EDIT'));
 assert.equal(transition(audit(a,b)).filter(x=>x.to==='negative').length,4);
});
test('missing Endless Sky quote is not evidence of a loss',()=>{
 const [a,b]=pair('endless-sky');
 delete b.items.find(i=>i.id==='Alcyone / Electronics').sell;
 b.policies=bound('Zaurak → Alcyone / Electronics');
 const r=audit(b,a);assert.equal(r.policies.status,'unverifiable');
 assert.equal(transition(r).length,3);assert.ok(!transition(r).some(x=>x.target.includes('Electronics')));
});
test('Mindustry identifies which material blocked the recipe, with an available-material control',()=>{
 const [a,b]=pair('mindustry');
 const r=audit(b,a);
 const loss=r.findings.filter(f=>f.code==='ACQUISITION_LOST');
 assert.equal(loss.length,1);assert.equal(loss[0].target,'plated-conduit');
 assert.deepEqual(loss[0].blockers,[{kind:'recipe',action:'build plated-conduit',item:'plastanium',required:1}]);
 for(const p of [a,b])p.economy.initial_items.push('plastanium');
 assert.equal(audit(b,a).economy_changes.length,0);
});
test('disabled reachability means no proven loss and an unverifiable rule',()=>{
 const [a,b]=pair('mindustry');b.economy.check_reachability=false;
 b.policies={rules:[{id:'must-build',scope:'item',target:'plated-conduit',metric:'reachable',min:1}]};
 const r=audit(b,a);
 assert.ok(!r.findings.some(x=>x.code==='ACQUISITION_LOST'));
 assert.equal(r.policies.status,'unverifiable');
});
test('round-off residual does not manufacture a margin transition',()=>{
 const [a,b]=pair('ss14');
 b.items[0].buy=.1;b.items[1].sell=.3;
 const r=audit(b,a);
 assert.equal(transition(r).length,0);
 assert.ok(r.economy_changes.find(x=>x.metric==='profit').uncertain_sign);
});
test('a forbidden loot finding in economy-only mode has no observable scope',()=>{
 const [a]=pair('ss14');a.policies={forbid:['NO_DROP']};
 assert.equal(audit(a).policies.status,'unverifiable');
});
test('currency switch never produces a fictitious reversal',()=>{
 const [a,b]=pair('ss14');b.economy.base_currency='tokens';
 const r=audit(b,a);assert.deepEqual(transition(r),[]);
 assert.ok(r.findings.some(x=>x.code==='ECONOMY_COMPARISON_UNVERIFIABLE'));
});
test('a second path with reachable inputs prevents a false loss',()=>{
 const [a,b]=pair('mindustry');b.recipes.push({id:'alternative',inputs:{thorium:5},output:'plated-conduit'});
 assert.ok(!audit(b,a).findings.some(f=>f.code==='ACQUISITION_LOST'));
});
test('missing payout remains unknown in the CI summary without a break-even event',()=>{
 const [a,b]=pair('ss14');
 delete b.items[1].sell;
 const r=audit(b,a);
 assert.equal(r.economy.processes[0].profit,null);
 assert.equal(transition(r).length,0);
 assert.match(require('./tools/markdown.cjs').summary(r,'review','report.json'),/Unknown margins.*?sale price — BountyCrayon payout/s);
 b.items[1].sell=0;
 assert.doesNotMatch(require('./tools/markdown.cjs').summary(audit(b,a),'review','report.json'),/Unknown margins/);
});
