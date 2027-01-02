'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const audit=require('./docs/audit.js'),{summary}=require('./tools/markdown.cjs');
const {spawnSync}=require('node:child_process');
const read=name=>structuredClone(require('./examples/deep/'+name+'.json'));
function deep(){
 const p=read('after');p.policies=read('policies');
 return audit(p,read('before'));
}
const sample=(x=1,y=1)=>({items:[{id:'x',price:2},{id:'y',price:1}],tables:[{id:'chest',entries:[{item:'x',weight:x},{item:'y',weight:y}]}]});
const cap={id:'cap',scope:'table',target:'chest',metric:'probability',item:'x',max:.4};
test('derived rows, affected objects, rule identities and findings count different things',()=>{
 const r=deep(),n=r.review.counts;
 assert.deepEqual([n.metric_rows,n.objects,n.indirect_rows,n.flagged_tables,n.flagged_economy,n.flagged,n.violated_rules,n.violations],[15,10,11,6,5,11,3,5]);
 assert.equal(n.indirect_rows,r.side_effects.length+r.economy_side_effects.length);
 assert.ok(r.impact_groups.every(g=>g.examples.length>0));
 const lead=r.changes[r.review.lead_index];
 assert.equal(lead.item,'token');assert.equal(lead.table,'root');assert.equal(lead.flagged,false);
 assert.match(r.review.en[0].lines[0],/competitor weight 2 → 1.*total weight 4 → 3.*36% → 41.33333%.*5 pp.*20%/);
 assert.match(r.review.ru[0].lines[0],/общий вес.*шанс хотя бы одного.*5 п. п./);
});
test('persisting cap violation still blocks, separate from new and resolved bounds',()=>{
 const p=sample();p.policies={rules:[cap]};
 const first=audit(p,sample(1,4)),same=audit(p,sample());
 assert.equal(first.review.history.introduced[0].rule,'cap');
 assert.ok(same.review.history.persistent.some(f=>f.rule==='cap'));
 assert.equal(same.policies.status,'fail');
 assert.ok(same.findings.some(f=>f.code==='POLICY_VIOLATION'&&f.level==='error'));
 const q=sample(1,4);q.policies=p.policies;
 const fixed=audit(q,p);
 assert.ok(fixed.review.history.resolved.some(f=>f.rule==='cap'));
 assert.equal(fixed.policies.status,'pass');
 assert.equal(audit(p).review.history,null);
});
test('disabled cycle analysis is not a resolution',()=>{
 const a=sample(),b=sample();
 a.economy={processes:[{id:'copy',inputs:{x:1},outputs:{x:2}}]};
 const h=audit(b,a).review.history;
 assert.ok(h.uncertain.some(f=>f.code==='REPEATABLE_GAIN'));
 assert.ok(!h.resolved.some(f=>f.code==='REPEATABLE_GAIN'));
});
test('missing price is not described as a corrected value cap',()=>{
 const a=sample(),b=sample();delete b.items[0].price;
 b.policies={rules:[{id:'value',scope:'table',target:'chest',metric:'expected_value',max:1}]};
 const r=audit(b,a);
 assert.ok(r.review.history.uncertain.some(f=>f.rule==='value'));
 assert.equal(r.review.counts.unverifiable,1);
 assert.equal(r.review.counts.violated_rules,0);
});
test('absolute probability delta is in points and not a relative shift',()=>{
 const p=sample(3);p.policies={rules:[{...cap,max:1,max_delta_abs:.1}]};
 const v=audit(p,sample()).review.en.find(x=>x.title==='Policy violations');
 assert.match(v.lines[0],/25 pp > 10 pp/);
});
test('signed monetary bounds retain the sign, even for negative margin',()=>{
 const a=sample();a.tables[0].cost=10;for(const i of a.items)i.sell=1;
 a.policies={rules:[{id:'loss',scope:'table',target:'chest',metric:'net',min:-1}]};
 assert.match(audit(a).review.en.find(x=>x.title==='Policy violations').lines[0],/-9 coins < -1 coins/);
});
test('native CLI reports weight line numbers and identical blocking decisions with Markdown',()=>{
 const args=['audit.cjs','examples/deep/after.json','examples/deep/before.json','--policy','examples/deep/policies.json'];
 const run=extra=>spawnSync(process.execPath,[...args,...extra],{encoding:'utf8'});
 const json=run([]),md=run(['--markdown']);
 assert.equal(json.status,1);assert.equal(md.status,1);
 const r=JSON.parse(json.stdout);
 assert.deepEqual(r.review.weight_locations.map(x=>[x.file,x.line]),[['before.json',6],['after.json',64]]);
 assert.match(md.stdout,/after.json:64 \/tables\/1\/entries\/1\/weight/);
 assert.equal(md.stdout,summary(r,'FAILED'));
});
test('line mapping ignores quoted delimiters and comments, preserves the project JSON',()=>{
 const parse=require('./docs/importers.js').parseJSON;
 const p=sample(1,2);p.tables[0].entries[0].note='}, "weight":4';
 const text=JSON.stringify(p,null,2).replaceAll('\n','\r\n');
 const q=parse(text,'data.json');assert.equal(JSON.stringify(q),JSON.stringify(p));
 const review=audit(q,sample()).review;
 assert.equal(review.weight_locations.at(-1).line,text.split('\n').findIndex(s=>s.includes('"weight": 2'))+1);
});
test('summary has explicit caps and escapes identifiers without hiding data in JSON',()=>{
 const p=sample();p.policies={rules:Array.from({length:9},(_,i)=>({...cap,id:'[rule] | <x>'+i}))};
 const r=audit(p),part=r.review.en.find(x=>x.title==='Policy violations');
 assert.equal(part.hidden,3);assert.equal(r.policies.rules.length,9);
 const md=summary(r,'FAILED');assert.match(md,/3 more rows/);assert.doesNotMatch(md,/<x>/);
 assert.match(md,/&lt;x&gt;/);
});
test('separate item and target set with the same id count as distinct objects',()=>{
 const a=sample(),b=sample(1,2);
 a.targets=b.targets=[{id:'x',items:['x']}];
 const r=audit(b,a);
 assert.equal(r.review.counts.objects,4);
 assert.equal(r.review.counts.metric_rows,7);
});
test('a narrow violation never displays two identical rounded numbers',()=>{
 const p=sample();
 p.policies={rules:[{...cap,max:.499999999}]};
 const line=audit(p).review.en.find(x=>x.title==='Policy violations').lines[0];
 assert.match(line,/50% > 49\.99999/);
});
