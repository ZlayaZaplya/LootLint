'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const convert=require('./docs/importers.js'),audit=require('./docs/audit.js');
const file=(name,text)=>({name,text});
const demo=()=>['items.csv','tables.csv'].map(n=>file(n,fs.readFileSync('examples/interchange/'+n,'utf8')));
test('CSV import correctly reads quoted comma IDs, nested tables and quantity ranges',()=>{
 const p=convert(demo());assert.equal(p.items[1].id,'blue, gem');
 assert.deepEqual(p.roots,['chest']);assert.deepEqual(p.tables[1].entries[1].count,[1,3]);
 const r=audit(p),root=r.tables.find(t=>t.id==='chest');
 assert.ok(Math.abs(root.rewards.find(x=>x.item==='blue, gem').probability-.05)<1e-12);
});
test('CSV quotes, BOM, CRLF and numeric format; exact escaped quotes accepted',()=>{
 const p=convert([file('items.csv','\uFEFFid,price\r\n"say ""hello""",1e1\r\n'),file('tables.csv','table_id,item,weight\r\nA,"say ""hello""",1\r\n')]);
 assert.equal(p.items[0].id,'say "hello"');assert.equal(audit(p).tables[0].expected_value,10);
});
test('split JSON with config and economy; project JSON cannot be mixed',()=>{
 const p=convert([file('items.json','[{"id":"a","buy":1}]'),file('tables.json','[{"id":"t","entries":[{"item":"a","weight":1}]}]'),
 file('config.json','{"roots":["t"],"economy":{"processes":[]}}')]);assert.equal(audit(p).economy.reachability.reachable[0],'a');
 assert.throws(()=>convert([file('project.json','{}'),...demo()]),/cannot mix/);
});
test('import fails on malformed quotes, mixed encodings, unknown columns, bad decimal, duplicate name, root conflict',()=>{
 const table=demo()[1];
 for(const invalid of ['id,price\n"a,3','id,id\na,a','id,price\na,0xF','id,extra\na,1','id,price\na,1,2','id,price\n"abc"x,1'])
  assert.throws(()=>convert([file('items.csv',invalid),table]),/Import/);
 assert.throws(()=>convert([...demo(),demo()[0]]),/duplicate/);
 assert.throws(()=>convert([...demo(),file('config.json','{"roots":["rare"]}')]),/duplicated/);
 assert.throws(()=>convert([demo()[0],file('tables.csv','table_id,mode,item,weight\nt,collection,coin,1\nt,distribution,coin,1')]),/conflicting/);
});
test('CLI validates imports and outputs ready-to-audit project',()=>{
 const run=spawnSync(process.execPath,['import-project.cjs','examples/interchange/items.csv','examples/interchange/tables.csv'],{encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);assert.ok(audit(JSON.parse(run.stdout)).tables.length===2);
});
