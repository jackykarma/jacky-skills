import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { archive, href } from './archive.mjs';
import { checkCashFlow, presentValue, rateSensitivity } from './discount.mjs';

const [, , input, output, directory] = process.argv;
const archiving = output === '--archive';
const planning = output === '--plan';
if (!input || !output || (archiving && !directory) || (!planning && !archiving && extname(output).toLowerCase() !== '.html')) {
  throw new Error('Usage: node render.mjs input.json [--plan | --archive directory | report.html]');
}
const data = JSON.parse((await readFile(input, 'utf8')).replace(/^\uFEFF/, ''));
const batch = data.mode === 'batch' || data.mode === 'company';
if (!planning && batch !== archiving)
  throw new Error('公司研究与名单投研请用 --archive 归档，普通筛选和持仓报告请指定 HTML 文件');
if ((batch || planning) && !Array.isArray(data.screening))
  throw new Error('名单投研需要逐家填写 screening');
if (batch && (data.sections || data.bridge || data.review || data.candidates))
  throw new Error('名单投研只接受各家公司名下的 research，不能混入单独报告');
const asset = file => readFile(new URL('../assets/' + file, import.meta.url), 'utf8');
const [css, navigationScript] = await Promise.all([asset('report.css'), asset('navigation.js')]);
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const requireText = value => {
  if (typeof value !== 'string' || !value.trim()) throw new Error('缺少必要文字或字段类型错误');
  return escape(value);
};
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
if (!validDate(data.asOf)) throw new Error('资料截止日无效');
if (archiving && (!validDate(data.researchDate) || data.researchDate < data.asOf))
  throw new Error('研究日 researchDate 无效或早于资料截止日');
