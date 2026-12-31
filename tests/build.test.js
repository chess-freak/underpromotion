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
  assert.match(s.read('works/a.html'), /blog-post-content[\s\S]*href="\/repo\/%EA[^"]*\/">목록</);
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

test('글의 주소는 page.yaml과 상관없이 파일 경로를 따르고, 옆의 yaml이 바꿀 수 있다', async (t) => {
  const s = await site(t, {
    'page.yaml': `pages:
  - {link: /, sections: [{source: docs/works, type: portfolio}, {source: docs/blog, type: post}, {source: docs/one.md, type: post}]}
  - {link: /log/, source: docs/blog, type: post}
`,
    'docs/works/a.yaml': 'link: /가 나', 'docs/works/a.md': '# A\n\n[b](b.md) [c](/blog/2026/c.html)', 'docs/works/b.md': '# B\n\n[a](a.md#x) [a](/가%20나)',
    'docs/blog/2026/c.md': '# C', 'docs/one.md': '# One',
  }, { url: 'https://example.com', base: '/repo' });
  for (const file of ['가 나/index.html', 'works/b.html', 'blog/2026/c.html', 'one.html']) assert.ok(s.has(file), file);
  assert.equal(s.has('works/a.html'), false);
  assert.equal(s.read('works/b.html').match(/<a href="\/repo\/%EA%B0%80%20%EB%82%98\/(#x)?">a/g).length, 2);
  assert.match(s.read('가 나/index.html'), /<h1>A<\/h1>[\s\S]*href="\/repo\/works\/b\.html"[\s\S]*href="\/repo\/blog\/2026\/c\.html"/);
  assert.match(s.read('index.html'), /href="\/repo\/%EA%B0%80%20%EB%82%98\/" title/);
  assert.equal(s.read('sitemap.xml').match(/%EA%B0%80/g).length, 1);
});

