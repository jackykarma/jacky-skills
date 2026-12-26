import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { archive, href } from './archive.mjs';
import { checkCashFlow, presentValue } from './discount.mjs';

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
const css = await readFile(new URL('../assets/report.css', import.meta.url), 'utf8');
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
function cite(value) {
  return typeset(value).replace(/\[([A-Za-z0-9_-]+)\]/g, (_, id) => {
    if (!references.has(id)) throw new Error('来源编号不存在 ' + id);
    cited.add(id);
    return `<sup><a href="#src-${id}" aria-label="查看来源 ${id}">${id}</a></sup>`;
  });
}
function typeset(value) {
  return requireText(value).replace(/([0-9]) (?=(?:万|亿)?[元股件倍家年月日])/g, '$1&nbsp;');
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
function companyChapters(company, research) {
  if (!research?.valuation) throw new Error(company + ' 缺少深研或估值结论');
  const {industry, business, culture, moat, cash, risk, valuation, action} = research;
  const findings = [
    ['行业与对手', industry], ['商业模式', business], ['企业文化', culture],
    ['护城河', moat], ['股东现金', cash], ['最强反证', risk]
  ];
  if (Object.hasOwn(valuation, 'gap'))
    throw new Error(company + ' 无法折现须直接排除，更新 dcf 并移除 research');
  const estimates = [
    ['估值依据', valuation.method], ['保守情景', valuation.conservative],
    ['基准情景', valuation.base], ['敏感性', valuation.sensitivity], ['价格判断', valuation.price]
  ];
  estimates.push(['复核条件', action]);
  for (const [label, value] of [...findings, ...estimates]) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(company + ' 缺少' + label);
  }
  const conservative = presentValue(valuation.model, 'conservative');
  const base = presentValue(valuation.model, 'base');
  if (conservative.value > base.value) throw new Error(company + ' 保守价值高于基准价值，请核对情景');
  estimates[1][1] += ' ' + conservative.detail;
  estimates[2][1] += ' ' + base.detail;
  return [
    {title: company + ' 的生意', columns:['问题', '调查结论与依据'], rows:findings},
    {title: company + ' 的估值', columns:['判断', '依据与条件'], rows:estimates}
  ];
}
// 观察期用财年，引用用披露日期。一份年报可以包含多个完整财年的可比数据。
function checkHistory({company, business, history, cycle}) {
  if (business[0] !== '好') return;
  if (!Array.isArray(history) || history.length < 5)
    throw new Error(company + ' 商业模式判好需要至少五个完整财年的证据，材料不够请改为证据不足');
  let last;
  for (const row of history) {
    if (!Array.isArray(row) || row.length !== 4 || !Number.isInteger(row[0]) ||
        row[0] < 1000 || row[0] > Number(data.asOf.slice(0,4)) || (last && row[0] !== last + 1))
      throw new Error(company + ' 需要按顺序列出连续完整财年');
    const [year, ...facts] = row;
    const refs = /\[([A-Za-z0-9_-]+)\]/g;
    for (const fact of facts) {
      cite(fact);
      if (!fact.replace(refs, '').trim()) throw new Error(company + ' 缺少年度经营事实');
    }
    const sources = [...facts.join(' ').matchAll(refs)].map(m => m[1]);
    if (!data.sources.some(s => sources.includes(s.id) && s.date && Number(s.date.slice(0,4)) >= year))
      throw new Error(company + ' ' + year + ' 财年缺少可核查的年度出处');
    last = year;
  }
  if (!cycle?.trim()) throw new Error(company + ' 缺少跨年度判断与逆风期检验');
  cite(cycle);
}

