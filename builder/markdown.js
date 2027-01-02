// Markdown을 HTML로 바꾸고, 글의 제목, 요약, 목차, 검색에 쓸 글자를 뽑는다.
import { readFileSync } from 'node:fs';
import texmath from '@vscode/markdown-it-katex';
import hljs from 'highlight.js';
import katex from 'katex';
import MarkdownIt from 'markdown-it';
import { escape, escapeXml, isExternal } from './text.js';

// Font Awesome Free의 아이콘 이름(별칭 포함). 글꼴을 올릴 때 metadata/icons.yml에서 다시 만든다.
const ICONS = JSON.parse(readFileSync(new URL('./icons.json', import.meta.url), 'utf8'));

// GitHub와 같은 규칙. GitHub에서 되던 #제목 링크가 사이트에서도 된다.
const slugify = (text) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
// 언어를 적은 코드만 칠한다. 빈 값을 돌려주면 markdown-it이 글자 그대로 넣는다.
const highlight = (code, language) => (hljs.getLanguage(language) ? hljs.highlight(code, { language, ignoreIllegals: true }).value : '');
export const plain = (inline) => inline.children.map((t) => (['text', 'code_inline', 'image', 'math_inline'].includes(t.type) ? t.content : /break$/.test(t.type) ? ' ' : '')).join('').trim();

// 주석 모양의 글자가 있어도 주석이 아닌 곳(<script> 같은 요소와 태그의 속성값)은 앞의 두 묶음으로 건너뛴다.
const COMMENT = /(<(script|style|textarea)\b[\s\S]*?(?:<\/\2\s*>|$))|(<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>)|<!--(?:-?>|[\s\S]*?(?:--!?>|$))/gi;

/** HTML에서 주석을 지운다. 닫지 않은 주석은 블록 끝까지 지우고 unclosed를 부른다. */
function stripComments(html, unclosed = () => {}) {
  return html.replace(COMMENT, (match, raw, name, tag) => {
    if (raw || tag) return match;
    if (!/^<!--(-?>|[\s\S]*--!?>)$/.test(match)) unclosed();
    return '';
  });
}

/** toHtml에는 경고에 적을 파일 이름을 함께 넘긴다. */
export function createMarkdown(warnings) {
  const markdown = new MarkdownIt({ html: true, linkify: true, highlight });
  // GitHub와 같이 ```mermaid는 도표로, $…$와 $$…$$, ```math는 수식으로 보여준다.
  const fence = markdown.renderer.rules.fence;
  markdown.renderer.rules.fence = (tokens, i, ...rest) => (tokens[i].info.trim().split(/\s+/)[0] === 'mermaid'
    ? `<pre class="mermaid">${escapeXml(tokens[i].content)}</pre>\n` : fence(tokens, i, ...rest));
  let rendering;
  const renderMath = (latex, options) => {
    // 수식 안의 한글은 그대로 쓸 수 있게 둔다.
    const settings = { ...options, strict: 'ignore' };
    try {
      return katex.renderToString(latex, { ...settings, throwOnError: true });
    } catch (error) {
      warnings.push(`${rendering}: 수식을 읽을 수 없습니다: ${error.message}`);
      return katex.renderToString(latex, { ...settings, throwOnError: false });
    }
  };
  markdown.use(texmath.default, { katex: { renderToString: renderMath }, enableFencedBlocks: true });
  // 주석은 배포하는 HTML에 남기지 않는다. 토큰은 그대로라 headingDivider처럼 주석을 읽는 일에는 영향이 없다.
  for (const rule of ['html_block', 'html_inline']) {
    markdown.renderer.rules[rule] = (tokens, i) => stripComments(tokens[i].content,
      () => warnings.push(`${rendering}: 닫지 않은 주석(<!--)이 있어 블록 끝까지 지웠습니다. -->로 닫으세요`));
  }
  const toHtml = (tokens, file, options) => {
    rendering = file;
    return markdown.renderer.render(tokens, { ...markdown.options, ...options }, {});
  };
  return { parse: (body) => markdown.parse(body, {}), toHtml };
}

