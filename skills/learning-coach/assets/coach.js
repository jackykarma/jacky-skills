'use strict';
const $ = (sel) => document.querySelector(sel);
const safe = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const paths = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  plus: 'M5 12h14M12 5v14',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  history: 'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l4 2',
  bulb: 'M9 18h6m-5 3h4M8 15c0-3-3-3-3-7a7 7 0 0 1 14 0c0 4-3 4-3 7',
  play: 'M6 4v16l13-8Z',
  pause: 'M7 5v14m10-14v14',
  prev: 'm16 5-8 7 8 7',
  next: 'm8 5 8 7-8 7',
  check: 'm4 12 5 5L20 6',
  close: 'M6 6l12 12M6 18 18 6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  target: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m0 0h-4m4 0v4',
  reset: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  copy: 'M9 9h11v12H9ZM15 5V3H4v12h1',
  save: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  graph: 'M3 20h18M6 16v-4m6 4V4m6 12V8',
};
const icon = (n) =>
  '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="' + paths[n] + '"/></svg>';
let data,
  saved = true;
let session, course, step, record, timer, frame, noticeTimer, board, teaching;
const dialog = $('#sheet');
function toast(msg) {
  $('#status').textContent = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($('#status').textContent = ''), 2600);
}
function save() {
  persist(data);
}
function resume(item) {
  session = item;
  course = session.course;
  const changed = data.active !== session.id || data.view !== 'lesson';
  data.active = session.id;
  data.view = 'lesson';
  if (changed) save();
  dialog.close();
  render();
}
function start(c, fresh = false, stageId = data.current) {
  const old = data.sessions.find(
    (s) => s.stageId === stageId && JSON.stringify(s.course) === JSON.stringify(c),
  );
  if (old && !fresh) return resume(old);
  const item = {
    course: c,
    stageId,
    id: Date.now(),
    pos: 0,
    results: c.steps.map(() => ({ tries: [], picks: [], marks: [] })),
  };
  data.sessions.unshift(item);
  resume(item);
}
function sheet(title, html) {
  stop();
  dialog.innerHTML =
    '<div class="sheadd"><h2 id="sheet-title">' +
    safe(title) +
    '</h2><button class="plain" id="close" aria-label="关闭">' +
    icon('close') +
    '</button></div>' +
    html;
  $('#close').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function render() {
  stop();
  const i = session.pos,
    total = course.steps.reduce((a, s) => a + s.min, 0);
  step = course.steps[i];
  record = session.results[i];
  document.title = course.topic + ' · 练习室';
  $('#current').innerHTML = '<span>' + safe(data.topic) + '</span>' + icon('down');
  const tabs = course.steps
    .map((s) => s.name)
    .concat('复盘')
    .map((name, j) => {
      const done = session.results[j]?.done;
      const canOpen = j === 0 || session.results[j - 1].done;
      return (
        '<button data-step="' +
        j +
        '" ' +
        (!canOpen ? 'disabled' : '') +
        (i === j ? ' aria-current="step"' : '') +
        '><b>' +
        (done ? icon('check') : j + 1) +
        '</b>' +
        safe(name) +
        '</button>'
      );
    })
    .join('');
  $('#main').innerHTML =
    '<div class="head"><div><h1 tabindex="-1">' +
    safe(course.title) +
    '</h1><p>' +
    safe(course.goal) +
    '</p></div><span class="time">' +
    icon('clock') +
    '约 ' +
    total +
    ' 分钟</span></div>' +
    '<nav aria-label="练习步骤">' +
    tabs +
    '</nav><section id="work"></section>' +
    '<details class="method"><summary>' +
    icon('book') +
    '为什么这样练？<span>' +
    safe(course.method) +
    '</span>' +
    icon('down') +
    '</summary><p>' +
    safe(course.why) +
    (course.source
      ? ' <a target="_blank" rel="noopener noreferrer" href="' +
        safe(course.source[1]) +
        '">' +
        safe(course.source[0]) +
        ' ↗</a>'
      : '') +
    '</p></details>' +
    '<footer>' +
    (window.studyFiles
      ? '使用本机学习档案。'
      : saved
        ? '本机浏览器保存进度，可在练习记录中删除。'
        : '当前只能临时保存，请复制复盘。') +
    '<button id="restart" class="link">' +
    icon('reset') +
    '从头再练</button></footer>';
  document
    .querySelectorAll('[data-step]')
    .forEach((b) => (b.onclick = () => go(Number(b.dataset.step))));
  $('#restart').onclick = () => start(course, true, session.stageId);
  if (!step) {
    summary();
    reviewActions();
    return;
  }
  if (step.intro && !record.practicing) return renderIntro();
  $('#work').innerHTML =
    '<section id="board"></section><section id="task" aria-label="作答区"></section>';
  renderBoard();
  renderTask();
}
function renderIntro() {
  const { title, concept, example, history, links = [], scene, board: demo } = step.intro;
  const route = [...new Set(data.stages.filter((s) => !s.archived && s.unit).map((s) => s.unit))];
  const hasNote = () => data.materials.some((m) => m.id === record.noteId && !m.archived);
  $('#work').innerHTML = `
    <section class="lesson-intro" aria-labelledby="concept">
      ${route.length ? '<button class="route-line link" id="road">' + icon('book') + safe(route.join(' → ')) + '</button>' : ''}
      <h2 id="concept">${safe(title)}</h2>
      ${history ? '<p>' + safe(history) + '</p>' : ''}
      ${scene === 'waiting' ? '<div id="waiting"></div>' : demo ? '<div id="board"></div>' : ''}
      <p>${safe(concept)}</p>
      <ol>${example.map((line) => '<li>' + safe(line) + '</li>').join('')}</ol>
      ${
        links.length
          ? '<div class="sources">' +
            links
              .map(
                ([name, url]) =>
                  '<a href="' +
                  safe(url) +
                  '" target="_blank" rel="noopener noreferrer">' +
                  safe(name) +
                  ' ↗</a>',
              )
              .join('') +
            '</div>'
          : ''
      }
      <div class="actions">
        ${course.local ? '<button id="ask" class="link">复制给 AI</button>' : ''}
        ${course.preparationOnly ? '' : '<button id="bookmark" class="link">' + (hasNote() ? '已记入学习进度' : '记下学到这里') + '</button>'}
        <button class="primary" id="practice">${record.practicing === false ? '回到练习' : '试一试'}${icon('arrow')}</button>
      </div>
    </section>`;
  if ($('#waiting')) renderWaiting();
  else if (demo) renderBoard(demo);
  if ($('#road')) $('#road').onclick = () => dashboard();
  if ($('#bookmark'))
    $('#bookmark').onclick = () => {
      if (!hasNote()) {
        record.noteId = Notebook.resource(data, {
          title,
          stage: session.stageId,
          type: '讲解笔记',
          state: '已读',
          note: '看过「' + title + '」。' + concept,
        }).id;
        save();
      }
      $('#bookmark').textContent = '已记入学习进度';
    };
  if ($('#ask')) $('#ask').onclick = () => sendPlan({ ...course.settings, task: course.goal });
  $('#practice').onclick = () => {
    record.practicing = true;
    go(session.pos);
  };
}
function go(i) {
  session.pos = i;
  if (i === course.steps.length && !session.completed) {
    session.completed = Date.now();
    Notebook.finish(data, session, report(session));
  }
  save();
  render();
  $('h1').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function unlocked() {
  return teaching || record.preview || record.tries.length || record.done;
}
function renderBoard(demo) {
  teaching = !!demo;
  const b = (board = demo || step.board);
  frame = 0;
  if (b.flight) return flight();
  const controls = b.frames.length > 1;
  $('#board').innerHTML =
    '<div class="board-title">' +
    icon(b.bars ? 'graph' : 'book') +
    safe(b.title) +
    '</div>' +
    '<div class="canvas" id="canvas"></div><div aria-live="polite" id="caption"></div>' +
    (controls
      ? '<div id="controls"><button id="play" class="round" aria-label="播放演示"></button><button class="plain" aria-label="上一步" id="prev">' +
        icon('prev') +
        '</button>' +
        '<input id="scrub" aria-label="演示进度" type="range" min="0" max="' +
        (b.frames.length - 1) +
        '" value="0">' +
        '<button class="plain" aria-label="下一步" id="next">' +
        icon('next') +
        '</button><span id="count"></span></div><small id="warning"></small>'
      : '');
  if (b.bars) {
    const ceiling = Math.max(...b.bars, b.target, 1);
    const height = (v) => 12 + (v / ceiling) * 76;
    $('#canvas').innerHTML =
      '<div class="chart"><div class="rule" style="bottom:' +
      height(b.target) +
      '%"><span>目标 ' +
      b.target +
      '</span></div>' +
      b.bars
        .map(
          (n, j) =>
            '<div class="col"><div class="bar" style="height:' +
            height(n) +
            '%"><strong>' +
            n +
            '</strong></div><em>' +
            j +
            '</em></div>',
        )
        .join('') +
      '</div>';
  } else {
    $('#canvas').innerHTML =
      '<ol class="lines">' + b.lines.map((l) => '<li>' + safe(l) + '</li>').join('') + '</ol>';
    if (b.lang) addVoice(b);
  }
  if (controls) {
    $('#play').onclick = () => {
      if (timer) return stop();
      if (frame === b.frames.length - 1) show(0);
      advance();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && frame < b.frames.length - 1) {
        timer = setInterval(advance, 2400);
        playLabel();
      }
    };
    $('#prev').onclick = () => {
      stop();
      show(frame - 1);
    };
    $('#next').onclick = () => {
      stop();
      show(frame + 1);
    };
    $('#scrub').oninput = (e) => {
      stop();
      show(Number(e.target.value));
    };
  }
  show(0);
}
let speaking;
function addVoice(board) {
  const synth = window.speechSynthesis;
  const line = document.createElement('button');
  line.className = 'link voice';
  line.textContent = '听原话';
  $('#board .board-title').append(line);
  line.onclick = () => {
    if (speaking) {
      stop();
      return;
    }
    const voices = synth?.getVoices().filter((v) => v.localService) || [];
    const voice =
      voices.find((v) => v.lang === board.lang) ||
      voices.find((v) => v.lang.split('-')[0] === board.lang.split('-')[0]);
    if (!voice) {
      line.textContent = '没有本地语音，请读原文';
      return;
    }
    stop();
    const speech = new SpeechSynthesisUtterance(board.lines.join(' '));
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = 0.92;
    speech.onend = speech.onerror = () => {
      if (speaking === speech) {
        speaking = null;
        line.textContent = '听原话';
      }
    };
    speaking = speech;
    line.textContent = '停止朗读';
    synth.speak(speech);
  };
  synth?.getVoices();
}
function advance() {
  show(frame + 1);
  if (frame >= board.frames.length - 1) stop();
}
function stop() {
  clearInterval(timer);
  timer = null;
  if ($('#waitPlay')) $('#waitPlay').textContent = '播放';
  if (speaking) {
    speaking = null;
    window.speechSynthesis.cancel();
    if ($('.voice')) $('.voice').textContent = '听原话';
  }
  if (step && $('#play')) playLabel();
}
function playLabel() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const again = frame === (board.flight ? 100 : board.frames.length - 1);
  const title = timer ? '暂停' : again ? '重播' : reduced ? '单步演示' : '播放演示';
  $('#play').innerHTML = icon(timer ? 'pause' : again ? 'reset' : 'play');
  $('#play').title = title;
  $('#play').setAttribute('aria-label', title);
}
function show(j) {
  const b = board;
  if (b.flight) return drawFlight(j);
  frame = Math.max(0, Math.min(b.frames.length - 1, j));
  if (frame && !unlocked()) {
    record.preview = true;
    save();
  }
  const f = b.frames[frame];
  document.querySelectorAll('.col').forEach((cell, k) => {
    cell.classList.toggle('eliminated', k < f.lo || k > f.hi);
    cell.classList.toggle('pivot', k === f.mid);
    cell.setAttribute(
      'aria-label',
      '下标 ' +
        k +
        '，值 ' +
        b.bars[k] +
        (k === f.mid ? '，中点' : k < f.lo || k > f.hi ? '，已排除' : ''),
    );
  });
  document
    .querySelectorAll('.lines li')
    .forEach((line, k) => line.classList.toggle('focus', k === f.focus));
  $('#caption').textContent = f.text;
  if ($('#play')) {
    $('#prev').disabled = frame === 0;
    $('#next').disabled = frame === b.frames.length - 1;
    $('#scrub').value = frame;
    $('#count').textContent = frame + 1 + ' / ' + b.frames.length;
    $('#warning').textContent = teaching
      ? '拖动进度条，看看每一步发生了什么。'
      : record.preview
        ? '已先看演示，本题记为辅助练习。'
        : unlocked()
          ? '可拖动进度条回看每一步。'
          : '先作答再播放。提前看演示会记录为使用提示。';
    playLabel();
  }
}
// Same scale on both axes. Calculate coordinates from the clock, independent of refresh rate.
function flight() {
  $('#board').innerHTML =
    '<div class="board-title">' +
    icon('graph') +
    safe(board.title) +
    '</div>' +
    '<div class="canvas experiment"><svg viewBox="0 0 490 354" role="img" aria-label="橙球自由落体，蓝球从同一高度水平飞出">' +
    '<path d="M15 334H477" stroke="#677da3" stroke-width="2"/><path id="cliff" fill="#cbd8ef" stroke="#99abd0"/>' +
    '<path id="track" fill="none" stroke="#3e56cf" stroke-dasharray="4 6" stroke-width="2"/>' +
    '<path id="guide" fill="none" stroke="#c4670d" stroke-dasharray="3 5" stroke-width="2"/>' +
    '<circle id="drop" r="8" fill="#d16a09"/><circle id="thrown" r="8" fill="#3450d5"/>' +
    '<text x="24" y="45" fill="#8b4900" font-size="17">A</text><text id="speed" fill="#2843bf" font-size="17"></text></svg></div>' +
    '<div class="adjust"><label>高度 <select id="height"><option value="5">5 m</option><option value="10">10 m</option><option selected value="20">20 m</option></select></label>' +
    '<label>水平初速 <input aria-label="水平初速" type="range" min="2" max="12" value="8" id="velocity"></label></div>' +
    '<div id="caption"></div><div id="controls"><button class="round" id="play"></button><button class="plain" aria-label="后退" id="prev">' +
    icon('prev') +
    '</button>' +
    '<input aria-label="飞行进度" type="range" id="scrub" value="0" min="0" max="100"><button class="plain" aria-label="前进" id="next">' +
    icon('next') +
    '</button><span id="count"></span></div><small id="warning"></small>';
  if (board.height) $('#height').value = board.height;
  if (!teaching && record.params) {
    $('#height').value = record.params.h;
    $('#velocity').value = record.params.v;
  }
  $('#height').onchange = $('#velocity').oninput = () => {
    if (!teaching) {
      record.params = { h: $('#height').value, v: $('#velocity').value };
      save();
    }
    stop();
    show(0);
  };
  $('#scrub').oninput = (e) => {
    stop();
    show(Number(e.target.value));
  };
  $('#prev').onclick = () => {
    stop();
    show(frame - 10);
  };
  $('#next').onclick = () => {
    stop();
    show(frame + 10);
  };
  $('#play').onclick = () => {
    if (timer) return stop();
    if (frame === 100) show(0);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return show(frame + 10);
    const duration = 2000 * Math.sqrt(Number($('#height').value) / 5);
    const start = performance.now() - (frame / 100) * duration;
    timer = setInterval(() => {
      show((100 * (performance.now() - start)) / duration);
      if (frame >= 100) stop();
    }, 16);
    playLabel();
  };
  show(0);
}
function drawFlight(j) {
  frame = Math.min(100, Math.max(0, j));
  if (frame && !unlocked()) {
    record.preview = true;
    save();
  }
  const h = Number($('#height').value),
    v = Number($('#velocity').value),
    t = (frame / 100) * Math.sqrt(h / 5);
  const distance = v * t,
    height = Math.max(0, h - 5 * t * t);
  const x = 82 + 15 * distance,
    y0 = 326 - 15 * h,
    y = 326 - 15 * height;
  $('#cliff').setAttribute('d', 'M12 334V' + (y0 + 8) + 'H22V334Z');
  $('#track').setAttribute('d', 'M82 ' + y0 + ' Q' + (82 + x) / 2 + ' ' + y0 + ' ' + x + ' ' + y);
  $('#guide').setAttribute('d', 'M42 ' + y0 + ' V' + y + ' H' + x);
  $('#drop').setAttribute('cx', 42);
  $('#drop').setAttribute('cy', y);
  $('#thrown').setAttribute('cx', x);
  $('#thrown').setAttribute('cy', y);
  $('#speed').textContent = 'B   →   ' + v + ' m/s';
  $('#speed').setAttribute('x', 95);
  $('#speed').setAttribute('y', y0 - 5);
  $('#prev').disabled = frame === 0;
  $('#next').disabled = frame === 100;
  $('#scrub').value = frame;
  $('#count').textContent = t.toFixed(2) + ' s';
  $('#caption').textContent = frame
    ? 'A、B 离地均为 ' + height.toFixed(2) + ' m。B 水平移动 ' + distance.toFixed(2) + ' m。'
    : '橙球 A 直接松手，蓝球 B 水平抛出。无空气阻力，重力加速度取 10 m/s²。';
  $('#warning').textContent =
    (teaching
      ? '拖动进度条，观察两球的高度。'
      : record.preview
        ? '已先看实验，本题记为辅助练习。'
        : unlocked()
          ? '改动初速后重播，比较落地时间。'
          : '先预测再播放，提前播放会记为使用提示。') + ' 播放速度 0.5×';
  playLabel();
}
function selectMarkup() {
  if (step.options)
    return (
      '<div class="options">' +
      step.options
        .map(
          (a, k) =>
            '<button data-choice="' +
            k +
            '" aria-pressed="' +
            (record.choice === k) +
            '" ' +
            (record.done ? 'disabled' : '') +
            '><b>' +
            String.fromCharCode(65 + k) +
            '</b>' +
            safe(a) +
            '</button>',
        )
        .join('') +
      '</div>'
    );
  if (step.order) {
    const items = step.order.map((_, k) => k);
    if (!record.shuffle) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
      if (items.every((v, i) => v === i)) items.reverse();
      record.shuffle = items;
      save();
    }
    return (
      '<div class="options">' +
      record.shuffle
        .map((k) => {
          const rank = record.picks.indexOf(k);
          return (
            '<button data-piece="' +
            k +
            '" aria-pressed="' +
            (rank !== -1) +
            '" ' +
            (record.done ? 'disabled' : '') +
            '><b>' +
            (rank === -1 ? '+' : rank + 1) +
            '</b>' +
            safe(step.order[k]) +
            '</button>'
          );
        })
        .join('') +
      '</div><small>再点一次可撤回该项，后续编号会自动调整。</small>'
    );
  }
  return (
    '<textarea aria-label="你的答案" placeholder="在这里写下你的答案和理由…" maxlength="8000" ' +
    (record.tries.length ? 'readonly' : '') +
    '>' +
    safe(record.draft) +
    '</textarea>' +
    (record.tries.length
      ? '<fieldset ' +
        (record.done ? 'disabled' : '') +
        '><legend>对照原稿，只勾选已经做到的</legend>' +
        step.checks
          .map(
            (v, k) =>
              '<label><input type="checkbox" value="' +
              k +
              '" ' +
              (record.marks.includes(k) ? 'checked' : '') +
              '>' +
              safe(v) +
              '</label>',
          )
          .join('') +
        '</fieldset>'
      : '')
  );
}
function ready() {
  if (record.done || (step.checks && record.tries.length)) return true;
  if (step.options) return record.choice !== undefined;
  if (step.order) return record.picks.length === step.order.length;
  return !!record.draft?.trim();
}
function renderTask() {
  const next = record.done,
    reviewing = step.checks && record.tries.length;
  const label = next
    ? session.pos === course.steps.length - 1
      ? '查看复盘'
      : '下一项'
    : reviewing
      ? '保存自评'
      : step.checks
        ? '提交后对照'
        : record.tries.length
          ? '再试一次'
          : '提交判断';
  $('#task').innerHTML =
    '<div class="meta">' +
    icon('target') +
    safe(step.name) +
    (step.intro ? '<button id="revisit" class="link">回看讲解</button>' : '') +
    '<span>' +
    step.min +
    ' 分钟</span></div><h2 id="question" tabindex="-1">' +
    safe(step.prompt) +
    '</h2>' +
    selectMarkup() +
    '<div id="feedback" role="status" tabindex="-1"></div>' +
    '<div class="actions">' +
    (!next && !reviewing
      ? '<button class="plain" id="hint">' +
        icon('bulb') +
        (record.hint ? '收起提示' : '看提示') +
        '</button>'
      : '') +
    '<button class="primary" id="submit" ' +
    (ready() ? '' : 'disabled') +
    '>' +
    label +
    icon('arrow') +
    '</button></div>';
  if ($('#revisit'))
    $('#revisit').onclick = () => {
      record.practicing = false;
      go(session.pos);
    };
  document.querySelectorAll('[data-choice]').forEach(
    (btn) =>
      (btn.onclick = () => {
        record.choice = Number(btn.dataset.choice);
        save();
        document
          .querySelectorAll('[data-choice]')
          .forEach((b) => b.setAttribute('aria-pressed', b === btn));
        $('#submit').disabled = false;
      }),
  );
  document.querySelectorAll('[data-piece]').forEach(
    (btn) =>
      (btn.onclick = () => {
        const k = Number(btn.dataset.piece);
        record.picks = record.picks.includes(k)
          ? record.picks.filter((v) => v !== k)
          : record.picks.concat(k);
        save();
        renderTask();
        $('[data-piece="' + k + '"]').focus({ preventScroll: true });
      }),
  );
  if ($('textarea'))
    $('textarea').oninput = (e) => {
      record.draft = e.target.value;
      $('#submit').disabled = !ready();
      save();
    };
  document.querySelectorAll('fieldset input').forEach(
    (input) =>
      (input.onchange = () => {
        record.marks = Array.from(document.querySelectorAll('fieldset input:checked'), (x) =>
          Number(x.value),
        );
        save();
      }),
  );
  if ($('#hint'))
    $('#hint').onclick = () => {
      record.hint = !record.hint;
      record.used = true;
      save();
      renderTask();
      $('#hint').focus({ preventScroll: true });
    };
  $('#submit').onclick = submit;
  const msg = $('#feedback');
  if (next || reviewing) {
    msg.className = 'explain';
    msg.innerHTML = '<b>' + (step.checks ? '对照思路' : '判断正确') + '</b>' + safe(step.reason);
  } else {
    if (record.tries.length) {
      const last = record.tries.at(-1);
      const wrong = step.options
        ? step.errors[last]
        : '第 ' + (last.findIndex((v, k) => v !== k) + 1) + ' 个位置再想想。';
      msg.innerHTML = '<p class="wrong">' + safe(wrong) + '</p>';
    }
    if (record.hint) msg.innerHTML += '<p class="hint">' + safe(step.hint) + '</p>';
  }
}
function submit() {
  if (!ready()) return;
  if (record.done) return go(session.pos + 1);
  if (!record.tries.length && step.board.flight)
    record.initial = { h: $('#height').value, v: $('#velocity').value };
  if (step.checks) {
    if (record.tries.length) record.done = true;
    else record.tries.push(record.draft);
  } else {
    record.tries.push(step.options ? record.choice : record.picks.slice());
    record.done = step.options
      ? record.choice === step.answer
      : record.picks.every((v, k) => v === k);
    if (!record.done) {
      delete record.choice;
      record.picks = [];
    }
  }
  record.hint = false;
  save();
  renderTask();
  if ($('#warning')) show(frame);
  if (step.checks && record.done) return go(session.pos + 1);
  $('#feedback').focus({ preventScroll: true });
  if (matchMedia('(max-width: 820px)').matches) $('#feedback').scrollIntoView({ block: 'nearest' });
}
function report(item) {
  const rows = item.results.map((r, i) => {
    const s = item.course.steps[i];
    const help = [r.preview ? '先看演示' : '', r.used ? '使用提示' : ''].filter(Boolean);
    const first = r.tries[0];
    const response =
      first === undefined
        ? '未提交'
        : s.options
          ? s.options[first]
          : s.order
            ? first.map((k) => s.order[k]).join(' → ')
            : first;
    const gap = s.checks && r.done ? s.checks.filter((_, j) => !r.marks.includes(j)) : [];
    const assisted = help.length || r.tries.length > 1;
    const b = s.board;
    const material = b.bars
      ? '数据 ' + b.bars.join(', ') + '，目标 ' + b.target
      : b.flight
        ? '无空气阻力，重力加速度 10 m/s²，初次提交时高度 ' +
          (r.initial?.h ?? 20) +
          ' m，水平速度 ' +
          (r.initial?.v ?? 8) +
          ' m/s'
        : b.lines.join('\n');
    const criteria = s.checks
      ? s.checks.map((val, j) => (r.marks.includes(j) ? '自评做到：' : '未勾选：') + val).join('\n')
      : '复核依据：' + s.reason;
    const status = !r.done
      ? '未完成'
      : s.checks
        ? '自评 ' + r.marks.length + '/' + s.checks.length + '，待核实'
        : r.tries.length > 1
          ? '改答后通过'
          : assisted
            ? '辅助通过'
            : '独立首答正确';
    const details = [...help, r.tries.length > 1 ? '尝试 ' + r.tries.length + ' 次' : ''].filter(
      Boolean,
    );
    return {
      s,
      response,
      status,
      details,
      weak: !r.done || assisted || gap.length,
      material,
      criteria,
      gap,
    };
  });
  const last = rows.at(-1);
  const target = last.weak ? last : [...rows].reverse().find((r) => r.weak);
  const plan =
    target === last
      ? '先复测「' +
        last.s.name +
        '」。' +
        (last.gap.length ? '上次未勾选「' + last.gap[0].replace(/[。.!！]$/, '') + '」。' : '') +
        item.course.retry
      : item.course.advance + (target ? ' 顺带检验「' + target.s.name + '」是否还需要提示。' : '');
  const lines = rows.map((r) =>
    [
      r.s.name + ' · ' + r.status,
      r.material,
      r.s.prompt,
      '首答：' + r.response,
      r.criteria,
      ...r.details,
    ].join('\n'),
  );
  const text = [
    '学习复盘 · ' +
      item.course.topic +
      ' · ' +
      new Date(item.completed || item.id).toLocaleDateString(),
    item.course.goal,
    ...lines,
    '下次建议：' + plan,
    '请用 learning-coach 检查我的首答和自评。概念没弄懂的地方先讲解示范，等我愿意试时再复测。',
  ].join('\n\n');
  return { rows, plan, text };
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    if (dialog.open && $('#request')) $('#request').textContent = '已复制，请贴回对话';
    else toast('已复制，可以粘贴到对话里。');
  } catch {
    sheet('手动复制', '<textarea readonly aria-label="待复制内容">' + safe(text) + '</textarea>');
    dialog.querySelector('textarea').select();
  }
}
function summary() {
  const { rows, plan, text } = report(session);
  $('#work').innerHTML =
    '<div class="review"><h2>这次怎么做的</h2>' +
    rows
      .map(
        (r) =>
          '<details><summary>' +
          safe(r.s.name) +
          '<span>' +
          safe(r.status) +
          '</span>' +
          icon('down') +
          '</summary><p>' +
          safe(r.material) +
          '</p><p>' +
          safe(r.s.prompt) +
          '</p><p class="response">首答　' +
          safe(r.response) +
          '</p><p>' +
          safe(r.criteria) +
          '</p><p>' +
          safe(r.details.join(' · ')) +
          '</p></details>',
      )
      .join('') +
    '</div><div class="plan"><h2>下一次练什么</h2><p>' +
    safe(plan) +
    '</p><p class="fine">把复盘贴回对话，请 AI 检查自评，讲讲没弄懂的地方。</p>' +
    '<div class="actions"><button id="copy" class="primary">' +
    icon('copy') +
    '复制复盘</button><button class="light" id="download">' +
    icon('save') +
    '保存文本</button></div></div>';
  $('#copy').onclick = () => copy(text);
  $('#download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = '练习复盘-' + session.id + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
function historyList() {
  sheet(
    data.topic + ' · 练习记录',
    '<p class="fine">删除记录会同时移除对应的复盘。切换设备前可以导出主题档案。</p>' +
      data.sessions
        .map(
          (s, i) =>
            '<div class="session"><button data-resume="' +
            i +
            '"><strong>' +
            safe(s.course.topic) +
            '</strong><span>' +
            new Date(s.id).toLocaleString() +
            ' · ' +
            (s.completed
              ? '已完成'
              : s.results.filter((r) => r.done).length + '/' + s.results.length + ' 项') +
            '</span></button><button class="link" data-delete="' +
            i +
            '">删除</button></div>',
        )
        .join(''),
  );
  document
    .querySelectorAll('[data-resume]')
    .forEach((b) => (b.onclick = () => resume(data.sessions[b.dataset.resume])));
  document.querySelectorAll('[data-delete]').forEach(
    (b) =>
      (b.onclick = () => {
        const item = data.sessions[b.dataset.delete];
        if (!confirm('删除「' + item.course.topic + '」的这次记录？')) return;
        data.sessions.splice(Number(b.dataset.delete), 1);
        data.log = data.log.filter((e) => e.sessionId !== item.id);
        if (item === session) {
          if (data.sessions.length) resume(data.sessions[0]);
          else {
            data.active = null;
            dashboard();
          }
        }
        save();
        if (data.sessions.length) historyList();
        else dialog.close();
      }),
  );
}
