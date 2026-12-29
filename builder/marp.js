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
  let result = marp.render(source, options);
  // Marp는 모르는 이름을 말없이 기본값으로 그린다. 모르는 theme은 지시어에도 남지 않아 글 맨 위의 값을 본다.
  const { theme = declared.theme, size = declared.size } = marp.lastGlobalDirectives ?? {};
  const known = theme === undefined || marp.themeSet.has(theme);
  if (!known) warn(`theme "${theme}"이(가) 없어 기본 테마로 그렸습니다. configure.yaml의 marp_themes를 확인하세요`);
  const used = known && theme !== undefined ? theme : 'default';
  if (size !== undefined && !(marp.themeSet.getThemeMeta(used, 'size') ?? []).some((entry) => entry.split(/\s+/)[0] === String(size))) {
    warn(`size "${size}"은(는) ${used} 테마에 없어 기본 크기로 그렸습니다`);
  }
  const measure = () => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec([result.html].flat()[0]).slice(1).map(Number);
  let [width, height] = measure();
  const fits = () => layout === undefined || (layout === 'tall') === (height > width);
  // size를 적지 않은 글은 layout의 크기를 모든 테마에 더해 다시 그린다. theme을 고른 글은 방향이 맞으면 테마의 크기를 둔다.
  const differs = () => layout !== undefined && theme === undefined && (width !== sizes[layout][0] || height !== sizes[layout][1]);
  if (size === undefined && (!fits() || differs())) {
    const [w, h] = sizes[layout];
    for (const { name, css } of [...marp.themeSet.themes()]) marp.themeSet.add(`${css}\n/* @size up-${layout} ${w}px ${h}px */`);
    marp.themeSet.default = marp.themeSet.get('default');
    result = marp.render(`${source}\n\n<!-- size: up-${layout} -->\n`, options);
    [width, height] = measure();
  }
  if (!fits()) throw new Error(`layout: ${layout}인데 장의 크기가 ${width}×${height}입니다. 글의 size를 지우거나 layout을 ${layout === 'tall' ? 'wide' : 'tall'}로 바꾸세요`);
  // shadow DOM 안에 적은 @font-face는 브라우저가 쓰지 않아 밖에도 적는다.
  const fonts = custom.includes(theme) ? result.css.match(/@font-face\s*\{[^}]*\}/g)?.join('\n') ?? '' : '';
  return { ...result, themed: theme !== undefined, width, height, fonts, ratio: Number((width / height).toFixed(4)) };
}

/**
 * view: slide의 Markdown. 장을 원래 크기 비율대로 확대, 축소하고, theme을 고르지 않은 장은 사이트의 밝고 어두운 색을 따른다.
 * 크기는 layout이 정한다.
 */
export function renderSlides(source, settings) {
  const { html, css, fonts, ratio, themed } = render(source, settings, { htmlAsArray: true });
  return { count: html.length, html: `<div class="marpit">${html.join('')}</div>`, fonts, ratio, css: `${css}
div.marpit { display: contents; }
svg[data-marpit-svg] { display: block; width: 100%; height: auto; }
[hidden] { display: none !important; }
${themed ? '' : 'div.marpit > svg > foreignObject > section:not(.invert) { color-scheme: inherit; }'}
${printCss('div.marpit > svg', 'div.marpit > svg > foreignObject > section', 'block')}` };
}

/** marp: 장을 통째로 확대, 축소한다. */
export function renderMarp(source, settings = {}) {
  const { html, css, fonts, ratio } = render(source, settings);
  return { html, fonts, ratio, css: `${css}
svg[data-marpit-svg] { display: block; width: 100%; height: auto; }
[hidden] { display: none !important; }
${printCss('div.marpit > svg', 'div.marpit > svg > foreignObject > section', 'block')}
div.marpit > svg[data-marpit-svg] { @media print { width: 100%; height: auto; } }` };
}

/** marp-reactive: 테마와 배경은 Marp 그대로 쓰고, 크기가 고정된 SVG 틀만 상자로 바꿔 글이 화면에 맞게 흐르게 한다. */
export function renderReactive(source, settings = {}) {
  const { html, css, width, height, fonts, ratio } = render(source, settings, { htmlAsArray: true });
  const slides = html.map((slide) => slide
    .replace(/^<svg[^>]*>/, '<div class="slide">').replace(/<\/svg>\s*$/, '</div>')
    .replace(/<foreignObject([^>]*)>(?=<section)/g, (_, attributes) => {
      const share = /width="([\d.]+%)"/.exec(attributes)?.[1];
      return `<div class="layer"${share ? ` style="--share:${share}"` : ''}>`;
    })
    .replace(/(<\/section>\s*)<\/foreignObject>/g, '$1</div>')
    // 긴 코드는 읽을 수 없게 줄이는 대신 옆으로 넘겨 본다.
    .replace(/<pre is="marp-pre" data-auto-scaling="downscale-only">/g, '<pre>'));
  const themed = css.replaceAll('div.marpit > svg', 'div.marpit > .slide').replaceAll('.slide > foreignObject', '.slide > .layer');
  const fontSizes = [...themed.matchAll(/\.layer > section\s*\{\s*--marpit-root-font-size:\s*([\d.]+)px/g)];
  const fontSize = Number(fontSizes.at(-1)?.[1] ?? 29);
  const section = 'div.marpit > .slide > .layer > section';
  const layer = (kind) => `.layer:has(> section[data-marpit-advanced-background="${kind}"])`;
  // 넓을 때는 원래 슬라이드와 같은 비율과 글자 크기로 시작하고, 글자는 16px보다 작아지지 않는다.
  return { html: `<div class="marpit">${slides.join('\n')}</div>`, fonts, ratio, css: `${themed}
:host { display: block; container-type: inline-size; }
.slide { position: relative; display: grid; min-height: ${(height / width * 100).toFixed(3)}cqi; --size: max(16px, ${(fontSize / width * 100).toFixed(4)}cqi); }
[hidden] { display: none !important; }
.layer { display: grid; min-width: 0; width: var(--share, 100%); }
.layer:has(> section[data-marpit-advanced-background-split="left"]) { justify-self: end; }
${layer('background')}, ${layer('pseudo')} { position: absolute; inset: 0; }
${layer('pseudo')} { pointer-events: none; }
${section} { container-type: inline-size; width: auto; height: auto; min-width: 0; font-size: var(--size); --marpit-root-font-size: var(--size); overflow-wrap: anywhere;
  padding: clamp(56px, 6cqi, 80px) clamp(24px, 6cqi, 80px); }
${section} :is(img, video, iframe) { max-width: 100%; }
${section} :is(pre, table) { max-width: 100%; overflow: auto; }
${section} pre > code { min-width: 0; overflow-wrap: normal; }
${section}::after, ${section} > :is(header, footer) { font-size: max(12px, calc(var(--size) * .66)); }
@container (max-width: 640px) {
  .slide { min-height: 60cqi; }
  .layer { width: 100%; }
  ${layer('background')}:has(> [data-marpit-advanced-background-split]) { position: relative; height: 50cqi; }
  ${section}[data-marpit-advanced-background="background"][data-marpit-advanced-background-split] > div[data-marpit-advanced-background-container] { width: 100%; margin: 0; }
}
${printCss('div.marpit > .slide', section, 'grid')}` };
}
