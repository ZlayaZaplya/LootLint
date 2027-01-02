#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const audit = require('./docs/audit.js');
const args = process.argv.slice(2);
const usage = 'node audit.cjs (current.json [baseline.json] | --workspace DIR) [--threshold 20] [--policy rules.json] [--fail-on-warning] [--markdown]';
function read(path) {
  return require('./docs/importers.js').parseJSON(fs.readFileSync(path,'utf8').replace(/^\uFEFF/,''),require('node:path').basename(path));
}
try {
  const paths=[];
  let threshold=20, strict=false, markdown=false, workspace=false, policy;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--threshold') threshold=Number(args[++i]);
    else if(args[i]==='--policy'){if(!args[i+1]||args[i+1].startsWith('-'))throw Error(usage);policy=read(args[++i]);}
    else if(args[i]==='--workspace') workspace=true;
    else if(args[i]==='--markdown') markdown=true;
    else if(args[i]==='--fail-on-warning') strict=true;
    else if(args[i].startsWith('-')) throw Error(usage);
    else paths.push(args[i]);
  }
  if(paths.length<1 || paths.length>2) throw Error(usage);
  if(workspace&&paths.length!==1)throw Error(usage);
  const pair=workspace?require('./tools/input.cjs').readWorkspace(paths[0]):null;
  const prev=pair?pair.baseline:paths.length===2?read(paths[1]):null;
  if(paths.length===2 && prev===null) throw Error('Invalid baseline');
  const current=pair?pair.current:read(paths[0]);
  const source=policy!==undefined?'external':pair?.policy?'workspace':current?.policies!==undefined?'project':'none';
  if(policy===undefined)policy=pair?.policy;
  if(policy!==undefined){if(!current||typeof current!=='object'||Array.isArray(current))throw Error('Invalid current project');current.policies=policy;}
  const result=audit(current,prev,threshold,source);
  const failed=result.findings.some(f=>f.level==='error'||(strict && f.level==='warning'));
  if(markdown)process.stdout.write(require('./tools/markdown.cjs').summary(result,failed?'FAILED':'PASSED'));
  else console.log(JSON.stringify(result,null,2));
  if(failed)process.exitCode=1;
} catch(e) {
  console.error(e.message);
  process.exitCode=2;
}
