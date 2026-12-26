import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { library, update, serve } from './library.mjs';
import { render } from './build.mjs';
import N from '../assets/notebook.js';

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'learning-coach-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return library(dir);
}
const example = () => N.create({ topic: '英语', goal: '和客户打电话', prefs: '只练一次', minutes: 7 });
test('linked skill locates the checkout lab and builds lessons there from another directory', async (t) => {
  const { root } = await temporary(t);
  const skill = join(root, 'checkout', 'skills', 'learning-coach');
  const lab = join(root, 'checkout', 'jacky-learning-lab');
  const installed = join(root, 'installed');
  await cp(new URL('../', import.meta.url), skill, { recursive: true });
  await symlink(skill, installed, 'junction');
  const run = (script, ...args) =>
    execFileSync(process.execPath, [join(installed, 'scripts', script), ...args], {
      cwd: root,
      env: { ...process.env, LEARNING_COACH_HOME: join(root, 'profile') },
      encoding: 'utf8',
      stdio: 'pipe',
    });
  assert.throws(() => run('library.mjs', 'materials-dir'), /jacky-learning-lab/);
  await mkdir(lab);
  const dir = JSON.parse(run('library.mjs', 'materials-dir'));
  assert.equal(dir, await realpath(lab));
  const topic = join(dir, 'english');
  await mkdir(topic);
  const input = join(topic, 'lesson.json');
  const output = join(topic, 'practice.html');
  await writeFile(input, JSON.stringify(N.practice(example())));
  run('build.mjs', input, output);
  assert.match(await readFile(output, 'utf8'), /和客户打电话/);
});

test('configured materials go to a separate checkout while answers stay local', async (t) => {
  const store = await temporary(t);
  const checkout = (await temporary(t)).root;
  const config = join(store.root, 'materials-dir.txt');
  const src = join(store.root, '听力稿.txt');
  const { id } = await store.save(example());
  await writeFile(config, checkout + '\n');
  await writeFile(src, 'first');
  const reopened = library(store.root);
  assert.equal(await reopened.materialsDir(), checkout);
  await reopened.collect(id, src);
  await writeFile(src, 'second');
  const b = await reopened.collect(id, src);
  const m = b.materials[0];
  assert.ok(m.location.startsWith(join(checkout, 'imports', id)));
  assert.equal(await readFile(m.location, 'utf8'), 'second');
  assert.equal(await readFile(m.history[0].location, 'utf8'), 'first');
  assert.equal((await store.get(id)).revision, b.revision);
  await assert.rejects(readFile(join(checkout, id + '.json')), { code: 'ENOENT' });
  await writeFile(config, 'relative');
  await assert.rejects(store.collect(id, src), /绝对路径/);
  await writeFile(config, join(checkout, 'missing'));
  await assert.rejects(store.collect(id, src), { code: 'ENOENT' });
  await assert.rejects(readFile(join(store.root, 'materials')), { code: 'ENOENT' });
});

