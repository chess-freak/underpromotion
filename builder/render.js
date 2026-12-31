// theme/의 Liquid 템플릿으로 화면을 그린다.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import { splitFrontMatter } from './content.js';
import { isExternal, readText } from './text.js';

export const THEME = fileURLToPath(new URL('./theme', import.meta.url));

/** <title>, 설명, canonical, Open Graph 태그를 만든다. */
function seoTags(page, site) {
  const { title, url, baseurl: base } = site;
  const full = page.title && page.url !== '/' ? `${page.title} | ${title}` : title;
  const description = page.summary || site.description;
  const picture = page.thumbnail || site.image;
  const image = picture && !isExternal(picture) ? url && url + picture : picture;
  // 도메인을 모르면(--url 없이 만들면) canonical과 og:url은 넣지 않는다.
  const address = url && url + base + page.url.replace(/index\.html$/, '');
  const meta = { 'og:title': page.title || title, 'og:site_name': title, 'og:type': page.date ? 'article' : 'website',
    'og:description': description, 'og:url': address, 'og:image': image };
  return [
    `<title>${full}</title>`,
    description && `<meta name="description" content="${description}">`,
    address && `<link rel="canonical" href="${address}">`,
    ...Object.entries(meta).filter(([, v]) => v).map(([k, v]) => `<meta property="${k}" content="${v}">`),
  ].filter(Boolean).join('\n  ');
}

export function createRenderer(site) {
  const engine = new Liquid({
    root: THEME, partials: path.join(THEME, 'includes'),
    jekyllInclude: true, dynamicPartials: false, cache: true, timezoneOffset: 0,
  });
  engine.registerFilter('relative_url', (value) => site.baseurl + (String(value ?? '').startsWith('/') ? value : `/${value ?? ''}`));
  // 본문은 이미 HTML로 바꾼 뒤 템플릿에 넘긴다.
  engine.registerFilter('markdownify', (value) => value ?? '');
  engine.registerTag('seo', {
    parse() {},
    render: (context) => seoTags(context.getSync(['page']), site),
  });
  const template = (file) => splitFrontMatter(readText(path.join(THEME, file)), file);
  const render = async (file, page, content = '') => {
    const { data, body } = template(file);
    const html = await engine.parseAndRender(body, { site, page: { ...page, content: page.content ?? content }, content });
    return data.layout ? render(`layouts/${data.layout}.html`, page, html) : html;
  };
  return render;
}
