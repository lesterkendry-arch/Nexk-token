import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getDb, HttpError } from "./_lib.js";

const STAGE_COOKIE = "nex_game_stage";
const SESSION_COOKIE = "nex_game_session";
const STAGE_PATH = "/api/game-gate";
const SESSION_PATH = "/api/private-game";
const ATTEMPT_LIMIT = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

export function getGameGateConfig() {
  const first = process.env.NEX_GAME_GATE_PASSWORD_ONE || "";
  const second = process.env.NEX_GAME_GATE_PASSWORD_TWO || "";
  const sessionSecret = process.env.NEX_GAME_GATE_SESSION_SECRET || "";
  if (first.length < 16 || second.length < 16 || first === second || sessionSecret.length < 32) {
    throw new HttpError(
      503,
      "Faltan secretos de Vercel: NEX_GAME_GATE_PASSWORD_ONE y NEX_GAME_GATE_PASSWORD_TWO (distintos, 16 caracteres o más), además de NEX_GAME_GATE_SESSION_SECRET (32 caracteres o más).",
    );
  }
  return { first, second, sessionSecret };
}

export function secretsEqual(suppliedValue, expectedValue) {
  const supplied = String(suppliedValue || "");
  const expected = String(expectedValue || "");
  const suppliedDigest = createHash("sha256").update(supplied, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return supplied.length > 0 && timingSafeEqual(suppliedDigest, expectedDigest);
}

function signature(value, secret) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function signedCookieValue(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${signature(encoded, secret)}`;
}

function cookieValue(req, name) {
  const cookieHeader = String(req.headers?.cookie || "");
  for (const pair of cookieHeader.split(";")) {
    const separator = pair.indexOf("=");
    if (separator < 0 || pair.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(pair.slice(separator + 1).trim());
    } catch {
      return "";
    }
  }
  return "";
}

function verifyCookie(req, name, purpose, secret) {
  const token = cookieValue(req, name);
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return false;
  const encoded = token.slice(0, separator);
  const suppliedSignature = Buffer.from(token.slice(separator + 1), "base64url");
  const expectedSignature = Buffer.from(signature(encoded, secret), "base64url");
  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return payload.purpose === purpose && Number.isSafeInteger(payload.exp) && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function hasFirstPasswordStep(req, config) {
  return verifyCookie(req, STAGE_COOKIE, "first-password-ok", config.sessionSecret);
}

export function hasPrivateGameSession(req, config) {
  return verifyCookie(req, SESSION_COOKIE, "private-game", config.sessionSecret);
}

function cookie(name, value, path, maxAge) {
  return `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function firstStepCookie(config) {
  return cookie(
    STAGE_COOKIE,
    signedCookieValue({ purpose: "first-password-ok", exp: Date.now() + 5 * 60 * 1000 }, config.sessionSecret),
    STAGE_PATH,
    300,
  );
}

export function privateGameCookie(config) {
  return cookie(
    SESSION_COOKIE,
    signedCookieValue({ purpose: "private-game", exp: Date.now() + 30 * 60 * 1000 }, config.sessionSecret),
    SESSION_PATH,
    1800,
  );
}

export function clearPrivateGameCookies() {
  return [
    cookie(STAGE_COOKIE, "", STAGE_PATH, 0),
    cookie(SESSION_COOKIE, "", SESSION_PATH, 0),
  ];
}

function clientAddress(req) {
  const direct = String(req.headers?.["x-real-ip"] || "").trim();
  if (direct) return direct;
  return String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
}

export async function recordPasswordAttempt(req, stage, correct, config) {
  const addressKey = signature(`${stage}:${clientAddress(req)}`, config.sessionSecret);
  const db = getDb();
  const reference = db.collection("privateGameGateAttempts").doc(addressKey);
  const now = Date.now();

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const prior = snapshot.exists ? snapshot.data() : {};
    if (Number(prior.lockedUntil) > now) {
      return { locked: true, retryAfter: Math.ceil((prior.lockedUntil - now) / 1000) };
    }

    if (correct) {
      if (snapshot.exists) transaction.delete(reference);
      return { locked: false, correct: true };
    }

    const withinWindow = Number(prior.windowStartedAt) > 0 &&
      now - Number(prior.windowStartedAt) < ATTEMPT_WINDOW_MS;
    const count = withinWindow ? Number(prior.count || 0) + 1 : 1;
    const lockedUntil = count >= ATTEMPT_LIMIT ? now + LOCKOUT_MS : 0;
    transaction.set(reference, {
      count,
      windowStartedAt: withinWindow ? prior.windowStartedAt : now,
      lockedUntil,
      expiresAt: new Date(now + 24 * 60 * 60 * 1000),
    });
    return {
      locked: lockedUntil > 0,
      retryAfter: lockedUntil > 0 ? Math.ceil(LOCKOUT_MS / 1000) : 0,
      correct: false,
    };
  });
}

export function requireSameOrigin(req) {
  const origin = String(req.headers?.origin || "");
  const host = String(req.headers?.host || "").toLowerCase();
  if (!origin || !host) throw new HttpError(403, "La solicitud de acceso no es válida.");
  try {
    if (new URL(origin).host.toLowerCase() !== host) {
      throw new HttpError(403, "La solicitud de acceso no es válida.");
    }
  } catch {
    throw new HttpError(403, "La solicitud de acceso no es válida.");
  }
}

export function privateGameHeaders(res) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
}

