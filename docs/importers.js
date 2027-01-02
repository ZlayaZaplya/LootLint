/* LootLint 1.1.0: documented, deterministic interchange imports. */
'use strict';
  function csv(raw,name,delimiter=','){
    const err=(where,msg)=>{throw Error('Import · '+where+': '+msg);};
    raw=raw.replace(/^\uFEFF/,'');
    if(raw.includes('\uFFFD'))err(name,'Use UTF-8 without replacement characters');
    const rows=[];let row=[],cell='',state='start';
    let cells=0;function field(){if(++cells>1000000)err(name,'CSV exceeds 1000000 cells');row.push(cell);cell='';state='start';}
    function line(){field();if(row.length>1||row[0]!=='')rows.push(row);row=[];}
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(state==='quote'){
        if(c==='"'){if(raw[i+1]==='"'){cell+='"';i++;}else state='closed';}
        else cell+=c;
      }else if(c===delimiter){field();}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&raw[i+1]==='\n')i++;line();}
      else if(state==='closed')err(name,'unexpected character after closing quote at offset '+i);
      else if(c==='"'){if(state!=='start')err(name,'quote inside an unquoted field at offset '+i);state='quote';}
      else{cell+=c;state='plain';}
    }
    if(state==='quote')err(name,'unterminated quoted field');
    if(row.length||cell||state!=='start')line();
    if(!rows.length)err(name,'missing header');
    const header=rows.shift();
    if(header.some(h=>!h||h!==h.trim())||new Set(header).size!==header.length)err(name,'invalid or duplicate column name');
    return {header,rows:rows.map((r,i)=>{
      if(r.length!==header.length)err(name+' row '+(i+2),'expected '+header.length+' columns, got '+r.length);
      return Object.fromEntries(header.map((h,j)=>[h,r[j]]));
    })};
  }
