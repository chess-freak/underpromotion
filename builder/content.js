// 문서 폴더를 읽는다. Markdown은 모두 소스이고, page.yaml이 페이지마다 어떤 소스를 어떤 타입으로 보여줄지 정한다.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

const SORTS = ['newest', 'oldest', 'title'];
// type은 목록에서 보이는 모양, view는 글을 열었을 때의 모양이다. 둘 다 page.yaml에 적는다.
const LIST_TYPES = ['about', 'portfolio', 'post'];
const VIEWS = ['md', 'marp', 'marp-reactive', 'split'];
const FOLDERS = {
  about: 'about', 소개: 'about',
  portfolio: 'portfolio', projects: 'portfolio', 포트폴리오: 'portfolio', 프로젝트: 'portfolio',
  post: 'post', posts: 'post', blog: 'post', 블로그: 'post', 글: 'post',
};
const DEFAULT_TITLES = { about: '소개', portfolio: '프로젝트', post: '블로그' };
// 저장소 안내용 문서는 page.yaml이 직접 가리킬 때만 사이트에 넣는다.
const REPO_DOCS = /^(readme|licen[cs]e|changelog|contributing|code_of_conduct|security|claude|agents)\.md$/i;

const parseYaml = (text, file) => {
  let data;
  try {
    // CORE_SCHEMA는 날짜를 글자 그대로 두므로 시간대 때문에 하루가 밀리지 않는다.
    data = yaml.load(text, { schema: yaml.CORE_SCHEMA }) ?? {};
  } catch (error) {
    throw new Error(`${file}의 YAML을 읽을 수 없습니다: ${error.message}`);
  }
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error(`${file}: "이름: 값" 형식이어야 합니다`);
  return data;
};

export function splitFrontMatter(source, file) {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?^---[ \t]*(?:\r?\n|$)/m.exec(source);
  if (!match || match.index !== 0) return { data: {}, body: source.replace(/^\uFEFF/, '') };
  return { data: parseYaml(match[1], file), body: source.slice(match[0].length) };
}

function checkType(type, types, where, name = 'type') {
  if (!types.includes(type)) throw new Error(`${where}: 모르는 ${name} "${type}" (가능한 값: ${types.join(', ')})`);
  return type;
}

const cleanSource = (value) => path.posix.normalize(String(value).normalize('NFC')).replace(/^\/+|\/+$/g, '');
const inSource = (file, source) => source === '.' || file === source || file.startsWith(`${source}/`);

function readYaml(root, stem) {
  const name = [`${stem}.yaml`, `${stem}.yml`].find((f) => existsSync(path.join(root, f)));
  return name ? { name, data: parseYaml(readFileSync(path.join(root, name), 'utf8'), name) } : null;
}

export const readConfig = (root) => readYaml(root, 'configure')?.data ?? {};

const baseName = (id) => path.basename(id, path.extname(id));
/** 폴더 이름이 알려주는 타입. 가장 안쪽 폴더부터 본다. */
function folderType(folders) {
  const folder = folders.findLast((part) => Object.hasOwn(FOLDERS, part.toLowerCase()));
  return folder && FOLDERS[folder.toLowerCase()];
}

function readSection(section, where) {
  if (Array.isArray(section?.items)) return { ...section, type: 'list' };
  if (!section?.source) throw new Error(`${where}: 보여줄 문서나 폴더(source)가 없습니다`);
  if (section.sort && !SORTS.includes(section.sort)) throw new Error(`${where}: 모르는 sort "${section.sort}" (가능한 값: ${SORTS.join(', ')})`);
  if (section.limit !== undefined && !(Number.isInteger(Number(section.limit)) && Number(section.limit) > 0)) throw new Error(`${where}: limit은 1 이상의 정수여야 합니다`);
  if (Array.isArray(section.source)) throw new Error(`${where}: source를 둘 적으려면 view: split도 적어야 합니다`);
  const source = cleanSource(section.source);
  const type = section.type !== undefined ? checkType(section.type, LIST_TYPES, where)
    : /\.md$/i.test(source) ? 'about' : folderType(source.split('/')) ?? 'post';
  return { ...section, source, type };
}

function makePage({ link, sections, ...page }) {
  const slug = link.replace(/^\/+|\/+$/g, '');
  return { ...page, sections, name: slug.split('/').at(-1), output: slug ? `${slug}/index.html` : 'index.html',
    url: slug ? `/${slug.split('/').map(encodeURIComponent).join('/')}/` : '/' };
}

