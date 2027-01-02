#!/usr/bin/env node
'use strict';
// Read only the twelve pinned files. Never execute game code or accept nearby formats.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sources=require('../examples/field/sources.json');
function read(root,id,side){
 return sources[id].files.map(f=>{
  const input=fs.readFileSync(path.join(root,id,side,f.path));
  const hash=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  // Some line-range readers strip the last newline. Only accept a restored exact blob.
  const bytes=hash(input)===f[side]?input:Buffer.concat([input,Buffer.from('\n')]);
  assert.equal(hash(bytes),f[side],side+' '+f.path);
  return bytes.toString('utf8');
 });
}
function unique(s,re){
 const hits=[...s.matchAll(re)];assert.equal(hits.length,1,String(re));return hits[0];
}
function systems([s]){
 return Object.fromEntries(['Alcyone','Zaurak','Menkar'].map(name=>{
  const m=unique(s,new RegExp('^system '+name+'$','gm'));
  const body=s.slice(m.index).split('\nsystem ')[0];
  const links=[...body.matchAll(/^\tlink (.+)$/gm)].map(m=>m[1]);
  const prices=Object.fromEntries([...body.matchAll(/^\ttrade ("[^"]+"|\w+) (\d+)$/gm)].map(m=>[m[1].replaceAll('"',''),Number(m[2])]));
  assert.equal(Object.keys(prices).length,10);
  return [name,{line:s.slice(0,m.index).split('\n').length,links,prices}];
 }));
}
function bounty([catalog,crate,box,orders]){
 const entity=(s,id)=>{
  const a=s.split(/^- type: /m).filter(x=>x.includes('\n  id: '+id+'\n'));
  assert.equal(a.length,1,id);return a[0];
 };
 const c=entity(catalog,'FunArtSupplies'),order=entity(orders,'BountyCrayon');
 const product=unique(c,/^  product: (\w+)$/gm)[1];
 const pack=unique(entity(crate,product),/^        id: (\w+)$/gm)[1];
 const fill=entity(box,pack);
 assert.match(fill,/storagebase: !type:AllSelector/);
 const colors=[...fill.matchAll(/^        - id: (Crayon\w+)$/gm)].map(m=>m[1]);
 assert.equal(colors.length,8);
 for(const id of colors)assert.match(entity(box,id),/^    - Crayon$/m);
 assert.match(order,/^      - Crayon$/m);
 return {product,pack,colors,price:+unique(c,/^  cost: (\d+)$/gm)[1],required:+unique(order,/^    amount: (\d+)$/gm)[1],reward:+unique(order,/^  reward: (\d+)$/gm)[1]};
}
function block([s]){
 const line=unique(s,/platedConduit = new [^\n]+\("plated-conduit"\).*\n\s*requirements\(Category.liquid, ItemStack.with\((.*)\)\);/g);
 return {line:s.slice(0,line.index).split('\n').length+1,inputs:Object.fromEntries([...line[1].matchAll(/Items\.(\w+), (\d+)/g)].map(m=>[m[1],+m[2]]))};
}
const root=process.argv[2];if(!root)throw Error('Usage: node tools/read-field.cjs <snapshot-root>');
const result={};
for(const [name,id,extract] of [['endless-sky','12930',systems],['ss14','41846',bounty],['mindustry','1181',block]]){
 result[name]={};
 for(const side of ['before','after'])result[name][side]=extract(read(root,id,side));
}
console.log(JSON.stringify(result,null,2));
