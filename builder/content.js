// 문서 폴더를 읽는다. Markdown은 모두 소스이고, page.yaml이 페이지마다 어떤 소스를 어떤 타입으로 보여줄지 정한다.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

const SORTS = ['newest', 'oldest', 'title'];
// 목록에서 보이는 모양은 page.yaml의 type이 정한다. 글의 상세 페이지는 어느 목록에서나 같다.
// portfolio와 post는 폴더 이름으로만 정해지는 안의 구분이다. 목록의 기본 모양, 첫 화면의 구역과 주소를 나눈다.
const LIST_TYPES = ['about', 'portfolio', 'post'];
// 목록의 생김새. collection은 목록 대신 글 전체를 차례로 펼쳐 놓는다. exclude에 적은 _class의 장은 거기서 뺀다.
const SHAPES = ['rows', 'icons', 'cards', 'collection'];
// 구역에 적는 type. text는 본문만, profile은 옆에 그림을 놓는 소개다. 둘 다 안에서는 about이고, about은 profile과 같다.
const SECTION_TYPES = ['text', 'profile', 'about', ...SHAPES];
const TIMELINE_KEYS = ['period', 'title', 'description'];
// Marp 글의 상세 페이지를 여는 모양. 글로 읽거나 한 장씩 넘긴다.
const VIEWS = ['document', 'slide'];
const CONFIG_KEYS = ['title', 'description', 'keywords', 'author', 'copyright', 'email', 'icon', 'image', 'color', 'css', 'dark', 'marp_themes', 'lang'];
const PAGE_KEYS = ['link', 'title', 'description', 'nav', 'sections'];
const SECTION_KEYS = ['title', 'source', 'sources', 'type', 'tag', 'exclude_tag', 'limit', 'sort', 'exclude', 'notes', 'per_screen', 'fill', 'index', 'nav', 'buttons'];
const ITEMS_KEYS = ['title', 'type', 'items', 'nav', 'buttons'];
// 글 옆에 같은 이름으로 두는 yaml의 설정. 글에는 Markdown만 남긴다.
const BESIDE_KEYS = ['view', 'portrait', 'autoplay', 'zoom', 'link', 'thumbnail', 'banner', 'image_position', 'summary', 'notes', 'dock', 'toc', 'buttons', 'social'];
const BUTTON_KEYS = ['label', 'icon', 'url'];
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

/** 오타일 수 있는 설정은 알려준다. 지금까지 만들어지던 사이트가 멈추지 않도록 경고만 한다. */
function warnUnknown(data, keys, where, warnings) {
  for (const key of Object.keys(data ?? {})) {
    if (!keys.includes(key)) warnings.push(`${where}: 모르는 설정 "${key}"은(는) 쓰지 않았습니다 (가능한 값: ${keys.join(', ')})`);
  }
}

function checkType(type, types, where, name = 'type') {
  if (!types.includes(type)) throw new Error(`${where}: 모르는 ${name} "${type}" (가능한 값: ${types.join(', ')})`);
  return type;
}

const cleanSource = (value) => path.posix.normalize(String(value).normalize('NFC')).replace(/^\/+|\/+$/g, '');
const inSource = (file, source) => source === '.' || file === source || file.startsWith(`${source}/`);
/** 문서를 담은 첫 source의 순서. 어디에도 없으면 -1 */
const sourceIndex = (file, sources) => sources.findIndex((source) => inSource(file, source));
const inSources = (file, sources) => sourceIndex(file, sources) >= 0;

function readYaml(root, stem) {
  const name = [`${stem}.yaml`, `${stem}.yml`].find((f) => existsSync(path.join(root, f)));
  return name ? { name, data: parseYaml(readFileSync(path.join(root, name), 'utf8'), name) } : null;
}

export function readConfig(root, warnings) {
  const file = readYaml(root, 'configure');
  if (file) warnUnknown(file.data, CONFIG_KEYS, file.name, warnings);
  return file?.data ?? {};
}

const baseName = (id) => path.basename(id, path.extname(id));
/** 폴더 이름이 알려주는 타입. 가장 안쪽 폴더부터 본다. */
function folderType(folders) {
  const folder = folders.findLast((part) => Object.hasOwn(FOLDERS, part.toLowerCase()));
  return folder && FOLDERS[folder.toLowerCase()];
}