/** 주석뿐인 블록(메모, Marp 지시어)은 화면에 보이지 않는다. */
const isComment = (token) => token.type === 'html_block' && !token.content.replace(/<!--[\s\S]*?-->/g, '').trim();
/** 주석을 빼고 맨 앞에 있는 # 제목의 자리. 없으면 -1 */
function leadingTitle(tokens) {
  const i = tokens.findIndex((token) => !isComment(token));
  return tokens[i]?.type === 'heading_open' && tokens[i].tag === 'h1' ? i : -1;
}

/** 글 맨 위나 <!-- headingDivider: 2 --> 주석에 적은 값. 주석이 앞선다. */
const headingDivider = ({ data, body }) => {
  const written = /<!--\s*headingDivider:\s*(\d|\[[\d,\s]*\])\s*-->/.exec(body)?.[1];
  return written ? JSON.parse(written) : data.headingDivider;
};

/** 토큰마다 몇 번째 장(0부터)인지 slide에 적는다. 장은 ---나, headingDivider를 적었으면 그 단계의 제목에서 나뉜다. */
function numberSlides(tokens, divider) {
  const levels = Array.isArray(divider) ? divider : [1, 2, 3, 4, 5, 6].filter((level) => level <= divider);
  let slide = 0;
  // Marp처럼, 내용이나 ---가 한 번 나온 뒤에는 그 단계의 제목마다 나눈다. ---바로 뒤의 제목에서도 빈 장을 두고 나눈다.
  // 맨 앞의 주석(Marp 설정)과 <style>은 내용이 아니다.
  let started = false;
  for (const token of tokens) {
    if (token.level === 0 && token.type === 'hr') {
      slide += 1;
      started = true;
    } else {
      if (started && token.level === 0 && token.type === 'heading_open' && levels.includes(Number(token.tag[1]))) slide += 1;
      started ||= token.type !== 'html_block' || !!token.content.replace(/<!--[\s\S]*?-->|<(style|script)\b[\s\S]*?<\/\1>/gi, '').trim();
    }
    token.slide = slide;
  }
}

const isBackground = (token) => Boolean(token.meta?.background);

// Marp가 그림의 설명에서 읽어 가는 크기와 필터 지시어.
const IMAGE_KEYWORD = /(^|\s)(?:(?:w|h|width|height):\S*|(?:blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|opacity|saturate|sepia)(?::\S*)?)(?=\s|$)/g;

/** Marp 글의 그림 설명에는 사람이 적은 글만 남긴다. ![bg]는 설명이 아니라 배치를 정하는 말이라 비우고 표시해 둔다. */
function cleanImageText(token) {
  if (/^bg\b/.test(token.content)) {
    Object.assign(token, { content: '', children: [], meta: { background: true } });
    return;
  }
  const clean = (text) => text.replace(IMAGE_KEYWORD, '$1').replace(/\s+/g, ' ');
  token.content = clean(token.content).trim();
  for (const child of token.children) if (child.type === 'text') child.content = clean(child.content);
  if (!token.content) token.children = [];
  else {
    token.children[0].content = token.children[0].content.trimStart();
    token.children.at(-1).content = token.children.at(-1).content.trimEnd();
  }
}

/** 장 구분선을 빼고, 슬라이드에만 뜻이 있는 것을 정리한다. <style>은 사이트 전체에 번지고, ![bg]의 설명은 배치를 정하는 말이다.
    첫 장의 ![bg]는 표지의 배경이라 뺀다. 장이 하나뿐이면 second가 없다. */
function toReading(tokens, second) {
  const cover = new Set(second ? tokens.slice(0, tokens.indexOf(second)) : tokens);
  const emptied = new Set();
  tokens.forEach((token, i) => {
    if (!cover.has(token) || !token.children?.some(isBackground)) return;
    token.children = token.children.filter((child) => !isBackground(child));
    if (token.children.every((child) => /break$/.test(child.type) || (child.type === 'text' && !child.content.trim()))) {
      [tokens[i - 1], token, tokens[i + 1]].forEach((part) => emptied.add(part));
    }
  });
  const body = tokens.filter((token) => !(token.type === 'hr' && token.level === 0) && !emptied.has(token));
  for (const token of body) {
    if (token.type === 'html_block') token.content = token.content.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '');
  }
  return body;
}

