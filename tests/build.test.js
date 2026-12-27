import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../builder/build.js';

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

test('설정 없이 폴더 이름으로 타입을 정한다', async (t) => {
  const s = await site(t, { '소개.md': '안녕하세요', 'projects/a.md': '# 작업 A\n\n설명', 'blog/b.md': '# 글 B\n\n내용', 'README.md': '안내' });
  const home = s.read('index.html');
  for (const id of ['about', 'portfolio', 'blog']) assert.match(home, new RegExp(`<section id="${id}"`));
  assert.match(home, /안녕하세요/);
  assert.match(s.read('blog/b.html'), /blog-post-content/);
  assert.match(s.read('projects/a.html'), /portfolio-body/);
  assert.equal(s.has('README.html'), false);
});

test('page.yaml의 링크마다 source의 문서를 type대로 보여준다', async (t) => {
  const s = await site(t, {
    'page.yaml': `pages:
  - link: /
    sections:
      - {title: 게임, source: works, type: portfolio, tag: 게임, limit: 1}
      - {title: 기타, source: works, type: portfolio, exclude_tag: 게임}
  - {link: /게임 모음, title: 모음, description: 모두 모았다, source: works, type: post, sort: title}
`,
    'works/a.md': '---\ntags: [게임]\ndate: 2025-01-02\n---\n# 가나\n\n[목록](/게임%20모음/)', 'works/b.md': '---\ndate: 2025-01-01\n---\n# 다라',
    'works/c.md': '---\ntags: [게임]\ndate: 2024-01-01\n---\n# 마바', 'memo.md': '# 메모',
  }, { base: '/repo' });
  const [, game, rest] = s.read('index.html').split('<section id="portfolio');
  assert.ok(game.includes('가나') && !game.includes('다라') && !game.includes('마바'));
  assert.match(game, /href="\/repo\/%EA[^"]*\/">더보기/);
  assert.ok(rest.includes('다라') && !rest.includes('가나'));
  assert.match(s.read('게임 모음/index.html'), /<h1[^>]*>모음<\/h1>[\s\S]*모두 모았다[\s\S]*blog-post-item[\s\S]*가나[\s\S]*다라[\s\S]*마바/);
  // 상세 페이지는 첫 화면의 카드가 아니라 글을 모아 둔 페이지의 type을 따른다.
  assert.match(s.read('works/a.html'), /blog-post-content[\s\S]*href="\/repo\/%EA[^"]*\/">목록<[\s\S]*목록으로/);
  assert.ok(s.has('works/c.html'));
  assert.equal(s.has('memo.html'), false);
  assert.equal(s.has('blog/index.html'), false);
  assert.match(s.warnings.join(), /memo\.md/);
});

test('page.yaml의 type이 폴더 이름보다 앞서고, 첫 화면을 빼면 자동으로 만든다', async (t) => {
  const s = await site(t, { 'page.yaml': 'pages:\n  - {link: /log/, source: blog, type: portfolio}', 'blog/a.md': '# A' });
  assert.match(s.read('blog/a.html'), /portfolio-body/);
  assert.match(s.read('log/index.html'), /portfolio-flex-row/);
  assert.match(s.read('index.html'), /<section id="portfolio"/);
});

test('잘못 적은 page.yaml을 알려준다', async (t) => {
  const wrong = (yaml, message) => assert.rejects(site(t, { 'page.yaml': `pages:\n${yaml}`, 'a.md': '# A' }), message);
  await wrong('  - {link: /}', /source/);
  await wrong('  - {link: /, source: a.md, type: card}', /모르는 type/);
  await wrong('  - {link: ../x, source: a.md}', /link는/);
  await wrong('  - {link: /../x, source: a.md}', /link는/);
  await wrong('  - {link: /x, source: a.md}\n  - {link: /x/, source: a.md}', /두 번/);
  const s = await site(t, { 'page.yaml': 'pages:\n  - {link: /, sections: [{title: 빈 곳, source: 없음}, {source: a.md}]}', 'a.md': '# A' });
  assert.match(s.warnings.join(), /빈 곳/);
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

test('split-preview는 미리보기 옆에 ---로 나눈 카드를 보여준다', async (t) => {
  const s = await site(t, { 'projects/a.md': '---\ntype: split-preview\ntitle: 앱\npreview: https://example.com/\n---\n# 개요 & 소개\n\n본문\n\n---\n\n제목 없는 장\n\n> 인용\n>\n> ---\n>\n> 안쪽 줄' });
  const page = s.read('projects/a.html');
  assert.match(page, /<iframe src="https:\/\/example\.com\/"/);
  assert.equal(page.match(/class="splide__slide"/g).length, 2);
  assert.match(page, /<h1[^>]*>앱<\/h1>[\s\S]*<h2>개요 &amp; 소개<\/h2>/);
  assert.match(page, /<hr>/);
  await assert.rejects(site(t, { 'a.md': '---\ntype: split-preview\n---\n' }), /preview에/);
  await assert.rejects(site(t, { 'a.md': '---\ntype: slide\n---\n' }), /모르는 type "slide"/);
});

test('marp는 Marp 엔진으로 그리고 그림 경로를 고친다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '---\ntype: marp\nsize: 4:3\n---\n# 표지\n\n![](a.png)\n\n---\n\n![bg](b.png)\n\n[글](c.md)', 'blog/a.png': 'a', 'blog/b.png': 'b', 'blog/c.md': '# C',
  }, { base: '/repo' });
  const page = s.read('blog/a.html');
  assert.equal(page.match(/<svg data-marpit-svg/g).length, 2);
  assert.match(page, /viewBox="0 0 960 720"/);
  assert.match(page, /src="\/repo\/blog\/a\.png"/);
  assert.match(page, /url\(&quot;\/repo\/blog\/b\.png&quot;\)/);
  assert.match(page, /href="\/repo\/blog\/c\.html"/);
  assert.ok(s.has('blog/a.png') && s.has('blog/b.png') && s.has('js/marp.js'));
  assert.doesNotMatch(s.read('blog/c.html'), /marpit/);
});

