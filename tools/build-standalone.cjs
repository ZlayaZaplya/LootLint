#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'..','docs');
const input=fs.readFileSync(path.join(dir,'audit.html'),'utf8');
const allowed=new Set(['lab.js','wizard.js','impact.js','economy.js','policies.js','recommendations.js','importers.js','review.js','audit.js','cataclysm.js']);
const used=new Set();
let html=input.replace(/<script src="([^"]+)"><\/script>/g,(_,name)=>{
 if(!allowed.has(name)||used.has(name))throw Error('Unexpected dependency '+name);
 used.add(name);const js=fs.readFileSync(path.join(dir,name),'utf8').replace(/<\/script/gi,'<\\/script');
 return '<script>\n'+js+'\n</script>';
});
if(used.size!==allowed.size)throw Error('Missing audit dependencies');
// Standalone has no local simulator/guide alongside it; keep all audit operations.
html=html.replace(/<a href="simulator\.html"[^>]*><\/a>/,'').replace(/<a href="(?:audit\.md|https:\/\/github\.com\/ZlayaZaplya\/LootLint\/blob\/main\/docs\/audit\.md)"[^>]*><\/a>/,'');
const output=process.argv[2];if(!output)throw Error('Usage: node tools/build-standalone.cjs output.html');
fs.writeFileSync(output,html,'utf8');
