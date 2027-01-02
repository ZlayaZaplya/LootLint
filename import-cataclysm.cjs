#!/usr/bin/env node
'use strict';
const convert=require('./docs/cataclysm.js');
const usage='node import-cataclysm.cjs <file.json|directory> [...] [--root group_id ...] [--catalog items.json] [--target name=item1,item2 ...]';
const {read,readDocuments}=require('./tools/input.cjs');
try {
  const args=process.argv.slice(2),inputs=[],roots=[],targets=[];
  let catalog;
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--help'){console.log(usage);process.exit(0);}
    if(arg==='--root'||arg==='--catalog'||arg==='--target'){
      const value=args[++i];if(!value||value.startsWith('--')) throw Error(usage);
      if(arg==='--root')roots.push(value);
      else if(arg==='--target'){const i=value.indexOf('=');if(i<=0)throw Error('Target needs name=item1,item2');targets.push({id:value.slice(0,i),items:value.slice(i+1).split(',')});}
      else {if(catalog!==undefined)throw Error('Only one catalog is supported');catalog=read(value);}
    } else if(arg.startsWith('-'))throw Error(usage);
    else inputs.push(arg);
  }
  if(!inputs.length)throw Error(usage);
  const project=convert(readDocuments(inputs),{...(roots.length?{roots}:{}),...(catalog!==undefined?{catalog}:{}),...(targets.length?{targets}:{})});
  for(const note of project.import_info.notes)console.error(note);
  console.log(JSON.stringify(project,null,2));
} catch(e) {console.error(e.message);process.exitCode=2;}
