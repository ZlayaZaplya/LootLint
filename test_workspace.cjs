'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process'),{readWorkspace}=require('./tools/input.cjs');
const workspace=require('./docs/importers.js').workspace;
const file=(name,x)=>({name,text:JSON.stringify(x)});
const current=()=>({items:[{id:'x',price:1}],tables:[{id:'t',entries:[{item:'x',weight:1}]}]});
function cli(dir,...extra){return spawnSync(process.execPath,['audit.cjs','--workspace',dir,...extra],{encoding:'utf8'});}
test('before and after order is explicit, including a shared CSV catalog',()=>{
 const pair=workspace([file('after.json',current()),file('before.json',{...current(),items:[{id:'x',price:0}]})]);
 assert.equal(pair.baseline.items[0].price,0);
 const p=readWorkspace('examples/workspace');
 assert.deepEqual(p.current.items,p.baseline.items);
 assert.equal(p.current.tables[0].entries[0].weight,50);
 assert.equal(p.baseline.tables[0].entries[0].weight,80);
});
test('no silent guessing when filenames conflict or snapshots are absent',()=>{
 for(const files of [[file('after.json',current())],[file('before.json',current()),file('after.json',current()),file('after/project.json',current())],
 [file('before.json',current()),file('after.json',current()),file('policies.json',null)],
 [file('after.json',current()),file('before.json',current()),file('extra.json',{})],
 [file('after.json',current()),file('after.json',current())]])assert.throws(()=>workspace(files));
});
test('workspace maps cannot read unselected paths or reinterpret JSON as CSV',()=>{
 const item=file('game.json',current());
 for(const after of [{'project.json':'../game.json'},{'project.json':'missing.json'},{'tables.csv':'game.json'},{'unknown.json':'game.json'}])
  assert.throws(()=>workspace([item,file('lootlint.json',{before:{'project.json':'game.json'},after})]));
});
test('split directory can share a comparison with a native snapshot',()=>{
 const a=current(),pair=workspace([file('before/items.json',a.items),file('before/tables.json',a.tables),file('after.json',a)]);
 assert.deepEqual(pair.baseline.tables,pair.current.tables);
});
test('CLI and CI match for success, blocking policy, overrides and input errors',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ll-ci-'));
 try{
  const report=path.join(dir,'r.json'),output=path.join(dir,'outputs'),summary=path.join(dir,'summary');
  const env={...process.env,LOOTLINT_FORMAT:'workspace',LOOTLINT_BASELINE:'',LOOTLINT_REPORT:report,LOOTLINT_FAIL_ON_WARNING:'false',GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary};
  const override=path.join(dir,'override.json');fs.writeFileSync(override,'{}');
  for(const [input,status,origin] of [['examples/field/models/ss14',0,'none'],['examples/deep',1,'workspace'],['examples/deep',0,'external'],['examples/workspace',1,'workspace'],['examples/interchange',2,'none']]){
   fs.writeFileSync(output,'');fs.writeFileSync(summary,'');
   const policy=origin==='external'?override:'';
   const a=cli(input,...(policy?['--policy',policy]:[]));
   const b=spawnSync(process.execPath,['ci.cjs'],{env:{...env,LOOTLINT_CURRENT:input,LOOTLINT_POLICY:policy},encoding:'utf8'});
   assert.equal(a.status,status,a.stderr);assert.equal(b.status,status,b.stderr);
   if(status!==2){
    assert.equal(fs.readFileSync(report,'utf8'),a.stdout);
    assert.equal(JSON.parse(a.stdout).policy_source,origin);
   }else{
    assert.equal(a.stdout,'');assert.ok(fs.existsSync(report));
    assert.match(fs.readFileSync(output,'utf8'),/result=invalid\nreport-path=\n/);
    assert.match(fs.readFileSync(summary,'utf8'),/stale/);
   }
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('an expansion exactly at the queue limit does not imply truncation until another neighbor exists',()=>{
 const audit=require('./docs/audit.js');
 const input={economy_only:true,items:['a','b','c'].map(id=>({id})),economy:{max_cycle_steps:2,max_cycle_checks:3,processes:[
  {id:'first',inputs:{a:1},outputs:{b:1}},{id:'second',inputs:{b:1},outputs:{c:1}}]}};
 assert.equal(audit(input).economy.cycle_search.truncated,false);
 input.economy.max_cycle_checks=2;
 assert.equal(audit(input).economy.cycle_search.truncated,true);
});
test('large fan-out, small budget and a repeatable gain retain a bounded search',()=>{
 const audit=require('./docs/audit.js');
 const p={items:[{id:'x'}],economy_only:true,economy:{max_cycle_checks:3,processes:Array.from({length:3000},(_,i)=>({id:'p'+i,inputs:{x:1},outputs:{x:i===2?2:1}}))}};
 const r=audit(p);assert.equal(r.economy.cycle_search.checked,3);assert.ok(r.economy.cycle_search.truncated);
 assert.equal(r.economy.repeatable_gains[0].sequence[0].id,'p2');
});
