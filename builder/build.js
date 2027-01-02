// Markdown 문서와 configure.yaml로 정적 사이트를 만든다. 화면은 theme/의 Liquid 템플릿이 그린다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readConfig, readSite } from './content.js';
import { writeFeeds, writeSearchIndex } from './feeds.js';
import { createLinks } from './links.js';
import { createMarkdown, renderDocuments } from './markdown.js';
import { createOutput } from './output.js';
import { findChrome, writePdfs } from './pdf.js';
import { createRenderer, THEME } from './render.js';
import { assignUrls, homeNavigation, linkNeighbors, siteInfo } from './site.js';
import { escape, isExternal, paginate } from './text.js';
import { createViews } from './views.js';

const KATEX = path.dirname(createRequire(import.meta.url).resolve('katex'));
// 도표는 브라우저에서 그린다. 빌드에 브라우저가 없어도 되고, 도표가 있는 페이지만 불러온다.
const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.min.js';

function readOptions({ root, out, url, base }) {
  root = path.resolve(root);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`문서 폴더가 없습니다: ${root}`);
  base = base.replace(/^\/*|\/+$/g, '');
  return { root, out: path.resolve(out), url: url.replace(/\/+$/, ''), base: base && `/${base}` };
}

/** 문서 저장소의 CSS를 복사하고 Marp 테마를 읽는다. */
function readStyles(config, { readCss }, output) {
  // 기본 CSS 다음에 불러오므로 같은 선택자를 덮어쓴다.
  if (config.css) output.write('style/custom.css', readCss(String(config.css), 'css').css);
  // 슬라이드는 theme와 size로 골라 쓴다.
  return [config.marp_themes ?? []].flat().map((theme) => readCss(String(theme), 'marp_themes'));
}

/** 수식이나 도표가 있는 페이지에만 필요한 파일을 불러온다. */
function createPageWriter(output, base) {
  let usesMath = false;
  const writePage = (file, html, source) => {
    if (html.includes('class="katex')) {
      usesMath = true;
      html = html.replace(`<link rel="stylesheet" href="${base}/style/style.css">`, (link) => `<link rel="stylesheet" href="${base}/style/katex/katex.min.css">\n  ${link}`);
    }
    if (html.includes('<pre class="mermaid">')) {
      html = html.replace('</body>', () => `<script src="${MERMAID}"></script>\n<script src="${base}/js/diagram.js"></script>\n</body>`);
    }
    output.write(file, html, source);
  };
  /** 수식을 쓴 페이지가 있을 때만 KaTeX의 CSS와 글꼴을 넣는다. */
  const writeMathFiles = () => {
    if (!usesMath) return;
    output.write('style/katex/katex.min.css', readFileSync(path.join(KATEX, 'katex.min.css'), 'utf8'));
    output.copy(path.join(KATEX, 'fonts'), 'style/katex/fonts', { filter: (file) => !/\.(ttf|woff)$/.test(file) });
  };
  return { writePage, writeMathFiles };
}

/** page.yaml의 페이지와 검색, 404 */
async function writeListPages({ pages, site, makeDeck, fullEntry, render, writePage, write, pdfJobs, warnings }) {
  // 페이지마다 PDF 없이 다시 쓰는 함수. PDF를 만들지 못하면 부른다.
  const withoutPdf = new Map();
  const navigation = homeNavigation(pages, site);
  const escapeItem = (item) => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, escape(value)]));
  // 소개에 놓은 Marp 문서는 슬라이드로 보여준다. marp.js를 한 번만 쓰도록 차례로 만든다.
  const withDecks = async (documents) => {
    const result = [];
    for (const doc of documents) result.push(doc.view.startsWith('marp') ? { ...doc, deck: await makeDeck(doc) } : doc);
    return result;
  };
  /** 펼쳐 놓은 글의 장은 하나의 슬라이드처럼 넘기므로 쪽 번호도 이어 매긴다. 세로용 장은 그것끼리 센다. */
  const numberThrough = (entries) => {
    const decks = entries.map((entry) => entry.deck).filter(Boolean);
    for (const list of [decks, decks.map((deck) => deck.portrait ?? deck)]) {
      const sizes = list.map((deck) => deck.count - deck.skipped.size);
      const total = sizes.reduce((sum, size) => sum + size, 0);
      let offset = 0;
      list.forEach((deck, i) => {
        // 세로용이 따로 없는 글의 장은 가로 순서의 번호를 그대로 둔다.
        if (list === decks || deck !== decks[i]) deck.html = paginate(deck.html, offset, total);
        offset += sizes[i];
      });
    }
  };
  const expand = async (section) => {
    const result = [];
    const used = new Set();
    for (const [i, doc] of section.documents.entries()) result.push(await fullEntry(doc, `${section.id}-${i + 1}`, { exclude: section.exclude, notes: section.notes, used }));
    const unused = (section.exclude ?? []).filter((name) => !used.has(name));
    if (unused.length) warnings.push(`page.yaml: exclude의 ${unused.join(', ')}은(는) 어느 장의 _class에도 없습니다`);
    numberThrough(result);
    return result;
  };
  for (const page of pages) {
    const isHome = page.url === '/';
    const sections = [];
    for (const section of page.sections) {
      sections.push({ ...section, title: escape(section.title),
        ...(section.type === 'intro' && (section.fromSite ? { title: site.title, description: site.description } : { description: escape(section.description) })),
        ...(section.type === 'about' && { documents: await withDecks(section.documents) }),
        ...(section.list === 'collection' && { documents: await expand(section) }),
        ...(section.type === 'timeline' && { items: section.items.map(escapeItem) }) });
    }
    const hasDeck = sections.some((section) => section.documents?.some((doc) => doc.deck));
    // 펼쳐 보는 페이지는 PDF도 만든다. 슬라이드로 바꿔 볼 것이 있으면 슬라이드 PDF를 하나 더 만든다.
    const collections = sections.filter((section) => section.list === 'collection');
    let pdf = null;
    if (pdfJobs && collections.length) {
      const job = (query) => {
        const file = `${path.posix.dirname(page.output)}/${query}.pdf`.replace(/^\.\//, '');
        pdfJobs.push({ url: page.url, query, file, page: page.output });
        return `${page.url}${query}.pdf`;
      };
      pdf = { document: job('document'), slides: collections.some((section) => section.documents.some((doc) => doc.deck)) ? job('slides') : null };
    }
    const writeList = async (links) => writePage(page.output, await render('pages/page.html', { url: page.url, title: escape(page.title ?? page.name),
      description: escape(page.description), summary: escape(page.description), sections, has_deck: hasDeck, pdf: links, is_home: isHome, contact: page.contact, navigation: isHome ? navigation : null }), `${decodeURI(page.url)} 페이지`);
    await writeList(pdf);
    if (pdf) withoutPdf.set(page.output, () => writeList(null));
  }
  write('search/index.html', await render('pages/search.html', { url: '/search/', title: '검색' }));
  write('404.html', await render('pages/404.html', { url: '/404.html', title: '404' }));
  return withoutPdf;
}

