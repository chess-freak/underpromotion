// 만든 사이트를 쓰는 폴더.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MARKER = '.underpromotion';

export function createOutput(out, root) {
  const fromOut = path.relative(out, root);
  if (!fromOut || (!fromOut.startsWith('..') && !path.isAbsolute(fromOut))) throw new Error('--out은 문서 폴더 자신이나 그 위 폴더일 수 없습니다');
  if (existsSync(out)) {
    if (readdirSync(out).length && !existsSync(path.join(out, MARKER))) {
      throw new Error(`${out}에 이 빌더가 만들지 않은 파일이 있습니다. 비우거나 --out으로 다른 폴더를 지정하세요`);
    }
    rmSync(out, { recursive: true });
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, MARKER), '');

  const written = new Set();
  const prepare = (file) => {
    const target = path.join(out, file);
    mkdirSync(path.dirname(target), { recursive: true });
    return target;
  };
  return {
    has: (file) => written.has(file),
    write(file, content) {
      if (written.has(file)) throw new Error(`${file}을 만드는 문서가 둘 이상입니다. 문서 이름을 바꾸세요`);
      written.add(file);
      writeFileSync(prepare(file), content);
    },
    /** 파일이나 폴더를 그대로 복사한다. */
    copy: (source, file, options) => cpSync(source, prepare(file), { recursive: true, ...options }),
    pageCount: () => [...written].filter((file) => file.endsWith('.html')).length,
  };
}
