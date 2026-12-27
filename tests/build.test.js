import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../lib/build.js';

async function site(t, files, options = {}) {
  const temp = mkdtempSync(path.join(tmpdir(), 'underpromotion-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'docs');
  const out = path.join(temp, 'site');
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  }
  const result = await build({ root, out, ...options });
  return { ...result, root, out, has: (f) => existsSync(path.join(out, f)), read: (f) => readFileSync(path.join(out, f), 'utf8') };
}

test('설정 없이 폴더 이름으로 타깃을 정한다', async (t) => {
  const s = await site(t, { '소개.md': '안녕하세요', 'projects/a.md': '# 작업 A\n\n설명', 'blog/b.md': '# 글 B\n\n내용', 'README.md': '안내' });
  const home = s.read('index.html');
  for (const id of ['about', 'portfolio', 'blog']) assert.match(home, new RegExp(`<section id="${id}"`));
  assert.match(home, /안녕하세요/);
  assert.match(s.read('blog/b.html'), /blog-post-content/);
  assert.match(s.read('projects/a.html'), /portfolio-body/);
  assert.equal(s.has('README.html'), false);
});

test('문서의 target이 폴더보다 앞선다', async (t) => {
  const s = await site(t, { 'blog/a.md': '---\ntarget: portfolio\n---\n# A' });
  assert.match(s.read('blog/a.html'), /portfolio-body/);
  await assert.rejects(site(t, { 'a.md': '---\ntarget: potfolio\n---\n' }), /모르는 target "potfolio"/);
});

test('구역은 source와 tag로 고르고 나머지 구역이 남은 문서를 받는다', async (t) => {
  const s = await site(t, {
    'configure.yaml': 'sections:\n  - {title: 게임, target: portfolio, source: works, tag: 게임}\n  - {title: 기타, target: portfolio}\n',
    'works/a.md': '---\ntags: [게임]\n---\n# 가나', 'works/b.md': '# 다라', 'memo.md': '# 메모',
  });
  const [, game, rest] = s.read('index.html').split('<section id="portfolio');
  assert.ok(game.includes('가나') && !game.includes('다라'));
  assert.ok(rest.includes('다라') && !rest.includes('가나'));
  assert.equal(s.has('memo.html'), false);
  assert.match(s.warnings.join(), /memo\.md/);
});

test('링크와 그림에 base를 붙이고 가리킨 파일만 복사한다', async (t) => {
  const s = await site(t, {
    'projects/한글 작업.md': '# A\n\n![그림](a.png) [글](../blog/b.md#절) <img src="c.png">', 'blog/b.md': '# B',
    'projects/a.png': 'a', 'projects/c.png': 'c', 'projects/secret.txt': 'x', '.env': 'x', 'blog/d.md': '[x](../.env) [y](../../밖.txt)',
  }, { url: 'https://example.com', base: '/repo' });
  const page = s.read('projects/한글 작업.html');
  assert.match(page, /src="\/repo\/projects\/a\.png"/);
  assert.match(page, /src="\/repo\/projects\/c\.png"/);
  assert.match(page, /href="\/repo\/blog\/b\.html#/);
  assert.ok(s.has('projects/a.png') && s.has('projects/c.png'));
  assert.ok(!s.has('projects/secret.txt') && !s.has('.env'));
  assert.equal(s.warnings.filter((w) => w.includes('찾을 수 없습니다')).length, 2);
  assert.match(s.read('sitemap.xml'), /https:\/\/example\.com\/repo\/projects\/%ED/);
  assert.match(s.read('index.html'), /href="\/repo\/projects\/%ED/);
});

test('카드 표시가 없어도 미리보기 문서의 본문이 나온다', async (t) => {
  const s = await site(t, { 'projects/a.md': '---\npreview: https://example.com/\n---\n# A\n\n본문 <!-- 메모 --> 뒤' });
  const page = s.read('projects/a.html');
  assert.match(page, /<iframe src="https:\/\/example\.com\/"/);
  assert.match(page, /본문\s+뒤/);
});

test('제목을 이스케이프하고 날짜를 그대로 쓴다', async (t) => {
  const s = await site(t, { 'blog/a.md': '---\ndate: 2025-01-01\n---\n# A `<b>` & "C"', 'blog/2024-02-03-old.md': 'x' });
  assert.match(s.read('blog/a.html'), /<h1>A &lt;b&gt; &amp; &quot;C&quot;<\/h1>/);
  assert.match(s.read('blog/a.html'), /2025\.01\.01/);
  assert.match(s.read('blog/2024-02-03-old.html'), /<h1>old<\/h1>[\s\S]*2024\.02\.03/);
});

test('빌더가 만들지 않은 폴더는 지우지 않는다', async (t) => {
  const s = await site(t, { 'a.md': '# A' });
  await build({ root: s.root, out: s.out });
  await assert.rejects(build({ root: s.root, out: s.root }), /문서 폴더 자신/);
  mkdirSync(path.join(s.root, 'keep'));
  writeFileSync(path.join(s.root, 'keep/x'), 'x');
  await assert.rejects(build({ root: s.root, out: path.join(s.root, 'keep') }), /만들지 않은 파일/);
  assert.ok(existsSync(path.join(s.root, 'keep/x')));
});

test('예시 사이트의 내부 링크가 모두 이어진다', async (t) => {
  const temp = mkdtempSync(path.join(tmpdir(), 'underpromotion-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const out = path.join(temp, 'site');
  const { warnings } = await build({ root: fileURLToPath(new URL('../example', import.meta.url)), out, base: '/repo' });
  assert.deepEqual(warnings, []);
  for (const file of readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    for (const [, link] of readFileSync(path.join(out, file), 'utf8').matchAll(/\s(?:src|href)="(\/(?!\/)[^"#?]*)/g)) {
      assert.ok(link.startsWith('/repo/'), `${file}: ${link}`);
      const target = decodeURIComponent(link.slice(6));
      assert.ok(existsSync(path.join(out, !target || target.endsWith('/') ? `${target}index.html` : target)), `${file}: ${link}`);
    }
  }
});
