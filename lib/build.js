// Markdown 문서와 configure.yaml로 정적 사이트를 만든다. 화면은 _layouts, _includes, templates의 Liquid 템플릿이 그린다.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import MarkdownIt from 'markdown-it';
import { makeSections, readConfig, readDocuments, splitFrontMatter } from './content.js';

const PACKAGE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MARKER = '.underpromotion';
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// &#10;처럼 이미 적힌 엔티티는 그대로 둔다.
const escape = (text) => String(text ?? '').replace(/&(?!#?\w+;)|[<>"']/g, (c) => ENTITIES[c]);
const encodePath = (file) => file.split('/').map(encodeURIComponent).join('/');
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
  const documents = readDocuments(root, config, out, warnings);
  if (!documents.length) throw new Error('사이트로 만들 Markdown 문서가 없습니다');
  const sections = makeSections(config, documents);
  const byId = new Map(documents.map((doc) => [doc.id, doc]));
  const posts = documents.filter((doc) => doc.target === 'post');

  for (const doc of documents) {
    doc.output = doc.id.replace(/\.md$/i, '.html');
    doc.url = `/${encodePath(doc.output)}`;
    if (doc.target !== 'about') continue;
    const section = sections.find((s) => s.documents?.includes(doc));
    doc.url = section ? `/#${section.id}` : '/';
    if (!section) warnings.push(`${doc.file}: 이 문서를 보여줄 about 구역이 없습니다`);
  }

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
      if (linked) return base + linked.url + (linked.target === 'about' ? '' : suffix);
      warnings.push(`${doc.file}: ${href} 문서가 사이트에 없습니다`);
      return href;
    }
    if (target.endsWith('/')) return href;
    const asset = useAsset(target, doc.file);
    return asset ? base + asset + suffix : href;
  };
  const resolveHtml = (html, doc) => html.replace(/(\s(?:src|href|poster)=)(["'])(.*?)\2/gi,
    (_, name, quote, value) => `${name}${quote}${resolveLink(value, doc)}${quote}`);

  const markdown = new MarkdownIt({ html: true, linkify: true });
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
    const plain = (inline) => inline.children.map((t) => (['text', 'code_inline', 'image'].includes(t.type) ? t.content : /break$/.test(t.type) ? ' ' : '')).join('').trim();
    let heading;
    if (tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1') heading = plain(tokens.splice(0, 3)[1]);
    const paragraph = tokens.findIndex((t, i) => t.type === 'paragraph_open' && plain(tokens[i + 1]));
    const image = tokens.flatMap((t) => t.children ?? []).find((t) => t.type === 'image');
    doc.title = escape(doc.data.title ?? (heading || doc.name));
    doc.excerpt = paragraph < 0 ? '' : plain(tokens[paragraph + 1]);
    doc.summary = escape(doc.data.summary ?? doc.excerpt.slice(0, 120));
    const thumbnail = doc.data.thumbnail && String(doc.data.thumbnail);
    doc.thumbnail = escape(thumbnail ? resolveLink(thumbnail, doc) : image?.attrGet('src') ?? '');
    doc.html = markdown.renderer.render(tokens, markdown.options, {});
    if (doc.data.preview) {
      const value = String(doc.data.preview).trim();
      doc.preview = value.startsWith('<') ? resolveHtml(value, doc)
        : `<iframe src="${escape(resolveLink(value, doc))}" title="${doc.title}" allowfullscreen></iframe>`;
    }
    if (doc.target === 'portfolio' && (doc.preview || doc.html.includes('<!-- card:'))) {
      // 슬라이더는 카드 표시로 본문을 나눈다. 표시가 없으면 본문 전체가 카드 한 장이다.
      doc.html = doc.html.replace(/<!--(?! card:)[\s\S]*?-->/g, '');
      if (!doc.html.includes('<!-- card:')) doc.html = `<!-- card:${doc.title} -->${doc.html}`;
      doc.layout = 'portfolio_with_preview';
    } else doc.layout = doc.target === 'post' ? 'blog' : 'portfolio';
  }

  const icon = config.icon ? useAsset(String(config.icon), 'configure.yaml') : null;
  const title = escape(config.title ?? path.basename(root));
  const navigation = [{ name: '홈', link: '/' }, ...(posts.length ? [{ name: '블로그', link: '/blog/' }] : []), { name: '검색', link: '/search/' }];
  const site = {
    title, url: url || null, baseurl: base, time: new Date(),
    description: escape(config.description), keywords: escape([config.keywords ?? []].flat().join(', ')),
    meta_author: escape(config.author), email: escape(config.email),
    footer: { copyright: escape(config.copyright ?? config.author ?? config.title ?? '') },
    icon, data: { navigation },
  };

  const engine = new Liquid({
    root: [path.join(PACKAGE, 'templates')], layouts: [path.join(PACKAGE, 'templates')],
    partials: [path.join(PACKAGE, 'templates'), path.join(PACKAGE, '_includes')],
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
  const template = (file) => splitFrontMatter(readFileSync(path.join(PACKAGE, file), 'utf8'), file);
  const render = async (file, page, content = '') => {
    const { data, body } = template(file);
    const html = await engine.parseAndRender(body, { site, page: { ...page, content: page.content ?? content }, content });
    if (!data.layout) return html;
    const own = `templates/${data.layout}.html`;
    return render(existsSync(path.join(PACKAGE, own)) ? own : `_layouts/${data.layout}.html`, page, html);
  };

  const homeNavigation = sections.filter((s) => s.nav !== false && s.title).map((s) => ({ name: escape(s.title), link: `#${s.id}` }));
  if (site.email) homeNavigation.push({ name: '연락', link: '#contact' });
  for (const section of sections) section.title = escape(section.title);
  write('index.html', await render('templates/home.html', { url: '/', title, sections, navigation: homeNavigation }));
  if (posts.length) write('blog/index.html', await render('templates/post_index.html', { url: '/blog/', title: '블로그', posts }));
  write('search/index.html', await render('search/index.html', { url: '/search/', title: '검색' }));
  write('404.html', await render('404.html', { url: '/404.html', title: '404' }));
  const pages = documents.filter((doc) => doc.target !== 'about');
  for (const doc of pages) {
    const page = { ...doc, social: doc.data.social, content: doc.html };
    write(doc.output, await render(`_layouts/${doc.layout}.html`, page, doc.html));
  }

  const colors = Object.entries(config.color ?? {}).map(([name, value]) => {
    if (!/^[\w-]+$/.test(name) || /[;{}<]/.test(String(value))) throw new Error(`configure.yaml: color의 ${name} 값을 확인하세요`);
    return `--${name}: ${value};`;
  });
  write('style/style.css', await render('_layouts/style.html', {}) + (colors.length ? `\n:root { ${colors.join(' ')} }\n` : ''));
  write('search/search.js', readFileSync(path.join(PACKAGE, 'search/search.js')));
  write('search/search.json', JSON.stringify(pages.map((doc) => ({
    title: doc.title, url: base + doc.url, tags: doc.tags, thumbnail: doc.thumbnail || null, summary: doc.summary,
  }))));
  if (url) {
    const absolute = (link) => url + base + link;
    write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
      ['/', ...(posts.length ? ['/blog/'] : []), ...pages.map((d) => d.url)].map((l) => `<url><loc>${absolute(l)}</loc></url>`).join('\n')}\n</urlset>\n`);
    const time = (doc) => `${doc?.date || site.time.toISOString().slice(0, 10)}T00:00:00Z`;
    write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<title type="html">${escapeXml(title)}</title><id>${absolute('/')}</id><link href="${absolute('/')}"/><link rel="self" href="${absolute('/feed.xml')}"/><updated>${time(posts[0])}</updated><author><name>${site.meta_author || title}</name></author>\n${
      posts.slice(0, 20).map((d) => `<entry><title type="html">${escapeXml(d.title)}</title><id>${absolute(d.url)}</id><link href="${absolute(d.url)}"/><updated>${time(d)}</updated><summary type="html">${escapeXml(d.summary)}</summary></entry>`).join('\n')}\n</feed>\n`);
  }

  for (const dir of ['js', 'style/font-awesome']) cpSync(path.join(PACKAGE, dir), path.join(out, dir), { recursive: true });
  if (!icon) {
    mkdirSync(path.join(out, 'img'), { recursive: true });
    cpSync(path.join(PACKAGE, 'img/myicon.png'), path.join(out, 'img/myicon.png'));
  }
  for (const file of assets) {
    if (written.has(file)) throw new Error(`${file}은 사이트가 쓰는 이름입니다. 파일 이름을 바꾸세요`);
    mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    cpSync(path.join(root, file), path.join(out, file), { dereference: true });
  }
  return { pages: [...written].filter((f) => f.endsWith('.html')).length, warnings: [...new Set(warnings)] };
}

// 제목과 요약은 이미 HTML이다. 피드에는 그 HTML을 한 번 더 감싸 넣는다.
const escapeXml = (html) => html.replace(/[&<>"']/g, (c) => ENTITIES[c]);
