// This adapter is only embedded by the loopback server. Serialize saves for each topic.
(() => {
  const status = document.getElementById('notice');
  const pending = new Map();
  const failed = new Set();
  function refresh() {
    status.textContent = failed.size
      ? '档案未写入。请先导出当前档案，再刷新并核对其他改动。'
      : pending.size
        ? '正在保存到本机…'
        : '';
  }
  async function flush(b) {
    try {
      let sent;
      do {
        sent = pending.get(b.id);
        const response = await fetch(location.href, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(b),
        });
        if (!response.ok) throw Error(await response.text());
        b.revision = (await response.json()).revision;
      } while (sent !== pending.get(b.id));
    } catch (e) {
      console.warn('保存未完成', e.message);
      failed.add(b.id);
    } finally {
      pending.delete(b.id);
      refresh();
    }
  }
  window.studyFiles.write = (b) => {
    if (failed.has(b.id)) return;
    const current = pending.get(b.id) || 0;
    pending.set(b.id, current + 1);
    refresh();
    if (!current) flush(b);
  };
  window.addEventListener('beforeunload', (e) => {
    if (pending.size || failed.size) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
})();
