import { esc, formatJst } from "./html";
import type { EventRow, Idol, Source } from "./types";

const HANDLE = /^[A-Za-z0-9_.]{1,30}$/;

function layout(siteName: string, title: string, body: string): string {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#1f2937">
<style>
  body { font-family: system-ui, sans-serif; max-width: 720px; margin: 0 auto; padding: 16px; line-height: 1.6; color: #111; }
  header a { color: inherit; text-decoration: none; }
  ul.events { list-style: none; padding: 0; }
  ul.events li { padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
  .meta { color: #6b7280; font-size: 0.85em; }
  button { font-size: 1em; padding: 8px 16px; border-radius: 8px; border: 1px solid #1f2937; background: #1f2937; color: #fff; }
  button.off { background: #fff; color: #1f2937; }
  section { margin-top: 28px; }
  footer { margin-top: 40px; font-size: 0.8em; color: #6b7280; }
</style>
</head>
<body>
<header><a href="/"><strong>${esc(siteName)}</strong></a></header>
${body}
<footer>
  <p>YouTube の情報は、YouTube が公開しているチャンネルの新着フィード、または YouTube API Services を使って取得しています。写真は載せず、タイトルとリンクだけを載せています。</p>
  <p><a href="/privacy">プライバシーポリシー</a></p>
</footer>
</body>
</html>`;
}

export function homePage(siteName: string, idols: Idol[]): string {
  const items = idols.map((i) => `<li><a href="/i/${esc(i.slug)}">${esc(i.name)}</a></li>`).join("");
  return layout(siteName, siteName, `<h1>アイドルを選ぶ</h1><ul>${items}</ul>`);
}

export function idolPage(siteName: string, idol: Idol, events: EventRow[], sources: Source[]): string {
  const list =
    events.length === 0
      ? "<p>まだ新着はありません。</p>"
      : `<ul class="events">${events
          .map(
            (e) => `<li><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a>
<div class="meta">${esc(formatJst(e.published_at))}・${esc(e.label)}</div></li>`,
          )
          .join("")}</ul>`;

  const embeds = sources
    .map((s) => {
      if (s.kind === "x_embed" && HANDLE.test(s.identifier)) {
        return `<h3>${esc(s.label)}</h3>
<a class="twitter-timeline" data-lang="ja" data-height="600" href="https://twitter.com/${esc(s.identifier)}">${esc(s.label)}</a>`;
      }
      if (s.kind === "tiktok_embed" && HANDLE.test(s.identifier)) {
        const u = esc(s.identifier);
        return `<h3>${esc(s.label)}</h3>
<blockquote class="tiktok-embed" cite="https://www.tiktok.com/@${u}" data-unique-id="${u}" data-embed-type="creator" style="max-width:780px;min-width:288px;">
<section><a target="_blank" rel="noopener" href="https://www.tiktok.com/@${u}">@${u}</a></section></blockquote>`;
      }
      return "";
    })
    .join("");
  const hasX = sources.some((s) => s.kind === "x_embed");
  const hasTikTok = sources.some((s) => s.kind === "tiktok_embed");
  const scripts =
    (hasX ? `<script async src="https://platform.twitter.com/widgets.js"></script>` : "") +
    (hasTikTok ? `<script async src="https://www.tiktok.com/embed.js"></script>` : "");

  const links = sources
    .filter((s) => s.kind === "link")
    .map((s) => `<li><a href="${esc(s.identifier)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`)
    .join("");

  const body = `<h1>${esc(idol.name)}</h1>
<p><button id="follow" data-idol="${idol.id}" class="off" hidden>通知を受け取る</button>
<span id="follow-note" class="meta"></span></p>
<section><h2>新着</h2>${list}</section>
${embeds ? `<section><h2>SNS</h2>${embeds}</section>` : ""}
${links ? `<section><h2>リンク</h2><ul>${links}</ul></section>` : ""}
<script src="/app.js" defer></script>
${scripts}`;
  return layout(siteName, `${idol.name} | ${siteName}`, body);
}

export function privacyPage(siteName: string): string {
  return layout(
    siteName,
    `プライバシーポリシー | ${siteName}`,
    `<h1>プライバシーポリシー</h1>
<h2>集める情報</h2>
<ul>
<li>通知を受け取ると決めた端末の、Web Push の宛先（ブラウザが発行する URL と暗号鍵）</li>
<li>その端末がフォローしているアイドル</li>
</ul>
<p>名前、メールアドレス、位置情報は集めません。Cookie や広告のための計測も使いません。</p>
<h2>使い方</h2>
<p>フォローしているアイドルの新着を通知するためだけに使います。ほかの人や会社には渡しません。</p>
<h2>消し方</h2>
<p>アイドルのページで通知を止めるか、ブラウザで通知の許可を取り消すと、宛先の情報を削除します。</p>
<h2>YouTube のデータについて</h2>
<p>このサイトは YouTube が公開しているチャンネルの新着フィード、または YouTube API Services を使って、公開されている動画のタイトル、投稿日時、リンクを取得しています。
YouTube の<a href="https://www.youtube.com/t/terms">利用規約</a>と
Google の<a href="https://policies.google.com/privacy">プライバシーポリシー</a>もあわせてご確認ください。
YouTube から取得したデータは、30 日以内に更新できなかったものを削除します。</p>`,
  );
}

export const manifest = (siteName: string) =>
  JSON.stringify({
    name: siteName,
    short_name: siteName,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1f2937",
    icons: [],
  });

/** ブラウザ側の処理：通知の許可、購読、フォローの登録 */
export const appJs = `
(async () => {
  const btn = document.getElementById("follow");
  const note = document.getElementById("follow-note");
  if (!btn) return;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    note.textContent = "このブラウザは通知に対応していません。iPhone はホーム画面に追加すると使えます（iOS 16.4 以降）。";
    return;
  }
  const idolId = Number(btn.dataset.idol);
  const reg = await navigator.serviceWorker.register("/sw.js");
  const keyRes = await fetch("/api/vapid-public-key");
  if (!keyRes.ok) { note.textContent = "通知はまだ準備中です。"; return; }
  const publicKey = await keyRes.text();

  const render = (on) => {
    btn.hidden = false;
    btn.textContent = on ? "通知を止める" : "通知を受け取る";
    btn.className = on ? "" : "off";
    btn.dataset.on = on ? "1" : "";
  };
  const current = await reg.pushManager.getSubscription();
  if (current) {
    const r = await fetch("/api/follows", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: current.endpoint }) });
    const ids = r.ok ? await r.json() : [];
    render(ids.includes(idolId));
  } else {
    render(false);
  }

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const follow = !btn.dataset.on;
      let sub = await reg.pushManager.getSubscription();
      if (follow && !sub) {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { note.textContent = "通知が許可されませんでした。"; return; }
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      }
      if (!sub) { render(false); return; }
      const res = await fetch("/api/follow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), idolId, follow }) });
      if (!res.ok) { note.textContent = "登録に失敗しました。時間をおいてもう一度お試しください。"; return; }
      const { remaining } = await res.json();
      if (remaining === 0) await sub.unsubscribe();
      render(follow);
      note.textContent = follow ? "新着があったらお知らせします。" : "通知を止めました。";
    } finally {
      btn.disabled = false;
    }
  });

  function b64ToBytes(s) {
    const pad = "=".repeat((4 - (s.length % 4)) % 4);
    const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
})();
`;

/** Service Worker：通知を表示し、押されたらリンク先を開く */
export const swJs = `
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil(self.registration.showNotification(data.title || "新着", { body: data.body || "", data: { url: data.url || "/" } }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data.url));
});
`;
