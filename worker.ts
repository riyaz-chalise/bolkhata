interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: Fetcher;
  BACKEND_API_URL?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    // Proxy /api/* requests to hosted BolKhata backend
    if (url.pathname.startsWith('/api/')) {
      const backendBase = (env.BACKEND_API_URL || '').replace(/\/+$/, '');
      if (!backendBase) {
        return new Response(
          JSON.stringify({
            error:
              'BACKEND_API_URL is not configured in Cloudflare Workers environment variables.',
          }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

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

      const upstream = await fetch(targetUrl, init);
      const resHeaders = new Headers(upstream.headers);
      resHeaders.set('X-Proxied-By', 'bolkhata-cloudflare-worker');

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: resHeaders,
      });
    }

    // Serve static SPA assets with security headers
    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');

    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