test('marp-reactive는 테마와 배경을 두고 SVG 틀만 없앤다', async (t) => {
  const s = await site(t, {
    'a.md': '---\ntype: marp-reactive\ntheme: gaia\n---\n# 표지\n\n<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>\n\n---\n\n![bg right:40%](b.png)\n\n본문\n\n```js\nx\n```', 'b.png': 'b',
  });
  const page = s.read('a.html');
  assert.equal(page.match(/<div class="slide">/g).length, 2);
  assert.doesNotMatch(page, /<svg data-marpit-svg|<\/?foreignObject/);
  assert.match(page, /<svg viewBox="0 0 1 1"><path d="M0 0" ?\/?>(<\/path>)?<\/svg>/);
  assert.match(page, /style="--share:60%"/);
  assert.doesNotMatch(page, /<pre is=/);
  assert.match(page, /--size: max\(16px, 2\.7344cqi\)/);
  assert.match(page, /url\(&quot;\/b\.png&quot;\)/);
});

test('css 파일을 기본 CSS 다음에 불러오고 가리킨 파일을 복사한다', async (t) => {
  const files = { 'a.md': '# A', 'theme/my.css': `@import url("https://example.com/f.css");
/* url(없음.png) @import "x.css" */
:root { --accent-color: red; }
a { background: url(../img/b.png); mask: url( 'c d.svg#x' ) }
b { background: url("data:image/svg+xml,(1)") }`, 'img/b.png': 'b', 'theme/c d.svg': 'c' };
  const s = await site(t, { ...files, 'configure.yaml': 'css: theme/my.css' }, { base: '/repo' });
  assert.match(s.read('index.html'), /\/repo\/style\/style\.css">\s*<link rel="stylesheet" href="\/repo\/style\/custom\.css">/);
  const css = s.read('style/custom.css');
  assert.ok(css.includes('url("/repo/img/b.png")') && css.includes('url("/repo/theme/c%20d.svg#x")'));
  assert.ok(css.includes('url("https://example.com/f.css")') && css.includes('url("data:image/svg+xml,(1)")'));
  assert.ok(s.has('img/b.png') && s.has('theme/c d.svg'));
  assert.deepEqual(s.warnings, []);

  const plain = await site(t, files);
  assert.equal(plain.has('style/custom.css'), false);
  assert.doesNotMatch(plain.read('index.html'), /custom\.css/);
  assert.match((await site(t, { 'a.md': '# A', 'm.css': '@import "x.css";', 'configure.yaml': 'css: m.css' })).warnings.join(), /@import/);
  await assert.rejects(site(t, { ...files, 'configure.yaml': 'css: none.css' }), /css 파일이 없습니다/);
  await assert.rejects(site(t, { ...files, 'configure.yaml': 'css: ../x.css' }), /문서 폴더 안/);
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

test('데모 사이트의 내부 링크가 모두 이어진다', async (t) => {
  const temp = mkdtempSync(path.join(tmpdir(), 'underpromotion-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const out = path.join(temp, 'site');
  const { warnings } = await build({ root: fileURLToPath(new URL('../demo', import.meta.url)), out, base: '/repo' });
  assert.deepEqual(warnings, []);
  for (const file of readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    for (const [, link] of readFileSync(path.join(out, file), 'utf8').matchAll(/\s(?:src|href)="(\/(?!\/)[^"#?]*)/g)) {
      assert.ok(link.startsWith('/repo/'), `${file}: ${link}`);
      const target = decodeURIComponent(link.slice(6));
      assert.ok(existsSync(path.join(out, !target || target.endsWith('/') ? `${target}index.html` : target)), `${file}: ${link}`);
    }
  }
});
