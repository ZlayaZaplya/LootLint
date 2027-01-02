/* LootLint 1.1.0: explicit, auditable balance constraints. */
'use strict';
function evaluateLootPolicies(project,baseline,rows,beforeRows,economy,previousEconomy,findings,sideEffects,economicSideEffects){
  if(project.policies===undefined)return {findings:[],report:null};
  const p=project.policies,object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),valid=x=>typeof x==='string'&&x.length&&x.trim()===x;
  const finite=x=>Number.isFinite(x),nonneg=x=>finite(x)&&x>=0;
  const require=(ok,label)=>{if(!ok)throw Error('current · policies.'+label);};
  require(object(p),'expected object');
  const keys=['require_complete','severity','forbid','rules','max_indirect_probability_change_pp','max_indirect_relative_change_pct','max_indirect_changes'];
  for(const key of Object.keys(p))require(keys.includes(key),'unsupported field '+key);
  require(p.require_complete===undefined||typeof p.require_complete==='boolean','require_complete');
  const severity=p.severity??'error';
  require(['error','warning'].includes(severity),'severity');
  const result=[],issue=(code,target,message,details={},level=severity)=>result.push({level,code,target,message,...details});
  const codes=new Set(['CYCLE','MISSING_PRICE','MISSING_SELL','POSITIVE_RETURN','NO_DROP','TRADE_GAIN','REMOVED_TABLE','NEW_TABLE','SHIFT','PROCESS_TRADE_GAIN','EXTENDED_TRADE_GAIN','UNREACHABLE_ITEM','REACHABILITY_UNVERIFIABLE','UNKNOWN_FLOW_RATE','REPEATABLE_GAIN','CYCLE_SEARCH_TRUNCATED','ECONOMY_SHIFT','ACQUISITION_LOST','ACQUISITION_GAINED','ECONOMY_COMPARISON_UNVERIFIABLE']);
  const forbid=p.forbid===undefined?[]:p.forbid;
  require(Array.isArray(forbid)&&new Set(forbid).size===forbid.length&&forbid.every(x=>codes.has(x)),'forbid codes');
  for(const f of findings)if(forbid.includes(f.code))issue('POLICY_FORBIDDEN_FINDING',f.target,'Forbidden finding '+f.code,{finding_code:f.code});
  for(const key of ['max_indirect_probability_change_pp','max_indirect_relative_change_pct'])require(p[key]===undefined||nonneg(p[key]),key);
  require(p.max_indirect_changes===undefined||(Number.isSafeInteger(p.max_indirect_changes)&&p.max_indirect_changes>=0),'max_indirect_changes');
  const tableMetrics=['probability','expected_units','expected_value','expected_resale','opening_cost','net'];
  const metrics={table:tableMetrics,item:['acquisition_cost','reachable'],process:['input_cost','resale','profit'],currency:['net_per_day','sources_per_day','sinks_per_day']};
  const bounds=['min','max','max_delta_pct','max_delta_abs'];
  const ruleKeys=['id','scope','target','item','target_set','metric','severity',...bounds];
  const catalog=p=>new Set((p?.items||[]).map(i=>i.id));
  const currentItems=catalog(project),priorItems=catalog(baseline);
  const select=(rule,r,eco)=>{
    if(!r||!eco)return null;
    const knownItems=r===rows?currentItems:priorItems;
    if(rule.scope==='table'){
      const t=r.find(x=>x.id===rule.target);
      if(!t)return null;
      if(rule.item!==undefined){
        if(!knownItems.has(rule.item))return null;
        return t.rewards.find(x=>x.item===rule.item)?.[rule.metric]??0;
      }
      if(rule.target_set!==undefined)return t.targets?.find(x=>x.target===rule.target_set)?.[rule.metric]??null;
      return t[rule.metric]??null;
    }
    if(rule.scope==='item'){
      if(rule.metric==='reachable'){
        if(!eco.reachability||!knownItems.has(rule.target))return null;
        return eco.reachability.reachable.includes(rule.target)?1:0;
      }return eco.acquisition_costs.find(x=>x.item===rule.target)?.cost??null;
    }
    if(rule.scope==='process')return eco.processes.find(x=>x.id===rule.target)?.[rule.metric]??null;
    const c=eco.currencies.find(x=>x.currency===rule.target);if(!c||!c.complete)return null;
    return c['known_'+rule.metric]??null;
  };
  const rules=p.rules===undefined?[]:p.rules,ids=new Set(),evaluations=[];
  require(Array.isArray(rules),'rules');
  for(const [i,r] of rules.entries()){
    const k='rules['+i+']';
    require(object(r)&&valid(r.id)&&!ids.has(r.id),k+'.id');ids.add(r.id);
    for(const key of Object.keys(r))require(ruleKeys.includes(key),k+'.'+key+' unsupported');
    const scope=r.scope;
    require(Object.hasOwn(metrics,scope)&&metrics[scope].includes(r.metric)&&valid(r.target),k+'.scope/metric/target');
    const rowMetric=['probability','expected_units'].includes(r.metric);
    if(scope==='table'&&rowMetric)require((r.item===undefined&&valid(r.target_set))||(r.target_set===undefined&&valid(r.item)),k+' item or target_set required');
    else require(r.item===undefined&&r.target_set===undefined,k+' reward selector not applicable');
    const level=r.severity??severity;require(['error','warning'].includes(level),k+'.severity');
    require(bounds.some(b=>r[b]!==undefined),k+' at least one bound');
    for(const b of ['min','max'])require(r[b]===undefined||finite(r[b]),k+'.'+b);
    require(r.min===undefined||r.max===undefined||r.min<=r.max,k+' min > max');
    for(const b of ['max_delta_pct','max_delta_abs'])require(r[b]===undefined||nonneg(r[b]),k+'.'+b);
    const value=select(r,rows,economy),old=baseline?select(r,beforeRows,previousEconomy):null;
    const target=r.target+(r.item?' / '+r.item:r.target_set?' / '+r.target_set:'');
    const start=result.length;
    const fail=(message,detail={})=>issue('POLICY_VIOLATION',target,message,{rule:r.id,metric:r.metric,...detail},level);
    const unknown=message=>issue('POLICY_UNVERIFIABLE',target,message,{rule:r.id,metric:r.metric},level);
    if(value===null){unknown('Current metric unavailable; cannot evaluate constraint');}
    else {
      if(r.min!==undefined&&value<r.min-1e-10*Math.max(Math.abs(value),Math.abs(r.min)))fail('Below minimum',{actual:value,min:r.min});
      if(r.max!==undefined&&value>r.max+1e-10*Math.max(Math.abs(value),Math.abs(r.max)))fail('Above maximum',{actual:value,max:r.max});
      const deltaRequired=r.max_delta_pct!==undefined||r.max_delta_abs!==undefined;
      const incompatibleCurrency=baseline&&['expected_value','opening_cost','expected_resale','net','acquisition_cost','input_cost','resale','profit'].includes(r.metric)&&(baseline.economy?.base_currency??'coins')!==(project.economy?.base_currency??'coins');
      const membershipChanged=r.target_set!==undefined&&baseline&&JSON.stringify([...(baseline.targets||[]).find(t=>t.id===r.target_set)?.items||[]].sort())!==JSON.stringify([...(project.targets||[]).find(t=>t.id===r.target_set)?.items||[]].sort());
      if(deltaRequired&&(old===null||membershipChanged||incompatibleCurrency))unknown(incompatibleCurrency?'Base currency changed; comparable baseline unavailable':membershipChanged?'Target membership changed; comparable baseline unavailable':'Baseline metric unavailable; cannot evaluate change');
      else if(deltaRequired){
        const delta=Math.abs(value-old),pct=old===0?(delta===0?0:null):delta/Math.abs(old)*100;
        if(r.max_delta_abs!==undefined&&delta>r.max_delta_abs+1e-10*Math.max(delta,r.max_delta_abs))fail('Absolute change exceeds limit',{before:old,actual:value,delta,limit:r.max_delta_abs});
        if(r.max_delta_pct!==undefined&&(pct===null||pct>r.max_delta_pct+1e-10*Math.max(pct,r.max_delta_pct)))fail(pct===null?'Change from zero exceeds relative limit':'Relative change exceeds limit',{before:old,actual:value,percent:pct,limit:r.max_delta_pct});
      }
    }
    evaluations.push({id:r.id,target,metric:r.metric,value,baseline:old,result:result.length===start?'pass':result.slice(start).some(x=>x.code==='POLICY_UNVERIFIABLE')?'unverifiable':'fail'});
  }

  // A blocked rule and a gap in coverage are separate outcomes. Existing
  // builds remain non-blocking for new coverage notices unless opted in.
  const gaps=[];
  function gap(scope,target,reason){
    gaps.push({scope,target,reason});
    issue('POLICY_UNVERIFIABLE',target,reason,{scope,coverage_gap:true},
      p.require_complete?severity:'info');
  }
  if(project.economy_only)for(const code of forbid){
    if(['CYCLE','MISSING_PRICE','MISSING_SELL','POSITIVE_RETURN','NO_DROP','REMOVED_TABLE','NEW_TABLE','SHIFT'].includes(code))
      issue('POLICY_UNVERIFIABLE',code,'Loot table finding outside economy_only scope');
  }
  if(project.economy_only&&p.max_indirect_probability_change_pp!==undefined)
    issue('POLICY_UNVERIFIABLE','probability','Loot probabilities outside economy_only scope');
  if(forbid.includes('REPEATABLE_GAIN')){
    const search=economy.cycle_search;
    if(!search.performed)gap('cycle_search','economy','Cycle search disabled');
    else if(search.truncated)gap('cycle_search','economy','Cycle search stopped at its budget or witness cap');
  }
  if(baseline&&(p.max_indirect_relative_change_pct!==undefined||p.max_indirect_changes!==undefined)){
    const oldFlows=new Map(previousEconomy.currencies.map(x=>[x.currency,x]));
    const newFlows=new Map(economy.currencies.map(x=>[x.currency,x]));
    for(const id of new Set([...oldFlows.keys(),...newFlows.keys()])){
      if(!oldFlows.get(id)?.complete||!newFlows.get(id)?.complete)
        gap('currency',id,'Currency flow lacks a matching snapshot or a declared frequency');
    }
    if(economy.base_currency!==previousEconomy.base_currency)
      gap('money','base currency','Monetary units are not comparable');
    else {
      const oldTables=new Map(beforeRows.map(t=>[t.id,t]));
      for(const row of rows){
        const old=oldTables.get(row.id);
        if(!old)continue;
        for(const metric of ['expected_value','expected_resale','net']){
          if((row[metric]===null)!==(old[metric]===null))
            gap('table',row.id,'Comparison unavailable for '+metric);
        }
      }
    }
  }
  if(baseline&&(p.max_indirect_probability_change_pp!==undefined||p.max_indirect_changes!==undefined||p.max_indirect_relative_change_pct!==undefined)){
    const old=new Map((baseline.targets||[]).map(t=>[t.id,t.items]));
    const now=new Map((project.targets||[]).map(t=>[t.id,t.items]));
    for(const id of new Set([...old.keys(),...now.keys()])){
      if(JSON.stringify([...(old.get(id)||[])].sort())!==JSON.stringify([...(now.get(id)||[])].sort()))
        gap('target_set',id,'Target membership changed');
    }
  }
  const indirect=[...sideEffects,...economicSideEffects];
  const hasIndirectRules=['max_indirect_probability_change_pp','max_indirect_relative_change_pct','max_indirect_changes'].some(k=>p[k]!==undefined);
  if(hasIndirectRules&&!baseline)issue('POLICY_UNVERIFIABLE','indirect effects','Baseline required for indirect-change constraints');
  else if(hasIndirectRules){
    // If a root/descendant is broken, side effects are incomplete even if no
    // change rows were emitted; never silently pass a global constraint.
    if(findings.some(f=>f.code==='CYCLE'))issue('POLICY_UNVERIFIABLE','indirect effects','Cyclic table prevents complete comparison');
    if(p.max_indirect_changes!==undefined&&indirect.length>p.max_indirect_changes)
      issue('POLICY_VIOLATION','indirect effects','Too many derived change rows',{constraint:'max_indirect_changes',actual:indirect.length,limit:p.max_indirect_changes});
    for(const c of indirect){
      const target=c.table?c.table+(c.item?' / '+c.item:c.target?' / '+c.target:''):c.scope+' / '+c.target;
      if(c.metric==='probability'&&p.max_indirect_probability_change_pp!==undefined){
        const pp=100*Math.abs(c.after-c.before);
        if(pp>p.max_indirect_probability_change_pp+1e-10)issue('POLICY_VIOLATION',target,'Indirect probability change exceeds percentage-point limit',{constraint:'max_indirect_probability_change_pp',metric:c.metric,actual:pp,limit:p.max_indirect_probability_change_pp});
      }
      if(p.max_indirect_relative_change_pct!==undefined){
        if(c.before===null||c.after===null)issue('POLICY_UNVERIFIABLE',target,'Derived metric has missing before/after value',{metric:c.metric});
        else if(c.percent===null||Math.abs(c.percent)>p.max_indirect_relative_change_pct+1e-10)
          issue('POLICY_VIOLATION',target,'Indirect relative change exceeds limit',{constraint:'max_indirect_relative_change_pct',metric:c.metric,actual:c.percent,limit:p.max_indirect_relative_change_pct});
      }
    }
  }
  const incomplete=result.some(f=>f.code==='POLICY_UNVERIFIABLE');
  const violated=result.some(f=>f.code!=='POLICY_UNVERIFIABLE');
  const status=violated?'fail':incomplete?'unverifiable':'pass';
  return {findings:result,report:{rules:evaluations,findings_count:result.length,passed:status==='pass',
    severity,status,complete:!incomplete,coverage_gaps:gaps}};

}
if(typeof module!=='undefined')module.exports=evaluateLootPolicies;
