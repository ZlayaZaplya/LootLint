'use strict';
const test=require('node:test'),a=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs');
const threshold=require('./tools/threshold.cjs');
test('threshold rejects blank, hex, overflow, negatives and underflow but keeps explicit zero',()=>{
 for(const v of ['','  ','0x10','1e309','-1','1e-400'])a.throws(()=>threshold(v));
 for(const v of ['0','0e5','1.2e1','.2'])a.equal(threshold(v),Number(v));
});
test('CLI rejects a blank argument before reading the snapshot',()=>{
 const r=cp.spawnSync(process.execPath,['audit.cjs','examples/audit/after.json','--threshold',' '],{encoding:'utf8'});
 a.equal(r.status,2);a.match(r.stderr,/threshold/);a.equal(r.stdout,'');
});
test('history rejects an ambiguous environment threshold',()=>{
 const r=cp.spawnSync(process.execPath,['history.cjs','examples/history/1.json','examples/history/2.json'],{env:{...process.env,LOOTLINT_HISTORY_THRESHOLD:'0x10'},encoding:'utf8'});
 a.equal(r.status,2);a.match(r.stderr,/threshold/);
});
test('no embedded historical cargo records in browser code',()=>{
 a.doesNotMatch(fs.readFileSync('docs/audit.html','utf8'),/Space Station 14|CrateFunArtSupplies/);
});
