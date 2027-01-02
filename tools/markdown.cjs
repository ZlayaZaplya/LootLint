'use strict';
const escape=s=>String(s??'').replace(/[\r\n\u0000-\u001F]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\|/g,'&#124;').replace(/\[|\]|\*|_|\x60|~/g,m=>'&#'+m.charCodeAt(0)+';');
const fmt=(n,metric)=>n===null||n===undefined?'—':Number((metric==='probability'?100*n:n).toPrecision(7))+(metric==='probability'?'%':'');
function summary(r,status,reportName){
 const warnings=r.findings.filter(f=>f.level==='warning').length, errors=r.findings.filter(f=>f.level==='error').length;
 const counts=r.review.counts,economicFlags=counts.flagged_economy;
 const changes=r.changes.filter(x=>x.flagged).sort((a,b)=>(b.percent===null?Infinity:Math.abs(b.percent))-(a.percent===null?Infinity:Math.abs(a.percent)));
 const list=r.findings.filter(f=>!['SHIFT','ECONOMY_SHIFT'].includes(f.code)&&f.level!=='info').sort((a,b)=>(a.level==='error'?0:1)-(b.level==='error'?0:1)).slice(0,30);
 let s='# LootLint audit · '+status+'\n\n'+
   '- Tables checked: '+r.tables.length+'\n- Errors: '+errors+'\n- Warnings: '+warnings+'\n- Flagged changes: '+counts.flagged+' (tables '+changes.length+', economy '+economicFlags+')\n\n';
 s+='- Policy source · '+escape(r.policy_source)+'\n';
 s+='- Derived effect rows: '+counts.indirect_rows+'\n- Economic changes: '+r.economy_changes.length+'\n\n';
 const missing=(r.economy?.processes||[]).filter(row=>row.profit===null);
 if(missing.length){
   s+='## Unknown margins ('+missing.length+')\n\n';
   for(const row of missing.slice(0,20)){
     const gaps=[['input cost',row.unknown_inputs],['sale price',row.unknown_output_prices],['currency',row.unpriced_currencies]];
     s+='- '+escape(row.id)+' · '+gaps.filter(([,ids])=>ids?.length).map(([key,ids])=>key+' — '+escape(ids.join(', '))).join(' · ')+'\n';
   }
   if(missing.length>20)s+='- See JSON for remaining processes.\n';
   s+='\n';
 }
 if(r.coverage){s+="## Coverage (known / total)\n\n";for(const [metric,x] of Object.entries(r.coverage))if(x.total)s+="- "+metric+" · "+x.known+"/"+x.total+"\n";s+="\n";}
 for(const [i,part] of r.review.en.entries()){
   s+='## '+part.title+'\n\n';
   for(const line of part.lines)s+='- '+escape(line)+'\n';
   if(i===0)for(const x of r.review.weight_locations)s+='- '+x.version+' '+escape((x.file?x.file+':'+x.line+' ':'')+x.pointer)+'\n';
   if(part.hidden)s+='- '+part.hidden+' more rows in the JSON report.\n';
   s+='\n';
 }
 if(r.policies)s+='- Policy checks: '+(r.policies.passed?'passed':'review required')+' · '+r.policies.findings_count+' finding(s)\n\n';
 if(r.policies?.complete===false){
   s+='**Incomplete policy coverage.** The job status reflects configured blocking rules.\n';
   for(const g of r.policies.coverage_gaps.slice(0,20))s+='- '+escape(g.scope+' / '+g.target+' · '+g.reason)+'\n';
   s+='\n';
 }
 for(const [label,info] of [['Current',r.import_info],['Baseline',r.baseline_import_info]])if(Array.isArray(info?.notes))
   s+=info.notes.map(n=>'- **'+label+':** '+escape(n)).join('\n')+'\n\n';
 if(list.length){
   s+='## Structural and trade findings\n\n| Level | Code | Target | Detail |\n| --- | --- | --- | --- |\n';
   for(const f of list)s+='| '+escape(f.level)+' | '+escape(f.code)+' | '+escape(f.target)+' | '+escape(f.message??(f.sequence?f.sequence.map(x=>x.id).join(' → '):f.rule??''))+(f.recommendation?(f.message||f.sequence||f.rule?' · ':'')+escape(f.recommendation.en):'')+' |\n';
   s+='\n';
 }
 const blocked=new Set(r.findings.filter(f=>f.code==='POLICY_VIOLATION'&&f.metric==='probability').map(f=>f.target));
 const details=r.changes.filter(c=>c.metric==='probability'&&blocked.has(c.table+' / '+(c.item??c.target)));
 if(details.length){
   s+='## Probability changes linked to policy violations\n\n';
   for(const c of details.slice(0,30))s+='- '+escape(c.table+' / '+(c.item??c.target))+' · '+fmt(c.before,c.metric)+' → '+fmt(c.after,c.metric)+' ('+fmt(c.probability_effect.delta_percentage_points)+' pp)\n';
   s+='\n';
 }
 if(changes.length){
   s+='## Largest flagged changes\n\n| Table | Reward / target | Metric | Before | After | Change | Impact |\n| --- | --- | --- | ---: | ---: | ---: | --- |\n';
   for(const c of changes.slice(0,30))s+='| '+escape(c.table)+' | '+escape(c.item??c.target??'—')+' | '+escape(c.metric)+' | '+fmt(c.before,c.metric)+' | '+fmt(c.after,c.metric)+' | '+(c.percent===null?'from zero':fmt(c.percent)+'%')+' | '+escape(c.impact?.kind??'')+' |\n';
   if(changes.length>30)s+='\nShowing 30 of '+changes.length+' flagged changes.\n';
 }
 if(r.impact_groups.length){
  s+='\n## Indirect effects by cause\n\n| Cause | Affected rewards/tables | Example effect | Dependency evidence |\n| --- | ---: | --- | --- |\n';
  for(const g of r.impact_groups.slice(0,20)){
   const e=g.evidence, weights=e.before_total_weight!==undefined?' · total weight '+e.before_total_weight+' → '+e.after_total_weight:'';
   const siblings=e.changed_siblings?.map(x=>(x.item??x.table)+': '+x.before_weight+' → '+x.after_weight).join(', ')??'';
   const c=g.examples[0],example=[c.table,c.item??c.target,c.metric].filter(Boolean).join(' / ')+' · '+fmt(c.before,c.metric)+' → '+fmt(c.after,c.metric);
   s+='| '+escape(g.cause)+' | '+g.affected_count+' | '+escape(example)+' | '+escape(e.code+' · '+e.path.join(' → ')+weights+(siblings?' · '+siblings:''))+' |\n';
  }
 }
 if(r.economy_changes.length){
  s+='\n## Economic changes\n\n| Scope | Target | Metric | Before | After | Impact |\n| --- | --- | --- | ---: | ---: | --- |\n';
  for(const c of r.economy_changes.slice(0,30))s+='| '+escape(c.scope)+' | '+escape(c.target)+' | '+escape(c.metric)+' | '+fmt(c.before,c.metric)+' | '+fmt(c.after,c.metric)+' | '+escape(c.impact.kind)+' |\n';
 }
 if(r.economy.currencies.length){
  s+='\n## Currency flow (declared rates only)\n\n| Currency | Sources/day | Sinks/day | Known net/day | Complete |\n| --- | ---: | ---: | ---: | --- |\n';
  for(const c of r.economy.currencies.slice(0,20))s+='| '+escape(c.currency)+' | '+fmt(c.known_sources_per_day)+' | '+fmt(c.known_sinks_per_day)+' | '+fmt(c.known_net_per_day)+' | '+(c.complete?'yes':'no')+' |\n';
 }
 const omitted=[['causes',r.impact_groups.length-20],['economic changes',r.economy_changes.length-30],['currencies',r.economy.currencies.length-20],['probability details',details.length-30],['findings',r.findings.filter(f=>!['SHIFT','ECONOMY_SHIFT'].includes(f.code)&&f.level!=='info').length-30],['coverage gaps',(r.policies?.coverage_gaps.length??0)-20]];
 for(const [label,n] of omitted)if(n>0)s+='\nHidden '+label+': '+n+'.\n';
 return s+(reportName?'\nFull JSON report · '+escape(reportName):'\nRun the same command without --markdown for the full JSON report.')+'\n';
}
module.exports={summary,escape};
