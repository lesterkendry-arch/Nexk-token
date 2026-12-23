import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";
import { assessPublicIndicator, groupAlertsByDate, parsePublicIndicator } from "../fraud-center.js";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const view = (await import("../api/_fraud-center-view.js")).default;
const client = await readFile(new URL("../fraud-center.js", import.meta.url), "utf8");

test("public entry uses the requested name and opens the center with Google verification", () => {
  assert.match(page, /onclick="entrarJuegosProximamente\(\)">Centro Antifraude<\/button>/);
  assert.match(page, /data-portal-section="game" onclick="abrirSeccionPortal\('game'\)" aria-current="page">Centro Antifraude<\/button>/);
  assert.match(page, /window\.abrirSeccionPortal = async function\(section\) \{\s*if \(!\['game', 'wallet'\]\.includes\(section\)\) return;\s*if \(section === 'game'\) return window\.abrirCentroAlertas\?\.\(\);/);
  assert.match(page, /window\.entrarJuegosProximamente = \(\) => window\.abrirSeccionPortal\('game'\)/);
  assert.match(page, /window\.verificarAccesoCentroAlertas = async function\(\)/);
  assert.match(page, /prompt: 'select_account'/);
  assert.match(page, /fetch\('\/api\/fraud-center-access'/);
  assert.match(client, /fetch\("\/api\/fraud-center-view"/);
  assert.doesNotMatch(client, /fraud-center-view\.html/);
  assert.match(client, /¡Caíste por chismoso!/);
  const accessFlow = client.slice(client.indexOf("async function openFraudCenter"));
  assert.ok(accessFlow.indexOf("await window.verificarAccesoCentroAlertas()") < accessFlow.indexOf("await loadView()"));
  assert.doesNotMatch(page + view, /privateGamePassword|privateGameFrame|game-gate/);
  assert.match(view, /Alertas sobre nuevas modalidades de estafa/);
});

test("each module opens as its own screen and returns to the dashboard", () => {
  for (const pageName of ["home", "alerts", "search", "cases", "network", "photo", "history"]) {
    assert.match(view, new RegExp(`data-fraud-page="${pageName}"`));
  }
  assert.match(view, /data-fraud-open="search"/);
  assert.match(view, /data-fraud-back/);
  assert.match(client, /function showFraudPage\(pageName\)/);
  assert.match(client, /showFraudPage\("home"\)/);
  assert.doesNotMatch(client, /data-fraud-tab="\$\{?button/);
});

test("the investigation scope is domains and URLs, with warned manual public-photo search", () => {
  assert.match(view, /Buscar un dominio o enlace/);
  assert.match(view, /no prueban culpabilidad/);
  assert.match(view, /El archivo no se sube desde esta aplicación/);
  assert.match(view, /cargas manualmente/);
  assert.match(view, /fraudPhotoPublicSearch[^>]+disabled/);
  assert.match(view, /https:\/\/lens\.google\.com\//);
  assert.match(view, /https:\/\/tineye\.com\//);
  assert.match(view, /data-fraud-page="history"/);
  assert.match(view, /Historial local/);
  assert.match(client, /fetch\("\/api\/scam-alerts"/);
  assert.match(client, /unavailableSources/);
  assert.doesNotMatch(client, /fetch\([^)]*report\.url|FormData|face.recognition|facial/i);
});

test("alert graph groups only dated public items and preserves real counts", () => {
  assert.deepEqual(groupAlertsByDate([
    { publishedAt: "2026-12-22T12:00:00Z" },
    { publishedAt: "2026-12-22T19:00:00Z" },
    { publishedAt: "2026-12-20T08:00:00Z" },
    { publishedAt: "not a date" },
  ]), [
    { date: "2026-12-20", timestamp: Date.parse("2026-12-20T00:00:00Z"), count: 1 },
    { date: "2026-12-22", timestamp: Date.parse("2026-12-22T00:00:00Z"), count: 2 },
  ]);
});

test("domain parsing accepts public HTTP(S) domains and normalizes www", () => {
  assert.equal(parsePublicIndicator("www.example.com/path").host, "example.com");
  assert.equal(parsePublicIndicator("https://shop.example.org").url.protocol, "https:");
  assert.equal(parsePublicIndicator("http://example.net").url.protocol, "http:");
});

test("domain parsing rejects non-web URLs, credentials, and local/private targets", () => {
  for (const value of [
    "ftp://example.com",
    "https://user:pass@example.com",
    "localhost",
    "printer.local",
    "http://127.0.0.1",
    "http://10.2.3.4",
    "http://192.168.1.4",
    "https://intranet",
    "not a url",
    "person@example.com",
    "+5511999999999",
  ]) {
    assert.throws(() => parsePublicIndicator(value), value);
  }
});

test("heuristic assessment describes signals without declaring guilt or safety", () => {
  const result = assessPublicIndicator("http://secure-login.example.com");
  assert.equal(result.level, "review");
  assert.ok(result.signals.length >= 2);
  assert.ok(result.signals.some((signal) => signal.includes("HTTP")));
  assert.ok(result.signals.some((signal) => signal.includes("palabras")));
  assert.match(client, /no demuestra que el sitio sea legítimo ni que esté libre de amenazas/);
});

function makeResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; },
  };
}

async function loadAlertsRoute(feedXmlByUrl) {
  const context = vm.createContext({
    URL,
    Date,
    AbortSignal,
    fetch: async (url) => ({
      ok: true,
      async text() { return feedXmlByUrl.get(url) || "<rss><channel></channel></rss>"; },
    }),
  });
  const source = await readFile(new URL("../api/scam-alerts.js", import.meta.url), "utf8");
  const routeModule = new vm.SourceTextModule(source, { context });
  await routeModule.link(() => {
    throw new Error("The alerts endpoint must not load other modules.");
  });
  await routeModule.evaluate();
  return routeModule.namespace.default;
}

test("alerts endpoint serves sanitized items from fixed CERT.br feeds", async () => {
  const feedXmlByUrl = new Map([
    ["https://cert.br/rss/certbr-rss.xml", `
      <rss><channel><item>
        <title><![CDATA[Alerta &amp; prevenção]]></title>
        <link>https://cert.br/alerta/1</link>
        <pubDate>Tue, 22 Dec 2026 12:00:00 GMT</pubDate>
        <description><![CDATA[<p>Boletim público.</p>]]></description>
      </item><item><title>Link não seguro</title><link>javascript:alert(1)</link></item></channel></rss>`],
  ]);
  const route = await loadAlertsRoute(feedXmlByUrl);
  const response = makeResponse();
  await route({ method: "GET" }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.items.length, 1);
  assert.equal(response.body.items[0].title, "Alerta & prevenção");
  assert.equal(response.body.items[0].summary, "Boletim público.");
  assert.equal(response.body.items[0].link, "https://cert.br/alerta/1");
  assert.equal(response.body.sources.length, 2);
});

test("alerts endpoint only accepts GET requests", async () => {
  const route = await loadAlertsRoute(new Map());
  const response = makeResponse();
  await route({ method: "POST" }, response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.body.error, "Método no permitido.");
});

async function loadAdminAccessRoute(user) {
  const context = vm.createContext({});
  const helpers = {
    HttpError: class HttpError extends Error {
      constructor(status, message) { super(message); this.status = status; }
    },
    requireUser: async (request) => {
      if (!request.headers?.authorization?.startsWith("Bearer ")) {
        throw new helpers.HttpError(401, "Inicia sesión para continuar.");
      }
      return user;
    },
    sendJson: (response, status, body) => {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      return response.status(status).json(body);
    },
  };
  const lib = new vm.SyntheticModule(Object.keys(helpers), function () {
    for (const [name, value] of Object.entries(helpers)) this.setExport(name, value);
  }, { context });
  const source = await readFile(new URL("../api/fraud-center-access.js", import.meta.url), "utf8");
  const route = new vm.SourceTextModule(source, { context });
  await route.link((specifier) => {
    if (specifier === "./_lib.js") return lib;
    throw new Error(`Unexpected dependency: ${specifier}`);
  });
  await route.evaluate();
  return { handler: route.namespace.default, HttpError: helpers.HttpError };
}

async function loadProtectedViewRoute(user) {
  const context = vm.createContext({});
  const helpers = {
    HttpError: class HttpError extends Error {
      constructor(status, message) { super(message); this.status = status; }
    },
    requireUser: async (request) => {
      if (!request.headers?.authorization?.startsWith("Bearer ")) {
        throw new helpers.HttpError(401, "Inicia sesión para continuar.");
      }
      return user;
    },
    sendJson: (response, status, body) => {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      return response.status(status).json(body);
    },
  };
  const lib = new vm.SyntheticModule(Object.keys(helpers), function () {
    for (const [name, value] of Object.entries(helpers)) this.setExport(name, value);
  }, { context });
  const content = new vm.SyntheticModule(["default"], function () {
    this.setExport("default", "<main>vista solo para administrador</main>");
  }, { context });
  const source = await readFile(new URL("../api/fraud-center-view.js", import.meta.url), "utf8");
  const route = new vm.SourceTextModule(source, { context });
  await route.link((specifier) => {
    if (specifier === "./_lib.js") return lib;
    if (specifier === "./_fraud-center-view.js") return content;
    throw new Error(`Unexpected dependency: ${specifier}`);
  });
  await route.evaluate();
  return route.namespace.default;
}

test("admin access requires the existing administrator UID and verified email", async () => {
  const { handler } = await loadAdminAccessRoute({
    uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  });
  const response = makeResponse();
  await handler({ method: "GET", headers: { authorization: "Bearer signed-id-token" } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(response.body)), { authorized: true });
});

test("other accounts and unverified accounts are denied without revealing the admin identity", async () => {
  for (const user of [
    { uid: "another-account", email_verified: true, firebase: { sign_in_provider: "google.com" } },
    { uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2", email_verified: false, firebase: { sign_in_provider: "google.com" } },
    { uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2", email_verified: true, firebase: { sign_in_provider: "password" } },
  ]) {
    const { handler } = await loadAdminAccessRoute(user);
    const response = makeResponse();
    await handler({ method: "GET", headers: { authorization: "Bearer signed-id-token" } }, response);
    assert.equal(response.statusCode, 403);
    assert.deepEqual(JSON.parse(JSON.stringify(response.body)), { authorized: false });
    assert.doesNotMatch(JSON.stringify(response.body), /ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2/);
  }
});

test("admin access rejects unauthenticated and non-GET requests", async () => {
  const { handler } = await loadAdminAccessRoute({
    uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  });
  const noAuth = makeResponse();
  await handler({ method: "GET", headers: {} }, noAuth);
  assert.equal(noAuth.statusCode, 401);
  const wrongMethod = makeResponse();
  await handler({ method: "POST", headers: {} }, wrongMethod);
  assert.equal(wrongMethod.statusCode, 405);
});

test("protected center HTML is returned only to the verified administrator", async () => {
  const handler = await loadProtectedViewRoute({
    uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  });
  const response = makeResponse();
  await handler({ method: "GET", headers: { authorization: "Bearer signed-id-token" } }, response);
  assert.equal(response.statusCode, 200);
  assert.match(response.headers["Content-Type"], /text\/html/);
  assert.match(response.headers["Cache-Control"], /no-store/);
  assert.match(response.body, /vista solo para administrador/);
});

test("the protected center endpoint denies other accounts and wrong methods", async () => {
  for (const user of [
    { uid: "another-account", email_verified: true, firebase: { sign_in_provider: "google.com" } },
    { uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2", email_verified: false, firebase: { sign_in_provider: "google.com" } },
    { uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2", email_verified: true, firebase: { sign_in_provider: "password" } },
  ]) {
    const handler = await loadProtectedViewRoute(user);
    const response = makeResponse();
    await handler({ method: "GET", headers: { authorization: "Bearer signed-id-token" } }, response);
    assert.equal(response.statusCode, 403);
    assert.equal(response.body.error, "No autorizado.");
  }
  const handler = await loadProtectedViewRoute({});
  const wrongMethod = makeResponse();
  await handler({ method: "POST", headers: {} }, wrongMethod);
  assert.equal(wrongMethod.statusCode, 405);
});