test('글 옆의 yaml이 카드와 버튼을 정하고, 없으면 본문에서 가져온다', async (t) => {
  const s = await site(t, {
    'projects/a.md': '# A\n\n첫 문단\n\n![](body.png)', 'projects/a.yaml': 'thumbnail: ../img/t.png\nsummary: 한 줄 & 소개\nsocial: [{title: github, info: Code, url: "https://example.com/a"}]',
    'projects/b.md': '# B\n\n둘째 문단\n\n![](body.png)', 'projects/body.png': 'b', 'img/t.png': 't',
    '소개.md': '안녕', '소개.yaml': 'thumbnail: img/t.png\nimage_position: right',
    'projects/openapi.yaml': 'openapi: 3', 'projects/b.yml': 'version: 1',
  });
  const home = s.read('index.html');
  assert.match(home, /title="한 줄 &amp; 소개"[\s\S]*src="\/img\/t\.png"/);
  assert.match(home, /title="둘째 문단"[\s\S]*src="\/projects\/body\.png"/);
  assert.match(home, /about-wrapper--image-right[\s\S]*about-profile-side"><img src="\/img\/t\.png"/);
  assert.match(s.read('projects/a.html'), /href="https:\/\/example\.com\/a"/);
  assert.equal(s.has('소개.html'), false);
  assert.deepEqual(s.warnings, []);
});

test('잘못 적은 글 옆의 yaml을 알려준다', async (t) => {
  const wrong = (yaml, message) => assert.rejects(site(t, { 'a.yaml': yaml, 'a.md': '# A', 'c.md': '# C' }), message);
  await wrong('view: slides', /a\.yaml: 모르는 view "slides"/);
  await wrong('view: split\nsource: a.md', /두 개/);
  await wrong('view: split\nsource: [c.md, b.png]', /하나는 a\.md여야/);
  await wrong('view: split\nsource: [a.md, none.md]', /none\.md 문서가 없거나/);
  await wrong('view: marp\nsource: a.md', /split이나 slide일 때만/);
  await wrong('view: md\nthumnail: a.png', /모르는 설정 "thumnail"/);
  await wrong('link: ../x', /link는/);
  await assert.rejects(site(t, { 'a.md': '', 'a.yaml': 'link: /x', 'b.md': '', 'b.yaml': 'link: /x/' }), /둘 이상/);
  await assert.rejects(site(t, { 'a.md': '', 'page.yaml': 'pages: [{link: /x, view: md, source: a.md}]' }), /글 옆의 yaml/);
  const s = await site(t, { 'a.md': '---\nsummary: x\n---\n# A', 'b.yaml': 'view: md' });
  assert.match(s.warnings.join(), /b\.yaml: 이름이 같은[\s\S]*a\.md: summary/);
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

test('split은 소스 두 개를 왼쪽과 오른쪽에 놓는다', async (t) => {
  const s = await site(t, {
    'page.yaml': `pages:
  - {link: /, source: projects, type: portfolio}
`,
    'projects/a.yaml': 'view: split\nlink: /app\nsource: [https://example.com/, a.md]',
    'projects/deck.yaml': 'view: split\nlink: /talk\nsource: [deck.md, ../notes/note.md]',
    'projects/pic.yaml': 'view: split\nlink: /pic\nsource: [pic.md, p.png]',
    'projects/a.md': '---\ntitle: 앱\n---\n# 개요 & 소개\n\n본문\n\n---\n\n제목 없는 장\n\n> 인용\n>\n> ---\n>\n> 안쪽 줄',
    'projects/deck.md': '---\nmarp: true\n---\n# 발표', 'notes/note.md': '# 노트\n\n말할 것', 'projects/pic.md': '# 그림\n\n[노트](../notes/note.md)', 'projects/p.png': 'p',
  }, { base: '/repo' });
  const app = s.read('app/index.html');
  assert.match(app, /portfolio-right-content[\s\S]*splide[\s\S]*portfolio-left-preview[^>]*>[\s\S]*<iframe class="split-frame" src="https:\/\/example\.com\/"/);
  assert.equal(app.match(/class="splide__slide"/g).length, 2);
  assert.match(app, /<h1[^>]*>앱<\/h1>[\s\S]*<h2 id="개요--소개">개요 &amp; 소개<\/h2>/);
  assert.match(app, /<hr>/);
  const talk = s.read('talk/index.html');
  assert.match(talk, /<h1[^>]*>발표<\/h1>[\s\S]*<h2 id="노트">노트<\/h2>[\s\S]*portfolio-left-preview[\s\S]*class="slide"/);
  assert.match(s.read('pic/index.html'), /<img src="\/repo\/projects\/p\.png"/);
  assert.ok(s.has('projects/p.png'));
  // 함께 놓인 노트는 따로 카드가 되지 않고, 노트로 가는 링크는 그 페이지로 간다.
  assert.equal(s.read('index.html').match(/href="\/repo\/talk\/"/g).length, 1);
  assert.match(s.read('pic/index.html'), /<a href="\/repo\/talk\/">노트/);
  assert.equal(s.has('note.html'), false);
  assert.deepEqual(s.warnings, []);
});

test('marp는 Marp 엔진으로 그리고 그림 경로를 고친다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /blog/, source: blog}',
    'blog/a.yaml': 'view: marp\nlink: /deck',
    'blog/a.md': '---\nmarp: true\nsize: 4:3\n---\n# 표지\n\n![](a.png)\n\n---\n\n![bg](b.png)\n\n[글](c.md)', 'blog/a.png': 'a', 'blog/b.png': 'b', 'blog/c.md': '# C',
  }, { base: '/repo' });
  const page = s.read('deck/index.html');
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
    'a.md': '---\nmarp: true\ntheme: gaia\n---\n# 표지\n\n<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>\n\n---\n\n![bg right:40%](b.png)\n\n본문\n\n```js\nx\n```', 'b.png': 'b',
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

test('timeline은 기간과 설명을 이스케이프해 보여주고, 잘못 적으면 멈춘다', async (t) => {
  const page = (section) => ({ 'page.yaml': `pages:\n  - link: /\n    sections:\n      - ${section}\n      - {source: 소개.md}\n`, '소개.md': '안녕' });
  const s = await site(t, page('{title: 경력, type: timeline, items: [{period: 2024, title: "<회사>", description: 일}]}'));
  assert.match(s.read('index.html'), /id="timeline"[\s\S]*2024[\s\S]*&lt;회사&gt;[\s\S]*일/);
  await assert.rejects(site(t, page('{items: [{title: a}]}')), /type: timeline/);
  await assert.rejects(site(t, page('{type: timeline, items: [{period: 2024}]}')), /title/);
  await assert.rejects(site(t, page('{type: timeline, items: [{title: a, date: 2024}]}')), /"date"/);
});

test('다크 모드는 dark: false로 끈다', async (t) => {
  const on = await site(t, { 'a.md': '# A' });
  assert.match(on.read('style/style.css'), /:root:where\(\[data-theme="dark"\]\)/);
  assert.match(on.read('index.html'), /prefers-color-scheme: dark[\s\S]*class="theme-toggle"/);
  const off = await site(t, { 'a.md': '# A', 'configure.yaml': 'dark: false' });
  assert.doesNotMatch(off.read('style/style.css'), /data-theme="dark"\]\)/);
  assert.doesNotMatch(off.read('index.html'), /data-theme|class="theme-toggle"|prefers-color-scheme/);
});

