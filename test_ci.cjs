'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
function run({current='examples/audit/after.json',baseline='',format='lootlint',strict='false',extra={}}={}){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lootlint-ci-'));
 const report=path.join(tmp,'report.json'),summary=path.join(tmp,'summary.md'),output=path.join(tmp,'output');
 const env={...process.env,LOOTLINT_CURRENT:current,LOOTLINT_BASELINE:baseline,LOOTLINT_FORMAT:format,LOOTLINT_FAIL_ON_WARNING:strict,LOOTLINT_REPORT:report,
 GITHUB_STEP_SUMMARY:summary,GITHUB_OUTPUT:output,...extra};
 try {
  const cmd=spawnSync(process.execPath,['ci.cjs'],{encoding:'utf8',env});
  return {status:cmd.status,stderr:cmd.stderr,report:fs.existsSync(report)?JSON.parse(fs.readFileSync(report)):null,
   summary:fs.existsSync(summary)?fs.readFileSync(summary,'utf8'):'',output:fs.existsSync(output)?fs.readFileSync(output,'utf8'):''};
 } finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
test('CI emits summary, JSON and outputs for native project',()=>{
 const r=run({baseline:'examples/audit/before.json'});
 assert.equal(r.status,0,r.stderr);assert.match(r.summary,/PASSED/);assert.match(r.summary,/Largest flagged changes/);assert.match(r.output,/result=passed/);assert.ok(r.report.changes.length);
});
test('CI strict warnings fail with complete report and summary',()=>{
 const r=run({strict:'true'});
 assert.equal(r.status,1,r.stderr);assert.match(r.summary,/FAILED/);assert.match(r.output,/result=failed/);assert.ok(r.report.findings.length);
});
test('CI supports direct real-format import and target-set comparison',()=>{
 const r=run({format:'cataclysm-bn',current:'examples/cataclysm/after.json',baseline:'examples/cataclysm/before.json',
 extra:{LOOTLINT_ROOTS:'double_cache',LOOTLINT_TARGETS:'tokens=blue_token,green_token'}});
 assert.equal(r.status,0,r.stderr);assert.match(r.summary,/tokens/);assert.match(r.summary,/30%/);assert.ok(r.report.import_info);
});
test('invalid format or unsupported data fails closed with no full report',()=>{
 const r=run({format:'bad'});assert.equal(r.status,2);assert.equal(r.report,null);assert.match(r.output,/result=invalid/);assert.match(r.summary,/INPUT ERROR/);
});
test('CI guards input against report overwrite',()=>{
 const r=run({extra:{LOOTLINT_REPORT:'examples/audit/after.json'}});
 assert.equal(r.status,2);assert.match(r.stderr,/must not overwrite/);assert.equal(r.report,null);
});
test('CI policy overrides fail with full report and indirect-cause summary',()=>{
 const r=run({current:'examples/deep/after.json',baseline:'examples/deep/before.json',extra:{LOOTLINT_POLICY:'examples/deep/policies.json'}});
 assert.equal(r.status,1,r.stderr);assert.ok(r.report.policies&&!r.report.policies.passed);
 assert.match(r.summary,/Indirect effects by cause/);assert.match(r.summary,/total weight 4.*3/);
 assert.match(r.summary,/Economic changes/);assert.match(r.summary,/POLICY(?:_|&#95;)VIOLATION/);
});
test('CI direct interchange directory',()=>{
 const r=run({format:'interchange',current:'examples/interchange'});
 assert.equal(r.status,0,r.stderr);assert.equal(r.report.import_info.format,'lootlint-interchange');
});
test('summary counts economy flags and shows below-threshold policy details',()=>{
 const r=run({current:'examples/deep/after.json',baseline:'examples/deep/before.json',extra:{LOOTLINT_POLICY:'examples/deep/policies.json'}});
 assert.equal(r.status,1);
 assert.match(r.summary,/36% → 41.33333%/);
 assert.match(r.summary,/Flagged changes: 11/);
});
test('duplicate gameplay keys fail both local runners before audit',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lootlint-keys-'));
 try{
  const current=path.join(tmp,'bad.json');
  fs.writeFileSync(current,'{"items":[{"id":"a","price":2,"price":1}],"tables":[{"id":"t","entries":[{"item":"a","weight":1}]}]}');
  const cli=spawnSync(process.execPath,['audit.cjs',current],{encoding:'utf8'});
  const ci=run({current});
  for(const r of [ci,cli]){
   assert.equal(r.status,2);
   assert.match(r.stderr,/Duplicate JSON key/);
  }
  assert.equal(ci.report,null);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('invalid threshold cannot silently flag everything',()=>{
 const r=run({extra:{LOOTLINT_THRESHOLD:' '}});
 assert.equal(r.status,2);assert.equal(r.report,null);assert.match(r.output,/result=invalid/);
});
