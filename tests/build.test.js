import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../builder/build.js';
import { findChrome } from '../builder/pdf.js';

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
  assert.match(s.read('projects/a.html'), /blog-post-content/);
  assert.equal(s.has('README.html'), false);
});

test('맨 위나 docs/의 index.md는 소개로 본다', async (t) => {
  for (const file of ['index.md', 'docs/index.md']) {
    const s = await site(t, { [file]: '안녕하세요', 'blog/b.md': '# B' });
    assert.match(s.read('index.html'), /<section id="about"[\s\S]*안녕하세요/);
  }
});

test('주소가 겹치면 겹친 곳을 알려준다', async (t) => {
  await assert.rejects(site(t, { 'blog/index.md': '# A' }), /blog\/index\.html[\s\S]*\/blog\/ 페이지, blog\/index\.md/);
});

test('없는 source는 비슷한 경로를 알려주고, 빌드가 멈춰도 알려준다', async (t) => {
  const page = (...sources) => `pages:\n  - link: /\n    sections:\n${sources.map((source) => `      - {source: ${source}}\n`).join('')}`;
  const s = await site(t, { 'page.yaml': page('docs/project', 'docs/Intro.md', 'a.md'), 'a.md': '', 'docs/intro.md': '', 'docs/projects/p.md': '' });
  const warnings = s.warnings.join('\n');
  assert.match(warnings, /"docs\/project" 경로가 없습니다\. "docs\/projects"/);
  assert.match(warnings, /"docs\/Intro\.md" 경로가 없습니다\. "docs\/intro\.md"/);
  await assert.rejects(site(t, { 'page.yaml': page('docs/project'), 'docs/projects/p.md': '' }),
    (error) => error.warnings.some((w) => w.includes('"docs/projects"')));
});

test('sources는 적은 순서대로 놓고, 같은 문서는 한 번만 넣는다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /all/, sources: [w/c.md, w/a.md, w]}\n',
    'w/a.md': '---\ndate: 2025-01-01\n---\n# 가', 'w/b.md': '---\ndate: 2025-01-04\n---\n# 나',
    'w/c.md': '---\ndate: 2025-01-02\n---\n# 다', 'w/d.md': '---\ndate: 2025-01-03\n---\n# 라',
  });
  const titles = [...s.read('all/index.html').matchAll(/class="blog-post-title">([^<]*)/g)].map(([, title]) => title);
  assert.deepEqual(titles, ['다', '가', '나', '라']);
  await assert.rejects(site(t, { 'page.yaml': 'pages:\n  - {link: /, source: a.md, sources: [a.md]}', 'a.md': '' }), /source와 sources 중 하나/);
  await assert.rejects(site(t, { 'page.yaml': 'pages:\n  - {link: /, sources: a.md}', 'a.md': '' }), /목록으로/);
});

test('intro로 시작하는 페이지에는 페이지 제목을 겹쳐 쓰지 않는다', async (t) => {
  const s = await site(t, { 'page.yaml': 'pages:\n  - {link: /all/, title: 전체 보기, sections: [{type: intro, title: 내 이름}, {source: a.md, type: collection}]}', 'a.md': '# A' });
  const all = s.read('all/index.html');
  assert.match(all, /<h1>내 이름<\/h1>/);
  assert.doesNotMatch(all, /class="section-title">전체 보기/);
});

test('iframe 뒤에는 인쇄에만 보일 그림이나 주소를 붙인다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A\n\n<iframe src="https://example.com/a" title="앱" data-poster="s.png"></iframe>\n\n<iframe src="https://example.com/b" title="영상"></iframe>',
    'blog/s.png': 'x',
  });
  const html = s.read('blog/a.html');
  assert.match(html, /<a class="iframe-print" href="https:\/\/example\.com\/a"><img src="\/blog\/s\.png" alt="앱"><\/a>/);
  assert.match(html, /<a class="iframe-print" href="https:\/\/example\.com\/b">영상 · https:\/\/example\.com\/b<\/a>/);
  assert.ok(s.has('blog/s.png'));
});

test('list: collection은 iframe을 실행하지 않고 그림이나 주소를 보여준다', async (t) => {
  const frame = '<iframe src="https://example.com/a" title="앱" data-poster="s.png"></iframe>';
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /all/, source: blog, type: collection}',
    'blog/a.md': `# A\n\n${frame}`, 'blog/b.md': `---\nmarp: true\n---\n\n${frame}\n\n---\n\n${frame}`, 'blog/s.png': 'x',
  });
  const all = s.read('all/index.html');
  assert.doesNotMatch(all, /<iframe/);
  // 문서 하나, b의 장 둘과 b의 본문 둘
  assert.equal(all.match(/class="iframe-still" href="https:\/\/example\.com\/a"><img src="\/blog\/s\.png"/g).length, 5);
  assert.match(s.read('blog/a.html'), /<iframe/);
});

test('list: collection은 exclude에 적은 _class의 장을 뺀다', async (t) => {
  const deck = '---\nmarp: true\npaginate: true\n---\n\n# A\n\n표지\n\n---\n\n<!-- _class: app wide -->\n\n앱 화면\n\n---\n\n마지막';
  const page = (exclude) => `pages:\n  - {link: /all/, source: blog, type: collection, exclude: ${exclude}}`;
  const s = await site(t, { 'page.yaml': page('[app, 없음]'), 'blog/a.md': deck });
  const all = s.read('all/index.html');
  assert.doesNotMatch(all, /앱 화면/);
  assert.equal(all.match(/<svg data-marpit-svg/g).length, 2);
  // 남은 장에 쪽 번호를 다시 매긴다.
  assert.match(all, /data-marpit-pagination="2"[^>]*data-marpit-pagination-total="2"/);
  assert.match(all, /<div class="deck-reading [a-z-]+">[\s\S]*표지[\s\S]*마지막/);
  assert.match(s.warnings.join(), /exclude의 없음/);
  assert.match(s.read('blog/a.html'), /앱 화면/);
  await assert.rejects(site(t, { 'page.yaml': page('app'), 'blog/a.md': deck }), /exclude에는/);
  await assert.rejects(site(t, { 'page.yaml': 'pages:\n  - {link: /all/, source: blog, exclude: [app]}', 'blog/a.md': deck }), /type: collection에만/);
});

test('list: collection은 쪽 번호를 글마다 이어 매기고, 한 장짜리 글도 문서로 펼친다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /all/, source: blog, type: collection, sort: title}',
    'blog/a.md': '---\nmarp: true\npaginate: true\ntitle: 가\n---\n\n<!-- _paginate: false -->\n\n표지\n\n---\n\n둘째',
    'blog/b.md': '---\nmarp: true\npaginate: true\ntitle: 나\n---\n\n한 장짜리 글',
  });
  const all = s.read('all/index.html');
  const numbers = [...all.matchAll(/data-marpit-pagination="(\d+)"[^>]*data-marpit-pagination-total="(\d+)"/g)].map(([, n, total]) => `${n}/${total}`);
  assert.deepEqual(numbers, ['2/3', '3/3']);
  assert.match(all, /<div class="deck-reading [a-z-]+">\s*<p>한 장짜리 글/);
  assert.match(s.read('blog/b.html'), /<div class="deck-reading [a-z-]+">\s*<p>한 장짜리 글/);
});

