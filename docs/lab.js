'use strict';
function playerPlan(p,attempts,minutes,goal){
 if(!Number.isFinite(p)||p<0||p>1||!Number.isSafeInteger(attempts)||attempts<1||
    !Number.isFinite(minutes)||minutes<=0||!Number.isFinite(goal)||goal<=0||goal>=1)
  throw Error('Check probability, attempts, minutes and goal / Проверьте шанс, попытки, минуты и цель');
 const log=Math.log1p(-p);
 const finite=x=>Number.isFinite(x)?x:null;
 let required=p===1?1:p===0?null:Math.max(1,Math.ceil(Math.log1p(-goal)/log));
 if(required>1&&-Math.expm1((required-1)*log)>=goal)required--;
 return {probability:p,chance:p===0?0:-Math.expm1(attempts*log),mean:finite(1/p),minutes:finite(minutes/p),
  attempts_for_goal:Number.isSafeInteger(required)?required:null};
}
function dependencyGraph(project){
 const edges=new Map();
 const link=(a,b)=>{
  if(!edges.has(a))edges.set(a,new Set());
  edges.get(a).add(b);
 };
 for(const t of project.tables||[])for(const e of t.entries){
  if(e.probability===0||e.count===0||e.count?.[1]===0)continue;
  link('table / '+t.id,e.table!==undefined?'table / '+e.table:'item / '+e.item);
 }
 for(const [type,rows] of [['recipe',project.recipes||[]],['process',project.economy?.processes||[]]]){
  for(const r of rows){
   const node=type+' / '+r.id;
   for(const id of Object.keys(r.inputs||{}))link('item / '+id,node);
   for(const id of type==='recipe'?[r.output]:Object.keys(r.outputs||{}))link(node,'item / '+id);
  }
 }
 return edges;
}
function traceGraph(edges,root,limit=60){
 const seen=new Set([root]),queue=[root],links=[];
 for(let i=0;i<queue.length;i++)for(const next of edges.get(queue[i])||[]){
  if(links.length>=limit)return {links,truncated:true};
  links.push([queue[i],next]);
  if(!seen.has(next)){seen.add(next);queue.push(next)}
 }
 return {links,truncated:false};
}
// Compare actual endpoints, never sum percentages or interpolate missing values.
function timeline(snapshots,threshold,audit){
 if(snapshots.length<2||snapshots.length>30||!Number.isFinite(threshold)||threshold<0)throw Error('2–30 snapshots · threshold ≥ 0');
 if(new Set(snapshots.map(s=>s.name)).size!==snapshots.length)throw Error('Duplicate filenames / Одинаковые имена файлов');
 const first=snapshots[0],steps=[];
 let rowBudget=250000;
 const invalid=audit({...first.data,policies:undefined}).invalid_tables;
 if(invalid.length)throw Error(first.name+' · invalid tables / ошибки таблиц · '+invalid.join(', '));
 for(let i=1;i<snapshots.length;i++){
  const curr=snapshots[i],prev=snapshots[i-1];
  const between=base=>{
   const r=audit(curr.data,base.data,threshold);
   if(r.invalid_tables.length)throw Error(curr.name+' · invalid tables / ошибки таблиц · '+r.invalid_tables.join(', '));
   rowBudget-=r.changes.length+r.economy_changes.length;
   if(rowBudget<0)throw Error('History exceeds 250000 metric changes. Split the batch. / Более 250000 изменений. Разделите историю.');
   const tableIds=s=>new Set((s.data.tables||[]).map(t=>t.id));
   const a=tableIds(base),b=tableIds(curr);
   return {from:base.name,to:curr.name,invalid:r.invalid_tables,
    added_tables:[...b].filter(id=>!a.has(id)),removed_tables:[...a].filter(id=>!b.has(id)),
    currency_changed:(base.data.economy?.base_currency??'coins')!==(curr.data.economy?.base_currency??'coins'),
    rows:[...r.changes,...r.economy_changes].map(x=>({scope:x.scope||'table',id:x.table??x.target,item:x.item,target_set:x.table?x.target:undefined,...(x.comparable===false?{comparable:false}:{}),
     metric:x.metric,before:x.before,after:x.after,percent:x.percent,flagged:x.flagged}))};
  };
  const adjacent=between(prev);
  steps.push({adjacent,cumulative:i===1?adjacent:between(first)});
 }
 return steps;
}
if(typeof module!=='undefined')module.exports={playerPlan,dependencyGraph,traceGraph,timeline};