test('제목에는 GitHub 규칙의 id를 붙이고, 언어를 적은 코드는 색을 입힌다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A\n\n## 설치 방법 (macOS)\n\n## 설치 방법 (macOS)\n\n```js\nconst a = "<b>";\n```\n\n```없는언어\n<i>\n```',
    'blog/b.md': '# B\n\n[설치](a.md#설치-방법-macos) [소개](../소개.md#경력) [처음](../소개.md)', '소개.md': '## 경력\n\n## About',
  });
  const html = s.read('blog/a.html');
  assert.match(html, /<h2 id="설치-방법-macos">[\s\S]*<h2 id="설치-방법-macos-1">/);
  assert.match(html, /<span class="hljs-keyword">const<\/span>[\s\S]*&lt;b&gt;/);
  assert.match(html, /&lt;i&gt;/);
  assert.match(s.read('blog/b.html'), /href="\/blog\/a\.html#[^"]+">설치[\s\S]*href="\/#[^"]+">소개[\s\S]*href="\/#about">처음/);
  // 구역의 id와 겹치는 제목은 번호를 붙인다.
  assert.match(s.read('index.html'), /<h2 id="about-1">/);
});

test('검색 자료에는 서식을 뺀 본문을 담는다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A\n\n첫 문단\n\n**둘째** [문단](https://example.com/)\n\n```js\nconst hidden = 1;\n```\n\n<div class="x">상자</div>\n\n<!-- 주석 -->',
    'blog/talk.md': '# 발표\n\n본문', 'blog/talk.yaml': 'view: split\nsource: [note.md, talk.md]', 'blog/note.md': '발표 노트',
  });
  const index = JSON.parse(s.read('search/search.json'));
  assert.equal(index.find((item) => item.title === 'A').body, '첫 문단 둘째 문단 const hidden = 1; 상자');
  assert.equal(index.find((item) => item.title === '발표').body, '본문 발표 노트');
});

test('같은 목록의 블로그 글은 날짜순으로 이전 글과 다음 글을 잇는다', async (t) => {
  const s = await site(t, {
    'blog/2026-01-01-a.md': '# 처음', 'blog/2026-01-02-b.md': '---\nmarp: true\n---\n# 가운데', 'blog/2026-01-03-c.md': '# 마지막',
    'projects/p.md': '# 작업',
  });
  const links = (file) => [...s.read(file).matchAll(/rel="(prev|next)" title="(?:이전|다음) 글: (\S+?)"/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(links('blog/2026-01-01-a.html'), ['next 가운데']);
  assert.deepEqual(links('blog/2026-01-02-b.html'), ['prev 처음', 'next 마지막']);
  assert.deepEqual(links('blog/2026-01-03-c.html'), ['prev 가운데']);
  assert.deepEqual(links('projects/p.html'), []);
});

test('블로그 글은 가장 큰 제목 두 단계로 목차를 만든다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A\n\n## 하나\n\n### 둘\n\n#### 셋\n\n> ## 인용\n\n## `<넷>`', 'blog/b.md': '# B\n\n## 하나뿐',
  });
  const toc = /<details class="toc"[\s\S]*?<\/details>/.exec(s.read('blog/a.html'))[0];
  assert.deepEqual([...toc.matchAll(/<li( class="toc-sub")?><a href="#([^"]+)">([^<]+)/g)].map((m) => [Boolean(m[1]), m[2], m[3]]),
    [[false, '하나', '하나'], [true, '둘', '둘'], [false, '넷', '&lt;넷&gt;']]);
  assert.doesNotMatch(s.read('blog/b.html'), /class="toc"/);
});