const references = new Set();
const cited = new Set();
const sourceList = (data.sources || []).map(source => {
  const { id, date, url } = source;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id) || references.has(id))
    throw new Error('来源编号无效或重复');
  references.add(id);
  if (date !== null && (!validDate(date) || date > data.asOf))
    throw new Error('来源日期无效或超过研究截止日 ' + id);
  const title = requireText(source.title);
  if (url && !['http:', 'https:'].includes(new URL(url).protocol))
    throw new Error('仅接受 http 或 https 来源');
  const link = url ? `<a href="${escape(url)}" rel="noreferrer">${title}</a>` : title;
  return `<li id="src-${id}"><b>${id}</b><div><strong>${link}</strong>
    <time>${date ?? '披露日期未知'}</time><p>${requireText(source.detail)}</p></div></li>`;
});
if (!sourceList.length) throw new Error('报告须列出材料来源');
const dated = new Set(data.sources.filter(s => s.date !== null).map(s => s.id));
function cite(value) {
  return typeset(value).replace(/\[([A-Za-z0-9_-]+)\]/g, (_, id) => {
    if (!references.has(id)) throw new Error('来源编号不存在 ' + id);
    cited.add(id);
    return `<sup><a href="#src-${id}" aria-label="查看来源 ${id}">${id}</a></sup>`;
  });
}
function typeset(value) {
  return requireText(value).replace(/([0-9]) (?=(?:万|亿)?[元股件倍家年月日天])/g, '$1&nbsp;');
}
const encodePath = file => file.split('/').map(part => part === '.' || part === '..' ? part : encodeURIComponent(part)).join('/');
const localLink = (file, label) => `<a href="${escape(encodePath(file))}">${label}</a>`;
function table(columns, rows, screening, links) {
  if (!columns?.length || !rows?.length) throw new Error('表头或数据缺失');
  const head = columns.map(col => `<th scope="col">${requireText(col)}</th>`).join('');
  const body = rows.map((row, index) => {
    if (row.length !== columns.length) throw new Error('表格列数不符');
    return '<tr>' + row.map((cell, i) => i === 0
      ? `<th scope="row">${links ? localLink(links[index], cite(cell)) : cite(cell)}</th>`
      : `<td data-label="${escape(columns[i])}"><div>${cite(cell)}</div></td>`).join('') + '</tr>';
  }).join('');
  return `<table${screening ? ' class="screening"' : ''}><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
function discountRateBlock(company, basis) {
  const rows = [
    ['利率基准', basis?.benchmark], ['风险补偿', basis?.risk],
    ['折现率计算', basis?.calculation], ['利率变化与局限', basis?.review]
  ];
  const refs = /\[([A-Za-z0-9_-]+)\]/g;
  for (const [label, text] of rows) {
    if (typeof text !== 'string' || !text.replace(refs, '').trim())
      throw new Error(company + ' 折现率依据缺少' + label);
  }
  if (!Array.from(basis.benchmark.matchAll(refs), m => m[1]).some(id => dated.has(id)))
    throw new Error(company + ' 折现率的利率基准须有注明日期的出处');
  return {title:'折现率怎么定', columns:['项目', '取值与依据'], rows};
}
function businessBlocks(company, analysis) {
  const questions = [
    ['customer', '客户为什么愿意持续付费？'],
    ['cash', '留下的自由现金流够不够多？'],
    ['durability', '为什么能持续留下这笔钱？'],
    ['tenYears', '未来 10 年，每股自由现金流能比今天多吗？'],
    ['twentyYears', '第 20 年，每股自由现金流还能超过第 10 年吗？']
  ];
  const refs = /\[([A-Za-z0-9_-]+)\]/g;
  return questions.map(([key, title]) => {
    const value = analysis?.[key];
    const paragraphs = Array.isArray(value) ? value : [value];
    if (!paragraphs.length || paragraphs.some(p => typeof p !== 'string' || !p.replace(refs, '').trim()))
      throw new Error(company + ' 商业模式缺少分析，需回答“' + title + '”');
    if (!Array.from(paragraphs.join(' ').matchAll(refs), m => m[1]).some(id => dated.has(id)))
      throw new Error(company + ' 商业模式中“' + title + '”须有注明日期的出处');
    return {title, paragraphs};
  });
}
function companyChapters({company, business, culture, management, history, historyNote, cycle, research}) {
  if (!research?.valuation) throw new Error(company + ' 缺少深研或估值结论');
  const {valuation, action} = research;
  if (Object.hasOwn(valuation, 'gap'))
    throw new Error(company + ' 无法折现须直接排除，更新 dcf 并移除 research');
  const estimates = [
    ['估值依据', valuation.method], ['保守情景', valuation.conservative],
    ['基准情景', valuation.base], ['敏感性', valuation.sensitivity], ['价格判断', valuation.price]
  ];
  for (const [label, value] of estimates) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(company + ' 缺少' + label);
  }
  const conservative = presentValue(valuation.model, 'conservative');
  const base = presentValue(valuation.model, 'base');
  if (conservative.value > base.value) throw new Error(company + ' 保守价值高于基准价值，请核对情景');
  function finding(title, text, rating) {
    if (typeof text !== 'string' || !text.trim()) throw new Error(company + ' 缺少' + title);
    return {title, rating, paragraphs:[text]};
  }
  function facts(title, columns, rows, note) {
    if (!Array.isArray(rows) || !rows.length) {
      if (rows !== undefined) throw new Error(company + ' 缺少' + title + '记录');
      return {title, paragraphs:[note || '现有资料没有逐项记录，仍待核实。']};
    }
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== columns.length)
        throw new Error(company + ' 的' + title + '列数不符');
      if (!row.some(cell => /\[[A-Za-z0-9_-]+\]/.test(cell)))
        throw new Error(company + ' 的' + title + '每行须标明来源');
    }
    return {title, columns, rows, screening:true, paragraphs:note ? [note] : []};
  }

  const {peers, peerNote, decisions, leaders, interviews, profitCash, buyPlan} = research;
  const businessChapter = finding('商业模式', research.business, business);
  if (research.businessAnalysis === undefined) {
    businessChapter.paragraphs.push('原记录未分开论证现金是否充足、为何能持续，以及未来两个十年的增长依据。');
  } else {
    businessChapter.blocks = businessBlocks(company, research.businessAnalysis);
  }
  const competition = finding('行业与护城河', research.industry);
  const moat = finding('护城河判断', research.moat);
  if (peers !== undefined) {
    if (!Array.isArray(peers) || peers.length > 4 || (peers.length < 3 && !peerNote?.trim()))
      throw new Error(company + ' 请选 3 至 4 家对标公司，不足时说明原因');
    const key = name => requireText(name).trim().toLowerCase();
    const names = peers.map(row => key(row?.[0]));
    if (names.includes(key(company)) || new Set(names).size !== names.length)
      throw new Error(company + ' 对标公司重复或包含研究对象');
  }
  competition.blocks = [
    facts('主要竞争者', ['对标公司', '可比业务与差异', '经营证据', '对本公司的威胁'], peers, peerNote),
    moat
  ];
  const cultureChapter = finding('企业文化', research.culture, culture);
  cultureChapter.blocks = [facts('决策、失误与纠正', ['时间与事件', '当时的选择', '谁承担代价', '结果与后续'], decisions)];
  const team = research.management === undefined ? {title:'管理层', rating:management}
    : finding('管理层', research.management, management);
  team.blocks = [facts('关键人物与履职记录', ['姓名与职务', '经历与分工', '谈话与行动', '结果与待查事项'], leaders)];
  if (interviews !== undefined) {
    if (!Array.isArray(interviews) || !interviews.length || new Set(interviews).size !== interviews.length)
      throw new Error(company + ' 访谈来源须按编号列出且不能重复');
    team.blocks.push({title:'文章、谈话与视频', interviews});
  }

  const years = history.slice(-10);
  const track = {title:'经营记录', paragraphs:[cycle],
    columns:['完整财年', '客户与净价', '维持经营后现金', '资本回报'],
    rows:years.map(([year, ...row]) => [String(year), ...row]), screening:true};
  if (historyNote) track.paragraphs.push(historyNote);
  else if (years.length < 10) track.paragraphs.push('现有记录覆盖 ' + years.length + ' 个完整财年，更早年份未核实。');
  const cash = finding('利润与现金流', research.cash);
  const recent = years.slice(-5);
  if (profitCash !== undefined) {
    if (!Array.isArray(profitCash) || profitCash.length !== recent.length)
      throw new Error(company + ' 利润与现金流须覆盖最近五个完整财年，不足五年则列全');
    profitCash.forEach((row, i) => {
      if (!Array.isArray(row) || row.length !== 6 || row[0] !== recent[i][0])
        throw new Error(company + ' 利润与现金流须逐年对齐经营记录，并列出变化原因');
      checkAnnualFacts(company, row);
    });
    cash.blocks = [facts('逐年对照', ['财年','净利润','经营现金净额','资本开支','自由现金流','差异与变化原因'],
      profitCash.map(([year, ...cells]) => [String(year), ...cells]), research.cashNote)];
  } else {
    cash.paragraphs.push('缺少逐年的利润与现金流对照，不能据此判断趋势。');
  }
  const strategy = {title:'买入策略'};
  if (buyPlan === undefined) {
    strategy.paragraphs = ['原记录未单列买入策略，不能单凭估值决定买入。'];
  } else {
    if (!['考虑买入','等待','不建议买入','暂无法判断'].includes(buyPlan?.decision))
      throw new Error(company + ' 买入策略缺少有效的当前选择');
    strategy.paragraphs = [buyPlan.decision + '。' + checkText(buyPlan.reason, '买入策略依据')];
    strategy.columns = ['条件', '判断与行动'];
    strategy.rows = [['价格与经营条件', checkText(buyPlan.conditions, '买入条件')],
      ['停止或重估', checkText(buyPlan.stop, '停止或重估条件')]];
  }
  function checkText(value, label) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(company + ' 缺少' + label);
    return value;
  }

  return [
    businessChapter, competition, cultureChapter, team, track, cash,
    finding('最强反证', research.risk),
    {title:'估值假设与再投资', paragraphs:[valuation.method, valuation.conservative, valuation.base],
      blocks:[discountRateBlock(company, valuation.rateBasis)]},
    {title:'每股估值', columns:['情景与报价', '估值参考与价格判断'], rows:[
      ['保守情景', conservative.detail], ['基准情景', base.detail],
      ['折现率变化', rateSensitivity(valuation.model)], ...estimates.slice(3)
    ]},
    strategy, finding('复核条件', action)
  ];
}
// 观察期用财年，引用用披露日期。一份年报可以包含多个完整财年的可比数据。
function checkAnnualFacts(company, [year, ...facts]) {
  const refs = /\[([A-Za-z0-9_-]+)\]/g;
  for (const fact of facts) {
    cite(fact);
    if (!fact.replace(refs, '').trim()) throw new Error(company + ' 缺少年度经营事实或原因');
  }
  const sources = [...facts.join(' ').matchAll(refs)].map(m => m[1]);
  if (!data.sources.some(s => sources.includes(s.id) && s.date && Number(s.date.slice(0,4)) >= year))
    throw new Error(company + ' ' + year + ' 财年缺少可核查的年度出处');
}
function checkHistory({company, business, history, historyNote, cycle}) {
  if (business[0] !== '好') return;
  if (!Array.isArray(history) || history.length < 2)
    throw new Error(company + ' 需列最近十个完整财年，历史短则列全并说明范围，单年不足以判好');
  if (historyNote !== undefined) cite(historyNote);
  let last;
  for (const row of history) {
    if (!Array.isArray(row) || row.length !== 4 || !Number.isInteger(row[0]) ||
        row[0] < 1000 || row[0] > Number(data.asOf.slice(0,4)) || (last && row[0] !== last + 1))
      throw new Error(company + ' 需要按顺序列出连续完整财年');
    checkAnnualFacts(company, row);
    last = row[0];
  }
  if (!cycle?.trim()) throw new Error(company + ' 缺少跨年度判断与逆风期检验');
  cite(cycle);
}

const qualified = [];
function screeningChapters(records) {
  if (!Array.isArray(records)) throw new Error('screening 必须是筛选记录数组');
  const ratings = ['好', '一般', '差', '证据不足', '未查'];
  function assess(item) {
    if (!Array.isArray(item) || item.length !== 2 || !ratings.includes(item[0]))
      throw new Error('请为商业模式、企业文化和管理层填写有效的评级和依据');
    const [grade, evidence] = item;
    requireText(evidence);
    const cites = /\[([A-Za-z0-9_-]+)\]/g;
    if (grade === '好' && (!evidence.replace(cites, '').trim() ||
        !Array.from(evidence.matchAll(cites), m => m[1]).some(id => dated.has(id))))
      throw new Error('判为“好”须有事实说明及已注明披露日期的来源');
    return grade + '。' + evidence;
  }
  const pool = [], pending = [], declined = [];
  const seen = new Set();
  for (const item of records) {
    // 旧记录可能没有单列管理层。缺项保留为未查，不能据此推断好坏。
    const {company, business, culture = ['未查','尚无企业文化记录。'],
      management = ['未查','尚无管理层记录。'], next, research} = item;
    const record = {...item, culture, management};
    const name = requireText(company).trim();
    if (seen.has(name)) throw new Error('每家公司只保留本轮的最新判断 ' + name);
    seen.add(name);
    const row = [company, assess(business), assess(culture), assess(management)];
    checkHistory(record);
    if (business[0] === '好') row[1] += '（' + record.history[0][0] + ' 至 ' + record.history.at(-1)[0] + ' 财年）';
    const cashFlow = checkCashFlow(record, dated);
    const veto = [culture[0] === '差' && '企业文化', management[0] === '差' && '管理层'].filter(Boolean);
    // 已有否决依据时可以停止调查。只在有望入池时把漏填折现依据列为排除原因。
    const eligible = business[0] === '好' && !veto.length;
    const cashRejected = !cashFlow.ok && (record.dcf !== undefined || eligible);
    const passed = eligible && cashFlow.ok;
    const reasons = [];
    if (veto.length) reasons.push(veto.join('和') + '判为“差”。');
    if (cashRejected || cashFlow.ok) reasons.push(cashFlow.reason);
    requireText(next);
    row.push((veto.length || cashRejected ? '直接排除。' : '') + [...reasons, next].join(' '));
    if (research !== undefined && (!passed || !batch))
      throw new Error(company + ' 仅通过初筛的公司可在归档模式附加深研与估值。请核对折现依据、商业模式及文化和管理层的评级');
    if (passed) {
      pool.push(row);
      qualified.push(record);
    } else if (cashRejected || veto.length || ['一般', '差'].includes(business[0])) declined.push(row);
    else pending.push(row);
  }
  if (planning) {
    for (const row of [...pool, ...pending, ...declined]) row.forEach(cite);
    const names = rows => rows.map(([name]) => name);
    console.log(JSON.stringify({research:names(pool), pending:names(pending), declined:names(declined)}));
    return [];
  }
  const group = (title, rows, action) => ({
    title: title + '（' + rows.length + ' 家）', screening:true,
    ...(rows.length ? {columns:['公司', '商业模式', '企业文化', '管理层', action], rows}
      : {paragraphs:['本轮候选池为空，暂不安排深研。']})
  });
  const result = [group(batch ? '通过初筛' : '公司候选池', pool, batch ? '研究结论' : '深研重点')];
  if (pending.length) result.push(group('池外待核实', pending, '待补证据'));
  if (declined.length) result.push(group('本轮不入池', declined, '排除理由或复核条件'));
  return result;
}
function bridge({title, unit, steps, note, result = '最终余额'}) {
  if (!Array.isArray(steps) || steps.length < 2) throw new Error('变化图须含起点和至少一项变动');
  let balance = 0;
  const bars = steps.map(([name, n], i) => {
    if (!Number.isFinite(n) || !Number.isFinite(balance + n)) throw new Error('图表数值无效');
    const start = balance;
    balance += n;
    return { name, start, end: balance, n, total: !i };
  });
  bars.push({ name: result, start: 0, end: balance, n: balance, total: true });
  const lo = Math.min(0, ...bars.map(b => b.end));
  const span = Math.max(0, ...bars.map(b => b.end)) - lo || 1;
  const number = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 6});
  const plot = bars.map(({name, start, end, n, total}) => {
    const left = 100 * (Math.min(start, end) - lo) / span;
    const width = 100 * Math.abs(n) / span;
    const shown = (n > 0 && !total ? '+' : '') + number.format(n);
    return `<div class="bar ${total ? 'total' : n < 0 ? 'out' : 'in'}">
      <span>${requireText(name)}</span><i aria-hidden="true" style="--zero:${-100 * lo / span}%">
      <b style="left:${left}%;width:${width}%"></b></i><span>${shown}</span></div>`;
  }).join('');
  return `<figure><figcaption>${requireText(title)}<small>${requireText(unit)}</small></figcaption>
    ${plot}<p>${cite(note)}</p></figure>`;
}
const chapters = data.screening === undefined ? [] : screeningChapters(data.screening);
if (archiving) await archive(directory, data, qualified, renderArchivePage);
else if (!planning) await writeReport();

async function writeReport() {
  // 旧版的“开始深研”没有筛选依据，不能据此入池。
  if (data.review !== undefined && data.candidates !== undefined)
    throw new Error('请将旧版 candidates 分别迁移到 screening 或 review，避免重复列示');
  const review = data.review ?? data.candidates ?? [];
  if (!Array.isArray(review) || review.some(row => !Array.isArray(row) ||
      !['优先复核', '仅作对照'].includes(row[1])))
    throw new Error('持仓与对照表只接受优先复核或仅作对照。候选公司请改用 screening，分别填写商业模式、企业文化和管理层。');
  if (review.length) chapters.push({
    title: '持仓与对照公司', columns: ['公司', '安排', '判断依据', '下一步'], rows: review
  });
  chapters.push(...(data.sections || []));
  const html = renderPage(data, chapters);
  await mkdir(dirname(output), {recursive:true});
  await writeFile(output, html, {encoding:'utf8', flag:'wx'});
  console.log(output);
}

function opportunityChapters(members, fromPath) {
  const {basis, choice, tradeoff, reverse} = data.opportunity || {};
  if (![basis, choice, tradeoff, reverse].every(value => typeof value === 'string' && value.trim()))
    throw new Error('多家公司通过时，汇总须说明机会成本、可比口径、取舍与改判条件');
  const rows = members.map(({record:{company, research}}) => {
    const {quality, price, returns} = research.comparison || {};
    if (!quality?.trim()) throw new Error(company + ' 缺少经营质量比较');
    if (!price?.trim() || !returns?.trim()) throw new Error(company + ' 缺少价格与回报比较');
    return [company, quality, price, returns];
  });
  return [
    {title:'机会成本', paragraphs:[basis], columns:['公司报告', '经营质量', '报价与价值', '保守与基准回报'],
      rows, screening:true, links:members.map(m => href(fromPath, m.path))},
    {title:'同一笔钱，怎么选？', paragraphs:[choice, tradeoff, reverse]}
  ];
}

function renderArchivePage(page, members, summary) {
  if (!page.record) {
    const comparisons = members.length > 1 ? opportunityChapters(members, page.path) : [];
    const [pool, ...others] = chapters;
    const linkedPool = {...pool, links:members.map(m => href(page.path, m.path))};
    return renderPage(data, [...comparisons, linkedPool, ...others], page);
  }
  const {company, next, research, dcf} = page.record;
  const findings = companyChapters(page.record);
  const navigation = [];
  if (summary) navigation.push(localLink(href(page.path, summary.path), '← 本轮投研汇总'));
  const sections = [];
  const {longTerm} = research;
  // 旧记录只有折现依据，不据此推断每股现金能长期增长。
  if (longTerm !== undefined) {
    const rows = [
      ['经营能否持续', longTerm?.operations],
      ['管理层如何用钱', longTerm?.reinvestment],
      ['增长能维持多久', longTerm?.duration],
      ['多付一点值得吗', longTerm?.price]
    ];
    for (const [label, value] of [['长期判断', longTerm?.conclusion], ...rows]) {
      if (typeof value !== 'string' || !value.trim()) throw new Error(company + ' 缺少' + label);
    }
    sections.push({title:'每股自由现金流能增长多久？', paragraphs:[dcf[1]],
      columns:['长期持有的问题', '证据与判断'], rows});
  }
  const recordDecision = longTerm ? longTerm.conclusion + ' ' + next : next;
  if (page.previous) {
    navigation.push(localLink(href(page.path, page.previous.path), '查看上一版'));
    const previous = page.previous;
    const comparison = {title:'对照上一版', columns:['复核项目', '判断与依据'], rows:[
      ['上版截至 ' + previous.asOf, previous.decision],
      ['本次判断', recordDecision],
      ...(research.changes ? [['变化与原因', research.changes]] : [])
    ]};
    if (longTerm) sections[0].blocks = [comparison];
    else sections.push(comparison);
  }
  sections.push(...findings);
  const intro = {...data, title:company + ' 投资研究', subject:research.subject, recordDecision,
    decision:longTerm?.conclusion ?? next, summary:longTerm ? next : dcf[1], scope:research.scope};
  const links = navigation.length ? '<div class="related">' + navigation.join('') + '</div>' : '';
  return renderPage(intro, sections, page, links);
}

function renderPage(data, chapters, page, links = '') {
  cited.clear();
  if (!chapters.length) throw new Error('缺少报告正文');
  const contents = [...chapters, {title:'资料来源'}].map(({title}, i) => ({
    id:i === chapters.length ? 'sources' : 's' + i, no:String(i + 1).padStart(2, '0'), title:requireText(title)
  }));
  const nav = contents.map(({id, no, title}) =>
    `<a href="#${id}"><span>${no}</span>${title}</a>`).join('');
  const ratings = page?.record && chapters.filter(chapter => chapter.rating).map(({title, rating}) =>
    `<div><dt>${requireText(title)}</dt><dd>${requireText(rating[0])}</dd></div>`).join('');
  // 先处理首页和各章的引用，再筛出这篇报告用到的来源。
  const lead = `<div class="lead${data.bridge ? ' split' : ''}"><div class="intro">
    <div class="subject">${requireText(data.subject)}</div>
    <h1>${typeset(data.title)}</h1><p class="decision">${cite(data.decision)}</p>
    <p>${cite(data.summary)}</p>${ratings ? '<dl class="ratings">' + ratings + '</dl>' : ''}
    </div>${data.bridge ? bridge(data.bridge) : ''}</div>
    <p class="scope">${cite(data.scope)}</p>`;
  function interviewLinks(ids) {
    return '<div class="reading">' + ids.map(id => {
      const source = data.sources.find(s => s.id === id);
      if (!source?.url) throw new Error('访谈须有可核实的文章或视频链接 ' + id);
      cited.add(id);
      return `<a href="${escape(source.url)}" target="_blank" rel="noreferrer">${source.date ? source.date + '　' : ''}${requireText(source.title)} ↗</a>`;
    }).join('') + '</div>';
  }
  function chapterBody({title, rating, paragraphs = [], columns, rows, screening, links, blocks = [], interviews}) {
    if (!rating && !paragraphs.length && !rows?.length && !interviews) throw new Error('正文为空 ' + title);
    const assessment = rating ? `<p class="assessment"><strong>${requireText(rating[0])}</strong>${cite(rating[1])}</p>` : '';
    return assessment + paragraphs.map(text => `<p>${cite(text)}</p>`).join('') +
      (rows || columns ? table(columns, rows, screening, links) : '') +
      (interviews ? interviewLinks(interviews) : '') +
      blocks.map(block => `<h3>${requireText(block.title)}</h3>${chapterBody(block)}`).join('');
  }
  const body = contents.map(({id, no, title}, i) => {
    const content = id === 'sources'
      ? '<ol>' + sourceList.filter((_, j) => !page || cited.has(data.sources[j].id)).join('') + '</ol>'
      : chapterBody(chapters[i]);
    return `<section id="${id}" class="chapter" aria-labelledby="title-${id}">
      <div class="folio">第 ${no} 章</div><h2 id="title-${id}">${title}</h2>
      ${content}</section>`;
  }).join('\n');
  const state = page ? encodeURIComponent(JSON.stringify({
    asOf:data.asOf, id:page.id,
    decision:(page.record ? data.recordDecision : data.decision).replace(/\[[A-Za-z0-9_-]+\]/g, '')
  })) : '';
  const stamp = page ? `<time datetime="${data.researchDate}">研究日 ${data.researchDate}${page.version ? ' · ' + page.version : ''}</time>` : '';
  return `<!DOCTYPE html>
<!-- 投资研究报告 | investing-report | 离线单文件 -->
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
${page ? `<meta name="report-state" content="${state}">` : ''}
<title>${requireText(data.title)} · ${page ? data.researchDate + (page.version ? ' ' + page.version : '') : data.asOf}</title>
<style>${css}</style></head>
<body id="top"><a class="skip" href="#report">跳到正文</a>
<header class="mast"><div class="mast-in">
<strong><svg aria-hidden="true" width="30" height="28" viewBox="0 0 30 28" fill="currentColor">
<path d="M1 4h6v20H1zm10 5h6v15h-6zM21 0h6v24h-6z"/></svg>投资研究笔记</strong>
<div class="dates">${stamp}<time datetime="${data.asOf}">资料截至 ${data.asOf}</time></div>
<button class="print" type="button" onclick="window.print()">打印报告</button>
<button class="menu" type="button" aria-controls="outline" aria-expanded="false">目录</button>
</div><div class="progress"></div></header>
<div class="layout">
<nav class="outline" id="outline" aria-label="报告目录">
<div>报告目录</div><a href="#top">研究摘要</a>${nav}</nav>
<main id="report">${links}${lead}${body}
<footer><span>${requireText(data.subject)}</span><a href="#top">返回页首 ↑</a></footer></main>
</div><script>${navigationScript}</script></body></html>\n`;
}
