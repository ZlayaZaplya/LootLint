/* LootLint 0.5.0. Strict Cataclysm: Bright Nights item group adapter.
 * Calculates base item IDs produced by the selected group create() paths,
 * not item transforms, container contents, loaded charges or map-spawn gates.
 */
'use strict';
function importCataclysm(documents, options = {}) {
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const valid = x => typeof x === 'string' && x.length && x.trim()===x;
  const fail = (path, reason) => { throw Error('Cataclysm · '+path+': '+reason); };
  const require = (condition,path,reason) => { if(!condition) fail(path,reason); };
  const list = (v,p) => {require(Array.isArray(v),p,'expected array');return v;};
  const id = (v,p) => {require(valid(v),p,'expected nonempty string ID');return v;};
  const integer = (v,p) => {require(Number.isSafeInteger(v) && v>=-2147483648 && v<=2147483647,p,'expected 32-bit integer');return v;};
  const known = new Map(), tables = new Map(), usedItems = new Set(), ignored = new Set();
  const notes = [], synthetic=new Set();
  require(Array.isArray(documents), 'documents','expected an array of JSON documents');
  for(const [d,doc] of documents.entries()) {
    const rows = Array.isArray(doc) ? doc : [doc];
    for(const [i,row] of rows.entries()) {
      if(!obj(row)) fail('document '+(d+1)+'['+i+']','expected object');
      if(row.type!=='item_group') continue;
      const p='document '+(d+1)+'['+i+']', key=id(row.id,p+'.id');
      if(!known.has(key)) known.set(key,[]);
      known.get(key).push({row,p});
    }
  }
  require(known.size>0,'documents','no item_group definitions');
  const targetIds=new Set();
  if(options.targets!==undefined) for(const [i,t] of list(options.targets,'targets').entries()) {
    require(obj(t),'targets['+i+']','expected target object');
    const key=id(t.id,'targets['+i+'].id');
    require(!targetIds.has(key),'targets['+i+']','duplicate target '+key);targetIds.add(key);
    require(Array.isArray(t.items)&&t.items.length&&t.items.every(valid)&&new Set(t.items).size===t.items.length,'targets['+i+'].items','expected unique nonempty item IDs');
  }
  const catalog=options.catalog;
  const catalogMap=new Map();
  if(catalog!==undefined) for(const [i,row] of list(catalog,'catalog').entries()){
    require(obj(row),'catalog['+i+']','expected item object');
    const key=id(row.id,'catalog['+i+'].id');
    require(!catalogMap.has(key),'catalog['+i+']','duplicate item '+key);
    catalogMap.set(key,row);
  }
  const roots=options.roots===undefined?[...known.keys()].sort():options.roots;
  require(Array.isArray(roots)&&roots.length&&new Set(roots).size===roots.length,'roots','expected unique nonempty list');
  roots.forEach((key,i)=>id(key,'roots['+i+']'));
  // Generated inline IDs cannot collide with an actual named group and are
  // deterministic for unchanged entry paths. Only named roots are public.
  const pathId=(parent,slot)=>{
    let result=(synthetic.has(parent)?parent:'@inline/'+encodeURIComponent(parent))+'/'+encodeURIComponent(String(slot));
    while(known.has(result)||tables.has(result)) result='@'+result;
    synthetic.add(result);
    return result;
  };
  const allowedGroup=new Set(['type','id','subtype','entries','items','groups','//','//~','ammo','magazine','purge','delete']);
  const selectors=['item','group','collection','distribution'];
  const modifiers=new Set(['damage','damage-min','damage-max','dirt','dirt-min','dirt-max','custom-flags']);
  const countFields=['count','count-min','count-max'];
  function countOf(e,p) {
    if(!countFields.some(k=>own(e,k))) return undefined;
    require(!(own(e,'count')&&(own(e,'count-min')||own(e,'count-max'))),p,'mixed count encodings are unsupported');
    let lo,hi;
    if(own(e,'count')) {
      if(Array.isArray(e.count)) {
        require(e.count.length===2,p+'.count','range requires exactly two values');
        [lo,hi]=e.count;
      } else lo=hi=e.count;
    } else {
      require(own(e,'count-min')&&own(e,'count-max'),p,'explicit count-min and count-max both required');
      lo=e['count-min'];hi=e['count-max'];
    }
    integer(lo,p+'.count min');integer(hi,p+'.count max');
    require(lo>=0&&hi>=lo&&hi-lo<=10000,p+'.count','unsupported count range (0 <= min <= max; span <= 10000)');
    // An exclusive branch with count zero still occupies its weight.
    return lo===hi&&lo>0?lo:[lo,hi];
  }
  function entry(raw,mode,p,parent,slot,shortcut,depth,old=false) {
    require(depth<256,p,'nesting > 256');
    let e=raw;
    if(shortcut && typeof raw==='string' && !old) e={[shortcut]:raw};
    else if(shortcut && Array.isArray(raw)) {
      require(raw.length===2,p,'shortcut needs [id, weight]');
      e={[shortcut]:raw[0],prob:raw[1]};
    }
    require(obj(e),p,'expected entry object');
    const selected=selectors.filter(k=>own(e,k));
    require(selected.length===1,p,'exactly one item, group, collection or distribution required');
    const kind=selected[0], inline=kind==='collection'||kind==='distribution';
    const prob=own(e,'prob')?integer(e.prob,p+'.prob'):100;
    if(prob<=0) return null; // Engine discards disabled entries.
    for(const k of Object.keys(e)) {
      if(selectors.includes(k)||k==='prob'||k==='//'||k==='//~') continue;
      if(inline) fail(p+'.'+k,'unsupported inline-group field');
      if(countFields.includes(k)) continue;
      if(modifiers.has(k)) {ignored.add(k);continue;}
      if(k==='active'&&e[k]===false) continue;
      fail(p+'.'+k,'unsupported item modifier; cannot guarantee a complete spawn model');
    }
    const result=mode==='collection'?{probability:Math.min(100,prob)/100}:{weight:prob};
    if(kind==='item') {
      result.item=id(e.item,p+'.item');
      if(catalog!==undefined) require(catalogMap.has(result.item),p+'.item','unknown item '+result.item);
      usedItems.add(result.item);
    } else if(kind==='group') {
      result.table=id(e.group,p+'.group');visit(result.table,p+'.group',depth+1);
    } else {
      result.table=pathId(parent,slot);
      const table={id:result.table,mode:kind,internal:true,entries:[]};
      tables.set(table.id,table);
      table.entries=list(e[kind],p+'.'+kind).map((child,i)=>entry(child,kind,p+'.'+kind+'['+i+']',table.id,i,null,depth+1)).filter(Boolean);
      checkWeights(table,p);
    }
    const count=countOf(e,p);
    if(count!==undefined) result.count=count;
    return result;
  }
  function checkWeights(t,p) {
    if(t.mode==='distribution') require(t.entries.reduce((n,e)=>n+e.weight,0)<=2147483647,p,'weight sum exceeds engine int32 range');
  }
  function visit(key,from,depth) {
    if(tables.has(key)) return;
    require(depth<256,from,'nesting > 256');
    if(key==='EMPTY_GROUP'&&!known.has(key)) {
      tables.set(key,{id:key,mode:'collection',entries:[]});return;
    }
    const defs=known.get(key);
    require(defs,from,'unknown item group '+key+'; include its definition');
    require(defs.length===1,from,'multiple definitions for '+key+'; resolve mod/load-order semantics first');
    const {row,p:origin}=defs[0], p=origin+' ('+key+')';
    for(const k of Object.keys(row)) require(allowedGroup.has(k),p+'.'+k,'unsupported group field');
    require(!own(row,'purge')||row.purge===false,p+'.purge','purge/load-order semantics unsupported');
    require(!own(row,'delete')||(Array.isArray(row.delete)&&!row.delete.length),p+'.delete','delete/load-order semantics unsupported');
    for(const k of ['ammo','magazine']) require(!own(row,k)||row[k]===0,p+'.'+k,'nonzero generated contents unsupported');
    const kind=row.subtype??'old';
    require(['old','collection','distribution'].includes(kind),p+'.subtype','unknown subtype');
    if(kind==='old') require(own(row,'items')&&!own(row,'entries')&&!own(row,'groups'),p,'old format must use items only');
    const mode=kind==='collection'?'collection':'distribution';
    const t={id:key,mode,entries:[]};tables.set(key,t);
    for(const field of (kind==='old'?['items']:['entries','items','groups'])) {
      if(!own(row,field)) continue;
      const shortcut=field==='items'?'item':field==='groups'?'group':null;
      for(const [i,raw] of list(row[field],p+'.'+field).entries()) {
        const value=entry(raw,mode,p+'.'+field+'['+i+']',key,field+':'+i,shortcut,depth,kind==='old');
        if(value) t.entries.push(value);
      }
    }
    checkWeights(t,p);
    if(key==='EMPTY_GROUP') require(t.entries.length===0,p,'EMPTY_GROUP must be empty');
  }
  // DFS may encounter a cycle; leave it explicit for the audit to diagnose.
  for(const key of roots) visit(key,'root '+key,0);
  if(catalog===undefined) notes.push('Item catalog inferred from group references; unknown leaf IDs and prices are not validated.');
  if(ignored.size) notes.push('Base item IDs only; condition/flags ignored: '+[...ignored].sort().join(', ')+'.');
  notes.push('Scope: selected item_group create() paths, not whole-game drop rates or item contents.');
  return {items:catalog===undefined?[...usedItems].sort().map(id=>({id})):[...catalogMap.values()],
    tables:[...tables.values()],roots:[...roots],...(options.targets!==undefined?{targets:options.targets}:{}),import_info:{format:'cataclysm-bn',notes}};
}
if(typeof module!=='undefined') module.exports=importCataclysm;
