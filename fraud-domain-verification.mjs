const DNS_LABEL = "_nex-fraud-verify";

export function normalizeAuthorizedDomain(value) {
  const candidate = String(value || "").trim();
  if (!candidate || candidate.length > 2048) throw new Error("Escribe un dominio válido.");
  let url;
  try {
    url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
  } catch {
    throw new Error("Escribe un dominio válido, por ejemplo https://ejemplo.com.");
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const domainPattern = /^(?=.{1,230}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !domainPattern.test(hostname) ||
    ["localhost", "local", "internal", "test", "example", "invalid"].includes(hostname.split(".").at(-1))
  ) {
    throw new Error("Solo se admiten dominios públicos HTTPS, sin IP, rutas especiales ni puertos personalizados.");
  }
  return hostname;
}

export function normalizeToolDomain(value) {
  const hostname = normalizeAuthorizedDomain(value);
  const protectedDomains = ["nexvoltk.com.br"];
  const isProtected =
    protectedDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`)) ||
    hostname === "nexk-token.vercel.app" ||
    hostname.endsWith(".vercel.app");
  if (isProtected) throw new Error("No se puede autorizar el dominio de esta app ni dominios compartidos de alojamiento.");
  return hostname;
}

export function verificationRecordName(domain) {
  const hostname = normalizeAuthorizedDomain(domain);
  const name = `${DNS_LABEL}.${hostname}`;
  if (name.length > 253) throw new Error("El dominio es demasiado largo para el registro de verificación.");
  return name;
}

export function isVerificationToken(token) {
  return /^[a-f0-9-]{36}$/i.test(String(token || ""));
}