/** 글의 주소가 될 경로. page.yaml과 상관없이 파일 경로만으로 정한다. */
export function articlePath(id) {
  const parts = id.split('/');
  const start = parts.slice(0, -1).findIndex((part) => Object.hasOwn(FOLDERS, part.toLowerCase()));
  // 타입 폴더가 없으면 docs/만 뺀다.
  return start < 0 ? id.replace(/^docs\//i, '') : parts.slice(start).join('/');
}

/** 문서 없이 page.yaml에 바로 적는 목록. type: timeline이면 항목마다 기간과 설명을 적는다. */
function readItems(section, where) {
  if (section.type === undefined) {
    if (section.items.some((item) => typeof item === 'object')) throw new Error(`${where}: 기간과 설명을 적으려면 type: timeline을 함께 적으세요`);
    return { ...section, type: 'list' };
  }
  checkType(section.type, ['timeline'], where);
  for (const [i, item] of section.items.entries()) {
    const at = `${where}의 ${i + 1}번째 항목`;
    if (!item?.title) throw new Error(`${at}: title이 있어야 합니다`);
    const unknown = Object.keys(item).find((key) => !TIMELINE_KEYS.includes(key));
    if (unknown) throw new Error(`${at}: 모르는 설정 "${unknown}" (가능한 값: ${TIMELINE_KEYS.join(', ')})`);
  }
  return section;
}

function readSection(section, where, warnings) {
  // 문서 없이 이름과 한 줄 소개를 크게 보여주는 구역. 적은 것만 보인다.
  if (section?.type === 'intro') {
    const unknown = Object.keys(section).find((key) => !['type', 'title', 'description', 'menu'].includes(key));
    if (unknown) throw new Error(`${where}: intro에는 title, description, menu만 적습니다: "${unknown}"`);
    return { ...section };
  }
  // 버튼은 제목 줄에 놓으므로 제목이 있어야 한다.
  if (section?.buttons !== undefined) {
    if (!section.title) throw new Error(`${where}: buttons는 title이 있는 구역에만 적습니다`);
    checkButtons(section.buttons, where, warnings);
  }
  // v1의 설정은 무엇으로 바꿀지 알려준다.
  if (section?.list !== undefined) throw new Error(`${where}: list는 없어졌습니다. type: ${section.list}처럼 type에 적으세요`);
  if (section?.type === 'post' || section?.type === 'portfolio') {
    throw new Error(`${where}: type: ${section.type}은(는) 없어졌습니다. 목록 모양(${SHAPES.join(', ')})을 type에 적거나 type을 지우세요`);
  }
  const shape = SHAPES.includes(section?.type) ? section.type : undefined;
  if (shape && Array.isArray(section.items)) throw new Error(`${where}: ${shape}은(는) source의 문서를 보여줄 때만 적습니다`);
  if (section?.exclude !== undefined) {
    if (shape !== 'collection') throw new Error(`${where}: exclude는 type: collection에만 적습니다`);
    if (!(Array.isArray(section.exclude) && section.exclude.every((name) => typeof name === 'string' && name.trim()))) {
      throw new Error(`${where}: exclude에는 뺄 장의 _class를 [app]처럼 목록으로 적으세요`);
    }
  }
  if (section?.notes !== undefined) {
    if (shape !== 'collection') throw new Error(`${where}: notes는 type: collection에만 적습니다`);
    if (typeof section.notes !== 'boolean') throw new Error(`${where}: notes는 true나 false로 적어야 합니다`);
  }
  // 슬라이드로 볼 때 한 화면에 놓는 장 수와, 칸에 넣는 것.
  for (const key of ['per_screen', 'fill', 'index']) {
    if (section?.[key] !== undefined && shape !== 'collection') throw new Error(`${where}: ${key}은(는) type: collection에만 적습니다`);
  }
  if (section?.per_screen !== undefined) {
    const entries = Object.entries(section.per_screen ?? {});
    if (typeof section.per_screen !== 'object' || !entries.length
      || !entries.every(([key, value]) => ['landscape', 'portrait'].includes(key) && [1, 2, 3].includes(value))) {
      throw new Error(`${where}: per_screen은 { landscape: 3, portrait: 1 }처럼 화면 방향마다 1에서 3까지 적으세요`);
    }
  }
  if (section?.index !== undefined && typeof section.index !== 'boolean') throw new Error(`${where}: index는 true나 false로 적어야 합니다`);
  if (section?.fill !== undefined) checkType(section.fill, ['slides', 'projects'], where, 'fill');
  if (Array.isArray(section?.items)) {
    warnUnknown(section, ITEMS_KEYS, where, warnings);
    return readItems(section, where);
  }
  if (section?.type === 'timeline') throw new Error(`${where}: timeline에는 items를 적어야 합니다`);
  if (section?.source && section.sources !== undefined) throw new Error(`${where}에는 source와 sources 중 하나만 적어야 합니다`);
  if (section?.sources !== undefined && !(Array.isArray(section.sources) && section.sources.length && section.sources.every(Boolean))) {
    throw new Error(`${where}: sources에는 문서나 폴더를 목록으로 적으세요`);
  }
  if (!section?.source && !section?.sources) throw new Error(`${where}: 보여줄 문서나 폴더(source)가 없습니다`);
  if (section.sort && !SORTS.includes(section.sort)) throw new Error(`${where}: 모르는 sort "${section.sort}" (가능한 값: ${SORTS.join(', ')})`);
  if (section.limit !== undefined && !(Number.isInteger(Number(section.limit)) && Number(section.limit) > 0)) throw new Error(`${where}: limit은 1 이상의 정수여야 합니다`);
  if (Array.isArray(section.source)) throw new Error(`${where}: source는 하나만 적어야 합니다. 여러 개는 sources에 적으세요`);
  warnUnknown(section, SECTION_KEYS, where, warnings);
  const { source, sources: list = [source], ...rest } = section;
  const sources = list.map(cleanSource);
  if (section.type !== undefined) checkType(section.type, SECTION_TYPES, where);
  const group = sources.map((name) => folderType(name.split('/'))).find(Boolean) ?? 'post';
  const written = section.type ?? (sources.every((name) => /\.md$/i.test(name)) ? 'about' : group);
  const type = shape ? (group === 'about' ? 'post' : group) : written === 'text' || written === 'profile' ? 'about' : written;
  return { ...rest, sources, type, ...(shape && { list: shape }), plain: written === 'text' };
}

/** page.yaml과 글 옆의 yaml에 적는 사이트 안의 주소. 쓸 수 없는 값이면 null */
function cleanLink(value) {
  const link = typeof value === 'string' ? value.normalize('NFC') : '';
  return link.startsWith('/') && !/[?#\\]|\/\/|(^|\/)\./.test(link) ? link : null;
}

function makePage({ link, sections, ...page }) {
  const slug = link.replace(/^\/+|\/+$/g, '');
  return { ...page, sections, name: slug.split('/').at(-1), output: slug ? `${slug}/index.html` : 'index.html',
    url: slug ? `/${slug.split('/').map(encodeURIComponent).join('/')}/` : '/' };
}

function readPages(root, warnings) {
  const file = readYaml(root, 'page');
  if (!file) return [];
  const { name, data } = file;
  if (!Array.isArray(data.pages) || !data.pages.length) throw new Error(`${name}: pages에 페이지를 하나 이상 적어야 합니다`);
  warnUnknown(data, ['pages'], name, warnings);
  const pages = data.pages.map((page, i) => {
    const link = cleanLink(page?.link);
    if (!link) throw new Error(`${name}: pages의 ${i + 1}번째 link는 /blog/처럼 적어야 합니다`);
    const where = `${name}: ${link}`;
    if (page.view !== undefined) throw new Error(`${where}: view는 글 옆의 yaml에 적습니다. 예: notation.md 옆의 notation.yaml`);
    if (page.sections !== undefined && !Array.isArray(page.sections)) throw new Error(`${where}의 sections는 목록이어야 합니다`);
    if ((page.source || page.sources) && page.sections) throw new Error(`${where}에는 source(sources)와 sections 중 하나만 적어야 합니다`);
    if (page.sections) warnUnknown(page, PAGE_KEYS, where, warnings);
    const { title, description, nav, link: _, sections, ...single } = page;
    return makePage({ link, file: name, title, description, nav, sections: (page.sections ? sections : [single])
      .map((section, n) => readSection(section, page.sections ? `${where}의 ${n + 1}번째 구역` : where, warnings)) });
  });
  pages.forEach((page, i) => {
    if (pages.findIndex((other) => other.url === page.url) !== i) throw new Error(`${name}: link ${decodeURI(page.url)}가 두 번 나옵니다`);
  });
  return pages;
}

function findFiles(root, skip, pattern, dir = '') {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.posix.join(dir, entry.name);
    if (/^[._]/.test(entry.name) || entry.name === 'node_modules' || path.resolve(root, rel) === skip) return [];
    if (entry.isDirectory()) return findFiles(root, skip, pattern, rel);
    return entry.isFile() && pattern.test(entry.name) ? [rel] : [];
  });
}

