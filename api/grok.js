// Vercel Edge Function — multi-provider API proxy
// /v1/*          → xAI (default)
// /xai/v1/*      → xAI
// /openai/v1/*   → OpenAI
export const config = { runtime: 'edge' };

const PROVIDERS = {
  xai:    'https://api.x.ai',
  openai: 'https://api.openai.com',
};

const DEFAULT = 'xai';

export default async function handler(request) {
  const url = new URL(request.url);
  let path = url.pathname;

  // Determine upstream provider from the path prefix
  let provider = DEFAULT;
  const m = path.match(/^\/(xai|openai)\/v1\/(.+)/);
  if (m) {
    provider = m[1];
    path = `/v1/${m[2]}`;
  }

  const targetUrl = PROVIDERS[provider] + path + url.search;

  // --- CORS preflight ---
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  // --- Forward ---
  const proxyHeaders = new Headers(request.headers);
  proxyHeaders.delete('host');

  let response;
  try {
    response = await fetch(targetUrl, {
      method: request.method,
      headers: proxyHeaders,
      body: ['GET', 'HEAD'].includes(request.method) ? null : request.body,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: { message: `Proxy error: ${err.message}` } }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      },
    );
  }

  // --- Return with CORS ---
  const resHeaders = new Headers(response.headers);
  resHeaders.set('Access-Control-Allow-Origin', '*');
  resHeaders.set('Access-Control-Expose-Headers', '*');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: resHeaders,
  });
}
