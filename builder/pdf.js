// list: collection 페이지를 PDF로 만들어 둔다. 설치된 Chrome을 그대로 써서, 읽는 사람의 브라우저와 상관없이 같은 파일을 받는다.
import { execFile } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

// 글꼴과 모듈이 아닌 스크립트만 쓰므로 주요한 형식만 적는다.
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

/** CHROME_PATH를 적었으면 그것을, 아니면 흔히 설치되는 자리에서 찾는다. 없으면 null */
export function findChrome(env = process.env) {
  const inPath = (name) => String(env.PATH ?? '').split(path.delimiter).map((dir) => path.join(dir, name));
  const candidates = env.CHROME_PATH !== undefined ? [env.CHROME_PATH] : [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'].flatMap(inPath),
    ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)
      .map((dir) => path.join(dir, 'Google/Chrome/Application/chrome.exe')),
  ];
  return candidates.find((file) => file && existsSync(file)) ?? null;
}

/** 만든 사이트를 잠깐 띄우고, jobs의 { url, query, file }마다 인쇄해 out에 저장한다.
    두 번 해도 만들지 못한 job은 error를 붙여 돌려준다. */
export async function writePdfs(chrome, { out, base, jobs }) {
  const server = createServer((request, response) => {
    let name = '';
    try { name = decodeURIComponent(request.url.split('?')[0]); } catch { /* 아래에서 404 */ }
    let file = path.join(out, name.startsWith(`${base}/`) ? name.slice(base.length) : name);
    if (name.endsWith('/')) file = path.join(file, 'index.html');
    if (!file.startsWith(out + path.sep) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const profiles = mkdtempSync(path.join(tmpdir(), 'underpromotion-pdf-'));
  const queue = [...jobs];
  const failed = [];
  const print = async ({ url, query, file }, profile) => {
    const target = path.join(out, file);
    try {
      await promisify(execFile)(chrome, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(profiles, profile)}`,
        '--no-pdf-header-footer', '--virtual-time-budget=10000', `--print-to-pdf=${target}`,
        `http://127.0.0.1:${server.address().port}${base}${url}?pdf=${query}`], { timeout: 90000 });
      if (!existsSync(target)) throw new Error('Chrome이 파일을 만들지 않았습니다');
    } catch (error) {
      // 만들다 만 파일은 남기지 않는다.
      rmSync(target, { force: true });
      throw error;
    }
  };
  // Chrome은 프로필 폴더를 함께 쓰지 못해 일꾼마다 따로 둔다. 다시 할 때도 새 폴더를 쓴다.
  const work = async (worker) => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      await print(job, `${worker}`).catch(() => print(job, `${worker}-retry`)).catch((error) => failed.push({ ...job, error }));
    }
  };
  try {
    // 메모리를 생각해 한꺼번에 넷까지만 띄운다.
    await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, (_, worker) => work(worker)));
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(profiles, { recursive: true, force: true, maxRetries: 3 });
  }
  return failed;
}
