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
    if (doc.beside.portrait) deck.portrait = await makeDeck(byId.get(doc.beside.portrait));
    return deck;
  };
  /** view: slide. Markdown 문서를 적은 순서대로 잇는다. */
  const makeSlides = async (main) => {
    const { orientation, renderSlides, slideSizes } = await loadMarp();
    const documents = main.beside.sources.map((source) => byId.get(source));
    const texts = documents.map((doc) => readText(path.join(root, doc.file)));
    const layouts = documents.map((doc, i) => main.beside.layouts[i] ?? orientation(texts[i], { themes, declared: doc.data }));
    const sizes = slideSizes(layouts.includes('tall'));
    const parts = documents.map((doc, i) => {
      const layout = layouts[i];
      const warn = (message) => warnings.push(`${doc.file}: ${message}`);
      try {
        return { layout, ...fixLinks(renderSlides(texts[i], { themes, warn, declared: doc.data, layout, sizes }), doc) };
      } catch (error) {
        throw new Error(`${main.beside.file}: ${doc.file}: ${error.message}`);
      }
    });
    // 장 번호는 소스마다 다시 시작하지 않고 이어서 매긴다.
    const total = parts.reduce((sum, part) => sum + part.count, 0);
    let before = 0;
    for (const part of parts) {
      const offset = before;
      part.html = part.html.replace(/data-marpit-pagination="(\d+)"/g, (_, n) => `data-marpit-pagination="${offset + Number(n)}"`)
        .replace(/data-marpit-pagination-total="\d+"/g, `data-marpit-pagination-total="${total}"`);
      before += part.count;
    }
    return parts;
  };
  const articlePage = async (doc) => {
    const page = { ...doc, social: doc.beside.social, content: doc.html, layout: doc.listType === 'portfolio' ? 'portfolio' : 'blog' };
    if (doc.view === 'slide') return { ...page, parts: await makeSlides(doc), layout: 'slide' };
    return doc.view.startsWith('marp') ? { ...page, deck: await makeDeck(doc), layout: 'marp' } : page;
  };

  return { articlePage, makeDeck };
}
