import {
  clearPrivateGameCookies,
  firstStepCookie,
  getGameGateConfig,
  hasFirstPasswordStep,
  privateGameCookie,
  recordPasswordAttempt,
  requireSameOrigin,
  secretsEqual,
} from "./_private-game.js";
import { HttpError, sendJson } from "./_lib.js";

function bodyOf(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      throw new HttpError(405, "Método no permitido.");
    }
    requireSameOrigin(req);
    const body = bodyOf(req);
    if (body.action === "logout") {
      res.setHeader("Set-Cookie", clearPrivateGameCookies());
      return sendJson(res, 200, { ok: true });
    }

    const config = getGameGateConfig();
    const password = typeof body.password === "string" && body.password.length <= 256
      ? body.password
      : "";

    if (body.step === "first") {
      const correct = secretsEqual(password, config.first);
      const attempt = await recordPasswordAttempt(req, "first", correct, config);
      if (attempt.locked) {
        res.setHeader("Retry-After", String(attempt.retryAfter));
        return sendJson(res, 429, { error: "Demasiados intentos. Vuelve a probar más tarde." });
      }
      if (!correct) return sendJson(res, 401, { error: "La contraseña no es correcta." });
      res.setHeader("Set-Cookie", firstStepCookie(config));
      return sendJson(res, 200, { ok: true, nextStep: "second" });
    }

    if (body.step === "second") {
      if (!hasFirstPasswordStep(req, config)) {
        throw new HttpError(401, "Empieza de nuevo con la primera contraseña.");
      }
      const correct = secretsEqual(password, config.second);
      const attempt = await recordPasswordAttempt(req, "second", correct, config);
      if (attempt.locked) {
        res.setHeader("Retry-After", String(attempt.retryAfter));
        return sendJson(res, 429, { error: "Demasiados intentos. Vuelve a probar más tarde." });
      }
      if (!correct) return sendJson(res, 401, { error: "La contraseña no es correcta." });
      res.setHeader("Set-Cookie", [
        privateGameCookie(config),
        ...clearPrivateGameCookies(),
      ]);
      return sendJson(res, 200, { ok: true, nextStep: "content" });
    }

    throw new HttpError(400, "Paso de acceso no válido.");
  } catch (error) {
    return sendJson(res, error.status || 500, {
      error: error.status ? error.message : "No se pudo completar el acceso privado.",
    });
  }
}
