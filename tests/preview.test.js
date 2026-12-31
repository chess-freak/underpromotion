import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../builder/cli.js', import.meta.url));

/** 미리보기 서버를 띄우고 주소를 돌려준다. 테스트가 끝나면 끈다. */
async function serve(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'underpromotion-preview-'));
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(root, name), content);
  const child = spawn(process.execPath, [cli, 'preview', root, '--port', '4500'], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => {
    child.kill();
    rmSync(root, { recursive: true, force: true });
  });
  return new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', (data) => {
      output += data;
      const match = /(http:\/\/localhost:\d+)\//.exec(output);
      if (match) resolve(match[1].replace('localhost', '127.0.0.1'));
    });
    child.on('exit', (code) => reject(new Error(`미리보기가 끝났습니다: ${code}`)));
  });
}

test('미리보기는 영상의 일부만 요청해도 답한다', async (t) => {
  const url = await serve(t, { '소개.md': '![영상](clip.mp4)', 'clip.mp4': '0123456789' });
  const get = async (range) => {
    const response = await fetch(`${url}/clip.mp4`, range ? { headers: { range } } : {});
    return [response.status, response.headers.get('content-range'), response.headers.get('content-length'), await response.text()];
  };
  assert.deepEqual(await get(), [200, null, '10', '0123456789']);
  assert.deepEqual(await get('bytes=0-1'), [206, 'bytes 0-1/10', '2', '01']);
  assert.deepEqual(await get('bytes=7-'), [206, 'bytes 7-9/10', '3', '789']);
  assert.deepEqual(await get('bytes=-4'), [206, 'bytes 6-9/10', '4', '6789']);
  assert.deepEqual(await get('bytes=8-100'), [206, 'bytes 8-9/10', '2', '89']);
  assert.deepEqual(await get('bytes=10-'), [416, 'bytes */10', '0', '']);
  // 모르는 모양은 무시하고 전체를 보낸다.
  assert.deepEqual(await get('bytes=0-1,4-5'), [200, null, '10', '0123456789']);
});
