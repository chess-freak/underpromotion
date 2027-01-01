// Marp 엔진으로 슬라이드를 그린다. 사이트의 CSS와 섞이지 않게 템플릿이 결과를 shadow DOM 안에 넣는다.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Marp } from '@marp-team/marp-core';

/** <!-- fit --> 제목과 긴 코드의 크기를 맞추는 Marp의 스크립트. 기본으로 끼워 넣는 것은 shadow DOM 안에서 제 위치를 찾지 못해 따로 부른다. */
export function browserScript() {
  const file = createRequire(import.meta.url).resolve('@marp-team/marp-core/browser').replace(/browser\.js$/, 'lib/browser.cjs.js');
  return `window.marpBrowser = (() => { const exports = {};\n${readFileSync(file, 'utf8')}\nreturn exports.browser; })();\n`;
}

/** 인쇄할 때는 넘겨 둔 장도 모두 보이고, 장마다 새 쪽을 쓰는 Marp의 규칙 대신 이어서 놓는다. */
const printCss = (slide, section, display) => `@media print {
  ${slide} { break-inside: avoid; margin-bottom: 12px; }
  ${slide}[hidden] { display: ${display} !important; }
  ${section} { break-before: auto; page-break-before: auto; }
  /* 인쇄 창의 「배경 그래픽」을 켜지 않아도 장의 배경이 찍힌다 */
  ${slide} { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  ${section} iframe { display: none; }
  ${section} .iframe-print { display: block; text-align: center; }
  ${section} .iframe-print img { max-width: 100%; max-height: 560px; object-fit: contain; }
  /* 펼쳐 놓은 장은 경계가 보이게 테두리를 긋고, 세로로 긴 장은 제목과 같은 쪽에 들어가게 줄인다 */
  :host(:not([data-page])) ${slide}[data-marpit-svg] { box-sizing: border-box; width: min(100%, 85vh * var(--ratio)); height: auto; margin-inline: auto; border: 1px solid #d0d0d0; }
  /* 상세 화면은 한 장을 한 쪽에 놓는다 */
  :host([data-page]) ${slide}[data-marpit-svg] { width: 100vw; height: 100vh; margin: 0; }
  :host([data-page]) ${slide}[data-marpit-svg] ~ svg[data-marpit-svg] { break-before: page; }
}`;

/** configure.yaml에 등록한 테마 CSS를 더한 엔진으로 그리고, 장의 가로세로 비율을 함께 돌려준다. */
function render(source, { themes = [], declared = {}, warn = () => {}, exclude = [] }) {
  const marp = new Marp({ html: true, script: false });
  const custom = themes.map(({ file, css }) => {
    try {
      return marp.themeSet.add(css).name;
    } catch (error) {
      throw new Error(`${file}: Marp 테마를 읽을 수 없습니다: ${error.message}`);
    }
  });
  // 세로 문서는 글에 size: a4만 적으면 된다. 테마가 정한 a4가 있으면 그것을 쓴다.
  const addSize = (entry, missing = () => true) => {
    for (const { name, css } of [...marp.themeSet.themes()]) {
      if (missing(name)) marp.themeSet.add(`${css}\n/* @size ${entry} */`);
    }
    marp.themeSet.default = marp.themeSet.get('default');
  };
  const hasSize = (name, size) => (marp.themeSet.getThemeMeta(name, 'size') ?? []).some((entry) => entry.split(/\s+/)[0] === size);
  addSize('a4 794px 1123px', (name) => !hasSize(name, 'a4'));
  const result = marp.render(source, { htmlAsArray: true });
  // Marp는 모르는 이름을 말없이 기본값으로 그린다. 모르는 theme은 지시어에도 남지 않아 글 맨 위의 값을 본다.
  const { theme = declared.theme, size = declared.size } = marp.lastGlobalDirectives ?? {};
  const known = theme === undefined || marp.themeSet.has(theme);
  if (!known) warn(`theme "${theme}"이(가) 없어 기본 테마로 그렸습니다. configure.yaml의 marp_themes를 확인하세요`);
  const used = known && theme !== undefined ? theme : 'default';
  if (size !== undefined && !hasSize(used, String(size))) {
    warn(`size "${size}"은(는) ${used} 테마에 없어 기본 크기로 그렸습니다`);
  }
  const [, width, height] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(result.html[0]);
  // shadow DOM 안에 적은 @font-face는 브라우저가 쓰지 않아 밖에도 적는다.
  const fonts = custom.includes(theme) ? result.css.match(/@font-face\s*\{[^}]*\}/g)?.join('\n') ?? '' : '';
  return { ...result, ...without(result.html, exclude), themed: theme !== undefined, fonts, width, height, ratio: Number((width / height).toFixed(4)) };
}