test('수식은 빌드할 때 그리고, 도표가 있는 페이지만 Mermaid를 불러온다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A\n\n가격은 $5와 $10, 식은 $x^2$\n\n$$\ny = 1\n$$\n\n```math\nz\n```\n\n`$코드$`',
    'blog/b.md': '# B\n\n```mermaid\ngraph TD\n  A --> B\n```', 'blog/c.md': '# C\n\n$\\없는명령$',
  }, { base: '/repo' });
  const math = s.read('blog/a.html');
  assert.equal(math.match(/class="katex"/g).length, 3);
  assert.match(math, /가격은 \$5와 \$10[\s\S]*<code>\$코드\$<\/code>/);
  assert.match(math, /href="\/repo\/style\/katex\/katex\.min\.css"/);
  assert.doesNotMatch(math, /mermaid/);
  assert.ok(s.has('style/katex/fonts/KaTeX_Main-Regular.woff2'));
  const diagram = s.read('blog/b.html');
  assert.match(diagram, /<pre class="mermaid">graph TD\n  A --&gt; B\n<\/pre>[\s\S]*mermaid\.min\.js/);
  assert.doesNotMatch(diagram, /katex/);
  assert.match(s.warnings.join(), /blog\/c\.md: 수식/);
});

test('태그는 어느 모양의 글에서도 이스케이프해 보여준다', async (t) => {
  const source = '---\ntags: ["Vec<T>"]\n---\n# 글';
  const s = await site(t, {
    'blog/a.md': source, 'projects/b.md': source,
    'blog/c.md': source, 'blog/c.yaml': 'view: marp',
    'blog/d.md': source, 'blog/d.yaml': 'view: split\nsource: [d.md, "https://example.com/"]',
  });
  for (const file of ['blog/a.html', 'projects/b.html', 'blog/c.html', 'blog/d.html', 'blog/index.html']) {
    const html = s.read(file);
    assert.match(html, /Vec&lt;T&gt;/, file);
    assert.doesNotMatch(html, /Vec<T>/, file);
  }
});

test('등록한 Marp 테마의 theme과 size를 쓰고, 없는 이름은 알려준다', async (t) => {
  const theme = "/* @theme doc */\n/* @size a4 794px 1123px */\n@import 'default';\n@font-face { font-family: d; src: url(d.woff2); }\nsection { background: url(bg.png); }";
  const s = await site(t, {
    'configure.yaml': 'marp_themes: themes/doc.css', 'themes/doc.css': theme, 'themes/d.woff2': 'f', 'themes/bg.png': 'b',
    'a.md': '---\nmarp: true\ntheme: doc\nsize: a4\n---\n# A', 'a.yaml': 'view: marp',
    'b.md': '---\nmarp: true\ntheme: doc\nsize: a4\n---\n# B',
    'c.md': '---\nmarp: true\ntheme: 없음\nsize: a4\n---\n# C',
  }, { base: '/repo' });
  assert.match(s.read('a.html'), /viewBox="0 0 794 1123"/);
  assert.match(s.read('b.html'), /style="--ratio: 0\.707"/);
  // @font-face는 shadow DOM 밖에도 적는다.
  assert.match(s.read('b.html'), /<style>@font-face \{[^}]*url\("\/repo\/themes\/d\.woff2"\)[^}]*\}<\/style>\s*<div class="deck"/);
  assert.match(s.read('a.html'), /url\("\/repo\/themes\/bg\.png"\)/);
  assert.ok(s.has('themes/d.woff2') && s.has('themes/bg.png'));
  assert.equal(s.warnings.length, 2);
  assert.match(s.warnings.join('\n'), /c\.md: theme "없음"[\s\S]*c\.md: size "a4"/);
  await assert.rejects(site(t, { 'configure.yaml': 'marp_themes: [x.css]', 'x.css': 'section {}', 'a.md': '---\nmarp: true\n---\n# A' }), /Marp 테마를 읽을 수 없습니다/);
});

