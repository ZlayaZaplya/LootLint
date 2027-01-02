'use strict';
// Exercise the actual browser entry-point code with a minimal DOM. No browser
// installed in CI is required; this checks handlers, not visual layout.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('docs/audit.html','utf8');
function app(bundle,web=false){
 const nodes=[];
 class Node{
  constructor(tag='div',text='',value=''){this.tag=tag;this.children=[];this.style={};this.dataset={};this.value=value;this.textContent=text;this.classList={add(){},remove(){}};this.selectedIndex=0;nodes.push(this);}
  append(...x){this.children.push(...x);}
  replaceChildren(...x){this.children=x;this.selectedIndex=0;}
  setAttribute(){}
  click(){}
  get valueAsNumber(){return Number(this.value);}
 }
 const elements={};
 for(const [,id,attrs] of (bundle||html).matchAll(/id="(\w+)"([^>]*)>/g)){
  const n=elements[id]=new Node();n.id=id;
  n.value=attrs.match(/value="([^"]+)"/)?.[1]??'';
 }
 const document={documentElement:{},getElementById:id=>elements[id]||nodes.find(n=>n.id===id),createElement:tag=>new Node(tag),
  querySelectorAll:()=>nodes.filter(n=>n.dataset.t),body:new Node()};
 const apis={};
 if(web){
  document.addEventListener=(event,fn)=>{document[event]=fn};
  Node.prototype.remove=function(){};
  Object.assign(apis,{window:{},Blob,setTimeout:fn=>fn(),URL:{createObjectURL:b=>{document.saved=b;return 'blob:mock'},revokeObjectURL:()=>{}}});
 }
 const ctx=vm.createContext({...apis,document,Option:function(text,value){return new Node('option',text,value)},confirm:()=>true});
 if(bundle){for(const [,script] of bundle.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(script,ctx);}
 else {
 for(const p of ['docs/lab.js','docs/impact.js','docs/economy.js','docs/policies.js','docs/recommendations.js','docs/importers.js','docs/review.js','docs/audit.js','docs/cataclysm.js'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
 vm.runInContext(html.split('<script>')[1].split('</script>')[0],ctx);
 }
 const get=id=>document.getElementById(id);
 return {get,run:s=>vm.runInContext(s,ctx),nodes,document};
}
const fakeFile=(name,value)=>({name,size:value.length,text:async()=>value});
test('audit UI imports Cataclysm file snapshots, shows exact target union and switches language',async()=>{
 const {get,run,document}=app();
 assert.equal(document.documentElement.lang,'en');assert.equal(get('report').hidden,false);
 for(const [id,file] of [['baseline','before'],['current','after']]){
  get(id+'Mode').value='cataclysm';get(id+'Mode').onchange();
  get(id+'Roots').value='single_cache,double_cache';get(id+'Targets').value='tokens=blue_token,green_token';
  const pane=get('inputs').children[id==='baseline'?0:1], input=pane.children.find(n=>n.type==='file');
  assert.equal(input.multiple,true);
  // One snapshot split across two files; keep all definitions.
  const data=JSON.parse(fs.readFileSync('examples/cataclysm/'+file+'.json','utf8'));
  input.files=[fakeFile('part1.json',JSON.stringify(data.slice(0,2))),fakeFile('part2.json',JSON.stringify(data.slice(2)))];
  await input.onchange();
  assert.equal(get(id+'File').textContent,'2 JSON');
 }
 get('run').onclick();assert.equal(get('error').textContent,'');assert.equal(get('report').hidden,false);
 const r=JSON.parse(run('JSON.stringify(report)'));
 assert.ok(Math.abs(r.tables.find(t=>t.id==='double_cache').targets[0].probability-.3)<1e-12);
 get('table').selectedIndex=r.tables.findIndex(t=>t.id==='double_cache');get('table').onchange();
 const text=n=>[n.textContent,...n.children.map(text)].join(' ');
 assert.match(text(get('odds')),/Target: tokens.*30%/);
 assert.match(text(get('changes')),/Target: tokens/);
 get('lang').onclick();assert.equal(document.documentElement.lang,'ru');
 // Render repopulates the table selector; select child again.
 get('table').selectedIndex=r.tables.findIndex(t=>t.id==='double_cache');get('table').onchange();
 assert.match(text(get('odds')),/Цель: tokens/);
});
test('invalid file cannot silently run stale snapshot; demo restores original mode',async()=>{
 const {get}=app();get('currentMode').value='cataclysm';get('currentMode').onchange();
 const input=get('inputs').children[1].children.find(n=>n.type==='file');
 input.files=[fakeFile('bad.json','{bad')];await input.onchange();
 assert.notEqual(get('error').textContent,'');assert.equal(get('current').value,'');
 get('run').onclick();assert.equal(get('report').hidden,true);
 get('demo').onclick();assert.equal(get('currentMode').value,'lootlint');assert.equal(get('report').hidden,false);
});
test('impact demo renders indirect causes, economy rows and policies',()=>{
 const {get,run,document}=app();get('demoImpact').onclick();
 assert.equal(document.documentElement.lang,'en');assert.equal(get('report').hidden,false);assert.equal(get('error').textContent,'');
 const text=n=>[n.textContent,...n.children.map(text)].join(' ');
 assert.match(text(get('impactGroups')),/total weight 4.*3/);
 assert.match(text(get('economicChanges')),/polish/);
 assert.match(text(get('alerts')),/Balance rule violated|Forbidden finding/);
 const r=JSON.parse(run('JSON.stringify(report)'));assert.ok(r.side_effects.length&&r.economy_side_effects.length);
 get('lang').onclick();assert.equal(document.documentElement.lang,'ru');
 assert.match(text(get('impactGroups')),/общий вес/);
 assert.equal(get('report').hidden,false);
});
test('split CSV import through browser controls',async()=>{
 const {get,run}=app();
 get('currentMode').value='interchange';get('currentMode').onchange();
 const input=get('inputs').children[1].children.find(n=>n.type==='file');
 input.files=['items.csv','tables.csv'].map(name=>fakeFile(name,fs.readFileSync('examples/interchange/'+name,'utf8')));
 await input.onchange();get('run').onclick();
 assert.equal(get('error').textContent,'');assert.equal(get('report').hidden,false);
 assert.equal(run('report.import_info.format'),'lootlint-interchange');assert.equal(run('report.tables.length'),2);
});
test('standalone audit bundles every local dependency without network scripts',()=>{
 const os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lootlint-standalone-'));
 try{
  const out=path.join(tmp,'audit.html');const result=spawnSync(process.execPath,['tools/build-standalone.cjs',out],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);const html=fs.readFileSync(out,'utf8');
  assert.ok(!/<script[^>]+src=/.test(html));const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,11);for(const [,script] of scripts)new vm.Script(script);
  const ui=app(html);ui.get('demoImpact').onclick();
  assert.equal(ui.run('report.review.counts.violations'),5);
  ui.get('lang').onclick();assert.match(ui.get('review').children[0].children[1].textContent,/шанс хотя бы одного/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('impact demo, Node and RU/EN cards share the same review and recover after edits',()=>{
 const {get,run}=app();get('demoImpact').onclick();
 const p=structuredClone(require('./examples/deep/after.json'));p.policies=require('./examples/deep/policies.json');
 const report=require('./docs/audit.js')(p,require('./examples/deep/before.json'));
 assert.deepEqual(JSON.parse(run('JSON.stringify(report.review)')),report.review);
 const headline=()=>get('review').children[0].children[1].textContent;
 assert.equal(headline(),report.review.en[0].lines[0]);
 get('lang').onclick();assert.equal(headline(),report.review.ru[0].lines[0]);
 get('current').value='{';get('current').oninput();get('run').onclick();
 assert.equal(get('report').hidden,true);assert.equal(get('export').disabled,true);
 get('demoImpact').onclick();assert.equal(get('report').hidden,false);
});
test('cargo example hides loot panels, renders the margin, switches language and restores tables',()=>{
 const {get,run}=app();get('demoCargo').onclick();
 assert.equal(get('error').textContent,'');assert.equal(run('report.review.margin_transitions[0].before'),2500);
 for(const id of ['diff','impactPanel','oddsPanel','valuesPanel'])assert.equal(get(id).hidden,true);
 get('lang').onclick();assert.match(get('review').children[0].children[1].textContent,/безубыточность/);
 get('demoImpact').onclick();
 for(const id of ['diff','impactPanel','oddsPanel','valuesPanel'])assert.equal(get(id).hidden,false);
});
const uiText=n=>[n.textContent,...n.children.map(uiText)].join(' ');
test('folder comparison reads named exports, rerenders in RU and uses explicit policy provenance',async()=>{
 const {get,run}=app(),dir='examples/workspace/';
 const input=get('folderInput');input.files=fs.readdirSync(dir).map(name=>({...fakeFile(name,fs.readFileSync(dir+name,'utf8')),webkitRelativePath:'game/'+name}));
 await input.onchange();
 assert.equal(get('error').textContent,'');assert.equal(run('report.policy_source'),'workspace');
 assert.equal(run('report.review.counts.violations'),1);
 get('tabChanges').onclick();get('lang').onclick();assert.equal(get('changesView').hidden,false);
 assert.match(uiText(get('changes')),/scrap/);
 get('policy').value='{}';get('policy').oninput();get('run').onclick();
 assert.equal(run('report.policy_source'),'external');assert.equal(run('report.policies.passed'),true);
});
test('late workspace read cannot replace a new demo, invalid pairs disable export',async()=>{
 const {get,run}=app();let finish;
 const files=get('pairInput');
 files.files=[{name:'after.json',size:1,text:()=>new Promise(resolve=>finish=resolve)}];
 const pending=files.onchange();get('demoCargo').onclick();finish('{}');await pending;
 assert.equal(run('report.economy_only'),true);
 files.files=[fakeFile('after.json','{}')];await files.onchange();
 assert.equal(get('report').hidden,true);assert.equal(get('export').disabled,true);
 assert.match(get('error').textContent,/before/);
});
test('paging, contributor search and metric filters leave full policy and report intact',()=>{
 const {get,run}=app(),a={items:[],tables:[{id:'t',entries:[]}]};
 for(let i=0;i<70;i++){a.items.push({id:'reward'+i,price:1});a.tables[0].entries.push({item:'reward'+i,weight:1})}
 const b=structuredClone(a);b.tables[0].entries[0].weight=2;b.policies={max_indirect_changes:0};
 get('baseline').value=JSON.stringify(a);get('current').value=JSON.stringify(b);get('run').onclick();
 const all=run('JSON.stringify(report)');
 assert.equal(get('changes').children[1].children.length,41);
 get('changes').children[0].children[2].onclick();assert.match(uiText(get('changes')),/41–80/);
 get('indirectOnly').checked=true;get('metric').value='probability';get('search').value='reward0';get('search').oninput();
 assert.match(uiText(get('changes')),/of 69/);
 get('search').value='reward68';get('search').oninput();assert.match(uiText(get('changes')),/of 1 /);
 get('resetFilter').onclick();assert.equal(run('JSON.stringify(report)'),all);assert.equal(run('report.policies.passed'),false);
});
test('drill down from probability comparison selects the affected reward',()=>{
 const {get,run}=app();get('demoImpact').onclick();
 const chart=get('review').children[0].children.at(-1);
 chart.children.at(-1).onclick();assert.equal(run('activeView'),'changes');assert.equal(get('search').value,'token');
 assert.match(uiText(get('changes')),/token/);
});
test('keyboard rerun and Blob download use the full report after filtering',async()=>{
 const {get,run,document}=app(null,true);
 const input=get('pairInput');
 input.files=['after.json','before.json','policies.json'].map(name=>fakeFile(name,fs.readFileSync('examples/deep/'+name,'utf8')));
 await input.onchange();
 assert.equal(run('report.policy_source'),'workspace');
 get('threshold').value='100';get('threshold').oninput();
 let stopped=false;
 document.keydown({key:'Enter',ctrlKey:true,preventDefault:()=>{stopped=true}});
 assert.ok(stopped);assert.equal(run('report.threshold'),100);
 get('search').value='no-such-table';get('search').oninput();
 assert.match(uiText(get('changes')),/No results/);
 get('export').onclick();
 const exported=JSON.parse(await document.saved.text());
 assert.equal(exported.review.counts.metric_rows,15);
 assert.equal(exported.policies.status,'fail');
 assert.deepEqual(exported,JSON.parse(run('JSON.stringify(report)')));
});
test('threshold choices do not remove measured side effects or rule violations',()=>{
 const {get,run}=app();get('demoImpact').onclick();
 const arrays=[0,20,100].map(n=>{
  get('threshold').value=String(n);get('run').onclick();
  return run('JSON.stringify([report.side_effects.map(x=>[x.table,x.item,x.metric,x.before,x.after]),report.economy_side_effects.map(x=>[x.target,x.metric,x.before,x.after]),report.review.counts.violations])');
 });
 assert.equal(new Set(arrays).size,1);
});
test('pair validation rolls back edited data and preserves the policy',async()=>{
 const {get,run}=app();
 get('policy').value='{"max_indirect_changes":2}';get('policy').oninput();
 const before=get('current').value;
 const input=get('pairInput');
 input.files=['before.json','after.json'].map(name=>fakeFile(name,'{"bad":1}'));
 await input.onchange();
 assert.equal(get('current').value,before);
 assert.equal(get('policy').value,'{"max_indirect_changes":2}');
 assert.equal(get('export').disabled,true);
 get('run').onclick();assert.ok(run('report'));
});
test('unknown margins expose the missing price in both languages and search',()=>{
 const {get,run}=app();
 run("globalThis.gap={profit:null,unknown_output_prices:['ore']}");
 assert.match(run("marginText(gap)"),/Unknown.*ore/);
 assert.equal(run("matches(gap,'ore')"),true);
 get('lang').onclick();
 assert.match(run("marginText(gap)"),/Цена продажи.*ore/);
 assert.equal(run("marginText({profit:0})"),'0');
});
test('starter demo shows the indirect Potion change and respects cancellation',()=>{
 const {get,run}=app();
 get('potion').onclick();
 assert.equal(run('activeView'),'changes');
 assert.equal(run("report.changes.find(x=>x.item==='Potion'&&x.metric==='probability').impact.kind"),'indirect');
 run("dirty=false;$('currentFile').dataset.demo='';confirm=()=>false");
 get('demoCargo').onclick();
 assert.equal(run("report.tables[0].id"),'Forest');
});