let timelineTask=null,timelineSequence=0;
function stopTimeline(){
 timelineSequence++;
 if(timelineTask){timelineTask.terminate();URL.revokeObjectURL(timelineTask.sourceURL)}
 timelineTask=null;
 $('orderBox').hidden=true;
 $('fileOrder').replaceChildren();
 for(const key of ['byName','bySelection','saveOrder'])$(key).onclick=null;
 $('restoreOrder').onchange=null;$('restoreOrder').value='';$('orderError').textContent='';
 $('versions').value='';$('historyRows').replaceChildren();$('historyStatus').textContent='';
 $('saveHistory').hidden=$('stopHistory').hidden=true;
 $('saveHistory').onclick=null;
}
function showLab({current,baseline},r){
 const fill=(id,values)=>{
  const node=$(id),prev=node.value;
  node.replaceChildren();
  for(const v of values)node.append(new Option(v,v));
  if(values.includes(prev))node.value=prev;
 };
 const titles={price:'Value|Ценность',buy:'Buy|Покупка',sell:'Resale|Продажа',expected_value:'Table value|Ценность таблиц',profit:'Process margin|Маржа процессов',flow:'Daily flow|Потоки за день'};
 $('gaps').replaceChildren();
 for(const [key,g] of Object.entries(r.coverage)){
  if(!g.total)continue;
  const line=make('details'),bar=make('progress');
  bar.max=g.total;bar.value=g.known;
  const text=tr(titles[key])+' · '+g.known+' / '+g.total;
  bar.setAttribute('aria-label',text);
  line.append(make('summary',text),make('div',g.missing.length?tr('Missing · |Нет данных · ')+g.missing.join(', '):'✓'));
  $('gaps').append(line,bar);
 }
 const tables=new Map(r.tables.filter(t=>t.rewards.length).map(t=>[t.id,t]));
 $('player').hidden=!tables.size;
 if(tables.size){
  fill('planTable',[...tables.keys()]);
  const forecast=()=>{
   const table=$('planTable').value,item=$('planItem').value;
   const chance=t=>t?(t.rewards.find(x=>x.item===item)?.probability??0):null;
   const show=p=>{
    if(p==null)return '—';
    const plan=playerPlan(p,$('tries').valueAsNumber,$('minutes').valueAsNumber,$('goal').valueAsNumber/100);
    return pct(plan.probability)+tr(' per opening · | за открытие · ')+pct(plan.chance)+tr(' within budget| за серию')+
     tr('\nMean attempts · |\nВ среднем попыток · ')+num(plan.mean)+tr(' · Minutes · | · Минут · ')+num(plan.minutes)+
     tr('\nAttempts for goal · |\nПопыток для цели · ')+num(plan.attempts_for_goal);
   };
   try{
    $('forecast').textContent=(baseline?tr('Before · |До · ')+show(chance(previous.get(table)))+'\n\n':'')+tr('Current · |Сейчас · ')+show(chance(tables.get(table)));
   }catch(e){$('forecast').textContent=e.message}
  };
  const previous=new Map((r.baselineRows||[]).map(t=>[t.id,t]));
  const rewards=()=>{fill('planItem',tables.get($('planTable').value).rewards.map(x=>x.item));forecast()};
  $('planTable').onchange=rewards;$('planItem').onchange=forecast;
  for(const id of ['tries','minutes','goal'])$(id).oninput=forecast;
  rewards();
 }
 const edges=dependencyGraph(current);
 fill('graphStart',[...edges.keys()]);
 const nodeLabel=s=>ru?s.replace(/^(table|item|recipe|process) \/ /,(_,x)=>({table:'таблица',item:'предмет',recipe:'рецепт',process:'процесс'})[x]+' / '):s;
 for(const o of $('graphStart').options)o.textContent=nodeLabel(o.value);
 const draw=()=>{
  const g=traceGraph(edges,$('graphStart').value);
  $('edges').replaceChildren();
  if(!g.links.length)$('edges').append(make('p',tr('No links|Нет связей')));
  for(const [a,b] of g.links){
   const row=make('div',null,'flow');
   const target=make(edges.has(b)?'button':'span',nodeLabel(b));
   if(edges.has(b))target.onclick=()=>{$('graphStart').value=b;draw();$('edges').scrollTop=0};
   row.append(make('span',nodeLabel(a)),make('b','→'),target);
   $('edges').append(row);
  }
  if(g.truncated)$('edges').append(make('p',tr('First 60 links|Первые 60 связей')));
 };
 $('graphStart').onchange=draw;draw();
 $('versions').onchange=()=>loadTimeline([...$('versions').files],r.threshold);
 $('stopHistory').onclick=stopTimeline;
}
function historyJob(payload){
 const entries=payload.files.map(f=>({name:f.name,data:parseLootJSON(f.text.replace(/^\uFEFF/,''),f.name)}));
 return timeline(entries,payload.threshold,auditEconomy);
}
async function loadTimeline(files,threshold,original=null){
 stopTimeline();
 const seq=timelineSequence,status=$('historyStatus');
 if(!files.length)return;
 try{
  if(files.length<2||files.length>30||files.reduce((n,f)=>n+f.size,0)>20000000||new Set(files.map(f=>f.name)).size!==files.length)
   throw Error(tr('Use 2–30 distinct filenames, up to 20 MB|Нужно 2–30 уникальных имён, до 20 МБ'));
  const numeric=()=>[...files].sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})||a.name.localeCompare(b.name,'en'));
  if(!original){original=files;files=numeric()}
  const apply=order=>loadTimeline(order,threshold,original);
  $('orderBox').hidden=false;
  $('bySelection').onclick=()=>apply(original);
  $('byName').onclick=()=>apply(numeric());
  $('saveOrder').onclick=()=>downloadJSON('order.json',{format:'lootlint-order-1',names:files.map(f=>f.name)});
  $('restoreOrder').onchange=async e=>{
   const f=e.target.files[0];e.target.value='';
   if(!f)return;
   try{
    if(f.size>100000)throw Error();
    const doc=parseLootJSON(await f.text());
    const lookup=new Map(files.map(x=>[x.name,x]));
    if(doc?.format!=='lootlint-order-1'||!Array.isArray(doc.names)||doc.names.length!==files.length||
       new Set(doc.names).size!==files.length||doc.names.some(n=>!lookup.has(n)))throw Error();
    if(seq===timelineSequence)apply(doc.names.map(n=>lookup.get(n)));
   }catch{if(seq===timelineSequence)$('orderError').textContent=tr('Invalid order or filenames differ. Order unchanged.|Ошибка порядка или разные имена. Порядок сохранён.')}
  };
  files.forEach((f,i)=>{
   const li=make('li',f.name+' ');
   for(const delta of [-1,1]){
    const b=make('button',delta<0?'↑':'↓'),j=i+delta;
    b.setAttribute('aria-label',tr(delta<0?'Earlier|Раньше':'Later|Позже')+' '+f.name);
    b.disabled=j<0||j>=files.length;
    b.onclick=()=>{const a=files.slice();[a[i],a[j]]=[a[j],a[i]];apply(a)};
    li.append(b);
   }
   $('fileOrder').append(li);
  });
  const names=files.map(f=>f.name).join(' → ');
  status.textContent=names;
  $('stopHistory').hidden=false;
  const payload={threshold,files:await Promise.all(files.map(async f=>({name:f.name,text:await f.text()})))};
  if(seq!==timelineSequence)return;
  const finish=steps=>{
   if(seq!==timelineSequence)return;
   $('stopHistory').hidden=true;$('saveHistory').hidden=false;
   $('saveHistory').onclick=()=>downloadJSON('history.json',{threshold,steps});
   for(const step of steps){
    const d=make('details');
    const count=x=>x.rows.filter(y=>y.flagged).length;
    const structural=x=>x.added_tables.length+x.removed_tables.length;
    const hint=structural(step.adjacent)||structural(step.cumulative)?
     tr(' · Tables added or removed · | · Добавлено или удалено таблиц · ')+structural(step.adjacent)+' / '+structural(step.cumulative):'';
    d.append(make('summary',step.adjacent.to+tr(' · Flagged vs previous / first · | · От порога к прошлой / первой · ')+count(step.adjacent)+' / '+count(step.cumulative)+hint));
    for(const x of [step.adjacent,step.cumulative]){
     d.append(make('strong',x.from+' → '+x.to+' · '+x.rows.length));
     if(x.added_tables.length)d.append(make('p',tr('New tables · |Новые таблицы · ')+x.added_tables.join(', ')));
     if(x.removed_tables.length)d.append(make('p',tr('Removed tables · |Удалены таблицы · ')+x.removed_tables.join(', ')));
     if(x.currency_changed)d.append(make('p',tr('Different currencies · monetary comparison limited|Разные валюты · сравнение цен ограничено')));
     for(const row of x.rows.slice().sort((a,b)=>Number(b.flagged)-Number(a.flagged)).slice(0,40))
      d.append(make('div',[row.flagged?'●':'○',row.id,row.target_set!==undefined?tr('Target · |Группа · ')+row.target_set:row.item,row.metric,num(row.before),'→',num(row.after)].join(' ')));
     if(x.rows.length>40)d.append(make('p',tr('First 40 · full list in JSON|Первые 40 · все строки в JSON')));
    }
    $('historyRows').append(d);
   }
  };
  const fail=msg=>{if(seq===timelineSequence){status.textContent=msg;$('stopHistory').hidden=true}};
  const scripts=[...document.scripts].slice(0,9);
  if(scripts.every(s=>!s.src)&&typeof Worker!=='undefined'){
   const source=scripts.map(s=>s.textContent).join('\n;\n')+
    '\nonmessage=e=>{try{postMessage({steps:historyJob(e.data)})}catch(err){postMessage({error:err.message})}}';
   const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
   const fallback=()=>{
    if(seq!==timelineSequence)return;
    status.textContent=names+tr(' · Local fallback| · Расчёт в основном окне');
    try{finish(historyJob(payload))}catch(e){fail(e.message)}
   };
   try{timelineTask=new Worker(url)}catch(e){URL.revokeObjectURL(url);fallback();return}
   const worker=timelineTask;
   worker.sourceURL=url;
   const release=()=>{worker.terminate();URL.revokeObjectURL(url);if(timelineTask===worker)timelineTask=null};
   worker.onmessage=e=>{release();if(e.data.error)fail(e.data.error);else finish(e.data.steps)};
   worker.onerror=e=>{e.preventDefault();release();fallback()};
   worker.postMessage(payload);
  }else finish(historyJob(payload));
 }catch(e){if(seq===timelineSequence){status.textContent=e.message;$('stopHistory').hidden=true}}
}