const slides = (source) => `view: slide\nsource:\n${source.map((item) => `  - ${item}\n`).join('')}`;

test('slide는 소스를 적은 순서대로 잇고 layout에 맞는 크기를 정한다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '---\nmarp: true\npaginate: true\n---\n# 하나\n\n---\n\n# 둘',
    'blog/a.yaml': slides(['demo.html', '{ src: a.md, layout: tall }', '{ src: b.md }', 'v.mp4', 'https://example.com/']),
    'blog/b.md': '---\nmarp: true\ntheme: gaia\npaginate: true\n---\n# 셋', 'blog/demo.html': '<p>', 'blog/v.mp4': 'v',
  }, { base: '/repo' });
  const page = s.read('blog/a.html');
  assert.deepEqual([...page.matchAll(/data-layout="(\w+)"/g)].map((m) => m[1]), ['wide', 'tall', 'wide', 'wide', 'wide']);
  assert.match(page, /<iframe src="\/repo\/blog\/demo\.html"/);
  assert.match(page, /<video src="\/repo\/blog\/v\.mp4"/);
  assert.match(page, /<iframe src="https:\/\/example\.com\/"/);
  assert.deepEqual([...page.matchAll(/<svg data-marpit-svg[^>]*viewBox="0 0 ([\d ]+)"/g)].map((m) => m[1]), ['794 1123', '794 1123', '1280 720']);
  // tall이 섞이면 wide는 A4 가로가 되어 세로 두 장과 크기가 같다. theme을 고른 장은 테마의 크기를 쓴다.
  assert.match(page, /data-layout="wide" data-ratio="1\.4144"/);
  // 장 번호는 전체를 이어서 매긴다.
  assert.deepEqual([...new Set([...page.matchAll(/data-marpit-pagination="(\d+)"/g)].map((m) => m[1]))], ['2', '3', '4']);
  assert.match(page, /data-marpit-pagination-total="6"/);
  // theme을 고르지 않은 장만 사이트의 색을 따른다.
  assert.equal(page.match(/color-scheme: inherit/g).length, 1);
  assert.ok(s.has('blog/demo.html') && s.has('blog/v.mp4') && s.has('js/marp.js'));
  assert.equal(s.has('blog/b.html'), false);
  assert.deepEqual(s.warnings, []);
});

test('slide의 잘못된 값은 고칠 방법을 알려주며 멈춘다', async (t) => {
  const wrong = (yaml, message, md = '# A') => assert.rejects(site(t, { 'a.md': md, 'a.yaml': yaml, 'x.zip': 'z' }), message);
  await wrong(slides(['{ src: a.md, layout: high }']), /모르는 layout "high" \(가능한 값: wide, tall\)/);
  await wrong(slides(['{ src: a.md, use: markdown }']), /모르는 설정 "use"/);
  await wrong(slides(['{ layout: tall }', 'a.md']), /1번째 항목: src에/);
  await wrong(slides(['https://example.com/']), /그중 하나는 a\.md/);
  await wrong(slides(['a.md', 'x.zip']), /보여줄 수 없습니다/);
  await wrong(slides(['{ src: a.md, layout: tall }']), /size를 지우거나 layout을 wide로/, '---\nsize: 4:3\n---\n# A');
  await wrong('view: marp\nspread: 2', /layout: tall/);
});

