import { HttpError, requireUser, sendJson } from "./_lib.js";
import {
  inspectHttpsHead,
  normalizeAuthorizedDomain,
  normalizeToolDomain,
  resolvePublicAddresses,
  verifyDnsChallenge,
} from "./_fraud-authorized-check.js";

const ADMIN_UID = "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2";
const recentActions = new Map();

function withinTimeLimit(promise, milliseconds, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); }),
  ]).finally(() => clearTimeout(timer));
}

function isRecent(key, duration) {
  const now = Date.now();
  const last = recentActions.get(key) || 0;
  if (now - last < duration) return true;
  recentActions.set(key, now);
  if (recentActions.size > 500) {
    for (const [entry, timestamp] of recentActions) {
      if (now - timestamp > 10 * 60_000) recentActions.delete(entry);
    }
  }
  return false;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, { authorized: false, error: "Método no permitido." });
  }

  try {
    const user = await requireUser(req);
    if (
      user.uid !== ADMIN_UID ||
      user.email_verified !== true ||
      user.firebase?.sign_in_provider !== "google.com"
    ) {
      return sendJson(res, 403, req.method === "GET" ? { authorized: false } : { error: "No autorizado." });
    }
    if (req.method === "GET") return sendJson(res, 200, { authorized: true });

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const action = body.action;
    if (!["verify", "check", "verify-tool-domain"].includes(action)) {
      return sendJson(res, 400, { error: "Acción no válida." });
    }
    let domain;
    try {
      domain = action === "verify-tool-domain"
        ? normalizeToolDomain(body.domain)
        : normalizeAuthorizedDomain(body.domain);
    } catch (error) {
      return sendJson(res, 400, { error: error.message || "El dominio no es válido." });
    }
    const token = String(body.token || "");
    if (!/^[a-f0-9-]{36}$/i.test(token)) return sendJson(res, 400, { error: "El token de verificación no es válido." });

    const rateKey = `${user.uid}:${domain}:${action}`;
    const interval = action === "check" ? 60_000 : 1_000;
    if (isRecent(rateKey, interval)) {
      return sendJson(res, 429, { error: "Espera antes de repetir la comprobación para este dominio." });
    }
    let verified;
    try {
      verified = await withinTimeLimit(
        verifyDnsChallenge(domain, token),
        6_000,
        "La consulta DNS tardó demasiado.",
      );
    } catch (error) {
      if (["ENODATA", "ENOTFOUND"].includes(error?.code)) {
        return sendJson(res, 200, { verified: false, error: "No se encontró el registro TXT esperado." });
      }
      throw error;
    }
    if (!verified) return sendJson(res, 403, { verified: false, error: "No se encontró el registro TXT esperado." });
    if (action === "verify" || action === "verify-tool-domain") {
      return sendJson(res, 200, { verified: true, domain });
    }

    const addresses = await withinTimeLimit(
      resolvePublicAddresses(domain),
      5_000,
      "La resolución DNS tardó demasiado.",
    );
    const result = await inspectHttpsHead(domain, addresses[0]);
    return sendJson(res, 200, {
      verified: true,
      domain,
      checkedAt: new Date().toISOString(),
      addressFamily: "IPv4",
      method: "HEAD",
      followedRedirects: false,
      status: result.status,
      tlsAuthorized: result.tlsAuthorized,
      headers: result.headers,
    });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (req.method === "POST" && status !== 401 && status !== 403 && status !== 500) {
      return sendJson(res, status, { error: error.message || "No se pudo completar la comprobación." });
    }
    if (req.method === "POST" && status === 500) {
      const message = String(error?.message || "");
      const clientSafeStatus = /direcci[oó]n no p[uú]blica|no tiene direcciones/i.test(message) ? 422 : 502;
      return sendJson(res, clientSafeStatus, {
        error: clientSafeStatus === 422 ? message : "No se pudo completar la comprobación. No se siguieron redirecciones.",
      });
    }
    return sendJson(res, status, {
      authorized: false,
      error: status === 500 ? "No se pudo verificar la cuenta." : error.message,
    });
  }
}
