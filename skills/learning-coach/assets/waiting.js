'use strict';
// Two illustrative runs of a single UI thread, on the same clock.
function waitingState(time, click) {
  const arrival = 3000;
  const loaded = time >= arrival;
  const clicked = time >= click;
  const delay = Math.max(0, arrival - click);
  let caption;
  if (!clicked) {
    caption = loaded
      ? '两张图片都到了。两边都能处理下一次点击。'
      : '两边都在下载。左边的界面线程停下来等，右边把等待留给加载任务，界面线程可以接着工作。';
  } else if (!loaded) {
    caption =
      '左边的界面线程还在等图片，收藏只能排队。右边暂停了加载任务，界面线程已经处理了收藏。';
  } else {
    caption = delay
      ? '图片同时到达。左边这才处理收藏，晚了 ' +
        delay / 1000 +
        ' 秒。右边的加载任务从暂停处继续，把图片显示出来。'
      : '点击时，图片已经到了。两边的界面线程都有空，收藏同时生效。';
  }
  return {
    loaded,
    delay,
    caption,
    runs: [false, true].map((yields) => {
      const blocked = !loaded && !yields;
      return {
        blocked,
        liked: clicked && !blocked,
        queued: clicked && blocked,
        task: loaded ? '已显示图片' : blocked ? '占着线程等图片' : '暂停，让出线程',
        state: blocked
          ? clicked
            ? '点击在排队'
            : '正在等图片'
          : clicked
            ? '已处理点击'
            : '能处理点击',
      };
    }),
  };
}
function renderWaiting() {
  const photo = `<svg class="landscape" viewBox="0 0 320 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="320" height="96" fill="#d6e5ff"/><circle cx="212" cy="35" r="19" fill="#ffbd69"/>
    <path fill="#9aa9df" d="M0 32L48 43 94 14 170 58 252 30 320 48V96H0Z"/>
    <path fill="#606bb1" d="M0 47L32 41 128 73 243 51 284 31 320 26V96H0Z"/>
    <path fill="#b1dfea" d="M0 62H320V96H0Z"/><path stroke="#fff" stroke-width="2" d="M190 67h43m-32 6h18m-32 7h38"/>
    <path fill="#28446b" d="M0 48L61 65 117 91 157 96H0ZM320 57L252 76 230 96H320Z"/>
  </svg>`;
  const heart = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27C9 22 3 17 3 11A7 7 0 0 1 16 7A7 7 0 0 1 29 11C29 17 23 22 16 27Z" stroke="currentColor" stroke-width="2.3"/></svg>`;
  const pane = (label) => `<div class="run"><b>${label}</b>
    <div class="post">${photo}<div class="loading">等图片返回</div>
      <div class="reaction">${heart}<span></span></div>
    </div>
    <div class="worker">
      <span>加载任务</span><strong class="taskState"></strong>
      <span>界面线程</span><strong class="threadState"></strong>
    </div>
    </div>`;
  $('#waiting').innerHTML = `<div class="comparison">
      ${pane('等完再处理点击')}${pane('边等边处理点击')}
    </div>
    <div class="timing">
      <label for="clickAt">同时点收藏的时刻</label>
      <select id="clickAt">
        <option value="500">第 0.5 秒</option>
        <option value="2000">第 2 秒</option>
        <option value="3500">第 3.5 秒</option>
      </select>
    </div>
    <div class="waitControls">
      <button class="primary" id="waitPlay">播放</button>
      <input type="range" min="0" max="4000" step="10" id="waitTime" aria-label="对照演示时间">
      <output id="waitValue" for="waitTime"></output>
    </div>
    <div class="moments">
      <button data-time="0">开始加载</button><button data-time="500" id="clickMoment">同时点收藏</button>
      <button data-time="3000" id="loadedMoment">图片返回</button>
    </div>
    <div id="waitCaption" role="status"></div>`;
  const play = $('#waitPlay'),
    scrub = $('#waitTime');
  const runs = document.querySelectorAll('#waiting .run');
  const clickAt = $('#clickAt');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t,
    preview = true;
  function showTime(ms) {
    t = Math.max(0, Math.min(4000, Math.round(ms / 10) * 10));
    scrub.value = t;
    const time = (t / 1000).toFixed(2) + ' 秒';
    $('#waitValue').textContent = time;
    scrub.setAttribute('aria-valuetext', time);
    const state = waitingState(t, Number(clickAt.value));
    runs.forEach((run, i) => {
      const r = state.runs[i];
      run.classList.toggle('loaded', state.loaded);
      run.classList.toggle('liked', r.liked);
      run.classList.toggle('queued', r.queued);
      run.classList.toggle('blocked', r.blocked);
      run.querySelector('.taskState').textContent = r.task;
      run.querySelector('.threadState').textContent = r.state;
      run.querySelector('.reaction span').textContent = r.liked ? '已收藏' : '收藏';
    });
    if ($('#waitCaption').textContent !== state.caption)
      $('#waitCaption').textContent = state.caption;
    play.textContent = timer ? '暂停' : t === 4000 ? '重播' : reduced ? '下一步' : '播放';
  }
  function seek(ms) {
    preview = false;
    stop();
    showTime(ms);
  }
  scrub.oninput = () => seek(Number(scrub.value));
  clickAt.onchange = () => {
    const button = $('#clickMoment');
    button.dataset.time = clickAt.value;
    if (Number(clickAt.value) > 3000) $('#loadedMoment').after(button);
    else $('#loadedMoment').before(button);
    seek(Number(clickAt.value));
  };
  document.querySelectorAll('#waiting [data-time]').forEach((b) => {
    b.onclick = () => seek(Number(b.dataset.time));
  });
  play.onclick = () => {
    if (timer) return seek(t);
    if (reduced) {
      const times = Array.from($('#waiting').querySelectorAll('[data-time]'), (b) =>
        Number(b.dataset.time),
      );
      return seek(preview ? 0 : (times.find((time) => time > t) ?? 0));
    }
    if (preview || t === 4000) seek(0);
    const origin = performance.now() - t * 2;
    timer = setInterval(() => {
      const elapsed = (performance.now() - origin) / 2;
      if (elapsed >= 4000) seek(4000);
      else showTime(elapsed);
    }, 32);
    showTime(t);
  };
  showTime(1500);
}