test('social 버튼은 글의 제목 줄에 놓는다', async (t) => {
  const s = await site(t, { 'projects/a.md': '# A', 'projects/a.yaml': 'social: [{title: github, info: Code, url: "https://example.com/a"}]' });
  assert.match(s.read('projects/a.html'), /<header class="article-header">[\s\S]*href="https:\/\/example\.com\/a" class="btn-social" title="Code"[\s\S]*<\/header>/);
});

test('list는 목록의 생김새만 바꾸고 글의 화면은 type을 따른다', async (t) => {
  const files = { 'projects/a.md': '# 작업\n\n설명', 'blog/b.md': '---\ntags: [x]\n---\n# 글', 'blog/c.md': '# 다른 글' };
  const page = (a, b) => `pages:\n  - {link: /works/, source: projects, type: portfolio${a}}\n  - {link: /blog/, source: blog, type: post${b}}`;
  const plain = await site(t, { ...files, 'page.yaml': page('', '') });
  assert.match(plain.read('works/index.html'), /portfolio-flex-row/);
  assert.match(plain.read('blog/index.html'), /blog-post-list/);
  const s = await site(t, { ...files, 'page.yaml': page(', list: rows', ', list: cards') }, { base: '/repo' });
  assert.match(s.read('works/index.html'), /blog-post-list[\s\S]*href="\/repo\/projects\/a\.html"/);
  assert.match(s.read('blog/index.html'), /card-list[\s\S]*href="\/repo\/blog\/b\.html"[\s\S]*card-tags">x</);
  assert.match(s.read('projects/a.html'), /portfolio-body/);
  assert.match(s.read('blog/b.html'), /blog-post-content/);
  assert.match((await site(t, { ...files, 'page.yaml': page('', ', list: icons') })).read('blog/index.html'), /portfolio-flex-row/);
  const wrong = (yaml, message) => assert.rejects(site(t, { ...files, 'page.yaml': yaml }), message);
  await wrong(page(', list: grid', ''), /모르는 list "grid" \(가능한 값: rows, icons, cards, split\)/);
  await wrong('pages:\n  - {link: /, source: blog/b.md, type: about, list: rows}', /about은/);
  await wrong('pages:\n  - link: /\n    sections:\n      - {title: 활동, items: [a], list: rows}', /source의 문서를/);
});


test('페이지마다 언어, 설명, 도메인이 붙은 canonical을 넣는다', async (t) => {
  const files = { 'a.md': '# A\n\n첫 문단', 'configure.yaml': 'description: 사이트 설명' };
  const s = await site(t, files, { url: 'https://example.com', base: 'repo' });
  const article = s.read('a.html');
  assert.match(article, /<html lang="ko">/);
  assert.match(article, /<meta name="description" content="첫 문단">/);
  assert.match(article, /<link rel="canonical" href="https:\/\/example\.com\/repo\/a\.html">/);
  assert.equal(article.match(/name="description"/g).length, 1);
  assert.match(s.read('index.html'), /<meta name="description" content="사이트 설명">/);
  assert.match(s.read('index.html'), /<link rel="canonical" href="https:\/\/example\.com\/repo\/">/);
  const local = await site(t, { ...files, 'configure.yaml': 'lang: en' });
  assert.match(local.read('a.html'), /<html lang="en">/);
  assert.doesNotMatch(local.read('a.html'), /rel="canonical"/);
});

test('list: split은 대표 글을 화면과 함께 보여주고 목록의 id를 가져가지 않는다', async (t) => {
  const files = {
    'page.yaml': 'pages:\n  - link: /\n    sections:\n      - {source: projects/a.md, type: portfolio, list: split}\n      - {title: 프로젝트, source: projects, type: portfolio}\n',
    'projects/a.md': '# 작업 A\n\n설명', 'projects/a.yaml': 'preview: https://example.com/app/',
    'projects/b.md': '# 작업 B\n\n설명',
  };
  const home = (await site(t, files)).read('index.html');
  assert.match(home, /<section id="featured"[\s\S]*<iframe src="https:\/\/example\.com\/app\/"[\s\S]*작업 A[\s\S]*<section id="portfolio"/);
});
