/* LootLint 1.1.0: explanatory next steps; never apply balancing changes automatically. */
'use strict';
function addLootRecommendations(findings,groups,changes,econChanges){
 const bilingual=(en,ru)=>({en,ru});
 const rec={
  CYCLE:bilingual('Break the recursive table reference or model the intended termination explicitly. No probabilities were inferred for the broken path.','Устраните рекурсивную ссылку или явно опишите условие остановки. Шансы для повреждённой цепочки не оценены.'),
  MISSING_PRICE:bilingual('Provide unit prices for all reachable rewards before evaluating expected value.','Укажите стоимость всех возможных наград, прежде чем оценивать среднюю стоимость.'),
  MISSING_SELL:bilingual('Provide resale prices or leave profit unevaluated.','Укажите цены продажи или оставьте прибыль неизвестной.'),
  NO_DROP:bilingual('Check whether this item should drop from the selected roots; purchases and crafting may be separate sources.','Проверьте, должно ли это выпадать из выбранных корней. Покупка и крафт могут быть отдельными источниками.'),
  UNREACHABLE_ITEM:bilingual('Check the intended acquisition route, add the missing modeled source or remove an obsolete catalog entry.','Проверьте путь получения, добавьте недостающий источник в модель или удалите устаревшую запись.'),
  ACQUISITION_GAINED:bilingual('Check the newly available source against intended progression.','Сверьте открывшийся путь с планом прогрессии.'),
  ACQUISITION_LOST:bilingual('Trace the previous route and restore it if the item is supposed to remain obtainable.','Проверьте прежний путь получения и восстановите его, если предмет должен оставаться доступным.'),
  REACHABILITY_UNVERIFIABLE:bilingual('Resolve invalid root references before drawing a conclusion about availability.','Исправьте корневые ссылки, прежде чем оценивать доступность.'),
  TRADE_GAIN:bilingual('Review the listed purchase/craft/sale chain, including fees, stock limits and price assumptions.','Проверьте цепочку покупки, крафта и продажи, комиссии, лимиты и цены.'),
  EXTENDED_TRADE_GAIN:bilingual('Inspect the new cheapest acquisition path and resale price; check whether repeatable margin is intended.','Проверьте новый самый дешёвый путь получения и цену продажи. Убедитесь, что повторяемая прибыль задумана.'),
  PROCESS_TRADE_GAIN:bilingual('Review all input costs, co-product sales and currency deltas together; include real-world game limits before treating margin as an exploit.','Проверьте стоимость ресурсов, продажу всех продуктов и валютный баланс. Учтите игровые ограничения прежде, чем считать маржу эксплойтом.'),
  POSITIVE_RETURN:bilingual('Compare expected resale with opening cost and verify that the average positive return is intentional.','Сопоставьте ожидаемую выручку и цену открытия; проверьте, задуман ли положительный результат.'),
  REPEATABLE_GAIN:bilingual('Replay the exact sequence using its starting seed. If the gain is unintended, change output quantities, consume a non-recoverable resource or enforce a real game limit.','Повторите указанную цепочку со стартовым запасом. Если прирост не задуман, измените выход, добавьте невозвратный ресурс или реальный игровой лимит.'),
  CYCLE_SEARCH_TRUNCATED:bilingual('Increase the bounded search budget or focus on a smaller group of processes. No full proof of absence is provided.','Увеличьте лимит поиска или проверьте меньшую группу процессов. Отсутствие других циклов не доказано.'),
  UNKNOWN_FLOW_RATE:bilingual('Specify the process frequency or keep this currency-flow projection incomplete.','Укажите частоту процесса или оставьте расчёт валютного потока неполным.'),
  REMOVED_TABLE:bilingual('Check references and confirm this table was intentionally removed.','Проверьте ссылки и подтвердите, что таблица удалена намеренно.'),
  NEW_TABLE:bilingual('Review the new table and include it in any intended policy constraints.','Проверьте новую таблицу и добавьте необходимые ограничения баланса.'),
  SHIFT:bilingual('Compare direct edits with attached dependency evidence before approving the balance change.','Сопоставьте прямые правки с цепочками влияния перед принятием изменения.'),
  ECONOMY_SHIFT:bilingual('Review upstream input costs, outputs and the assumptions used for both snapshots.','Проверьте стоимость ресурсов, результаты процессов и исходные допущения обеих версий.'),
  ECONOMY_COMPARISON_UNVERIFIABLE:bilingual('Use the same currency unit in both snapshots or provide a separately documented conversion.','Используйте одинаковую валютную единицу или явно преобразуйте значения.'),
  POLICY_FORBIDDEN_FINDING:bilingual('Resolve the forbidden finding or revise the rule if this behavior is intentional.','Исправьте запрещённое замечание или измените правило, если поведение задумано.'),
  POLICY_VIOLATION:bilingual('Adjust the underlying data to satisfy the declared bound, or explicitly approve a new limit.','Измените данные до заданного порога или явно согласуйте новый лимит.'),
  POLICY_UNVERIFIABLE:bilingual('Provide missing snapshot, price, rate, target or valid dependency before trusting a passing result.','Добавьте недостающие данные: снимок, цену, частоту, цель или корректную зависимость.')
 };
 for(const f of findings)if(rec[f.code])f.recommendation=rec[f.code];
 for(const g of groups){
   if(g.code==='WEIGHT_NORMALIZATION')g.recommendation=bilingual('Review changed sibling weights and all listed parent rewards. If unchanged rewards must retain their odds, redesign weights or separate the changed reward into an explicit independent gate.','Проверьте изменённые соседние веса и награды всех зависимых таблиц. Если их шансы должны сохраниться, пересчитайте веса или выделите изменённую награду в независимый бросок.');
   else g.recommendation=bilingual('Inspect the shown dependency paths. Confirm whether each derived change is intended; keep any approved limits in a policy file.','Проверьте указанные зависимости, подтвердите допустимые побочные эффекты и зафиксируйте лимиты в правилах.');
 }
 for(const c of [...changes,...econChanges])if(c.impact?.kind==='indirect'||c.impact?.kind==='mixed')c.recommendation=bilingual('Review the dependency evidence and compare the affected value with its intended balance bound.','Проверьте цепочку причин и сравните изменившееся значение с допустимым порогом.');
}
if(typeof module!=='undefined')module.exports=addLootRecommendations;
