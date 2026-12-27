// 初筛确认有依据估算未来股东现金，正式研究再核算每股现值。
export function checkCashFlow(record, dated) {
  const dcf = record.dcf;
  if (dcf === undefined) return {ok:false, reason:'缺少未来股东现金流的折现依据。'};
  if (!Array.isArray(dcf) || dcf.length !== 2 ||
      !['可折现', '无法估算', '不成立'].includes(dcf[0]))
    throw new Error(record.company + ' 现金流判断格式无效');
  const [status, evidence] = dcf;
  const refs = /\[([A-Za-z0-9_-]+)\]/g;
  if (typeof evidence !== 'string' || !evidence.replace(refs, '').trim())
    throw new Error(record.company + ' 缺少现金流判断依据');
  if (status === '可折现' && !Array.from(evidence.matchAll(refs), m => m[1]).some(id => dated.has(id)))
    throw new Error(record.company + ' 现金流判断须有注明日期的出处');
  return {ok:status === '可折现', reason:status + '。' + evidence};
}

const fmt = n => Number(n.toPrecision(8)).toString();

// 金额与股数使用相同数量级。各期现金在年末收到，终值从预测期后第一年起算。
export function presentValue(model, scenario) {
  const {basis, shares, adjustment, unit} = model || {};
  const methods = {FCFE:'股权自由现金流', FCFF:'企业自由现金流', DDM:'可持续分红'};
  if (!Object.hasOwn(methods, basis) || typeof unit !== 'string' || !unit.trim() ||
      !Number.isFinite(shares) || shares <= 0 || !Number.isFinite(adjustment))
    throw new Error('缺少有效的现金流折现模型、单位、权益调整或股数');
  const {flows, rate, terminal} = model[scenario] || {};
  if (!Array.isArray(flows) || !flows.every(Number.isFinite) || !Number.isFinite(rate) || rate <= 0)
    throw new Error('缺少逐年现金流或有效折现率');
  let pv = flows.reduce((sum, cash, i) => sum + cash / (1 + rate) ** (i + 1), 0);
  const terms = [methods[basis] + '，' + unit, (basis === 'FCFF' ? '加权平均资本成本' : '股权资本成本') + ' ' + fmt(rate * 100) + '%'];
  if (flows.length) terms.push('各年末现金 ' + flows.map(fmt).join('、'));
  if (terminal !== null) {
    const {cash, growth} = terminal || {};
    if (!Number.isFinite(cash) || !Number.isFinite(growth) || growth <= -1 || growth >= rate)
      throw new Error('终值须有下一年现金，永续增长率须低于折现率且高于 -100%');
    pv += cash / (rate - growth) / (1 + rate) ** flows.length;
    terms.push('第 ' + (flows.length + 1) + ' 年现金 ' + fmt(cash) + '，此后年增长 ' + fmt(growth * 100) + '%');
  } else {
    if (!flows.length) throw new Error('没有未来现金流，不能只靠资产调整估值');
    terms.push('期后现金为零');
  }
  const value = (pv + adjustment) / shares;
  if (!Number.isFinite(value)) throw new Error('每股折现值无效');
  if (scenario === 'base' && (pv <= 0 || value <= 0))
    throw new Error('基准情景缺少正的现金流现值或普通股价值，应直接排除');
  terms.push('现值 ' + fmt(pv) + '，权益调整 ' + fmt(adjustment) + '，股数 ' + fmt(shares));
  return {value, detail:terms.join('。') + '。每股折现值 ' + fmt(value) + '。'};
}

// 固定基准现金流。靠近零或永续增长率时，两侧等幅缩小，避免跨过折现公式的适用边界。
export function rateSensitivity(model) {
  const {rate, terminal} = model.base;
  const floor = Math.max(0, terminal?.growth ?? 0);
  const step = rate > floor + 0.01 ? 0.01 : (rate - floor) / 2;
  const values = [rate - step, rate, rate + step].map(r => {
    const {value} = presentValue({...model, test:{...model.base, rate:r}}, 'test');
    return fmt(r * 100) + '% 时为 ' + fmt(value);
  });
  const note = step < 0.01 ? '为使折现率高于' + (floor ? '永续增长率' : '零') + '，本次上下各调 ' + fmt(step * 100) + ' 个百分点。' : '';
  return '保持基准现金流不变。每股价值按基准情景的单位列示，' + values.join('，') + '。' + note;
}
