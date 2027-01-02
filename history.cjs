#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {timeline}=require('./docs/lab.js'),audit=require('./docs/audit.js'),{parseJSON}=require('./docs/importers.js');
try{
 const files=process.argv.slice(2),threshold=require('./tools/threshold.cjs')(process.env.LOOTLINT_HISTORY_THRESHOLD??20);
 if(files.length<2||files.length>30)throw Error('node history.cjs 01.json 02.json [03.json ...] · supply 2–30 snapshots in order');
 if(files.reduce((s,f)=>{const info=fs.statSync(f);if(!info.isFile())throw Error('Expected a regular file');return s+info.size},0)>20000000)throw Error('History exceeds 20 MB');
 const snapshots=files.map(f=>({name:path.basename(f),data:parseJSON(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''),path.basename(f))}));
 console.log(JSON.stringify({threshold,steps:timeline(snapshots,threshold,audit)},null,2));
}catch(e){console.error(e.message);process.exitCode=2}
