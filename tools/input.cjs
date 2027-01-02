'use strict';
const fs=require('node:fs');
const path=require('node:path');
function read(file) {
  try{return require('../docs/importers.js').parseJSON(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''),require('node:path').basename(file));}
  catch(e){throw Error(file+': '+e.message);}
}
function collect(input) {
  const info=fs.lstatSync(input);
  if(info.isSymbolicLink())throw Error(input+': symbolic links are not followed');
  if(info.isDirectory())return fs.readdirSync(input).sort().flatMap(name=>{
    const f=path.join(input,name),stat=fs.lstatSync(f);
    if(stat.isSymbolicLink())return [];
    return stat.isDirectory()||(/\.json$/i.test(name)&&stat.isFile())?collect(f):[];
  });
  if(!info.isFile()||!/\.json$/i.test(input))throw Error(input+': expected JSON file or directory');
  return [input];
}
function readDocuments(inputs){
 const files=[...new Set(inputs.flatMap(collect).map(f=>path.resolve(f)))];
 if(!files.length)throw Error('No JSON files found');
 return files.map(read);
}
function readInterchange(dir){
 const allowed=/^(?:project\.json|items\.(?:json|csv)|tables\.(?:json|csv)|recipes\.json|config\.json|economy\.json|policies\.json)$/i;
 if(!fs.lstatSync(dir).isDirectory())throw Error('Interchange input must be a directory');
 return fs.readdirSync(dir).filter(n=>allowed.test(n)).map(name=>{
  const file=path.join(dir,name);if(!fs.lstatSync(file).isFile())throw Error(file+': expected regular file');
  return {name,text:fs.readFileSync(file,'utf8')};
 });
}
module.exports={read,readDocuments,readInterchange};

function readWorkspace(dir){
 const files=[];
 function collect(folder,prefix){
  if(!fs.lstatSync(folder).isDirectory())throw Error('Expected a workspace directory');
  for(const name of fs.readdirSync(folder).sort()){
   const full=path.join(folder,name),s=fs.lstatSync(full);
   if(!prefix&&['before','after'].includes(name)&&s.isDirectory()){
    collect(full,name+'/');continue;
   }
   if(!/\.(json|csv)$/i.test(name))continue;
   if(!s.isFile())throw Error('Expected a regular file · '+full);
   files.push({name:prefix+name,text:fs.readFileSync(full,'utf8')});
  }
 }
 collect(dir,'');
 return require('../docs/importers.js').workspace(files);
}
module.exports.readWorkspace=readWorkspace;
