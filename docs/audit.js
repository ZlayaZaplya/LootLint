/* LootLint 0.4.0. Shared by the browser and the Node.js audit command. */
'use strict';
function auditEconomy(project, baseline = null, threshold = 20) {
  const valid = value => typeof value === 'string' && value.trim() === value && value.length > 0;
  const money = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  const larger = (a,b) => a > b && a-b > 1e-10 * Math.max(Math.abs(a),Math.abs(b));
  if (!money(threshold)) throw new Error('threshold (%)');
  const findings = [];
  function issue(level, code, target, details = {}) {
    findings.push({level, code, target, ...details});
  }

  function inspect(p, source) {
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
    const items=index(p.items,'items'), tables=index(p.tables,'tables');
    const recipes=index(p.recipes===undefined?[]:p.recipes,'recipes',true);
    for (const [id,item] of items) {
      for (const key of ['price','buy','sell']) {
        requireField(item[key]===undefined || money(item[key]),'items.'+id+'.'+key);
      }
    }
    for (const [id,t] of tables) {
      requireField(Array.isArray(t.entries) && t.entries.length,'tables.'+id+'.entries');
      requireField(t.cost===undefined || money(t.cost),'tables.'+id+'.cost');
      t.entries.forEach((e,i)=>{
        const key='tables.'+id+'.entries['+i+']';
        requireField(object(e) && ('item' in e)!==('table' in e),key+' (item / table)');
        requireField(money(e.weight) && e.weight>0,key+'.weight');
        if ('table' in e) {
          requireField(tables.has(e.table),key+'.table → '+String(e.table));
          requireField(e.count===undefined || e.count===1,key+'.count');
        } else {
          requireField(items.has(e.item),key+'.item → '+String(e.item));
          requireField(e.count===undefined || positive(e.count),key+'.count');
        }
      });
    }
    const roots=p.roots===undefined?[...tables.keys()]:p.roots;
    requireField(Array.isArray(roots) && roots.length && roots.every(id=>tables.has(id)),'roots');
    const memo=new Map(), stack=[], active=new Set(), broken=new Set();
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
      const sum=t.entries.reduce((n,e)=>n+e.weight,0);
      function add(item,prob,units) {
        const r=dist.get(item)||{item,probability:0,expected_units:0};
        requireField(prob>0 && Number.isFinite(units),'numeric range · '+id);
        r.probability+=prob;
        r.expected_units+=units;
        dist.set(item,r);
      }
      let complete=true;
      for (const e of t.entries) {
        const chance=e.weight/sum;
        if ('item' in e) add(e.item,chance,chance*(e.count??1));
        else {
          const child=visit(e.table);
          if (!child) complete=false;
          else for (const r of child.values()) add(r.item,chance*r.probability,chance*r.expected_units);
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
      if (!d) continue;
      const rewards=[...d.values()];
      const missing=rewards.filter(r=>items.get(r.item).price===undefined).map(r=>r.item);
      const value=missing.length?null:rewards.reduce((s,r)=>s+r.expected_units*items.get(r.item).price,0);
      const resale=rewards.some(r=>items.get(r.item).sell===undefined)?null:
        rewards.reduce((s,r)=>s+r.expected_units*items.get(r.item).sell,0);
      const net=t.cost===undefined || resale===null?null:resale-t.cost;
      rows.push({id,expected_value:value,opening_cost:t.cost??null,expected_resale:resale,net,rewards});
      if (source==='current') {
        if (missing.length) issue('info','MISSING_PRICE',id,{items:missing});
        if (t.cost!==undefined && resale===null) issue('info','MISSING_SELL',id);
        if (net!==null && larger(resale,t.cost)) issue('warning','POSITIVE_RETURN',id,{gain:net});
      }
    }
    if (source==='current' && roots.every(id=>memo.has(id))) {
      const available=new Set();
      for (const root of roots) for (const item of memo.get(root).keys()) available.add(item);
      for (const id of items.keys()) if (!available.has(id)) issue('info','NO_DROP',id);
    }

    // One recipe consumes a fixed bundle and creates one unit. Relax costs
    // using nonnegative fees; unknown acquisition costs never become free.
    const costs=new Map(), plans=new Map();
    for (const [id,item] of items) if (item.buy!==undefined) {
      costs.set(id,item.buy); plans.set(id,[{buy:id,count:1}]);
    }
    for (const [id,r] of recipes) {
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
    if (source==='current') for (const [id,cost] of costs) {
      const sell=items.get(id).sell;
      if (sell!==undefined && larger(sell,cost)) issue('warning','TRADE_GAIN',id,
        {cost,sell,gain:sell-cost,steps:plans.get(id)});
    }
    return {rows,broken,ids:new Set(tables.keys())};
  }

  const current=inspect(project,'current'), changes=[];
  if (baseline!==null) {
    const before=inspect(baseline,'baseline');
    const old=new Map(before.rows.map(r=>[r.id,r]));
    for (const id of before.ids) if (!current.ids.has(id)) issue('warning','REMOVED_TABLE',id);
    for (const row of current.rows) {
      if (!before.ids.has(row.id)) {issue('info','NEW_TABLE',row.id); continue}
      if (!old.has(row.id)) continue;
      const prev=old.get(row.id);
      function compare(metric,a,b,item) {
        if (a===null || b===null || !(larger(a,b)||larger(b,a))) return;
        const percent=a===0?null:(b-a)/Math.abs(a)*100;
        requireFinite(percent);
        const flagged=percent===null || Math.abs(percent)+1e-10>=threshold;
        changes.push({table:row.id,item,metric,before:a,after:b,percent,flagged});
        if (flagged) issue('warning','SHIFT',row.id,{item,metric,before:a,after:b,percent});
      }
      function requireFinite(n) {
        if (n!==null && !Number.isFinite(n)) throw new Error('numeric range · '+row.id);
      }
      for (const field of ['expected_value','opening_cost','net']) compare(field,prev[field],row[field]);
      const a=new Map(prev.rewards.map(r=>[r.item,r])),b=new Map(row.rewards.map(r=>[r.item,r]));
      for (const id of new Set([...a.keys(),...b.keys()])) {
        for(const metric of ['probability','expected_units'])
          compare(metric,a.get(id)?.[metric]??0,b.get(id)?.[metric]??0,id);
      }
    }
  }
  return {version:'0.4.0',threshold,findings,tables:current.rows,invalid_tables:[...current.broken],changes};
}
if (typeof module!=='undefined') module.exports=auditEconomy;
