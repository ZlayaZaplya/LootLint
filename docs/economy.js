/* LootLint 1.1.0: deterministic, auditable economic-flow model. */
'use strict';
function analyzeEconomy(project,core,source='current'){
  const findings=[],issue=(level,code,target,details={})=>{findings.push({level,code,target,...details});};
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const valid=x=>typeof x==='string'&&x.length>0&&x.trim()===x;
  const amount=x=>Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER;
  const positive=x=>Number.isSafeInteger(x)&&x>0;
  const require=(ok,label)=>{if(!ok)throw Error(source+' · economy.'+label);};
  const enabled=project.economy!==undefined,spec=enabled?project.economy:{};
  require(object(spec),'expected object');
  const allowed=['base_currency','initial_items','processes','check_reachability','max_cycle_steps','max_cycle_checks','recipe_rates'];
  for(const key of Object.keys(spec))require(allowed.includes(key),'unsupported field '+key);
  const base=spec.base_currency===undefined?'coins':spec.base_currency;
  require(valid(base),'base_currency');
  require(spec.check_reachability===undefined||typeof spec.check_reachability==='boolean','check_reachability');
  const maxSteps=spec.max_cycle_steps??4,maxChecks=spec.max_cycle_checks??50000;
  require(Number.isInteger(maxSteps)&&maxSteps>=1&&maxSteps<=6,'max_cycle_steps (1..6)');
  require(Number.isInteger(maxChecks)&&maxChecks>=1&&maxChecks<=200000,'max_cycle_checks (1..200000)');
  const items=new Map(project.items.map(x=>[x.id,x]));
  const recipeRates=spec.recipe_rates===undefined?{}:spec.recipe_rates,recipeIds=new Set((project.recipes||[]).map(r=>r.id));
  require(object(recipeRates),'recipe_rates');
  for(const [id,n] of Object.entries(recipeRates))require(recipeIds.has(id)&&amount(n)&&n>=0,'recipe_rates.'+id);
  const get=(o,k)=>own(o,k)?o[k]:0;
  const recipeRows=(project.recipes||[]).map(r=>({id:r.id,kind:'recipe',inputs:r.inputs,outputs:Object.fromEntries([[r.output,1]]),currency:Object.fromEntries([[base,-(r.fee??0)]]),repeatable:true,rate:own(recipeRates,r.id)?recipeRates[r.id]:undefined}));
  const processes=[], ids=new Set();
  const inputs=spec.processes===undefined?[]:spec.processes;
  require(Array.isArray(inputs),'processes');
  function bundle(raw,p){
    require(object(raw),p);
    for(const [item,n] of Object.entries(raw))require(items.has(item)&&positive(n),p+'.'+item);
    return raw;
  }
  for(const [i,p] of inputs.entries()){
    const k='processes['+i+']';
    require(object(p)&&valid(p.id)&&!ids.has(p.id),k+'.id');ids.add(p.id);
    for(const field of Object.keys(p))require(['id','inputs','outputs','currency_delta','runs_per_day','repeatable'].includes(field),k+'.'+field+' unsupported');
    const ins=bundle(p.inputs===undefined?{}:p.inputs,k+'.inputs'),outs=bundle(p.outputs===undefined?{}:p.outputs,k+'.outputs'),currency=p.currency_delta===undefined?{}:p.currency_delta;
    require(object(currency),k+'.currency_delta');
    for(const [id,n] of Object.entries(currency))require(valid(id)&&amount(n),k+'.currency_delta.'+id);
    require(Object.keys(ins).length||Object.keys(outs).length||Object.values(currency).some(n=>n!==0),k+' empty process');
    require(p.runs_per_day===undefined||(amount(p.runs_per_day)&&p.runs_per_day>=0),k+'.runs_per_day');
    require(p.repeatable===undefined||typeof p.repeatable==='boolean',k+'.repeatable');
    processes.push({id:p.id,kind:'process',inputs:ins,outputs:outs,currency,rate:p.runs_per_day,repeatable:p.repeatable??true});
  }
  const initial=spec.initial_items===undefined?[]:spec.initial_items;
  require(Array.isArray(initial)&&new Set(initial).size===initial.length&&initial.every(id=>items.has(id)),'initial_items');
  const costs=new Map(core.costs),plans=new Map(core.plans);
  // Extend exact single-unit deterministic acquisition paths to processes.
  // Never allocate co-product costs or turn scarce/one-off sources into free purchases.
  const paths=[...recipeRows,...processes].filter(p=>p.repeatable&&Object.keys(p.inputs).length&&Object.keys(p.outputs).length===1&&Object.values(p.outputs)[0]===1&&get(p.currency,base)<=0&&Object.entries(p.currency).every(([id,n])=>id===base||n===0));
  for(let pass=0;pass<paths.length;pass++){
    let changed=false;
    for(const p of paths){
      const target=Object.keys(p.outputs)[0],ins=Object.entries(p.inputs);
      if(!ins.every(([id])=>costs.has(id)))continue;
      const cost=ins.reduce((n,[id,c])=>n+costs.get(id)*c,-get(p.currency,base));
      require(Number.isFinite(cost),'acquisition '+target+' numeric range');
      if(costs.has(target)&&!(cost<costs.get(target)-1e-10*Math.max(Math.abs(cost),Math.abs(costs.get(target)))))continue;
      const steps=new Map();
      for(const [id,n] of ins)for(const step of plans.get(id)){
        const key=JSON.stringify([step.buy,step.recipe,step.process]);
        const count=(steps.get(key)?.count??0)+step.count*n;require(positive(count),'acquisition '+target+' quantity range');
        steps.set(key,{...step,count});
      }
      costs.set(target,cost);plans.set(target,[...steps.values(),{[p.kind]:p.id,count:1}]);changed=true;
    }
    if(!changed)break;
  }
  const costRows=[...costs].map(([item,cost])=>({item,cost,steps:plans.get(item)}));
  for(const [id,cost] of costs)if((!core.costs.has(id)||cost<core.costs.get(id))&&items.get(id).sell!==undefined&&items.get(id).sell>cost+1e-10*Math.max(Math.abs(cost),Math.abs(items.get(id).sell)))
    issue('warning','EXTENDED_TRADE_GAIN',id,{cost,sell:items.get(id).sell,gain:items.get(id).sell-cost,steps:plans.get(id)});
  const processRows=[];
  for(const p of processes){
    const unknownInputs=Object.keys(p.inputs).filter(id=>!costs.has(id));
    const unknownOutputs=Object.keys(p.outputs).filter(id=>items.get(id).sell===undefined);
    const otherCurrencies=Object.entries(p.currency).filter(([id,n])=>id!==base&&n!==0).map(([id])=>id);
    const inputCost=unknownInputs.length?null:Object.entries(p.inputs).reduce((n,[id,c])=>n+costs.get(id)*c,0);
    const resale=unknownOutputs.length?null:Object.entries(p.outputs).reduce((n,[id,c])=>n+items.get(id).sell*c,0);
    const profit=inputCost===null||resale===null||otherCurrencies.length?null:resale-inputCost+get(p.currency,base);
    for(const n of [inputCost,resale,profit])require(n===null||Number.isFinite(n),'processes.'+p.id+' numeric range');
    const row={id:p.id,input_cost:inputCost,resale,base_currency_delta:get(p.currency,base),profit,repeatable:p.repeatable,unknown_inputs:unknownInputs,unknown_output_prices:unknownOutputs,unpriced_currencies:otherCurrencies};
    processRows.push(row);
    if(p.repeatable&&Object.keys(p.inputs).length&&profit!==null&&profit>1e-10*Math.max(Math.abs(get(p.currency,base)),Math.abs(inputCost),Math.abs(resale)))issue('warning','PROCESS_TRADE_GAIN',p.id,{profit,input_cost:inputCost,resale,currency:base});
  }

  // Structural reachability, deliberately not a stock/time feasibility proof.
  let reachability=null;
  if(enabled&&spec.check_reachability!==false){
    if(core.drop_sources===null)issue('info','REACHABILITY_UNVERIFIABLE','roots',{reason:'invalid root table'});
    else {
      const known=new Set([...core.drop_sources,...initial,...[...items].filter(([,x])=>x.buy!==undefined).map(([id])=>id)]);
      const why=new Map([...known].map(id=>[id,'root drop, purchase or explicit initial source']));
      for(let changed=true;changed;){
        changed=false;
        for(const p of [...recipeRows,...processes])if(Object.keys(p.inputs).every(id=>known.has(id))){
          for(const id of Object.keys(p.outputs))if(!known.has(id)){known.add(id);why.set(id,p.kind+':'+p.id);changed=true;}
        }
      }
      const unavailable=[...items.keys()].filter(id=>!known.has(id));
      reachability={reachable:[...known].sort(),unreachable:unavailable.sort(),sources:Object.fromEntries(why)};
      for(const id of unavailable)issue('warning','UNREACHABLE_ITEM',id,{scope:'modeled roots, purchases, initial sources and deterministic processes; resource quantities and time not proven'});
    }
  }

  // Flow projection uses only user-declared frequencies. Unknown rates are not zero.
  const flow=new Map();
  for(const p of (enabled?[...recipeRows,...processes]:processes))for(const [id,delta] of Object.entries(p.currency)){
    if(delta===0)continue;
    if(!flow.has(id))flow.set(id,{currency:id,known_sources_per_day:0,known_sinks_per_day:0,unknown_rate_processes:[]});
    const r=flow.get(id);
    if(p.rate===undefined){r.unknown_rate_processes.push(p.kind+':'+p.id);continue;}
    const v=p.rate*delta;require(Number.isFinite(v)&&(p.rate===0||v!==0),'processes.'+p.id+' currency flow numeric range');
    if(v>0)r.known_sources_per_day+=v;else r.known_sinks_per_day-=v;
  }
  const currencies=[...flow.values()].map(r=>{
    const net=r.known_sources_per_day-r.known_sinks_per_day;
    require(Number.isFinite(net)&&Number.isFinite(r.known_sources_per_day)&&Number.isFinite(r.known_sinks_per_day),'currency totals');
    for(const id of r.unknown_rate_processes)issue('info','UNKNOWN_FLOW_RATE',id,{currency:r.currency});
    return {...r,known_net_per_day:net,complete:r.unknown_rate_processes.length===0};
  });
  // Prove repeatable positive cycles, with a concrete sequence and starting seed.
  // Search is deliberately bounded; absence of a witness is NOT proof of balance.
  function resources(p){
    const ins=new Map(Object.entries(p.inputs).map(([k,v])=>['item:'+k,v]));
    const out=new Map(Object.entries(p.outputs).map(([k,v])=>['item:'+k,v]));
    for(const [k,v] of Object.entries(p.currency))if(v<0)ins.set('currency:'+k,-v);else if(v>0)out.set('currency:'+k,v);
    return {p,key:p.kind+':'+p.id,ins,out};
  }
  const ops=[...recipeRows,...processes].filter(p=>p.repeatable).map(resources).filter(x=>x.ins.size&&x.out.size);
  const consumers=new Map();
  for(const op of ops)for(const k of op.ins.keys()){if(!consumers.has(k))consumers.set(k,[]);consumers.get(k).push(op);}
  const successors=new Map();
  // Materialize neighbors only for expanded states. The queue can only grow,
  // so no later expansion will need a longer prefix than the first one.
  function nextActions(op,room){
    if(successors.has(op))return successors.get(op);
    const next=new Set();
    collect:for(const k of op.out.keys())for(const x of consumers.get(k)||[]){
      next.add(x);
      if(next.size>room)break collect; // one extra preserves truncation evidence
    }
    const rows=[...next];
    successors.set(op,rows);
    return rows;
  }
  const witnesses=[],signatures=new Set(),proven=[];let checked=0,truncated=false;
  const bag=seq=>{const m=new Map();for(const op of seq)m.set(op.key,(m.get(op.key)??0)+1);return m;};
  const covered=seq=>{if(!proven.length)return false;const counts=bag(seq);return proven.some(p=>[...p].every(([k,n])=>(counts.get(k)??0)>=n));};
  // Scale the canonical decimal representation of each parsed amount once.
  // Integer arithmetic prevents rounding from manufacturing a profit or hiding a deficit.
  const places=new Map();
  for(const op of ops)for(const amounts of [op.ins,op.out])for(const [k,n] of amounts){
    const [digits,exp='0']=String(n).split('e');
    const decimals=(digits.split('.')[1]||'').length-Number(exp);
    places.set(k,Math.max(places.get(k)||0,decimals));
    amounts.set(k,{units:BigInt(digits.replace('.','')),decimals});
  }
  const limits=new Map();
  for(const [k,d] of places)limits.set(k,BigInt(Number.MAX_SAFE_INTEGER)*10n**BigInt(d));
  for(const op of ops)for(const amounts of [op.ins,op.out])for(const [k,n] of amounts)
    amounts.set(k,n.units*10n**BigInt(places.get(k)-n.decimals));
  const display=(k,v)=>Number(String(v)+'e-'+places.get(k));
  function proof(seq){
    const balance=new Map(),seed=new Map();
    const set=(k,v)=>{require(v<=limits.get(k)&&v>=-limits.get(k),'cycle numeric range');balance.set(k,v);};
    for(const op of seq){
      for(const [k,n] of op.ins){
        const v=(balance.get(k)??0n)-n;set(k,v);
        if(-v>(seed.get(k)??0n))seed.set(k,-v);
      }
      for(const [k,n] of op.out)set(k,(balance.get(k)??0n)+n);
    }
    let positive=false;
    for(const v of balance.values()){
      if(v<0n)return;
      if(v>0n)positive=true;
    }
    if(!positive)return;
    const key=JSON.stringify(seq.map(x=>x.key).sort());
    if(signatures.has(key))return;
    signatures.add(key);proven.push(bag(seq));
    if(witnesses.length>=25){truncated=true;return;}
    const split=m=>({items:Object.fromEntries([...m].filter(([k,v])=>k.startsWith('item:')&&v>0).map(([k,v])=>[k.slice(5),display(k,v)])),currencies:Object.fromEntries([...m].filter(([k,v])=>k.startsWith('currency:')&&v>0).map(([k,v])=>[k.slice(9),display(k,v)]))});
    const startingSeed=split(seed);
    const stock=new Map(seed);
    const balances_after_steps=seq.map(op=>{
      for(const [k,n] of op.ins)stock.set(k,stock.get(k)-n);
      for(const [k,n] of op.out)stock.set(k,(stock.get(k)??0n)+n);
      return split(stock);
    });
    const w={balances_after_steps,sequence:seq.map(x=>({kind:x.p.kind,id:x.p.id})),starting_seed:startingSeed,net_gain:split(balance),
       seed_items_reachable:reachability?Object.keys(startingSeed.items).every(id=>reachability.reachable.includes(id)):null,
       seed_currency_assumed:Object.keys(startingSeed.currencies).length>0};
    witnesses.push(w);
    issue('warning','REPEATABLE_GAIN',seq[0].p.id,w);
  }
  // Breadth-first: suppress repetitions/supersets of already-proven witnesses.
  // Bound both checked states and pending states, not just output count.
  if(enabled){
    const queue=ops.slice(0,maxChecks).map(op=>[op]);
    if(ops.length>maxChecks)truncated=true;
    for(let i=0;i<queue.length;i++){
      const seq=queue[i];if(covered(seq))continue;
      if(checked>=maxChecks||witnesses.length>=25){truncated=true;break;}
      const count=proven.length;
      checked++;proof(seq);
      if(proven.length!==count||seq.length>=maxSteps)continue;
      for(const next of nextActions(seq.at(-1),maxChecks-queue.length)){
        if(queue.length>=maxChecks){truncated=true;break;}
        queue.push([...seq,next]);
      }
    }
  }
  if(truncated)issue('info','CYCLE_SEARCH_TRUNCATED','economy',{checked,max_steps:maxSteps,max_checks:maxChecks});
  return {findings,report:{enabled,base_currency:base,acquisition_costs:costRows,processes:processRows,currencies,reachability,repeatable_gains:witnesses,cycle_search:{performed:enabled,checked,max_steps:maxSteps,max_checks:maxChecks,truncated,scope:'connected sequences, not exhaustive; assumes repeatable actions and stated starting seed, no time or stock limits'}}};
}

