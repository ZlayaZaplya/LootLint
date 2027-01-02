#!/usr/bin/env node
'use strict';
// Independently reproduce a single changed path from Bright Nights PR #10528.
// Input is original upstream JSON, not a fictional fixture. Non-target routes
// are removed at the outer collection gates or replaced by EMPTY_GROUP at an
// exclusive selection, preserving the selected route's denominator.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const convert=require('../docs/cataclysm.js');
const audit=require('../docs/audit.js');
const [beforeDir,afterDir]=process.argv.slice(2);
if(!beforeDir||!afterDir)throw Error('Usage: node tools/verify-cataclysm-case.cjs before-directory after-directory');
function read(dir,name){return JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));}
function find(rows,id){const found=rows.find(x=>x.type==='item_group'&&x.id===id);assert.ok(found,'Missing '+id);return found;}
function pathOnly(dir,before){
 const clothing=read(dir,'clothing.json');
 const glasses=find(clothing,'clothing_glasses');
 const roots=[], groups=[glasses], targets=[{id:'corrective_glasses',items:['glasses_reading','glasses_bifocal']}];
 for(const [file,root,acc] of [
  ['zombie_default.json','default_zombie_clothes','accesories_personal_unisex'],
  ['zombie_child.json','default_zombie_children_clothes','accesories_personal_unisex_kids'],
 ]){
  const original=find(read(dir,file),root);
  assert.equal(original.subtype,'collection');
  const edge=original.entries.filter(e=>e.group===(before?acc:'clothing_glasses'));
  assert.equal(edge.length,1);
  roots.push(root);groups.push({...original,entries:edge});
  if(before){
   const g=find(clothing,acc);assert.equal(g.subtype,'distribution');
   const entries=[...(g.entries||[]),...(g.items||[]),...(g.groups||[])];
   assert.ok(entries.every(e=>typeof e==='object'&&!Array.isArray(e)));
   const chosen=entries.filter(e=>e.group==='clothing_glasses');assert.equal(chosen.length,1);
   const other=entries.filter(e=>e.group!=='clothing_glasses').reduce((n,e)=>n+(e.prob??100),0);
   groups.push({type:'item_group',id:acc,subtype:g.subtype,entries:[...chosen,{group:'EMPTY_GROUP',prob:other}]});
  }
 }
 return audit(convert([groups],{roots,targets}));
}
const before=pathOnly(beforeDir,true),after=pathOnly(afterDir,false);
const keys=['default_zombie_clothes','default_zombie_children_clothes'];
const get=(r,id)=>r.tables.find(t=>t.id===id).targets[0];
const cases=keys.map(id=>({root:id,before:get(before,id),after:get(after,id)}));
const approximate=(a,b)=>assert.ok(Math.abs(a-b)<1e-13,a+' != '+b);
approximate(cases[0].before.probability,.0016875);
approximate(cases[1].before.probability,.003356015625);
approximate(cases[1].before.expected_units,.003375);
for(const c of cases){approximate(c.after.probability,.0375);approximate(c.after.expected_units,.0375);}
console.log(JSON.stringify({scope:'Isolated changed path only, not whole-game odds',cases},null,2));
