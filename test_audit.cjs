const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const audit=require('./docs/audit.js');
const read=name=>JSON.parse(fs.readFileSync('examples/audit/'+name+'.json','utf8'));
const after=()=>read('after'), before=()=>read('before');
const find=(r,c)=>r.findings.find(f=>f.code===c);
test('flatten nested drops and compare expected values',()=>{
 const r=audit(after(),before());
 const t=r.tables[0];
 assert.equal(t.expected_value,8.5);
 assert.equal(t.net,-0.5);
 assert.equal(t.rewards.find(x=>x.item==='ring').probability,0.25);
 const shift=r.changes.find(x=>x.metric==='expected_value');
 assert.equal(shift.before,5.75);
 assert.ok(Math.abs(shift.percent-47.8260869565)<1e-8);
});
test('multi-stage crafting with fees and repeated inputs',()=>{
 const gain=find(audit(after()),'TRADE_GAIN');
 assert.deepEqual(gain.steps,[{buy:'ore',count:4},{recipe:'smelt',count:2},{recipe:'forge',count:1}]);
 assert.equal(gain.gain,9);
 assert.equal(gain.cost,15);
 assert.equal(find(audit(before()),'TRADE_GAIN'),undefined);
});
test('missing purchase cannot act as a free source',()=>{
 const p=after();delete p.items[0].buy;
 assert.equal(find(audit(p),'TRADE_GAIN'),undefined);
});
test('zero price and independent arbitrage',()=>{
 const p=before();p.items[0].buy=0;
 assert.equal(find(audit(p),'TRADE_GAIN').gain,2);
});
test('cycle excludes affected parents, retains independent tables',()=>{
 const p=after();p.tables[1].entries.push({table:'chest',weight:1});
 p.tables.push({id:'extra',entries:[{item:'bar',weight:1}]});
 const r=audit(p);
 assert.deepEqual(find(r,'CYCLE').path,['chest','rare','chest']);
 assert.deepEqual(r.tables.map(x=>x.id),['extra']);
 assert.ok(!find(r,'NO_DROP'));
});
test('duplicate paths add probabilities and count only changes units',()=>{
 const p=after();p.tables[0].entries[0]={item:'ring',count:3,weight:3};
 const t=audit(p).tables[0];
 assert.equal(t.rewards[0].probability,0.75);assert.equal(t.rewards[0].expected_units,1.75);
});
test('scope limited to declared roots',()=>{
 const p=after();p.roots=['rare'];
 assert.equal(find(audit(p),'NO_DROP').target,'ore');
});
test('missing prices and missing resale are distinct',()=>{
 const p=after();delete p.items[0].price;
 assert.equal(audit(p).tables[0].expected_value,null);
 assert.equal(audit(p).tables[0].net,-0.5);
 delete p.items[0].sell;
 assert.equal(audit(p).tables[0].net,null);
});
test('profit after opening costs is not a guaranteed trade',()=>{
 const p=before();p.tables[0].cost=1;
 assert.equal(find(audit(p),'POSITIVE_RETURN').gain,2.75);
});
test('new drop from zero, threshold, identical projects',()=>{
 const p=after();p.tables[1].entries.pop();
 assert.ok(audit(after(),p,300).changes.some(x=>x.percent===null&&x.flagged));
 assert.equal(audit(after(),after()).changes.length,0);
 const high=audit(after(),before(),110).findings.filter(f=>f.code==='SHIFT');
 assert.deepEqual(high.map(f=>f.metric),['expected_resale']); // new 0.9 metric, 126.67%
 assert.ok(!find(audit(after(),before(),130),'SHIFT'));
});
test('unknown references, invalid amounts and ambiguous rewards fail',()=>{
 for(const bad of [{item:'fake',weight:1},{table:'fake',weight:1},{table:'rare',item:'bar',weight:2},{item:'bar',weight:0},{item:'bar',weight:1,count:0}]){
  const p=after();p.tables[0].entries.push(bad);assert.throws(()=>audit(p),/entries/);
 }
});
test('compatible with simulator project format',()=>{
 const p={items:require('./examples/good/items.json'),tables:require('./examples/good/tables.json')};
 assert.equal(audit(p).tables[0].expected_value,75);
});
test('CLI reports warnings, strict mode fails and invalid input exits 2',()=>{
 const run=(...args)=>spawnSync(process.execPath,['audit.cjs','examples/audit/after.json',...args],{encoding:'utf8'});
 assert.equal(run().status,0);
 const strict=run('--fail-on-warning');assert.equal(strict.status,1);
 assert.equal(find(JSON.parse(strict.stdout),'TRADE_GAIN').gain,9);
 assert.equal(run('--threshold','-1').status,2);
});
test('demo in browser matches checked examples',()=>{
 const html=fs.readFileSync('docs/audit.html','utf8');
 assert.deepEqual(JSON.parse(html.match(/const examples=(.*);/)[1]),[before(),after()]);
 new Function(html.split('<script>')[1].split('</script>')[0]);
});