/** _class가 exclude에 있는 장을 뺀다. 뺀 장의 자리(skipped)와 실제로 쓰인 이름(excluded)도 돌려준다. 쪽 번호는 남은 장에 다시 매긴다. */
function without(slides, exclude) {
  const skipped = new Set();
  const excluded = new Set();
  const kept = slides.filter((slide, i) => {
    const names = exclude.length ? /<section\b[^>]*?\sclass="([^"]*)"/.exec(slide)?.[1].split(/\s+/) ?? [] : [];
    const found = names.filter((name) => exclude.includes(name));
    found.forEach((name) => excluded.add(name));
    if (found.length) skipped.add(i);
    return !found.length;
  });
  let page = 0;
  const total = kept.filter((slide) => slide.includes(' data-marpit-pagination="')).length;
  const numbered = skipped.size ? kept.map((slide) => slide
    .replace(/ data-marpit-pagination="\d+"/, () => ` data-marpit-pagination="${page += 1}"`)
    .replace(/ data-marpit-pagination-total="\d+"/, ` data-marpit-pagination-total="${total}"`)) : kept;
  return { html: `<div class="marpit">${numbered.join('')}</div>`, count: slides.length, skipped, excluded };
}

/** theme을 고르지 않은 장은 사이트의 밝고 어두운 색을 따른다. 고른 테마와 class: invert는 그대로 둔다. */
const followSite = (section, themed) => (themed ? '' : `${section}:not(.invert) { color-scheme: inherit; }`);

/** marp: 장을 통째로 확대, 축소한다. */
export function renderMarp(source, settings = {}) {
  const { html, css, fonts, width, height, ratio, themed, count, skipped, excluded } = render(source, settings);
  return { html, count, skipped, excluded, fonts, width, height, ratio, css: `${css}
${followSite('div.marpit > svg > foreignObject > section', themed)}
svg[data-marpit-svg] { display: block; width: 100%; height: auto; }
[hidden] { display: none !important; }
.iframe-print { display: none; }
.iframe-still { display: block; text-align: center; }
.iframe-still img { max-width: 100%; max-height: 560px; object-fit: contain; }
@media screen {
  :host([data-scroll]) div.marpit > svg { scroll-margin-top: 76px; }
  :host([data-scroll]) div.marpit > svg + svg { margin-top: 12px; }
  :host([data-cover]) { cursor: pointer; }
  /* 가려 둔 장도 자리를 두어야 코드 블록이 크기를 재서, 인쇄할 때 내용이 빠지지 않는다 */
  div.marpit { position: relative; overflow: hidden; }
  :host([data-cover]) div.marpit > svg ~ svg,
  div.marpit > svg[data-marpit-svg][hidden] { display: block !important; position: absolute; top: 0; left: 0; visibility: hidden; opacity: 0; /* WebKit은 배경 장에 visibility를 물려주지 않는다 */ }
}
${printCss('div.marpit > svg', 'div.marpit > svg > foreignObject > section', 'block')}
div.marpit > svg[data-marpit-svg] { @media print { width: 100%; height: auto; } }` };
}
