import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, dirname, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { presentValue, rateSensitivity } from './discount.mjs';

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

test('三项评级的 125 种组合，计划和报告一致，文化或管理层判差优先排除', () => {
  const grades = ['好', '一般', '差', '证据不足', '未查'];
  const data = sample('screening');
  const {history, cycle, dcf} = data.screening[0];
  data.screening = grades.flatMap(b => grades.flatMap(c => grades.map(m => ({history, cycle, dcf,
    company: [b,c,m].join('/'), business:[b, '经营记录[F]'], culture:[c, '履约记录[G]'],
    management:[m, '资金去向[G]'], next:'复核'
  }))));
  const plan = render(data, null, true);
  assert.equal(plan.research.length, 16);
  assert.equal(plan.pending.length, 32);
  assert.equal(plan.declined.length, 77);
  for (const {company, business, culture, management} of data.screening) {
    const group = [culture[0], management[0]].includes('差') ? 'declined' :
      {好:'research', 一般:'declined', 差:'declined', 证据不足:'pending', 未查:'pending'}[business[0]];
    assert.ok(plan[group].includes(company), company);
  }
  const sections = render(data).match(/<section[^>]*>.*?<\/section>/gs);
  const names = section => Array.from(section.matchAll(/<th scope="row">([^<]*)<\/th>/g), m => m[1]);
  assert.deepEqual(sections.slice(0, 3).map(names), [plan.research, plan.pending, plan.declined]);
});

test('证据不足可以深研。旧资料未单列管理层时保留未查，新增否决证据后停止归档', () => {
  const data = sample('annual');
  const row = data.screening[0];
  row.culture = ['证据不足', '缺少跨期记录'];
  delete row.management;
  delete row.research.management;
  const [report] = Object.values(render(data));
  assert.match(report, /企业文化<\/dt><dd>证据不足/);
  assert.match(report, /管理层<\/dt><dd>未查/);
  assert.match(report, /每股折现值/);
  row.management = ['差','已查实侵占资金[D]'];
  render(data, /通过初筛/);
  delete row.research;
  delete row.dcf;
  assert.deepEqual(render(data, null, true).declined, [row.company]);
  assert.deepEqual(render(data), {});
});

