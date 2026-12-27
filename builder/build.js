// Markdown 문서와 configure.yaml로 정적 사이트를 만든다. 화면은 theme/의 Liquid 템플릿이 그린다.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import MarkdownIt from 'markdown-it';
import { readConfig, readSite, splitFrontMatter } from './content.js';

const THEME = fileURLToPath(new URL('./theme', import.meta.url));
const MARKER = '.underpromotion';
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// &#10;처럼 이미 적힌 엔티티는 그대로 둔다.
const escape = (text) => String(text ?? '').replace(/&(?!#?\w+;)|[<>"']/g, (c) => ENTITIES[c]);
const encodePath = (file) => file.split('/').map(encodeURIComponent).join('/');
const decodeLink = (link) => { try { return decodeURIComponent(link).normalize('NFC'); } catch { return link; } };
const isExternal = (url) => /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(url);

function prepareOutput(out, root) {
  const fromOut = path.relative(out, root);
  if (!fromOut || (!fromOut.startsWith('..') && !path.isAbsolute(fromOut))) throw new Error('--out은 문서 폴더 자신이나 그 위 폴더일 수 없습니다');
  if (existsSync(out)) {
    if (readdirSync(out).length && !existsSync(path.join(out, MARKER))) {
      throw new Error(`${out}에 이 빌더가 만들지 않은 파일이 있습니다. 비우거나 --out으로 다른 폴더를 지정하세요`);
    }
    rmSync(out, { recursive: true });
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, MARKER), '');
}

export async function build({ root = '.', out = '_site', url = '', base = '' } = {}) {
  root = path.resolve(root);
  out = path.resolve(out);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`문서 폴더가 없습니다: ${root}`);
  url = url.replace(/\/+$/, '');
  base = base.replace(/^\/*|\/+$/g, '');
  base = base && `/${base}`;

  const warnings = [];
  const config = readConfig(root);
  const { documents, pages, views } = readSite(root, out, warnings);
  if (!documents.length) throw new Error('사이트로 만들 Markdown 문서가 없습니다');
  const byId = new Map(documents.map((doc) => [doc.id, doc]));

  for (const doc of documents) {
    const lists = (page) => page.sections.find((s) => s.type !== 'about' && s.matched?.includes(doc));
    const home = pages.find((page) => page.url === '/');
    const list = pages.find((page) => page !== home && lists(page)) ?? home;
    doc.list_url = list.url;
    const opened = views.find((view) => view.documents.includes(doc));
    if (opened) doc.url = opened.url;
    else {
      // 목록 페이지의 link 아래에 source 안의 경로를 잇는다. 자동으로 만든 페이지는 정해진 link가 없으니 파일 경로를 쓴다.
      const section = lists(list);
      const inside = !section || section.all || section.source === '.' ? doc.id
        : section.source === doc.id ? path.posix.basename(doc.id) : doc.id.slice(section.source.length + 1);
      const folder = section && !section.all ? path.posix.dirname(list.output) : '.';
      doc.output = path.posix.join(folder, inside).replace(/\.md$/i, '.html');
      doc.url = `/${encodePath(doc.output)}`;
    }
    if (opened || doc.listType !== 'about') continue;
    // 소개는 구역 안에 본문이 모두 나오므로 따로 페이지를 만들지 않는다.
    for (const page of pages) {
      const section = page.sections.find((s) => s.type === 'about' && s.documents.includes(doc));
      if (!section) continue;
      doc.inline = true;
      doc.url = `${page.url}#${section.id}`;
      break;
    }
  }
  const articles = documents.filter((doc) => !doc.inline);
  const posts = articles.filter((doc) => doc.listType === 'post');

  prepareOutput(out, root);
  const written = new Set();
  const write = (file, content) => {
    if (written.has(file)) throw new Error(`${file}을 만드는 문서가 둘 이상입니다. 문서 이름을 바꾸세요`);
    written.add(file);
    mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    writeFileSync(path.join(out, file), content);
  };

  // 문서가 실제로 가리키는 파일만 사이트에 넣는다.
  const assets = new Set();
  const useAsset = (reference, from) => {
    let file;
    try { file = decodeURIComponent(reference); } catch { file = reference; }
    file = file.startsWith('/') ? path.posix.normalize(file.slice(1)) : path.posix.join(path.posix.dirname(from), file);
    if (file.split('/').some((part) => part.startsWith('.')) || !existsSync(path.join(root, file)) || !statSync(path.join(root, file)).isFile()) {
      warnings.push(`${from}: ${reference} 파일을 찾을 수 없습니다`);
      return null;
    }
    assets.add(file);
    return `/${encodePath(file)}`;
  };
  const resolveLink = (href, doc) => {
    if (!href || isExternal(href)) return href;
    const [, target, suffix] = /^([^?#]*)(.*)$/s.exec(href);
    if (/\.md$/i.test(target)) {
      let file;
      try { file = decodeURIComponent(target); } catch { file = target; }
      const id = (file.startsWith('/') ? path.posix.normalize(file.slice(1)) : path.posix.join(path.posix.dirname(doc.id), file)).normalize('NFC');
      const linked = byId.get(id);
      if (linked) return base + linked.url + (linked.inline ? '' : suffix);
      warnings.push(`${doc.file}: ${href} 문서가 사이트에 없습니다`);
      return href;
    }
    const trim = (link) => decodeLink(link).replace(/\/$/, '');
    const page = target.startsWith('/') && [...pages, ...views, ...documents.filter((d) => !d.inline)].find((p) => trim(p.url) === trim(target));
    if (page) return base + page.url + suffix;
    if (target.endsWith('/')) return href;
    const asset = useAsset(target, doc.file);
    return asset ? base + asset + suffix : href;
  };
  const resolveHtml = (html, doc) => html.replace(/(\s(?:src|href|poster)=)(["'])(.*?)\2/gi,
    (_, name, quote, value) => `${name}${quote}${resolveLink(value, doc)}${quote}`);

  // 문서 저장소의 CSS. 기본 CSS 다음에 불러오므로 같은 선택자를 덮어쓴다.
  const css = config.css ? String(config.css) : '';
  if (css) {
    const file = path.relative(root, path.resolve(root, css)).split(path.sep).join('/');
    if (file.startsWith('../') || path.isAbsolute(file)) throw new Error(`configure.yaml: css는 문서 폴더 안의 파일이어야 합니다: ${css}`);
    if (!existsSync(path.join(root, file)) || !statSync(path.join(root, file)).isFile()) throw new Error(`configure.yaml: css 파일이 없습니다: ${css}`);
    const source = readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '');
    if (/@import\s+(?:url\(\s*)?["']?(?!["'\s]|url\(|https?:|\/\/)/i.test(source.replace(/\/\*[\s\S]*?\*\//g, ''))) warnings.push(`${file}: 다른 CSS 파일은 @import로 불러올 수 없습니다. 한 파일에 적으세요`);
    write('style/custom.css', source.replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/gi, (match, double, single, bare) => {
      const link = double ?? single ?? bare;
      return !link || isExternal(link) ? match : `url("${resolveLink(link, { id: file, file })}")`;
    }));
  }

  const markdown = new MarkdownIt({ html: true, linkify: true });
  const toHtml = (part) => markdown.renderer.render(part, markdown.options, {});
  const plain = (inline) => inline.children.map((t) => (['text', 'code_inline', 'image'].includes(t.type) ? t.content : /break$/.test(t.type) ? ' ' : '')).join('').trim();
  for (const doc of documents) {
    const tokens = markdown.parse(doc.body, {});
    const visit = (list) => list.forEach((token) => {
      for (const name of ['src', 'href']) {
        if (token.attrGet?.(name)) token.attrSet(name, resolveLink(token.attrGet(name), doc));
      }
      if (token.type === 'html_block' || token.type === 'html_inline') token.content = resolveHtml(token.content, doc);
      if (token.children) visit(token.children);
    });
    visit(tokens);
    let heading;
    let headingTokens;
    if (tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1') {
      headingTokens = tokens.splice(0, 3);
      heading = plain(headingTokens[1]);
    }
    const paragraph = tokens.findIndex((t, i) => t.type === 'paragraph_open' && plain(tokens[i + 1]));
    const image = tokens.flatMap((t) => t.children ?? []).find((t) => t.type === 'image');
    doc.title = escape(doc.data.title ?? (heading || doc.name));
    doc.excerpt = paragraph < 0 ? '' : plain(tokens[paragraph + 1]);
    doc.summary = escape(doc.data.summary ?? doc.excerpt.slice(0, 120));
    const thumbnail = doc.data.thumbnail && String(doc.data.thumbnail);
    doc.thumbnail = escape(thumbnail ? resolveLink(thumbnail, doc) : image?.attrGet('src') ?? '');
    doc.html = toHtml(tokens);
    Object.assign(doc, { heading, headingTokens, tokens });
  }

  /** ---마다 나눈 카드. 화면 제목에 쓰지 않은 첫 제목은 첫 카드의 제목이 된다. */
  const makeCards = (doc, title) => {
    const cards = [doc.heading && escape(doc.heading) !== title ? [...doc.headingTokens] : []];
    for (const token of doc.tokens) {
      if (token.type === 'hr' && token.level === 0) cards.push([]);
      else cards.at(-1).push(token);
    }
    return cards.filter((card) => card.length).map((card) => {
      const cardTitle = card[0].type === 'heading_open' ? escape(plain(card.splice(0, 3)[1])) : '';
      return { title: cardTitle, html: toHtml(card) };
    });
  };
  const makeDeck = async (doc, view) => {
    // 엔진이 커서 슬라이드가 있을 때만 불러온다.
    const { browserScript, renderMarp, renderReactive } = await import('./marp.js');
    if (!written.has('js/marp.js')) write('js/marp.js', browserScript());
    const source = readFileSync(path.join(root, doc.file), 'utf8').replace(/^\uFEFF/, '');
    const deck = (view === 'marp' ? renderMarp : renderReactive)(source);
    deck.html = resolveHtml(deck.html, doc).replace(/url\(&quot;(.*?)&quot;\)/g, (_, link) => `url(&quot;${resolveLink(link, doc)}&quot;)`);
    return deck;
  };
  /** split의 한쪽. 문서는 카드나 슬라이드로, 나머지는 그림이나 iframe으로 보여준다. */
  const makeSide = async (source, doc, title) => {
    if (doc) return doc.view === 'md' ? { cards: makeCards(doc, title) } : { deck: await makeDeck(doc, doc.view) };
    const from = { id: 'page.yaml', file: 'page.yaml' };
    if (source.startsWith('<')) return { html: resolveHtml(source, from) };
    const link = escape(resolveLink(source, from));
    return { html: /\.(?:png|jpe?g|gif|webp|svg|avif)$/i.test(source.split(/[?#]/)[0]) ? `<img src="${link}" alt="${title}">`
      : `<iframe class="split-frame" src="${link}" title="${title}" allowfullscreen></iframe>` };
  };
  const articlePage = async (doc, view) => {
    const page = { ...doc, social: doc.data.social, content: doc.html, layout: doc.listType === 'portfolio' ? 'portfolio' : 'blog' };
    return view.startsWith('marp') ? { ...page, deck: await makeDeck(doc, view), layout: 'marp' } : page;
  };
  for (const view of views) {
    const main = view.documents.find(Boolean);
    view.heading = view.title ? escape(view.title) : main.title;
    view.page = { ...await articlePage(main, view.view), url: view.url, title: view.heading };
    if (view.view !== 'split') continue;
    const [left, right] = await Promise.all(view.sources.map((source, i) => makeSide(source, view.documents[i], view.heading)));
    Object.assign(view.page, { left, right, layout: 'split' });
  }

  const icon = config.icon ? useAsset(String(config.icon), 'configure.yaml') : null;
  const title = escape(config.title ?? path.basename(root));
  // 글을 여는 페이지는 목록에서 들어가므로 nav: true일 때만 메뉴에 넣는다.
  const menu = [...pages.filter((page) => page.url !== '/' && page.nav !== false), ...views.filter((page) => page.nav === true)]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((page) => ({ name: page.heading ?? escape(page.title ?? page.name), link: page.url }));
  const navigation = [{ name: '홈', link: '/' }, ...menu, { name: '검색', link: '/search/' }];
  const site = {
    title, url: url || null, baseurl: base, time: new Date(),
    description: escape(config.description), keywords: escape([config.keywords ?? []].flat().join(', ')),
    meta_author: escape(config.author), email: escape(config.email),
    footer: { copyright: escape(config.copyright ?? config.author ?? config.title ?? '') },
    icon, custom_css: Boolean(css), data: { navigation },
  };

  const engine = new Liquid({
    root: THEME, partials: path.join(THEME, 'includes'),
    jekyllInclude: true, dynamicPartials: false, cache: true, timezoneOffset: 0,
  });
  engine.registerFilter('relative_url', (value) => base + (String(value ?? '').startsWith('/') ? value : `/${value ?? ''}`));
  // 본문은 이미 HTML로 바꾼 뒤 템플릿에 넘긴다.
  engine.registerFilter('markdownify', (value) => value ?? '');
  engine.registerTag('seo', {
    parse() {},
    render(context) {
      const page = context.getSync(['page']);
      const full = page.title && page.url !== '/' ? `${page.title} | ${title}` : title;
      const description = page.summary || site.description;
      const image = page.thumbnail && !isExternal(page.thumbnail) ? url && url + page.thumbnail : page.thumbnail;
      const meta = { 'og:title': page.title || title, 'og:site_name': title, 'og:type': page.date ? 'article' : 'website',
        'og:description': description, 'og:url': url && url + base + page.url, 'og:image': image };
      return `<title>${full}</title>\n` + Object.entries(meta).filter(([, v]) => v)
        .map(([k, v]) => `  <meta property="${k}" content="${v}">`).join('\n');
    },
  });
  const template = (file) => splitFrontMatter(readFileSync(path.join(THEME, file), 'utf8'), file);
  const render = async (file, page, content = '') => {
    const { data, body } = template(file);
    const html = await engine.parseAndRender(body, { site, page: { ...page, content: page.content ?? content }, content });
    return data.layout ? render(`layouts/${data.layout}.html`, page, html) : html;
  };

  // 첫 화면의 메뉴는 구역으로 이동하고, 구역의 「더보기」로 갈 수 없는 페이지만 덧붙인다.
  const home = pages.find((page) => page.url === '/');
  const homeNavigation = [
    ...home.sections.filter((s) => s.nav !== false && s.title).map((s) => ({ name: escape(s.title), link: `#${s.id}` })),
    ...menu.filter((item) => !home.sections.some((s) => s.more === item.link)),
    ...(site.email ? [{ name: '연락', link: '#contact' }] : []),
  ];
  for (const page of pages) {
    const isHome = page === home;
    const sections = page.sections.map((section) => ({ ...section, title: escape(section.title) }));
    write(page.output, await render('pages/page.html', { url: page.url, title: escape(page.title ?? page.name),
      description: escape(page.description), summary: escape(page.description), sections, is_home: isHome, navigation: isHome ? homeNavigation : null }));
  }
  write('search/index.html', await render('pages/search.html', { url: '/search/', title: '검색' }));
  write('404.html', await render('pages/404.html', { url: '/404.html', title: '404' }));
  for (const { output, page } of views) write(output, await render(`layouts/${page.layout}.html`, page, page.content));
  for (const doc of articles.filter((doc) => doc.output)) {
    const page = await articlePage(doc, doc.view);
    write(doc.output, await render(`layouts/${page.layout}.html`, page, page.content));
  }

  const colors = Object.entries(config.color ?? {}).map(([name, value]) => {
    if (!/^[\w-]+$/.test(name) || /[;{}<]/.test(String(value))) throw new Error(`configure.yaml: color의 ${name} 값을 확인하세요`);
    return `--${name}: ${value};`;
  });
  write('style/style.css', await render('layouts/style.html', {}) + (colors.length ? `\n:root { ${colors.join(' ')} }\n` : ''));
  write('search/search.json', JSON.stringify(articles.map((doc) => ({
    title: doc.title, url: base + doc.url, tags: doc.tags, thumbnail: doc.thumbnail || null, summary: doc.summary,
  }))));
  if (url) {
    const absolute = (link) => url + base + link;
    write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
      [...new Set([...pages, ...views, ...articles].map((d) => d.url))].map((l) => `<url><loc>${absolute(l)}</loc></url>`).join('\n')}\n</urlset>\n`);
    const time = (doc) => `${doc?.date || site.time.toISOString().slice(0, 10)}T00:00:00Z`;
    write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<title type="html">${escapeXml(title)}</title><id>${absolute('/')}</id><link href="${absolute('/')}"/><link rel="self" href="${absolute('/feed.xml')}"/><updated>${time(posts[0])}</updated><author><name>${site.meta_author || title}</name></author>\n${
      posts.slice(0, 20).map((d) => `<entry><title type="html">${escapeXml(d.title)}</title><id>${absolute(d.url)}</id><link href="${absolute(d.url)}"/><updated>${time(d)}</updated><summary type="html">${escapeXml(d.summary)}</summary></entry>`).join('\n')}\n</feed>\n`);
  }

  const defaultIcon = path.join(THEME, 'static/img');
  cpSync(path.join(THEME, 'static'), out, { recursive: true, filter: (file) => !(icon && file === defaultIcon) && path.basename(file) !== '.DS_Store' });
  for (const file of assets) {
    if (written.has(file)) throw new Error(`${file}은 사이트가 쓰는 이름입니다. 파일 이름을 바꾸세요`);
    mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    cpSync(path.join(root, file), path.join(out, file), { dereference: true });
  }
  return { pages: [...written].filter((f) => f.endsWith('.html')).length, warnings: [...new Set(warnings)] };
}

// 제목과 요약은 이미 HTML이다. 피드에는 그 HTML을 한 번 더 감싸 넣는다.
const escapeXml = (html) => html.replace(/[&<>"']/g, (c) => ENTITIES[c]);