importProjectFiles.csv=csv;
function importProjectFiles(files) {
  const err=(where,msg)=>{throw Error('Import · '+where+': '+msg);};
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function csvData(raw,name,allowed,required){
    const data=csv(raw,name);
    for(const h of data.header)if(!allowed.includes(h))err(name,'unknown column '+h);
    for(const h of required)if(!data.header.includes(h))err(name,'missing column '+h);
    return data.rows;
  }
  function number(s,where,integer=false){
    // No implicit zero, hex, Infinity, NaN, or locale-dependent parsing.
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s))err(where,'invalid decimal number');
    const n=Number(s);
    if(!Number.isFinite(n)||(n===0&&/[1-9]/.test(s.split(/e/i)[0]))||(integer&&!Number.isSafeInteger(n)))err(where,'invalid numeric range');
    return n;
  }
  const parse=(f)=>{try{return parseLootJSON(f.text.replace(/^\uFEFF/,''));}catch(e){err(f.name,e.message);}};
  const byName=new Map();
  if(!Array.isArray(files)||!files.length)err('files','no files');
  for(const f of files){
    if(!object(f)||typeof f.name!=='string'||typeof f.text!=='string')err('files','expected named text files');
    const name=f.name.split(/[\\/]/).at(-1).toLowerCase();
    if(!['project.json','items.json','items.csv','tables.json','tables.csv','recipes.json','config.json','economy.json','policies.json'].includes(name))err(name,'unsupported file name; use the documented interchange names');
    if(byName.has(name))err(name,'duplicate file');
    byName.set(name,{name,text:f.text});
  }
  if(byName.has('project.json')){
    if(byName.size!==1)err('project.json','cannot mix complete and split projects');
    const p=parse(byName.get('project.json'));if(!object(p))err('project.json','expected project object');return p;
  }
  function one(role){
    const matches=[role+'.json',role+'.csv'].filter(n=>byName.has(n));
    if(matches.length!==1)err(role,'provide exactly one JSON or CSV file');
    return byName.get(matches[0]);
  }
  const config=byName.has('config.json')?parse(byName.get('config.json')):undefined;
  const skipTables=config?.economy_only===true&&!byName.has('tables.json')&&!byName.has('tables.csv');
  const itemFile=one('items'),tableFile=skipTables?null:one('tables');
  let items,tables,roots;
  if(itemFile.name.endsWith('.json'))items=parse(itemFile);
  else items=csvData(itemFile.text,itemFile.name,['id','price','buy','sell'],['id']).map((r,i)=>{
    const x={id:r.id};for(const k of ['price','buy','sell'])if(own(r,k)&&r[k]!=='')x[k]=number(r[k],itemFile.name+' row '+(i+2)+' '+k);
    return x;
  });
  if(skipTables)tables=[];
  else if(tableFile.name.endsWith('.json'))tables=parse(tableFile);
  else {
    const map=new Map(),rootFlags=new Map();
    const rows=csvData(tableFile.text,tableFile.name,['table_id','mode','item','table','weight','probability','count','count_min','count_max','cost','root'],['table_id']);
    for(const [i,r] of rows.entries()){
      const where=tableFile.name+' row '+(i+2), key=r.table_id;
      if(!key||key.trim()!==key)err(where,'invalid table ID');
      if(!map.has(key))map.set(key,{id:key,entries:[]});
      const t=map.get(key);
      function consistent(k,value){if(own(t,k)&&t[k]!==value)err(where,'conflicting '+k+' for '+key);t[k]=value;}
      if(r.mode)consistent('mode',r.mode);
      if(r.cost!==undefined&&r.cost!=='')consistent('cost',number(r.cost,where+' cost'));
      if(r.root!==undefined&&r.root!==''){
        if(!['true','false'].includes(r.root))err(where,'root must be true or false');
        if(rootFlags.has(key)&&rootFlags.get(key)!==r.root)err(where,'conflicting root flag');
        rootFlags.set(key,r.root);
      }
      const fields=['item','table','weight','probability','count','count_min','count_max'];
      if(fields.every(k=>!own(r,k)||r[k]===''))continue; // explicit empty group metadata row
      if(Boolean(r.item)===Boolean(r.table))err(where,'provide exactly one item or table');
      const e=r.item?{item:r.item}:{table:r.table};
      if(r.weight!==undefined&&r.weight!=='')e.weight=number(r.weight,where+' weight');
      if(r.probability!==undefined&&r.probability!=='')e.probability=number(r.probability,where+' probability');
      if(r.count!==undefined&&r.count!==''){
        if(r.count_min||r.count_max)err(where,'mixed count encodings');
        e.count=number(r.count,where+' count',true);
      }else if(r.count_min||r.count_max){
        if(!r.count_min||!r.count_max)err(where,'both count_min/count_max required');
        e.count=[number(r.count_min,where+' count_min',true),number(r.count_max,where+' count_max',true)];
      }
      t.entries.push(e);
    }
    tables=[...map.values()];
    if(rootFlags.size){roots=[...rootFlags].filter(([,v])=>v==='true').map(([k])=>k);if(!roots.length)err(tableFile.name,'root column selects no roots');}
  }
  if(!Array.isArray(items)||!Array.isArray(tables))err('items/tables','expected arrays');
  const p={items,tables,...(roots?{roots}:{})};
  for(const role of ['recipes','economy','policies'])if(byName.has(role+'.json'))p[role]=parse(byName.get(role+'.json'));
  if(byName.has('config.json')){
    const cfg=config;
    if(!object(cfg))err('config.json','expected object');
    for(const k of Object.keys(cfg)){
      if(!['roots','targets','economy','policies','recipes','economy_only'].includes(k)||own(p,k))err('config.json','unsupported or duplicated key '+k);
      p[k]=cfg[k];
    }
  }
  p.import_info={format:'lootlint-interchange',notes:['Explicit JSON/CSV interchange format; engine-specific exports must preserve loot semantics.']};
  return p;
}
if(typeof module!=='undefined')module.exports=importProjectFiles;

