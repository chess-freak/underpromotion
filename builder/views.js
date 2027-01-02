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
  const makeDeck = async (doc, exclude) => {
    const { renderMarp } = await loadMarp();
    const source = readText(path.join(root, doc.file));
    const warn = (message) => warnings.push(`${doc.file}: ${message}`);
    const deck = fixLinks(renderMarp(source, { themes, warn, declared: doc.data, exclude }), doc);
    if (doc.beside.autoplay) deck.autoplay = doc.beside.autoplay;
    deck.locked = doc.beside.zoom === false;
    // 세로용 장도 원래 글의 설정을 따른다.
    if (doc.beside.portrait) deck.portrait = { ...await makeDeck(byId.get(doc.beside.portrait), exclude), autoplay: deck.autoplay, locked: deck.locked };
    return deck;
  };
  /** view나 start를 적지 않은 글은 제목 배너와 문서로 연다. 한 장뿐인데 글자가 없으면(배경 그림만 둔 장) 문서로 보일 것이 없다. */
  const readsAsDocument = (doc, deck, notes) => doc.beside.view === undefined && doc.beside.start === undefined
    && (deck.count > 1 || doc.html.replace(/<!--[\s\S]*?-->/g, '').trim() !== '' || Boolean(notes && deck.comments[0]?.length));
  const bodyClass = (doc) => (doc.listType === 'portfolio' ? 'portfolio-body' : 'blog-post-content');

  const articlePage = async (doc) => {
    const page = { ...doc, content: doc.html, layout: doc.listType === 'portfolio' ? 'portfolio' : 'blog' };
    if (doc.beside.toc !== undefined && (doc.view === 'marp' || page.layout !== 'blog')) warnings.push(`${doc.beside.file}: 목차는 Marp가 아닌 블로그 글에만 있어 toc는 쓰이지 않습니다`);
    if (doc.view !== 'marp') return page;
    const deck = await makeDeck(doc);
    const { notes } = doc.beside;
    const reading = readsAsDocument(doc, deck, notes);
    if (notes) page.content = doc.htmlWithout(new Set(), deck.comments);
    // 스스로 넘어가는 글은 start를 적지 않으면 한 장씩 보며 시작한다.
    const start = reading ? 'read' : doc.beside.start ?? (doc.beside.autoplay ? 'slide' : 'scroll');
    // 본문의 모양은 같은 목록의 Markdown 글과 같게 한다. page.layout이 그 모양이다.
    return { ...page, start, reading, deck, bodyClass: bodyClass(doc), layout: 'marp' };
  };

  /** 한 화면에 여러 글을 펼치면 제목의 id가 겹치므로 글마다 앞말을 붙인다. */
  const prefixAnchors = (html, prefix) => {
    const ids = new Set([...html.matchAll(/<h[1-6][^>]*?\sid="([^"]*)"/g)].map(([, id]) => id));
    const decode = (value) => { try { return decodeURIComponent(value); } catch { return value; } };
    return html.replace(/(<h[1-6][^>]*?\sid="|\shref="#)([^"]*)/g, (match, start, id) => (ids.has(decode(id)) ? `${start}${prefix}-${id}` : match));
  };

  /** 펼쳐 보는 화면은 PDF와 같게 한다. iframe은 불러오지 않고, 인쇄에 대신 보이는 그림이나 주소를 화면에도 놓는다. */
  const withoutFrames = (html) => html.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>(<(?:a|span) class="iframe-)print"/gi, '$1still"')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');

  /** list: collection에 펼쳐 놓는 글. 제목 배너 아래에 상세 화면의 본문을, 슬라이드로 여는 글은 모든 장을 놓는다.
      exclude의 _class를 가진 장은 빼고, 실제로 쓰인 이름은 used에 모은다. notes면 문서에 발표자 노트를 펼친다. */
  const fullEntry = async (doc, anchor, { exclude = [], notes = false, used = new Set() } = {}) => {
    const entry = { ...doc, anchor, bodyClass: bodyClass(doc) };
    const content = (html) => prefixAnchors(withoutFrames(html), anchor);
    if (doc.view !== 'marp') return { ...entry, content: content(doc.html) };
    const deck = await makeDeck(doc, exclude);
    for (const shown of [deck, deck.portrait].filter(Boolean)) shown.excluded.forEach((name) => used.add(name));
    // 모두 뺀 글은 배너만 남는다.
    if (deck.skipped.size === deck.count) return { ...entry, content: '' };
    if (deck.portrait?.skipped.size === deck.portrait?.count) delete deck.portrait;
    for (const shown of [deck, deck.portrait].filter(Boolean)) shown.html = withoutFrames(shown.html);
    // 문서로 펼치는 글도 장을 함께 담아, 읽는 사람이 슬라이드로 바꿔 볼 수 있게 한다.
    const reading = readsAsDocument(doc, deck, notes);
    const body = () => (deck.skipped.size || notes ? doc.htmlWithout(deck.skipped, notes ? deck.comments : []) : doc.html);
    return { ...entry, deck, reading, ...(reading && { content: content(body()) }) };
  };

  return { articlePage, makeDeck, fullEntry };
}
