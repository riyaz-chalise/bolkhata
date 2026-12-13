// Cloudflare Pages Function: Proxies /api/* requests to your hosted BolKhata backend.
// Set BACKEND_API_URL in Cloudflare Pages -> Settings -> Environment Variables.

interface Env {
  BACKEND_API_URL?: string;
}

export const onRequest = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const { request, env } = context;
  const backendBase = (env.BACKEND_API_URL || '').replace(/\/+$/, '');

  if (!backendBase) {
    return new Response(
      JSON.stringify({
        error:
          'BACKEND_API_URL is not configured in Cloudflare Pages environment variables.',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${backendBase}${incomingUrl.pathname}${incomingUrl.search}`;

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

  const upstreamRes = await fetch(targetUrl, init);
  const resHeaders = new Headers(upstreamRes.headers);
  resHeaders.set('X-Proxied-By', 'bolkhata-cloudflare-pages');

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders,
  });
};