test('same title, isolated goals, custom stages and stale edits', async (t) => {
  const store = await temporary(t);
  const a = await store.save(example());
  const b = await store.save(N.create({ topic: '英语', goal: '学会精读', minutes: 50 }));
  assert.notEqual(a.id, b.id);
  assert.equal(a.stages.length, 1);
  const draft = structuredClone(a);
  update(a, 'record', { kind: 'self', proof: '一次未核实尝试', next: '改变时间再约一次' });
  await store.save(update(a, 'revise', { minutes: 11, reason: '通勤时间' }));
  assert.equal((await store.get(a.id)).changes[0].before.minutes, 7);
  assert.equal((await store.get(b.id)).log.length, 0);
  await assert.rejects(store.save(draft), /已更新/);
  assert.throws(() => update(b, 'revise', { stages: b.stages.slice(1) }), /保留/);
  await assert.rejects(store.get('../escape'), /编号/);
});
test('short and longer drills, reschedule, assisted final task and topic migration', () => {
  const b = example();
  const short = N.validate(N.practice(b));
  const long = N.validate(N.practice(b, { minutes: 23, practice: '动手实验' }));
  assert.equal(short.steps.length, 1);
  assert.equal(
    long.steps.reduce((n, s) => n + s.min, 0),
    23,
  );
  assert.match(long.steps.at(-1).prompt, /测试结果/);
  assert.equal(b.minutes, 7);
  update(b, 'lesson', short);
  const original = b.sessions[0];
  original.completed = Date.now();
  const report = () => ({
    rows: [{ gap: [], weak: true, s: short.steps[0], status: '曾看提示' }],
    plan: '换题',
  });
  const [m] = N.migrate([original], original.id, report);
  assert.equal(m.log[0].kind, 'assisted');
  assert.equal(N.recommendation(m).instruction, '换题');
  m.log[0].review = '2020-01-01';
  assert.equal(N.recommendation(m).due.length, 1);
  N.finish(m, original, report());
  assert.equal(m.log.length, 1);
  N.verify(m);
});
test('a new goal or stage task supersedes a stale next exercise without losing the original', () => {
  const b = N.create({ topic: '代码评审', baseline: '熟练', minutes: 25 });
  update(b, 'record', { at: Date.now() - 2000, kind: 'gap', proof: '漏了边界输入', next: '运行用例' });
  update(b, 'revise', {
    minutes: 10,
    prefs: '通勤不能写代码',
    stages: b.stages.map((s) => ({ ...s, task: '手推分支', practice: '口头复述' })),
  });
  assert.equal(N.recommendation(b).instruction, '手推分支');
  assert.equal(b.log[0].next, '运行用例');
  assert.equal(b.changes[0].before.minutes, 25);
  assert.match(N.practice(b).steps.at(-1).prompt, /脱稿/);
});
test('archiving, revisions and copying selected learning material preserve older versions', async (t) => {
  const store = await temporary(t);
  const local = join(store.root, 'materials');
  await mkdir(local);
  await writeFile(join(store.root, 'materials-dir.txt'), local);
  const { id } = await store.save(example());
  const src = join(store.root, 'example.txt');
  await writeFile(src, 'first');
  const before = await store.collect(id, src);
  await writeFile(src, 'second');
  const b = await store.collect(id, src);
  assert.equal(b.materials.length, 1);
  const m = b.materials[0];
  assert.equal(m.history[0].location, before.materials[0].location);
  assert.equal(await readFile(join(store.root, m.history[0].location), 'utf8'), 'first');
  assert.equal(await readFile(join(store.root, m.location), 'utf8'), 'second');
  N.resource(b, { id: m.id, archived: true });
  assert.equal(N.sources(b).length, 0);
  N.resource(b, { id: m.id, archived: false, state: '需更新' });
  assert.equal(N.sources(b).length, 0);
  N.resource(b, { id: m.id, state: '正在用' });
  assert.equal(N.sources(b).length, 1);
  assert.throws(() => N.resource(b, { title: 'duplicate', location: m.location }), /已入库/);
});
test('offline build embeds app, local server only accepts same-origin writes', async (t) => {
  const store = await temporary(t);
  const lesson = join(store.root, 'lesson.txt');
  const c = N.practice(example());
  c.title = '</script> $&';
  await writeFile(lesson, JSON.stringify(c));
  const html = await render(lesson);
  assert.doesNotMatch(
    html,
    /<script src=|<link rel="stylesheet"|<\/script> \$&|window\.studyFiles=\{books:/,
  );
  const b = await store.save(example());
  const { url, server } = await serve(store);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const origin = new URL(url).origin;
  assert.equal((await fetch(origin)).status, 404);
  const response = await fetch(url);
  assert.match(await response.text(), new RegExp(b.id));
  const options = {
    method: 'POST',
    headers: { origin: 'https://example.org', 'Content-Type': 'application/json' },
    body: JSON.stringify(b),
  };
  assert.equal((await fetch(url, options)).status, 403);
  options.headers.origin = origin;
  assert.equal((await fetch(url, options)).status, 200);
  assert.equal((await fetch(url, options)).status, 409);
});
