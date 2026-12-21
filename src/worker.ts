/// <reference types="@cloudflare/workers-types" />

interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Attempt to serve the requested asset directly
    let response = await env.ASSETS.fetch(request);

    // If the asset is not found (404) or the asset server issues a redirect
    // (e.g. directory trailing-slash redirect → 307), and the path looks like
    // a client-side route (no file extension, not under /assets/), fall back
    // to index.html so React Router can handle the route on the client.
    // This is required for Auth0's /callback route to work on Cloudflare.
    if (
      (response.status === 404 || (response.status >= 300 && response.status < 400)) &&
      !url.pathname.startsWith("/assets/") &&
      !url.pathname.includes(".")
    ) {
      response = await env.ASSETS.fetch(
        new Request(`${new URL(request.url).origin}/index.html`, request)
      );
    }

    return response;
  },
} satisfies ExportedHandler<Env>;