async function writeArticles({ articles, articlePage, render, writePage }) {
  for (const doc of articles) {
    const page = await articlePage(doc);
    writePage(doc.output, await render(`layouts/${page.layout}.html`, page, page.content), doc.file);
  }
}

/** 테마의 CSS에 configure.yaml의 color를 덧붙인다. */
async function writeStyle(config, render, output) {
  const colors = Object.entries(config.color ?? {}).map(([name, value]) => {
    if (!/^[\w-]+$/.test(name) || /[;{}<]/.test(String(value))) throw new Error(`configure.yaml: color의 ${name} 값을 확인하세요`);
    return `--${name}: ${value};`;
  });
  output.write('style/style.css', await render('layouts/style.html', {}) + (colors.length ? `\n:root { ${colors.join(' ')} }\n` : ''));
}

/** 테마의 정적 파일과 문서가 가리킨 파일을 복사한다. */
function copyFiles(output, { root, assets, icon }) {
  const defaultIcon = path.join(THEME, 'static/img');
  output.copy(path.join(THEME, 'static'), '.', { filter: (file) => !(icon && file === defaultIcon) && path.basename(file) !== '.DS_Store' });
  for (const file of assets) {
    if (output.has(file)) throw new Error(`${file}은 사이트가 쓰는 이름입니다. 파일 이름을 바꾸세요`);
    output.copy(path.join(root, file), file, { dereference: true });
  }
}

