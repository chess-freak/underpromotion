// 문서와 CSS가 가리키는 주소를 사이트의 경로로 바꾸고, 사이트에 넣을 파일을 모은다.
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { decodeLink, encodePath, escape, isExternal, readText } from './text.js';

export function createLinks({ root, base, documents, pages, byId, warnings }) {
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
      // 본문이 구역 안에 있는 문서는 #제목이 구역의 위치를 대신한다.
      if (linked) return base + (!linked.inline ? linked.url + suffix : suffix.startsWith('#') ? linked.url.split('#')[0] + suffix : linked.url);
      warnings.push(`${doc.file}: ${href} 문서가 사이트에 없습니다`);
      return href;
    }
    const trim = (link) => decodeLink(link).replace(/\/$/, '');
    const page = target.startsWith('/') && [...pages, ...documents.filter((d) => !d.inline)].find((p) => trim(p.url) === trim(target));
    if (page) return base + page.url + suffix;
    if (target.endsWith('/')) return href;
    const asset = useAsset(target, doc.file);
    return asset ? base + asset + suffix : href;
  };
  /** 인쇄와 PDF에는 iframe이 나오지 않아, 그 자리에 대신 보일 것을 뒤에 붙인다. data-poster를 적으면 그 그림, 아니면 이름과 주소다. */
  const printStandIn = (tag) => tag.replace(/<iframe\b([^>]*)>[\s\S]*?<\/iframe>/gi, (iframe, attributes) => {
    const read = (name) => new RegExp(`(?:^|\\s)${name}=(["'])(.*?)\\1`, 'i').exec(attributes)?.[2] ?? '';
    const [src, poster] = [read('src'), read('data-poster')];
    const title = read('title').replace(/"/g, '&quot;');
    // 사이트 안의 주소는 빌드할 때 만든 PDF에서 열 수 없어 링크로 만들지 않는다.
    const link = /^https?:\/\//i.test(src) ? src : '';
    const content = poster ? `<img src="${poster}" alt="${title}">` : [title, link && escape(link)].filter(Boolean).join(' · ');
    if (!content) return iframe;
    return `${iframe}${link ? `<a class="iframe-print" href="${link}">${content}</a>` : `<span class="iframe-print">${content}</span>`}`;
  });
  const resolveHtml = (html, doc) => printStandIn(html.replace(/(\s(?:src|href|poster|data-poster)=)(["'])(.*?)\2/gi,
    (_, name, quote, value) => `${name}${quote}${resolveLink(value, doc)}${quote}`));

  /** configure.yaml에 적은 CSS 파일을 읽고, 가리킨 그림과 글꼴을 사이트의 경로로 바꾼다. */
  const readCss = (value, key) => {
    const file = path.relative(root, path.resolve(root, value)).split(path.sep).join('/');
    if (file.startsWith('../') || path.isAbsolute(file)) throw new Error(`configure.yaml: ${key}는 문서 폴더 안의 파일이어야 합니다: ${value}`);
    if (!existsSync(path.join(root, file)) || !statSync(path.join(root, file)).isFile()) throw new Error(`configure.yaml: ${key} 파일이 없습니다: ${value}`);
    const source = readText(path.join(root, file));
    // 테마의 @import "default"는 Marp가 처리하므로, 테마에서는 .css 파일만 본다.
    const local = key === 'css' ? /@import\s+(?:url\(\s*)?["']?(?!["'\s]|url\(|https?:|\/\/)/i
      : /@import\s+(?:url\(\s*)?["']?(?!https?:|\/\/)[^"';)\s]+\.css/i;
    if (local.test(source.replace(/\/\*[\s\S]*?\*\//g, ''))) warnings.push(`${file}: 다른 CSS 파일은 @import로 불러올 수 없습니다. 한 파일에 적으세요`);
    // 주석은 그대로 둔다. Marp 테마의 @theme와 @size는 주석에 적는다.
    const css = source.replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/gi, (match, double, single, bare) => {
      const link = double ?? single ?? bare;
      return !link || isExternal(link) ? match : `url("${resolveLink(link, { id: file, file })}")`;
    });
    return { file, css };
  };

  /** 사이트에 넣는 파일의 주소. 파일이 없으면 null */
  const useFile = (reference, from) => {
    const asset = useAsset(reference, from);
    return asset && base + asset;
  };

  return { assets, useAsset, useFile, resolveLink, resolveHtml, readCss };
}
