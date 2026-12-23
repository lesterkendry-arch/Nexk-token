import { HttpError, requireUser, sendJson } from "./_lib.js";

const ADMIN_UID = "ejd0cPQ5Lgd3Fhpzl6hvj6hLlXi2";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { authorized: false, error: "Método no permitido." });
  }

  try {
    const user = await requireUser(req);
    if (
      user.uid !== ADMIN_UID ||
      user.email_verified !== true ||
      user.firebase?.sign_in_provider !== "google.com"
    ) {
      return sendJson(res, 403, { authorized: false });
    }
    return sendJson(res, 200, { authorized: true });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    return sendJson(res, status, {
      authorized: false,
      error: status === 500 ? "No se pudo verificar la cuenta." : error.message,
    });
  }
}
