/// <reference types="@cloudflare/workers-types" />

interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Only attempt to serve static assets directly for paths under /assets/
    // or for paths with a file extension (e.g. /favicon.ico, /robots.txt).
    // For all other paths (SPA routes like /callback, /profile, /), serve
    // index.html so React Router can handle routing on the client.
    const isStaticAsset =
      url.pathname.startsWith("/assets/") || url.pathname.includes(".");

    if (isStaticAsset) {
      let response = await env.ASSETS.fetch(request);

      // If the asset was not found or redirected, fall back to index.html
      // (covers Cloudflare's 307 directory redirect for SPA routes).
      if (response.status === 404 || (response.status >= 300 && response.status < 400)) {
        const indexUrl = new URL("/index.html", request.url);
        response = await env.ASSETS.fetch(indexUrl);
      }

      return response;
    }

    // SPA route — serve index.html and let React Router handle it.
    const indexUrl = new URL("/index.html", request.url);
    return env.ASSETS.fetch(indexUrl);
  },
} satisfies ExportedHandler<Env>;