const isDocument = (source) => /\.md$/i.test(source) && !/^(?:[a-z][a-z\d+.-]*:|\/\/|<)/i.test(source);

/** view를 적은 페이지는 목록이 아니라 글 하나를 여는 페이지다. split은 소스 두 개를 나란히 놓는다. */
function readView({ view, source, ...page }, where) {
  checkType(view, VIEWS, where, 'view');
  if (page.sections || page.type) throw new Error(`${where}: view는 글을 여는 페이지에 적습니다. sections나 type과 함께 쓸 수 없습니다`);
  const sources = [source ?? []].flat().map((s) => String(s).trim()).map((s) => (isDocument(s) ? cleanSource(s) : s));
  if (view === 'split' && (sources.length !== 2 || !sources.some(isDocument))) throw new Error(`${where}: split은 source에 [왼쪽, 오른쪽] 두 개를 적고, 하나는 .md여야 합니다`);
  if (view !== 'split' && (sources.length !== 1 || !isDocument(sources[0]))) throw new Error(`${where}: view가 ${view}이면 source에 .md 파일 하나를 적어야 합니다`);
  return { ...makePage({ ...page, sections: [] }), view, sources };
}

function readPages(root) {
  const file = readYaml(root, 'page');
  if (!file) return [];
  const { name, data } = file;
  if (!Array.isArray(data.pages) || !data.pages.length) throw new Error(`${name}: pages에 페이지를 하나 이상 적어야 합니다`);
  const pages = data.pages.map((page, i) => {
    const link = typeof page?.link === 'string' ? page.link.normalize('NFC') : '';
    if (!link.startsWith('/') || /[?#\\]|\/\/|(^|\/)\./.test(link)) throw new Error(`${name}: pages의 ${i + 1}번째 link는 /blog/처럼 적어야 합니다`);
    const where = `${name}: ${link}`;
    if (page.view !== undefined) return { ...readView({ ...page, link }, where), order: i };
    if (page.sections !== undefined && !Array.isArray(page.sections)) throw new Error(`${where}의 sections는 목록이어야 합니다`);
    if (page.source && page.sections) throw new Error(`${where}에는 source와 sections 중 하나만 적어야 합니다`);
    const { title, description, nav, link: _, sections, ...single } = page;
    return { order: i, ...makePage({ link, title, description, nav, sections: (page.sections ? sections : [single])
      .map((section, n) => readSection(section, page.sections ? `${where}의 ${n + 1}번째 구역` : where)) }) };
  });
  pages.forEach((page, i) => {
    if (pages.findIndex((other) => other.url === page.url) !== i) throw new Error(`${name}: link ${decodeURI(page.url)}가 두 번 나옵니다`);
  });
  return pages;
}

function findMarkdown(root, skip, dir = '') {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.posix.join(dir, entry.name);
    if (/^[._]/.test(entry.name) || entry.name === 'node_modules' || path.resolve(root, rel) === skip) return [];
    if (entry.isDirectory()) return findMarkdown(root, skip, rel);
    return entry.isFile() && /\.md$/i.test(entry.name) ? [rel] : [];
  });
}

