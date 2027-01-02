/* Flat loot exports only. Conversion is independent of the report and browser. */
'use strict';
const lootWizard=(()=>{
 const importer=typeof module!=='undefined'?require('./importers.js'):importProjectFiles;
 const fields={
  item:['item','itemname','itemid','reward','idпредмета','предмет','награда'],
  table:['table','tableid','chest','chestname','pool','loottable','таблица','сундук','контейнер'],
  odds:['weight','dropweight','вес','весвыпадения'],
  count:['count','quantity','qty','amount','количество','колво'],
  price:['price','value','цена','стоимость'],buy:['buy','buyprice','закупка','ценапокупки'],
  sell:['sell','sellprice','продажа','ценапродажи']
 };
 const keys=Object.keys(fields);
 const norm=s=>s.toLowerCase().replace(/[ _.-]/g,'');
 const fail=(en,ru)=>{throw Error(en+' | '+ru)};
 function read(raw,name,sep='auto'){
  raw=raw.replace(/^\uFEFF/,'');
  if(raw.includes('\uFFFD'))fail('Use UTF-8','Сохраните файл в UTF-8');
  if(raw.length>5000000||new TextEncoder().encode(raw).length>5000000)fail('File exceeds 5 MB','Файл больше 5 МБ');
  let data;
  if(/\.json$/i.test(name)){
   const rows=importer.parseJSON(raw);
   if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||Object.values(r).some(v=>v!==null&&typeof v==='object')))
    fail('Expected an array of flat objects','Нужен массив плоских объектов');
   const columns=new Set();
   for(const row of rows)for(const key of Object.keys(row)){
    columns.add(key);
    if(columns.size>150)fail('Over 150 columns','Больше 150 столбцов');
   }
   data={header:[...columns],rows};
  }else{
   if(sep==='auto'){
    const first=raw.split(/\r?\n/,1)[0].replace(/"(?:[^"]|"")*"/g,'');
    const found=[',',';','\t'].filter(c=>first.includes(c));
    if(found.length!==1)fail('Choose a delimiter','Выберите разделитель');
    sep=found[0];
   }
   data=importer.csv(raw,name,sep);
  }
  if(!data.rows.length||data.header.some(k=>!k.trim())||data.header.length>150||data.rows.length>50000)
   fail('Use 1–50000 rows and up to 150 named columns','Нужны 1–50000 строк и до 150 именованных столбцов');
  if(data.header.some(k=>k!==k.trim()||!norm(k)||/[\x00-\x1f]/.test(k))||new Set(data.header.map(norm)).size!==data.header.length)
   fail('Ambiguous column names. Rename overlapping headers','Неоднозначные имена столбцов. Переименуйте совпадающие заголовки');
  return {...data,name};
 }
 function suggest(header){
  const map={};
  for(const key of keys){
   const matches=header.filter(h=>fields[key].includes(norm(h)));
   if(matches.length===1)map[key]=matches[0];
  }
  const mode=map.odds?'weight':'';
  const chances=header.filter(h=>['probability','chance','dropchance','шанс','вероятность'].includes(norm(h)));
  if(!header.some(h=>fields.odds.includes(norm(h)))&&chances.length===1)map.odds=chances[0];
  if(chances.length&&mode){delete map.odds;return {version:1,mode:'',map}}
  return {version:1,mode,map};
 }
 function convert(data,profile){
  const {map,mode}=profile;
  if(profile.version!==1||!map||typeof map!=='object'||Array.isArray(map)||!['weight','weight-disabled','fraction','percent'].includes(mode))
   fail('Choose a roll type','Выберите механику розыгрыша');
  if(!map.item||!map.odds)fail('Map item and odds','Укажите предмет и вес или шанс');
  const used=new Set();
  for(const [key,h] of Object.entries(map)){
   if(!keys.includes(key)||!data.header.includes(h)||used.has(h))
    fail('Missing or reused column · '+h,'Нет столбца или он назначен дважды · '+h);
   used.add(h);
  }
  const items=new Map(),tables=new Map(),weighted=mode==='weight'||mode==='weight-disabled';
  for(const [i,row] of data.rows.entries()){
   const bad=(k,msg,ru)=>fail('Row '+(i+2)+' · '+map[k]+' · '+msg,'Строка '+(i+2)+' · '+map[k]+' · '+ru);
   function cell(k){
    const v=Object.hasOwn(map,k)&&Object.hasOwn(row,map[k])?row[map[k]]:null;
    if(typeof v==='boolean'||typeof v==='number'&&Math.abs(v)>Number.MAX_SAFE_INTEGER)bad(k,'Use text or a safe number','Нужен текст или число в точном диапазоне');
    if((k==='item'||k==='table')&&typeof v==='string'&&v!==v.trim())
     bad(k,'Remove padding from ID','Уберите пробелы по краям ID');
    return v==null?'':String(v).trim();
   }
   function number(k){
    let s=cell(k);
    if(k==='odds'&&mode==='percent')s=s.replace(/%$/,'').trim();
    if(!/^\+?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(s))bad(k,'Expected a non-negative number','Нужно неотрицательное число');
    const n=Number(s.replace(',','.'));
      if(Number.isInteger(n)&&n!==0){
        const [base,exp='0']=s.replace(',','.').split(/e/i);
        const places=(base.split('.')[1]||'').length-Number(exp);
        if(places>0&&/[1-9]/.test(base.replace('.','').slice(-places)))bad(k,'Fraction rounded to integer','Дробь округляется до целого');
      }
    if(!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER||(!n&&/[1-9]/.test(s.split(/e/i)[0])))bad(k,'Out of range','Вне диапазона');
    return n;
   }
   const id=cell('item'),table=map.table?cell('table'):'default';
   if(!id||!table)bad(!id?'item':'table','Empty ID','Пустой ID');
   const item=items.get(id)||{id};
   for(const k of ['price','buy','sell'])if(cell(k)!==''){
    const value=number(k);
    if(item[k]!==undefined&&item[k]!==value)bad(k,'Conflicting prices for '+id,'Разные цены для '+id);
    item[k]=value;
   }
   items.set(id,item);
   if(!tables.has(table))tables.set(table,{id:table,mode:weighted?'distribution':'collection',entries:[]});
   const entry={item:id},n=number('odds');
   if(weighted){
    if(!n&&mode==='weight')bad('odds','Weight must exceed 0. If zero means disabled, change roll type','Вес должен быть больше 0. Если ноль отключает награду, смените механику');
    entry.weight=n;
   }else{
    entry.probability=mode==='percent'?n/100:n;
    if(entry.probability>1||n&&!entry.probability)bad('odds',mode==='percent'?'0–100':'0–1',mode==='percent'?'0–100':'0–1');
   }
   if(map.count){
    entry.count=number('count');
    if(!Number.isSafeInteger(entry.count)||entry.count<1)bad('count','Use positive integers','Нужно целое число от 1');
   }
   if(mode!=='weight-disabled'||n>0)tables.get(table).entries.push(entry);
  }
  for(const t of tables.values())if(!t.entries.length)fail(t.id+' · Need at least one positive weight',t.id+' · Нужен хотя бы один положительный вес');
  return {items:[...items.values()],tables:[...tables.values()]};
 }
 return {keys,read,suggest,convert};
})();
if(typeof module!=='undefined')module.exports=lootWizard;

