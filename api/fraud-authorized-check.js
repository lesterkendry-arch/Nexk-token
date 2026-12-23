import { HttpError, requireUser, sendJson } from "./_lib.js";
import {
  inspectHttpsHead,
  normalizeAuthorizedDomain,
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
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Método no permitido." });
  }

  try {
    const user = await requireUser(req);
    if (
      user.uid !== ADMIN_UID ||
      user.email_verified !== true ||
      user.firebase?.sign_in_provider !== "google.com"
    ) {
      return sendJson(res, 403, { error: "No autorizado." });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const action = body.action;
    if (!["verify", "check"].includes(action)) return sendJson(res, 400, { error: "Acción no válida." });
    const domain = normalizeAuthorizedDomain(body.domain);
    const token = String(body.token || "");
    if (!/^[a-f0-9-]{36}$/i.test(token)) return sendJson(res, 400, { error: "El token de verificación no es válido." });

    const rateKey = `${user.uid}:${domain}:${action}`;
    const interval = action === "check" ? 60_000 : 8_000;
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
    if (action === "verify") return sendJson(res, 200, { verified: true, domain });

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
    if (error instanceof HttpError) return sendJson(res, error.status, { error: error.message });
    const message = String(error?.message || "");
    const status = /direcci[oó]n no p[uú]blica|no tiene direcciones/i.test(message) ? 422 : 502;
    return sendJson(res, status, {
      error: status === 422 ? message : "No se pudo completar la comprobación. No se siguieron redirecciones.",
    });
  }
}
