#!/usr/bin/env node
'use strict';
// Reproduce the selected weighted loot-table structure from the two pinned
// snapshots of Bright Nights PR #10723. Only anonymous row IDs/weights are emitted.
const fs=require('node:fs'),assert=require('node:assert/strict'),audit=require('../docs/audit.js');
const [beforeFile,afterFile]=process.argv.slice(2);
if(!beforeFile||!afterFile)throw Error('Usage: node tools/verify-hidden-case.cjs before.json after.json');
function read(file){
 const group=JSON.parse(fs.readFileSync(file,'utf8')).find(g=>g.type==='item_group'&&g.id==='gunmod_common');assert.ok(group,'Named group missing');
 return (group.entries||group.items).map(e=>Array.isArray(e)?{id:e[0],weight:e[1]}:{id:e.item,weight:e.prob??100});
}
const a=read(beforeFile),b=read(afterFile);
assert.deepEqual(a.map(x=>x.id),b.map(x=>x.id));assert.equal(a.length,11);
const proj=rows=>({items:rows.map((_,i)=>({id:'reward_'+i})),tables:[{id:'common',entries:rows.map((x,i)=>({item:'reward_'+i,weight:x.weight}))}]});
const r=audit(proj(b),proj(a));
const unchanged=r.side_effects.filter(c=>c.metric==='probability'&&c.impact.kind==='indirect');
assert.equal(unchanged.length,8);
for(const c of unchanged)assert.ok(Math.abs(c.percent-(555/335-1)*100)<1e-8);
assert.equal(a.reduce((n,x)=>n+x.weight,0),555);assert.equal(b.reduce((n,x)=>n+x.weight,0),335);
for(const rows of [a,b]){
 const control=proj(rows);
 control.tables[0].entries.reverse().forEach(e=>{e.weight*=3;});
 assert.equal(audit(control,proj(rows)).changes.length,0);
}
console.log(JSON.stringify({negative_controls:'Reversed entries and tripled all weights, both snapshots unchanged',scope:'Isolated weighted game reward table; anonymous rows; not developer intent',before_total:555,after_total:335,unchanged_count:unchanged.length,unchanged_probability_changes:unchanged},null,2));
