import { beforeEach, describe, expect, it } from 'vitest';
import { apply } from '../index.js';

/** Minimal host: registers the browser routes and answers them like the web server would. */
function mountRoutes() {
  const routes = new Map();
  const webServer = {
    getOrigin: () => 'http://127.0.0.1:1',
    register: (route) => {
      routes.set(route.path, route.handler);
      return () => routes.delete(route.path);
    },
  };
  const ctx = {
    logger: { warn() {}, info() {}, error() {} },
    on: () => () => {},
    effect: (fn) => {
      const dispose = fn();
      return () => {
        if (typeof dispose === 'function') dispose();
      };
    },
    inject: (_services, callback) => callback(ctx),
    get: (service) => (service === 'webServer' ? webServer : undefined),
  };
  ctx.webServer = webServer;
  apply(ctx, { hubUrl: '', instanceId: 'default' });
  return routes;
}

function request({ url = '/', method = 'GET', body = '', remoteAddress = '127.0.0.1', headers = {} } = {}) {
  const chunks = body === '' ? [] : [Buffer.from(body, 'utf8')];
  return {
    url,
    method,
    headers: { 'content-type': 'application/json', ...headers },
    socket: { remoteAddress },
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk;
    },
  };
}

function response() {
  const state = { status: 0, text: '' };
  return {
    state,
    writeHead(status) {
      state.status = status;
    },
    setHeader() {},
    end(text = '') {
      state.text = text;
    },
    write(text) {
      state.text += text;
    },
  };
}

async function call(routes, path, options) {
  const handler = routes.get(path);
  if (handler === undefined) throw new Error(`no route ${path}`);
  const res = response();
  await handler(request(options), res);
  return { status: res.state.status, body: res.state.text === '' ? null : JSON.parse(res.state.text) };
}

describe('browser routes', () => {
  let routes;
  beforeEach(() => {
    routes = mountRoutes();
  });

  it('registers every route the panel calls', () => {
    for (const path of ['state', 'health', 'config', 'agents', 'select', 'memory', 'preview']) {
      expect(routes.has(`/plugins/agent-memory/${path}`)).toBe(true);
    }
  });

  it('refuses a request that did not come from loopback', async () => {
    const { status } = await call(routes, '/plugins/agent-memory/state', {
      url: '/plugins/agent-memory/state',
      remoteAddress: '10.1.2.3',
    });
    expect(status).toBe(403);
  });

  it('refuses a cross-site request even from loopback', async () => {
    const { status } = await call(routes, '/plugins/agent-memory/state', {
      url: '/plugins/agent-memory/state',
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(status).toBe(403);
  });

  it('answers methods other than POST on the config route', async () => {
    const { status, body } = await call(routes, '/plugins/agent-memory/config', {
      url: '/plugins/agent-memory/config',
      method: 'GET',
    });
    expect(status).toBe(405);
    expect(body.error).toBe('POST required');
  });

  it('rejects a body that is not JSON', async () => {
    const { status } = await call(routes, '/plugins/agent-memory/config', {
      url: '/plugins/agent-memory/config',
      method: 'POST',
      body: 'not json',
    });
    expect(status).toBe(400);
  });

  it('rejects an oversized body before parsing it', async () => {
    const { status, body } = await call(routes, '/plugins/agent-memory/config', {
      url: '/plugins/agent-memory/config',
      method: 'POST',
      body: 'x'.repeat(70 * 1024),
    });
    expect(status).toBe(400);
    expect(body.error).toContain('too large');
  });

  it('rejects an unknown memory layer', async () => {
    const { status } = await call(routes, '/plugins/agent-memory/memory', {
      url: '/plugins/agent-memory/memory?layer=L9',
    });
    expect(status).toBe(400);
  });
});
