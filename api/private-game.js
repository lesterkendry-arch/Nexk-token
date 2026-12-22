import {
  getGameGateConfig,
  hasPrivateGameSession,
  privateGameHeaders,
} from "./_private-game.js";
import { getDb, HttpError, sendJson } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      throw new HttpError(405, "Método no permitido.");
    }
    const config = getGameGateConfig();
    if (!hasPrivateGameSession(req, config)) {
      throw new HttpError(401, "Ingresa las dos contraseñas para continuar.");
    }

    const snapshot = await getDb().collection("privateGameContent").doc("page").get();
    const html = snapshot.exists ? snapshot.data()?.html : "";
    if (typeof html !== "string" || !html.trim()) {
      return sendJson(res, 404, { error: "El contenido privado todavía no está configurado." });
    }
    if (Buffer.byteLength(html, "utf8") > 900_000) {
      throw new HttpError(413, "El contenido supera el tamaño permitido para esta página.");
    }
    privateGameHeaders(res);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader(
      "Content-Security-Policy",
      "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' https:; style-src 'unsafe-inline' https: data:; img-src data: blob: https:; font-src data: https:; media-src data: blob: https:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'",
    );
    return res.status(200).send(html);
  } catch (error) {
    if (error.status === 401) {
      privateGameHeaders(res);
    }
    if (error.status) {
      return sendJson(res, error.status, { error: error.message });
    }
    return sendJson(res, 500, { error: "No se pudo cargar el contenido privado." });
  }
}
