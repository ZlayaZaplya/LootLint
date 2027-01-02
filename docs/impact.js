/* LootLint 0.5.0: conservative direct/indirect impact attribution. */
'use strict';
function explainLootChanges(current,baseline,changes,afterRows,beforeRows){
  const index=(rows)=>new Map((rows||[]).map(r=>[r.id,r]));
  const A=index(baseline.tables),B=index(current.tables),IA=index(baseline.items),IB=index(current.items);
  const ta=index(baseline.targets),tb=index(current.targets),ra=index(beforeRows),rb=index(afterRows);
  const edge=e=>JSON.stringify([e.item??null,e.table??null,e.weight??null,e.probability??null,e.count??1]);
  const sig=entries=>JSON.stringify(entries.map(edge).sort());
  const mode=t=>t?.mode??'distribution';
  function structure(t){return t?JSON.stringify([mode(t),sig(t.entries)]):null;}
  const modified=new Set([...new Set([...A.keys(),...B.keys()])].filter(id=>structure(A.get(id))!==structure(B.get(id))));
  const live=e=>e.probability!==0 && !(Array.isArray(e.count)&&e.count[1]===0);
  function closure(tables){
    const memo=new Map(),active=new Set();
    function visit(id){
      if(memo.has(id))return memo.get(id);
      if(active.has(id))return new Set(); // invalid tables are excluded from comparison
      const t=tables.get(id);if(!t)return new Set();
      active.add(id);const items=new Set();
      for(const e of t.entries)if(live(e)){
        if(e.item!==undefined)items.add(e.item);
        else for(const i of visit(e.table))items.add(i);
      }
      active.delete(id);memo.set(id,items);return items;
    }
    return visit;
  }
  const ca=closure(A),cb=closure(B);
  const contains=(set,members)=>members===null||members.some(i=>set.has(i));
  const relevant=(e,visit,members)=>live(e)&&(members===null||(e.item!==undefined?members.includes(e.item):contains(visit(e.table),members)));
  const sumWeights=rows=>rows.reduce((n,e)=>n+(e.weight??0),0);
  // Deterministic breadth-first paths. Report candidates, not an asserted unique cause.
  const pathMemo=new Map();
  function paths(root,members){
    const key=JSON.stringify([root,members]);if(pathMemo.has(key))return pathMemo.get(key);
    // Traverse each snapshot separately. A chain of edges from different
    // versions need not have existed in either of them.
    const paths=[],found=new Set();
    const queue=[{tables:A,visit:ca,seen:new Set([root]),path:[root]},
                 {tables:B,visit:cb,seen:new Set([root]),path:[root]}];
    for(let i=0;i<queue.length;i++){
      const {tables,visit,seen,path}=queue[i],id=path.at(-1);
      if(id!==root&&modified.has(id)&&!found.has(id)){
        found.add(id);paths.push(path);
        if(paths.length>12)break;
      }
      const next=new Set();
      for(const e of tables.get(id)?.entries||[]){
        if(e.table!==undefined&&relevant(e,visit,members))next.add(e.table);
      }
      for(const child of [...next].sort())if(!seen.has(child)){
        seen.add(child);queue.push({tables,visit,seen,path:[...path,child]});
      }
    }
    pathMemo.set(key,paths);return paths;
  }
  // Shared descendants contribute to many parents and metrics. The cache is
  // local to this pair of snapshots. Never reuse evidence across audits.
  const normalized=new Map();
  function normalization(a,b,members){
    if(members===null||!a||!b||mode(a)!=='distribution'||mode(b)!=='distribution')return null;
    if(!modified.has(a.id))return null;
    const key=JSON.stringify([a.id,members]);
    if(!normalized.has(key))normalized.set(key,calculateNormalization(a,b,members));
    return normalized.get(key);
  }
  function calculateNormalization(a,b,members){
    if(members===null||!a||!b||mode(a)!=='distribution'||mode(b)!=='distribution')return null;
    const aw=sumWeights(a.entries),bw=sumWeights(b.entries);
    const au=a.entries.filter(e=>!relevant(e,ca,members)),bu=b.entries.filter(e=>!relevant(e,cb,members));
    const at=sumWeights(au),bt=sumWeights(bu);
    if(aw===bw||at===bt)return null;
    const aggregate=entries=>{const m=new Map();for(const e of entries){const key=JSON.stringify(e.item!==undefined?['item',e.item]:['table',e.table]);m.set(key,(m.get(key)??0)+(e.weight??0));}return m;};
    const am=aggregate(au),bm=aggregate(bu),siblings=[];
    for(const key of new Set([...am.keys(),...bm.keys()])){
      const before=am.get(key)??0,after=bm.get(key)??0;
      if(before!==after){const [kind,id]=JSON.parse(key);siblings.push({[kind]:id,before_weight:before,after_weight:after});}
    }
    return {before_total_weight:aw,after_total_weight:bw,before_other_weight:at,after_other_weight:bt,changed_sibling_count:siblings.length,changed_siblings:siblings.slice(0,20)};
  }
  const side=[];
  for(const c of changes){
    const old=A.get(c.table),now=B.get(c.table);if(!old||!now)continue;
    const members=c.item!==undefined?[c.item]:c.target!==undefined?(tb.get(c.target)?.items||ta.get(c.target)?.items||[]):null;
    const reasons=[];let direct=false,indirect=false;
    const add=(code,path,data={},kind='indirect')=>{reasons.push({code,path,...data});if(kind==='direct')direct=true;else indirect=true;};
    const structural=c.metric!=='opening_cost';
    if(structural){
      const ae=old.entries,be=now.entries;
      if(members!==null){
        const leaves=(e)=>e.item!==undefined&&members.includes(e.item);
        if(sig(ae.filter(leaves))!==sig(be.filter(leaves)))add('DIRECT_REWARD_EDIT',[c.table],{},'direct');
        // Compare the same reference IDs on both sides, including lost descendants.
        const groups=entries=>entries.filter(e=>e.table!==undefined&&
          (contains(ca(e.table),members)||contains(cb(e.table),members)));
        if(sig(groups(ae))!==sig(groups(be)))add('GROUP_EDGE_EDIT',[c.table],{},'indirect');
        if(mode(old)!==mode(now))add('TABLE_MODE_EDIT',[c.table],{before:mode(old),after:mode(now)},'indirect');
        const n=normalization(old,now,members);
        if(n)add('WEIGHT_NORMALIZATION',[c.table],n);
      }else if(modified.has(c.table))add('DIRECT_TABLE_EDIT',[c.table],{},'direct');
      const candidates=paths(c.table,members);
      if(candidates.length>12)c.paths_truncated=true;
      for(const path of candidates.slice(0,12)){
        const id=path.at(-1),n=normalization(A.get(id),B.get(id),members);
        if(n)add('NESTED_WEIGHT_NORMALIZATION',path,n);
        else add('NESTED_TABLE_EDIT',path);
      }
      if(['expected_value','expected_resale','net'].includes(c.metric)){
        const priceKey=c.metric==='expected_value'?'price':'sell';
        const items=new Set([...(ra.get(c.table)?.rewards||[]),...(rb.get(c.table)?.rewards||[])].map(r=>r.item));
        for(const item of [...items].sort()){
          const a=IA.get(item)?.[priceKey],b=IB.get(item)?.[priceKey];
          if(a!==b)add('CATALOG_VALUE_EDIT',[c.table,item],{field:priceKey,before:a??null,after:b??null});
          if(reasons.length>=24)break;
        }
      }
    }
    if(['opening_cost','net'].includes(c.metric)&&(old.cost??null)!==(now.cost??null))add('OPENING_COST_EDIT',[c.table],{},'direct');
    c.impact={kind:direct?(indirect?'mixed':'direct'):(indirect?'indirect':'unattributed'),reasons};
    if(indirect)side.push(c);
  }
  return side;
}
function groupLootImpacts(side){
  const groups=new Map();
  for(const c of side)for(const r of c.impact.reasons){
    if(!['WEIGHT_NORMALIZATION','NESTED_WEIGHT_NORMALIZATION','NESTED_TABLE_EDIT','GROUP_EDGE_EDIT','CATALOG_VALUE_EDIT'].includes(r.code))continue;
    const cause=r.path.at(-1),code=r.code==='NESTED_WEIGHT_NORMALIZATION'?'WEIGHT_NORMALIZATION':r.code;
    const key=JSON.stringify([cause,code,r.before_total_weight??null,r.after_total_weight??null,r.field??null]);
    if(!groups.has(key))groups.set(key,{cause,code,evidence:r,affected_count:0,flagged_count:0,examples:[],_targets:new Set()});
    const g=groups.get(key),target=JSON.stringify([c.table,c.item??null,c.target??null]);
    if(!g._targets.has(target)){g._targets.add(target);g.affected_count++;}
    if(c.flagged)g.flagged_count++;
    if(g.examples.length<20)g.examples.push({table:c.table,item:c.item,target:c.target,metric:c.metric,before:c.before,after:c.after,percent:c.percent,kind:c.impact.kind});
  }
  return [...groups.values()].map(({_targets,...g})=>g).sort((a,b)=>b.affected_count-a.affected_count||a.cause.localeCompare(b.cause));
}
if(typeof module!=='undefined')module.exports={explainLootChanges,groupLootImpacts};