test('单篇、名单、筛选和持仓报告的章节都有大标题、编号和对应目录', () => {
  const reports = [render(sample('screening')), render(sample('example')),
    ...Object.values(render(sample('annual'))), ...Object.values(render(sample('batch')))];
  for (const html of reports) {
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    const sections = [...html.matchAll(/<section id="([^"]+)" class="chapter" aria-labelledby="title-\1">\s*<div class="folio">第 (\d+) 章<\/div><h2 id="title-\1">([^<]+)<\/h2>/g)];
    assert.ok(sections.length > 1);
    assert.equal(sections.length, html.match(/<section /g).length);
    assert.equal(sections.at(-1)[1], 'sources');
    sections.forEach(([,id,no,title], i) => {
      assert.equal(no, String(i + 1).padStart(2,'0'));
      assert.ok(html.includes('<a href="#' + id + '"><span>' + no + '</span>' + title + '</a>'));
    });
    for (const [,anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="' + anchor + '"'));
    assert.doesNotMatch(html, /<script src=|<link rel="stylesheet"/);
  }
});

test('先交代长期现金判断，再列报价。复核保留两者，旧记录不推断增长', () => {
  const data = sample('annual');
  const {research} = data.screening[0];
  const [report] = Object.values(render(data));
  assert.match(report, /<p class="decision">安材能靠老客户续约留下现金/);
  assert.match(report, /<h2 id="title-s0">每股自由现金流能增长多久？<\/h2>/);
  for (const label of ['经营能否持续','管理层如何用钱','增长能维持多久','多付一点值得吗']) {
    assert.ok(report.includes('<th scope="row">' + label + '</th>'));
  }
  const state = JSON.parse(decodeURIComponent(report.match(/name="report-state" content="([^"]+)"/)[1]));
  assert.match(state.decision, /老客户续约.*报价 44 元/);
  research.longTerm.price = '本轮报价[missing]';
  render(data, /来源编号不存在/);
  delete research.longTerm.price;
  render(data, /多付一点值得吗/);
  delete research.longTerm;
  const [legacy] = Object.values(render(data));
  assert.doesNotMatch(legacy, /每股自由现金流能增长多久/);
  assert.match(legacy, /报价 44&nbsp;元/);
});

test('首页先判断公司，商业模式分开解释现金来源、持续性和两个十年的增长', () => {
  const [single] = Object.values(render(sample('annual')));
  const pages = Object.values(render(sample('batch')));
  const companies = pages.filter(html => html.includes('>商业模式</h2>'));
  assert.equal(companies.length, 2);
  for (const html of [single, ...companies]) {
    const lead = html.match(/<p class="decision">(.*?)<\/p>/s)[1];
    assert.match(lead, /管理层/);
    assert.doesNotMatch(lead, /报价|估值/);
    const chapter = html.match(/>商业模式<\/h2>(.*?)<\/section>/s)[1];
    const blocks = chapter.split('<h3>').slice(1);
    assert.equal(blocks.length, 5);
    for (const [i, term] of ['客户','够不够多','持续','未来 10 年','第 20 年'].entries()) {
      assert.ok(blocks[i].split('</h3>')[0].includes(term));
      assert.match(blocks[i], /href="#src-/);
    }
    assert.match(html, /估值参考与价格判断/);
  }
  const business = single.match(/>商业模式<\/h2>(.*?)<\/section>/s)[1];
  assert.match(business, /<\/p><p>拿甲客户.*验收后 30&nbsp;天.*href="#src-T"/);
  assert.match(business, /<\/p><p>召回那年/);
  assert.match(business, /1\.75&nbsp;万件.*8\.75%/);
  assert.doesNotMatch(render(sample('screening')), /第 20 年|原记录未分开论证/);
});

test('商业模式缺项、只填引用或缺少有日期的证据时不归档，旧版只提示缺口', () => {
  const data = sample('batch');
  const {research} = data.screening.at(-1);
  const analysis = research.businessAnalysis;
  delete research.businessAnalysis;
  const legacy = render(data)['衡材/衡材-2026-05-06.html'];
  assert.match(legacy, /原记录未分开论证/);
  assert.doesNotMatch(legacy, /<h3>第 20 年/);
  for (const value of [undefined, '[J]', [], ['只知道旧站投入。[J]', ' ']]) {
    research.businessAnalysis = {...analysis, twentyYears:value};
    render(data, /商业模式缺少分析.*第 20 年/);
  }
  data.sources.push({id:'U', title:'无日期记录', date:null, detail:'练习数据'});
  research.businessAnalysis = {...analysis, tenYears:'新站回报未知。[U]'};
  assert.ok(render(data, null, true).research.includes('衡材 X06'));
  render(data, /未来 10 年.*注明日期/);
  research.businessAnalysis.tenYears += '[J][missing]';
  render(data, /来源编号不存在/);
});

test('十年经营记录与五年现金流分别取最近年度，短历史全部展示', () => {
  const data = sample('annual');
  const company = data.screening[0];
  const {research} = company;
  company.history = Array.from({length:12}, (_,i) => [2013 + i, '续约', '结余', '资本回报[C]']);
  const [report] = Object.values(render(data));
  const section = (html, title) => html.split(title + '</h2>')[1].split('</section>')[0];
  const years = (html, title) => Array.from(section(html, title).matchAll(/scope="row">(\d{4})</g), m => Number(m[1]));
  assert.deepEqual(years(report, '经营记录'), [2015,2016,2017,2018,2019,2020,2021,2022,2023,2024]);
  assert.deepEqual(years(report, '利润与现金流'), [2020,2021,2022,2023,2024]);
  assert.match(section(report, '利润与现金流'), /设备投入抵消/);
  company.history = company.history.slice(-3);
  company.historyNote = '只有三个可核实的完整年度。';
  render(data, /最近五个完整财年/);
  research.profitCash = research.profitCash.slice(-3);
  const [short] = Object.values(render(data));
  for (const title of ['经营记录','利润与现金流']) assert.deepEqual(years(short, title), [2022,2023,2024]);
  research.profitCash[0][5] = '[C]';
  render(data, /经营事实或原因/);
  research.profitCash[0][0] = 2021;
  render(data, /逐年对齐/);
});

test('竞争表、决策事实和访谈链接可追溯，估值后紧接买入策略', () => {
  const data = sample('annual');
  const {research} = data.screening[0];
  data.sources.push({id:'V', date:'2025-01-01', title:'负责人访谈', detail:'虚构视频', url:'https://example.org/video?a=1&b=2'});
  research.interviews = ['V'];
  research.buyPlan.decision = '不建议买入';
  const [html] = Object.values(render(data));
  for (const label of ['北材','中材','海材','林某','召回','负责人访谈','不建议买入。','id="src-V"']) assert.ok(html.includes(label));
  assert.ok(html.includes('href="https://example.org/video?a=1&amp;b=2"'));
  const titles = Array.from(html.matchAll(/<h2 [^>]*>([^<]+)<\/h2>/g), m => m[1]);
  assert.deepEqual(titles, ['每股自由现金流能增长多久？','商业模式','行业与护城河','企业文化','管理层','经营记录',
    '利润与现金流','最强反证','估值假设与再投资','每股估值','买入策略','复核条件','资料来源']);
  assert.match(html, /2025-01-01　负责人访谈/);
  research.interviews = ['C'];
  render(data, /文章或视频链接/);
  delete research.interviews;
  const peers = structuredClone(research.peers);
  research.peers[1][0] = data.screening[0].company;
  render(data, /对标公司重复或包含研究对象/);
  research.peers[1][0] = peers[0][0];
  render(data, /对标公司重复或包含研究对象/);
  research.peers = peers;
  research.peers.pop();
  render(data, /对标公司/);
  research.peerNote = '仅有两家可比公司。';
  render(data);
  delete research.buyPlan.reason;
  render(data, /买入策略依据/);
});

test('旧版缺少对标、年度现金或买入计划时，不补造数据和买点', () => {
  const data = sample('annual');
  const {research} = data.screening[0];
  for (const field of ['peers', 'decisions', 'leaders', 'profitCash', 'buyPlan']) delete research[field];
  const [html] = Object.values(render(data));
  assert.match(html, /现有资料没有逐项记录/);
  assert.match(html, /缺少逐年的利润与现金流/);
  assert.match(html, /原记录未单列买入策略/);
  assert.doesNotMatch(html, /考虑买入。/);
});

test('允许空池。文化改判为差后移出，持仓复核与对照不授予入池资格', () => {
  const data = sample('screening');
  data.screening = [data.screening[0]];
  data.screening[0].culture = ['差', '查实重大失信[G]'];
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
  render({...data, screening:[{...row, business:undefined}]}, /评级/);
  for (const field of ['culture','management']) {
    for (const rating of [['优秀','记录[G]'], ['好','口头评价'], ['好','[G]'], ['好','承诺[无效]']]) {
      render({...data, screening:[{...row, [field]:rating}]}, /评级|披露日期/);
    }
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
  for (const title of ['行业与护城河','商业模式','企业文化','管理层','经营记录','利润与现金流','最强反证','每股估值','买入策略','复核条件']) {
    assert.match(report, new RegExp('<h2 [^>]+>' + title + '</h2>'));
  }
  assert.ok(!Object.keys(files).some(name => name.includes('淳材')));
  assert.match(summary, /直接排除。无法估算。新厂/);
  assert.doesNotMatch(summary.match(/<section id="s0"[^>]*>.*?<\/section>/s)[0], /淳材/);
  for (const member of [report, files['衡材/衡材-2026-05-06.html']]) {
    assert.doesNotMatch(member, /现有资料没有逐项记录|缺少逐年的利润与现金流|原记录未单列买入策略/);
    assert.match(member, /逐年对照/);
    assert.match(member, /<h3>折现率怎么定<\/h3>/);
  }
  assert.match(report, /每股折现值 36/);
  assert.match(report, /每股折现值 48/);
  assert.doesNotMatch(report, /恒材|越材|衡材|淳材|id="src-H"/);
  assert.match(report, /经营记录/);
  assert.match(summary, /机会成本/);
  assert.match(summary, /恒材/);
  assert.match(summary, /越材/);
  assert.doesNotMatch(summary, /<h2 [^>]*>经营记录<\/h2>/);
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
  assert.doesNotMatch(one['投研汇总/投研汇总-2026-05-06.html'], /<h2 [^>]+>机会成本/);
  render({...data, screening:[...initial,initial[0]]}, /最新判断/, true);
});

test('一季、一年、重复财年或没有出处的记录不能支持好生意', () => {
  const data = sample('screening');
  const company = data.screening[0];
  for (const history of [undefined, company.history.slice(-1),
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
    assert.match(second[secondKey], /<h3>对照上一版<\/h3>.*变化与原因/s);
    assert.match(second[secondKey], /第 11 章<\/div><h2 [^>]*>买入策略<\/h2>/);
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
    render({...data, screening:[{...item, research:passed.research}]}, /通过初筛/);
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

test('折现率依据写进估值假设，单独列示只改变折现率的结果', () => {
  const data = sample('annual');
  const [html] = Object.values(render(data));
  const model = html.match(/>估值假设与再投资<\/h2>(.*?)<\/section>/s)[1];
  assert.match(model, /<h3>折现率怎么定<\/h3>.*利率基准.*href="#src-F".*风险补偿.*β.*3% \+ 1 × 7% = 10%.*利率变化与局限/s);
  assert.match(html, /9% 时为 52\.22\d*，10% 时为 47，11% 时为 42\.72\d*/);
});

test('归档前核对折现率说明和利率出处，初筛不要求填写估值', () => {
  const data = sample('annual');
  const v = data.screening[0].research.valuation;
  const basis = v.rateBasis;
  delete v.rateBasis;
  assert.deepEqual(render(data, null, true).research, ['安材 X04']);
  render(data, /折现率依据缺少利率基准/);
  for (const field of ['benchmark','risk','calculation','review']) {
    v.rateBasis = {...basis, [field]:' [F] '};
    render(data, /折现率依据缺少/);
  }
  v.rateBasis = {...basis, benchmark:'十年期国债 3%'};
  render(data, /利率基准须有注明日期的出处/);
  data.sources.push({id:'R',date:null,title:'未注明日期的利率',detail:'练习数据'});
  v.rateBasis.benchmark += '[R]';
  render(data, /利率基准须有注明日期的出处/);
});

test('利率试算保留权益调整和终值，接近永续增长率或零时自动缩小幅度', () => {
  const model = {basis:'FCFF', shares:2, adjustment:-10, unit:'元、股',
    base:{flows:[], rate:0.025, terminal:{cash:1, growth:0.02}}};
  const before = structuredClone(model);
  assert.match(rateSensitivity(model), /2\.25% 时为 195，2\.5% 时为 95，2\.75% 时为 61\.666.*高于永续增长率.*0\.25 个百分点/);
  assert.deepEqual(model, before);
  model.base = {flows:[101],rate:0.01,terminal:null};
  assert.match(rateSensitivity(model), /0\.5% 时为 .*1% 时为 45，1\.5% 时为 .*高于零.*0\.5 个百分点/);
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
