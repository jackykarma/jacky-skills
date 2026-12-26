import { mkdir, readdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';

// 公司代码不随简称变更。每家公司的序号在研究日当天独立递增。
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

function versions(files, id, date) {
  const list = [];
  for (const file of files) {
    const match = file.match(/^([^_]+)(?:_[^_]+)?_(\d{4}-\d{2}-\d{2})_v(\d+)\.html$/i);
    if (match && match[1].toUpperCase() === id && match[2] <= date)
      list.push({file, date:match[2], number:Number(match[3])});
  }
  return list.sort((a,b) => b.date.localeCompare(a.date) || b.number - a.number);
}

// 历史复盘只读取当时可用的上一版。旧结论按纯文本显示，出处留在原报告里。
async function findPrevious(directory, history, asOf) {
  for (const {file} of history) {
    const html = await readFile(join(directory, file), 'utf8');
    const match = html.match(/<meta name="report-state" content="([^"]+)">/);
    if (!match) continue;
    const state = JSON.parse(decodeURIComponent(match[1]));
    if (state.asOf <= asOf) return {file, asOf:state.asOf, decision:state.decision};
  }
}

export async function archive(directory, data, records, render) {
  const date = data.researchDate;
  const single = data.mode === 'company';
  if (single && data.screening.length !== 1) throw new Error('单公司研究只能有一条记录');
  if (!records.length) return;
  const ids = records.map(companyKey);
  if (new Set(ids).size !== ids.length) throw new Error('公司 id 重复，请合并同一主体的研究');
  await mkdir(directory, {recursive:true});
  const files = (await readdir(directory, {withFileTypes:true})).filter(f => f.isFile()).map(f => f.name);
  async function allocate(id, prefix) {
    const history = versions(files, id, date);
    const number = history[0]?.date === date ? history[0].number + 1 : 1;
    if (!Number.isSafeInteger(number)) throw new Error('版本号超出范围');
    const version = 'v' + String(number).padStart(2, '0');
    const file = prefix + '_' + date + '_' + version + '.html';
    const previous = id === '投研汇总' ? undefined : await findPrevious(directory, history, data.asOf);
    return {file, version, previous};
  }
  const members = await Promise.all(records.map(async (record, i) => ({
    record, ...await allocate(ids[i], ids[i] + '_' + label(record, ids[i]))
  })));
  const summary = single ? undefined : await allocate('投研汇总', '投研汇总');
  // 先验证并生成全部页面，再独占写入。失败时仅撤回本次新建的文件。
  const pages = [...members, ...(summary ? [summary] : [])].map(page => ({
    path:join(directory, page.file), html:render(page, members, summary)
  }));
  const created = [];
  try {
    for (const page of pages) {
      await writeFile(page.path, page.html, {encoding:'utf8', flag:'wx'});
      created.push(page.path);
    }
  } catch (error) {
    await Promise.allSettled(created.map(path => unlink(path)));
    throw error;
  }
  for (const path of created) console.log(path);
}