// Scan valid JSON tokens before using the parsed result. Decoding each key
// catches equivalent escape spellings. Repeated // annotation keys are metadata.
function parseLootJSON(text,file){
  if(text.includes('\uFFFD'))throw Error('Use UTF-8 without replacement characters');
  const data=JSON.parse(text),stack=[];
  let line=1,offset=0;
  // Follow the validated text, counting only real array separators and object keys.
  // Keep positions outside serialized project data. Never map a converted project
  // back to line numbers in a different source format.
  const locations=new Map();
  const locate=file&&Array.isArray(data?.tables)&&!data.import_info;
  for(const token of text.matchAll(/"(?:\\.|[^"\\])*"\s*:?|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?|[{},\[\]]/g)){
    if(stack.length>256)throw Error('JSON nesting exceeds 256');
    const part=token[0];
    if(/^[-0-9]/.test(part)){
      const value=Number(part);
      if(Number.isInteger(value)&&value!==0){
        const [base,exp='0']=part.split(/e/i);
        const places=(base.split('.')[1]||'').length-Number(exp);
        if(places>0&&/[1-9]/.test(base.replace('.','').slice(-places)))throw Error('Fraction rounded to integer at offset '+token.index);
      }
      if(!Number.isFinite(value)||(value===0&&/[1-9]/.test(part.split(/e/i)[0])))
        throw Error('JSON number out of range at offset '+token.index);
    }
    else if(part==='{'||part==='[')stack.push({keys:new Set(),index:part==='['?0:null});
    else if(part==='}'||part===']')stack.pop();
    else if(part===','){if(stack.at(-1).index!==null)stack.at(-1).index++;}
    else if(part.endsWith(':')){
      const key=JSON.parse(part.slice(0,-1)),frame=stack.at(-1),keys=frame.keys;
      frame.key=key;
      if(locate&&key==='weight'&&stack.length===5&&stack[0].key==='tables'&&stack[2].key==='entries'){
        line+=(text.slice(offset,token.index).match(/\r\n|[\r\n]/g)||[]).length;
        offset=token.index;
        locations.set('/tables/'+stack[1].index+'/entries/'+stack[3].index+'/weight',{file,line});
      }
      if(key!=='//'&&keys.has(key)){
        const line=text.slice(0,token.index).split('\n').length;
        throw Error('Duplicate JSON key '+JSON.stringify(key)+' · line '+line);
      }
      keys.add(key);
    }
  }
  if(locations.size)Object.defineProperty(data,Symbol.for('lootlint.locations'),{value:locations});
  return data;
}
importProjectFiles.parseJSON=parseLootJSON;

// A workspace is a dedicated comparison folder. No path in its contents
// is interpreted as a command or followed outside this file list.
function importLootWorkspace(files){
 const entries=new Map(),roles={before:[],after:[]};
 let policy;
 const native={};
 for(const file of files){
  const name=file.name.replaceAll('\\','/');
  if(entries.has(name))throw Error('Duplicate input · '+name);
  entries.set(name,file);
 }
 // Optional aliases bind known interchange roles to existing export filenames.
 // A shared catalog may intentionally be bound in both snapshots.
 if(entries.has('lootlint.json')){
  const map=parseLootJSON(entries.get('lootlint.json').text.replace(/^\uFEFF/,''));
  const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!object(map)||!object(map.before)||!object(map.after)||Object.keys(map).some(k=>!['before','after','policy'].includes(k)))
    throw Error('lootlint.json · expected before and after role maps and optional policy');
  const used=new Set(['lootlint.json']);
  function bind(role,source){
   if(typeof source!=='string'||!/^(?:(?:before|after)\/)?[^/\\]+\.(json|csv)$/i.test(source)||source==='lootlint.json'||!entries.has(source))
     throw Error('lootlint.json · missing or invalid file · '+String(source));
   if(!/^(?:(?:items|tables)\.(?:csv|json)|(?:project|config|policies|economy|recipes)\.json)$/.test(role)||
      role.split('.').at(-1)!==source.toLowerCase().split('.').at(-1))throw Error('lootlint.json · invalid role or extension · '+role);
   used.add(source);
   return {name:role,text:entries.get(source).text,source};
  }
  for(const side of ['before','after'])for(const [role,source] of Object.entries(map[side]))roles[side].push(bind(role,source));
  if(map.policy!==undefined)policy=parseLootJSON(bind('policies.json',map.policy).text.replace(/^\uFEFF/,''));
  if(policy!==undefined&&(!object(policy)))throw Error('Invalid workspace policy');
  for(const name of entries.keys())if(!used.has(name))throw Error('lootlint.json · unmapped input · '+name);
 }else for(const [name,file] of entries){
  if(name==='policies.json'){
   policy=parseLootJSON(file.text.replace(/^\uFEFF/,''),name);
   if(!policy||Array.isArray(policy)||typeof policy!=='object')throw Error('Invalid policies.json');
   continue;
  }
  const m=/^(before|after)(\.json|\/[^/]+)$/.exec(name);
  if(!m)throw Error('Unexpected workspace input · '+name+' · use before.json / after.json or before/ and after/');
  roles[m[1]].push({name:m[2]==='.json'?'project.json':m[2].slice(1),text:file.text,source:name});
 }
 const load=role=>{
  const list=roles[role];
  if(!list.length)throw Error('Missing '+role+'.json or '+role+'/');
  try{
   if(list.length===1&&list[0].name==='project.json')native[role]=list[0];
   const p=list.length===1&&list[0].name==='project.json'?
    parseLootJSON(list[0].text.replace(/^\uFEFF/,''),list[0].source):importProjectFiles(list);
   if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Expected a project object');
   return p;
  }catch(e){throw Error(role+' · '+e.message);}
 };
 return {current:load('after'),baseline:load('before'),policy,native};
}
importProjectFiles.workspace=importLootWorkspace;
