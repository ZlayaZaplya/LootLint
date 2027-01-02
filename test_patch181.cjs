'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const audit=require('./docs/audit.js'),w=require('./docs/wizard.js'),parse=require('./docs/importers.js').parseJSON;
const {timeline}=require('./docs/lab.js');
const fixture=()=>({items:[{id:'x',price:3,buy:2,sell:5}],tables:[{id:'t',cost:1,entries:[{item:'x',weight:1}]}],economy:{processes:[{id:'p',inputs:{x:1},outputs:{x:1}}]}});
const gap=()=>{const b=fixture();delete b.items[0].sell;return b};
test('missing resale cannot resolve a proven gain',()=>assert.equal(audit(gap(),fixture()).review.history.uncertain.length,3));
test('restoring resale cannot prove a newly introduced gain',()=>assert.equal(audit(fixture(),gap()).review.history.uncertain.length,3));
test('known zero resale can resolve three gains',()=>{
 const b=fixture();b.items[0].sell=0;assert.equal(audit(b,fixture()).review.history.resolved.length,3);
});
test('mixed mode unknown margin does not trigger a numeric shift',()=>{
 const b=gap();b.policies={forbid:['ECONOMY_SHIFT']};
 const r=audit(b,fixture());
 assert.equal(r.review.counts.flagged,0);assert.equal(r.policies.passed,true);
 assert.equal(r.economy_changes.find(x=>x.metric==='profit').comparable,false);
});
test('small prices use relative gain tolerance',()=>{
 const b=fixture();b.items[0].buy=1e-13;b.items[0].sell=2e-13;
 assert.ok(audit(b).findings.some(x=>x.code==='PROCESS_TRADE_GAIN'));
});
for(const missing of [true,false])test('policy uses snapshot catalog, missing='+missing,()=>{
 const b=fixture();if(missing)b.items=[];b.tables[0].entries=[];b.tables[0].mode='collection';b.economy={};
 b.policies={rules:[{id:'cap',scope:'table',target:'t',item:'x',metric:'probability',max:0}]};
 assert.equal(audit(b,fixture()).policies.status,missing?'unverifiable':'pass');
});
test('timeline distinguishes item and identically named target',()=>{
 const a=fixture();a.targets=[{id:'x',items:['x']}];a.tables[0]={id:'t',mode:'collection',entries:[{item:'x',probability:.1}]};
 const b=structuredClone(a);b.tables[0].entries[0].probability=.3;
 const rows=timeline([{name:'a',data:a},{name:'b',data:b}],20,audit)[0].adjacent.rows.filter(x=>x.metric==='probability');
 assert.equal(rows.length,2);assert.ok(rows.some(x=>x.target_set==='x'&&x.item===undefined));
});
test('duplicate version names',()=>assert.throws(()=>timeline(['a','a'].map(name=>({name,data:fixture()})),20,audit)));
for(const row of [',',' x,2'])test('reject ambiguous CSV record '+JSON.stringify(row),()=>{
 assert.throws(()=>{const f=w.read('item,weight\nx,2\n'+row+'\n','a.csv');w.convert(f,w.suggest(f.header))});
});
for(const n of ['1e-400','1e400'])test('out-of-range JSON '+n,()=>assert.throws(()=>parse('{"price":'+n+'}')));
test('zero and numeric text retained',()=>assert.deepEqual(parse('[0e-400,"1e-400"]'),[0,'1e-400']));
test('CI rejects explicit null baseline',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ll181-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.writeFileSync(path.join(dir,'a.json'),'null');fs.writeFileSync(path.join(dir,'b.json'),JSON.stringify(fixture()));
 const res=spawnSync(process.execPath,[path.resolve('ci.cjs')],{cwd:dir,env:{LOOTLINT_CURRENT:'b.json',LOOTLINT_BASELINE:'a.json'}});
 assert.equal(res.status,2);assert.equal(fs.existsSync(path.join(dir,'lootlint-report.json')),false);
});
test('positive expected value cannot underflow to a free reward',()=>{
 const p=fixture();p.items[0].price=1e-200;p.tables[0]={id:'t',mode:'collection',entries:[{item:'x',probability:1e-200}]};
 assert.throws(()=>audit(p),/numeric range/);
});
test('nonzero currency flow must not silently become zero',()=>{
 const p=fixture();p.economy.processes=[{id:'tick',currency_delta:{coins:1e-200},runs_per_day:1e-200}];
 assert.throws(()=>audit(p),/currency flow/);
});
test('one-off recipe must not produce repeatable profit',()=>{
 const p=fixture();p.items.push({id:'reward',sell:5});
 p.recipes=[{id:'gift',inputs:{x:1},output:'reward',repeatable:false}];
 assert.throws(()=>audit(p),/repeatable/);
 p.economy.processes=[{id:'gift',inputs:{x:1},outputs:{reward:1},repeatable:false}];delete p.recipes;
 assert.equal(audit(p).economy.acquisition_costs.some(x=>x.item==='reward'),false);
});
test('unsupported recipe yield cannot be silently treated as one unit',()=>{
 const p=fixture();p.recipes=[{id:'craft',inputs:{x:1},output:'x',output_count:5}];
 assert.throws(()=>audit(p),/output_count/);
});
test('standard CSV import rejects an underflowing price',()=>{
 const load=require('./docs/importers.js');
 assert.throws(()=>load([{name:'items.csv',text:'id,price\nx,1e-400'},{name:'tables.csv',text:'table_id,item,weight\nt,x,1'}]),/numeric range/);
});
