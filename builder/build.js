// Markdown 문서와 configure.yaml로 정적 사이트를 만든다. 화면은 theme/의 Liquid 템플릿이 그린다.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import texmath from '@vscode/markdown-it-katex';
import hljs from 'highlight.js';
import katex from 'katex';
import { Liquid } from 'liquidjs';
import MarkdownIt from 'markdown-it';
import { articlePath, readConfig, readSite, splitFrontMatter } from './content.js';

const THEME = fileURLToPath(new URL('./theme', import.meta.url));
const MARKER = '.underpromotion';
const KATEX = path.dirname(createRequire(import.meta.url).resolve('katex'));
// 도표는 브라우저에서 그린다. 빌드에 브라우저가 없어도 되고, 도표가 있는 페이지만 불러온다.
const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.min.js';
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// &#10;처럼 이미 적힌 엔티티는 그대로 둔다.
const escape = (text) => String(text ?? '').replace(/&(?!#?\w+;)|[<>"']/g, (c) => ENTITIES[c]);
const encodePath = (file) => file.split('/').map(encodeURIComponent).join('/');
const decodeLink = (link) => { try { return decodeURIComponent(link).normalize('NFC'); } catch { return link; } };
const isExternal = (url) => /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(url);
// GitHub와 같은 규칙. GitHub에서 되던 #제목 링크가 사이트에서도 된다.
const slugify = (text) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
// 언어를 적은 코드만 칠한다. 빈 값을 돌려주면 markdown-it이 글자 그대로 넣는다.
const highlight = (code, language) => (hljs.getLanguage(language) ? hljs.highlight(code, { language, ignoreIllegals: true }).value : '');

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
  if (config.dark !== undefined && typeof config.dark !== 'boolean') throw new Error('configure.yaml: dark는 true나 false로 적어야 합니다');
  const { documents, pages } = readSite(root, out, warnings);
  if (!documents.length) throw new Error('사이트로 만들 Markdown 문서가 없습니다');
  const byId = new Map(documents.map((doc) => [doc.id, doc]));

  for (const doc of documents) {
    const lists = (page) => page.sections.find((s) => s.type !== 'about' && s.matched?.includes(doc));
    const home = pages.find((page) => page.url === '/');
    const list = pages.find((page) => page !== home && lists(page)) ?? home;
    doc.list_url = list.url;
    if (doc.beside.link) {
      const slug = doc.beside.link.replace(/^\/+|\/+$/g, '');
      doc.output = `${slug}/index.html`;
      doc.url = `/${encodePath(slug)}/`;
    } else {
      doc.output = articlePath(doc.id).replace(/\.md$/i, '.html');
      doc.url = `/${encodePath(doc.output)}`;
    }
    if (doc.listType !== 'about' || doc.beside.view || doc.beside.link) continue;
    // 소개는 구역 안에 본문이 모두 나오므로 yaml에서 정하지 않으면 따로 페이지를 만들지 않는다.
    for (const page of pages) {
      const section = page.sections.find((s) => s.type === 'about' && s.documents.includes(doc));
      if (!section) continue;
      doc.inline = true;
      doc.url = `${page.url}#${section.id}`;
      break;
    }
  }
  for (const doc of documents) if (doc.partOf) doc.url = byId.get(doc.partOf).url;
  const articles = documents.filter((doc) => !doc.inline && !doc.partOf);
  const posts = articles.filter((doc) => doc.listType === 'post');

  prepareOutput(out, root);
  const written = new Set();
  let usesMath = false;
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
      // 본문이 구역 안에 있는 문서는 #제목이 구역의 위치를 대신한다.
      if (linked) return base + (!linked.inline ? linked.url + suffix : suffix.startsWith('#') ? linked.url.split('#')[0] + suffix : linked.url);
      warnings.push(`${doc.file}: ${href} 문서가 사이트에 없습니다`);
      return href;
    }
    const trim = (link) => decodeLink(link).replace(/\/$/, '');
    const page = target.startsWith('/') && [...pages, ...documents.filter((d) => !d.inline)].find((p) => trim(p.url) === trim(target));
    if (page) return base + page.url + suffix;
    if (target.endsWith('/')) return href;
    const asset = useAsset(target, doc.file);
    return asset ? base + asset + suffix : href;
  };
  const resolveHtml = (html, doc) => html.replace(/(\s(?:src|href|poster)=)(["'])(.*?)\2/gi,
    (_, name, quote, value) => `${name}${quote}${resolveLink(value, doc)}${quote}`);

  /** configure.yaml에 적은 CSS 파일을 읽고, 가리킨 그림과 글꼴을 사이트의 경로로 바꾼다. */
  const readCss = (value, key) => {
    const file = path.relative(root, path.resolve(root, value)).split(path.sep).join('/');
    if (file.startsWith('../') || path.isAbsolute(file)) throw new Error(`configure.yaml: ${key}는 문서 폴더 안의 파일이어야 합니다: ${value}`);
    if (!existsSync(path.join(root, file)) || !statSync(path.join(root, file)).isFile()) throw new Error(`configure.yaml: ${key} 파일이 없습니다: ${value}`);
    const source = readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '');
    // 테마의 @import "default"는 Marp가 처리하므로, 테마에서는 .css 파일만 본다.
    const local = key === 'css' ? /@import\s+(?:url\(\s*)?["']?(?!["'\s]|url\(|https?:|\/\/)/i
      : /@import\s+(?:url\(\s*)?["']?(?!https?:|\/\/)[^"';)\s]+\.css/i;
    if (local.test(source.replace(/\/\*[\s\S]*?\*\//g, ''))) warnings.push(`${file}: 다른 CSS 파일은 @import로 불러올 수 없습니다. 한 파일에 적으세요`);
    // 주석은 그대로 둔다. Marp 테마의 @theme와 @size는 주석에 적는다.
    const css = source.replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/gi, (match, double, single, bare) => {
      const link = double ?? single ?? bare;
      return !link || isExternal(link) ? match : `url("${resolveLink(link, { id: file, file })}")`;
    });
    return { file, css };
  };

  // 문서 저장소의 CSS. 기본 CSS 다음에 불러오므로 같은 선택자를 덮어쓴다.
  const css = config.css ? String(config.css) : '';
  if (css) write('style/custom.css', readCss(css, 'css').css);
  // Marp 테마. 슬라이드는 theme와 size로 골라 쓴다.
  const themes = [config.marp_themes ?? []].flat().map((theme) => readCss(String(theme), 'marp_themes'));

  const markdown = new MarkdownIt({ html: true, linkify: true, highlight });
  // GitHub와 같이 ```mermaid는 도표로, $…$와 $$…$$, ```math는 수식으로 보여준다.
  const fence = markdown.renderer.rules.fence;
  markdown.renderer.rules.fence = (tokens, i, ...rest) => (tokens[i].info.trim().split(/\s+/)[0] === 'mermaid'
    ? `<pre class="mermaid">${escapeXml(tokens[i].content)}</pre>\n` : fence(tokens, i, ...rest));
  let rendering;
  const renderMath = (latex, options) => {
    // 수식 안의 한글은 그대로 쓸 수 있게 둔다.
    const settings = { ...options, strict: 'ignore' };
    try {
      return katex.renderToString(latex, { ...settings, throwOnError: true });
    } catch (error) {
      warnings.push(`${rendering}: 수식을 읽을 수 없습니다: ${error.message}`);
      return katex.renderToString(latex, { ...settings, throwOnError: false });
    }
  };
  markdown.use(texmath.default, { katex: { renderToString: renderMath }, enableFencedBlocks: true });
  const toHtml = (part) => markdown.renderer.render(part, markdown.options, {});
  const plain = (inline) => inline.children.map((t) => (['text', 'code_inline', 'image', 'math_inline'].includes(t.type) ? t.content : /break$/.test(t.type) ? ' ' : '')).join('').trim();
  // 한 화면에 함께 놓이는 문서는 제목의 id가 겹치지 않게 번호를 나눠 쓴다.
  const anchors = new Map();
  const addAnchors = (tokens, doc) => {
    const screen = doc.inline ? doc.url.split('#')[0] : doc.partOf ?? doc.id;
    if (!anchors.has(screen)) {
      const sections = doc.inline ? pages.find((page) => page.url === screen).sections.map((section) => section.id) : [];
      anchors.set(screen, new Set(['page-top', 'wrapper', 'contact', ...sections]));
    }
    const used = anchors.get(screen);
    tokens.forEach((token, i) => {
      if (token.type !== 'heading_open') return;
      const slug = slugify(plain(tokens[i + 1]));
      if (!slug) return;
      let id = slug;
      for (let n = 1; used.has(id); n += 1) id = `${slug}-${n}`;
      used.add(id);
      token.attrSet('id', id);
    });
  };
  // 본문에서 가장 큰 제목 두 단계로 만든다. 인용이나 목록 안의 제목은 넣지 않고, 제목이 하나뿐이면 만들지 않는다.
  const tableOfContents = (tokens) => {
    const headings = tokens.flatMap((token, i) => (token.type === 'heading_open' && token.level === 0 && token.attrGet('id')
      ? [{ level: Number(token.tag[1]), id: escape(token.attrGet('id')), title: escape(plain(tokens[i + 1])) }] : []));
    const top = Math.min(...headings.map((heading) => heading.level));
    const items = headings.filter((heading) => heading.level <= top + 1).map((heading) => ({ ...heading, sub: heading.level > top }));
    return items.length > 1 ? items : null;
  };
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
    addAnchors(tokens, doc);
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
    doc.summary = escape(doc.beside.summary ?? doc.excerpt.slice(0, 120));
    const thumbnail = doc.beside.thumbnail && String(doc.beside.thumbnail);
    doc.thumbnail = escape(thumbnail ? resolveLink(thumbnail, { id: doc.id, file: doc.beside.file }) : image?.attrGet('src') ?? '');
    rendering = doc.file;
    doc.html = toHtml(tokens);
    doc.toc = tableOfContents(tokens);
    Object.assign(doc, { heading, headingTokens, tokens });
  }

  /** 본문 검색에 쓰는, 태그와 서식을 뺀 글자. */
  const searchText = (doc) => doc.tokens.map((token) => {
    // Marp의 ![bg]는 배경을 정하는 표시라서 뺀다.
    if (token.type === 'inline') return plain({ children: token.children.filter((t) => !(doc.data.marp && t.type === 'image' && /^bg\b/.test(t.content))) });
    if (['fence', 'code_block', 'math_block'].includes(token.type)) return token.content;
    if (token.type === 'html_block') return token.content.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<[^>]*>/gi, ' ');
    return '';
  }).join(' ').replace(/\s+/g, ' ').trim().normalize('NFC');

  /** ---마다 나눈 카드. 화면 제목에 쓰지 않은 첫 제목은 첫 카드의 제목이 된다. */
  const makeCards = (doc, title) => {
    rendering = doc.file;
    const cards = [doc.heading && escape(doc.heading) !== title ? [...doc.headingTokens] : []];
    for (const token of doc.tokens) {
      if (token.type === 'hr' && token.level === 0) cards.push([]);
      else cards.at(-1).push(token);
    }
    return cards.filter((card) => card.length).map((card) => {
      const [open, inline] = card[0].type === 'heading_open' ? card.splice(0, 3) : [];
      return { id: escape(open?.attrGet('id')), title: inline ? escape(plain(inline)) : '', html: toHtml(card) };
    });
  };
  /** 슬라이드가 가리키는 그림과 파일을 사이트의 경로로 바꾼다. */
  const fixLinks = (deck, doc) => {
    deck.html = resolveHtml(deck.html, doc).replace(/url\(&quot;(.*?)&quot;\)/g, (_, link) => `url(&quot;${resolveLink(link, doc)}&quot;)`);
    return deck;
  };
  const makeDeck = async (doc, view) => {
    // 엔진이 커서 슬라이드가 있을 때만 불러온다.
    const { browserScript, renderMarp, renderReactive } = await import('./marp.js');
    if (!written.has('js/marp.js')) write('js/marp.js', browserScript());
    const source = readFileSync(path.join(root, doc.file), 'utf8').replace(/^\uFEFF/, '');
    const warn = (message) => warnings.push(`${doc.file}: ${message}`);
    const deck = (view === 'marp' ? renderMarp : renderReactive)(source, { themes, warn, declared: doc.data });
    return fixLinks(deck, doc);
  };
  /** split의 한쪽. 문서는 카드나 슬라이드로, 나머지는 그림이나 iframe으로 보여준다. */
  const makeSide = async (source, main) => {
    const doc = byId.get(source);
    const { title } = main;
    if (doc) return doc.data.marp === true ? { deck: await makeDeck(doc, 'marp-reactive') } : { cards: makeCards(doc, title) };
    const from = { id: main.id, file: main.beside.file };
    if (source.startsWith('<')) return { html: resolveHtml(source, from) };
    const link = escape(resolveLink(source, from));
    return { html: /\.(?:png|jpe?g|gif|webp|svg|avif)$/i.test(source.split(/[?#]/)[0]) ? `<img src="${link}" alt="${title}">`
      : `<iframe class="split-frame" src="${link}" title="${title}" allowfullscreen></iframe>` };
  };
  /** view: slide. 소스를 적은 순서대로 잇는다. Markdown은 여러 장, 나머지는 한 장이다. */
  const makeSlides = async (main) => {
    const { browserScript, renderSlides, slideSizes } = await import('./marp.js');
    if (!written.has('js/marp.js')) write('js/marp.js', browserScript());
    const from = { id: main.id, file: main.beside.file };
    const sizes = slideSizes(main.beside.layouts.includes('tall'));
    const parts = main.beside.sources.map((source, i) => {
      const layout = main.beside.layouts[i];
      const doc = byId.get(source);
      if (doc) {
        const warn = (message) => warnings.push(`${doc.file}: ${message}`);
        const text = readFileSync(path.join(root, doc.file), 'utf8').replace(/^\uFEFF/, '');
        try {
          return { layout, ...fixLinks(renderSlides(text, { themes, warn, declared: doc.data, layout, sizes }), doc) };
        } catch (error) {
          throw new Error(`${main.beside.file}: ${doc.file}: ${error.message}`);
        }
      }
      const [width, height] = sizes[layout];
      return { layout, count: 1, ratio: Number((width / height).toFixed(4)), html: makeMedia(source, from, main.title) };
    });
    // 장 번호는 소스마다 다시 시작하지 않고 이어서 매긴다.
    const total = parts.reduce((sum, part) => sum + part.count, 0);
    let before = 0;
    for (const part of parts) {
      const offset = before;
      if (part.css) part.html = part.html.replace(/data-marpit-pagination="(\d+)"/g, (_, n) => `data-marpit-pagination="${offset + Number(n)}"`)
        .replace(/data-marpit-pagination-total="\d+"/g, `data-marpit-pagination-total="${total}"`);
      before += part.count;
    }
    return parts;
  };
  /** 문서가 아닌 소스. 파일 이름과 태그를 보고 영상, 그림, iframe 중 하나로 보여준다. */
  const makeMedia = (source, from, title) => {
    if (source.startsWith('<')) return resolveHtml(source, from);
    const name = source.split(/[?#]/)[0];
    const link = escape(resolveLink(source, from));
    if (/\.(?:mp4|webm|ogv|mov)$/i.test(name)) return `<video src="${link}" title="${title}" controls playsinline preload="metadata"></video>`;
    if (/\.(?:png|jpe?g|gif|webp|svg|avif)$/i.test(name)) return `<img src="${link}" alt="${title}">`;
    if (isExternal(source) || /\.(?:html?|pdf)$/i.test(name)) return `<iframe src="${link}" title="${title}" allowfullscreen></iframe>`;
    throw new Error(`${from.file}: ${source}은(는) 보여줄 수 없습니다. .md, .html, .pdf, 그림, 영상, 웹 주소, <iframe> 중 하나를 적으세요`);
  };
  const articlePage = async (doc) => {
    const page = { ...doc, social: doc.beside.social, content: doc.html, layout: doc.listType === 'portfolio' ? 'portfolio' : 'blog' };
    if (doc.view === 'split') {
      const [left, right] = [await makeSide(doc.beside.sources[0], doc), await makeSide(doc.beside.sources[1], doc)];
      return { ...page, left, right, layout: 'split' };
    }
    if (doc.view === 'slide') return { ...page, parts: await makeSlides(doc), layout: 'slide' };
    return doc.view.startsWith('marp') ? { ...page, deck: await makeDeck(doc, doc.view), layout: 'marp' } : page;
  };

  // 같은 목록의 글끼리 날짜순으로 잇는다. posts는 새 글이 앞이다.
  for (const list of Map.groupBy(posts, (doc) => doc.list_url).values()) {
    const link = (doc) => doc && { title: doc.title, url: doc.url };
    list.forEach((doc, i) => Object.assign(doc, { previous: link(list[i + 1]), next: link(list[i - 1]) }));
  }

  const icon = config.icon ? useAsset(String(config.icon), 'configure.yaml') : null;
  const title = escape(config.title ?? path.basename(root));
  const menu = pages.filter((page) => page.url !== '/' && page.nav !== false).map((page) => ({ name: escape(page.title ?? page.name), link: page.url }));
  const navigation = [{ name: '홈', link: '/' }, ...menu, { name: '검색', link: '/search/' }];
  const site = {
    title, url: url || null, baseurl: base, time: new Date(),
    description: escape(config.description), keywords: escape([config.keywords ?? []].flat().join(', ')),
    meta_author: escape(config.author), email: escape(config.email),
    footer: { copyright: escape(config.copyright ?? config.author ?? config.title ?? '') },
    icon, custom_css: Boolean(css), dark: config.dark !== false, data: { navigation },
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

  /** 수식이나 도표가 있는 페이지에만 필요한 파일을 불러온다. */
  const writePage = (file, html) => {
    if (html.includes('class="katex')) {
      usesMath = true;
      html = html.replace('<link rel="stylesheet" href="' + base + '/style/style.css">', (link) => `<link rel="stylesheet" href="${base}/style/katex/katex.min.css">\n  ${link}`);
    }
    if (html.includes('<pre class="mermaid">')) {
      html = html.replace('</body>', () => `<script src="${MERMAID}"></script>\n<script src="${base}/js/diagram.js"></script>\n</body>`);
    }
    write(file, html);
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
    const sections = page.sections.map((section) => ({ ...section, title: escape(section.title),
      ...(section.type === 'timeline' && { items: section.items.map((item) => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, escape(value)]))) }) }));
    writePage(page.output, await render('pages/page.html', { url: page.url, title: escape(page.title ?? page.name),
      description: escape(page.description), summary: escape(page.description), sections, is_home: isHome, navigation: isHome ? homeNavigation : null }));
  }
  write('search/index.html', await render('pages/search.html', { url: '/search/', title: '검색' }));
  write('404.html', await render('pages/404.html', { url: '/404.html', title: '404' }));
  for (const doc of articles) {
    const page = await articlePage(doc);
    writePage(doc.output, await render(`layouts/${page.layout}.html`, page, page.content));
  }
  if (usesMath) {
    write('style/katex/katex.min.css', readFileSync(path.join(KATEX, 'katex.min.css'), 'utf8'));
    cpSync(path.join(KATEX, 'fonts'), path.join(out, 'style/katex/fonts'), { recursive: true, filter: (file) => !/\.(ttf|woff)$/.test(file) });
  }

  const colors = Object.entries(config.color ?? {}).map(([name, value]) => {
    if (!/^[\w-]+$/.test(name) || /[;{}<]/.test(String(value))) throw new Error(`configure.yaml: color의 ${name} 값을 확인하세요`);
    return `--${name}: ${value};`;
  });
  write('style/style.css', await render('layouts/style.html', {}) + (colors.length ? `\n:root { ${colors.join(' ')} }\n` : ''));
  write('search/search.json', JSON.stringify(articles.map((doc) => ({
    title: doc.title, url: base + doc.url, tags: doc.tags, thumbnail: doc.thumbnail || null, summary: doc.summary,
    // split이나 slide에 함께 놓인 글은 따로 열리지 않으므로 이 글의 본문으로 찾는다.
    body: [doc, ...documents.filter((other) => other.partOf === doc.id)].map(searchText).join(' '),
  }))));
  if (url) {
    const absolute = (link) => url + base + link;
    write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
      [...pages, ...articles].map((d) => d.url).map((l) => `<url><loc>${absolute(l)}</loc></url>`).join('\n')}\n</urlset>\n`);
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
