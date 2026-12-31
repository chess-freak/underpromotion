// 글 옆 yaml의 view에 따라 글의 상세 화면에 넣을 내용을 만든다.
import path from 'node:path';
import { plain } from './markdown.js';
import { escape, isExternal, readText } from './text.js';

export function createViews({ root, byId, themes, toHtml, links: { resolveLink, resolveHtml }, output, warnings }) {
  /** 엔진이 커서 슬라이드가 있을 때만 불러온다. */
  const loadMarp = async () => {
    const marp = await import('./marp.js');
    if (!output.has('js/marp.js')) output.write('js/marp.js', marp.browserScript());
    return marp;
  };
  /** ---마다 나눈 카드. 화면 제목에 쓰지 않은 첫 제목은 첫 카드의 제목이 된다. */
  const makeCards = (doc, title) => {
    const cards = [doc.heading && escape(doc.heading) !== title ? [...doc.headingTokens] : []];
    for (const token of doc.tokens) {
      if (token.type === 'hr' && token.level === 0) cards.push([]);
      else cards.at(-1).push(token);
    }
    return cards.filter((card) => card.length).map((card) => {
      const [open, inline] = card[0].type === 'heading_open' ? card.splice(0, 3) : [];
      return { id: escape(open?.attrGet('id')), title: inline ? escape(plain(inline)) : '', html: toHtml(card, doc.file) };
    });
  };
  /** 슬라이드가 가리키는 그림과 파일을 사이트의 경로로 바꾼다. */
  const fixLinks = (deck, doc) => {
    deck.html = resolveHtml(deck.html, doc).replace(/url\(&quot;(.*?)&quot;\)/g, (_, link) => `url(&quot;${resolveLink(link, doc)}&quot;)`);
    return deck;
  };
  const makeDeck = async (doc, view) => {
    const { renderMarp, renderReactive } = await loadMarp();
    const source = readText(path.join(root, doc.file));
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
    const { renderSlides, slideSizes } = await loadMarp();
    const from = { id: main.id, file: main.beside.file };
    const sizes = slideSizes(main.beside.layouts.includes('tall'));
    const parts = main.beside.sources.map((source, i) => {
      const layout = main.beside.layouts[i];
      const doc = byId.get(source);
      if (doc) {
        const warn = (message) => warnings.push(`${doc.file}: ${message}`);
        const text = readText(path.join(root, doc.file));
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
  /** list: split의 화면 쪽. 옆 yaml에 preview가 없으면 썸네일을 쓴다. */
  const makePreview = (doc) => {
    if (doc.beside.preview) return makeMedia(String(doc.beside.preview), { id: doc.id, file: doc.beside.file }, doc.title);
    return doc.thumbnail ? `<img src="${doc.thumbnail}" alt="${doc.title}">` : '';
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

  return { articlePage, makePreview };
}