/** 빌드가 멈춰도 그때까지의 경고에 원인이 있을 수 있어, 오류에 함께 담는다. */
/** pdf를 켜면 펼쳐 보는 페이지의 PDF를 함께 만든다. */
export async function build(options) {
  const warnings = [];
  try {
    return await buildSite(options, warnings);
  } catch (error) {
    error.warnings = [...new Set(warnings)];
    throw error;
  }
}

async function buildSite({ root = '.', out = '_site', url = '', base = '', pdf = false } = {}, warnings) {
  ({ root, out, url, base } = readOptions({ root, out, url, base }));
  const config = readConfig(root, warnings);
  if (config.dark !== undefined && typeof config.dark !== 'boolean') throw new Error('configure.yaml: dark는 true나 false로 적어야 합니다');
  const { documents, pages } = readSite(root, out, warnings);
  if (!documents.length) throw new Error('사이트로 만들 Markdown 문서가 없습니다');
  const byId = assignUrls(documents, pages);
  const articles = documents.filter((doc) => !doc.inline && !doc.partOf);
  // 날짜가 있는 글은 이전 글, 다음 글로 잇고 RSS에 담는다.
  const posts = articles.filter((doc) => doc.listType !== 'about' && doc.date);

  const output = createOutput(out, root);
  const links = createLinks({ root, base, documents, pages, byId, warnings });
  const themes = readStyles(config, links, output);
  const markdown = createMarkdown(warnings);
  renderDocuments(documents, pages, markdown, links, warnings);
  linkNeighbors(posts);

  const icon = config.icon ? links.useAsset(String(config.icon), 'configure.yaml') : null;
  // 그림이 없는 페이지를 공유할 때 보여줄 그림
  let image = config.image ? String(config.image) : null;
  if (image && !isExternal(image)) {
    const asset = links.useAsset(image, 'configure.yaml');
    image = asset && base + asset;
  }
  const site = siteInfo(config, { root, url, base, pages, icon, image });
  const render = createRenderer(site);
  const { writePage, writeMathFiles } = createPageWriter(output, base);
  const { articlePage, makeDeck, fullEntry } = createViews({ root, byId, themes, links, output, warnings });

  const wantsPdf = pdf && pages.some((page) => page.sections.some((section) => section.list === 'collection'));
  const chrome = wantsPdf ? findChrome() : null;
  if (wantsPdf && !chrome) warnings.push('Chrome을 찾지 못해 PDF를 만들지 않았습니다. PDF 버튼은 인쇄 창을 엽니다. 설치한 곳이 다르면 CHROME_PATH에 적으세요');
  const pdfJobs = chrome ? [] : null;
  const failures = [];
  const withoutPdf = await writeListPages({ pages, site, makeDeck, fullEntry, render, writePage, write: output.write, pdfJobs, warnings });
  await writeArticles({ articles, articlePage, render, writePage });
  writeMathFiles();
  await writeStyle(config, render, output);
  writeSearchIndex(output, { articles, base });
  if (url) writeFeeds(output, { pages, articles, posts, site });
  copyFiles(output, { root, assets: links.assets, icon });
  if (pdfJobs?.length) {
    const taken = pdfJobs.find((job) => existsSync(path.join(out, job.file)));
    if (taken) throw new Error(`${taken.file}은 사이트가 만드는 PDF의 이름입니다. 파일 이름을 바꾸세요`);
    for (const { page, url, query, error } of await writePdfs(chrome, { out, base, jobs: pdfJobs })) {
      const reason = error.message.split('\n')[0];
      failures.push(`${decodeURI(url)} 페이지의 ${query === 'slides' ? '슬라이드' : '문서'} PDF를 만들지 못했습니다. PDF 버튼은 인쇄 창을 엽니다: ${reason}`);
      // 하나만 실패해도 두 버튼 모두 인쇄 창을 연다.
      if (withoutPdf.has(page)) {
        output.forget(page);
        await withoutPdf.get(page)();
        withoutPdf.delete(page);
      }
    }
    warnings.push(...failures);
  }
  return { pages: output.pageCount(), warnings: [...new Set(warnings)], failures };
}
