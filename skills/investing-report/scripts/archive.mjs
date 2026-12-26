import { mkdir, readdir, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';

// 公司代码不随简称变更。目录和文件名使用公司名，上一版按稳定 id 查找。
function companyKey(record) {
  if (typeof record.id !== 'string' || !/^[a-z0-9][a-z0-9.-]{0,47}$/i.test(record.id))
    throw new Error(record.company + ' 缺少稳定的公司 id 或格式无效');
  return record.id.toUpperCase();
}

function label(record, id) {
  const name = record.company.trim().replace(/[\\/:*?"<>|\x00-\x1f_]+/g, '-');
  const short = name.toUpperCase().endsWith(' ' + id) ? name.slice(0, -id.length - 1) : name;
  return Array.from(short || id).slice(0, 48).join('');
}

function parseReport(folder, file) {
  const match = file.match(/^(.+)-(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.html$/);
  if (!match || match[1] !== folder) return;
  const revision = match[3] ? Number(match[3]) : 1;
  if (!Number.isSafeInteger(revision) || revision < 1) return;
  return {date: match[2], revision};
}

async function listReports(directory) {
  const reports = [];
  let entries;
  try {
    entries = await readdir(directory, {withFileTypes: true});
  } catch (error) {
    if (error.code === 'ENOENT') return reports;
    throw error;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    for (const file of await readdir(join(directory, entry.name))) {
      const parsed = parseReport(entry.name, file);
      if (parsed) reports.push({folder: entry.name, file, path: join(directory, entry.name, file), ...parsed});
    }
  }
  return reports;
}

function historyOf(reports, id, folder, date) {
  return reports.filter(report => report.date <= date && (report.id ? report.id === id : report.folder === folder))
    .sort((a, b) => b.date.localeCompare(a.date) || b.revision - a.revision);
}

// 历史复盘只读取当时可用的上一版。旧结论按纯文本显示，出处留在原报告里。
async function findPrevious(history, asOf) {
  for (const report of history) {
    const html = await readFile(report.path, 'utf8');
    const match = html.match(/<meta name="report-state" content="([^"]+)">/);
    if (!match) continue;
    const state = JSON.parse(decodeURIComponent(match[1]));
    if (state.asOf <= asOf) return {...report, asOf: state.asOf, decision: state.decision};
  }
}

export function href(fromPath, toPath) {
  return relative(dirname(fromPath), toPath).split(sep).join('/');
}

export async function archive(directory, data, records, render) {
  const date = data.researchDate;
  const single = data.mode === 'company';
  if (single && data.screening.length !== 1) throw new Error('单公司研究只能有一条记录');
  if (!records.length) return;
  const ids = records.map(companyKey);
  if (new Set(ids).size !== ids.length) throw new Error('公司 id 重复，请合并同一主体的研究');
  const folders = records.map((record, i) => label(record, ids[i]));
  if (new Set(folders).size !== folders.length) throw new Error('公司名重复，请区分各家目录');
  if (folders.includes('投研汇总')) throw new Error('公司名不能与汇总目录相同');
  await mkdir(directory, {recursive: true});
  const reports = await listReports(directory);
  for (const report of reports) {
    if (report.id) continue;
    const html = await readFile(report.path, 'utf8');
    const match = html.match(/<meta name="report-state" content="([^"]+)">/);
    if (!match) continue;
    report.id = JSON.parse(decodeURIComponent(match[1])).id;
  }
  async function allocate(id, folder) {
    const history = historyOf(reports, id, folder, date);
    const sameDay = history.filter(report => report.date === date);
    const revision = sameDay.length ? Math.max(...sameDay.map(report => report.revision)) + 1 : 1;
    if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('版本号超出范围');
    const file = revision === 1 ? folder + '-' + date + '.html' : folder + '-' + date + '-' + revision + '.html';
    const path = join(directory, folder, file);
    const previous = id === '投研汇总' ? undefined : await findPrevious(history, data.asOf);
    return {id, folder, file, path, revision, version: revision === 1 ? '' : String(revision), previous};
  }
  const members = await Promise.all(records.map(async (record, i) => ({
    record, ...await allocate(ids[i], folders[i])
  })));
  const summary = single ? undefined : await allocate('投研汇总', '投研汇总');
  // 先验证并生成全部页面，再独占写入。失败时仅撤回本次新建的文件。
  const pages = [...members, ...(summary ? [summary] : [])].map(page => ({
    path: page.path, folder: page.folder, html: render(page, members, summary)
  }));
  const created = [];
  const createdDirs = [];
  try {
    for (const page of pages) {
      const folder = dirname(page.path);
      try {
        await mkdir(folder);
        createdDirs.push(folder);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
      await writeFile(page.path, page.html, {encoding: 'utf8', flag: 'wx'});
      created.push(page.path);
    }
  } catch (error) {
    await Promise.allSettled(created.map(path => unlink(path)));
    await Promise.allSettled(createdDirs.map(path => rmdir(path)));
    throw error;
  }
  for (const path of created) console.log(path);
}
