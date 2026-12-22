// Offline-only tests for the password gate and server-side HTML delivery.
import assert from "node:assert/strict";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const gateSource = await readFile(new URL("../api/game-gate.js", import.meta.url), "utf8");
const contentSource = await readFile(new URL("../api/private-game.js", import.meta.url), "utf8");
const privateHelperSource = await readFile(new URL("../api/_private-game.js", import.meta.url), "utf8");
const firstPassword = "first-private-access-phrase";
const secondPassword = "second-private-access-phrase";
const sessionSecret = "a-session-secret-with-at-least-thirty-two-characters";

async function harness({ html = "" } = {}) {
  const docs = new Map();
  if (html) docs.set("privateGameContent/page", { html });
  const references = (name, id) => {
    const path = `${name}/${id}`;
    return {
      path,
      async get() {
        const data = docs.get(path);
        return { exists: data !== undefined, data: () => structuredClone(data) };
      },
    };
  };
  const db = {
    collection: (name) => ({ doc: (id) => references(name, id) }),
    async runTransaction(callback) {
      const writes = [];
      const result = await callback({
        get: async (reference) => {
          const data = docs.get(reference.path);
          return { exists: data !== undefined, data: () => structuredClone(data) };
        },
        set: (reference, data) => writes.push([reference.path, structuredClone(data)]),
        delete: (reference) => writes.push([reference.path, null]),
      });
      for (const [path, data] of writes) {
        if (data === null) docs.delete(path);
        else docs.set(path, data);
      }
      return result;
    },
  };
  const helpers = {
    HttpError: class HttpError extends Error {
      constructor(status, message) { super(message); this.status = status; }
    },
    getDb: () => db,
    sendJson: (response, status, body) => {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      return response.status(status).json(body);
    },
  };
  const context = vm.createContext({
    Buffer,
    Date,
    URL,
    process: {
      env: {
        NEX_GAME_GATE_PASSWORD_ONE: firstPassword,
        NEX_GAME_GATE_PASSWORD_TWO: secondPassword,
        NEX_GAME_GATE_SESSION_SECRET: sessionSecret,
      },
    },
  });
  const cryptoModule = new vm.SyntheticModule(["createHash", "createHmac", "timingSafeEqual"], function () {
    this.setExport("createHash", createHash);
    this.setExport("createHmac", createHmac);
    this.setExport("timingSafeEqual", timingSafeEqual);
  }, { context });
  const libModule = new vm.SyntheticModule(Object.keys(helpers), function () {
    for (const [name, value] of Object.entries(helpers)) this.setExport(name, value);
  }, { context });
  const privateModule = new vm.SourceTextModule(privateHelperSource, { context });
  await privateModule.link((specifier) => {
    if (specifier === "node:crypto") return cryptoModule;
    if (specifier === "./_lib.js") return libModule;
    throw new Error(`Unexpected private helper dependency: ${specifier}`);
  });
  await privateModule.evaluate();

  async function loadRoute(source, name) {
    const route = new vm.SourceTextModule(source, { context });
    await route.link((specifier) => {
      if (specifier === "./_private-game.js") return privateModule;
      if (specifier === "./_lib.js") return libModule;
      throw new Error(`Unexpected route dependency: ${specifier}`);
    });
    await route.evaluate();
    return route.namespace.default;
  }
  const gate = await loadRoute(gateSource, "gate");
  const content = await loadRoute(contentSource, "content");

  function response() {
    return {
      headers: {},
      setHeader(name, value) { this.headers[name] = value; return this; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
      send(body) { this.body = body; return this; },
    };
  }
  const requestHeaders = (cookie = "") => ({
    host: "nexvoltk.com.br",
    origin: "https://nexvoltk.com.br",
    "x-real-ip": "203.0.113.4",
    ...(cookie ? { cookie } : {}),
  });
  async function submitGate(step, password, cookie = "", action = "") {
    const res = response();
    await gate({
      method: "POST",
      headers: requestHeaders(cookie),
      body: action ? { action } : { step, password },
    }, res);
    return res;
  }
  async function getContent(cookie = "", url = "/api/private-game") {
    const res = response();
    await content({ method: "GET", url, headers: requestHeaders(cookie) }, res);
    return res;
  }
  return { docs, submitGate, getContent };
}

test("the game gate requires both passwords in sequence and then issues a session", async () => {
  const h = await harness();
  const first = await h.submitGate("first", firstPassword);
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.nextStep, "second");
  const firstCookie = first.headers["Set-Cookie"].split(";")[0];

  const second = await h.submitGate("second", secondPassword, firstCookie);
  assert.equal(second.statusCode, 200);
  assert.equal(second.body.nextStep, "content");
  const cookies = second.headers["Set-Cookie"];
  assert.ok(cookies.some((value) => value.startsWith("nex_game_session=")));
  assert.ok(cookies.some((value) => value.startsWith("nex_game_stage=") && value.includes("Max-Age=0")));
});

test("the private HTML endpoint rejects requests without its signed session", async () => {
  const h = await harness({ html: "<h1>private</h1>" });
  const response = await h.getContent();
  assert.equal(response.statusCode, 401);
  assert.doesNotMatch(String(response.body), /private/);
});

test("the private HTML is returned only after both passwords and remains unchanged", async () => {
  const originalHtml = "<!doctype html><html><body><h1>Private</h1><script>window.x=1</script></body></html>";
  const h = await harness({ html: originalHtml });
  const first = await h.submitGate("first", firstPassword);
  const firstCookie = first.headers["Set-Cookie"].split(";")[0];
  const second = await h.submitGate("second", secondPassword, firstCookie);
  const sessionCookie = second.headers["Set-Cookie"]
    .find((value) => value.startsWith("nex_game_session="))
    .split(";")[0];

  const response = await h.getContent(sessionCookie);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body, originalHtml);
  assert.match(response.headers["Content-Security-Policy"], /sandbox allow-scripts/);
  assert.match(response.headers["Cache-Control"], /no-store/);
});

test("five bad attempts trigger a temporary server-side lockout", async () => {
  const h = await harness();
  let last;
  for (let attempt = 0; attempt < 5; attempt++) last = await h.submitGate("first", "wrong-password");
  assert.equal(last.statusCode, 429);
  assert.ok(last.headers["Retry-After"]);
});

test("logout clears both gate cookies without exposing content", async () => {
  const h = await harness();
  const loggedOut = await h.submitGate("", "", "", "logout");
  assert.equal(loggedOut.statusCode, 200);
  assert.equal(loggedOut.body.ok, true);
  assert.equal(loggedOut.headers["Set-Cookie"].length, 2);
  assert.ok(loggedOut.headers["Set-Cookie"].every((value) => value.includes("Max-Age=0")));
});
