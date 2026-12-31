// Marp 문서를 슬라이드로 만들고, 글 옆 yaml의 view에 따라 상세 화면을 정한다.
import path from 'node:path';
import { readText } from './text.js';

/** 첫 장에 적은 배경(![bg] 그림, 배경 그림, 배경색)을 style로 돌려준다. 없으면 ''. */
function bannerStyle(html) {
  const first = html.split('</svg>')[0];
  const read = (tag, name) => {
    for (const [, style] of first.matchAll(new RegExp(`<${tag}\\b[^>]*?\\sstyle="([^"]*)"`, 'g'))) {
      // 값의 &quot; 안에 있는 ;에서 자르지 않는다.
      const value = new RegExp(`(?:^|;)background-${name}:((?:&#?\\w+;|[^;&])+)`).exec(style)?.[1];
      if (value && value !== 'none') return value;
    }
    return '';
  };
  const color = read('section', 'color');
  const image = read('figure', 'image') || read('section', 'image');
  return [color && `--banner-color:${color}`, image && `--banner-image:${image}`].filter(Boolean).join(';');
}

export function createViews({ root, byId, themes, links: { resolveLink, resolveHtml }, output, warnings }) {
  /** 슬라이드가 가리키는 그림과 파일을 사이트의 경로로 바꾼다. */
  const fixLinks = (deck, doc) => {
    deck.html = resolveHtml(deck.html, doc).replace(/url\(&quot;(.*?)&quot;\)/g, (_, link) => `url(&quot;${resolveLink(link, doc)}&quot;)`);
    return deck;
  };
  /** 엔진이 커서 슬라이드가 있을 때만 불러온다. */
  const loadMarp = async () => {
    const marp = await import('./marp.js');
    if (!output.has('js/marp.js')) output.write('js/marp.js', marp.browserScript());
    return marp;
  };
  const makeDeck = async (doc) => {
    const { renderMarp } = await loadMarp();
    const source = readText(path.join(root, doc.file));
    const warn = (message) => warnings.push(`${doc.file}: ${message}`);
    const deck = fixLinks(renderMarp(source, { themes, warn, declared: doc.data }), doc);
    if (doc.beside.autoplay) deck.autoplay = doc.beside.autoplay;
    deck.locked = doc.beside.zoom === false;
    // 세로용 장도 원래 글의 설정을 따른다.
    if (doc.beside.portrait) deck.portrait = { ...await makeDeck(byId.get(doc.beside.portrait)), autoplay: deck.autoplay, locked: deck.locked };
    return deck;
  };
  /** view나 start를 적지 않은 글은 제목 배너와 문서로 연다. 한 장뿐이면 넘길 것이 없다. */
  const readsAsDocument = (doc, deck) => doc.beside.view === undefined && doc.beside.start === undefined && deck.html.split('<svg data-marpit-svg').length > 2;
  // 배경의 종류에 따라 글자색이 다르다.
  const bannerKind = (banner) => (banner.includes('--banner-image:') ? 'image' : banner ? 'color' : 'plain');
  const bodyClass = (doc) => (doc.listType === 'portfolio' ? 'portfolio-body' : 'blog-post-content');

  const articlePage = async (doc) => {
    const page = { ...doc, social: doc.beside.social, content: doc.html, layout: doc.listType === 'portfolio' ? 'portfolio' : 'blog' };
    if (doc.view !== 'marp') return page;
    const deck = await makeDeck(doc);
    const reading = readsAsDocument(doc, deck);
    // 스스로 넘어가는 글은 start를 적지 않으면 한 장씩 보며 시작한다.
    const start = reading ? 'read' : doc.beside.start ?? (doc.beside.autoplay ? 'slide' : 'scroll');
    // 본문의 모양은 같은 목록의 Markdown 글과 같게 한다. page.layout이 그 모양이다.
    // 글로 볼 때는 첫 장의 배경을 제목 뒤에 놓는다. 배경이 없으면 기본색이다.
    const banner = reading ? bannerStyle(deck.html) : '';
    return { ...page, start, reading, banner, bannerKind: bannerKind(banner), deck, bodyClass: bodyClass(doc), layout: 'marp' };
  };

  /** 한 화면에 여러 글을 펼치면 제목의 id가 겹치므로 글마다 앞말을 붙인다. */
  const prefixAnchors = (html, prefix) => {
    const ids = new Set([...html.matchAll(/<h[1-6][^>]*?\sid="([^"]*)"/g)].map(([, id]) => id));
    const decode = (value) => { try { return decodeURIComponent(value); } catch { return value; } };
    return html.replace(/(<h[1-6][^>]*?\sid="|\shref="#)([^"]*)/g, (match, start, id) => (ids.has(decode(id)) ? `${start}${prefix}-${id}` : match));
  };

  /** list: full에 펼쳐 놓는 글. 제목 배너 아래에 상세 화면의 본문을, 슬라이드로 여는 글은 모든 장을 놓는다. */
  const fullEntry = async (doc, anchor) => {
    const entry = { ...doc, anchor, social: doc.beside.social, bodyClass: bodyClass(doc), banner: '', bannerKind: 'plain' };
    if (doc.view !== 'marp') return { ...entry, content: prefixAnchors(doc.html, anchor) };
    const deck = await makeDeck(doc);
    const banner = bannerStyle(deck.html);
    // 문서로 펼치는 글도 장을 함께 담아, 읽는 사람이 슬라이드로 바꿔 볼 수 있게 한다.
    const reading = readsAsDocument(doc, deck);
    return { ...entry, banner, bannerKind: bannerKind(banner), deck, reading, ...(reading && { content: prefixAnchors(doc.html, anchor) }) };
  };

  return { articlePage, makeDeck, fullEntry };
}
