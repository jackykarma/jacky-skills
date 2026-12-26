import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, dirname, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { presentValue } from './discount.mjs';

const renderer = fileURLToPath(new URL('render.mjs', import.meta.url));
const sample = name => JSON.parse(readFileSync(new URL('../assets/' + name + '.json', import.meta.url), 'utf8'));
function listFiles(dir, root = dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...listFiles(path, root));
    else files.push(relative(root, path).split(sep).join('/'));
  }
  return files;
}
function clear(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) clear(path);
    else unlinkSync(path);
  }
  if (dir) rmdirSync(dir);
}
function resolveLink(from, href) {
  const parts = [...dirname(from).split('/').filter(part => part && part !== '.'), ...decodeURIComponent(href).split('/')];
  const out = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}
function render(data, error, plan = false, archiveDir) {
  const dir = archiveDir || mkdtempSync(join(tmpdir(), 'investing-screen-'));
  const batch = ['batch','company'].includes(data.mode);
  const input = join(dir, 'case.json'), output = join(dir, 'result.html');
  try {
    writeFileSync(input, JSON.stringify(data));
    const args = plan ? ['--plan'] : batch ? ['--archive', dir] : [output];
    const before = listFiles(dir);
    const run = spawnSync(process.execPath, [renderer, input, ...args], {encoding:'utf8'});
    if (error) {
      assert.notEqual(run.status, 0);
      assert.match(run.stderr, error);
      assert.deepEqual(listFiles(dir), before);
      return;
    }
    assert.equal(run.status, 0, run.stderr);
    if (plan) {
      assert.ok(!existsSync(output));
      return JSON.parse(run.stdout);
    }
    if (batch) return Object.fromEntries(listFiles(dir).filter(f => !before.includes(f))
      .map(f => [f, readFileSync(join(dir, f), 'utf8')]));
    return readFileSync(output, 'utf8');
  } finally {
    if (!archiveDir) {
      clear(dir);
    }
  }
}

test('五种评级交叉组合，候选池仅保留两项都好的公司', () => {
  const grades = ['好', '一般', '差', '证据不足', '未查'];
  const data = sample('screening');
  const {history, cycle, dcf} = data.screening[0];
  data.screening = grades.flatMap(b => grades.map(c => ({history, cycle, dcf,
    company: b + '/' + c, business:[b, '经营记录[F]'], culture:[c, '履约记录[G]'], next:'复核'
  })));
  const sections = render(data).match(/<section[^>]*>.*?<\/section>/gs);
  const names = section => Array.from(section.matchAll(/<th scope="row">([^<]*)<\/th>/g), m => m[1]);
  assert.deepEqual(names(sections[0]), ['好/好']);
  assert.equal(names(sections[1]).length, 8);
  assert.equal(names(sections[2]).length, 16);
  assert.ok(names(sections[1]).includes('好/未查'));
  assert.ok(names(sections[2]).includes('证据不足/一般'));
  assert.ok(names(sections[2]).includes('差/好'));
});

test('允许空池。降级后移出，持仓复核与对照不授予入池资格', () => {
  const data = sample('screening');
  data.screening = [data.screening[0]];
  data.screening[0].culture = ['证据不足', '补查履约'];
  assert.match(render(data), /本轮候选池为空/);
  assert.match(render({...data, screening:[]}), /本轮候选池为空/);
  const {review, ...old} = sample('example');
  const report = render({...old, candidates:review});
  assert.match(report, /持仓与对照公司/);
  assert.doesNotMatch(report, /公司候选池/);
  render({...old, candidates:[['甲厂', '开始深研', '价格低', '估值']]}, /screening/);
});

test('缺少评级、具体事实或有效出处时不能判好', () => {
  const data = sample('screening');
  const row = data.screening[0];
  for (const culture of [undefined, ['好','口头评价'], ['好','[G]'], ['好','承诺[无效]']]) {
    render({...data, screening:[{...row, culture}]}, /评级|披露日期/);
  }
  data.sources.find(s => s.id === 'G').date = null;
  render(data, /披露日期/);
});

