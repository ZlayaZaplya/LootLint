/* Shared 1.1.0 review. Presentation is derived after all blocking decisions. */
'use strict';
function buildLootReview(r,project,baseline,snapshot,previous,priorTables,priorEconomy){
  const key=JSON.stringify, table=r.changes, economy=r.economy_changes;
  const objects=new Set(),derived=new Set();
  for(const rows of [table,economy])for(const c of rows){
    const id=key(c.table!==undefined?['table',c.table,c.item??null,c.target??null]:[c.scope,c.target]);
    objects.add(id);
    if(c.impact?.kind==='indirect'||c.impact?.kind==='mixed')derived.add(id);
  }
  const violations=r.findings.filter(f=>['POLICY_VIOLATION','POLICY_FORBIDDEN_FINDING'].includes(f.code));
  const gaps=r.findings.filter(f=>['POLICY_UNVERIFIABLE','CYCLE_SEARCH_TRUNCATED','UNKNOWN_FLOW_RATE','REACHABILITY_UNVERIFIABLE','ECONOMY_COMPARISON_UNVERIFIABLE','CYCLE'].includes(f.code));
  const ruleKey=f=>key(f.rule?['rule',f.rule]:f.finding_code?['forbid',f.finding_code]:['global',f.constraint]);
  const flags=rows=>rows.filter(c=>c.flagged).length;
  const counts={metric_rows:table.length+economy.length,objects:objects.size,
    indirect_rows:r.side_effects.length+r.economy_side_effects.length,indirect_objects:derived.size,flagged_tables:flags(table),
    flagged_economy:flags(economy),violations:violations.length,violated_rules:new Set(violations.map(ruleKey)).size,
    unverifiable:r.findings.filter(f=>f.code==='POLICY_UNVERIFIABLE').length};
  counts.flagged=counts.flagged_tables+counts.flagged_economy;

  // Compare observations, never edit the findings or exempt existing errors.
  const history=baseline?{introduced:[],persistent:[],resolved:[],uncertain:[]}:null;
  if(history){
    const id=f=>key([f.code,f.target,f.currency,f.sequence?.map(s=>[s.kind,s.id]).sort()]);
    const index=rows=>new Map(rows.map(f=>[id(f),{code:f.code,target:f.target,...(f.currency?{currency:f.currency}:{})}]));
    const now=index(snapshot),old=index(previous);
    function uncertain(rows,p,tables,eco){
      const byID=rows=>new Map(rows.map(x=>[x.id,x]));
      const catalog=byID(p.items),pools=byID(tables),processes=byID(eco.processes);
      const costs=new Set(eco.acquisition_costs.map(x=>x.item));
      const currencyChange=r.economy.base_currency!==priorEconomy.base_currency;
      function missing(f){
        if(f.code==='POSITIVE_RETURN')return pools.has(f.target)&&(currencyChange||pools.get(f.target).net==null);
        if(f.code==='PROCESS_TRADE_GAIN')return processes.has(f.target)&&(currencyChange||processes.get(f.target).profit==null);
        if(f.code==='TRADE_GAIN'||f.code==='EXTENDED_TRADE_GAIN')
          return catalog.has(f.target)&&(currencyChange||catalog.get(f.target).sell==null||!costs.has(f.target));
        return false;
      }
      const codes=new Set(rows.map(f=>f.code));
      return f=>missing(f)||codes.has('CYCLE')||f.code==='REPEATABLE_GAIN'&&(!p.economy||codes.has('CYCLE_SEARCH_TRUNCATED'))||
        f.code==='UNREACHABLE_ITEM'&&(!p.economy||p.economy.check_reachability===false||codes.has('REACHABILITY_UNVERIFIABLE'));
    }
    const oldGap=uncertain(previous,baseline,priorTables,priorEconomy),newGap=uncertain(snapshot,project,r.tables,r.economy);
    for(const [k,f] of now)history[old.has(k)?'persistent':oldGap(f)?'uncertain':'introduced'].push(f);
    for(const [k,f] of old)if(!now.has(k))history[newGap(f)?'uncertain':'resolved'].push(f);
    // Only absolute bounds can be checked on a single earlier snapshot.
    for(const [i,row] of (r.policies?.rules||[]).entries()){
      const rule=project.policies.rules[i];
      for(const bound of ['min','max']){
        const b=rule[bound];if(b===undefined)continue;
        const fails=v=>(bound==='min'?b-v:v-b)>1e-10*Math.max(Math.abs(v),Math.abs(b));
        const a=row.baseline===null?null:fails(row.baseline),z=row.value===null?null:fails(row.value);
        if(!a&&!z)continue;
        const sameUnits=!['expected_value','expected_resale','opening_cost','net','acquisition_cost','input_cost','resale','profit'].includes(row.metric)||
          (baseline.economy?.base_currency??'coins')===r.economy.base_currency;
        const members=p=>key([...(p.targets||[]).find(t=>t.id===rule.target_set)?.items||[]].sort());
        const known=sameUnits&&(!rule.target_set||members(project)===members(baseline))&&a!==null&&z!==null;
        history[!known?'uncertain':a&&z?'persistent':a?'resolved':'introduced'].push({code:'POLICY_VIOLATION',target:row.target,rule:row.id,bound});
      }
    }
  }
  const pp='max_indirect_probability_change_pp';
  const limit=project.policies?.[pp];
  const order=(a,b)=>Math.abs(b.percent??0)-Math.abs(a.percent??0);
  const priority=c=>Number(c.metric==='probability'&&c.impact.reasons.some(e=>e.code==='NESTED_WEIGHT_NORMALIZATION'))*4+
    Number(c.metric==='probability'&&limit!==undefined&&Math.abs(c.probability_effect.delta_percentage_points)>limit+1e-10)*8+
    Number(c.metric==='probability')*2+Number(!c.flagged);
  // Select one lead in a single pass. Rank secondary rows once for both languages.
  let lead,score=-1;
  for(const c of r.side_effects){
    const n=priority(c);
    if(n>score||(n===score&&order(c,lead)<0)){lead=c;score=n;}
  }
  const other=r.side_effects.filter(c=>c.percent===null&&c!==lead);
  const ranked=r.side_effects.filter(c=>c.percent!==null&&c!==lead).sort(order);
  const econRanked=[...economy].sort(order);
  const source=lead?.impact.reasons.find(e=>e.changed_siblings?.length)??lead?.impact.reasons[0];
  const pointers=[];
  if(source?.changed_siblings?.length){
    for(const [version,p] of [['baseline',baseline],['current',project]]){
      const i=p.tables.findIndex(t=>t.id===source.path.at(-1));
      if(i<0)continue;
      const sibling=source.changed_siblings[0];
      p.tables[i].entries.forEach((entry,j)=>{
        if(entry.item===sibling.item&&entry.table===sibling.table){
          const pointer='/tables/'+i+'/entries/'+j+'/weight';
          pointers.push({version,pointer,...p[Symbol.for('lootlint.locations')]?.get(pointer)});
        }
      });
    }
  }
  const isUnchanged=lead&&key(project.tables.find(x=>x.id===lead.table))===key(baseline.tables.find(x=>x.id===lead.table));
  const review={counts,history,lead_index:lead?table.indexOf(lead):null,weight_locations:pointers};
  // Rank changes in viability independently of relative percentages. Keep
  // incomplete valuations and floating point noise out of the sign test.
  const marginChanges=[],blocked=r.findings.filter(f=>f.code==='ACQUISITION_LOST'&&f.blockers?.length);
  const sign=v=>v===0?'even':v<0?'negative':'positive';
  for(const [index,c] of economy.entries()){
    if(c.metric!=='profit'||c.before===null||c.after===null||sign(c.before)===sign(c.after))continue;
    if(c.uncertain_sign)continue;
    marginChanges.push({index,target:c.target,from:sign(c.before),to:sign(c.after),before:c.before,after:c.after});
  }
  if(marginChanges.length||r.economy_only)review.margin_transitions=marginChanges;
  const unknown=r.economy.processes.filter(p=>p.profit===null);
  function render(ru){
    const t=(en,local)=>ru?local:en;
    const num=(x,precise=false)=>x==null?'—':String(precise?x:Number(x.toPrecision(7))).replace('.',ru?',':'.');
    const unit=t(' pp',' п. п.');
    const fmt=(n,m,exact=false)=>n==null?'—':m==='probability'?num(n*100,exact)+'%':num(n,exact);
    const signed=n=>(n>0?'+':'')+num(n);
    const name=c=>[c.table??c.scope,c.item??c.target].filter(x=>x!=null).join(' / ');
    function change(c){
      const p=c.probability_effect;
      if(c.metric==='reachable'&&c.after===1)return c.target+t(' · unreachable → reachable in model',' · недоступен → доступен в модели');
      if(c.metric==='reachable')return c.target+t(' · reachable → unreachable in model',' · доступен → недоступен в модели');
      const exact=fmt(c.before,c.metric)===fmt(c.after,c.metric)&&c.before!==c.after;
      return name(c)+' · '+(p?t('chance of at least one','шанс хотя бы одного выпадения'):c.metric==='expected_units'?t('expected units','ожидаемое количество'):metricName(c.metric))+
        ' '+fmt(c.before,c.metric,exact)+' → '+fmt(c.after,c.metric,exact)+(p?' ('+signed(p.delta_percentage_points)+unit+')':'')+
        (c.percent===null?t(' · relative change unavailable',' · относительное изменение недоступно'):' · '+signed(c.percent)+'%');
    }
    const out=[];
    const metricName=m=>ru?({probability:'вероятность',profit:'прибыль',input_cost:'затраты',acquisition_cost:'стоимость получения',expected_value:'ожидаемая стоимость',expected_resale:'ожидаемая выручка',net:'чистая выручка',net_per_day:'баланс в день',expected_units:'ожидаемое количество',resale:'выручка',reachable:'доступность',opening_cost:'цена открытия',sources_per_day:'доход в день',sinks_per_day:'расход в день'}[m]??m):m;
    function section(title,rows,max,format=x=>x){
      if(rows.length)out.push({title,lines:rows.slice(0,max).map(format),hidden:Math.max(0,rows.length-max)});
    }
    if(lead){
      const e=source,s=e?.changed_siblings?.[0],parts=[];
      if(e)parts.push(e.path.join(' → '));
      if(!s&&e)parts.push(e.code);
      if(s)parts.push((s.item??s.table)+t(' weight ',' вес ')+num(s.before_weight)+' → '+num(s.after_weight)+
        t(', total weight ', ', общий вес ')+num(e.before_total_weight)+' → '+num(e.after_total_weight));
      parts.push((isUnchanged?t('unchanged table ','таблица без правок '):'')+change(lead));
      const d=lead.probability_effect?.delta_percentage_points;
      if(limit!==undefined&&Math.abs(d)>limit+1e-10)parts.push(t('limit exceeded ','превышен лимит ')+num(limit)+unit);
      if(!lead.flagged)parts.push(t('below report threshold ','ниже порога отчёта ')+num(r.threshold)+'%');
      if(lead.paths_truncated||e?.changed_sibling_count>1||lead.impact.reasons.length>1)
        parts.push(t('one possible contributor','одна из возможных причин'));
      section(t('Change to review','Что проверить'),[parts.join(' · ')],1);
    }
    const state={negative:t('loss','убыток'),positive:t('positive margin','положительная маржа'),even:t('break-even','безубыточность')};
    section(t('Margin transitions','Переходы через точку безубыточности'),marginChanges,6,c=>
      c.target+' · '+state[c.from]+' → '+state[c.to]+' · '+num(c.before)+' → '+num(c.after)+' '+r.economy.base_currency);
    section(t('Margin sign uncertain near zero','Знак маржи около нуля не определён'),economy.filter(c=>c.uncertain_sign),4,c=>c.target);
    section(t('Blocked acquisition paths','Почему путь недоступен'),blocked,5,f=>{
      const b=f.blockers[0];
      return f.target+' → '+b.action+' → '+b.item+' × '+b.required+t(' · no modeled source',' · в модели нет источника')+
        (f.blockers.length>1?t(' · additional blockers ',' · других препятствий ')+(f.blockers.length-1):'');
    });
    if(r.economy_only)section(t('Unknown margins','Маржа неизвестна'),unknown,4,p=>p.id+' · '+
      [p.unknown_inputs.length?t('input costs ','цены входов ')+p.unknown_inputs.join(', '):'',
       p.unknown_output_prices.length?t('sale prices ','цены продажи ')+p.unknown_output_prices.join(', '):'',
       p.unpriced_currencies.length?t('currencies ','валюты ')+p.unpriced_currencies.join(', '):''].filter(Boolean).join(' · '));
    const summary=t('Metric rows ','Строк метрик ')+counts.metric_rows+t(' · affected objects ',' · затронуто объектов ')+counts.objects+
      t(' · indirect or mixed ',' · косвенных или смешанных ')+counts.indirect_rows+
      t(' · flagged (tables + economy) ',' · отмечено (таблицы + экономика) ')+counts.flagged_tables+' + '+counts.flagged_economy+
      t(' · violated rules ',' · нарушено правил ')+counts.violated_rules+t(' · violations ',' · нарушений ')+counts.violations;
    const status=!r.policies?t('No policies configured','Правила не заданы'):
      r.policies.status==='fail'?t('Policy violations detected','Есть нарушения правил'):
      r.policies.status==='unverifiable'?t('Policies could not be verified','Правила проверены не полностью'):t('Policy checks passed','Правила соблюдены');
    section(r.economy_only?t('Economy only · no loot tables','Только экономика · без таблиц выпадений'):t('Scope','Объём проверки'),[status+(r.policies?.status==='fail'&&!r.policies.complete?t(' · incomplete',' · проверка неполная'):''),summary],2);
    function violation(f){
      const label=f.constraint===pp?t('absolute shift','сдвиг по модулю'):f.constraint==='max_indirect_changes'?t('indirect changes','косвенные изменения'):t('relative shift','относительный сдвиг');
      const prefix=f.target+' · '+(f.rule??f.finding_code??label);
      if(f.finding_code)return prefix+t(' · forbidden finding',' · запрещённое событие');
      const m=f.metric,rel=Object.hasOwn(f,'percent')||f.constraint==='max_indirect_relative_change_pct';
      const rule=f.rule?project.policies.rules.find(x=>x.id===f.rule):null;
      const suffix=rule?.scope==='currency'?' '+rule.target+t('/day','/день'):
        ['expected_value','expected_resale','opening_cost','net','acquisition_cost','input_cost','resale','profit'].includes(m)?' '+r.economy.base_currency:'';
      const number=(n,exact=false)=>f.constraint===pp?num(n,exact)+unit:rel?num(n,exact)+'%':m==='probability'&&f.delta!==undefined?num(100*n,exact)+unit:fmt(n,m,exact)+suffix;
      const v=Object.hasOwn(f,'percent')?f.percent:f.delta??f.actual;
      const bound=f.min??f.max??f.limit;
      const fact=f.min!==undefined||f.max!==undefined?v:Math.abs(v);
      const exact=v!==null&&number(fact)===number(bound);
      const value=v===null?t('undefined from zero','не определено от нуля'):number(fact,exact);
      return prefix+' · '+(metricName(m)??t('rows','строк'))+' · '+value+(v===null?t(' · limit ',' · лимит '):f.min!==undefined?' < ':' > ')+number(bound,exact);
    }
    section(t('Policy violations','Нарушения правил'),violations,6,violation);
    const gapReason={
      cycle_search:t('Cycle search disabled or interrupted','Поиск циклов отключён или прерван'),
      currency:t('Missing rate or matching currency','Нет частоты или сопоставимой валюты'),
      table:t('Table metric unavailable in one snapshot','Метрика таблицы недоступна в одном из снимков'),
      target_set:t('Target membership changed','Изменился состав набора целей'),
      money:t('Different base currencies','Разные базовые валюты')
    };
    section(t('Incomplete checks','Неполные проверки'),gaps,5,f=>f.target+' · '+(f.rule??f.scope??f.code)+' · '+
      (gapReason[f.scope]??(ru?f.recommendation?.ru:f.message??f.recommendation?.en)??t('Data unavailable','Недостаточно данных')));
    if(history){
      const labels={introduced:t('New','Новые'),persistent:t('Still present','Сохранились'),resolved:t('No longer observed','Больше не наблюдаются'),uncertain:t('Uncertain','Сравнение неполное')};
      section(t('Snapshot findings','Замечания по снимкам'),Object.entries(history).filter(([,v])=>v.length),4,
        ([k,v])=>labels[k]+' ('+v.length+') · '+v.slice(0,2).map(f=>(f.rule??f.code)+' / '+f.target).join(', ')+(v.length>2?t(' · omitted ',' · скрыто ')+(v.length-2):''));
    }
    section(t('Indirect changes without a relative percentage','Косвенные изменения без относительного процента'),other,2,change);
    section(t('Largest indirect changes by relative magnitude','Крупнейшие косвенные изменения по модулю в %'),ranked,3,change);
    section(t('Economic impact','Последствия для экономики'),econRanked,4,c=>[change(c),c.impact.reasons[0]?.path?.slice(1).join(' → ')].filter(Boolean).join(' · '));
    return out;
  }
  review.en=render(false);review.ru=render(true);
  return review;
}
if(typeof module!=='undefined')module.exports=buildLootReview;
