'use strict';
// Explicit projections of pinned data, not general engine importers.
const facts=require('../examples/field/facts.json');
function build(name,side){
 const f=facts[name][side];
 const p={economy_only:true,items:[],economy:{processes:[]}};
 if(name==='endless-sky'){
  p.economy.base_currency='credits';
  for(const [good,price] of Object.entries(f.Zaurak.prices)){
   const input='Zaurak / '+good;
   p.items.push({id:input,buy:price});
   for(const dst of ['Alcyone','Menkar']){
    const output=dst+' / '+good;
    p.items.push({id:output,sell:f[dst].prices[good]});
    p.economy.processes.push({id:'Zaurak → '+output,inputs:{[input]:1},outputs:{[output]:1},repeatable:false});
   }
  }
 }else if(name==='ss14'){
  p.economy.base_currency='cargo';
  p.items=[{id:f.product,buy:f.price},{id:'BountyCrayon payout',sell:f.reward}];
  p.economy.processes.push({id:'BountyCrayon',inputs:{[f.product]:Math.ceil(f.required/f.colors.length)},outputs:{'BountyCrayon payout':1},repeatable:false});
 }else if(name==='mindustry'){
  p.items=['thorium','metaglass','plastanium','plated-conduit'].map(id=>({id}));
  p.economy.initial_items=['thorium','metaglass'];
  p.recipes=[{id:'build plated-conduit',inputs:f.inputs,output:'plated-conduit'}];
 }
 return p;
}
module.exports=build;
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const root=process.argv[2];if(!root)throw Error('Provide a new output directory');
 fs.mkdirSync(root);
 for(const name of Object.keys(facts)){
  fs.mkdirSync(path.join(root,name));
  for(const side of ['before','after'])fs.writeFileSync(path.join(root,name,side+'.json'),JSON.stringify(build(name,side),null,2)+'\n',{flag:'wx'});
 }
}
