// Node 18+, no package installation. One versioned document per learning goal.
import { homedir } from 'node:os';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  constants,
  copyFile,
  mkdir,
  readFile,
  writeFile,
  readdir,
  stat,
  rename,
  unlink,
  open,
} from 'node:fs/promises';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import N from '../assets/notebook.js';
import { render } from './build.mjs';
import { isMain } from './cli.mjs';

const read = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
export function library(root = process.env.LEARNING_COACH_HOME || join(homedir(), '.learning-coach')) {
  const path = (id) => {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error('无效的档案编号');
    return join(root, id + '.json');
  };
  async function get(id) {
    const book = N.verify(await read(path(id)));
    if (book.id !== id) throw Error('档案编号与文件名不符');
    return book;
  }
  async function list() {
    await mkdir(root, { recursive: true, mode: 0o700 });
    const names = (await readdir(root)).filter((f) => f.endsWith('.json'));
    const books = [];
    for (const f of names) {
      try {
        books.push(await get(f.slice(0, -5)));
      } catch (e) {
        console.warn('已跳过无法读取的档案 ' + f + '。' + e.message);
      }
    }
    return books.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  }
  async function save(input) {
    const b = N.verify(structuredClone(input)),
      file = path(b.id),
      tmp = file + '.' + randomUUID() + '.tmp';
    await mkdir(root, { recursive: true, mode: 0o700 });
    const lock = await open(file + '.lock', 'wx', 0o600);
    try {
      let previous;
      try {
        previous = await get(b.id);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      if (previous ? !b.revision || b.revision !== previous.revision : !!b.revision)
        throw Error('另一处已更新档案，请保留当前副本，重新读取后再合并。');
      b.revision = randomUUID();
      b.updated = Date.now();
      await writeFile(tmp, JSON.stringify(b, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      await rename(tmp, file);
      return b;
    } finally {
      await lock.close();
      await unlink(file + '.lock');
      await unlink(tmp).catch(() => {});
    }
  }
  const localMaterials = resolve(root, 'materials');
  async function materialsDir() {
    const config = join(root, 'materials-dir.txt');
    let folder;
    try {
      folder = (await readFile(config, 'utf8')).trim();
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      // Resolve the lab from the skill checkout, never from the caller's working directory.
      folder = fileURLToPath(new URL('../../../jacky-learning-lab', import.meta.url));
    }
    try {
      if (isAbsolute(folder) && (await stat(folder)).isDirectory()) return resolve(folder);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      e.message = `找不到资料目录 ${folder}，请在 ${config} 中填写资料库的绝对路径。`;
      throw e;
    }
    throw Error(`请在 ${config} 中填写已有目录的绝对路径。`);
  }
  // Only the local CLI may copy a learner-selected file. Never follow a path from a browser request.
  async function collect(id, source) {
    const b = await get(id);
    const dir = await materialsDir();
    const base = dir === localMaterials ? 'materials' : join(dir, 'imports');
    const location = join(base, b.id, randomUUID(), basename(source));
    const target = resolve(root, location);
    const prev = b.materials.find((m) => m.original === resolve(source));
    N.resource(b, {
      id: prev?.id,
      title: prev?.title || basename(source),
      stage: prev?.stage ?? b.current,
      location,
      original: resolve(source),
      state: '待核对',
      archived: false,
    });
    await mkdir(join(target, '..'), { recursive: true, mode: 0o700 });
    await copyFile(source, target, constants.COPYFILE_EXCL);
    try {
      return await save(b);
    } catch (e) {
      await unlink(target);
      throw e;
    }
  }
  return { root, get, list, save, collect, materialsDir };
}

export function update(book, action, entry) {
  if (action === 'revise') {
    const { reason, ...fields } = entry;
    if (fields.stages) fields.stages = fields.stages.map((s) => ({ ...s, id: s.id || N.uid() }));
    if (fields.stages && book.stages.some((s) => !fields.stages.find((t) => t.id === s.id)))
      throw Error('保留原阶段编号。不再使用时，把 archived 设为 true。');
    N.change(book, fields, reason);
  } else if (action === 'record') N.addEvidence(book, entry);
  else if (action === 'material') N.resource(book, entry);
  else if (action === 'lesson') {
    const c = N.validate(entry);
    if (c.source && !book.materials.some((m) => m.location === c.source[1])) {
      N.resource(book, {
        stage: book.current,
        title: c.source[0],
        location: c.source[1],
        type: '方法出处',
        note: c.why,
      });
    }
    book.sessions.unshift({
      course: c,
      stageId: book.current,
      id: Date.now(),
      pos: 0,
      results: c.steps.map(() => ({ tries: [], marks: [], picks: [] })),
    });
    book.active = book.sessions[0].id;
    book.view = 'path';
  } else throw Error('未知操作 ' + action);
  return N.verify(book);
}

// Only a process holding this local session URL can access the private library.
export async function serve(store) {
  const token = '/' + randomUUID();
  const template = await render('--demo');
  const sync = await readFile(new URL('./sync.js', import.meta.url), 'utf8');
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.url !== token || req.headers.host !== host) {
      res.writeHead(404).end();
      return;
    }
    try {
      if (req.method === 'GET') {
        const books = JSON.stringify(await store.list()).replaceAll('<', '\\u003c');
        const html = template.replace(
          '<script>',
          () => '<script>window.studyFiles={books:' + books + '};\n' + sync + '</script><script>',
        );
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(html);
        return;
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json'
      ) {
        res.writeHead(403).end();
        return;
      }
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16 * 1024 * 1024) {
          res.writeHead(413).end('单份档案超过 16 MB，请拆分或备份。');
          return;
        }
        chunks.push(chunk);
      }
      const b = await store.save(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ revision: b.revision }));
    } catch (e) {
      res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' }).end(e.message);
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  return { server, url: 'http://127.0.0.1:' + server.address().port + token };
}

async function main([command, id, input]) {
  const store = library();
  const info = (b) => ({
    id: b.id,
    topic: b.topic,
    goal: b.goal,
    current: N.stage(b).name,
    paused: b.paused,
    updated: b.updated,
  });
  if (command === 'serve') {
    const { url } = await serve(store);
    console.log('仅本机访问，按 Ctrl+C 停止。请勿分享此地址。\n' + url);
    return;
  }
  if (command === 'list') return (await store.list()).map(info);
  if (command === 'materials-dir') return store.materialsDir();
  if (command === 'show') return store.get(id);
  if (command === 'outline') return N.outline(await store.get(id));
  if (command === 'collect') return info(await store.collect(id, input));
  if (command === 'new' || command === 'import') {
    const json = await read(id);
    const b = command === 'new' ? N.create(json) : N.verify(json);
    if (command === 'import') {
      b.id = N.uid();
      delete b.revision;
    } else for (const entry of json.materials || []) N.resource(b, entry);
    return info(await store.save(b));
  }
  if (['record', 'revise', 'material', 'lesson'].includes(command)) {
    const b = await store.get(id);
    return info(await store.save(update(b, command, await read(input))));
  }
  throw Error(
    'list | materials-dir | show/outline ID | new FILE | import FILE | revise/record/material/lesson/collect ID FILE | serve',
  );
}
if (isMain(import.meta)) {
  main(process.argv.slice(2))
    .then((result) => {
      if (result) console.log(JSON.stringify(result, null, 2));
    })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
