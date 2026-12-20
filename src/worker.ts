/// <reference types="@cloudflare/workers-types" />

interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Attempt to serve the requested asset directly
    let response = await env.ASSETS.fetch(request);

    // If the asset is not found and the path looks like a client-side route
    // (no file extension, not under /assets/), fall back to index.html
    // so React Router can handle the route on the client.
    if (
      response.status === 404 &&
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