// Only handle public page navigations. Never cache sessions, responses or test data.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(admin|api|__|_next)(\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Offline | SarkariResultsNow</title>
    <style>body{font:16px system-ui;text-align:center;margin:18vh auto;padding:24px}h1{color:#A92E2E;font-size:22px}a{display:inline-block;background:#A92E2E;color:white;padding:12px 24px;border-radius:10px}</style>
    <h1>SarkariResultsNow</h1><p>You're offline. Reconnect to see the latest updates.</p>
    <a href="">Try again</a></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  )));
});
