'use strict';
const Notebook = (() => {
  function check(ok, field) {
    if (!ok) throw new Error('请检查字段 ' + field);
  }
  const str = (s) => typeof s === 'string' && s.trim().length > 0;
  const list = (a, n = 1) => Array.isArray(a) && a.length >= n && a.every(str);
  const index = (k, a) => Number.isInteger(k) && k >= 0 && k < a.length;
  const num = (k) => Number.isInteger(k) && k >= 0 && k <= 99;

  function validate(c) {
    for (const field of ['topic', 'title', 'goal', 'method', 'why', 'retry', 'advance'])
      check(str(c?.[field]), field);
    if (c.source !== undefined)
      check(
        list(c.source, 2) && c.source.length === 2 && /^https:\/\/[^\s]+$/i.test(c.source[1]),
        'source',
      );
    check(Array.isArray(c.steps) && c.steps.length >= 1, 'steps');
    c.steps.forEach((s, i) => {
      const at = 'steps[' + i + '].';
      for (const field of ['name', 'prompt', 'hint', 'reason']) check(str(s?.[field]), at + field);
      if (s.intro !== undefined) {
        check(str(s.intro?.title), at + 'intro.title');
        check(str(s.intro.concept), at + 'intro.concept');
        check(list(s.intro.example), at + 'intro.example');
        if (s.intro.history !== undefined) check(str(s.intro.history), at + 'intro.history');
        if (s.intro.links !== undefined)
          check(
            Array.isArray(s.intro.links) &&
              s.intro.links.every(
                (pair) => list(pair, 2) && pair.length === 2 && /^https:\/\/[^\s]+$/i.test(pair[1]),
              ),
            at + 'intro.links',
          );
        if (s.intro.board !== undefined) validateBoard(s.intro.board, at + 'intro.');
        if (s.intro.scene !== undefined)
          check(s.intro.scene === 'waiting' && s.intro.board === undefined, at + 'intro.scene');
      }
      check(Number.isInteger(s.min) && s.min > 0, at + 'min');
      check(
        ['options', 'order', 'checks'].filter((f) => s[f] !== undefined).length === 1,
        at + 'options / order / checks',
      );
      if (s.options !== undefined) {
        check(list(s.options, 2) && index(s.answer, s.options), at + 'options / answer');
        check(
          Array.isArray(s.errors) &&
            s.errors.length === s.options.length &&
            s.errors.every((v, k) => k === s.answer || str(v)),
          at + 'errors',
        );
      } else if (s.order !== undefined)
        check(list(s.order, 2) && new Set(s.order).size === s.order.length, at + 'order');
      else check(list(s.checks), at + 'checks');
      validateBoard(s.board, at);
    });
    if (c.route !== undefined) {
      check(Array.isArray(c.route) && c.route.length, 'route');
      create({ topic: c.topic }, c);
    }
    return c;
  }
  function validateBoard(b, at) {
    check(str(b?.title), at + 'board.title');
    if (b.lang !== undefined) check(str(b.lang) && list(b.lines), at + 'board.lang / lines');
    check(
      ['bars', 'lines', 'flight'].filter((f) => b[f] !== undefined).length === 1,
      at + 'board 类型',
    );
    if (b.flight !== undefined) {
      check(
        b.flight === true && (b.height === undefined || [5, 10, 20].includes(b.height)),
        at + 'board.flight',
      );
      return;
    }
    if (b.bars !== undefined) {
      check(
        Array.isArray(b.bars) &&
          b.bars.length >= 2 &&
          b.bars.length <= 9 &&
          b.bars.every(num) &&
          num(b.target),
        at + 'board.bars / target',
      );
    } else check(list(b.lines), at + 'board.lines');
    check(Array.isArray(b.frames) && b.frames.length, at + 'board.frames');
    b.frames.forEach((f, j) => {
      const loc = at + 'board.frames[' + j + ']';
      check(str(f?.text), loc + '.text');
      if (b.bars && [f.lo, f.hi, f.mid].some((v) => v !== undefined)) {
        check(
          index(f.lo, b.bars) &&
            index(f.hi, b.bars) &&
            index(f.mid, b.bars) &&
            f.lo <= f.mid &&
            f.mid <= f.hi,
          loc + ' 范围',
        );
      }
      if (f.focus !== undefined) check(b.lines && index(f.focus, b.lines), loc + '.focus');
    });
  }

  const routes = [
    [
      /代码评审|代码审查|code review/i,
      '代码走读',
      '一段短代码和预期行为',
      '先读接口和调用方，写出一个边界输入及预期结果。',
      '沿着分支手推一遍，找到最早偏离预期的位置，给出能复现的例子。',
      '换一段陌生代码，独立写出发现、影响、依据和验证建议。',
      '能用具体输入解释问题及影响，区分推测和已经验证的事实',
    ],
    [
      /编程|程序|二分查找|算法|代码|前端|后端|python|javascript|rust|kotlin|协程|机器学习|工程|sql|开发|深度学习|神经网络/i,
      '从零重建',
      '一个能跑的最小例子',
      '先写下输入、预期输出和一个容易失败的边界。',
      '关掉参考实现，自己写出最小版本，记录实测与预测的差异。',
      '变更输入或约束，独立修改实现，写出新测试的实际结果。',
      '实际运行证明结果符合预期',
    ],
    [
      /历史|哲学|论文|文献|研究|批判性阅读/,
      '对照证据',
      '两段有出处的材料',
      '挑一句主张，抄下支持它的原句与出处，标出作者推断。',
      '比较两份材料，找出分歧来自事实、定义还是推理。',
      '另找一个来源，说明它会改变哪项判断，哪些还不能下结论。',
      '结论能追溯到材料且交代了限制',
    ],
    [
      /平抛|自由落体/,
      '预测与实测',
      '一组已有的运动记录',
      '写下理想条件和预期运动轨迹。',
      '把预测与同一时刻的观测位置对照，解释差异。',
      '改变一个条件后先预测落地时刻，再用另一组数据验证。',
      '预测和观测使用相同单位',
    ],
    [
      /物理|化学|实验|科学|力学/,
      '控制变量',
      '一个能观察变化的现象',
      '写下只改变一个变量时的预测，注明条件和单位。',
      '用可靠材料或已有实验数据核对预测，记录偏差。',
      '改变初始条件，先写新的预测，再找另一组数据检验。',
      '能用观测值说明偏差',
    ],
    [
      /数学|概率|统计|几何|微积分|逻辑|代数/,
      '简化与反例',
      '一条要弄懂的命题',
      '写下命题与适用条件，给出能手算的最小例子。',
      '试着删去一个条件构造反例，指出哪一步失效。',
      '换一组数据或换一个条件，推导新结论，并检查边界。',
      '结论经得起边界检验',
    ],
    [
      /写作|写文|文案|演讲|写信|表达/,
      '重组与对照',
      '一段你认可的范文',
      '用自己的话列出读者、核心主张和必要依据。',
      '收起原文，打乱要点重写一遍。写下与原文最关键的差别。',
      '换一类读者独立写一版，请对方复述核心信息。',
      '读者能说清要点',
    ],
    [
      /外语|英语|日语|口语|法语|德语|西语|韩语|谈判|面试/,
      '情境对话',
      '一个真实沟通场景',
      '写下你需要对方做的事，用目标语言说一次，留下原话。',
      '假设对方听错了一个关键信息，换一种说法澄清，记录卡住的地方。',
      '换个对象，再加入一个时间限制。脱稿说完，写下对方需要做什么。',
      '对方能确认下一步',
    ],
    [
      /产品|架构|管理|商业|决策|投资|运营|营销|棋/,
      '决策复盘',
      '一段还没揭晓结果的真实案例',
      '列出当时能看到的事实，提出两个选项并先选一个。',
      '揭晓后续证据，找出哪条假设需要修改，写下另一种可能。',
      '另找相似案例，改变一个约束，独立决策并说明理由。',
      '能说出改变决定所需的证据',
    ],
    [
      /视觉|摄影|交互|设计|绘画|美术|UI|UX/i,
      '对照改稿',
      '一份有明确视觉目的的作品',
      '观察五秒，记录第一眼看到什么，猜测作者要引导谁做什么。',
      '独立重做局部，只改变一个视觉变量，记录前后差异。',
      '换一个尺寸或受众重新制作，找人实测并写下反馈。',
      '有真实观察能验证设计目标',
    ],
    [
      /球|舞|乐器|钢琴|吉他|运动|唱|跑步|游泳/,
      '分段练习',
      '一小段已学过的动作或表演录像',
      '选一个不稳定的位置，写下原本的动作和实际表现。',
      '把这一段单独慢练，结合回放或教练意见，只改一个细节。',
      '换一个起点接回完整段落，记录表现和仍不稳定的位置。',
      '有新录像或教练反馈可复核',
    ],
    [
      /.*/,
      '重建与验证',
      '一个能代表目标的小任务和可靠范例',
      '对照范例做一遍，留下作品或过程，标出最不确定的一步。',
      '对照范例找到关键差距，解释后果，再独立修正那一步。',
      '更换材料，在同一标准下独立完成新任务，留下可核对的证据。',
      '能用可靠依据验证结果',
    ],
  ];

  // One plain JSON file is the interchange format for the browser and the coach.
  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const date = (time = Date.now(), days = 0) => {
    const d = new Date(time);
    d.setDate(d.getDate() + days);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map((v) => String(v).padStart(2, '0'))
      .join('-');
  };
  const kinds = {
    gap: '需要补练',
    assisted: '有提示完成',
    self: '自评待核实',
    pass: '独立通过',
    verified: '已复核',
  };
  const stageNames = {
    情境对话: ['复原一次交流', '澄清误会', '临场回应'],
    从零重建: ['先写测试', '独立重建', '修改约束'],
    简化与反例: ['研究特例', '挑战假设', '重建推理'],
    重组与对照: ['识别受众', '对照改稿', '换受众重写'],
    决策复盘: ['先做决定', '核对关键假设', '换条件推演'],
    控制变量: ['画出预测', '检验预测', '改变初始条件'],
    对照证据: ['辨认主张', '寻找分歧', '加入新证据'],
    对照改稿: ['识别意图', '控制变量改稿', '换场景实测'],
    分段练习: ['定位断点', '局部纠正', '接回完整动作'],
  };
  const followExample = '跟着示例做一步';
  const requestsTest = (value) =>
    /(?:^|[\s，。！、,!])(?:请|我想|想|希望)?(?:直接挑战|直接出题|直接考我|先考我|考考我|来一道题|只做一题|先测验|先做题|独立挑战|直接实战|先做再查)/.test(
      value,
    );
  const modes = [
    followExample,
    '看示例，再自己做',
    '对照练习',
    '情境对话',
    '动手实验',
    '口头讲解',
    '独立挑战',
    '分步演示',
  ];
  const routeFor = (topic, goal = '') => {
    const match = routes.find((r) => r[0].test(goal));
    return match && match !== routes.at(-1) ? match : routes.find((r) => r[0].test(topic));
  };
  function initialPlan(
    { topic, goal, baseline = '', prefs = '', method = '', learn = '', practice = '' },
    course,
  ) {
    const route = routes.find((r) => r[1] === method) || routeFor(topic, goal);
    const [, approach, material, first, train, challenge, test] = route;
    const objective = goal || course?.goal || '独立完成一次与「' + topic + '」有关的真实任务';
    const direct = [baseline, prefs, practice, learn].some(requestsTest);
    const output =
      practice ||
      (/口语|电话|谈判|口头/.test(prefs + ' ' + objective)
        ? '情境对话'
        : /实验|实操/.test(prefs)
          ? '动手实验'
          : '');
    const input = learn || method || course?.method || approach;
    const names = stageNames[approach] || ['先试一次', '针对练习', '独立应用'];
    const targets = course
      ? [course.steps[0].prompt, course.goal, course.advance]
      : [first, train, challenge];
    const stages = targets.map((task, i) => ({
      id: uid(),
      name: course ? [course.steps[0].name, course.steps.at(-1).name, '迁移到新场景'][i] : names[i],
      task,
      check: course
        ? ['能独立作答并解释判断依据', course.goal, '在新场景中独立完成并解释关键选择'][i]
        : ['留下初稿或预测，指出最不确定的一步', '能对照证据解释做了什么修改', test][i],
      learn: input,
      practice: output || ['先试一次', '对照练习', '独立挑战'][i],
    }));
    const intro = course?.steps[0].intro;
    if (intro || (!course && !direct)) {
      const start = {
        id: uid(),
        name: intro?.title || '看懂第一个例子',
        task: intro?.concept || '先看' + material + '，弄清它要解决什么问题，再跟着示例做一步。',
        check: '能对照示例完成其中一步，说清这样做的原因',
        learn: learn || '先看完整示例',
        practice: practice || followExample,
      };
      if (intro) stages[0] = start;
      else stages.unshift(start);
    } else if (!course && direct) {
      stages[0].practice = practice || '独立挑战';
    }
    if (!course && /只练一次|单次|只要今天|只做一题/.test(prefs)) stages.splice(1);
    return { goal: objective, method: method || course?.method || approach, stages, material };
  }
  function create(spec, course) {
    const { topic, baseline = '', prefs = '', week = '', cadence = '', minutes = 20 } = spec;
    const { goal, method, stages } = initialPlan(spec, course);
    const route = spec.stages?.length ? spec.stages : course?.route;
    const plan = route ? route.map((s) => ({ ...s, id: s.id || uid() })) : stages;
    const book = {
      version: 2,
      id: uid(),
      topic,
      goal: spec.goal || course?.routeGoal || goal,
      baseline,
      prefs,
      week: week || course?.week || '',
      cadence,
      minutes,
      method,
      stages: plan,
      current: plan[0].id,
      paused: false,
      created: Date.now(),
      materials: [],
      changes: [],
      log: [],
      sessions: [],
    };
    if (course?.source)
      resource(book, {
        title: course.source[0],
        location: course.source[1],
        note: course.why,
        type: '方法出处',
      });
    return verify(book);
  }
  function stage(book, key = book.current) {
    return book.stages.find((s) => s.id === key);
  }
  function resource(book, entry) {
    const previous = book.materials.find((m) => m.id === entry.id);
    const m = {
      stage: '',
      type: '资料',
      location: '',
      note: '',
      state: '待核对',
      ...previous,
      ...entry,
      id: previous?.id || uid(),
      updated: Date.now(),
    };
    if (
      m.location &&
      book.materials.some((e) => e.id !== m.id && e.location.trim() === m.location.trim())
    )
      throw Error('该来源已入库，请编辑原条目。');
    check(
      str(m.title) &&
        (!m.stage || stage(book, m.stage)) &&
        ['location', 'type', 'state', 'note'].every((k) => typeof m[k] === 'string'),
      '资料名称与所属阶段',
    );
    if (previous) {
      const { history = [], ...snapshot } = previous;
      m.history = [snapshot, ...history];
      Object.assign(previous, m);
    } else book.materials.unshift(m);
    return m;
  }
  const planKeys = [
    'topic',
    'goal',
    'baseline',
    'prefs',
    'week',
    'cadence',
    'minutes',
    'method',
    'stages',
    'current',
    'paused',
  ];
  function snapshot(book) {
    return Object.fromEntries(planKeys.map((key) => [key, structuredClone(book[key])]));
  }
  function change(book, edits, reason) {
    const next = { ...snapshot(book) };
    for (const k of planKeys) if (Object.hasOwn(edits, k)) next[k] = edits[k];
    const before = snapshot(book);
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    verify({ ...book, ...next });
    const at = Date.now();
    const changed = ['goal', 'method', 'prefs', 'baseline', 'week'].some(
      (k) => next[k] !== before[k],
    );
    next.stages = next.stages.map((s) => {
      const old = stage(book, s.id);
      const revised =
        changed || (old && ['task', 'check', 'learn', 'practice'].some((k) => s[k] !== old[k]));
      return { ...s, revisedAt: revised ? at : old?.revisedAt || 0 };
    });
    book.changes.unshift({ at, reason: reason || '更新计划', before });
    Object.assign(book, next);
  }
  function addEvidence(
    book,
    { stageId = book.current, at = Date.now(), kind, proof, next, review = '', sessionId },
  ) {
    check(
      stage(book, stageId) && Object.hasOwn(kinds, kind) && str(proof) && str(next),
      '记录的阶段、表现、依据和下一步',
    );
    book.log.unshift({ stageId, at, kind, proof, next, review, sessionId });
  }
  function finish(book, s, report) {
    if (book.log.some((e) => e.sessionId === s.id)) return;
    const last = report.rows.at(-1);
    const kind = last.gap.length ? 'gap' : last.weak ? 'assisted' : last.s.checks ? 'self' : 'pass';
    const proof =
      last.status +
      ' · ' +
      last.s.name +
      (last.gap.length ? '，待核对「' + last.gap[0] + '」' : '');
    addEvidence(book, {
      kind,
      proof,
      next: report.plan,
      at: s.completed,
      stageId: s.stageId,
      sessionId: s.id,
      review: date(s.completed, kind === 'pass' ? 3 : 1),
    });
  }
  function latest(book, key = book.current) {
    return book.log.find((e) => e.stageId === key);
  }
  function teachingNote(book, id) {
    return book.materials
      .filter(
        (m) =>
          m.stage === id &&
          m.type === '讲解笔记' &&
          str(m.note) &&
          !m.archived &&
          m.state !== '需更新',
      )
      .sort((a, b) => b.updated - a.updated)[0];
  }
  function outline(book) {
    const active = book.stages.filter((s) => !s.archived);
    const points = active.map((s) => {
      const last = latest(book, s.id);
      const note = teachingNote(book, s.id);
      const requires = (s.requires || []).map((id) => {
        const prior = stage(book, id);
        return prior.name + (prior.archived ? '（已收起）' : '');
      });
      return {
        id: s.id,
        unit: s.unit,
        name: s.name,
        optional: !!s.optional,
        requires,
        status: last ? kinds[last.kind] : note ? '已讲解，未练习' : '暂无记录',
        explained: !!note,
        kind: last?.kind,
        review: last?.review,
      };
    });
    const required = points.filter((p) => !p.optional);
    return {
      required: required.length,
      optional: points.length - required.length,
      unrecorded: required.filter((p) => !p.kind && !p.explained).length,
      explainedOnly: required.filter((p) => !p.kind && p.explained).length,
      practiced: required.filter((p) => p.kind).length,
      archived: book.stages.length - active.length,
      points,
    };
  }
  function recommendation(book) {
    const item = stage(book),
      last = latest(book);
    const due = book.stages.filter(
      (s) => !s.archived && latest(book, s.id)?.review && latest(book, s.id).review <= date(),
    );
    const pending = book.sessions.find(
      (s) => s.stageId === item.id && !s.completed && s.id >= (item.revisedAt || 0),
    );
    const fresh = last && (last.scheduledAt || last.at) >= (item.revisedAt || 0);
    const note = teachingNote(book, item.id);
    const resumeNote =
      note &&
      note.updated >= (item.revisedAt || 0) &&
      (!last || note.updated > (last.scheduledAt || last.at));
    const instruction = resumeNote ? note.note : fresh ? last.next : item.task;
    return { due, pending, item, last, instruction };
  }
  function migrate(sessions, active, report) {
    const books = [];
    for (const s of [...sessions].reverse()) {
      const c = validate(s.course);
      let book = books.find((b) => b.topic === c.topic);
      if (!book) {
        book = create({ topic: c.topic, minutes: c.steps.reduce((a, b) => a + b.min, 0) }, c);
        books.push(book);
      }
      s.stageId = book.current;
      book.sessions.unshift(s);
      if (s.id === active || !book.sessions.some((x) => x.id === active)) book.active = s.id;
      if (s.completed) finish(book, s, report(s));
    }
    for (const b of books) b.log.sort((a, b) => b.at - a.at);
    return books;
  }

  function practice(book, opts = {}, examples = []) {
    const { item, last, instruction } = recommendation(book);
    const minutes = Number(opts.minutes || book.minutes),
      learn = opts.learn || item.learn,
      mode = opts.practice || item.practice;
    const task = opts.task || instruction;
    const resources = sources(book);
    const example =
      resources.find((m) => m.id === opts.material) || resources.find((m) => m.type !== '方法出处');
    const route = routes.find((r) => r[1] === book.method) || routeFor(book.topic, book.goal);
    const guided = mode.startsWith(followExample);
    const direct = requestsTest(mode) || requestsTest(learn);
    const prepare = !direct && (guided || !last || last.kind === 'gap');
    const demo =
      prepare &&
      !example &&
      examples.find((c) => c.topic === book.topic && (!item.unit || c.route?.[0]?.id === item.id))
        ?.steps[0].intro;
    const material = example
      ? [example.title, example.location, example.note].filter(Boolean).join(' · ')
      : demo
        ? demo.example.join('\n')
        : '请准备' + route[2] + '。';
    const output =
      [
        [/跟着示例/, '照着示例做其中一步，写下你做了什么，为什么这样做。'],
        [/对话|谈判|角色|访谈/, '模拟对方临时提出异议。先接话，再写下你的原话和对方需要确认的事。'],
        [/口头|口述|演讲/, '脱稿说一遍，写下最难讲清的原话。模拟听众追问，再解释一次。'],
        [/实验|实操|项目|重建/, '先写预期，再动手做。贴出作品片段、测试结果或观测记录，标出差异。'],
        [/对照|仿写/, '保留初稿，对照资料只改一处，写下修改前后与原因。'],
        [/独立|挑战|迁移/, '换条件，收起示例，独立完成。提交作品或推理，指出如何核验。'],
      ].find(([re]) => re.test(mode))?.[1] ||
      '用「' + mode + '」完成任务，写下实际表现或作品位置。';
    const lead = /看|演示|示例|阅读|精读|分步|动画|图解|视频|录屏|交互|模拟|Remotion/i.test(learn)
      ? '跟着完整示例做一步，写下这一步的结果。'
      : '按「' + learn + '」先试最不确定的一步，留下初稿，说明哪里没把握。';
    const paired = minutes >= 8 && !guided && !direct;
    const before = paired ? Math.max(1, Math.round(minutes * 0.3)) : 0;
    const lines = [material, '要达到的目标：' + book.goal, '本次验收：' + item.check];
    const context = [book.baseline, book.prefs].filter(Boolean).join(' · ');
    const board = {
      title: item.name,
      lines,
      frames: [
        { text: '学习方式 · ' + learn + '　练习方式 · ' + mode + (context ? '　' + context : '') },
      ],
    };
    const course = {
      topic: book.topic,
      title: item.name,
      goal: task,
      local: true,
      settings: { minutes, learn, practice: mode, material: example?.id },
      method: book.method,
      why:
        '按你选的「' +
        learn +
        '」学习，用「' +
        mode +
        '」练习。' +
        (last ? '上次表现：' + last.proof : book.goal),
      retry: guided
        ? '换个更简单的例子，先弄清卡住的那一步，再跟着做一遍。'
        : '缩小任务，先单练最薄弱的一步，再独立验证：' + item.check,
      advance: guided
        ? '换一个相似的例子，只遮住刚学过的那一步，自己试一试。'
        : '换一组材料，独立完成「' +
          item.name +
          '」。针对目标「' +
          book.goal +
          '」解释本次选择，并按同一标准核验。',
      steps: [
        ...(paired
          ? [
              {
                name: '准备',
                min: before,
                board,
                prompt: lead,
                checks: ['留下这一步的结果或初稿', '找出一处需要检验的判断'],
                hint: '只选择一个关键动作。',
                reason: '保留这份初稿，稍后对照。',
              },
            ]
          : []),
        {
          name: guided ? '跟做一步' : '实际表现',
          min: minutes - before,
          board,
          prompt: guided && mode !== followExample ? mode : output,
          checks: guided ? [item.check] : [item.check, '留下能核验的证据，且未借助提示'],
          hint: '先看一个简单的相似例子，再回到新材料。',
          reason: '逐项核对自己的作品。需要他人确认时，可以在计划中补记实际反馈。',
        },
      ],
    };
    if (prepare) {
      if (!demo && !example) course.preparationOnly = true;
      course.steps[0].intro = demo || {
        title: example ? '先看一个完整示例' : '先找一个看得懂的例子',
        concept: example
          ? material
          : (item.unit ? learn : '这节自练需要' + route[2] + '。') +
            '没有配套讲解时，点“复制给 AI”，把要求贴到对话里，请教练从头讲一遍。',
        example: [
          '先看示例要解决什么问题，再看最后的结果。',
          '从头读一遍，留意每一步用到了什么、为什么这样做。遇到生词，先看资料里的解释。',
          '看懂后再跟着做一步。今天只看示例也可以。',
        ],
      };
    }
    return course;
  }
  function sources(book) {
    return book.materials
      .filter(
        (m) =>
          !m.archived &&
          m.state !== '需更新' &&
          m.type !== '讲解笔记' &&
          (!m.stage || m.stage === book.current),
      )
      .sort(
        (a, b) =>
          Number(b.stage === book.current) - Number(a.stage === book.current) ||
          Number(b.state === '正在用') - Number(a.state === '正在用'),
      );
  }
  function verify(book) {
    const key = (v) => str(v) && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
    check(book?.version === 2 && key(book.id), '档案版本或编号');
    for (const k of ['stages', 'materials', 'log', 'sessions', 'changes'])
      check(Array.isArray(book[k]), k);
    function plan(p) {
      check(
        ['topic', 'goal', 'method'].every((k) => str(p[k])) &&
          ['baseline', 'prefs', 'week', 'cadence'].every((k) => typeof p[k] === 'string') &&
          typeof p.paused === 'boolean',
        '学习计划',
      );
      check(Number.isInteger(p.minutes) && p.minutes > 0 && p.minutes <= 1440, '每次可用分钟数');
      check(Array.isArray(p.stages) && stage(p) && !stage(p).archived, '当前阶段');
      const ids = new Set();
      for (const s of p.stages) {
        check(
          key(s.id) &&
            !ids.has(s.id) &&
            ['name', 'task', 'check', 'learn', 'practice'].every((k) => str(s[k])),
          '阶段设置',
        );
        ids.add(s.id);
      }
      const byId = new Map(p.stages.map((s) => [s.id, s]));
      const visiting = new Set(),
        done = new Set();
      function visit(s) {
        if (done.has(s.id)) return;
        check(!visiting.has(s.id), '前置知识不能循环依赖：' + s.name);
        visiting.add(s.id);
        if (s.unit !== undefined) check(str(s.unit), '模块名称');
        if (s.optional !== undefined) check(typeof s.optional === 'boolean', '是否选学');
        if (s.requires !== undefined) {
          check(
            Array.isArray(s.requires) && new Set(s.requires).size === s.requires.length,
            '前置知识',
          );
          for (const id of s.requires) {
            const prior = byId.get(id);
            check(prior, '前置知识编号：' + s.name);
            check(s.optional || !prior.optional, '必学内容依赖了选学内容：' + s.name);
            visit(prior);
          }
        }
        visiting.delete(s.id);
        done.add(s.id);
      }
      p.stages.forEach(visit);
    }
    plan(book);
    for (const h of book.changes) {
      check(Number.isFinite(h.at) && str(h.reason), '计划修订');
      plan(h.before);
    }
    const ids = new Set();
    for (const m of book.materials) {
      check(
        str(m.title) &&
          key(m.id) &&
          !ids.has(m.id) &&
          (!m.stage || stage(book, m.stage)) &&
          ['location', 'type', 'state', 'note'].every((k) => typeof m[k] === 'string'),
        '资料',
      );
      check(
        !m.history || (Array.isArray(m.history) && m.history.every((v) => str(v?.title))),
        '资料修订',
      );
      ids.add(m.id);
    }
    for (const e of book.log)
      check(
        stage(book, e.stageId) &&
          Object.hasOwn(kinds, e.kind) &&
          str(e.proof) &&
          str(e.next) &&
          Number.isFinite(e.at) &&
          (!e.review || /^\d{4}-\d\d-\d\d$/.test(e.review)),
        '学习记录',
      );
    for (const s of book.sessions) {
      check(stage(book, s.stageId) && Number.isFinite(s.id) && !ids.has(s.id), '练习编号');
      ids.add(s.id);
      const c = validate(s.course);
      check(
        Array.isArray(s.results) &&
          s.results.length === c.steps.length &&
          Number.isInteger(s.pos) &&
          s.pos >= 0 &&
          s.pos <= c.steps.length,
        '进度',
      );
      s.results.forEach((r, i) => {
        const step = c.steps[i];
        if (r.practicing !== undefined) check(typeof r.practicing === 'boolean', '讲解或练习状态');
        check(
          Array.isArray(r.tries) && Array.isArray(r.picks) && Array.isArray(r.marks),
          '答题记录',
        );
        if (step.order)
          check(
            (!r.shuffle || r.shuffle.every((n) => index(n, step.order))) &&
              r.tries.every((a) => Array.isArray(a) && a.every((n) => index(n, step.order))),
            '排序记录',
          );
        if (step.options)
          check(
            r.tries.every((n) => index(n, step.options)),
            '选项',
          );
        if (step.checks)
          check(
            r.tries.every((v) => typeof v === 'string'),
            '首答',
          );
      });
    }
    return book;
  }
  return {
    uid,
    date,
    create,
    stage,
    resource,
    sources,
    change,
    addEvidence,
    finish,
    latest,
    outline,
    recommendation,
    migrate,
    practice,
    verify,
    validate,
    routes,
    routeFor,
    requestsTest,
    kinds,
    modes,
  };
})();
if (typeof module !== 'undefined') module.exports = Notebook;
