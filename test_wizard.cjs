'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {read,suggest,convert}=require('./docs/wizard.js'),audit=require('./docs/audit.js');
function project(s,mode='weight',odds='weight'){
 const f=read(s,'export.csv'),p=suggest(f.header);
 p.mode=mode;p.map.odds=odds;
 return convert(f,p);
}
test('wizard pair reaches the real audit and identifies the untouched potion',()=>{
 const [a,b]=['previous','current'].map(n=>{const f=read(fs.readFileSync('examples/wizard/'+n+'.csv','utf8'),n);return convert(f,suggest(f.header))});
 const change=audit(b,a).changes.find(c=>c.item==='Potion'&&c.metric==='probability');
 assert.equal(change.before,.8);assert.equal(change.after,40/55);assert.equal(change.impact.kind,'indirect');
});
test('quoted separators, decimal comma, missing and zero price',()=>{
 const r=project('\uFEFFitem;weight;sell\r\n"a;b";1,5;\r\nb;2;0');
 assert.deepEqual(r.items,[{id:'a;b'},{id:'b',sell:0}]);assert.equal(r.tables[0].entries[0].weight,1.5);
});
test('independent percentage and fraction are explicit and equivalent',()=>{
 const a=project('item\tchance\nx\t12,5%','percent','chance');
 assert.deepEqual(a,project('item,chance\nx,0.125','fraction','chance'));
 assert.equal(a.tables[0].mode,'collection');
 assert.throws(()=>project('item,chance\nx,30','fraction','chance'));
});
test('JSON profiles survive header reordering and reject missing columns',()=>{
 const f=read('[{"предмет":"001","вес":3}]','а.json'),p=JSON.parse(JSON.stringify(suggest(f.header)));
 assert.equal(convert(f,p).items[0].id,'001');
 assert.deepEqual(convert(f,p),convert(read('вес,предмет\n3,001','b.csv'),p));
 assert.throws(()=>convert(read('вес,item\n3,001','c.csv'),p));
});
test('ambiguous suggestions and multiple assignments require correction',()=>{
 const f=read('item,itemid,weight\nx,y,1','a.csv'),p=suggest(f.header);
 assert.equal(p.map.item,undefined);assert.throws(()=>convert(f,p));
 p.map.item='weight';assert.throws(()=>convert(f,p));
});
test('invalid rows fail instead of silently becoming zero or overwriting prices',()=>{
 for(const row of ['x,0,1','x,-1,2','x,,2','x,1,2e400','x,1,3\nx,2,4',',1,2','x,1,NaN','x,1,1e-999'])assert.throws(()=>project('item,weight,price\n'+row),/Row/);
});
test('reject nested, duplicate and empty exports',()=>{
 for(const s of ['[]','[{"item":1,"item":2}]','[{"item":[]}]'])assert.throws(()=>read(s,'a.json'));
 for(const s of ['item,weight','item,weight\nx','item,item\nx,y'])assert.throws(()=>read(s,'a.csv'));
});
test('prototype names remain ordinary data',()=>{
 const f=read('__proto__,weight\nconstructor,1','a.csv');
 assert.equal(convert(f,{version:1,mode:'weight',map:{item:'__proto__',odds:'weight'}}).items[0].id,'constructor');
});
