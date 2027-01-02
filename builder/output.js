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

  // 파일마다 무엇이 만들었는지 적어, 겹치면 알려준다.
  const written = new Map();
  const prepare = (file) => {
    const target = path.join(out, file);
    mkdirSync(path.dirname(target), { recursive: true });
    return target;
  };
  return {
    has: (file) => written.has(file),
    /** 이미 쓴 파일을 다시 쓸 수 있게 한다. */
    forget: (file) => written.delete(file),
    write(file, content, source = file) {
      if (written.has(file)) {
        throw new Error(`${file}을 만드는 곳이 둘 이상입니다: ${written.get(file)}, ${source}. 문서 이름을 바꾸거나 문서 옆의 yaml에 다른 link를 적으세요`);
      }
      written.set(file, source);
      writeFileSync(prepare(file), content);
    },
    /** 파일이나 폴더를 그대로 복사한다. */
    copy: (source, file, options) => cpSync(source, prepare(file), { recursive: true, ...options }),
    pageCount: () => [...written.keys()].filter((file) => file.endsWith('.html')).length,
  };
}
