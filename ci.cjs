#!/usr/bin/env node
'use strict';
// Dependency-free GitHub Action/local CI runner. All values are data, not shell.
const fs=require('node:fs');
const path=require('node:path');
const audit=require('./docs/audit.js');
const convert=require('./docs/cataclysm.js');
const {read,readDocuments,readInterchange,readWorkspace}=require('./tools/input.cjs');
const interchange=require('./docs/importers.js');
const env=process.env;
let reportWritten=false;
const usage='LOOTLINT_CURRENT=current.json LOOTLINT_BASELINE=before.json node ci.cjs';
const arg=(name,def='')=>env['LOOTLINT_'+name]||def;
const split=(s,sep)=>s.split(sep).map(x=>x.trim()).filter(Boolean);
const {summary,escape}=require('./tools/markdown.cjs');
function output(values){
 if(!env.GITHUB_OUTPUT)return;
 for(const v of Object.values(values))if(/[\r\n]/.test(String(v)))throw Error('Multiline CI output rejected');
 fs.appendFileSync(env.GITHUB_OUTPUT,Object.entries(values).map(([k,v])=>k+'='+v+'\n').join(''));
}
function writeSummary(s){if(env.GITHUB_STEP_SUMMARY)fs.appendFileSync(env.GITHUB_STEP_SUMMARY,s+'\n');else console.log(s);}
function main(){
 const current=arg('CURRENT'),baseline=arg('BASELINE'),format=arg('FORMAT','lootlint');
 if(!current)throw Error(usage);
 if(!['lootlint','cataclysm-bn','interchange','workspace'].includes(format))throw Error('Unknown format: '+format);
 const threshold=require('./tools/threshold.cjs')(arg('THRESHOLD','20')),strict=arg('FAIL_ON_WARNING','false');
 if(!['true','false'].includes(strict))throw Error('FAIL_ON_WARNING must be true or false');
 const roots=split(arg('ROOTS'),','),targets=split(arg('TARGETS'),';').map(s=>{
  const i=s.indexOf('=');if(i<=0)throw Error('Target needs name=item1,item2');return {id:s.slice(0,i).trim(),items:split(s.slice(i+1),',')};
 });
 const catalogAfter=arg('CURRENT_CATALOG'),catalogBefore=arg('BASELINE_CATALOG'),policy=arg('POLICY');
 if(format!=='cataclysm-bn'&&(roots.length||targets.length||catalogAfter||catalogBefore))throw Error('Set roots, targets and catalogs inside a LootLint project; these CI input options are for Cataclysm');
 if(!baseline&&catalogBefore)throw Error('Baseline catalog requires baseline data');
 const reportPath=path.resolve(arg('REPORT','lootlint-report.json'));
 if(/[\r\n]/.test(reportPath))throw Error('Report path must be single-line');
 const inputs=[current,baseline,catalogAfter,catalogBefore,policy].filter(Boolean).map(f=>path.resolve(f));
 if(inputs.includes(reportPath))throw Error('Report must not overwrite an input');
 for(const dir of [current,baseline].filter(Boolean).map(f=>path.resolve(f))){
  if(fs.existsSync(dir)&&fs.lstatSync(dir).isDirectory()){
   const rel=path.relative(dir,reportPath);
   if(rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error('Report must be outside an input directory');
  }
 }
 const load=(input,catalog)=>format==='lootlint'?read(input):format==='interchange'?interchange(readInterchange(input)):convert(readDocuments([input]),{
  ...(roots.length?{roots}:{}),...(targets.length?{targets}:{}),...(catalog?{catalog:read(catalog)}:{})
 });
 if(format==='workspace'&&baseline)throw Error('Workspace already includes the baseline');
 const pair=format==='workspace'?readWorkspace(current):null;
 const currentProject=pair?pair.current:load(current,catalogAfter);
 const source=policy?'external':pair?.policy?'workspace':currentProject?.policies!==undefined?'project':'none';
 if(policy)currentProject.policies=read(policy);
 else if(pair?.policy)currentProject.policies=pair.policy;
 const prior=pair?pair.baseline:baseline?load(baseline,catalogBefore):null;
 if(baseline && prior===null)throw Error('Invalid baseline');
 const r=audit(currentProject,prior,threshold,source);
 const failed=r.findings.some(f=>f.level==='error'||(strict==='true'&&f.level==='warning'));
 fs.mkdirSync(path.dirname(reportPath),{recursive:true});
 // Create in the destination directory, then rename atomically.
 const temporary=fs.mkdtempSync(path.join(path.dirname(reportPath),'.lootlint-'));
 const tmp=path.join(temporary,'report.json');
 try{fs.writeFileSync(tmp,JSON.stringify(r,null,2)+'\n',{flag:'wx'});fs.renameSync(tmp,reportPath);reportWritten=true;}
 finally{fs.rmSync(temporary,{recursive:true,force:true});}
 writeSummary(summary(r,failed?'FAILED':'PASSED',path.basename(reportPath)));
 output({'report-path':reportPath,result:failed?'failed':'passed','finding-count':r.findings.length});
 if(failed)process.exitCode=1;
}
try{main();}catch(e){console.error(e.message);writeSummary('# LootLint audit · INPUT ERROR\n\n'+escape(e.message)+'\n\n'+(reportWritten?'An audit report was written, but CI delivery failed.':'No new audit report was written. Any previous JSON at the configured path is stale.'));output({result:'invalid','report-path':'','finding-count':''});process.exitCode=2;}
