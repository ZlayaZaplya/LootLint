#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const convert=require('./docs/importers.js');
const audit=require('./docs/audit.js');
try{
 const paths=process.argv.slice(2);
 if(!paths.length||paths.includes('--help')){console.log('node import-project.cjs items.csv tables.csv [recipes.json] [config.json]');process.exit(paths.length?0:2);}
 paths.forEach(require("./tools/input.cjs").budget());
 const p=convert(paths.map(f=>({name:path.basename(f),text:fs.readFileSync(f,'utf8')})));
 // Validate by the same auditor, without treating legitimate warnings as import errors.
 audit(p);
 console.log(JSON.stringify(p,null,2));
}catch(e){console.error(e.message);process.exitCode=2;}