const qualified = [];
function screeningChapters(records) {
  if (!Array.isArray(records)) throw new Error('screening 必须是筛选记录数组');
  const dated = new Set(data.sources.filter(s => s.date !== null).map(s => s.id));
  const ratings = ['好', '一般', '差', '证据不足', '未查'];
  function assess(item) {
    if (!Array.isArray(item) || item.length !== 2 || !ratings.includes(item[0]))
      throw new Error('商业模式与企业文化都须填写有效的评级和依据');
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
  for (const record of records) {
    const {company, business, culture, next, research} = record;
    const name = requireText(company).trim();
    if (seen.has(name)) throw new Error('每家公司只保留本轮的最新判断 ' + name);
    seen.add(name);
    const row = [company, assess(business), assess(culture), next];
    checkHistory(record);
    if (business[0] === '好') row[1] += '（' + record.history[0][0] + ' 至 ' + record.history.at(-1)[0] + ' 财年）';
    const grades = [business[0], culture[0]];
    const quality = grades.every(g => g === '好');
    const cashFlow = checkCashFlow(record, dated);
    const excluded = !cashFlow.ok && (quality || record.dcf !== undefined);
    const passed = quality && cashFlow.ok;
    if (excluded) row[3] = '直接排除。' + cashFlow.reason + (record.dcf ? ' ' + next : '');
    else if (passed) row[3] = cashFlow.reason + ' ' + next;
    if (research !== undefined && (!passed || !batch))
      throw new Error(company + ' 只有两项均为好且有折现依据的公司才能附加深研与估值');
    if (passed) {
      pool.push(row);
      qualified.push(record);
    } else if (excluded || grades.some(g => g === '一般' || g === '差')) declined.push(row);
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
    ...(rows.length ? {columns:['公司', '商业模式', '企业文化', action], rows}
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
  // 兼容旧版持仓与对照表。旧版的“开始深研”没有两项依据，不能据此入池。
  if (data.review !== undefined && data.candidates !== undefined)
    throw new Error('请将旧版 candidates 分别迁移到 screening 或 review，避免重复列示');
  const review = data.review ?? data.candidates ?? [];
  if (!Array.isArray(review) || review.some(row => !Array.isArray(row) ||
      !['优先复核', '仅作对照'].includes(row[1])))
    throw new Error('持仓与对照表只接受优先复核或仅作对照。候选公司请改用 screening，分别填写商业模式与企业文化。');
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
  const {company, business, culture, history, cycle, next, research, dcf} = page.record;
  const findings = companyChapters(company, research);
  const navigation = [];
  if (summary) navigation.push(localLink(href(page.path, summary.path), '← 本轮投研汇总'));
  const sections = [];
  if (page.previous) {
    navigation.push(localLink(href(page.path, page.previous.path), '查看上一版'));
    const previous = page.previous;
    sections.push({title:'对照上一版', columns:['复核项目', '判断与依据'], rows:[
      ['上版截至 ' + previous.asOf, previous.decision],
      ['本次判断', next],
      ...(research.changes ? [['变化与原因', research.changes]] : [])
    ]});
  }
  sections.push({
    title:'历年经营记录', paragraphs:[cycle],
    columns:['完整财年', '客户与净价', '维持经营后现金', '资本回报'],
    rows:history.map(([year, ...row]) => [String(year), ...row]), screening:true
  }, ...findings);
  const intro = {...data, title:company + ' 投资研究', subject:research.subject,
    decision:next, summary:dcf[1] + ' ' + business[1] + culture[1], scope:research.scope};
  const links = navigation.length ? '<div class="related">' + navigation.join('') + '</div>' : '';
  return renderPage(intro, sections, page, links);
}

function renderPage(data, chapters, page, links = '') {
  cited.clear();
  if (!chapters.length) throw new Error('缺少报告正文');
  const nav = chapters.map(({title}, i) => `<a href="#s${i}">${requireText(title)}</a>`).join('');
  const body = chapters.map(({title, paragraphs = [], columns, rows, screening, links}, i) => {
    if (!paragraphs.length && !rows?.length) throw new Error('正文为空 ' + title);
    return `<section id="s${i}"><h2>${requireText(title)}</h2>
${paragraphs.length ? '      ' : ''}${paragraphs.map(text => `<p>${cite(text)}</p>`).join('')}
      ${rows || columns ? table(columns, rows, screening, links) : ''}</section>`;
  }).join('');
  const state = page ? encodeURIComponent(JSON.stringify({
    asOf:data.asOf, decision:data.decision.replace(/\[[A-Za-z0-9_-]+\]/g, ''), id:page.id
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
<body id="top"><div class="page">
<header><strong><svg aria-hidden="true" width="30" height="28" viewBox="0 0 30 28" fill="currentColor">
<path d="M1 4h6v20H1zm10 5h6v15h-6zM21 0h6v24h-6z"/></svg>投资研究笔记</strong>
<div class="dates">${stamp}<time datetime="${data.asOf}">资料截至 ${data.asOf}</time></div>
<button type="button" onclick="window.print()">打印报告</button></header>
<main>${links}<div class="lead${data.bridge ? ' split' : ''}"><div class="intro">
<div class="subject">${requireText(data.subject)}</div>
<h1>${typeset(data.title)}</h1><p class="decision">${cite(data.decision)}</p>
<p>${cite(data.summary)}</p></div>${data.bridge ? bridge(data.bridge) : ''}</div>
<p class="scope">${cite(data.scope)}</p>
<nav aria-label="报告目录">${nav}<a href="#sources">资料来源</a></nav>
${body}<section id="sources"><h2>资料来源</h2><ol>${sourceList.filter((_,i) => !page || cited.has(data.sources[i].id)).join('')}</ol></section></main>
<footer><span>${requireText(data.subject)}</span><a href="#top">返回页首 ↑</a></footer>
</div></body></html>\n`;
}
