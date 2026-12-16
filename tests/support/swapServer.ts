// 같은 주소에서 내용물만 바꾸는 작은 서버 (설계서 N8-1·N8-2). 서비스 워커 시험은 "주소가 그대로인 채 배포가 바뀌는" 상황을 만들어야 한다.
//  · setRoot(dir): 이 폴더의 파일을 낸다(바꾸면 다음 요청부터 새 폴더). 없는 경로는 index.html (한 페이지 앱)
//  · setSwSuffix(text): /sw.js 끝에 글자를 덧붙여 서비스 워커 파일이 "바뀐 것"처럼 보이게 한다(2.x 사이의 업데이트 시험)
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon',
};

export type SwapServer = {
  url: string;
  setRoot: (dir: string) => void;
  setSwSuffix: (text: string) => void;
  close: () => Promise<void>;
};

export async function startSwapServer(root: string): Promise<SwapServer> {
  let current = root;
  let swSuffix = '';
  const server: Server = createServer((req, res) => {
    void (async () => {
      const path = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
      const wanted = normalize(join(current, path === '/' ? 'index.html' : path));
      const inside = wanted === current || wanted.startsWith(current + sep);
      let file = inside ? wanted : join(current, 'index.html');
      let body: Buffer;
      try {
        body = await readFile(file);
      } catch {
        file = join(current, 'index.html');
        try {
          body = await readFile(file);
        } catch {
          res.writeHead(404).end();
          return;
        }
      }
      if (path === '/sw.js' && swSuffix) body = Buffer.concat([body, Buffer.from(swSuffix)]);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('서버 주소를 알 수 없습니다');
  return {
    url: `http://127.0.0.1:${address.port}`,
    setRoot: (dir) => { current = dir; },
    setSwSuffix: (text) => { swSuffix = text; },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