/** 문서마다 링크를 바꾼 HTML과 목록에 쓸 정보를 더한다. */
export function renderDocuments(documents, pages, { parse, toHtml }, { resolveLink, resolveHtml, useFile }, warnings) {
  // 한 화면에 함께 놓이는 문서는 제목의 id가 겹치지 않게 번호를 나눠 쓴다.
  const anchors = new Map();
  const addAnchors = (tokens, doc) => {
    const screen = doc.inline ? doc.url.split('#')[0] : doc.partOf ?? doc.id;
    if (!anchors.has(screen)) {
      const sections = doc.inline ? pages.find((page) => page.url === screen).sections.map((section) => section.id) : [];
      anchors.set(screen, new Set(['page-top', 'wrapper', 'contact', ...sections]));
    }
    const used = anchors.get(screen);
    tokens.forEach((token, i) => {
      if (token.type !== 'heading_open') return;
      const slug = slugify(plain(tokens[i + 1]));
      if (!slug) return;
      let id = slug;
      for (let n = 1; used.has(id); n += 1) id = `${slug}-${n}`;
      used.add(id);
      token.attrSet('id', id);
    });
  };
  // 본문에서 가장 큰 제목 두 단계로 만든다. 인용이나 목록 안의 제목은 넣지 않고, 제목이 하나뿐이면 만들지 않는다.
  const tableOfContents = (tokens) => {
    const headings = tokens.flatMap((token, i) => (token.type === 'heading_open' && token.level === 0 && token.attrGet('id')
      ? [{ level: Number(token.tag[1]), id: escape(token.attrGet('id')), title: escape(plain(tokens[i + 1])) }] : []));
    const top = Math.min(...headings.map((heading) => heading.level));
    const items = headings.filter((heading) => heading.level <= top + 1).map((heading) => ({ ...heading, sub: heading.level > top }));
    return items.length > 1 ? items : null;
  };
  /** 제목 줄의 버튼. social은 buttons의 옛 이름으로, 브랜드 아이콘만 쓰고 주소를 적은 그대로 둔다. */
  const buttons = (doc) => {
    const { buttons: list, social, file } = doc.beside;
    if (!list) {
      return [social ?? []].flat().map(({ title, info, url }) => ({ label: escape(info), url: escape(url), icon: escape(`fa-brands fa-${title}`) }));
    }
    return toButtons(list, { id: doc.id, file });
  };
  /** id의 폴더를 기준으로 주소를 잇고, file의 폴더를 기준으로 아이콘 그림을 찾는다. */
  const toButtons = (list, { id, file }) => list.map(({ label, url, icon }) => ({ label: escape(label),
    url: escape(resolveLink(url, { id, file })), external: isExternal(url), ...buttonIcon(icon, file) }));
  const buttonIcon = (icon, file) => {
    const fallback = { icon: 'fa-solid fa-up-right-from-square' };
    if (icon === undefined) return fallback;
    const name = String(icon).trim();
    if (/\.[a-z\d]+$/i.test(name)) {
      const image = isExternal(name) ? name : useFile(name, file);
      return image ? { image: escape(image) } : fallback;
    }
    const style = Object.keys(ICONS).find((key) => ICONS[key].includes(name));
    if (style) return { icon: `fa-${style} fa-${name}` };
    warnings.push(`${file}: "${name}" 아이콘이 없어 기본 아이콘을 썼습니다. Font Awesome Free의 이름이나 그림 파일을 적으세요`);
    return fallback;
  };
  for (const page of pages) {
    for (const section of page.sections) {
      if (section.buttons) section.buttons = toButtons(section.buttons, { id: page.file, file: page.file });
    }
  }
  for (const doc of documents) {
    const tokens = parse(doc.body);
    const visit = (list) => list.forEach((token) => {
      for (const name of ['src', 'href']) {
        if (token.attrGet?.(name)) token.attrSet(name, resolveLink(token.attrGet(name), doc));
      }
      if (token.type === 'html_block' || token.type === 'html_inline') token.content = resolveHtml(token.content, doc);
      if (token.children) visit(token.children);
      // 요약과 검색에도 지시어가 들어가지 않게 여기서 정리한다.
      if (token.type === 'image' && doc.view === 'marp') cleanImageText(token);
    });
    visit(tokens);
    // 화면에 가까워질 때 그림을 불러온다.
    tokens.flatMap((token) => token.children ?? []).filter((token) => token.type === 'image').forEach((token) => token.attrSet('loading', 'lazy'));
    addAnchors(tokens, doc);
    // 제목 줄을 떼어내기 전에 둘째 장의 자리를 찾아 둔다.
    if (doc.view === 'marp') numberSlides(tokens, headingDivider(doc));
    const second = doc.view === 'marp' ? tokens.find((token) => token.slide === 1) : undefined;
    let heading;
    const first = leadingTitle(tokens);
    if (first >= 0) heading = plain(tokens.splice(first, 3)[1]);
    const paragraph = tokens.findIndex((t, i) => t.type === 'paragraph_open' && plain(tokens[i + 1]));
    const image = tokens.flatMap((t) => t.children ?? []).find((t) => t.type === 'image');
    const title = String(doc.data.title ?? (heading || doc.name));
    doc.title = escape(title);
    doc.excerpt = paragraph < 0 ? '' : plain(tokens[paragraph + 1]);
    doc.summary = escape(doc.beside.summary ?? doc.excerpt.slice(0, 120));
    const thumbnail = doc.beside.thumbnail && String(doc.beside.thumbnail);
    doc.thumbnail = escape(thumbnail ? resolveLink(thumbnail, { id: doc.id, file: doc.beside.file }) : image?.attrGet('src') ?? '');
    const banner = doc.beside.banner && String(doc.beside.banner);
    doc.banner = banner ? `--banner-image:url(&quot;${escape(resolveLink(banner, { id: doc.id, file: doc.beside.file }))}&quot;)` : '';
    doc.bannerKind = banner ? 'image' : 'plain';
    doc.buttons = buttons(doc);
    // Marp 문서의 html은 문서로 읽을 때의 본문이다. 글 제목으로 시작하면 위의 제목과 겹치므로 뺀다.
    const reading = doc.view === 'marp' ? toReading(tokens, second) : null;
    const repeated = reading ? leadingTitle(reading) : -1;
    if (repeated >= 0 && plain(reading[repeated + 1]) === title) tokens.splice(tokens.indexOf(reading.splice(repeated, 3)[0]), 3);
    doc.toc = tableOfContents(tokens);
    // Marp처럼 줄바꿈을 지킨다.
    doc.html = reading ? toHtml(reading, doc.file, { breaks: true }) : toHtml(tokens, doc.file);
    // 모아 펼치는 화면의 본문. 뺄 장은 빼고, comments(장마다의 발표자 노트)를 주면 그 장의 끝에 펼친다.
    if (reading) {
      doc.htmlWithout = (skipped, comments = []) => {
        const note = (text) => {
          const parsed = parse(text);
          visit(parsed);
          return toHtml(parsed, doc.file, { breaks: true });
        };
        const count = Math.max(comments.length, ...reading.map((token) => token.slide + 1));
        return Array.from({ length: count }, (_, slide) => {
          if (skipped.has(slide)) return '';
          const body = toHtml(reading.filter((token) => token.slide === slide), doc.file, { breaks: true });
          return comments[slide]?.length ? `${body}<div class="note">\n${comments[slide].map(note).join('')}</div>\n` : body;
        }).join('');
      };
    }
    Object.assign(doc, { tokens });
  }
}

/** 본문 검색에 쓰는, 태그와 서식을 뺀 글자. */
export const searchText = (doc) => doc.tokens.map((token) => {
  // Marp의 ![bg]는 배경을 정하는 표시라서 뺀다.
  if (token.type === 'inline') return plain(token);
  if (['fence', 'code_block', 'math_block'].includes(token.type)) return token.content;
  if (token.type === 'html_block') return stripComments(token.content).replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]*>/gi, ' ');
  return '';
}).join(' ').replace(/\s+/g, ' ').trim().normalize('NFC');
