// 没有脚本时保留普通锚点目录，正文和引用照常可读。
(() => {
  const outline = document.getElementById('outline');
  const menu = document.querySelector('.menu');
  const mast = document.querySelector('.mast');
  const progress = document.querySelector('.progress');
  const links = [...outline.querySelectorAll('a')];
  const chapters = links.map(link => document.getElementById(link.hash.slice(1)));
  document.documentElement.classList.add('js');
  function toggle(open) {
    menu.setAttribute('aria-expanded', String(open));
    outline.classList.toggle('open', open);
  }
  menu.addEventListener('click', () => toggle(!outline.classList.contains('open')));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) toggle(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && outline.classList.contains('open')) {
      toggle(false);
      menu.focus();
    }
  });
  document.addEventListener('focusin', event => {
    if (event.target !== menu && !outline.contains(event.target)) toggle(false);
  });

  let current, frame;
  function update() {
    frame = null;
    const range = document.documentElement.scrollHeight - innerHeight;
    const position = range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0;
    progress.style.transform = 'scaleX(' + position + ')';
    let index = chapters.length - 1;
    const threshold = mast.offsetHeight + 32;
    if (position < 1) {
      while (index > 0 && chapters[index].getBoundingClientRect().top > threshold) index--;
    } else {
      // 文末短章可能无法滚到页顶。点击目录时仍应标出读者选中的章节。
      const target = links.findIndex(link => link.hash === location.hash);
      if (target > 0 && chapters[target].getBoundingClientRect().top >= 0) index = target;
    }
    const link = links[index];
    if (link === current) return;
    current?.removeAttribute('aria-current');
    link.setAttribute('aria-current', 'location');
    current = link;
    if (link.offsetTop < outline.scrollTop ||
        link.offsetTop + link.offsetHeight > outline.scrollTop + outline.clientHeight) {
      outline.scrollTop = link.offsetTop - outline.clientHeight / 2;
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule);
  window.addEventListener('hashchange', schedule);
  update();
})();
