/// <reference types="@cloudflare/workers-types" />

interface Env {
  ASSETS: Fetcher;
  SONG_FILES: R2Bucket;
}

const API_PREFIX = '/api/';
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin ?? '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonBody(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function withCors(response: Response, origin: string | null): Response {
  const headers = corsHeaders(origin);
  return new Response(response.body, {
    status: response.status,
    headers: { ...headers, ...Object.fromEntries(response.headers.entries()) },
  });
}

// ---------------------------------------------------------------------------
// API: file upload to Cloudflare R2
// ---------------------------------------------------------------------------

async function handleUpload(request: Request, env: Env): Promise<Response> {
  console.log('handleUpload::: ', handleUpload);
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) {
    return jsonBody({ success: false, error: { message: 'Unauthorized', status: 401 } }, 401);
  }

  const formData = await request.formData();
  const file = formData.get('file');
  const songId = formData.get('songId');

  if (!(file instanceof File)) {
    return jsonBody({ success: false, error: { message: 'No file provided', status: 400 } }, 400);
  }

  if (file.size > MAX_FILE_SIZE) {
    return jsonBody(
      { success: false, error: { message: 'File too large (max 25 MB)', status: 400 } },
      400,
    );
  }

  const safeName = String(file.name).replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueId = crypto.randomUUID();
  const prefix = songId ? `songs/${String(songId)}/` : 'songs/';
  console.log(`Uploading file: ${file.name}, prefix: ${prefix}, safeName: ${safeName}, uniqueId: ${uniqueId}`);
  const key = `${prefix}${uniqueId}-${safeName}`;

  await env.SONG_FILES.put(key, file, {
    httpMetadata: { contentType: file.type || 'application/octet-stream' },
    customMetadata: {
      originalName: String(file.name),
      uploadedAt: new Date().toISOString(),
      ...(songId ? { songId: String(songId) } : {}),
    },
  });

  return jsonBody({
    success: true,
    data: {
      key,
      url: `${new URL(request.url).origin}/api/files/${encodeURIComponent(key)}`,
      name: String(file.name),
      size: file.size,
      contentType: file.type || 'application/octet-stream',
    },
  });
}

async function handleGetFile(key: string, env: Env): Promise<Response> {
  const object = await env.SONG_FILES.get(key);
  if (!object) {
    return jsonBody({ success: false, error: { message: 'File not found', status: 404 } }, 404);
  }
  const fileName = key.split('/').pop() ?? key;
  return new Response(object.body, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Disposition': `inline; filename="${encodeURIComponent(fileName)}"`,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

async function handleDeleteFile(key: string, env: Env): Promise<Response> {
  await env.SONG_FILES.delete(key);
  return jsonBody({ success: true, data: { key } });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const origin = request.headers.get('Origin');

    // CORS preflight for API routes
    if (request.method === 'OPTIONS' && pathname.startsWith(API_PREFIX)) {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

          console.log('pathname::: ', pathname);
    // API routes take priority over SPA/static serving
    if (pathname.startsWith(API_PREFIX)) {
      try {
        if (pathname === '/api/upload' && request.method === 'POST') {
          return withCors(await handleUpload(request, env), origin);
        }

        const fileMatch = pathname.match(/^\/api\/files\/(.+)$/);
        if (fileMatch) {
          const key = decodeURIComponent(fileMatch[1]);
          if (request.method === 'GET') {
            return withCors(await handleGetFile(key, env), origin);
          }
          if (request.method === 'DELETE') {
            return withCors(await handleDeleteFile(key, env), origin);
          }
        }

        return withCors(
          jsonBody({ success: false, error: { message: 'Not found', status: 404 } }, 404),
          origin,
        );
      } catch (err) {
        return withCors(
          jsonBody({
            success: false,
            error: { message: (err as Error)?.message ?? 'Internal server error', status: 500 },
          }, 500),
          origin,
        );
      }
    }

    // -------------------------------------------------------------------------
    // Static assets / SPA fallback (unchanged behavior)
    // -------------------------------------------------------------------------
    const isStaticAsset =
      url.pathname.startsWith('/assets/') || url.pathname.includes('.');

    if (isStaticAsset) {
      let response = await env.ASSETS.fetch(request);

      // If the asset was not found or redirected, fall back to index.html
      // (covers Cloudflare's 307 directory redirect for SPA routes).
      if (response.status === 404 || (response.status >= 300 && response.status < 400)) {
        const indexUrl = new URL('/index.html', request.url);
        response = await env.ASSETS.fetch(indexUrl);
      }

      return response;
    }

    // SPA route — serve index.html and let React Router handle it.
    const indexUrl = new URL('/index.html', request.url);
    return env.ASSETS.fetch(indexUrl);
  },
} satisfies ExportedHandler<Env>;