/** 날짜를 적지 않은 문서에 쓸, 파일이 처음 커밋된 날. Git 저장소가 아니면 비어 있다. */
function gitDates(root) {
  const dates = new Map();
  try {
    const log = execFileSync('git', ['-c', 'core.quotepath=off', 'log', '--no-renames', '--diff-filter=A', '--relative', '--name-only', '--format=%x01%as', '--', '.'],
      { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    let date;
    for (const line of log.split('\n')) {
      if (line.startsWith('\x01')) date = line.slice(1);
      else if (line) dates.set(line.normalize('NFC'), date);
    }
  } catch { /* Git이 없어도 사이트는 만들 수 있다. */ }
  return dates;
}

function readDocuments(root, files, pages, views, warnings) {
  const dates = gitDates(root);
  const documents = [];
  // 상세 페이지의 틀은 문서를 모아 둔 페이지를 따르므로 첫 화면은 나중에 본다.
  const sections = [...pages.filter((page) => page.url !== '/'), ...pages.filter((page) => page.url === '/')]
    .flatMap((page) => page.sections).filter((section) => section.source);
  for (const file of files) {
    const { data, body } = splitFrontMatter(readFileSync(path.join(root, file), 'utf8'), file);
    if (data.draft === true) continue;
    const id = file.normalize('NFC');
    const linked = sections.filter((section) => inSource(id, section.source));
    const opened = views.some((view) => view.sources.includes(id));
    if (REPO_DOCS.test(path.basename(id)) && !opened && !linked.some((s) => s.source === id)) continue;
    if (pages.length && !linked.length && !opened) {
      warnings.push(`${file}: page.yaml의 어느 source에도 들어 있지 않아 뺐습니다`);
      continue;
    }
    const listType = (linked.find((s) => s.type !== 'about') ?? linked[0])?.type
        ?? folderType(id.split('/').slice(0, -1))
        ?? (FOLDERS[baseName(id).toLowerCase()] === 'about' ? 'about' : 'post');
    if (data.preview) warnings.push(`${file}: preview는 쓰지 않습니다. page.yaml에 view: split 페이지를 만드세요`);
    const named = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(baseName(id));
    const date = data.date ? String(data.date).slice(0, 10) : named?.[1] ?? dates.get(id) ?? '';
    if (date && !(/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))) {
      throw new Error(`${file}: date는 2026-01-31처럼 적어야 합니다`);
    }
    documents.push({ file, id, view: data.marp === true ? 'marp-reactive' : 'md', listType, data, body, date, name: named?.[2] ?? baseName(id), tags: [data.tags ?? []].flat().map(String) });
  }
  return documents.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** page.yaml에 없는 첫 화면이나, page.yaml이 없는 저장소의 기본 페이지. 타입별로 모든 문서를 보여준다. */
const defaultPage = (link, types, title) => makePage({ link, title,
  sections: types.map((type) => ({ type, source: '.', all: true, title: title ? '' : DEFAULT_TITLES[type] })) });

export function readSite(root, skip, warnings) {
  const entries = readPages(root);
  const pages = entries.filter((page) => !page.view);
  const documents = readDocuments(root, findMarkdown(root, skip).sort(), pages, entries.filter((page) => page.view), warnings);
  const views = entries.filter((page) => page.view).filter((page) => {
    page.documents = page.sources.map((source) => isDocument(source) && documents.find((doc) => doc.id === source));
    const missing = page.sources.find((source, i) => isDocument(source) && !page.documents[i]);
    if (missing) warnings.push(`page.yaml: ${decodeURI(page.url)}의 ${missing} 문서가 없어 페이지를 만들지 않았습니다`);
    return !missing;
  });
  const types = LIST_TYPES.filter((type) => documents.some((doc) => doc.listType === type));
  if (!pages.length && types.includes('post')) pages.push(defaultPage('/blog/', ['post'], DEFAULT_TITLES.post));
  if (!pages.some((page) => page.url === '/')) pages.push(defaultPage('/', types));

  for (const page of pages) {
    const used = {};
    for (const section of page.sections) {
      const count = used[section.type] = (used[section.type] ?? 0) + 1;
      section.id = `${section.type === 'post' ? 'blog' : section.type}${count > 1 ? `-${count}` : ''}`;
      section.title = String(section.title ?? '');
      if (section.type === 'list') continue;
      section.matched = documents.filter((doc) => inSource(doc.id, section.source)
        && (!section.all || doc.listType === section.type)
        && (!section.tag || doc.tags.includes(String(section.tag)))
        && ![section.exclude_tag ?? []].flat().some((tag) => doc.tags.includes(String(tag))));
      if (section.sort === 'oldest') section.matched.reverse();
      if (section.sort === 'title') section.matched.sort((a, b) => String(a.data.title ?? a.name).localeCompare(String(b.data.title ?? b.name), 'ko'));
      if (!section.matched.length) warnings.push(`page.yaml: "${section.title || section.source}" 구역에 보여줄 문서가 없습니다`);
      section.documents = section.limit ? section.matched.slice(0, Number(section.limit)) : section.matched;
      // 같은 문서를 모아 둔 다른 페이지가 있으면 「더보기」로 잇는다.
      const more = pages.find((other) => other !== page && other.url !== '/'
        && other.sections.some((s) => s.source && s.type !== 'about' && inSource(section.source, s.source)));
      if (more && section.type !== 'about') section.more = more.url;
    }
  }
  return { documents, pages, views };
}
