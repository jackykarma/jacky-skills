// Requires only Node.js. Treat all lesson text as data, never as markup or code.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import notebook from '../assets/notebook.js';
export const { validate } = notebook;

export async function render(input) {
  const asset = (name) => readFile(new URL('../assets/' + name, import.meta.url), 'utf8');
  const template = await asset('index.html');
  const lessons =
    input === '--demo'
      ? await asset('lessons.js')
      : 'const lessons = ' +
        JSON.stringify([
          validate(JSON.parse((await readFile(input, 'utf8')).replace(/^\uFEFF/, ''))),
        ]).replaceAll('<', '\\u003c') +
        ';';
  let html = template;
  for (const [, tag, name] of template.matchAll(
    /<(script src|link rel="stylesheet" href)="([a-z]+\.(?:css|js))">(?:<\/script>)?/g,
  )) {
    const body = name === 'lessons.js' ? lessons : await asset(name);
    const script = tag === 'script src';
    const needle = script
      ? '<script src="' + name + '"></script>'
      : '<link rel="stylesheet" href="' + name + '">';
    html = html.replace(needle, () =>
      script ? '<script>' + body + '</script>' : '<style>' + body + '</style>',
    );
  }
  return html;
}
export async function build(input, output) {
  if (!output || !/\.html$/i.test(output)) throw Error('请指定 .html 输出文件');
  await writeFile(output, await render(input), { flag: 'wx' });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 4)
      throw new Error('node scripts/build.mjs <lesson.json|--demo> <output.html>');
    await build(...process.argv.slice(2));
    console.log(resolve(process.argv[3]));
  } catch (e) {
    console.error(e.code === 'EEXIST' ? '输出已存在，请换一个文件名。' : e.message);
    process.exitCode = 1;
  }
}
