'use strict';
// Independent exhaustive distribution oracle: enumerate count vectors rather
// than multiplying marginals. Exercises 80 deterministic small DAGs.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const audit=require('./docs/audit.js');
const ids=['a','b','c'];
const zero='0,0,0';
const asVector=k=>k.split(',').map(Number);
function merge(out,k,p){out.set(k,(out.get(k)||0)+p);}
function mix(a,b){
 const out=new Map();
 for(const [x,p] of a)for(const [y,q] of b){
  const u=asVector(x),v=asVector(y);merge(out,u.map((n,i)=>n+v[i]).join(','),p*q);
 }return out;
}
function exact(tables,id,memo=new Map()){
 if(memo.has(id))return memo.get(id);
 const t=tables.find(t=>t.id===id), collection=t.mode==='collection';
 let result=collection?new Map([[zero,1]]):new Map();
 const sum=t.entries.reduce((n,e)=>n+(e.weight||0),0);
 for(const e of t.entries){
  const p=collection?e.probability:e.weight/sum;
  const [lo,hi]=Array.isArray(e.count)?e.count:[e.count??1,e.count??1];
  let child;
  if(e.item){const a=[0,0,0];a[ids.indexOf(e.item)]=1;child=new Map([[a.join(','),1]]);}
  else child=exact(tables,e.table,memo);
  const averaged=new Map();let repeated=new Map([[zero,1]]);
  for(let i=0;i<=hi;i++){
   if(i>=lo)for(const [k,q] of repeated)merge(averaged,k,q/(hi-lo+1));
   if(i<hi)repeated=mix(repeated,child);
  }
  const route=new Map();
  if(collection)merge(route,zero,1-p);
  for(const [k,q] of averaged)merge(route,k,p*q);
  if(collection)result=mix(result,route);
  else for(const [k,q] of route)merge(result,k,q);
 }
 memo.set(id,result);return result;
}
test('exhaustive small DAG oracle matches all item and target probabilities/quantities',()=>{
 let seed=20270101;
 const roll=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
 for(let trial=0;trial<80;trial++){
  const tables=[];
  for(let j=0;j<3;j++){
   const mode=roll(2)?'collection':'distribution',entries=[];
   for(let k=0;k<2;k++){
    const target=j&&roll(3)===0?{table:'t'+roll(j)}:{item:ids[roll(3)]};
    const count=roll(2)?[0,2]:1+roll(2);
    entries.push({...target,...(mode==='collection'?{probability:roll(5)/4}:{weight:1+roll(5)}),count});
   }
   tables.push({id:'t'+j,mode,entries});
  }
  const result=audit({items:ids.map(id=>({id})),tables,targets:[{id:'ab',items:['a','b']}]});
  for(const t of result.tables){
   const distribution=exact(tables,t.id);
   for(const [key,indices] of [...ids.map((x,i)=>[x,[i]]),['ab',[0,1]]]){
    let p=0,units=0;
    for(const [v,q] of distribution){const a=asVector(v),n=indices.reduce((s,i)=>s+a[i],0);if(n>0)p+=q;units+=n*q;}
    const r=key==='ab'?t.targets[0]:t.rewards.find(r=>r.item===key);
    assert.ok(Math.abs((r?.probability??0)-p)<1e-10,'trial '+trial+' probability '+key);
    assert.ok(Math.abs((r?.expected_units??0)-units)<1e-10,'trial '+trial+' expected '+key);
   }
  }
 }
});
