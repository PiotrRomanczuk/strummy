import http from 'node:http';
import net from 'node:net';

/**
 * A pass-through proxy in front of `npm run dev` for the iOS Simulator audit.
 * Every HTML page gets one extra <script src="/__audit/agent.js">; requests
 * under /__audit/ are answered here. Everything else, websockets (HMR)
 * included, goes to the dev server untouched — the page is the real app.
 */
export type TickBody = { path: string; measurement: unknown; device?: unknown };
export type Action =
  | { do: 'goto'; url: string }
  | { do: 'measure' }
  | { do: 'login'; email: string; password: string }
  | { do: 'done' };

type Options = {
  port: number;
  targetPort: number;
  agentJs: string;
  onTick: (body: TickBody) => Action;
};

const AGENT_TAG = '<script src="/__audit/agent.js"></script>';

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function handleAudit(req: http.IncomingMessage, res: http.ServerResponse, o: Options) {
  if (req.url === '/__audit/agent.js') {
    if (process.env.MOBILE_AUDIT_DEBUG) console.log('[agent] served');
    res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
    res.end(o.agentJs);
    return;
  }
  if (req.url === '/__audit/tick' && req.method === 'POST') {
    const action = o.onTick(JSON.parse(await readBody(req)) as TickBody);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(action));
    return;
  }
  res.writeHead(404).end();
}

function forward(req: http.IncomingMessage, res: http.ServerResponse, o: Options) {
  const headers = { ...req.headers, 'accept-encoding': 'identity' };
  const upstream = http.request(
    { host: '127.0.0.1', port: o.targetPort, method: req.method, path: req.url, headers },
    (up) => {
      // Next builds absolute redirects from its own port: keep Safari on the proxy.
      if (up.headers.location) {
        up.headers.location = up.headers.location.replace(
          new RegExp(`//(localhost|127\\.0\\.0\\.1):${o.targetPort}`),
          `//localhost:${o.port}`
        );
      }
      const isHtml = String(up.headers['content-type'] ?? '').includes('text/html');
      if (!isHtml) {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
        return;
      }
      const chunks: Buffer[] = [];
      up.on('data', (c: Buffer) => chunks.push(c));
      up.on('end', () => {
        const html = Buffer.concat(chunks).toString('utf8');
        const body = html.includes('</body>')
          ? html.replace('</body>', `${AGENT_TAG}</body>`)
          : html + AGENT_TAG;
        const out = { ...up.headers };
        delete out['content-length'];
        delete out['content-encoding'];
        res.writeHead(up.statusCode ?? 200, out);
        res.end(body);
      });
    }
  );
  upstream.on('error', () => res.writeHead(502).end('dev server not reachable'));
  req.pipe(upstream);
}

function tunnelUpgrade(req: http.IncomingMessage, socket: net.Socket, head: Buffer, port: number) {
  const up = net.connect(port, '127.0.0.1', () => {
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    up.write(lines.join('\r\n') + '\r\n\r\n');
    up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
}

export function startAuditProxy(o: Options): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith('/__audit/')) void handleAudit(req, res, o);
    else forward(req, res, o);
  });
  server.on('upgrade', (req, socket, head) =>
    tunnelUpgrade(req, socket as net.Socket, head, o.targetPort)
  );
  return new Promise((resolve) => server.listen(o.port, () => resolve(server)));
}
