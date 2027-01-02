'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const w=require('./docs/wizard.js'),audit=require('./docs/audit.js'),imp=require('./docs/importers.js');
function load(text){const d=w.read(text,'x.csv');return w.convert(d,w.suggest(d.header))}
for(const [label,data,re] of [
 ['ambiguous','item,DropWeight,drop_weight\nx,1,2',/Ambiguous/],
 ['oversize','a'.repeat(5000001),/5 MB/],
 ['bytes','я'.repeat(2500001),/5 MB/],
 ['columns','item,weight,'+Array.from({length:149},(_,i)=>'x'+i).join(',')+'\nx,1,'+','.repeat(148),/150/],
 ['rows','item,weight\n'+'x,1\n'.repeat(50001),/50000/],
 ['bad encoding','item,weight\nx�,2',/UTF-8/],
 ['range','item,weight\nx,1e-600',/range/],
 ['missing odds','item,weight\nx,',/number/],
 ['open quote','item,weight\n"x,1',/quote/]
])test(label,()=>a.throws(()=>load(data),re));
test('CSV cell limit during parse',()=>a.throws(()=>imp.csv(','.repeat(1000000),'x'),/1000000/));
test('bounded nesting',()=>a.throws(()=>imp.parseJSON('['.repeat(257)+']'.repeat(257)),/nesting/));
test('Unity CSV contract with quotes, leading zeros, unknown and zero',()=>{
 const header='table,item,weight,count,sell';
 a.ok(fs.readFileSync('adapters/unity/Editor/LootLintExport.cs','utf8').includes(header));
 const p=load(header+'\n"t","001",1,1,0\n"t","a,""b",3,2,');
 a.equal(p.items[0].id,'001');a.equal(p.items[1].id,'a,"b');
 a.equal(audit(p).tables[0].expected_resale,null);
 p.items[1].sell=0;a.equal(audit(p).tables[0].expected_resale,0);
 for(const row of ['t,x,0,1,','t,x,1,0,','t,x,1,1,NaN'])a.throws(()=>load(header+'\n'+row));
});
test('all 50000 rows valid',()=>a.equal(load('item,weight\n'+'x,1\n'.repeat(50000)).tables[0].entries.length,50000));
test('independent vs exclusive, all integer weight pairs 1..20',()=>{
 for(let i=1;i<=20;i++)for(let j=1;j<=20;j++){
 const p=load('item,weight\nx,'+i+'\ny,'+j);
 const odds=()=>audit(p).tables[0].rewards.find(r=>r.item==='x').probability;
 a.equal(odds(),i/(i+j));
 p.tables[0]={id:'t',mode:'collection',entries:[i,j].map(n=>({item:'x',probability:n/20}))};
 a.ok(Math.abs(odds()-(400-(20-i)*(20-j))/400)<1e-14);
 }
});
test('fraction cannot round into a valid count or a certain event',()=>{
 a.throws(()=>load('item,weight,count\nx,1,1.00000000000000001'),/rounded/);
 a.throws(()=>imp.parseJSON('{"probability":1.00000000000000001}'),/rounded/);
 a.equal(imp.parseJSON('1.20e1'),12);
 a.equal(load('item,weight,count\nx,1,100e-2').tables[0].entries[0].count,1);
});
test('bounded timeline returns no partial history',()=>{
 const {timeline}=require('./docs/lab.js');
 const fake=()=>({invalid_tables:[],changes:new Array(250001),economy_changes:[]});
 a.throws(()=>timeline(['a','b'].map(name=>({name,data:{}})),20,fake),/250000/);
});
test('CLI paths reject a sparse file one byte over budget before JSON or CSV parsing',()=>{
 const path=require('node:path'),dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ll-cap-'));
 const file=path.join(dir,'large.json');
 try{
  fs.writeFileSync(file,'{}');
  for(const [size,args,re] of [[20000001,['history.cjs','examples/history/1.json',file],/20 MB/],[100000001,['audit.cjs',file],/100 MB/],[100000001,['import-project.cjs',file],/100 MB/]]){
   fs.truncateSync(file,size);
   const r=require('node:child_process').spawnSync(process.execPath,args,{encoding:'utf8'});
   a.equal(r.status,2);a.match(r.stderr,re);
  }
 }finally{fs.unlinkSync(file);fs.rmdirSync(dir)}
});