/** 날짜를 적지 않은 문서에 쓸, 파일이 처음 커밋된 날. 이름을 바꿔도 따라간다. Git 저장소가 아니면 비어 있다. */
function gitDates(root) {
  const dates = new Map();
  try {
    const log = execFileSync('git', ['-c', 'core.quotepath=off', 'log', '-M', '--diff-filter=AR', '--relative', '--name-status', '--format=%x01%as', '--', '.'],
      { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    // 최신 커밋부터 읽으므로, 옛 이름이 지금의 어느 파일인지 적어 두며 거슬러 올라간다.
    const current = new Map();
    for (const commit of log.split('\x01').slice(1)) {
      const [date, ...lines] = commit.split('\n');
      const renames = [];
      for (const line of lines.filter(Boolean)) {
        const [status, ...names] = line.normalize('NFC').split('\t');
        const name = current.get(names.at(-1)) ?? names.at(-1);
        dates.set(name, date);
        if (status.startsWith('R')) renames.push([names[0], name]);
      }
      // 한 커밋의 이름 바꾸기는 모두 읽은 뒤에 적용해야 서로 섞이지 않는다.
      for (const [from, name] of renames) current.set(from, name);
    }
  } catch { /* Git이 없어도 사이트는 만들 수 있다. */ }
  return dates;
}

const isDocument = (source) => /\.md$/i.test(source) && !/^(?:[a-z][a-z\d+.-]*:|\/\/|<)/i.test(source);

function checkButtons(buttons, file, warnings) {
  if (!Array.isArray(buttons)) throw new Error(`${file}: buttons는 목록으로 적어야 합니다`);
  for (const [i, button] of buttons.entries()) {
    const where = `${file}: buttons의 ${i + 1}번째 버튼`;
    for (const key of ['label', 'url']) {
      if (typeof button?.[key] !== 'string' || !button[key].trim()) throw new Error(`${where}: ${key}을 적어야 합니다`);
    }
    warnUnknown(button, BUTTON_KEYS, where, warnings);
  }
}

/** 글 옆에 같은 이름으로 둔 yaml. 글의 id마다 그 글을 보여주는 방법을 담는다. */
function readBeside(root, skip, documents, warnings) {
  const beside = new Map();
  const ids = new Map(documents.map((file) => [file.normalize('NFC').replace(/\.md$/i, ''), file.normalize('NFC')]));
  for (const file of findFiles(root, skip, /\.ya?ml$/i).sort()) {
    if (/^(configure|page)\.ya?ml$/.test(file)) continue;
    const id = ids.get(file.normalize('NFC').replace(/\.ya?ml$/i, ''));
    const text = readFileSync(path.join(root, file), 'utf8');
    if (!id) {
      // 사이트와 상관없는 yaml일 수 있으니 view를 적은 것만 이름을 잘못 지었다고 본다.
      if (/^view:/m.test(text)) warnings.push(`${file}: 이름이 같은 .md가 옆에 없어 쓰지 않았습니다`);
      continue;
    }
    const data = parseYaml(text, file);
    const keys = Object.keys(data);
    if (data.view === 'marp') throw new Error(`${file}: view: marp는 view: slide로 바뀌었습니다`);
    if (data.view === 'md') throw new Error(`${file}: view: md는 없어졌습니다. view를 지우고, 슬라이드가 필요 없으면 글의 marp: true를 지우세요`);
    if (data.view === 'marp-reactive' || data.view === 'split') throw new Error(`${file}: view: ${data.view}은(는) 없어졌습니다. ${VIEWS.join(', ')} 중에서 적으세요`);
    if (data.start !== undefined) throw new Error(`${file}: start는 없어졌습니다. 슬라이드로 열려면 view: slide를 적고, 아니면 지우세요`);
    if (!keys.some((key) => BESIDE_KEYS.includes(key))) {
      warnUnknown(data, BESIDE_KEYS, file, warnings);
      continue;
    }
    const unknown = keys.find((key) => !BESIDE_KEYS.includes(key));
    if (unknown) throw new Error(`${file}: 모르는 설정 "${unknown}" (가능한 값: ${BESIDE_KEYS.join(', ')})`);
    if (beside.has(id)) throw new Error(`${file}: ${id}의 yaml이 둘입니다. 하나만 남기세요`);
    if (data.view !== undefined) checkType(data.view, VIEWS, file, 'view');
    const link = data.link === undefined ? undefined : cleanLink(data.link);
    if (link === null || link === '/') throw new Error(`${file}: link는 /notation처럼 적어야 합니다`);
    const resolve = (source) => (source.startsWith('/') ? cleanSource(source) : path.posix.join(path.posix.dirname(id), source.normalize('NFC')));
    // 상세 페이지의 배너를 상단에 띠로 남길지. 적지 않으면 남기지 않는다.
    if (data.dock !== undefined && typeof data.dock !== 'boolean') throw new Error(`${file}: dock은 true나 false로 적어야 합니다`);
    // 글의 목차. true를 적은 글에만 만든다.
    if (data.toc !== undefined && typeof data.toc !== 'boolean') throw new Error(`${file}: toc는 true나 false로 적어야 합니다`);
    // 세로 화면에서 대신 보여줄 Marp 문서
    let portrait;
    if (data.portrait !== undefined) {
      const source = String(data.portrait).trim();
      if (!isDocument(source)) throw new Error(`${file}: portrait에는 Markdown 문서(.md)를 적으세요`);
      portrait = resolve(source);
      if (portrait === id) throw new Error(`${file}: portrait에는 ${path.posix.basename(id)}와 다른 문서를 적으세요`);
    }
    // 장이 스스로 넘어가는 간격(초). 적지 않거나 false면 넘어가지 않는다.
    if (data.autoplay !== undefined && data.autoplay !== false && !(Number.isFinite(data.autoplay) && data.autoplay > 0)) {
      throw new Error(`${file}: autoplay에는 넘어갈 간격을 초로 적거나 false를 적으세요`);
    }
    // 슬라이드 위에서 손가락이나 트랙패드로 확대할 수 있는지. 적지 않으면 된다.
    if (data.zoom !== undefined && typeof data.zoom !== 'boolean') throw new Error(`${file}: zoom은 true나 false로 적어야 합니다`);
    if (data.notes !== undefined && typeof data.notes !== 'boolean') throw new Error(`${file}: notes는 true나 false로 적어야 합니다`);
    if (data.buttons !== undefined) {
      if (data.social !== undefined) throw new Error(`${file}: social과 buttons 중 하나만 적으세요. social은 buttons의 옛 이름입니다`);
      checkButtons(data.buttons, file, warnings);
    }
    beside.set(id, { ...data, file, link, portrait });
  }
  return beside;
}

function readDocuments(root, files, pages, beside, warnings) {
  const dates = gitDates(root);
  const documents = [];
  // 상세 페이지의 틀은 문서를 모아 둔 페이지를 따르므로 첫 화면은 나중에 본다.
  const sections = [...pages.filter((page) => page.url !== '/'), ...pages.filter((page) => page.url === '/')]
    .flatMap((page) => page.sections).filter((section) => section.sources)
    // 펼쳐 놓는 구역은 상세 페이지의 틀을 정할 때 마지막에 본다.
    .sort((a, b) => Number(a.list === 'collection') - Number(b.list === 'collection'));
  // portrait로 지정한 글은 따로 열리지 않고 그 페이지에서 보인다. 자기 yaml이 있으면 따로도 연다.
  const partOf = new Map();
  for (const [id, { portrait }] of beside) {
    if (portrait && !beside.has(portrait) && !partOf.has(portrait)) partOf.set(portrait, id);
  }
  for (const file of files) {
    const { data, body } = splitFrontMatter(readFileSync(path.join(root, file), 'utf8'), file);
    if (data.draft === true) continue;
    const id = file.normalize('NFC');
    const linked = sections.filter((section) => inSources(partOf.get(id) ?? id, section.sources));
    if (REPO_DOCS.test(path.basename(id)) && !partOf.has(id) && !linked.some((s) => s.sources.includes(id))) continue;
    if (pages.length && !linked.length) {
      warnings.push(`${file}: page.yaml의 어느 source에도 들어 있지 않아 뺐습니다`);
      continue;
    }
    const group = linked.find((s) => s.type !== 'about');
    const listType = (group ? folderType(id.split('/').slice(0, -1)) ?? group.type : linked[0]?.type)
        ?? folderType(id.split('/').slice(0, -1))
        // 맨 위나 docs/의 index.md는 첫 화면의 주소가 되므로 소개로 본다.
        ?? (FOLDERS[baseName(id).toLowerCase()] === 'about' || /^(docs\/)?index\.md$/i.test(id) ? 'about' : 'post');
    const moved = [...BESIDE_KEYS, 'preview'].filter((key) => data[key] !== undefined);
    if (moved.length) warnings.push(`${file}: ${moved.join(', ')}은(는) 글에서 읽지 않습니다. 옆의 ${baseName(id)}.yaml에 적으세요`);
    const named = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(baseName(id));
    const date = data.date ? String(data.date).slice(0, 10) : named?.[1] ?? dates.get(id) ?? '';
    if (date && !(/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))) {
      throw new Error(`${file}: date는 2026-01-31처럼 적어야 합니다`);
    }
    // 글의 형식. 어떻게 열지는 beside.view가 정한다.
    const view = data.marp === true ? 'marp' : 'md';
    if (view !== 'marp') {
      for (const key of ['view', 'portrait', 'autoplay', 'zoom', 'notes']) {
        const value = beside.get(id)?.[key];
        if (value !== undefined && value !== 'document' && !(key === 'autoplay' && value === false)) {
          throw new Error(`${beside.get(id).file}: ${key}${key === 'zoom' ? '은' : '는'} Marp 문서(marp: true)에만 적습니다`);
        }
      }
    }
    documents.push({ file, id, partOf: partOf.get(id), beside: beside.get(id) ?? {}, view, listType, data, body, date, name: named?.[2] ?? baseName(id), tags: [data.tags ?? []].flat().map(String) });
  }
  const byId = new Map(documents.map((doc) => [doc.id, doc]));
  for (const { beside: { file, portrait } } of documents) {
    if (portrait && !byId.has(portrait)) throw new Error(`${file}: ${portrait} 문서가 없거나 draft입니다`);
  }
  return documents.filter((doc) => !doc.partOf || byId.has(doc.partOf)).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** 두 글자열을 같게 만들려면 고쳐야 하는 글자 수. 대소문자는 보지 않는다. */
function distance(a, b) {
  const [from, to] = [a.toLowerCase(), b.toLowerCase()];
  let row = Array.from({ length: to.length + 1 }, (_, i) => i);
  for (let i = 1; i <= from.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= to.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (from[i - 1] === to[j - 1] ? 0 : 1));
    row = next;
  }
  return row[to.length];
}

/** 없는 source를 알려주고, 비슷한 경로가 있으면 함께 알려준다. */
function warnMissingSources(root, pages, files, warnings) {
  const documents = files.map((file) => file.normalize('NFC'));
  const folders = documents.flatMap((file) => file.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/')));
  const known = new Set(['.', ...folders, ...documents]);
  for (const source of pages.flatMap((page) => page.sections).flatMap((section) => section.sources ?? [])) {
    if (known.has(source)) continue;
    // 문서를 적은 자리에는 문서를, 폴더를 적은 자리에는 폴더를 권한다.
    const [near] = (/\.md$/i.test(source) ? documents : folders)
      .map((name) => ({ name, steps: distance(source, name) }))
      .filter(({ steps }) => steps <= 2).sort((a, b) => a.steps - b.steps || a.name.localeCompare(b.name));
    // 문서가 없는 폴더처럼 실제로 있는 경로는, 대소문자가 다를 때만 잘못 적은 것으로 본다.
    if (existsSync(path.join(root, source)) && near?.steps !== 0) continue;
    warnings.push(`page.yaml: source "${source}" 경로가 없습니다. ${near ? `"${near.name}"을(를) 적으려던 것인지 확인하세요` : 'page.yaml이 있는 폴더에서 본 경로를 적으세요'}`);
  }
}

/** page.yaml에 없는 첫 화면이나, page.yaml이 없는 저장소의 기본 페이지. 타입별로 모든 문서를 보여준다. */
const defaultPage = (link, types, title) => makePage({ link, title,
  sections: types.map((type) => ({ type, sources: ['.'], all: true, title: title ? '' : DEFAULT_TITLES[type] })) });

export function readSite(root, skip, warnings) {
  const pages = readPages(root, warnings);
  const files = findFiles(root, skip, /\.md$/i).sort();
  warnMissingSources(root, pages, files, warnings);
  const documents = readDocuments(root, files, pages, readBeside(root, skip, files, warnings), warnings);
  const listed = documents.filter((doc) => !doc.partOf);
  const types = LIST_TYPES.filter((type) => listed.some((doc) => doc.listType === type));
  if (!pages.length && types.includes('post')) pages.push(defaultPage('/blog/', ['post'], DEFAULT_TITLES.post));
  if (!pages.some((page) => page.url === '/')) {
    const home = defaultPage('/', types);
    // 첫 화면을 적지 않은 사이트의 intro는 configure.yaml의 이름과 설명을 쓴다.
    home.sections.unshift({ type: 'intro', fromSite: true });
    // 연락 구역도 마찬가지다. 첫 화면을 적었으면 연락은 about 구역으로 직접 적는다.
    home.contact = true;
    pages.push(home);
  }

  for (const page of pages) {
    const used = {};
    for (const section of page.sections) {
      // 슬라이드를 보여주는 구역은 #about 같은 소개의 주소를 가져가지 않는다.
      const slides = section.type === 'about' && listed.some((doc) => doc.data.marp === true && inSources(doc.id, section.sources));
      const kind = slides ? 'slides' : section.type === 'post' ? 'blog' : section.type;
      const count = used[kind] = (used[kind] ?? 0) + 1;
      section.id = `${kind}${count > 1 ? `-${count}` : ''}`;
      section.title = String(section.title ?? '');
      if (section.items || section.type === 'intro') continue;
      if (section.type !== 'about') section.list ??= section.type === 'portfolio' ? 'cards' : 'rows';
      section.matched = listed.filter((doc) => inSources(doc.id, section.sources)
        && (!section.all || doc.listType === section.type)
        && (!section.tag || doc.tags.includes(String(section.tag)))
        && ![section.exclude_tag ?? []].flat().some((tag) => doc.tags.includes(String(tag))));
      if (section.sort === 'oldest') section.matched.reverse();
      if (section.sort === 'title') section.matched.sort((a, b) => String(a.data.title ?? a.name).localeCompare(String(b.data.title ?? b.name), 'ko'));
      // sources는 적은 순서대로 놓는다. 한 source 안의 순서는 위의 sort를 따른다.
      section.matched.sort((a, b) => sourceIndex(a.id, section.sources) - sourceIndex(b.id, section.sources));
      if (!section.matched.length) warnings.push(`page.yaml: "${section.title || section.sources.join(', ')}" 구역에 보여줄 문서가 없습니다`);
      section.documents = section.limit ? section.matched.slice(0, Number(section.limit)) : section.matched;
      // 같은 문서를 모아 둔 다른 페이지가 있으면 「더보기」로 잇는다.
      // 펼쳐 놓은 페이지보다 목록이 있는 페이지로 먼저 잇는다.
      const covers = (s) => s.sources && s.type !== 'about' && section.sources.every((source) => inSources(source, s.sources));
      const others = pages.filter((other) => other !== page && other.url !== '/');
      const more = others.find((other) => other.sections.some((s) => covers(s) && s.list !== 'collection'))
        ?? others.find((other) => other.sections.some(covers));
      if (more && section.type !== 'about') section.more = more.url;
    }
  }
  return { documents, pages };
}
