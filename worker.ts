interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: Fetcher;
  BACKEND_API_URL?: string;
}

const DEFAULT_BACKEND_URL = 'https://ais-pre-lmxroinskxtzsehv5ek3ts-580461171693.asia-east1.run.app';

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    // Proxy /api/* requests to hosted BolKhata backend
    if (url.pathname.startsWith('/api/')) {
      const backendBase = (env.BACKEND_API_URL || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
      const targetUrl = `${backendBase}${url.pathname}${url.search}`;

      const forwardedHeaders = new Headers(request.headers);
      forwardedHeaders.delete('host');

      const init: RequestInit = {
        method: request.method,
        headers: forwardedHeaders,
        redirect: 'manual',
      };
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = request.body;
      }

      try {
        const upstream = await fetch(targetUrl, init);
        const resHeaders = new Headers(upstream.headers);
        resHeaders.set('X-Proxied-By', 'bolkhata-cloudflare-worker');

        const isNullBodyStatus = upstream.status === 204 || upstream.status === 304;
        return new Response(isNullBodyStatus ? null : upstream.body, {
          status: upstream.status,
          statusText: upstream.statusText,
          headers: resHeaders,
        });
      } catch {
        return new Response(
          JSON.stringify({
            error: 'Unable to reach BolKhata API backend from Cloudflare edge.',
          }),
          {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
    }

    // Serve static SPA assets safely (guarding 204/304 null-body responses)
    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');

    const isNullBodyStatus = assetRes.status === 204 || assetRes.status === 304;
    return new Response(isNullBodyStatus ? null : assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
