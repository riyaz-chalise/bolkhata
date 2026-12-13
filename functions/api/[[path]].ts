// Cloudflare Pages Function: Proxies /api/* requests to your hosted BolKhata backend.
// Set BACKEND_API_URL in Cloudflare Pages -> Settings -> Environment Variables.

interface Env {
  BACKEND_API_URL?: string;
}

const DEFAULT_BACKEND_URL = 'https://ais-pre-lmxroinskxtzsehv5ek3ts-580461171693.asia-east1.run.app';

export const onRequest = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const { request, env } = context;
  const backendBase = (env.BACKEND_API_URL || DEFAULT_BACKEND_URL).replace(/\/+$/, '');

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

  try {
    const upstreamRes = await fetch(targetUrl, init);
    const resHeaders = new Headers(upstreamRes.headers);
    resHeaders.set('X-Proxied-By', 'bolkhata-cloudflare-pages');

    const isNullBodyStatus = upstreamRes.status === 204 || upstreamRes.status === 304;
    return new Response(isNullBodyStatus ? null : upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders,
    });
  } catch {
    return new Response(
      JSON.stringify({
        error: 'Unable to reach BolKhata API backend from Cloudflare Pages edge.',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }
};
