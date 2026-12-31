// Marp 문서를 슬라이드로 만들고, 글 옆 yaml의 view에 따라 상세 화면을 정한다.
import path from 'node:path';
import { readText } from './text.js';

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
  const articlePage = async (doc) => {
    const page = { ...doc, social: doc.beside.social, content: doc.html, layout: doc.listType === 'portfolio' ? 'portfolio' : 'blog' };
    if (doc.view !== 'marp') return page;
    const deck = await makeDeck(doc);
    // view나 start를 적지 않은 글은 표지와 문서로 연다. 한 장뿐이면 넘길 것이 없다.
    const reading = doc.beside.view === undefined && doc.beside.start === undefined && deck.html.split('<svg data-marpit-svg').length > 2;
    // 스스로 넘어가는 글은 start를 적지 않으면 한 장씩 보며 시작한다.
    const start = reading ? 'read' : doc.beside.start ?? (doc.beside.autoplay ? 'slide' : 'scroll');
    // 본문의 모양은 같은 목록의 Markdown 글과 같게 한다. page.layout이 그 모양이다.
    return { ...page, start, reading, deck, bodyClass: page.layout === 'portfolio' ? 'portfolio-body' : 'blog-post-content', layout: 'marp' };
  };

  return { articlePage, makeDeck };
}
