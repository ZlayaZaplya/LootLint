#!/usr/bin/env node
'use strict';
const audit=require('../docs/audit.js'),assert=require('node:assert/strict');
const items=Array.from({length:5000},(_,i)=>({id:'i'+i,price:i%40+1}));
const tables=Array.from({length:60},(_,j)=>({id:'pool'+j,entries:Array.from({length:80},(_,k)=>({item:'i'+((j*80+k)%items.length),weight:k%7+1}))}));
for(let j=0;j<240;j++)tables.push({id:'chest'+j,mode:'collection',entries:[{table:'pool'+j%60,probability:.45},{table:'pool'+(j+21)%60,probability:.25},{item:'i'+(4800+j%200),probability:.1}]});
const a={items,tables,roots:tables.slice(60).map(t=>t.id)},b=structuredClone(a);
b.tables[0].entries[0].weight*=3;b.tables[0].entries[1].weight*=2;b.tables[0].entries[2].weight*=4;
const start=performance.now(),r=audit(b,a),elapsed=performance.now()-start;
const pool=r.side_effects.filter(c=>c.table==='pool0'&&c.metric==='probability'&&c.impact.kind==='indirect');
assert.equal(pool.length,77);assert.ok(r.side_effects.some(c=>c.table==='chest0'&&c.item==='i3'));
console.log(JSON.stringify({synthetic:true,items:items.length,tables:tables.length,elapsed_ms:Math.round(elapsed),numeric_changes:r.changes.length,derived_changes:r.side_effects.length,unchanged_pool_reward_probability_changes:pool.length,affected_groups:r.impact_groups.slice(0,5).map(g=>({cause:g.cause,affected:g.affected_count}))},null,2));
