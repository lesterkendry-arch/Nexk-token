import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";
import { assessPublicIndicator, parsePublicIndicator } from "../fraud-center.js";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const view = await readFile(new URL("../fraud-center-view.html", import.meta.url), "utf8");
const client = await readFile(new URL("../fraud-center.js", import.meta.url), "utf8");

test("public entry keeps its exact label and opens the center without a password", () => {
  assert.match(page, /onclick="entrarJuegosProximamente\(\)">juego para ganar dinero<\/button>/);
  assert.match(page, /window\.abrirSeccionPortal = async function\(section\) \{\s*if \(!\['game', 'wallet'\]\.includes\(section\)\) return;\s*if \(section === 'game'\) return window\.abrirCentroAlertas\?\.\(\);/);
  assert.match(page, /window\.entrarJuegosProximamente = \(\) => window\.abrirSeccionPortal\('game'\)/);
  assert.doesNotMatch(page + view, /privateGamePassword|privateGameFrame|game-gate/);
  assert.match(view, /Alertas sobre nuevas modalidades de estafa/);
});

test("the investigation scope is domains and URLs, with caveats and local-only photos", () => {
  assert.match(view, /Buscar un dominio o enlace/);
  assert.match(view, /no prueban culpabilidad/);
  assert.match(view, /no se sube a un servidor ni se buscan rostros/);
  assert.match(view, /almacenamiento local del navegador/);
  assert.match(client, /fetch\("\/api\/scam-alerts"/);
  assert.match(client, /unavailableSources/);
  assert.doesNotMatch(client, /fetch\([^)]*report\.url|reverse.image|face.recognition|facial/i);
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
