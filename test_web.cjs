// Run with node --test test_web.cjs. No third-party packages required.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('docs/simulator.html','utf8');
const src = html.split('<script>')[1].split('</script>')[0];
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const items = read('examples/good/items.json');
const tables = read('examples/good/tables.json');

function app(language='en') {
  // Exercise handlers with a minimal DOM. This does not test layout.
  class Node {
    constructor(){this.children=[];this.style={};this.dataset={};this.validity={}}
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(...nodes){this.children=nodes}
    add(node){this.append(node)}
    setAttribute(){}
    get options(){return this.children}
    get lastElementChild(){return this.children.at(-1)}
    get valueAsNumber(){return Number(this.value)}
    querySelector(){return this}
    select(){}
    focus(){}
  }
  const elements = {};
  for(const [,id,attrs] of html.matchAll(/id="(\w+)"([^>]*)>/g)){
    const node=elements[id]=new Node();
    node.dataset.t=attrs.match(/data-t="([^"]+)"/)?.[1];
    node.value=attrs.match(/value="([^"]+)"/)?.[1];
  }
  const frames=[];
  const ctx=vm.createContext({
    document:{documentElement:{},getElementById:id=>elements[id],createElement:()=>new Node(),
      querySelectorAll:()=>Object.values(elements).filter(n=>n.dataset.t)},
    window:{addEventListener(){}},navigator:{language},Option:Node,confirm:()=>true,requestAnimationFrame:f=>frames.push(f),
    items,tables
  });
  const run=code=>vm.runInContext(code,ctx);
  run(src);
  return {run,e:elements,finish(){let time=0;while(frames.length)frames.shift()(time+=20)}};
}
test('Russian browser starts in English and can switch both ways',()=>{
  const {run,e}=app('ru-RU');
  assert.equal(run('document.documentElement.lang'),'en');
  assert.equal(e.play.textContent,'▶ Run simulation');
  assert.equal(e.lang.textContent,'RU');
  e.lang.onclick();
  assert.equal(run('document.documentElement.lang'),'ru');
  e.lang.onclick();
  assert.equal(e.play.textContent,'▶ Run simulation');
});
test('demo and language switch',()=>{
  const {run,e}=app();
  assert.equal(run('current.rewards.length'),5);
  assert.ok(Math.abs(run('current.ev')-59.6)<1e-10);
  e.lang.onclick();
  assert.equal(e.play.textContent,'▶ Запустить');
});
test('import in either order and restore project',()=>{
  const {run}=app();
  for(const files of ['[items,tables]','[tables,items]','[{items,tables}]']){
    run('load(parseFiles('+files+'))');
    assert.equal(run('current.ev'),75);
    assert.equal(run('current.rewards[1].expected_units'),1.5);
  }
  assert.throws(()=>run('parseFiles([items])'));
});
test('seeded million, normalized counts and export',()=>{
  const {run,e,finish}=app();
  run('load({items,tables}); download=(name,data)=>globalThis.saved=data');
  e.draws.value=1000000;
  e.play.onclick();finish();e.report.onclick();
  const r=run('saved');
  assert.equal(r.draws,1000000);
  assert.equal(r.rewards[0].hits+r.rewards[1].hits,r.draws);
  assert.equal(r.rewards[1].units,2*r.rewards[1].hits);
  assert.ok(Math.abs(r.mean_value-75)<0.2);
  e.play.onclick();finish();
  assert.equal(run('mean(current)'),r.mean_value);
});
test('cancel stale frames on edit, validate and recover',()=>{
  const {run,e,finish}=app();
  e.play.onclick();
  const weight=e.rows.children[0].children[1].children[0];
  weight.value='0';weight.oninput();finish();
  assert.equal(e.play.disabled,true);
  weight.value='3';weight.oninput();
  assert.equal(run('current.n'),0);
  assert.equal(e.play.disabled,false);
  e.newTable.onclick();assert.equal(run('project.tables.length'),2);
  e.del.onclick();assert.equal(run('project.tables.length'),1);
});
test('missing prices, duplicate rewards and invalid sample data',()=>{
  const {run}=app();
  run('load({items:[{id:"x"}],tables:[{id:"a",entries:[{item:"x",weight:1},{item:"x",weight:1,count:3}]}]})');
  assert.equal(run('current.ev'),null);
  assert.equal(run('current.rewards[0].expected_units'),2);
  const broken={items:read('examples/broken/items.json'),tables:read('examples/broken/tables.json')};
  assert.equal(run('analyze('+JSON.stringify(broken)+').errors.length'),5);
});
test('flat simulator refuses probability fields, nested references and independent mode',()=>{
 const {run}=app();
 for(const extra of [{probability:.1},{table:'other'}]){
  const data={items,tables:structuredClone(tables)};
  Object.assign(data.tables[0].entries[0],extra);
  assert.throws(()=>run('parseFiles(['+JSON.stringify(data)+'])'));
 }
 assert.throws(()=>run('parseFiles([{items,tables:[{...tables[0],mode:"collection"}]}])'));
});
test('flat simulator rejects silently underflowing input',()=>{
 assert.throws(()=>app().run('parseLootJSON("[1e-400]")'));
});
