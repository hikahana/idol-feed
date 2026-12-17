import { runScheduled } from "./collect";
import { appJs, homePage, idolPage, manifest, privacyPage, swJs } from "./pages";
import * as store from "./store";
import type { Env } from "./types";

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "GET") {
      if (path === "/") return html(homePage(env.SITE_NAME, await store.listIdols(env.DB)));
      if (path === "/privacy") return html(privacyPage(env.SITE_NAME));
      if (path === "/manifest.webmanifest")
        return new Response(manifest(env.SITE_NAME), { headers: { "Content-Type": "application/manifest+json" } });
      if (path === "/app.js") return new Response(appJs, { headers: { "Content-Type": "text/javascript" } });
      if (path === "/sw.js") return new Response(swJs, { headers: { "Content-Type": "text/javascript" } });
      if (path === "/api/vapid-public-key") {
        return env.VAPID_PUBLIC_KEY ? new Response(env.VAPID_PUBLIC_KEY) : new Response("not configured", { status: 503 });
      }
      const m = path.match(/^\/i\/([a-z0-9-]+)$/);
      if (m) {
        const idol = await store.getIdolBySlug(env.DB, m[1]);
        if (!idol) return html("見つかりません", 404);
        const [events, sources] = await Promise.all([
          store.recentEvents(env.DB, idol.id),
          store.listSources(env.DB, idol.id),
        ]);
        return html(idolPage(env.SITE_NAME, idol, events, sources));
      }
    }

    if (request.method === "POST") {
      if (path === "/api/follow") return follow(request, env);
      if (path === "/api/follows") {
        const body = await readJson<{ endpoint?: unknown }>(request);
        if (!body || typeof body.endpoint !== "string") return json({ error: "bad request" }, 400);
        return json(await store.followedIdolIds(env.DB, body.endpoint));
      }
    }

    return html("見つかりません", 404);
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runScheduled(env).then((r) => console.log("scheduled", JSON.stringify(r))));
  },
} satisfies ExportedHandler<Env>;

async function readJson<T>(request: Request): Promise<T | null> {
  const len = Number(request.headers.get("Content-Length") ?? "0");
  if (len > 8 * 1024) return null;
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function follow(request: Request, env: Env): Promise<Response> {
  const body = await readJson<{
    subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    idolId?: unknown;
    follow?: unknown;
  }>(request);
  const sub = body?.subscription;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("https://") ||
    endpoint.length > 1024 ||
    typeof p256dh !== "string" ||
    typeof auth !== "string" ||
    typeof body?.idolId !== "number" ||
    typeof body?.follow !== "boolean"
  ) {
    return json({ error: "bad request" }, 400);
  }
  const idol = await store.getIdol(env.DB, body.idolId);
  if (!idol) return json({ error: "unknown idol" }, 404);

  const current = new Set(await store.followedIdolIds(env.DB, endpoint));
  if (body.follow) current.add(idol.id);
  else current.delete(idol.id);

  if (current.size === 0) {
    await store.deleteSubscription(env.DB, endpoint);
  } else {
    await store.saveSubscription(env.DB, { endpoint, p256dh, auth }, [...current], new Date().toISOString());
  }
  return json({ remaining: current.size });
}
