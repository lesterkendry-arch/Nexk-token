import { HttpError, requireUser, sendJson } from "./_lib.js";
import view from "./_fraud-center-view.js";

const ADMIN_UID = "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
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
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(view);
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    return sendJson(res, status, {
      error: status === 500 ? "No se pudo verificar la cuenta." : error.message,
    });
  }
}