test('list: collection의 notes는 발표자 노트를 문서에만 그 장의 끝에 펼친다', async (t) => {
  const deck = '---\nmarp: true\n---\n\n<!-- 표지 노트 -->\n\n## 첫 장\n\n---\n\n<!-- _class: app -->\n\n<!-- 뺄 노트 -->\n\n앱\n\n---\n\n<!--\n설명 **굵게**\n\n[링크](b.md)\n-->\n\n## <!-- fit --> 셋째\n\n본문 끝';
  const files = { 'blog/a.md': deck, 'blog/b.md': '# B' };
  const page = (extra) => `pages:\n  - {link: /all/, source: blog, type: collection, exclude: [app]${extra}}`;
  const reading = (s) => /<div class="deck-reading [a-z-]+">([\s\S]*?)<\/article>/.exec(s.read('all/index.html'))[1];
  const s = await site(t, { ...files, 'page.yaml': page(', notes: true') });
  assert.match(reading(s), /첫 장<\/h2>\s*(<!--[\s\S]*?-->\s*)*<div class="note">\s*<p>표지 노트<\/p>[\s\S]*본문 끝<\/p>\s*<div class="note">\s*<p>설명 <strong>굵게<\/strong><\/p>\s*<p><a href="\/blog\/b\.html">링크/);
  assert.equal(reading(s).match(/class="note"/g).length, 2);
  assert.doesNotMatch(reading(s).replace(/<!--[\s\S]*?-->/g, ''), /뺄 노트|_class|fit/);
  // 슬라이드와 상세 화면은 그대로다.
  const plain = await site(t, { ...files, 'page.yaml': page('') });
  const slides = (html) => html.match(/<template[\s\S]*?<\/template>/g);
  assert.deepEqual(slides(s.read('all/index.html')), slides(plain.read('all/index.html')));
  assert.equal(s.read('blog/a.html'), plain.read('blog/a.html'));
  assert.doesNotMatch(plain.read('all/index.html'), /class="note"/);
  await assert.rejects(site(t, { ...files, 'page.yaml': page(', notes: 네') }), /notes는 true나 false/);
  await assert.rejects(site(t, { ...files, 'page.yaml': 'pages:\n  - {link: /all/, source: blog, notes: true}' }), /type: collection에만/);
});

test('발표자 노트는 headingDivider로 나눈 장에도 제자리에 붙는다', async (t) => {
  const deck = '---\nmarp: true\n---\n\n<!-- headingDivider: 2 -->\n\n# 표지\n\n## 둘\n\n---\n\n## 셋\n\n<!-- 셋 노트 -->\n\n---\n\n<!-- 사이 노트 -->\n\n## 넷';
  const s = await site(t, { 'page.yaml': 'pages:\n  - {link: /all/, source: a.md, type: collection, notes: true}', 'a.md': deck });
  assert.match(s.read('all/index.html').replace(/<template[\s\S]*?<\/template>/g, ''), /셋<\/h2>[\s\S]*셋 노트[\s\S]*사이 노트[\s\S]*넷<\/h2>/);
});

test('list: collection의 색인은 페이지 제목과 같은 글을 빼고, 글이 하나면 만들지 않는다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /all/, title: 나, source: blog, type: collection}\n  - {link: /one/, source: blog/a.md, type: collection}',
    'blog/a.md': '# A', 'blog/b.md': '# B', 'blog/me.md': '# 나',
  });
  const toc = /<div class="full-toc-list">([\s\S]*?)<\/div>/.exec(s.read('all/index.html'))[1];
  assert.match(toc, />A<\/a>[\s\S]*>B<\/a>|>B<\/a>[\s\S]*>A<\/a>/);
  assert.doesNotMatch(toc, />나<\/a>/);
  assert.doesNotMatch(s.read('all/index.html'), /full-entry full-single/);
  assert.doesNotMatch(s.read('one/index.html'), /class="full-toc"/);
  assert.match(s.read('one/index.html'), /class="full-entry full-single"/);
});

test('PDF의 사이트 안 링크는 실제 주소를 가리키고, 주소를 모르면 링크를 없앤다', { skip: !findChrome() && 'Chrome이 없습니다' }, async (t) => {
  const files = {
    'page.yaml': 'pages:\n  - {link: /all/, source: blog, type: collection}',
    'blog/a.md': '---\nmarp: true\n---\n\n# A\n\n[다른 글](b.md) [아래](#끝) [밖](https://example.com/x) [메일](mailto:a@example.com)\n\n---\n\n## 끝',
    'blog/b.md': '# B\n\n[첫 화면](/)',
  };
  const links = (s, name) => [...readFileSync(path.join(s.out, `all/${name}.pdf`), 'latin1').matchAll(/\/URI \(([^)]*)\)/g)].map(([, uri]) => uri);
  const online = await site(t, files, { pdf: true, url: 'https://me.example', base: '/repo' });
  const offline = await site(t, files, { pdf: true });
  for (const name of ['document', 'slides']) {
    assert.ok(links(online, name).includes('https://me.example/repo/blog/b.html'), name);
    assert.ok(links(online, name).includes('https://example.com/x'), name);
    assert.ok(links(online, name).includes('mailto:a@example.com'), name);
    assert.doesNotMatch([...links(online, name), ...links(offline, name)].join(' '), /127\.0\.0\.1/, name);
    assert.ok(links(offline, name).includes('https://example.com/x'), name);
  }
  // 같은 페이지의 위치는 PDF 안의 이동으로 남는다. 슬라이드 PDF는 Chrome이 shadow DOM 안의 위치를 이동 대상으로 만들지 않는다.
  assert.match(readFileSync(path.join(online.out, 'all/document.pdf'), 'latin1'), /\/Dest \//);
});

test('PDF를 만들 Chrome이 없으면 알려주고, PDF 버튼은 인쇄 창을 연다', async (t) => {
  const before = process.env.CHROME_PATH;
  process.env.CHROME_PATH = '';
  t.after(() => { if (before === undefined) delete process.env.CHROME_PATH; else process.env.CHROME_PATH = before; });
  const s = await site(t, { 'page.yaml': 'pages:\n  - {link: /all/, source: a.md, type: collection}', 'a.md': '# A' }, { pdf: true });
  assert.match(s.warnings.join(), /Chrome/);
  assert.match(s.read('all/index.html'), /<button type="button" class="float-button full-print"/);
  assert.equal(s.has('all/document.pdf'), false);
});

