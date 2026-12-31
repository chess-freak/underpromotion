// Marp 엔진으로 슬라이드를 그린다. 사이트의 CSS와 섞이지 않게 템플릿이 결과를 shadow DOM 안에 넣는다.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Marp } from '@marp-team/marp-core';

/** <!-- fit --> 제목과 긴 코드의 크기를 맞추는 Marp의 스크립트. 기본으로 끼워 넣는 것은 shadow DOM 안에서 제 위치를 찾지 못해 따로 부른다. */
export function browserScript() {
  const file = createRequire(import.meta.url).resolve('@marp-team/marp-core/browser').replace(/browser\.js$/, 'lib/browser.cjs.js');
  return `window.marpBrowser = (() => { const exports = {};\n${readFileSync(file, 'utf8')}\nreturn exports.browser; })();\n`;
}

/**
 * view: slide의 layout마다 장의 기본 크기. tall은 A4 세로다. tall이 섞인 글의 wide는 A4 가로라서,
 * 세로 두 장을 놓은 화면과 가로 한 장의 크기가 같다.
 */
export const slideSizes = (mixed) => ({ wide: mixed ? [1123, 794] : [1280, 720], tall: [794, 1123] });

/** 인쇄할 때는 넘겨 둔 장도 모두 보이고, 장마다 새 쪽을 쓰는 Marp의 규칙 대신 이어서 놓는다. */
const printCss = (slide, section, display) => `@media print {
  ${slide} { break-inside: avoid; margin-bottom: 12px; }
  ${slide}[hidden] { display: ${display} !important; }
  ${section} { break-before: auto; page-break-before: auto; }
}`;

/** configure.yaml에 등록한 테마 CSS를 더한 엔진으로 그리고, 장의 가로세로 비율을 함께 돌려준다. */
function render(source, { themes = [], declared = {}, warn = () => {}, layout, sizes }, options) {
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
  let result = marp.render(source, options);
  // Marp는 모르는 이름을 말없이 기본값으로 그린다. 모르는 theme은 지시어에도 남지 않아 글 맨 위의 값을 본다.
  const { theme = declared.theme, size = declared.size } = marp.lastGlobalDirectives ?? {};
  const known = theme === undefined || marp.themeSet.has(theme);
  if (!known) warn(`theme "${theme}"이(가) 없어 기본 테마로 그렸습니다. configure.yaml의 marp_themes를 확인하세요`);
  const used = known && theme !== undefined ? theme : 'default';
  if (size !== undefined && !hasSize(used, String(size))) {
    warn(`size "${size}"은(는) ${used} 테마에 없어 기본 크기로 그렸습니다`);
  }
  const measure = () => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec([result.html].flat()[0]).slice(1).map(Number);
  let [width, height] = measure();
  const fits = () => layout === undefined || (layout === 'tall') === (height > width);
  // size를 적지 않은 글은 layout의 크기를 모든 테마에 더해 다시 그린다. theme을 고른 글은 방향이 맞으면 테마의 크기를 둔다.
  const differs = () => layout !== undefined && theme === undefined && (width !== sizes[layout][0] || height !== sizes[layout][1]);
  if (size === undefined && (!fits() || differs())) {
    const [w, h] = sizes[layout];
    addSize(`up-${layout} ${w}px ${h}px`);
    result = marp.render(`${source}\n\n<!-- size: up-${layout} -->\n`, options);
    [width, height] = measure();
  }
  if (!fits()) throw new Error(`layout: ${layout}인데 장의 크기가 ${width}×${height}입니다. 글의 size를 지우거나 layout을 ${layout === 'tall' ? 'wide' : 'tall'}로 바꾸세요`);
  // shadow DOM 안에 적은 @font-face는 브라우저가 쓰지 않아 밖에도 적는다.
  const fonts = custom.includes(theme) ? result.css.match(/@font-face\s*\{[^}]*\}/g)?.join('\n') ?? '' : '';
  return { ...result, themed: theme !== undefined, width, height, fonts, ratio: Number((width / height).toFixed(4)) };
}

/** view: slide에서 layout을 적지 않은 문서의 방향. 글의 size나 테마가 정한 크기를 본다. */
export function orientation(source, { themes, declared }) {
  const { width, height } = render(source, { themes, declared }, { htmlAsArray: true });
  return height > width ? 'tall' : 'wide';
}

/**
 * view: slide의 Markdown. 장을 원래 크기 비율대로 확대, 축소하고, theme을 고르지 않은 장은 사이트의 밝고 어두운 색을 따른다.
 * size를 적지 않은 문서의 크기는 layout이 정한다.
 */
export function renderSlides(source, settings) {
  const { html, css, fonts, ratio, themed } = render(source, settings, { htmlAsArray: true });
  return { count: html.length, html: `<div class="marpit">${html.join('')}</div>`, fonts, ratio, css: `${css}
div.marpit { display: contents; }
svg[data-marpit-svg] { display: block; width: 100%; height: auto; }
[hidden] { display: none !important; }
${followSite('div.marpit > svg > foreignObject > section', themed)}
${printCss('div.marpit > svg', 'div.marpit > svg > foreignObject > section', 'block')}` };
}

/** theme을 고르지 않은 장은 사이트의 밝고 어두운 색을 따른다. 고른 테마와 class: invert는 그대로 둔다. */
const followSite = (section, themed) => (themed ? '' : `${section}:not(.invert) { color-scheme: inherit; }`);

/** marp: 장을 통째로 확대, 축소한다. */
export function renderMarp(source, settings = {}) {
  const { html, css, fonts, ratio, themed } = render(source, settings);
  return { html, fonts, ratio, css: `${css}
${followSite('div.marpit > svg > foreignObject > section', themed)}
svg[data-marpit-svg] { display: block; width: 100%; height: auto; }
[hidden] { display: none !important; }
${printCss('div.marpit > svg', 'div.marpit > svg > foreignObject > section', 'block')}
div.marpit > svg[data-marpit-svg] { @media print { width: 100%; height: auto; } }` };
}