test('指定名单先分组，再逐家交付。第一家公司不通过不影响后续公司', () => {
  const data = sample('batch');
  const initial = data.screening.map(({research, ...item}) => item);
  const plan = render({...data, screening:initial}, null, true);
  assert.deepEqual(plan, {research:['安材 X04','衡材 X06'], pending:[], declined:['越材 X02','恒材 X01','淳材 X05']});
  const files = render(data);
  const summaryName = '投研汇总/投研汇总-2026-05-06.html';
  const reportName = '安材/安材-2026-05-06.html';
  const summary = files[summaryName];
  const report = files[reportName];
  assert.equal(Object.keys(files).length, 3);
  assert.match(report, /<h2>安材 X04 的估值<\/h2>/);
  assert.ok(!Object.keys(files).some(name => name.includes('淳材')));
  assert.match(summary, /直接排除。无法估算。新厂/);
  assert.doesNotMatch(summary.match(/<section id="s0">.*?<\/section>/s)[0], /淳材/);
  assert.match(report, /每股折现值 36/);
  assert.match(report, /每股折现值 48/);
  assert.doesNotMatch(report, /恒材|越材|衡材|淳材|id="src-H"/);
  assert.match(report, /历年经营记录/);
  assert.match(summary, /机会成本/);
  assert.match(summary, /恒材/);
  assert.match(summary, /越材/);
  assert.doesNotMatch(summary, /历年经营记录/);
  for (const [name, html] of Object.entries(files)) {
    for (const [,href] of html.matchAll(/href="([^"]+\.html)"/g)) assert.ok(files[resolveLink(name, href)]);
    if (html !== summary) {
      assert.ok(html.includes(encodeURIComponent('投研汇总') + '/' + encodeURIComponent('投研汇总-2026-05-06.html')) ||
        html.includes('../' + encodeURIComponent('投研汇总') + '/' + encodeURIComponent('投研汇总-2026-05-06.html')));
      assert.ok([...summary.matchAll(/href="([^"]+\.html)"/g)].some(([,href]) => resolveLink(summaryName, href) === name));
    }
  }
  assert.match(report, /36 至 48&nbsp;元/);
  const onlyStopped = [initial[0],initial[2]];
  assert.deepEqual(render({...data, screening:onlyStopped}, null, true).research, []);
  assert.deepEqual(render({...data, screening:onlyStopped}), {});
  const one = render({...data, screening:[data.screening[1]], opportunity:undefined});
  assert.equal(Object.keys(one).length, 2);
  assert.doesNotMatch(one['投研汇总/投研汇总-2026-05-06.html'], /<h2>机会成本/);
  render({...data, screening:[...initial,initial[0]]}, /最新判断/, true);
});

test('一季、一年、重复财年或没有出处的记录不能支持好生意', () => {
  const data = sample('screening');
  const company = data.screening[0];
  for (const history of [undefined, company.history.slice(-1), company.history.slice(-4),
    company.history.map(r => ['2025Q4', ...r.slice(1)]), Array(5).fill(company.history[0])]) {
    render({...data, screening:[{...company,history}]}, /完整财年/, true);
  }
  render({...data, screening:[{...company, cycle:''}]}, /逆风期/);
  company.history[2][3] = '17%';
  render(data, /年度出处/);
  company.business = ['证据不足','只有一季记录'];
  assert.deepEqual(render(data, null, true).research, []);
});

test('同一公司年度复核、改名和同日修订都保留旧版，复盘不引用后来的材料', () => {
  const dir = mkdtempSync(join(tmpdir(), 'investing-versions-'));
  try {
    const annual = sample('annual');
    const first = render(annual, null, false, dir);
    const key = '安材/安材-2025-05-08.html';
    assert.deepEqual(Object.keys(first), [key]);
    assert.doesNotMatch(first[key], /查看上一版/);
    const data = sample('batch');
    const second = render(data, null, false, dir);
    const secondKey = '安材/安材-2026-05-06.html';
    assert.ok(second[secondKey].includes(encodeURIComponent('安材-2025-05-08.html')));
    assert.match(second[secondKey], /变化与原因/);
    data.screening[1].company = '安材新名 X04';
    const third = render(data, null, false, dir);
    const changedName = '安材新名/安材新名-2026-05-06-2.html';
    const changed = third[changedName];
    assert.ok(changed.includes('../' + encodeURIComponent('安材') + '/' + encodeURIComponent('安材-2026-05-06.html')));
    assert.ok(changed.includes('../' + encodeURIComponent('投研汇总') + '/' + encodeURIComponent('投研汇总-2026-05-06-2.html')));
    annual.researchDate = '2026-07-08';
    const old = render(annual, null, false, dir)['安材/安材-2026-07-08.html'];
    assert.ok(old.includes(encodeURIComponent('安材-2025-05-08.html')));
    assert.ok(!old.includes('2026-05-06'));
    assert.equal(readFileSync(join(dir, key), 'utf8'), first[key]);
    assert.equal(readFileSync(join(dir, secondKey), 'utf8'), second[secondKey]);
  } finally { clear(dir); }
});

test('多家公司需比较机会成本，缺口不能硬排，缺项不落半份报告', () => {
  const data = sample('batch');
  render({...data, opportunity:undefined}, /机会成本/);
  render({...data, researchDate:'2026-04-01'}, /研究日/);
  delete data.screening[1].research.comparison.price;
  render(data, /价格与回报/);
  data.screening[1].id = 'x06';
  render(data, /id 重复/);
  data.screening[1].id = '../outside';
  render(data, /公司 id/);
});

test('禁止给未通过者估值，禁止漏掉通过者或给出相互冲突的估值', () => {
  const data = sample('batch');
  const [failed, passed, pending, excluded, second] = data.screening;
  for (const item of [failed, pending, excluded]) {
    render({...data, screening:[{...item, research:passed.research}]}, /两项均为好/);
  }
  render({...data, sections:[{title:'未归属', paragraphs:['绕过筛选']}]}, /只接受/);
  second.research.valuation = {gap:'未来无法估算'};
  render(data, /直接排除/);
  delete second.research;
  render(data, /衡材 X06 缺少/);
  delete passed.research.valuation.conservative;
  render(data, /安材 X04 缺少保守情景/);
});

test('商业模式和文化都好也不能绕过股东现金流，缺少依据不放行', () => {
  const data = sample('annual');
  const {research, ...company} = data.screening[0];
  for (const dcf of [undefined, ['无法估算','新增投入无上限[C]'], ['不成立','只能靠转售给别人']]) {
    const rejected = {...data, screening:[{...company,dcf}]};
    assert.deepEqual(render(rejected, null, true), {research:[], pending:[], declined:[company.company]});
    assert.deepEqual(render(rejected), {});
  }
  const invalid = dcf => render({...data,screening:[{...company,dcf}]}, /现金流判断/, true);
  invalid(['可折现','靠猜']);
  invalid(['可折现','[C]']);
  invalid(['不知道','营业收入很高[C]']);
  render({...data,screening:[{...company,dcf:['无法估算','新支出待核实'],research}]}, /折现依据/);
  data.sources.find(s => s.id === 'F').date = null;
  invalid(['可折现','净现金[F]']);
});

test('折现包含明确预测期、剩余现金、权益调整和稀释股数，允许前期现金流为负', () => {
  const base = {flows:[-110,121],rate:0.1,terminal:{cash:12.1,growth:0.05}};
  const model = {basis:'FCFF', unit:'万元、万股', shares:10, adjustment:-50, base};
  const pv = presentValue(model, 'base');
  assert.ok(Math.abs(pv.value - 15) < 1e-8);
  assert.match(pv.detail, /加权平均资本成本/);
  const ddm = {basis:'DDM', unit:'元、股', shares:1, adjustment:0, base:{flows:[11,12.1], rate:0.1, terminal:null}};
  assert.ok(Math.abs(presentValue(ddm, 'base').value - 20) < 1e-8);
});

test('倍数不能代替折现，拒绝缺模型、无效终值和无正现金依据的独立报告', () => {
  const data = sample('annual');
  const v = data.screening[0].research.valuation;
  const m = v.model;
  for (const basis of ['PE', 'PB', '转手价格']) {
    v.model = {...m,basis};
    render(data, /折现模型/);
  }
  delete v.model;
  render(data, /折现模型/);
  v.model = m;
  m.base.terminal.growth = m.base.rate;
  render(data, /终值/);
  m.base.terminal = null;
  render(data, /没有未来现金流/);
  m.base.flows = [-10, 0];
  render(data, /直接排除/);
});
