import { resolve4, resolveTxt } from "node:dns/promises";
import { isIP } from "node:net";
import https from "node:https";
import {
  isVerificationToken,
  normalizeAuthorizedDomain,
  normalizeToolDomain,
  verificationRecordName,
} from "../fraud-domain-verification.mjs";

const VERIFICATION_PREFIX = "nex-fraud-verification=";

export { normalizeAuthorizedDomain, normalizeToolDomain, verificationRecordName } from "../fraud-domain-verification.mjs";

function isPublicIpv4(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || b === 168)) return false;
  if (a === 192 && b === 88 && parts[2] === 99) return false;
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
  if (a === 203 && b === 0) return false;
  return true;
}

export function isPublicAddress(address) {
  const family = isIP(String(address || ""));
  if (family === 4) return isPublicIpv4(address);
  return false;
}

export function dnsTxtMatches(records, token) {
  if (!Array.isArray(records) || !isVerificationToken(token)) return false;
  const expected = `${VERIFICATION_PREFIX}${token}`;
  return records.some((record) => Array.isArray(record) && record.join("").replace(/^"|"$/g, "") === expected);
}

export async function verifyDnsChallenge(domain, token, resolveTxtImpl = resolveTxt) {
  const recordName = verificationRecordName(domain);
  const records = await resolveTxtImpl(recordName);
  return dnsTxtMatches(records, token);
}

export async function resolvePublicAddresses(domain, resolvers = { resolve4 }) {
  let resolved;
  try {
    resolved = await resolvers.resolve4(domain);
  } catch (error) {
    if (["ENODATA", "ENOTFOUND"].includes(error?.code)) throw new Error("El dominio no tiene direcciones IPv4 públicas disponibles.");
    throw error;
  }
  const addresses = [...new Set(resolved)];
  if (!addresses.length) throw new Error("El dominio no tiene direcciones públicas disponibles.");
  if (addresses.some((address) => !isPublicAddress(address))) {
    throw new Error("El dominio resuelve a una dirección no pública; la comprobación se bloqueó.");
  }
  return addresses;
}

export function inspectHttpsHead(domain, address, requestImpl = https.request) {
  if (!isPublicAddress(address)) return Promise.reject(new Error("La dirección de destino no es pública."));
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };
    const timer = setTimeout(() => {
      request?.destroy(new Error("La conexión superó el límite de tiempo."));
    }, 8_000);
    let request;
    try {
      request = requestImpl({
        hostname: domain,
        servername: domain,
        method: "HEAD",
        path: "/",
        agent: false,
        timeout: 8_000,
        lookup: (_hostname, _options, callback) => callback(null, address, isIP(address)),
      }, (response) => {
        const headers = {};
        for (const name of [
          "strict-transport-security",
          "content-security-policy",
          "x-content-type-options",
          "x-frame-options",
          "referrer-policy",
          "permissions-policy",
        ]) {
          const value = response.headers?.[name];
          if (typeof value === "string") headers[name] = value.slice(0, 500);
        }
        const location = response.headers?.location;
        if (typeof location === "string" && location.length <= 2048) headers.location = location;
        const result = {
          status: Number(response.statusCode) || 0,
          tlsAuthorized: response.socket?.authorized === true,
          headers,
        };
        response.destroy?.();
        finish(resolve, result);
      });
      request.on("timeout", () => request.destroy(new Error("La conexión superó el límite de tiempo.")));
      request.on("error", (error) => finish(reject, error));
      request.end();
    } catch (error) {
      finish(reject, error);
    }
  });
}

export const __testHooks = { isPublicIpv4 };
