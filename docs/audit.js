/* LootLint 1.1.0. Shared by the browser and the Node.js audit command. */
'use strict';
function auditEconomy(project, baseline = null, threshold = 20, policySource) {
  const valid = value => typeof value === 'string' && value.trim() === value && value.length > 0;
  const money = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  // Fixed quantities and bounded, inclusive uniform integer ranges.
  // A nested count repeats the selected child independently, after one gate.
  const quantity = n => positive(n) || (Array.isArray(n) && n.length===2 &&
    n.every(x=>Number.isSafeInteger(x)&&x>=0) && n[0]<=n[1] &&
    n[1]-n[0]<=10000);
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  const larger = (a,b) => a > b && a-b > 1e-10 * Math.max(Math.abs(a),Math.abs(b));
  if (!money(threshold)) throw new Error('threshold (%)');
  const findings = [], previous = [];
  function issue(level, code, target, details = {}) {
    findings.push({level, code, target, ...details});
  }

  function inspect(p, source) {
    function record(level,code,target,details={}){
      (source==='current'?findings:previous).push({level,code,target,...details});
    }
    function requireField(condition, path) {
      if (!condition) throw new Error(source + ' · ' + path);
    }
    function index(rows, name, optional=false) {
      requireField(Array.isArray(rows) && (optional || rows.length),name);
      const map = new Map();
      rows.forEach((row,i) => {
        requireField(object(row) && valid(row.id) && !map.has(row.id),name+'['+i+'].id');
        map.set(row.id,row);
      });
      return map;
    }
    requireField(object(p),'project');
    requireField(p.economy_only===undefined||typeof p.economy_only==='boolean','economy_only');
    const only=p.economy_only===true;
    if(only){
      requireField(object(p.economy),'economy required in economy_only');
      requireField(p.tables===undefined||Array.isArray(p.tables)&&!p.tables.length,'economy_only excludes loot tables');
      requireField(p.roots===undefined&&p.targets===undefined,'economy_only excludes roots and targets');
    }
    const items=index(p.items,'items',true), tables=index(only?[]:p.tables,'tables',only);
    const recipes=index(p.recipes===undefined?[]:p.recipes,'recipes',true);
    const targets=index(p.targets===undefined?[]:p.targets,'targets',true);
    const targetKeys=new Map(), byItem=new Map();
    for(const [id,t] of targets) {
      requireField(Array.isArray(t.items)&&t.items.length&&t.items.every(valid)&&new Set(t.items).size===t.items.length,'targets.'+id+'.items');
      const key=Symbol(id);targetKeys.set(id,key);
      for(const item of t.items) {
        if(!byItem.has(item))byItem.set(item,[]);
        byItem.get(item).push(key);
      }
    }
    for (const [id,item] of items) {
      for (const key of ['price','buy','sell']) {
        requireField(item[key]===undefined || money(item[key]),'items.'+id+'.'+key);
      }
    }
    for (const [id,t] of tables) {
      requireField(t.mode===undefined || ['distribution','collection'].includes(t.mode),'tables.'+id+'.mode');
      requireField(Array.isArray(t.entries) && (t.entries.length || t.mode!==undefined),'tables.'+id+'.entries');
      requireField(t.cost===undefined || money(t.cost),'tables.'+id+'.cost');
      t.entries.forEach((e,i)=>{
        const key='tables.'+id+'.entries['+i+']';
        requireField(object(e) && ('item' in e)!==('table' in e),key+' (item / table)');
        if(t.mode==='collection') {
          requireField(!('weight' in e) && money(e.probability) && e.probability<=1,key+'.probability (0..1)');
        } else {
          requireField(!('probability' in e) && money(e.weight) && e.weight>0,key+'.weight');
        }
        if ('table' in e) {
          requireField(tables.has(e.table),key+'.table → '+String(e.table));
        } else {
          requireField(items.has(e.item),key+'.item → '+String(e.item));
        }
        requireField(e.count===undefined || quantity(e.count),key+'.count');
      });
    }
    const roots=p.roots===undefined?[...tables.keys()]:p.roots;
    requireField(Array.isArray(roots) && (only||roots.length) && roots.every(id=>tables.has(id)),'roots');
    const memo=new Map(), stack=[], active=new Set(), broken=new Set();
    const rangeCache=new Map();
    let remainingTerms=25000000;
    function visit(id) {
      if (memo.has(id)) return memo.get(id);
      if (broken.has(id)) return null;
      if (active.has(id)) {
        const path=stack.slice(stack.indexOf(id)).concat(id);
        issue('error','CYCLE',id,{source,path});
        return null;
      }
      requireField(stack.length<256,'nesting > 256 · '+id);
      stack.push(id); active.add(id);
      const t=tables.get(id), dist=new Map();
      const collection=t.mode==='collection';
      const sum=collection?1:t.entries.reduce((n,e)=>n+e.weight,0);
      requireField(Number.isFinite(sum),'numeric range · '+id);
      function add(item,prob,units) {
        const r=dist.get(item)||{item,probability:0,expected_units:0};
        requireField(prob>0 && prob<=1 && Number.isFinite(units),'numeric range · '+id);
        // Distinct collection entries are independent; distributions are exclusive.
        r.probability=collection?r.probability+(1-r.probability)*prob:Math.min(1,r.probability+prob);
        r.expected_units+=units;
        requireField(Number.isFinite(r.expected_units),'numeric range · '+id);
        dist.set(item,r);
      }
      // Average the at-least-one probability over a uniform count, not the
      // probability at the average count. log1p/expm1 retain tiny chances.
      function repeated(p,lo,hi) {
        if(p===1) return lo===0?hi/(hi+1):1;
        if(lo===hi) return lo===1?p:-Math.expm1(lo*Math.log1p(-p));
        const wide=hi-lo>=16;
        const key=wide?p+'/'+lo+'/'+hi:null;
        if(wide&&rangeCache.has(key))return rangeCache.get(key);
        remainingTerms-=hi-lo+1;
        requireField(remainingTerms>=0,'count ranges exceed 25 million terms · '+id);
        const log=Math.log1p(-p);
        let total=0;
        for(let i=lo;i<=hi;i++)total+=-Math.expm1(i*log);
        const result=Math.min(1,total/(hi-lo+1));
        if(wide&&rangeCache.size<8192)rangeCache.set(key,result);
        return result;
      }
      let complete=true;
      for (const e of t.entries) {
        const chance=collection?e.probability:e.weight/sum;
        if(chance===0&&collection) continue;
        requireField(chance>0,'numeric range · '+id);
        const [lo,hi]=Array.isArray(e.count)?e.count:[e.count??1,e.count??1];
        if(hi===0) continue;
        const mean=lo/2+hi/2;
        if ('item' in e) {
          const prob=chance*repeated(1,lo,hi),units=chance*mean;
          add(e.item,prob,units);
          for(const key of byItem.get(e.item)||[]) add(key,prob,units);
        } else {
          const child=visit(e.table);
          if (!child) complete=false;
          else for (const [key,r] of child) add(key,chance*repeated(r.probability,lo,hi),chance*r.expected_units*mean);
        }
      }
      stack.pop(); active.delete(id);
      if (!complete) {broken.add(id);return null}
      memo.set(id,dist);
      return dist;
    }
    const rows=[];
    for (const [id,t] of tables) {
      const d=visit(id);
      if (!d || t.internal===true) continue;
      const rewards=[...d.entries()].filter(([key])=>typeof key==='string').map(([,row])=>row);
      const targetRows=[...targetKeys].map(([id,key])=>({target:id,probability:d.get(key)?.probability??0,expected_units:d.get(key)?.expected_units??0}));
      const missing=rewards.filter(r=>items.get(r.item).price===undefined).map(r=>r.item);
      function valuation(field){
        return rewards.reduce((sum,row)=>{
          const price=items.get(row.item)[field],value=row.expected_units*price;
          requireField(price===0||value>0,'numeric range · '+id+' · '+field);
          return sum+value;
        },0);
      }
      const value=missing.length?null:valuation('price');
      const resale=rewards.some(r=>items.get(r.item).sell===undefined)?null:
        valuation('sell');
      const net=t.cost===undefined || resale===null?null:resale-t.cost;
      requireField([value,resale,net].every(n=>n===null||Number.isFinite(n)), "numeric range · "+id);
      rows.push({id,expected_value:value,opening_cost:t.cost??null,expected_resale:resale,net,rewards,...(targets.size?{targets:targetRows}:{})});
      {
        if (missing.length) record('info','MISSING_PRICE',id,{items:missing});
        if (t.cost!==undefined && resale===null) record('info','MISSING_SELL',id);
        if (net!==null && larger(resale,t.cost)) record('warning','POSITIVE_RETURN',id,{gain:net});
      }
    }
    let drop_sources=null;
    if (roots.every(id=>memo.has(id))) {
      const available=new Set();
      for (const root of roots) for (const item of memo.get(root).keys()) if(typeof item==='string')available.add(item);
      drop_sources=[...available];
      if(!only)for (const id of items.keys()) if (!available.has(id)) record('info','NO_DROP',id);
    }

    // One recipe consumes a fixed bundle and creates one unit. Relax costs
    // using nonnegative fees; unknown acquisition costs never become free.
    const costs=new Map(), plans=new Map();
    for (const [id,item] of items) if (item.buy!==undefined) {
      costs.set(id,item.buy); plans.set(id,[{buy:id,count:1}]);
    }
    for (const [id,r] of recipes) {
      requireField(r.repeatable===undefined||r.repeatable===true,'recipes.'+id+'.repeatable · use economy.processes for one-off actions');
      for(const field of ['output_count','outputCount','count','quantity','outputs','probability','currency_delta','runs_per_day'])
        requireField(!(field in r),'recipes.'+id+'.'+field+' unsupported · expected one deterministic output');
      requireField(items.has(r.output) && object(r.inputs) && Object.keys(r.inputs).length,'recipes.'+id);
      requireField(r.fee===undefined || money(r.fee),'recipes.'+id+'.fee');
      for (const [item,count] of Object.entries(r.inputs))
        requireField(items.has(item) && positive(count),'recipes.'+id+'.inputs.'+item);
    }
    for (let pass=0;pass<recipes.size;pass++) {
      let changed=false;
      for (const [id,r] of recipes) {
        const inputs=Object.entries(r.inputs);
        if (!inputs.every(([key])=>costs.has(key))) continue;
        const cost=inputs.reduce((s,[key,n])=>s+n*costs.get(key),r.fee??0);
        requireField(Number.isFinite(cost),'recipes.'+id+'.cost');
        if (costs.has(r.output) && !larger(costs.get(r.output),cost)) continue;
        const steps=new Map();
        for (const [key,n] of inputs) for (const step of plans.get(key)) {
          const k=JSON.stringify([step.buy,step.recipe]);
          const count=(steps.get(k)?.count??0)+step.count*n;
          requireField(positive(count),'recipes.'+id+'.quantity');
          // Preserve first-use order so shared ingredients precede consumers.
          steps.set(k,{...step,count});
        }
        costs.set(r.output,cost);
        plans.set(r.output,[...steps.values(),{recipe:id,count:1}]);
        changed=true;
      }
      if (!changed) break;
    }
    for (const [id,cost] of costs) {
      const sell=items.get(id).sell;
      if (sell!==undefined && larger(sell,cost)) record('warning','TRADE_GAIN',id,
        {cost,sell,gain:sell-cost,steps:plans.get(id)});
    }
    return {rows,broken,ids:new Set([...tables].filter(([,t])=>t.internal!==true).map(([id])=>id)),targets,costs,plans,drop_sources};
  }

  const current=inspect(project,'current'), changes=[];
  let before=null;
  if (baseline!==null) {
    before=inspect(baseline,'baseline');
    if((project.economy_only===true)!==(baseline.economy_only===true))throw Error('Both snapshots must use the same economy_only mode');
    const old=new Map(before.rows.map(r=>[r.id,r]));
    for (const id of before.ids) if (!current.ids.has(id)) issue('warning','REMOVED_TABLE',id);
    for (const row of current.rows) {
      if (!before.ids.has(row.id)) {issue('info','NEW_TABLE',row.id); continue}
      if (!old.has(row.id)) continue;
      const prev=old.get(row.id);
      function compare(metric,a,b,item,target) {
        if (a===null || b===null || !(larger(a,b)||larger(b,a))) return;
        const percent=a===0?null:(b-a)/Math.abs(a)*100;
        requireFinite(percent);
        const flagged=percent===null || Math.abs(percent)+1e-10>=threshold;
        changes.push({table:row.id,...(target!==undefined?{target}:{item}),metric,before:a,after:b,percent,flagged});
        if (flagged) issue('warning','SHIFT',row.id,{...(target!==undefined?{target}:{item}),metric,before:a,after:b,percent});
      }
      function requireFinite(n) {
        if (n!==null && !Number.isFinite(n)) throw new Error('numeric range · '+row.id);
      }
      if((baseline.economy?.base_currency??'coins')===(project.economy?.base_currency??'coins'))for (const field of ['expected_value','opening_cost','expected_resale','net']) compare(field,prev[field],row[field]);
      const a=new Map(prev.rewards.map(r=>[r.item,r])),b=new Map(row.rewards.map(r=>[r.item,r]));
      for (const id of new Set([...a.keys(),...b.keys()])) {
        for(const metric of ['probability','expected_units'])
          compare(metric,a.get(id)?.[metric]??0,b.get(id)?.[metric]??0,id);
      }
      const prevTargets=new Map((prev.targets||[]).map(t=>[t.target,t]));
      for(const t of row.targets||[]) {
        const oldTarget=before.targets.get(t.target), newTarget=current.targets.get(t.target);
        if(!oldTarget||JSON.stringify([...oldTarget.items].sort())!==JSON.stringify([...newTarget.items].sort())) continue;
        for(const metric of ['probability','expected_units']) compare(metric,prevTargets.get(t.target)[metric],t[metric],undefined,t.target);
      }
    }
  }
  const impact=typeof module!=='undefined'?require('./impact.js'):{explainLootChanges,groupLootImpacts};
  for(const c of changes)if(c.metric==='probability')c.probability_effect={delta_percentage_points:(c.after-c.before)*100,mean_draws_before:c.before>0&&Number.isFinite(1/c.before)?1/c.before:null,mean_draws_after:c.after>0&&Number.isFinite(1/c.after)?1/c.after:null};
  const sideEffects=before?impact.explainLootChanges(project,baseline,changes,current.rows,before.rows):[];
  const impactGroups=impact.groupLootImpacts(sideEffects);
  const eco=typeof module!=='undefined'?require('./economy.js'):{analyzeEconomy,compareEconomies};
  const economic=eco.analyzeEconomy(project,current,'current');
  const previousEconomic=before?eco.analyzeEconomy(baseline,before,'baseline'):null;
  const economicDiff=previousEconomic?eco.compareEconomies(project,baseline,economic.report,previousEconomic.report,threshold):{changes:[],findings:[],side_effects:[]};
  const snapshot=findings.filter(f=>!['REMOVED_TABLE','NEW_TABLE','SHIFT'].includes(f.code)&&f.source!=='baseline').concat(economic.findings);
  if(before)previous.push(...previousEconomic.findings,...findings.filter(f=>f.source==='baseline'));
  findings.push(...economic.findings,...economicDiff.findings);
  const evaluate=typeof module!=='undefined'?require('./policies.js'):evaluateLootPolicies;
  const policy=evaluate(project,baseline,current.rows,before?.rows,economic.report,previousEconomic?.report,findings,sideEffects,economicDiff.side_effects);
  findings.push(...policy.findings);
  const recommendations=typeof module!=='undefined'?require('./recommendations.js'):addLootRecommendations;
  recommendations(findings,impactGroups,changes,economicDiff.changes);
  const report={version:'1.1.0',threshold,findings,tables:current.rows,invalid_tables:[...current.broken],changes,side_effects:sideEffects,impact_groups:impactGroups,economy:economic.report,economy_changes:economicDiff.changes,economy_side_effects:economicDiff.side_effects,policies:policy.report, ...(project.import_info?{import_info:project.import_info}:{}), ...(baseline?.import_info?{baseline_import_info:baseline.import_info}:{})};
  report.policy_source=policySource??(project.policies===undefined?'none':'project');
  if(project.economy_only)report.economy_only=true;
  const review=typeof module!=='undefined'?require('./review.js'):buildLootReview;
  report.review=review(report,project,baseline,snapshot,previous,before?.rows,previousEconomic?.report);
  if(before&&typeof document!=="undefined")Object.defineProperty(report,"baselineRows",{value:before.rows});
  report.coverage=lootCoverage(project,report);
  return report;
}
if (typeof module!=='undefined') module.exports=auditEconomy;

// Each denominator is local to its metric. Missing optional data is never a zero price.
function lootCoverage(project,report){
 const group=(rows,known)=>{
  const missing=rows.filter(x=>!known(x)).map(x=>x.id);
  return {known:rows.length-missing.length,total:rows.length,missing};
 };
 const tables=report.tables.concat(report.invalid_tables.map(id=>({id})));
 return {
  price:group(project.items,x=>x.price!=null),sell:group(project.items,x=>x.sell!=null),
  buy:group(project.items,x=>x.buy!=null),expected_value:group(tables,x=>x.expected_value!=null),
  profit:group(report.economy?.processes||[],x=>x.profit!=null),
  flow:group((report.economy?.currencies||[]).map(x=>({...x,id:x.currency})),x=>x.complete)
 };
}
