import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";
import {
  assessPublicIndicator,
  buildToolFDocument,
  clearToolFHtml,
  groupAlertsByDate,
  loadToolFAllowedDomains,
  loadToolFHtml,
  parsePublicIndicator,
  removeToolFAllowedDomain,
  saveToolFAllowedDomain,
  saveToolFHtml,
} from "../fraud-center.js";
import { normalizeToolDomain } from "../fraud-domain-verification.mjs";
import {
  analyzePageSource,
  comparePageSources,
  extractThreatIndicators,
  parseDatedLines,
  publicReputationLinks,
} from "../fraud-analysis.mjs";
import { readDocumentMetadata } from "../fraud-documents.mjs";
import {
  dnsTxtMatches,
  inspectHttpsHead,
  isPublicAddress,
  normalizeAuthorizedDomain,
  resolvePublicAddresses,
  verificationRecordName,
} from "../api/_fraud-authorized-check.js";
import { EventEmitter } from "node:events";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
const view = (await import("../api/_fraud-center-view.js")).default;
const client = await readFile(new URL("../fraud-center.js", import.meta.url), "utf8");

test("public entry uses the requested name and opens the center with Google verification", () => {
  assert.match(page, /<button class="entry-choice entry-choice-primary" type="button" onclick="mostrarAccesoNormal\(\)">Invertir en NEX Token<\/button>/);
  assert.doesNotMatch(page, /class="entry-choice entry-choice-secondary"[^>]*>Centro Antifraude<\/button>/);
  assert.match(page, /<a class="entry-choice entry-choice-secondary" href="\/Dios\.html" onclick="abrirDios\(\); return false;">Dios<\/a>/);
  assert.doesNotMatch(page, /Lugares de pruebas de mis páginas web/);
  assert.match(page, /data-portal-section="game" onclick="abrirSeccionPortal\('game'\)" aria-current="page">Centro Antifraude<\/button>/);
  assert.match(page, /window\.abrirSeccionPortal = async function\(section\) \{\s*if \(!\['game', 'wallet'\]\.includes\(section\)\) return;\s*if \(section === 'game'\) return window\.abrirCentroAlertas\?\.\(\);/);
  assert.match(page, /window\.entrarJuegosProximamente = \(\) => window\.abrirSeccionPortal\('game'\)/);
  const diosLauncher = page.slice(page.indexOf("window.abrirDios ="), page.indexOf("document.getElementById('walletAvatarFile').addEventListener"));
  assert.ok(diosLauncher.indexOf("window.verificarAccesoCentroAlertas?.()") < diosLauncher.indexOf("window.location.assign('/Dios.html')"));
  assert.doesNotMatch(diosLauncher, /abrirCentroAlertas\?\.\('tool-f'\)/);
  assert.match(page, /window\.verificarAccesoCentroAlertas = async function\(\)/);
  assert.match(page, /prompt: 'select_account'/);
  assert.match(page, /fetch\('\/api\/fraud-center-access'/);
  assert.match(client, /fetch\("\/api\/fraud-center-view"/);
  assert.doesNotMatch(client, /fraud-center-view\.html/);
  assert.match(client, /¡Caíste por chismoso!/);
  const accessFlow = client.slice(client.indexOf("async function openFraudCenter"));
  assert.ok(accessFlow.indexOf("await window.verificarAccesoCentroAlertas()") < accessFlow.indexOf("await loadView()"));
  assert.match(accessFlow, /initialPage === "tool-f" \? "tool-f" : "home"/);
  assert.doesNotMatch(page + view, /privateGamePassword|privateGameFrame|game-gate/);
  assert.match(view, /Alertas sobre nuevas modalidades de estafa/);
});

test("each module opens as its own screen and returns to the dashboard", () => {
  for (const pageName of ["home", "alerts", "search", "site", "authorized", "cases", "network", "photo", "reputation", "timeline", "history", "tool-f"]) {
    assert.match(view, new RegExp(`data-fraud-page="${pageName}"`));
  }
  assert.match(view, /data-fraud-open="search"/);
  assert.match(view, /data-fraud-page="tool-f"/);
  assert.match(view, /<h2 id="fraudToolFHeading">Dios HTML<\/h2>/);
  assert.match(view, /data-fraud-back/);
  assert.match(client, /function showFraudPage\(pageName\)/);
  assert.match(client, /showFraudPage\("home"\)/);
  assert.doesNotMatch(client, /data-fraud-tab="\$\{?button/);
});

test("Herramienta F saves pasted HTML locally and runs it only in an isolated frame", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const html = '<script>window.example = true;</script><h1>Mi contenido</h1>';
  assert.equal(loadToolFHtml(storage), "");
  assert.equal(saveToolFHtml(html, storage), html.length);
  assert.equal(loadToolFHtml(storage), html);
  assert.match(view, /marco aislado/);
  assert.match(view, /no se envía al servidor/);
  assert.match(view, /fraudToolFSource/);
  assert.match(view, /fraudToolFSave/);
  assert.match(view, /fraudToolFRun/);
  assert.match(view, /sandbox="allow-scripts allow-forms"/);
  assert.doesNotMatch(view.slice(view.indexOf('data-fraud-page="tool-f"')), /allow-same-origin|allow-top-navigation|allow-popups/);
  const runner = client.slice(client.indexOf("async function runToolFPreview"), client.indexOf("async function loadAlerts"));
  assert.match(runner, /postAuthorizedCheck\(\{ action: "verify-tool-domain", domain: entry\.domain, token: entry\.token \}\)/);
  assert.doesNotMatch(runner, /postAuthorizedCheck\(\{[^}]*source/);
  assert.throws(() => saveToolFHtml("x".repeat(1_000_001), storage), /1\.000\.000 caracteres/);
  clearToolFHtml(storage);
  assert.equal(loadToolFHtml(storage), "");
});

test("Herramienta F stores only DNS-verified domains and excludes the main site", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const token = "123e4567-e89b-12d3-a456-426614174000";
  assert.equal(normalizeToolDomain("https://www.misitio.com/ruta"), "www.misitio.com");
  assert.throws(() => normalizeToolDomain("https://sub.nexvoltk.com.br"), /No se puede autorizar/);
  assert.throws(() => normalizeToolDomain("https://my-preview.vercel.app"), /No se puede autorizar/);
  assert.deepEqual(saveToolFAllowedDomain("https://misitio.com", token, storage), [
    { domain: "misitio.com", token },
  ]);
  assert.deepEqual(loadToolFAllowedDomains(storage), [{ domain: "misitio.com", token }]);
  assert.deepEqual(removeToolFAllowedDomain("misitio.com", storage), []);
  assert.deepEqual(loadToolFAllowedDomains(storage), []);
});

test("Herramienta F builds an isolated preview with a strict domain allowlist", () => {
  const token = "123e4567-e89b-12d3-a456-426614174000";
  const document = buildToolFDocument("<main>Mi sitio</main>", [{ domain: "misitio.com", token }]);
  assert.match(document, /<meta http-equiv="Content-Security-Policy"/);
  assert.match(document, /default-src 'none'/);
  assert.match(document, /connect-src https:\/\/misitio\.com/);
  assert.match(document, /script-src 'unsafe-inline' https:\/\/misitio\.com/);
  assert.match(document, /navigate-to https:\/\/misitio\.com/);
  assert.match(document, /<main>Mi sitio<\/main>/);
  assert.doesNotMatch(document, /nexvoltk\.com\.br|nexk-token\.vercel\.app/);
  assert.throws(() => buildToolFDocument("<p>no</p>", [{ domain: "www.nexvoltk.com.br" }]), /No se puede autorizar/);
});

test("the investigation scope is domains and URLs, with warned manual public-photo search", () => {
  assert.match(view, /Buscar un dominio o enlace/);
  assert.match(view, /no prueban culpabilidad/);
  assert.match(view, /Los archivos se analizan localmente/);
  assert.match(view, /cargues manualmente/);
  assert.match(view, /fraudPhotoPublicSearch[^>]+disabled/);
  assert.match(view, /https:\/\/lens\.google\.com\//);
  assert.match(view, /https:\/\/tineye\.com\//);
  assert.match(view, /data-fraud-page="history"/);
  assert.match(view, /Historial local/);
  assert.match(client, /fetch\("\/api\/scam-alerts"/);
  assert.match(client, /unavailableSources/);
  assert.doesNotMatch(client, /fetch\([^)]*report\.url|FormData|face.recognition|facial/i);
  assert.match(view, /El dominio no se visita/);
  assert.match(view, /No consulta DNS/);
  assert.match(view, /No hay OCR/);
  assert.match(view, /fraudIntelForm/);
  assert.match(view, /fraudSiteForm/);
  assert.match(view, /fraudAuthorizedForm/);
  assert.match(view, /no se siguen redirecciones/);
  assert.match(client, /fetch\("\/api\/fraud-center-access"/);
  assert.doesNotMatch(client, /fetch\([^)]*fraudAuthorizedDomain/);
});

test("saved HTML analysis extracts only visible source indicators without visiting the site", () => {
  const html = `<!doctype html><html><head><title>Shop sample</title>
    <meta name="generator" content="WordPress 6.4">
    <meta http-equiv="refresh" content="3;url=https://redirect.example/path">
    <script src="https://cdn.example/jquery.min.js"></script>
    <script>window.location.href="/next";</script>
    <script type="application/ld+json">{"@type":"Organization","name":"Example Co","legalName":"Example Company Ltd","email":"business@example.com","url":"https://example.com","address":{"addressLocality":"Recife","addressCountry":"BR"}}</script>
    <script>const hidden="not-public@script.example";</script>
    </head><body><a href="mailto:contact@example.com">Contact</a><a href="https://instagram.com/example">Social</a>
    <img src="http://assets.example/pixel.png"><form action="https://outside.example/submit"></form></body></html>`;
  const report = analyzePageSource(html, "https://example.com/");
  assert.equal(report.title, "Shop sample");
  assert.ok(report.technologies.includes("WordPress"));
  assert.ok(report.technologies.includes("jQuery"));
  assert.equal(report.redirects.length, 2);
  assert.deepEqual(report.emails, ["contact@example.com", "business@example.com"]);
  assert.equal(report.business[0].legalName, "Example Company Ltd");
  assert.equal(report.socials[0].network, "Instagram");
  assert.ok(report.securitySignals.some((signal) => signal.includes("recursos HTTP")));
  assert.ok(report.securitySignals.some((signal) => signal.includes("otro origen")));
});

test("domain comparison is limited to shared markers in the supplied HTML", () => {
  const first = comparePageSources(
    '<script src="https://cdn.shared.example/app.js"></script><meta name="generator" content="WordPress">',
    "https://first.example",
    '<script src="https://cdn.shared.example/other.js"></script><meta name="generator" content="WordPress">',
    "https://second.example",
  );
  assert.deepEqual(first.sharedTechnologies, ["Generador: WordPress", "WordPress"]);
  assert.deepEqual(first.sharedVisibleResourceHosts, ["cdn.shared.example"]);
  assert.match(first.warning, /no demuestra/);
});

test("threat bulletin extraction ignores email addresses and keeps domains or URLs", () => {
  assert.deepEqual(extractThreatIndicators("https://bad.example/path, contact@private.example bad.example"), [
    "https://bad.example/path",
    "bad.example",
  ]);
});

test("timeline text parser keeps valid dated lines and reports undated lines", () => {
  const parsed = parseDatedLines("2026-12-22 14:30: First event\n31/02/2026 invalid date\nNo date here");
  assert.equal(parsed.events.length, 1);
  assert.match(parsed.events[0].note, /First event/);
  assert.equal(parsed.skipped.length, 2);
});

test("reputation links are manual, public-source links for a valid domain only", () => {
  const links = publicReputationLinks("example.com");
  assert.equal(links.length, 3);
  assert.ok(links.every((link) => link.url.startsWith("https://")));
  assert.throws(() => publicReputationLinks("http://user:pass@localhost"));
});

test("PDF metadata reader returns available properties without uploading the file", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.4 /Title (Sample report) /Creator (Writer 7) /CreationDate (D:20261222143000Z)");
  const metadata = await readDocumentMetadata(bytes.buffer, "report.pdf", "application/pdf");
  assert.equal(metadata.format, "PDF");
  assert.equal(metadata.title, "Sample report");
  assert.equal(metadata.creatorSoftware, "Writer 7");
  assert.equal(metadata.createdAt, "2026-12-22T14:30:00.000Z");
});

test("active checks require an HTTPS domain and exact DNS TXT proof", () => {
  assert.equal(normalizeAuthorizedDomain("https://www.example.com/path"), "www.example.com");
  assert.equal(verificationRecordName("example.com"), "_nex-fraud-verify.example.com");
  assert.equal(dnsTxtMatches([["nex-fraud-verification=123e4567-e89b-12d3-a456-426614174000"]], "123e4567-e89b-12d3-a456-426614174000"), true);
  assert.equal(dnsTxtMatches([["nex-fraud-verification=wrong"]], "123e4567-e89b-12d3-a456-426614174000"), false);
  for (const value of ["http://example.com", "https://127.0.0.1", "https://localhost", "https://user:pass@example.com", "https://example.com:8443"]) {
    assert.throws(() => normalizeAuthorizedDomain(value), value);
  }
});

test("active checks reject private addresses and pin the HTTPS HEAD request to public IPv4", async () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "172.20.0.1", "192.168.0.1", "169.254.1.1", "::1"]) {
    assert.equal(isPublicAddress(address), false);
  }
  assert.equal(isPublicAddress("93.184.216.34"), true);
  await assert.rejects(resolvePublicAddresses("example.com", { resolve4: async () => ["127.0.0.1"] }), /no p[uú]blica/);
  const addresses = await resolvePublicAddresses("example.com", { resolve4: async () => ["93.184.216.34"] });
  assert.deepEqual(addresses, ["93.184.216.34"]);

  let capturedOptions;
  const requestImpl = (options, onResponse) => {
    capturedOptions = options;
    const request = new EventEmitter();
    request.end = () => {
      const response = {
        statusCode: 301,
        headers: { location: "https://other.example/", "strict-transport-security": "max-age=1000" },
        socket: { authorized: true },
        resume() {},
      };
      onResponse(response);
    };
    request.destroy = (error) => request.emit("error", error);
    request.setTimeout = () => {};
    return request;
  };
  const result = await inspectHttpsHead("example.com", addresses[0], requestImpl);
  assert.equal(capturedOptions.method, "HEAD");
  assert.equal(capturedOptions.path, "/");
  assert.equal(capturedOptions.agent, false);
  let pinnedAddress = "";
  let pinnedFamily = 0;
  capturedOptions.lookup("example.com", {}, (error, address, family) => {
    assert.equal(error, null);
    pinnedAddress = address;
    pinnedFamily = family;
  });
  assert.equal(pinnedAddress, "93.184.216.34");
  assert.equal(pinnedFamily, 4);
  assert.equal(result.status, 301);
  assert.equal(result.headers.location, "https://other.example/");
  assert.equal(result.tlsAuthorized, true);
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

async function loadAdminAccessRoute(user, calls = [], overrides = {}) {
  const context = vm.createContext({ Date, setTimeout, clearTimeout });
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
  const activeChecks = {
    normalizeAuthorizedDomain: (domain) => { calls.push("normalize"); return domain; },
    normalizeToolDomain: (domain) => { calls.push("normalizeTool"); return domain; },
    verifyDnsChallenge: async () => { calls.push("verify"); return true; },
    resolvePublicAddresses: async () => { calls.push("resolve"); return ["93.184.216.34"]; },
    inspectHttpsHead: async () => {
      calls.push("head");
      return { status: 200, tlsAuthorized: true, headers: { "x-content-type-options": "nosniff" } };
    },
    ...overrides,
  };
  const activeModule = new vm.SyntheticModule(Object.keys(activeChecks), function () {
    for (const [name, value] of Object.entries(activeChecks)) this.setExport(name, value);
  }, { context });
  const source = await readFile(new URL("../api/fraud-center-access.js", import.meta.url), "utf8");
  const route = new vm.SourceTextModule(source, { context });
  await route.link((specifier) => {
    if (specifier === "./_lib.js") return lib;
    if (specifier === "./_fraud-authorized-check.js") return activeModule;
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

async function loadAuthorizedCheckRoute(user, calls = [], overrides = {}) {
  const { handler } = await loadAdminAccessRoute(user, calls, overrides);
  return handler;
}

test("authorized active-check endpoint verifies the administrator before checking DNS or HTTPS", async () => {
  const route = await loadAuthorizedCheckRoute({
    uid: "another-account",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  });
  const response = makeResponse();
  await route({
    method: "POST",
    headers: { authorization: "Bearer signed-id-token" },
    body: { action: "check", domain: "example.com", token: "123e4567-e89b-12d3-a456-426614174000" },
  }, response);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(JSON.parse(JSON.stringify(response.body)), { error: "No autorizado." });
  assert.match(response.headers["Cache-Control"], /no-store/);
});

test("authorized active-check endpoint performs only the verified pinned HEAD check", async () => {
  const calls = [];
  const route = await loadAuthorizedCheckRoute({
    uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  }, calls);
  const response = makeResponse();
  await route({
    method: "POST",
    headers: { authorization: "Bearer signed-id-token" },
    body: { action: "check", domain: "example.com", token: "123e4567-e89b-12d3-a456-426614174000" },
  }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(calls, ["normalize", "verify", "resolve", "head"]);
  assert.equal(response.body.method, "HEAD");
  assert.equal(response.body.followedRedirects, false);
  assert.equal(response.body.addressFamily, "IPv4");
});

test("authorized active-check endpoint stops before resolving or connecting when TXT proof is absent", async () => {
  const calls = [];
  const route = await loadAuthorizedCheckRoute({
    uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  }, calls, {
    verifyDnsChallenge: async () => { calls.push("verify"); return false; },
  });
  const response = makeResponse();
  await route({
    method: "POST",
    headers: { authorization: "Bearer signed-id-token" },
    body: { action: "check", domain: "example.com", token: "123e4567-e89b-12d3-a456-426614174000" },
  }, response);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(JSON.parse(JSON.stringify(response.body)), { verified: false, error: "No se encontró el registro TXT esperado." });
  assert.deepEqual(calls, ["normalize", "verify"]);
});

test("Tool F allowlist verification requires admin auth and exact DNS proof", async () => {
  const calls = [];
  const route = await loadAuthorizedCheckRoute({
    uid: "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  }, calls);
  const response = makeResponse();
  await route({
    method: "POST",
    headers: { authorization: "Bearer signed-id-token" },
    body: {
      action: "verify-tool-domain",
      domain: "misitio.com",
      token: "123e4567-e89b-12d3-a456-426614174000",
    },
  }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(calls, ["normalizeTool", "verify"]);
  assert.deepEqual(JSON.parse(JSON.stringify(response.body)), { verified: true, domain: "misitio.com" });
});

test("Tool F cannot use TXT verification from another account", async () => {
  const calls = [];
  const route = await loadAuthorizedCheckRoute({
    uid: "another-account",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  }, calls);
  const response = makeResponse();
  await route({
    method: "POST",
    headers: { authorization: "Bearer signed-id-token" },
    body: {
      action: "verify-tool-domain",
      domain: "misitio.com",
      token: "123e4567-e89b-12d3-a456-426614174000",
    },
  }, response);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(calls, []);
});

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

test("admin access rejects unauthenticated requests", async () => {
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
  assert.equal(wrongMethod.statusCode, 401);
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
