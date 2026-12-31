// 문서를 고칠 때마다 다시 만들고 브라우저를 새로고침하는 미리보기 서버.
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from './build.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogv': 'video/ogg', '.mov': 'video/quicktime', '.pdf': 'application/pdf', '.woff2': 'font/woff2' };
const RELOAD = '<script>new EventSource("/__reload").onmessage = () => location.reload()</script>';

// Range 헤더에서 보낼 구간을 읽는다. 없거나 모르는 모양이면 null(전체), 파일 밖이면 false.
function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const [, first, last] = match;
  // bytes=-500은 마지막 500바이트다.
  const start = first ? Number(first) : Math.max(size - Number(last), 0);
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (first && last && Number(last) < start) return null;
  return start < size && start <= end ? { start, end } : false;
}

export async function preview({ root = '.', port = 4000 }) {
  const temp = mkdtempSync(path.join(tmpdir(), 'underpromotion-'));
  // 보여주는 폴더. 만드는 동안에도 요청에 답할 수 있게, 새 폴더에 다 만든 뒤에 바꾼다.
  let out = path.join(temp, 'site-0');
  let count = 0;
  const clients = new Set();
  const rebuild = async () => {
    const next = path.join(temp, `site-${++count}`);
    try {
      const { warnings } = await build({ root, out: next, pdf: true });
      const previous = out;
      out = next;
      rmSync(previous, { recursive: true, force: true });
      warnings.forEach((w) => console.warn(`주의: ${w}`));
      clients.forEach((client) => client.write('data: reload\n\n'));
    } catch (error) {
      rmSync(next, { recursive: true, force: true });
      error.warnings?.forEach((w) => console.warn(`주의: ${w}`));
      console.error(`오류: ${error.message}`);
    }
  };
  await rebuild();

  const server = createServer((request, response) => {
    if (request.url === '/__reload') {
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      response.write('\n');
      clients.add(response);
      request.on('close', () => clients.delete(response));
      return;
    }
    let name;
    try { name = decodeURIComponent(request.url.split('?')[0]); } catch { name = '/404.html'; }
    let file = path.join(out, name.endsWith('/') ? `${name}index.html` : name);
    if (!name.endsWith('/') && file.startsWith(out + path.sep) && existsSync(path.join(file, 'index.html'))) {
      return response.writeHead(301, { location: `${encodeURI(name)}/` }).end();
    }
    let status = 200;
    if (!file.startsWith(out + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
      status = 404;
      file = path.join(out, '404.html');
    }
    if (!existsSync(file)) return response.writeHead(404).end();
    const headers = { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' };
    if (file.endsWith('.html')) return response.writeHead(status, headers).end(readFileSync(file, 'utf8') + RELOAD);
    // 영상은 일부만 요청할 수 있어야 Safari에서 재생되고, 원하는 위치로 넘길 수 있다.
    const { size } = statSync(file);
    const range = status === 200 ? parseRange(request.headers.range, size) : null;
    if (range === false) return response.writeHead(416, { 'content-range': `bytes */${size}`, 'content-length': 0 }).end();
    headers['accept-ranges'] = 'bytes';
    headers['content-length'] = range ? range.end - range.start + 1 : size;
    if (range) headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
    response.writeHead(range ? 206 : status, headers);
    createReadStream(file, range ?? {}).on('error', () => response.destroy()).pipe(response);
  });
  // 다른 프로그램이 쓰는 포트면 다음 번호를 쓴다.
  const listen = (number) => new Promise((resolve, reject) => {
    const fail = (error) => { server.off('listening', done); reject(error); };
    const done = () => { server.off('error', fail); resolve(); };
    server.once('error', fail).once('listening', done).listen(number, '127.0.0.1');
  });
  for (let number = port; ; number += 1) {
    try {
      await listen(number);
      if (number !== port) console.log(`${port}번 포트는 사용 중이라 ${number}번을 씁니다`);
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || number >= port + 20) throw error;
    }
  }

  let timer;
  let queue = Promise.resolve();
  watch(root, { recursive: true }, (_, file) => {
    if (file && /(^|[\\/])(\.git|node_modules|_site)([\\/]|$)/.test(file)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { queue = queue.then(rebuild); }, 150);
  });
  process.on('exit', () => rmSync(temp, { recursive: true, force: true }));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit());
  console.log(`http://localhost:${server.address().port}/ 에서 미리 볼 수 있습니다 (끝내기: Ctrl+C)`);
}