if(typeof document!=='undefined')initWizard();
function initWizard(){
 const labels={item:'Item ID *|ID предмета *',table:'Table ID|ID таблицы',odds:'Weight or chance *|Вес или шанс *',count:'Quantity|Количество',price:'Value|Ценность',buy:'Buy price|Цена покупки',sell:'Sell price|Цена продажи'};
 const selects={};
 let files=[],ready=null,ticket=0;
 const enabled=value=>{
  for(const id of ['wSave','wApply','wJson','wBase'])$(id).disabled=!value;
 };
 function toggle(open){
  $('wizard').hidden=!open;
  $('wOpen').setAttribute('aria-expanded',String(open));
 }
 $('wOpen').onclick=()=>toggle($('wizard').hidden);
 $('wClose').onclick=()=>toggle(false);
 function error(e){
  $('wError').textContent=e.message;
 }
 function profile(){
  const map={};
  for(const [key,el] of Object.entries(selects))if(el.value)map[key]=el.value;
  return {version:1,mode:$('wMode').value,map};
 }
 function update(){
  ready=null;enabled(false);
  $('wError').textContent=$('wSummary').textContent='';
  if(!files.length)return;
  const p=profile(),unused=files.map(f=>f.header.filter(h=>!Object.values(p.map).includes(h)));
  $('wPreview').replaceChildren();
  $('wBase').hidden=files.length<2;
  for(const [i,f] of files.entries()){
   const table=make('table'),head=make('tr');
   const columns=Object.entries(p.map);
   for(const [key,h] of columns)head.append(make('th',tr(labels[key])+' · '+h));
   table.append(head);
   for(const row of f.rows.slice(0,5)){
    const line=make('tr');
    for(const [key,h] of columns){
     const td=make('td',Object.hasOwn(row,h)?String(row[h]??'—').slice(0,150):'—');
     td.dataset.column=tr(labels[key])+' · '+h;
     line.append(td);
    }
    table.append(line);
   }
   const note=(i?tr('Before|До'):tr('Current|Сейчас'))+' · '+f.name+
    (unused[i].length?tr(' · Ignored columns · | · Пропущены колонки · ')+unused[i].join(', '):'');
   $('wPreview').append(make('div',note,'hint'),table);
  }
  try{
   const results=files.map(f=>{
    try{return lootWizard.convert(f,p)}catch(e){throw Error(f.name+' · '+e.message)}
   });
   const summary=results.map((r,i)=>files[i].name+tr(' · Rows: | · Строк: ')+files[i].rows.length+tr(' · Items: | · Предметов: ')+r.items.length+tr(' · Tables: | · Таблиц: ')+r.tables.length);
   if(p.mode==='weight-disabled')results.forEach((r,i)=>{
    const skipped=files[i].rows.length-r.tables.reduce((n,t)=>n+t.entries.length,0);
    summary.push(files[i].name+tr(' · Disabled rows excluded from draws, IDs retained · | · Строк исключено из розыгрыша, ID сохранены · ')+skipped);
   });
   for(const key of lootWizard.keys){
    if(!p.map[key]&&files.some(f=>f.header.filter(h=>lootWizard.suggest([h]).map[key]).length>1))
     summary.unshift(tr('Check ambiguous mapping · |Проверьте неоднозначное поле · ')+tr(labels[key]));
   }
   if(!p.map.table)summary.push(tr('All rows use one table (default).|Все строки собраны в одну таблицу (default).'));
   if(results[1]){
    const ids=new Set(results[0].tables.map(t=>t.id));
    if(!results[1].tables.some(t=>ids.has(t.id)))summary.push(tr('Warning: no shared table IDs. Check your mapping.|Внимание! Нет общих ID таблиц. Проверьте профиль.'));
   }
   $('wSummary').textContent=summary.join('\n');
   ready=results;enabled(true);
  }catch(e){error(e)}
 }
 for(const [key,title] of Object.entries(labels)){
  const label=make('label'),text=make('span',tr(title)),select=make('select');
  text.dataset.t=title;select.id='w_'+key;
  label.append(text,select);$('wMapping').append(label);
  selects[key]=select;select.onchange=update;
 }
 function setProfile(p){
  $('wMode').value=p.mode;
  for(const key of lootWizard.keys)selects[key].value=p.map[key]||'';
  update();
 }
 async function read(){
  const id=++ticket,after=$('wAfter').files[0],before=$('wBefore').files[0];
  const previous=files[0],old=profile();
  files=[];ready=null;enabled(false);$('wStep').hidden=true;
  $('wError').textContent='';
  if(!after){
   if(before)$('wError').textContent=tr('Choose the current file too.|Выберите также текущий файл.');
   return;
  }
  try{
   const sep=$('wSep').value;
   const data=await Promise.all([after,before].filter(Boolean).map(async f=>{
    if(f.size>5000000)throw Error(f.name+tr(' · exceeds 5 MB| · больше 5 МБ'));
    return lootWizard.read(await f.text(),f.name,sep==='tab'?'\t':sep);
   }));
   if(id!==ticket)return;
   files=data;
   const header=files[0].header;
   for(const [key,select] of Object.entries(selects)){
    const blank=new Option(['item','odds'].includes(key)?tr('Choose…|Выбрать…'):'—','');
    select.replaceChildren(blank);
    for(const h of header)select.append(new Option(h,h));
   }
   $('wStep').hidden=false;
   setProfile(previous&&previous.header.length===header.length&&header.every(h=>previous.header.includes(h))?old:lootWizard.suggest(header));
  }catch(e){if(id===ticket)error(e)}
 }
 $('wMode').onchange=update;
 $('wAfter').onchange=$('wBefore').onchange=$('wSep').onchange=read;
 $('wClear').onclick=()=>{
  $('wAfter').value=$('wBefore').value='';$('wSep').value='auto';read();
 };
 $('wSave').onclick=()=>downloadJSON('lootlint-mapping.json',profile());
 $('wLoad').onclick=()=>$('wProfile').click();
 $('wProfile').onchange=async()=>{
  const input=$('wProfile'),file=input.files[0],id=++ticket;input.value='';
  if(!file)return;
  enabled(false);
  try{
   if(file.size>100000)throw Error('Profile > 100 KB');
   const p=parseLootJSON(await file.text());
   if(id!==ticket)return;
   for(const f of files)lootWizard.convert(f,p);
   setProfile(p);
  }catch(e){if(id===ticket){ready=null;enabled(false);error(e)}}
 };
 $('wJson').onclick=()=>downloadJSON('after.json',ready[0]);
 $('wBase').onclick=()=>downloadJSON('before.json',ready[1]);
 $('wApply').onclick=()=>{
  if(!ready)return;
  if((dirty||$('currentFile').dataset.demo!=='1'||$('policy').value)&&!confirm(tr('Replace both snapshots and clear policy?|Заменить оба снимка и очистить правила?')))return;
  try{
   const texts=ready.map(x=>JSON.stringify(x,null,2));
   const [current,baseline=null]=texts.map((s,i)=>parseLootJSON(s,i?'before.json':'after.json'));
   const result=auditEconomy(current,baseline,$('threshold').valueAsNumber);
   for(const [i,key] of ['current','baseline'].entries()){
    $(key+'Mode').value='lootlint';$(key+'Mode').onchange();
    $(key).value=texts[i]||'';
    $(key+'File').textContent=ready[i]?(i?'before.json':'after.json'):'—';
    $(key+'File').dataset.demo='';
   }
   $('policy').value='';policySource='external';dirty=false;acceptReport(current,baseline,result);
   if(report){toggle(false);$('report').scrollIntoView({block:'start'})}
  }catch(e){error(e)}
 };
 const translateExisting=$('lang').onclick;
 $('lang').onclick=()=>{translateExisting();if(files.length&&ready)update()};
}

if(typeof document!=='undefined'&&typeof location!=='undefined'){
 if(location.search==='?ru')$('lang').click();
 if(location.hash==='#import')$('wOpen').click();
 if(location.hash==='#potion')$('potion').click();
}