test('list: collection은 글 전체를 배너로 나눠 펼치고, 목록 페이지를 대신하지 않는다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /, sections: [{title: 작업, source: projects}]}\n  - {link: /all/, source: projects, type: collection}\n  - {link: /projects/, source: projects}\n',
    'projects/a.md': '---\nmarp: true\ndate: 2025-01-02\n---\n\n# 가\n\n![bg](b.png)\n\n---\n\n## 소개\n\n[아래](#소개)',
    'projects/a.yaml': 'banner: b.png', 'projects/b.png': 'b',
    'projects/b.md': '---\ndate: 2025-01-01\n---\n# 나\n\n## 소개',
    'projects/c.md': '---\nmarp: true\ndate: 2024-01-01\n---\n\n# 다\n\n---\n\n둘째 장', 'projects/c.yaml': 'view: slide',
  });
  const all = s.read('all/index.html');
  assert.match(all, /deck-cover--image[^>]*\/projects\/b\.png/);
  assert.match(all, /class="full-link" href="\/projects\/a\.html">가</);
  // 제목의 id는 글마다 다르고, 글 안의 링크도 따라간다.
  assert.match(all, /id="portfolio-1-소개"[\s\S]*href="#portfolio-1-%EC%86%8C%EA%B0%9C"/);
  assert.match(all, /id="portfolio-2-소개"/);
  // view: slide를 적은 글만 장을 모두 펼친다. 문서로 펼친 글의 장은 누를 때까지 숨긴다.
  assert.equal(all.match(/<div data-expanded>/g).length, 1);
  assert.equal(all.match(/<div data-expanded data-slides hidden>/g).length, 1);
  assert.match(all, /class="float-button full-view"[\s\S]*class="float-button full-print"/);
  assert.match(all, /js\/marp\.js/);
  assert.match(s.read('index.html'), /href="\/projects\/">더보기/);
});

test('page.yaml의 링크마다 source의 문서를 type대로 보여준다', async (t) => {
  const s = await site(t, {
    'page.yaml': `pages:
  - link: /
    sections:
      - {title: 게임, source: works, tag: 게임, limit: 1}
      - {title: 기타, source: works, exclude_tag: 게임}
  - {link: /게임 모음, title: 모음, description: 모두 모았다, source: works, sort: title}
`,
    'works/a.md': '---\ntags: [게임]\ndate: 2025-01-02\n---\n# 가나\n\n[목록](/게임%20모음/)', 'works/b.md': '---\ndate: 2025-01-01\n---\n# 다라',
    'works/c.md': '---\ntags: [게임]\ndate: 2024-01-01\n---\n# 마바', 'memo.md': '# 메모',
  }, { base: '/repo' });
  const [, game, rest] = s.read('index.html').split('<section id="blog');
  assert.ok(game.includes('가나') && !game.includes('다라') && !game.includes('마바'));
  assert.match(game, /href="\/repo\/%EA[^"]*\/">더보기/);
  assert.ok(rest.includes('다라') && !rest.includes('가나'));
  assert.match(s.read('게임 모음/index.html'), /<h1[^>]*>모음<\/h1>[\s\S]*모두 모았다[\s\S]*blog-post-item[\s\S]*가나[\s\S]*다라[\s\S]*마바/);
  // 상세 페이지는 어느 목록에서 왔든 같다. 돌아갈 목록만 글을 모아 둔 페이지를 따른다.
  assert.match(s.read('works/a.html'), /blog-post-content[\s\S]*href="\/repo\/%EA[^"]*\/">목록</);
  assert.ok(s.has('works/c.html'));
  assert.equal(s.has('memo.html'), false);
  assert.equal(s.has('blog/index.html'), false);
  assert.match(s.warnings.join(), /memo\.md/);
});

