#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const audit = require('./docs/audit.js');
const args = process.argv.slice(2);
const usage = 'node audit.cjs current.json [baseline.json] [--threshold 20] [--fail-on-warning]';
function read(path) {
  return JSON.parse(fs.readFileSync(path,'utf8').replace(/^\uFEFF/,''));
}
try {
  const paths=[];
  let threshold=20, strict=false;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--threshold') threshold=Number(args[++i]);
    else if(args[i]==='--fail-on-warning') strict=true;
    else if(args[i].startsWith('-')) throw Error(usage);
    else paths.push(args[i]);
  }
  if(paths.length<1 || paths.length>2) throw Error(usage);
  const prev=paths.length===2?read(paths[1]):null;
  if(paths.length===2 && prev===null) throw Error('Invalid baseline');
  const result=audit(read(paths[0]),prev,threshold);
  console.log(JSON.stringify(result,null,2));
  if(result.findings.some(f=>f.level==='error'||(strict && f.level==='warning'))) process.exitCode=1;
} catch(e) {
  console.error(e.message);
  process.exitCode=2;
}
