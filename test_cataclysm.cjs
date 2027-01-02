'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const audit=require('./docs/audit.js');
const convert=require('./docs/cataclysm.js');
const target={id:'tokens',items:['blue_token','green_token']};
const opts={roots:['single_cache','double_cache'],targets:[target]};
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,actual+' != '+expected);
const row=(r,id)=>r.tables.find(t=>t.id===id);
const reward=(r,id,item)=>row(r,id).rewards.find(x=>x.item===item);
const hit=(r,id)=>row(r,id).targets[0];
const group=(id,subtype,entries)=>({type:'item_group',id,subtype,entries});
const example=which=>require('./examples/cataclysm/'+which+'.json');
test('synthetic native-format regression: exclusive, collection, repeated gates and union',()=>{
 const old=convert([example('before')],opts), current=convert([example('after')],opts);
 const r0=audit(old),r1=audit(current,old);
 near(hit(r0,'single_cache').probability,.08);
 near(hit(r0,'double_cache').probability,.128);
 near(hit(r0,'double_cache').expected_units,.16);
 near(hit(r1,'single_cache').probability,.3);
 near(hit(r1,'double_cache').probability,.3);
 assert.ok(r1.changes.some(c=>c.table==='double_cache'&&c.target==='tokens'&&c.metric==='probability'));
 assert.ok(r1.import_info.notes.some(s=>s.includes('inferred')));
 assert.ok(r1.baseline_import_info);
});
test('independent repeated item routes differ from weighted draws',()=>{
 const c=audit(convert([[group('root','collection',[{item:'a',prob:30},{item:'a',prob:20}])]]));
 near(reward(c,'root','a').probability,.44);near(reward(c,'root','a').expected_units,.5);
 const d=audit(convert([[group('root','distribution',[{item:'a',prob:30},{item:'b',prob:20}])]]));
 near(reward(d,'root','a').probability,.6);near(reward(d,'root','b').probability,.4);
});
test('uniform count range incl zero, zero quantity occupies distribution weight',()=>{
 const p={items:[{id:'a'},{id:'b'}],tables:[
  {id:'root',mode:'collection',entries:[{table:'child',probability:.5,count:[0,2]}]},
  {id:'child',mode:'distribution',entries:[{item:'a',weight:1},{item:'b',weight:1,count:[0,0]}]}
 ]};
 const r=audit(p);
 near(reward(r,'root','a').probability,.5*(0+.5+.75)/3);
 near(reward(r,'root','a').expected_units,.25);
 assert.equal(row(r,'child').rewards.length,1);
 near(reward(r,'child','a').probability,.5);
});
test('combined target is a union, not the sum of marginal odds',()=>{
 const c=audit(convert([[group('root','collection',[{item:'blue_token',prob:30},{item:'green_token',prob:20}])]],{targets:[target]}));
 near(hit(c,'root').probability,.44);near(hit(c,'root').expected_units,.5);
 assert.equal(c.tables[0].rewards.length,2);
});
test('same target name with changed membership is not compared',()=>{
 const p=convert([[group('root','collection',[{item:'blue_token',prob:30},{item:'green_token',prob:20}])]],{targets:[target]});
 const other={...p,targets:[{...target,items:['blue_token']}]};
 assert.ok(!audit(p,other).changes.some(x=>x.target==='tokens'));
});
test('shortcuts, old format, defaults, disabled entries / empty group',()=>{
 const p=convert([[{type:'item_group',id:'legacy',items:[['a',1],['b',3]]},
  {type:'item_group',id:'top',subtype:'collection',items:['a',['b',200],['disabled',0]],groups:['legacy','EMPTY_GROUP']},
 ]],{roots:['top']});
 const r=audit(p);
 near(reward(r,'legacy','a').probability,.25);
 near(reward(r,'top','a').probability,1);near(reward(r,'top','a').expected_units,1.25);
 assert.ok(!p.items.some(i=>i.id==='disabled'));
 assert.deepEqual(row(r,'EMPTY_GROUP').rewards,[]);
});
test('explicit empty group has no possible drop, no fabricated items',()=>{
 const p=convert([[group('empty','collection',[{item:'never',prob:-2}])]]);
 assert.equal(p.items.length,0);assert.deepEqual(row(audit(p),'empty').rewards,[]);
});
test('native group duplicate definitions, missing refs, unsupported modifiers fail closed',()=>{
 for(const bad of [
  [group('x','collection',[{group:'missing'}])],
  [group('x','collection',[{item:'a'}]),group('x','collection',[{item:'b'}])],
  [group('x','collection',[{item:'a','contents-item':'b'}])],
  [group('x','collection',[{collection:[{item:'a'}],count:2}])],
  [group('x','collection',[{item:'a',count:1,'count-min':1}])],
  [group('x','collection',[{item:'a',prob:1.5}])],
  [{...group('x','collection',[{item:'a'}]),delete:[{item:'b'}]}],
  [group('x','unknown',[{item:'a'}])],
  [group('x','distribution',[{item:'a',prob:2147483647},{item:'b',prob:1}])],
 ])assert.throws(()=>convert([bad]),/Cataclysm/);
});
test('reachability, ignored-condition diagnostics, explicit catalog catches unknown items',()=>{
 const data=[group('ok','collection',[{item:'a',damage:[1,3]}]),group('bad','distribution',[{group:'missing'}])];
 const p=convert([data],{roots:['ok'],catalog:[{id:'a',price:5}]});
 near(row(audit(p),'ok').expected_value,5);
 assert.ok(p.import_info.notes.some(n=>n.includes('damage')));
 assert.throws(()=>convert([data],{roots:['ok'],catalog:[{id:'b'}]}),/unknown item a/);
 assert.throws(()=>convert([data]),/unknown item group/);
});
test('cycle diagnosis and unique deterministic synthetic names',()=>{
 const a=group('a','collection',[{group:'b'},{collection:[{item:'paper'}]}]);
 const b=group('b','distribution',[{group:'a'}]);
 const p=convert([[a,b]],{roots:['a']});
 const r=audit(p);
 assert.ok(r.findings.some(f=>f.code==='CYCLE'));
 assert.deepEqual(convert([[a,b]],{roots:['a']}),p);
 assert.equal(new Set(p.tables.map(t=>t.id)).size,p.tables.length);
});
test('generic schema rejects mixed odds or bad counts, legacy defaults stay compatible',()=>{
 const base={items:[{id:'a'}],tables:[{id:'t',entries:[{item:'a',weight:1}]}]};
 near(reward(audit(base),'t','a').probability,1);
 for(const t of [
  {id:'t',mode:'collection',entries:[{item:'a',weight:1}]},
  {id:'t',mode:'collection',entries:[{item:'a',probability:1.01}]},
  {id:'t',entries:[{item:'a',probability:.5,weight:1}]},
  {id:'t',mode:'distribution',entries:[{item:'a',weight:1,count:[3,0]}]},
 ])assert.throws(()=>audit({...base,tables:[t]}),/tables.t.entries/);
});
test('converter CLI -> audit CLI, errors and empty stdout when unsupported',()=>{
 const run=(file,...args)=>spawnSync(process.execPath,[file,...args],{encoding:'utf8'});
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lootlint-test-'));
 try{
  for(const which of ['before','after']){
   const p=run('import-cataclysm.cjs','examples/cataclysm/'+which+'.json','--root','double_cache','--target','tokens=blue_token,green_token');
   assert.equal(p.status,0,p.stderr);fs.writeFileSync(path.join(tmp,which+'.json'),p.stdout);
  }
  const r=run('audit.cjs',path.join(tmp,'after.json'),path.join(tmp,'before.json'));
  assert.equal(r.status,0,r.stderr);near(hit(JSON.parse(r.stdout),'double_cache').probability,.3);
  const nope=run('import-cataclysm.cjs','examples/cataclysm/after.json','--root','nope');
  assert.equal(nope.status,2);assert.equal(nope.stdout,'');assert.match(nope.stderr,/unknown item group/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('browser global adapter and auditor match Node exactly',()=>{
 const ctx=vm.createContext({});for(const file of ['docs/cataclysm.js','docs/impact.js','docs/economy.js','docs/policies.js','docs/recommendations.js','docs/importers.js','docs/review.js','docs/audit.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 ctx.raw=example('before');ctx.opts=opts;
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(auditEconomy(importCataclysm([raw],opts)))',ctx)),JSON.parse(JSON.stringify(audit(convert([example('before')],opts)))));
});
