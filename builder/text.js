// HTML, XML, 주소를 다루는 작은 함수.
import { readFileSync } from 'node:fs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// &#10;처럼 이미 적힌 엔티티는 그대로 둔다.
export const escape = (text) => String(text ?? '').replace(/&(?!#?\w+;)|[<>"']/g, (c) => ENTITIES[c]);
export const encodePath = (file) => file.split('/').map(encodeURIComponent).join('/');
export const decodeLink = (link) => { try { return decodeURIComponent(link).normalize('NFC'); } catch { return link; } };
export const isExternal = (url) => /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(url);
// 제목과 요약은 이미 HTML이다. 피드에는 그 HTML을 한 번 더 감싸 넣는다.
export const escapeXml = (html) => html.replace(/[&<>"']/g, (c) => ENTITIES[c]);
/** BOM을 뺀 파일의 글자. */
export const readText = (file) => readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

/** 슬라이드의 쪽 번호를 offset 다음부터 다시 매긴다. Marp처럼 번호를 숨긴 장도 센다. */
export const paginate = (html, offset, total) => html.split(/(?=<svg data-marpit-svg)/).map((part, i) => (i === 0 ? part : part
  .replace(/ data-marpit-pagination="\d+"/, ` data-marpit-pagination="${offset + i}"`)
  .replace(/ data-marpit-pagination-total="\d+"/, ` data-marpit-pagination-total="${total}"`))).join('');
