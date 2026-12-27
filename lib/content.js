// 문서 폴더를 읽어 어떤 문서를 어떤 타깃(about, portfolio, post)으로 보여줄지 정한다.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

export const TARGETS = ['about', 'portfolio', 'post'];
const FOLDERS = {
  about: 'about', 소개: 'about',
  portfolio: 'portfolio', projects: 'portfolio', 포트폴리오: 'portfolio', 프로젝트: 'portfolio',
  post: 'post', posts: 'post', blog: 'post', 블로그: 'post', 글: 'post',
};
const DEFAULT_TITLES = { about: '소개', portfolio: '프로젝트', post: '블로그' };
// 저장소 안내용 문서는 target을 적었을 때만 사이트에 넣는다.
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

function checkTarget(target, where) {
  if (!TARGETS.includes(target)) throw new Error(`${where}: 모르는 target "${target}" (가능한 값: ${TARGETS.join(', ')})`);
  return target;
}

const cleanSource = (value) => path.posix.normalize(String(value).normalize('NFC')).replace(/^\/+|\/+$/g, '');
const inSource = (file, source) => source === '.' || file === source || file.startsWith(`${source}/`);

export function readConfig(root) {
  const name = ['configure.yaml', 'configure.yml'].find((f) => existsSync(path.join(root, f)));
  const config = name ? parseYaml(readFileSync(path.join(root, name), 'utf8'), name) : {};
  if (config.sections !== undefined && !Array.isArray(config.sections)) throw new Error(`${name}: sections는 목록이어야 합니다`);
  config.sections = config.sections?.map((section, i) => {
    const where = `${name}: sections의 ${i + 1}번째`;
    if (!section || typeof section !== 'object') throw new Error(`${where} 항목에 target이 없습니다`);
    if (section.items) return { ...section, target: 'list' };
    return { ...section, target: checkTarget(section.target, where), source: section.source && cleanSource(section.source) };
  });
  return config;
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

export function readDocuments(root, config, skip, warnings) {
  const dates = gitDates(root);
  const documents = [];
  for (const file of findMarkdown(root, skip).sort()) {
    const { data, body } = splitFrontMatter(readFileSync(path.join(root, file), 'utf8'), file);
    if (data.draft === true) continue;
    const id = file.normalize('NFC');
    const section = config.sections?.filter((s) => s.source && inSource(id, s.source))
      .sort((a, b) => b.source.length - a.source.length)[0];
    let target = data.target !== undefined ? checkTarget(data.target, file) : section?.target;
    if (!target) {
      if (REPO_DOCS.test(path.basename(id))) continue;
      const folder = id.split('/').slice(0, -1).findLast((part) => Object.hasOwn(FOLDERS, part.toLowerCase()));
      const name = path.basename(id, path.extname(id)).toLowerCase();
      target = folder ? FOLDERS[folder.toLowerCase()] : FOLDERS[name] === 'about' ? 'about' : config.sections ? null : 'post';
    }
    if (!target) {
      warnings.push(`${file}: target이 없고 configure.yaml의 sections에도 속하지 않아 뺐습니다`);
      continue;
    }
    const named = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(path.basename(id, path.extname(id)));
    const date = data.date ? String(data.date).slice(0, 10) : named?.[1] ?? dates.get(id) ?? '';
    if (date && !(/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))) {
      throw new Error(`${file}: date는 2026-01-31처럼 적어야 합니다`);
    }
    documents.push({
      file, id, target, data, body, date,
      name: named?.[2] ?? path.basename(id, path.extname(id)),
      tags: [data.tags ?? []].flat().map(String),
    });
  }
  return documents.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** 첫 화면의 구역. source도 tag도 없는 구역은 다른 구역이 가져가지 않은 문서를 보여준다. */
export function makeSections(config, documents) {
  const sections = (config.sections ?? TARGETS.filter((t) => documents.some((d) => d.target === t)).map((target) => ({ target })))
    .map((section) => ({ ...section }));
  const matches = (section, doc) => doc.target === section.target
    && (!section.source || inSource(doc.id, section.source))
    && (!section.tag || doc.tags.includes(String(section.tag)));
  const selective = sections.filter((s) => s.source || s.tag);
  const used = {};
  for (const section of sections) {
    const count = used[section.target] = (used[section.target] ?? 0) + 1;
    const id = section.target === 'post' ? 'blog' : section.target === 'list' ? 'list' : section.target;
    section.id = count === 1 ? id : `${id}-${count}`;
    section.title ??= DEFAULT_TITLES[section.target] ?? '';
    if (section.target === 'list') continue;
    section.documents = documents.filter((doc) => matches(section, doc)
      && (selective.includes(section) || !selective.some((other) => matches(other, doc))));
    if (section.limit) section.documents = section.documents.slice(0, Number(section.limit));
  }
  return sections;
}