test('page.yaml의 type이 폴더 이름의 목록 모양보다 앞서고, 첫 화면을 빼면 자동으로 만든다', async (t) => {
  const s = await site(t, { 'page.yaml': 'pages:\n  - {link: /log/, source: blog, type: cards}', 'blog/a.md': '# A' });
  assert.match(s.read('blog/a.html'), /blog-post-content/);
  assert.match(s.read('log/index.html'), /card-list/);
  assert.match(s.read('index.html'), /<section id="blog"/);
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
  - {link: /, sections: [{source: docs/works, type: cards}, {source: docs/blog}, {source: docs/one.md, type: rows}]}
  - {link: /log/, source: docs/blog}
`,
    'docs/works/a.yaml': 'link: /가 나', 'docs/works/a.md': '# A\n\n[b](b.md) [c](/blog/2026/c.html)', 'docs/works/b.md': '# B\n\n[a](a.md#x) [a](/가%20나)',
    'docs/blog/2026/c.md': '# C', 'docs/one.md': '# One',
  }, { url: 'https://example.com', base: '/repo' });
  for (const file of ['가 나/index.html', 'works/b.html', 'blog/2026/c.html', 'one.html']) assert.ok(s.has(file), file);
  assert.equal(s.has('works/a.html'), false);
  assert.equal(s.read('works/b.html').match(/<a href="\/repo\/%EA%B0%80%20%EB%82%98\/(#x)?">a/g).length, 2);
  assert.match(s.read('가 나/index.html'), /<h1>A<\/h1>[\s\S]*href="\/repo\/works\/b\.html"[\s\S]*href="\/repo\/blog\/2026\/c\.html"/);
  assert.match(s.read('index.html'), /href="\/repo\/%EA%B0%80%20%EB%82%98\/" class="card-item"/);
  assert.equal(s.read('sitemap.xml').match(/%EA%B0%80/g).length, 1);
});

test('글 옆의 yaml이 카드와 버튼을 정하고, 없으면 본문에서 가져온다', async (t) => {
  const s = await site(t, {
    'projects/a.md': '# A\n\n첫 문단\n\n![](body.png)', 'projects/a.yaml': 'thumbnail: ../img/t.png\nsummary: 한 줄 & 소개\nsocial: [{title: github, info: Code, url: "https://example.com/a"}]',
    'projects/b.md': '# B\n\n둘째 문단\n\n![](body.png)', 'projects/body.png': 'b', 'img/t.png': 't',
    '소개.md': '안녕', '소개.yaml': 'thumbnail: img/t.png\nimage_position: right',
    'projects/openapi.yaml': 'openapi: 3',
  });
  const home = s.read('index.html');
  assert.match(home, /src="\/img\/t\.png"[\s\S]*한 줄 &amp; 소개/);
  assert.match(home, /src="\/projects\/body\.png"[\s\S]*둘째 문단/);
  assert.match(home, /about-wrapper--image-right[\s\S]*about-profile-side"><img src="\/img\/t\.png"/);
  assert.match(s.read('projects/a.html'), /href="https:\/\/example\.com\/a"/);
  assert.equal(s.has('소개.html'), false);
  assert.deepEqual(s.warnings, []);
});

test('잘못 적은 글 옆의 yaml을 알려준다', async (t) => {
  const wrong = (yaml, message) => assert.rejects(site(t, { 'a.yaml': yaml, 'a.md': '# A', 'c.md': '# C' }), message);
  await wrong('view: slides', /a\.yaml: 모르는 view "slides"/);
  await wrong('view: marp-reactive', /marp-reactive은\(는\) 없어졌습니다/);
  await wrong('view: split\nsource: [a.md, c.md]', /view: split은\(는\) 없어졌습니다/);
  await wrong('view: marp', /view: slide로 바뀌었습니다/);
  await wrong('start: slide', /start는 없어졌습니다/);
  await wrong('view: document\nthumnail: a.png', /모르는 설정 "thumnail"/);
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

test('marp는 Marp 엔진으로 그리고 그림 경로를 고친다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - {link: /blog/, source: blog}',
    'blog/a.yaml': 'view: slide\nlink: /deck',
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

test('view를 적지 않은 Marp 글은 배너와, 첫 장의 글자부터 이어지는 문서로 연다', async (t) => {
  const deck = '---\nmarp: true\n---\n\n<!-- _class: x -->\n\n# 표지 제목\n\n표지 글\n\n---\n\n<style>\nsection { color: red; }\n</style>\n\n첫 줄\n둘째 줄\n\n![bg right:50%](a.png)\n\n---\n\n끝';
  const s = await site(t, {
    'a.md': deck, 'a.png': 'a', 'b.md': deck, 'b.yaml': 'view: slide',
    'c.md': '---\nmarp: true\n---\n# C',
    'd.md': '---\nmarp: true\nheadingDivider: 2\n---\n\n# 표지\n\n표지 글\n\n## 둘째\n\n본문',
  });
  const reading = (name) => /<div class="deck-reading [a-z-]+">([\s\S]*?)<\/div>/.exec(s.read(`${name}.html`))?.[1];
  assert.match(reading('a'), /첫 줄<br>\n둘째 줄[\s\S]*<img src="\/a\.png" alt=""[\s\S]*끝/);
  // 첫 장의 # 제목은 글 제목이 되어 배너에 있다.
  assert.match(reading('a'), /표지 글[\s\S]*첫 줄/);
  assert.doesNotMatch(reading('a'), /표지 제목|<style|color: red|<hr/);
  // data-page는 인쇄할 때 한 장을 한 쪽에 놓는 상세 화면의 표시다.
  assert.match(s.read('a.html'), /<div class="deck-slides" data-cover data-page>/);
  assert.match(reading('d'), /표지 글[\s\S]*둘째[\s\S]*본문/);
  // view: slide는 슬라이드로 열고, 글로 바꿔 볼 수 있다. 글로 보일 것이 없는 글은 슬라이드만 있다.
  assert.match(s.read('b.html'), /data-start="slide"/);
  assert.match(s.read('b.html'), /<div class="deck-reading blog-post-content" hidden>/);
  assert.doesNotMatch(s.read('c.html'), /class="deck-reading|deck-slides" data-cover|class="view-toggle/);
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
  assert.match(on.read('index.html'), /prefers-color-scheme: dark[\s\S]*id="theme-toggle"/);
  const off = await site(t, { 'a.md': '# A', 'configure.yaml': 'dark: false' });
  assert.doesNotMatch(off.read('style/style.css'), /data-theme="dark"\]\)/);
  assert.doesNotMatch(off.read('index.html'), /data-theme|id="theme-toggle"|prefers-color-scheme/);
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
    'blog/talk.md': '# 발표\n\n본문',
  });
  const index = JSON.parse(s.read('search/search.json'));
  assert.equal(index.find((item) => item.title === 'A').body, '첫 문단 둘째 문단 const hidden = 1; 상자');
  assert.equal(index.find((item) => item.title === '발표').body, '본문');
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
    'blog/a.yaml': 'toc: true', 'blog/b.yaml': 'toc: true',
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
    'blog/c.md': '---\nmarp: true\ntags: ["Vec<T>"]\n---\n# 글', 'blog/c.yaml': 'view: slide',
  });
  for (const file of ['blog/a.html', 'projects/b.html', 'blog/c.html', 'blog/index.html']) {
    const html = s.read(file);
    assert.match(html, /Vec&lt;T&gt;/, file);
    assert.doesNotMatch(html, /Vec<T>/, file);
  }
});

test('등록한 Marp 테마의 theme과 size를 쓰고, 없는 이름은 알려준다', async (t) => {
  const theme = "/* @theme doc */\n/* @size a4 794px 1123px */\n@import 'default';\n@font-face { font-family: d; src: url(d.woff2); }\nsection { background: url(bg.png); }";
  const s = await site(t, {
    'configure.yaml': 'marp_themes: themes/doc.css', 'themes/doc.css': theme, 'themes/d.woff2': 'f', 'themes/bg.png': 'b',
    'a.md': '---\nmarp: true\ntheme: doc\nsize: a4\n---\n# A', 'a.yaml': 'view: slide',
    'b.md': '---\nmarp: true\ntheme: doc\nsize: a4\n---\n# B',
    'c.md': '---\nmarp: true\ntheme: 없음\nsize: a4\n---\n# C',
  }, { base: '/repo' });
  assert.match(s.read('a.html'), /viewBox="0 0 794 1123"/);
  assert.match(s.read('b.html'), /style="--ratio: 0\.707"/);
  // @font-face는 shadow DOM 밖에도 적는다.
  assert.match(s.read('b.html'), /<style>@font-face \{[^}]*url\("\/repo\/themes\/d\.woff2"\)[^}]*\}<\/style>\s*<div class="deck"/);
  assert.match(s.read('a.html'), /url\("\/repo\/themes\/bg\.png"\)/);
  assert.ok(s.has('themes/d.woff2') && s.has('themes/bg.png'));
  // a4는 기본 테마에도 있어 theme 이름만 알려준다.
  assert.equal(s.warnings.length, 1);
  assert.match(s.warnings[0], /c\.md: theme "없음"/);
  await assert.rejects(site(t, { 'configure.yaml': 'marp_themes: [x.css]', 'x.css': 'section {}', 'a.md': '---\nmarp: true\n---\n# A' }), /Marp 테마를 읽을 수 없습니다/);
});

test('social 버튼은 글의 제목 줄에 놓는다', async (t) => {
  const s = await site(t, { 'projects/a.md': '# A', 'projects/a.yaml': 'social: [{title: github, info: Code, url: "https://example.com/a"}]' });
  assert.match(s.read('projects/a.html'), /<header class="article-header article-header--banner"[^>]*>[\s\S]*href="https:\/\/example\.com\/a" class="btn-social" title="Code"[\s\S]*<\/header>/);
});

test('type은 목록의 생김새만 바꾸고 상세 페이지는 같다', async (t) => {
  const files = { 'projects/a.md': '# 작업\n\n설명', 'blog/b.md': '---\ntags: [x]\n---\n# 글', 'blog/c.md': '# 다른 글' };
  const page = (a, b) => `pages:\n  - {link: /works/, source: projects${a}}\n  - {link: /blog/, source: blog${b}}`;
  const plain = await site(t, { ...files, 'page.yaml': page('', '') });
  assert.match(plain.read('works/index.html'), /card-list/);
  assert.match(plain.read('blog/index.html'), /blog-post-list/);
  const s = await site(t, { ...files, 'page.yaml': page(', type: rows', ', type: cards') }, { base: '/repo' });
  assert.match(s.read('works/index.html'), /blog-post-list[\s\S]*href="\/repo\/projects\/a\.html"/);
  assert.match(s.read('blog/index.html'), /card-list[\s\S]*href="\/repo\/blog\/b\.html"[\s\S]*card-tags">x</);
  const detail = (name) => s.read(name).replace(/<main[\s\S]*/, '');
  assert.match(detail('projects/a.html'), /<article class="section blog-post">/);
  assert.match(detail('blog/b.html'), /<article class="section blog-post">/);
  assert.match((await site(t, { ...files, 'page.yaml': page('', ', type: icons') })).read('blog/index.html'), /portfolio-flex-row/);
  const wrong = (yaml, message) => assert.rejects(site(t, { ...files, 'page.yaml': yaml }), message);
  await wrong(page(', type: grid', ''), /모르는 type "grid"/);
  await wrong(page(', type: portfolio', ''), /portfolio은\(는\) 없어졌습니다/);
  await wrong(page(', list: rows', ''), /list는 없어졌습니다. type: rows처럼/);
  await wrong('pages:\n  - link: /\n    sections:\n      - {title: 활동, items: [a], type: rows}', /source의 문서를/);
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

test('소개에 놓은 Marp 문서는 슬라이드로 보여주고, 링크와 그림을 잇는다', async (t) => {
  const s = await site(t, {
    'page.yaml': 'pages:\n  - link: /\n    sections:\n      - {source: 대표.md, type: about}\n      - {source: 소개.md, type: about}\n  - {link: /projects/, source: projects}\n',
    '대표.md': '---\nmarp: true\n---\n\n![bg](projects/s.png)\n\n[자세히](projects/a.md)\n\n---\n\n둘째 장', '소개.md': '안녕',
    'projects/a.md': '# 작업 A', 'projects/s.png': '그림',
  });
  const home = s.read('index.html');
  assert.match(home, /<section id="slides"[\s\S]*class="deck"[\s\S]*url\(&quot;\/projects\/s\.png&quot;\)[\s\S]*href="\/projects\/a\.html"[\s\S]*<section id="about"/);
  assert.match(home, /js\/marp\.js/);
});

test('theme을 고르지 않은 Marp 슬라이드는 사이트의 밝고 어두운 색을 따른다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '---\nmarp: true\n---\n# A', 'blog/b.md': '---\nmarp: true\n---\n# B', 'blog/b.yaml': 'view: slide',
    'blog/c.md': '---\nmarp: true\ntheme: gaia\n---\n# C',
  });
  for (const file of ['blog/a.html', 'blog/b.html']) assert.match(s.read(file), /section:not\(\.invert\) \{ color-scheme: inherit; \}/, file);
  assert.doesNotMatch(s.read('blog/c.html'), /color-scheme: inherit/);
});

test('type: intro는 적은 순서에 적은 것만 보여주고 메뉴에 들지 않는다', async (t) => {
  const page = (sections) => ({ 'page.yaml': `pages:\n  - link: /\n    sections:\n${sections}`, 'a.md': '안녕', 'configure.yaml': 'title: 사이트\ndescription: 사이트 설명' });
  const home = (await site(t, page('      - {title: 소개, source: a.md}\n      - {type: intro, title: "<이름>", description: 한 줄}\n'))).read('index.html');
  assert.match(home, /id="about"[\s\S]*id="intro"[\s\S]*<h1>&lt;이름&gt;<\/h1>\s*<p>한 줄<\/p>/);
  assert.doesNotMatch(home, /href="#intro"/);
  assert.doesNotMatch((await site(t, page('      - {type: intro, description: 한 줄}\n      - {source: a.md}\n'))).read('index.html'), /<h1>|<h2 class="section-title">\s*<\/h2>/);
  assert.doesNotMatch((await site(t, page('      - {source: a.md}\n'))).read('index.html'), /home-intro/);
  assert.match((await site(t, { 'a.md': '# A', 'configure.yaml': 'title: 사이트' })).read('index.html'), /<h1>사이트<\/h1>/);
  await assert.rejects(site(t, page('      - {type: intro, source: a.md}\n')), /title, description, menu만/);
});

test('첫 화면을 적으면 연락 구역을 자동으로 붙이지 않는다', async (t) => {
  const files = { '소개.md': '안녕', 'configure.yaml': 'email: me@example.com' };
  assert.match((await site(t, files)).read('index.html'), /id="contact"/);
  const written = await site(t, { ...files, 'page.yaml': 'pages:\n  - link: /\n    sections:\n      - {source: 소개.md}\n' });
  assert.doesNotMatch(written.read('index.html'), /id="contact"|href="#contact"/);
});

test('text는 본문만, profile은 thumbnail을 옆에 놓는다', async (t) => {
  const page = (type) => ({ '소개.md': '안녕', '소개.yaml': 'thumbnail: t.png', 't.png': 'png',
    'page.yaml': `pages:\n  - link: /\n    sections:\n      - {source: 소개.md, type: ${type}}\n` });
  assert.doesNotMatch((await site(t, page('text'))).read('index.html'), /profile-img/);
  assert.match((await site(t, page('profile'))).read('index.html'), /profile-img/);
  assert.match((await site(t, page('about'))).read('index.html'), /profile-img/);
});

test('portrait를 지정한 Marp 문서는 세로 화면용 장을 함께 만든다', async (t) => {
  const { warnings, read } = await site(t, {
    '소개.md': '---\nmarp: true\n---\n\n가로 장', '소개.yaml': 'portrait: 세로.md',
    '세로.md': '---\nmarp: true\nsize: a4\n---\n\n세로 장',
  });
  assert.deepEqual(warnings, []);
  assert.match(read('index.html'), /class="deck deck--landscape"[^>]*--ratio: 1.7778/);
  assert.match(read('index.html'), /class="deck deck--portrait"[^>]*--ratio: 0.707/);
  // 세로용 문서는 따로 열리지 않고, 검색에도 한 번만 들어간다
  assert.doesNotMatch(read('search/search.json'), /세로 장/);
});

test('autoplay를 적은 Marp 문서만 간격을 넘기고, 세로용 장도 따른다', async (t) => {
  const files = { '소개.md': '---\nmarp: true\n---\n\n가', '세로.md': '---\nmarp: true\n---\n\n나' };
  const home = async (yaml) => (await site(t, { ...files, '소개.yaml': yaml })).read('index.html');
  assert.equal((await home('portrait: 세로.md\nautoplay: 5')).match(/data-autoplay="5"/g).length, 2);
  assert.doesNotMatch(await home('autoplay: false'), /data-autoplay="/);
  await assert.rejects(home('autoplay: 빠르게'), /초로 적거나/);
  await assert.rejects(site(t, { '소개.md': '글', '소개.yaml': 'autoplay: 5' }), /autoplay는 Marp 문서/);
});

test('zoom: false를 적은 Marp 문서만 확대를 막고, 세로용 장도 따른다', async (t) => {
  const files = { '소개.md': '---\nmarp: true\n---\n\n가', '세로.md': '---\nmarp: true\n---\n\n나' };
  const home = async (yaml) => (await site(t, { ...files, '소개.yaml': yaml })).read('index.html');
  assert.equal((await home('portrait: 세로.md\nzoom: false')).match(/data-zoom="false" tabindex/g).length, 2);
  assert.doesNotMatch(await home('zoom: true'), /data-zoom="false" tabindex/);
  await assert.rejects(home('zoom: 아니오'), /true나 false/);
  await assert.rejects(site(t, { '소개.md': '글', '소개.yaml': 'zoom: false' }), /zoom은 Marp 문서/);
});

test('portrait는 있는 Marp 문서에만 적는다', async (t) => {
  await assert.rejects(site(t, { '소개.md': '---\nmarp: true\n---\n\n장', '소개.yaml': 'portrait: 없음.md' }), /없음\.md 문서가 없거나/);
  await assert.rejects(site(t, { '소개.md': '글', '소개.yaml': 'portrait: 세로.md', '세로.md': '장' }), /portrait는 Marp 문서/);
});

test('intro에 menu를 적으면 그 이름으로 첫 화면의 메뉴에 넣는다', async (t) => {
  const page = (menu) => `pages:\n  - link: /\n    sections:\n      - { type: intro, title: 이름${menu} }\n      - { title: 본문, source: a.md, type: text }`;
  const menu = async (value) => (await site(t, { 'a.md': '글', 'page.yaml': page(value) })).read('index.html');
  assert.match(await menu(', menu: 소개'), /href="#intro"[^>]*>\s*소개/);
  assert.doesNotMatch(await menu(''), /href="#intro"/);
});

test('모르는 설정 이름은 경고하고 빌드한다', async (t) => {
  const s = await site(t, {
    'configure.yaml': 'titel: x',
    'page.yaml': 'pagez: 1\npages:\n  - {link: /, nva: false, sections: [{source: a.md, limt: 1}, {title: 활동, items: [x], sort: title}]}\n  - {link: /log/, source: a.md, tga: x}\n',
    'a.md': '# A', 'a.yaml': 'thumbnial: x.png',
  });
  for (const key of ['titel', 'pagez', 'nva', 'limt', 'sort', 'tga', 'thumbnial']) assert.match(s.warnings.join('\n'), new RegExp(`모르는 설정 "${key}"`), key);
  assert.equal(s.warnings.length, 7);
});

test('image는 그림이 없는 페이지의 og:image가 되고, 본문 그림은 늦게 불러온다', async (t) => {
  const s = await site(t, { 'configure.yaml': 'image: share.png', 'share.png': 's', 'blog/a.md': '# A', 'blog/b.md': '# B\n\n![](b.png)', 'blog/b.png': 'b' },
    { url: 'https://example.com', base: '/repo' });
  const og = (file) => /property="og:image" content="([^"]*)"/.exec(s.read(file))?.[1];
  assert.equal(og('index.html'), 'https://example.com/repo/share.png');
  assert.equal(og('blog/a.html'), 'https://example.com/repo/share.png');
  assert.equal(og('blog/b.html'), 'https://example.com/repo/blog/b.png');
  assert.match(s.read('blog/b.html'), /<img src="\/repo\/blog\/b\.png" alt="" loading="lazy">/);
  assert.ok(s.has('share.png'));
});

test('파일 이름을 바꿔도 처음 커밋한 날을 쓴다', async (t) => {
  const s = await site(t, { 'blog/old.md': '# 글\n\n본문' });
  const git = (date, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
    { cwd: s.root, env: { ...process.env, GIT_AUTHOR_DATE: `${date}T12:00:00` } });
  const commit = (date) => { git(date, 'add', '-A'); git(date, 'commit', '-qm', date); };
  git('2024-01-01', 'init', '-q');
  commit('2024-01-01');
  renameSync(path.join(s.root, 'blog/old.md'), path.join(s.root, 'blog/mid.md'));
  commit('2025-01-01');
  renameSync(path.join(s.root, 'blog/mid.md'), path.join(s.root, 'blog/new.md'));
  writeFileSync(path.join(s.root, 'blog/old.md'), '전혀 다른 새 글');
  commit('2026-01-01');
  await build({ root: s.root, out: s.out });
  assert.match(s.read('blog/new.html'), /2024\.01\.01/);
  assert.match(s.read('blog/old.html'), /2026\.01\.01/);
});

test('Marp 글의 상세 페이지는 글로 열고, view: slide나 autoplay로 슬라이드부터 연다', async (t) => {
  const deck = '---\nmarp: true\n---\n# 하나\n\n---\n\n# 둘';
  const s = await site(t, { 'blog/a.md': deck, 'blog/b.md': deck, 'blog/b.yaml': 'view: slide', 'blog/c.md': deck, 'blog/c.yaml': 'autoplay: 5',
    'blog/d.md': deck, 'blog/d.yaml': 'autoplay: 5\nview: document' });
  const start = (name) => /class="view-toggle[^"]*" data-start="(\w+)"/.exec(s.read(`blog/${name}.html`))?.[1];
  assert.deepEqual(['a', 'b', 'c', 'd'].map(start), ['read', 'slide', 'slide', 'read']);
  assert.doesNotMatch(s.read('index.html'), /class="view-toggle/);
  await assert.rejects(site(t, { 'a.md': deck, 'a.yaml': 'view: list' }), /모르는 view/);
  await assert.rejects(site(t, { 'a.md': deck, 'a.yaml': 'start: slide' }), /start는 없어졌습니다/);
  await assert.rejects(site(t, { 'a.md': '# A', 'a.yaml': 'view: slide' }), /Marp 문서/);
});

test('주석 뒤의 # 제목도 글 제목이 되고, Marp 문서의 본문은 글 제목을 되풀이하지 않는다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '<!-- 메모 -->\n# 진짜 제목\n\n본문',
    'blog/b.md': '---\nmarp: true\ntitle: 발표\n---\n\n# 표지\n\n---\n\n<!-- 발표 노트 -->\n# 발표\n\n내용\n\n---\n\n# 다음',
  });
  const a = s.read('blog/a.html');
  assert.match(a, /<title>진짜 제목/);
  assert.equal(a.match(/<h1[^>]*>진짜 제목<\/h1>/g).length, 1);
  const b = s.read('blog/b.html').replace(/<template[\s\S]*?<\/template>/g, ''); // 슬라이드는 그대로 둔다
  assert.equal(b.match(/<h1[^>]*>발표<\/h1>/g).length, 1);
  assert.match(b, /<h1[^>]*>다음<\/h1>/);
});

test('제목 뒤의 배너는 yaml의 banner에 적는다', async (t) => {
  const deck = '---\nmarp: true\n---\n\n![bg](a.png)\n\n표지 글\n\n---\n\n본문';
  const s = await site(t, {
    'a.md': deck, 'a.yaml': 'banner: a.png', 'a.png': 'a',
    'b.md': deck,
    'c.md': '# C', 'c.yaml': 'banner: c.png', 'c.png': 'c',
    'd.md': deck, 'd.yaml': 'view: slide',
    'e.md': '# E',
  }, { base: '/repo' });
  const banner = (name) => /<div class="deck-cover deck-cover--([a-z]+)[^"]*" style="([^"]*)">/.exec(s.read(`${name}.html`))?.slice(1).join(' ');
  assert.equal(banner('a'), 'image --banner-image:url(&quot;/repo/a.png&quot;)');
  // 첫 장의 ![bg]는 배너가 되지 않고 문서에도 나오지 않는다.
  assert.equal(banner('b'), 'plain ');
  assert.doesNotMatch(/<div class="deck-reading [a-z-]+">([\s\S]*?)<\/div>/.exec(s.read('b.html'))[1], /<img/);
  // Markdown 글에도 적는다.
  assert.equal(banner('c'), 'image --banner-image:url(&quot;/repo/c.png&quot;)');
  assert.ok(s.has('c.png'));
  // 처음부터 슬라이드로 여는 글에도 배너를 둔다.
  assert.equal(banner('d'), 'plain ');
  // 적지 않은 Markdown 글도 같은 자리를 바탕색으로 둔다.
  assert.equal(banner('e'), 'plain ');
});

test('HTML 주석은 배포하는 페이지와 검색 색인에 남기지 않는다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A\n\n<!-- SECRET 블록 -->\n\n문장 <!-- SECRET 중간 --> 끝\n\n<div>\n<!-- SECRET 안쪽 -->\n</div>\n\n`<!-- 코드 -->`\n\n```html\n<!-- 예시 -->\n```\n\n<script>\nconst a = "<!-- 스크립트 -->";\n</script>\n\n<div title="<!-- 속성">상자</div>\n\n<!-- SECRET 안 닫음\n\nSECRET 뒤',
    'blog/b.md': '---\nmarp: true\n---\n\n<!-- SECRET 표지 -->\n\n# 표지\n\n---\n\n둘째\n\n<!-- SECRET 안 닫음',
    'about.md': '# 소개\n\n<!-- SECRET 소개 -->\n\n안녕',
  });
  for (const file of ['blog/a.html', 'blog/b.html', 'index.html', 'search/search.json']) assert.doesNotMatch(s.read(file), /SECRET/, file);
  const html = s.read('blog/a.html');
  assert.match(html, /&lt;!-- 코드 --&gt;/);
  assert.match(html, /예시/);
  assert.match(html, /const a = "<!-- 스크립트 -->";/);
  assert.match(html, /<div title="<!-- 속성">상자<\/div>/);
  assert.match(s.warnings.join('\n'), /blog\/a\.md: 닫지 않은 주석/);
});

test('글 옆 yaml의 notes는 상세 페이지의 문서에만 노트를 펼친다', async (t) => {
  const files = {
    'page.yaml': 'pages:\n  - {link: /all/, source: blog, type: collection}',
    'blog/a.md': '---\nmarp: true\n---\n\n<!-- 표지 노트 -->\n\n## 첫 장\n\n---\n\n<!-- _class: x -->\n\n<!-- 둘째 **노트** -->\n\n## <!-- fit --> 둘째',
  };
  const body = (html) => html.split('class="deck-reading')[1]?.split('<script')[0] ?? '';
  const off = await site(t, files);
  assert.doesNotMatch(off.read('blog/a.html'), /표지 노트|class="note"/);
  const on = await site(t, { ...files, 'blog/a.yaml': 'notes: true' });
  assert.match(body(on.read('blog/a.html')), /첫 장<\/h2>\s*<div class="note">\s*<p>표지 노트<\/p>[\s\S]*둘째 <strong>노트<\/strong>/);
  assert.doesNotMatch(body(on.read('blog/a.html')), /_class|fit/);
  assert.equal(on.read('blog/a.html').match(/표지 노트/g).length, 1);
  // 모아보기는 구역의 notes를 따른다.
  assert.doesNotMatch(on.read('all/index.html'), /표지 노트/);
  const collection = await site(t, { ...files, 'page.yaml': 'pages:\n  - {link: /all/, source: blog, type: collection, notes: true}' });
  assert.doesNotMatch(collection.read('blog/a.html'), /표지 노트/);
});

test('notes는 Marp 글에만 적는다', async (t) => {
  await assert.rejects(site(t, { 'blog/a.md': '# A', 'blog/a.yaml': 'notes: true' }), /notes는 Marp 문서/);
  await assert.rejects(site(t, { 'about.md': '---\nmarp: true\n---\n\n# A', 'about.yaml': 'notes: true' }), /상세 페이지가 없어/);
  await assert.rejects(site(t, { 'blog/a.md': '---\nmarp: true\n---\n\n# A', 'blog/a.yaml': 'notes: 네' }), /notes는 true나 false/);
});

test('Marp 글의 그림 설명에서 크기와 필터 지시어를 뺀다', async (t) => {
  const s = await site(t, { 'blog/a.md': '---\nmarp: true\n---\n\n![w:860](a.png)\n\n![분석 화면 w:860](a.png)\n\n![blur:3px h:200](a.png)\n\n---\n\n![bg](a.png)\n\n끝', 'blog/a.png': 'x' });
  const reading = s.read('blog/a.html').split('class="deck-reading')[1].split('<script')[0];
  assert.deepEqual([...reading.matchAll(/<img [^>]*alt="([^"]*)"/g)].map(([, alt]) => alt), ['', '분석 화면', '', '']);
  const [entry] = JSON.parse(s.read('search/search.json'));
  assert.equal(entry.summary, '분석 화면');
  assert.doesNotMatch(entry.body, /w:|h:|blur|bg/);
});

test('buttons는 제목 줄에 놓고, 아이콘은 이름이나 그림 파일로 적는다', async (t) => {
  const s = await site(t, {
    'projects/a.md': '# A', 'projects/b.md': '# B', 'projects/my.svg': '<svg/>',
    'projects/a.yaml': `buttons:
  - { label: 'Co"de', icon: github, url: https://example.com/a }
  - { label: 웹, icon: globe, url: b.md }
  - { label: 그림, icon: my.svg, url: https://example.com/b }
  - { label: 없음, url: https://example.com/c }
  - { label: 모름, icon: nope, url: https://example.com/d }
  - { label: 빠진, icon: no.png, url: https://example.com/e }`,
  });
  const html = s.read('projects/a.html');
  assert.match(html, /title="Co&quot;de"[\s\S]*?fa-brands fa-github/);
  assert.match(html, /href="\/projects\/b\.html"[^>]*>\s*<i class="fa-solid fa-globe/);
  assert.match(html, /<img class="btn-icon" src="\/projects\/my\.svg" alt="">/);
  assert.equal(html.match(/fa-up-right-from-square/g).length, 3);
  assert.ok(s.has('projects/my.svg'));
  assert.match(s.warnings.join('\n'), /"nope" 아이콘이 없어/);
  assert.match(s.warnings.join('\n'), /no\.png 파일을 찾을 수 없습니다/);
  assert.equal(s.warnings.filter((w) => w.includes('아이콘이 없어')).length, 1);
});

test('buttons에 label이나 url이 없거나 social과 함께 적으면 빌드가 멈춘다', async (t) => {
  const build = (yaml) => site(t, { 'projects/a.md': '# A', 'projects/a.yaml': yaml });
  await assert.rejects(build('buttons: [{url: "https://example.com"}]'), /label을 적어야/);
  await assert.rejects(build('buttons: [{label: A}]'), /url을 적어야/);
  await assert.rejects(build('buttons: [{label: A, url: x}]\nsocial: []'), /하나만/);
});

test('구역의 buttons는 제목 옆에 놓고, 바깥 주소만 새 탭에서 연다', async (t) => {
  const s = await site(t, {
    'page.yaml': `pages:
  - link: /
    sections:
      - title: 예시
        source: a.md
        type: text
        buttons:
          - { label: 안, url: a.md }
          - { label: 밖, icon: github, url: https://example.com }`,
    'a.md': '# A',
  });
  const html = s.read('index.html');
  assert.match(html, /class="section-head">\s*<h2 class="section-title">예시<\/h2>/);
  assert.doesNotMatch(html.match(/<a [^>]*title="안"[^>]*>/)[0], /_blank|\.md/);
  assert.match(html.match(/<a [^>]*title="밖"[^>]*>/)[0], /target="_blank"/);
});

test('제목이 없는 구역의 buttons는 빌드를 멈춘다', async (t) => {
  const yaml = 'pages: [{link: /, sections: [{source: a.md, type: text, buttons: [{label: A, url: x}]}]}]';
  await assert.rejects(site(t, { 'page.yaml': yaml, 'a.md': '# A' }), /title이 있는 구역/);
});

test('배포하는 아이콘 글꼴에는 ttf가 없다', async (t) => {
  const s = await site(t, { 'a.md': '# A' });
  assert.doesNotMatch(s.read('style/font-awesome/css/all.min.css'), /\.ttf/);
  assert.ok(s.has('style/font-awesome/webfonts/fa-brands-400.woff2'));
  assert.equal(s.has('style/font-awesome/webfonts/fa-brands-400.ttf'), false);
});

/** Chrome 대신 실행할 스크립트를 CHROME_PATH에 놓는다. */
function fakeChrome(t, script) {
  const dir = mkdtempSync(path.join(tmpdir(), 'underpromotion-chrome-'));
  const file = path.join(dir, 'chrome');
  writeFileSync(file, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  const before = process.env.CHROME_PATH;
  process.env.CHROME_PATH = file;
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    if (before === undefined) delete process.env.CHROME_PATH; else process.env.CHROME_PATH = before;
  });
}
const pdfFiles = { 'page.yaml': 'pages:\n  - {link: /all/, source: a.md, type: collection}', 'a.md': '---\nmarp: true\n---\n\n# A\n\n---\n\nB' };
const printTo = 'for arg; do case "$arg" in --print-to-pdf=*) target="${arg#*=}";; esac; url="$arg"; done';

test('Chrome이 실패해도 빌드는 성공하고 PDF 버튼은 인쇄 창을 연다', { skip: process.platform === 'win32' }, async (t) => {
  // 문서 PDF만 실패한다.
  fakeChrome(t, `${printTo}\necho partial > "$target"\ncase "$url" in *pdf=document) exit 1;; esac`);
  const s = await site(t, pdfFiles, { pdf: true });
  assert.match(s.warnings.join('\n'), /문서 PDF를 만들지 못했습니다/);
  assert.equal(s.failures.length, 1);
  assert.equal(s.has('all/document.pdf'), false);
  assert.doesNotMatch(s.read('all/index.html'), /href="[^"]*\.pdf"|data-slides-pdf="/);
  assert.match(s.read('all/index.html'), /<button type="button" class="float-button full-print"/);
});

test('PDF는 한 번 더 만들어 본다', { skip: process.platform === 'win32' }, async (t) => {
  fakeChrome(t, `${printTo}\nif [ ! -e "$target.tried" ]; then touch "$target.tried"; exit 1; fi\nrm "$target.tried"; echo pdf > "$target"`);
  const s = await site(t, pdfFiles, { pdf: true });
  assert.deepEqual(s.failures, []);
  assert.ok(s.has('all/document.pdf') && s.has('all/slides.pdf'));
  assert.match(s.read('all/index.html'), /href="\/all\/document\.pdf"/);
});

test('list: collection의 per_screen과 fill은 슬라이드 버튼에 담고, 잘못 적으면 멈춘다', async (t) => {
  const deck = '---\nmarp: true\n---\n\n# A\n\n---\n\n## B';
  const page = (extra) => `pages:\n  - {link: /all/, source: blog, type: collection${extra}}`;
  const plain = await site(t, { 'page.yaml': page(''), 'blog/a.md': deck });
  assert.match(plain.read('all/index.html'), /data-landscape="1" data-portrait="1" data-fill="slides"/);
  const s = await site(t, { 'page.yaml': page(', per_screen: {landscape: 3}, fill: projects'), 'blog/a.md': deck });
  assert.match(s.read('all/index.html'), /data-landscape="3" data-portrait="1" data-fill="projects"/);
  for (const value of ['3', '{}', '{landscape: 4}', '{wide: 2}']) {
    await assert.rejects(site(t, { 'page.yaml': page(`, per_screen: ${value}`), 'blog/a.md': deck }), /per_screen은/);
  }
  await assert.rejects(site(t, { 'page.yaml': page(', fill: covers'), 'blog/a.md': deck }), /모르는 fill/);
  await assert.rejects(site(t, { 'page.yaml': 'pages:\n  - {link: /all/, source: blog, fill: projects}', 'blog/a.md': deck }), /type: collection에만/);
});

test('list: collection의 색인은 index: false로 끈다', async (t) => {
  const page = (extra) => `pages:\n  - {link: /all/, source: blog, type: collection${extra}}`;
  const files = { 'blog/a.md': '# A', 'blog/b.md': '# B' };
  for (const extra of ['', ', index: true']) {
    const s = await site(t, { 'page.yaml': page(extra), ...files });
    assert.match(s.read('all/index.html'), /<nav class="full-toc"/);
  }
  const off = await site(t, { 'page.yaml': page(', index: false'), ...files });
  assert.doesNotMatch(off.read('all/index.html'), /<nav class="full-toc"/);
  await assert.rejects(site(t, { 'page.yaml': page(', index: 1'), ...files }), /index는 true나 false/);
  await assert.rejects(site(t, { 'page.yaml': 'pages:\n  - {link: /all/, source: blog, index: false}', ...files }), /type: collection에만/);
});

test('상세 페이지의 배너 띠는 dock: true인 글에만 남긴다', async (t) => {
  const s = await site(t, {
    'blog/a.md': '# A', 'blog/b.md': '# B', 'blog/b.yaml': 'dock: true',
    'projects/m.md': '---\nmarp: true\n---\n\n# M\n\n---\n\n## N', 'projects/n.md': '---\nmarp: true\n---\n\n# N', 'projects/n.yaml': 'dock: true',
  });
  const banner = /class="deck-cover [^"]*deck-cover--stick/;
  assert.doesNotMatch(s.read('blog/a.html'), banner);
  assert.match(s.read('blog/b.html'), banner);
  assert.doesNotMatch(s.read('projects/m.html'), banner);
  assert.match(s.read('projects/n.html'), banner);
  await assert.rejects(site(t, { 'blog/a.md': '# A', 'blog/a.yaml': 'dock: 1' }), /dock은 true나 false/);
});

test('어느 글이든 toc: true면 글 보기에 목차를 넣는다', async (t) => {
  const post = '# A\n\n## 하나\n\n## 둘';
  const deck = '---\nmarp: true\n---\n\n# A\n\n---\n\n## 하나\n\n---\n\n## 둘';
  const s = await site(t, { 'blog/a.md': post, 'blog/a.yaml': 'toc: true', 'blog/b.md': post, 'projects/p.md': post, 'projects/p.yaml': 'toc: true',
    'projects/m.md': deck, 'projects/m.yaml': 'toc: true' });
  assert.match(s.read('blog/a.html'), /<summary>목차<\/summary>/);
  assert.match(s.read('projects/p.html'), /<summary>목차<\/summary>/);
  assert.doesNotMatch(s.read('blog/b.html'), /<summary>목차<\/summary>/);
  // 슬라이드로 볼 때 함께 숨도록 본문 안에 넣는다.
  assert.match(s.read('projects/m.html'), /<div class="deck-reading blog-post-content">\s*<details class="toc"/);
  await assert.rejects(site(t, { 'blog/a.md': post, 'blog/a.yaml': 'toc: 1' }), /toc는 true나 false/);
});
