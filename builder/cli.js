#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { build } from './build.js';
import { preview } from './preview.js';

const usage = `사용법
  underpromotion build [문서 폴더] [--out _site] [--url https://이름.github.io] [--base /저장소]
  underpromotion preview [문서 폴더] [--port 4000]`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', default: '_site' },
      url: { type: 'string', default: '' },
      base: { type: 'string', default: '' },
      port: { type: 'string', default: '4000' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [command, root = '.'] = positionals;
  if (values.help) console.log(usage);
  else if (command === 'build') {
    const { pages, warnings, failures } = await build({ root, ...values, pdf: true });
    // GitHub Actions에서는 실행 결과 화면에도 보이게 한다.
    const annotate = (w) => process.env.GITHUB_ACTIONS && failures.includes(w);
    warnings.forEach((w) => console.warn(annotate(w) ? `::warning::${w}` : `주의: ${w}`));
    console.log(`${pages}개 페이지를 ${values.out}에 만들었습니다`);
  } else if (command === 'preview') await preview({ root, port: Number(values.port) });
  else {
    console.error(usage);
    process.exitCode = 1;
  }
} catch (error) {
  error.warnings?.forEach((w) => console.warn(`주의: ${w}`));
  console.error(`오류: ${error.message}`);
  process.exitCode = 1;
}