function compareEconomies(project,baseline,now,before,threshold){
  const changes=[],findings=[];
  const oldItems=new Map(baseline.items.map(x=>[x.id,x])),newItems=new Map(project.items.map(x=>[x.id,x]));
  const oldProc=new Map((baseline.economy?.processes||[]).map(x=>[x.id,x])),newProc=new Map((project.economy?.processes||[]).map(x=>[x.id,x]));
  const oldRec=new Map((baseline.recipes||[]).map(x=>[x.id,x])),newRec=new Map((project.recipes||[]).map(x=>[x.id,x]));
  // Stable recursive comparison, including nested bundles, order-independent object keys.
  function canon(x){if(Array.isArray(x))return x.map(canon);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]));return x;}
  const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
  const costDefinition=p=>p&&({inputs:p.inputs??{},outputs:p.outputs??{},currency_delta:p.currency_delta??{},repeatable:p.repeatable??true});
  const stepMap=(rows,key)=>new Map(rows.map(r=>[r[key],r]));
  function add(scope,target,metric,a,b,reasons,kind){
    if(a===b||typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=1e-10*Math.max(Math.abs(a),Math.abs(b)))return;
    const percent=a===null||b===null||a===0?null:(b-a)/Math.abs(a)*100;
    if(percent!==null&&!Number.isFinite(percent))throw Error('economy comparison numeric range');
    const unavailable=a===null||b===null;
    const flagged=!unavailable&&(percent===null||Math.abs(percent)+1e-10>=threshold);
    const c={scope,target,metric,before:a,after:b,percent,flagged,impact:{kind,reasons}};
    if(unavailable)c.comparable=false;
    changes.push(c);if(flagged)findings.push({level:'warning',code:'ECONOMY_SHIFT',target,scope,metric,before:a,after:b,percent});
  }
  const ac=stepMap(before.acquisition_costs,'item'),bc=stepMap(now.acquisition_costs,'item');
  const sameCurrency=now.base_currency===before.base_currency;
  if(!sameCurrency)findings.push({level:'warning',code:'ECONOMY_COMPARISON_UNVERIFIABLE',target:'base currency',before:before.base_currency,after:now.base_currency});
  if(sameCurrency)for(const id of new Set([...ac.keys(),...bc.keys()])){
    const a=ac.get(id),b=bc.get(id),reasons=[];
    const direct=oldItems.get(id)?.buy!==newItems.get(id)?.buy&&[...(a?.steps||[]),...(b?.steps||[])].some(s=>s.buy===id);
    if(direct)reasons.push({code:'DIRECT_BUY_EDIT',path:[id]});
    for(const s of [...(a?.steps||[]),...(b?.steps||[])]){
      if(s.buy&&s.buy!==id&&oldItems.get(s.buy)?.buy!==newItems.get(s.buy)?.buy)reasons.push({code:'UPSTREAM_BUY_EDIT',path:[id,s.buy]});
      if(s.recipe&&!equal(oldRec.get(s.recipe),newRec.get(s.recipe)))reasons.push({code:'UPSTREAM_RECIPE_EDIT',path:[id,s.recipe]});
      if(s.process&&!equal(costDefinition(oldProc.get(s.process)),costDefinition(newProc.get(s.process))))reasons.push({code:'UPSTREAM_PROCESS_EDIT',path:[id,s.process]});
    }
    const indirect=reasons.some(r=>r.code.startsWith('UPSTREAM'));
    add('item',id,'acquisition_cost',a?.cost??null,b?.cost??null,reasons,direct?(indirect?'mixed':'direct'):(indirect?'indirect':'unattributed'));
  }
  const ap=stepMap(before.processes,'id'),bp=stepMap(now.processes,'id');
  if(sameCurrency)for(const id of [...bp.keys()].filter(k=>ap.has(k))){
    const a=ap.get(id),b=bp.get(id),prev=oldProc.get(id),next=newProc.get(id);
    const inputsChanged=!equal(prev.inputs??{},next.inputs??{}),outputsChanged=!equal(prev.outputs??{},next.outputs??{});
    const currenciesChanged=!equal(prev.currency_delta??{},next.currency_delta??{});
    const inputReasons=[],outputReasons=[];
    const upstream=new Set([...Object.keys(prev.inputs||{}),...Object.keys(next.inputs||{})]);
    for(const item of upstream)if(ac.get(item)?.cost!==bc.get(item)?.cost){
      inputReasons.push({code:'UPSTREAM_ACQUISITION_COST',path:[id,item]});
      const trace=[...new Set((bc.get(item)?.steps||ac.get(item)?.steps||[]).map(s=>s.buy??s.recipe??s.process))];
      if(trace.length)inputReasons.push({code:'UPSTREAM_COST_PATH',path:[id,item,...trace]});
    }
    const outputs=new Set([...Object.keys(prev.outputs||{}),...Object.keys(next.outputs||{})]);
    for(const item of outputs)if(oldItems.get(item)?.sell!==newItems.get(item)?.sell)outputReasons.push({code:'UPSTREAM_SELL_EDIT',path:[id,item]});
    for(const metric of ['input_cost','resale','profit']){
      const direct=metric==='input_cost'?inputsChanged:metric==='resale'?outputsChanged:inputsChanged||outputsChanged||currenciesChanged;
      const reasons=metric==='input_cost'?[...inputReasons]:metric==='resale'?[...outputReasons]:[...inputReasons,...outputReasons];
      const indirect=reasons.length>0;
      if(direct)reasons.unshift({code:'DIRECT_PROCESS_EDIT',path:[id]});
      const kind=direct?(indirect?'mixed':'direct'):(indirect?'indirect':'unattributed');
      const previousLength=changes.length;
      add('process',id,metric,a[metric],b[metric],reasons,kind);
      if(metric==='profit'&&changes.length>previousLength){
        const ambiguous=row=>row.profit!==null&&row.profit!==0&&Math.abs(row.profit)<=
          8*Number.EPSILON*Math.max(Math.abs(row.input_cost),Math.abs(row.resale),Math.abs(row.base_currency_delta));
        if(ambiguous(a)||ambiguous(b))changes.at(-1).uncertain_sign=true;
      }
    }
  }
  const af=stepMap(before.currencies,'currency'),bf=stepMap(now.currencies,'currency');
  for(const id of [...bf.keys()].filter(k=>af.has(k))){
    const a=af.get(id),b=bf.get(id);
    if(a.complete&&b.complete){
      const reasons=[];
      for(const key of new Set([...oldProc.keys(),...newProc.keys()])){
        const prev=oldProc.get(key),next=newProc.get(key);
        if((prev?.currency_delta?.[id]??0)!==(next?.currency_delta?.[id]??0)||((prev?.currency_delta?.[id]||next?.currency_delta?.[id])&&prev?.runs_per_day!==next?.runs_per_day))reasons.push({code:'MODELED_FLOW_EDIT',path:[id,key]});
      }
      if(id===now.base_currency&&sameCurrency){
        for(const key of new Set([...oldRec.keys(),...newRec.keys()])){
          const prev=oldRec.get(key),next=newRec.get(key);
          if((prev?.fee??0)!==(next?.fee??0)||((prev?.fee||next?.fee)&&baseline.economy?.recipe_rates?.[key]!==project.economy?.recipe_rates?.[key]))reasons.push({code:'MODELED_FLOW_EDIT',path:[id,key]});
        }
      }
      for(const metric of ['sources_per_day','sinks_per_day','net_per_day'])add('currency',id,metric,a['known_'+metric],b['known_'+metric],reasons,reasons.length?'indirect':'unattributed');
    }
  }
  if(now.reachability&&before.reachability){
    const old=new Set(before.reachability.reachable),cur=new Set(now.reachability.reachable);
    // Direct blockers for ALL current candidate production paths. No inference
    // about stock levels or the availability of sources outside this model.
    const blocked=new Map();
    for(const [kind,rows] of [['recipe',newRec],['process',newProc]]){
      for(const [action,p] of rows){
        const missing=Object.keys(p.inputs||{}).filter(item=>!cur.has(item));
        if(!missing.length)continue;
        for(const out of kind==='recipe'?[p.output]:Object.keys(p.outputs||{})){
          if(!old.has(out)||cur.has(out))continue;
          if(!blocked.has(out))blocked.set(out,[]);
          for(const item of missing)blocked.get(out).push({kind,action,item,required:p.inputs[item]});
        }
      }
    }
    // A new catalog entry has no comparable prior reachability state.
    const start=new Set(project.economy?.initial_items||[]);
    for(const id of cur)if(!old.has(id)&&oldItems.has(id)){
      const source=now.reachability.sources[id]??null;
      const direct=newItems.get(id)?.buy!==undefined||start.has(id);
      const reason={code:'ACQUISITION_PATH_GAINED',path:[id],source};
      changes.push({scope:'item',target:id,metric:'reachable',before:0,after:1,percent:null,flagged:true,
        impact:{kind:direct?'direct':'indirect',reasons:[reason]}});
      findings.push({level:'info',code:'ACQUISITION_GAINED',target:id,current_source:source});
    }
    for(const id of old)if(!cur.has(id)&&newItems.has(id)){
      const direct=!equal(oldItems.get(id),newItems.get(id));
      const c={scope:'item',target:id,metric:'reachable',before:1,after:0,percent:-100,flagged:true,impact:{kind:direct?'mixed':'indirect',reasons:[{code:'ACQUISITION_PATH_LOST',path:[id],previous_source:before.reachability.sources[id]??null}]}};
      const blockers=blocked.get(id)||[];
      for(const b of blockers)c.impact.reasons.push({code:'UNAVAILABLE_INPUT',path:[id,b.action,b.item],kind:b.kind,required:b.required});
      changes.push(c);findings.push({level:'warning',code:'ACQUISITION_LOST',target:id,previous_source:before.reachability.sources[id]??null,...(blockers.length?{blockers}:{})});
    }
  }
  return {changes,findings,side_effects:changes.filter(c=>['indirect','mixed'].includes(c.impact.kind))};
}
if(typeof module!=='undefined')module.exports={analyzeEconomy,compareEconomies};
