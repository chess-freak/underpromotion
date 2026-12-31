// 검색 색인, sitemap, RSS 피드.
import { searchText } from './markdown.js';
import { escapeXml } from './text.js';

export function writeSearchIndex({ write }, { articles, documents, base }) {
  write('search/search.json', JSON.stringify(articles.map((doc) => ({
    title: doc.title, url: base + doc.url, tags: doc.tags, thumbnail: doc.thumbnail || null, summary: doc.summary,
    // slide에 함께 놓인 글은 따로 열리지 않으므로 이 글의 본문으로 찾는다.
    body: [doc, ...documents.filter((other) => other.partOf === doc.id && other.id !== doc.beside.portrait)].map(searchText).join(' '),
  }))));
}

export function writeFeeds({ write }, { pages, articles, posts, site }) {
  const { url, baseurl: base, title } = site;
  const absolute = (link) => url + base + link;
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    [...pages, ...articles].map((d) => d.url).map((l) => `<url><loc>${absolute(l)}</loc></url>`).join('\n')}\n</urlset>\n`);
  const time = (doc) => `${doc?.date || site.time.toISOString().slice(0, 10)}T00:00:00Z`;
  write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<title type="html">${escapeXml(title)}</title><id>${absolute('/')}</id><link href="${absolute('/')}"/><link rel="self" href="${absolute('/feed.xml')}"/><updated>${time(posts[0])}</updated><author><name>${site.meta_author || title}</name></author>\n${
    posts.slice(0, 20).map((d) => `<entry><title type="html">${escapeXml(d.title)}</title><id>${absolute(d.url)}</id><link href="${absolute(d.url)}"/><updated>${time(d)}</updated><summary type="html">${escapeXml(d.summary)}</summary></entry>`).join('\n')}\n</feed>\n`);
}
