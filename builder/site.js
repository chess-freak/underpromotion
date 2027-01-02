// 문서의 주소를 정하고, 템플릿이 쓰는 사이트 정보와 메뉴를 만든다.
import path from 'node:path';
import { articlePath } from './content.js';
import { encodePath, escape } from './text.js';

/** 문서마다 주소(url), 파일(output), 돌아갈 목록(list_url)을 정한다. */
export function assignUrls(documents, pages) {
  const home = pages.find((page) => page.url === '/');
  for (const doc of documents) {
    const lists = (page, full) => page.sections.some((s) => s.type !== 'about' && (s.list === 'collection') === full && s.matched?.includes(doc));
    const others = pages.filter((page) => page !== home);
    doc.list_url = (others.find((page) => lists(page, false)) ?? others.find((page) => lists(page, true)) ?? home).url;
    if (doc.beside.link) {
      const slug = doc.beside.link.replace(/^\/+|\/+$/g, '');
      doc.output = `${slug}/index.html`;
      doc.url = `/${encodePath(slug)}/`;
    } else {
      doc.output = articlePath(doc.id).replace(/\.md$/i, '.html');
      doc.url = `/${encodePath(doc.output)}`;
    }
    if (doc.listType === 'about' && !doc.beside.view && !doc.beside.link) inline(doc, pages);
    if (doc.inline && doc.beside.notes !== undefined) {
      throw new Error(`${doc.beside.file}: 소개 구역에 본문이 나오는 글은 상세 페이지가 없어 notes를 쓸 수 없습니다. notes를 지우거나 link를 적으세요`);
    }
  }
  const byId = new Map(documents.map((doc) => [doc.id, doc]));
  for (const doc of documents) if (doc.partOf) doc.url = byId.get(doc.partOf).url;
  return byId;
}

/** 소개는 구역 안에 본문이 모두 나오므로 yaml에서 정하지 않으면 따로 페이지를 만들지 않는다. */
function inline(doc, pages) {
  for (const page of pages) {
    const section = page.sections.find((s) => s.type === 'about' && s.documents.includes(doc));
    if (!section) continue;
    doc.inline = true;
    doc.url = `${page.url}#${section.id}`;
    return;
  }
}

/** 같은 목록의 글끼리 날짜순으로 잇는다. posts는 새 글이 앞이다. */
export function linkNeighbors(posts) {
  for (const list of Map.groupBy(posts, (doc) => doc.list_url).values()) {
    const link = (doc) => doc && { title: doc.title, url: doc.url };
    list.forEach((doc, i) => Object.assign(doc, { previous: link(list[i + 1]), next: link(list[i - 1]) }));
  }
}

const menuItems = (pages) => pages.filter((page) => page.url !== '/' && page.nav !== false)
  .map((page) => ({ name: escape(page.title ?? page.name), link: page.url }));

export function siteInfo(config, { root, url, base, pages, icon, image }) {
  return {
    title: escape(config.title ?? path.basename(root)), url: url || null, baseurl: base, time: new Date(),
    lang: escape(config.lang ?? 'ko'),
    description: escape(config.description), keywords: escape([config.keywords ?? []].flat().join(', ')),
    meta_author: escape(config.author), email: escape(config.email),
    footer: { copyright: escape(config.copyright ?? config.author ?? config.title ?? '') },
    image: escape(image), icon, custom_css: Boolean(config.css), dark: config.dark !== false,
    data: { navigation: [{ name: '홈', link: '/' }, ...menuItems(pages), { name: '검색', link: '/search/' }] },
  };
}

/** 첫 화면의 메뉴는 구역으로 이동하고, 구역의 「더보기」로 갈 수 없는 페이지만 덧붙인다. */
export function homeNavigation(pages, { email }) {
  const home = pages.find((page) => page.url === '/');
  return [
    // intro의 title은 크게 보이는 이름이라서, menu를 적었을 때만 그 이름으로 메뉴에 넣는다.
    ...home.sections.map((s) => ({ s, name: s.type === 'intro' ? s.menu : s.nav !== false && s.title }))
      .filter(({ name }) => name).map(({ s, name }) => ({ name: escape(String(name)), link: `#${s.id}` })),
    ...menuItems(pages).filter((item) => !home.sections.some((s) => s.more === item.link)),
    ...(home.contact && email ? [{ name: '연락', link: '#contact' }] : []),
  ];
}
