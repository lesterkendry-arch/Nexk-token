const MAX_SOURCE_BYTES = 1_000_000;

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function attribute(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = String(tag).match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return decodeEntities(match?.[1] ?? match?.[2] ?? match?.[3] ?? "");
}

function parseWebUrl(value, baseUrl = "") {
  try {
    const url = new URL(value, baseUrl || undefined);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function hostOf(value, baseUrl = "") {
  return parseWebUrl(value, baseUrl)?.hostname.toLowerCase().replace(/^www\./, "") || "";
}

function collectOrganizationData(source) {
  const records = [];
  const blocks = source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi);
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== "object") return;
    const types = Array.isArray(value["@type"]) ? value["@type"] : [value["@type"]];
    if (types.some((type) => /organization|corporation|localbusiness/i.test(String(type || "")))) {
      const address = value.address && typeof value.address === "object" ? value.address : {};
      const location = [address.addressLocality, address.addressRegion, address.addressCountry]
        .filter((part) => typeof part === "string" && part.trim())
        .join(", ");
      records.push({
        name: String(value.name || "").slice(0, 160),
        legalName: String(value.legalName || "").slice(0, 160),
        url: parseWebUrl(String(value.url || ""))?.href.slice(0, 500) || "",
        location: location.slice(0, 180),
        email: String(value.email || "").replace(/^mailto:/i, "").slice(0, 254),
      });
    }
    for (const child of Object.values(value)) visit(child);
  };

  for (const match of blocks) {
    if (!/application\/ld\+json/i.test(attribute(`<script ${match[1]}>`, "type"))) continue;
    try { visit(JSON.parse(decodeEntities(match[2]))); } catch {}
  }
  const siteName = source.match(/<meta\b[^>]*>/gi)
    ?.map((tag) => {
      const property = attribute(tag, "property") || attribute(tag, "name");
      return /^(?:og:site_name|application-name)$/i.test(property) ? attribute(tag, "content") : "";
    })
    .find(Boolean);
  if (siteName) records.push({ name: decodeEntities(siteName).slice(0, 160), legalName: "", url: "", location: "" });
  return records
    .filter((record) => record.name || record.legalName || record.url || record.location || record.email)
    .filter((record, index, all) => all.findIndex((candidate) => JSON.stringify(candidate) === JSON.stringify(record)) === index)
    .slice(0, 10);
}

const technologyRules = [
  ["WordPress", /(?:wp-content|wp-includes|name=["']generator["'][^>]+wordpress)/i],
  ["Shopify", /(?:cdn\.shopify\.com|shopify\.theme|myshopify\.com)/i],
  ["Wix", /(?:wixstatic\.com|wixsite\.com|wix\.com\/website)/i],
  ["Squarespace", /(?:squarespace\.com|static1\.squarespace\.com)/i],
  ["Webflow", /(?:webflow\.com|assets\.website-files\.com)/i],
  ["Drupal", /(?:\/sites\/default\/files\/|drupal\.js|drupalSettings)/i],
  ["Joomla", /(?:\/media\/system\/js\/|content=["']joomla)/i],
  ["Next.js", /(?:_next\/static|__NEXT_DATA__)/i],
  ["Nuxt", /(?:_nuxt\/|__NUXT__)/i],
  ["React", /(?:react-dom|data-reactroot|__REACT_DEVTOOLS_GLOBAL_HOOK__)/i],
  ["Vue", /(?:vue\.runtime|data-v-[a-f0-9]{4,}|__VUE__)/i],
  ["Angular", /(?:ng-version=|angular\.js)/i],
  ["jQuery", /(?:jquery(?:\.min)?\.js|jquery-[\d.]+)/i],
  ["Bootstrap", /(?:bootstrap(?:\.min)?\.(?:css|js)|bootstrapcdn)/i],
  ["Laravel", /(?:laravel_session|csrf-token[^>]+laravel)/i],
];

const socialHosts = [
  ["Instagram", /(^|\.)instagram\.com$/i],
  ["Facebook", /(^|\.)facebook\.com$/i],
  ["LinkedIn", /(^|\.)linkedin\.com$/i],
  ["X", /(^|\.)x\.com$/i],
  ["X", /(^|\.)twitter\.com$/i],
  ["YouTube", /(^|\.)youtube\.com$/i],
  ["TikTok", /(^|\.)tiktok\.com$/i],
  ["Threads", /(^|\.)threads\.net$/i],
];

export function analyzePageSource(sourceInput, pageUrlInput) {
  const source = String(sourceInput || "");
  if (!source || new TextEncoder().encode(source).byteLength > MAX_SOURCE_BYTES) {
    throw new Error("Aporta HTML entre 1 byte y 1 MB.");
  }

  const pageUrl = parseWebUrl(String(pageUrlInput || "").trim());
  if (!pageUrl) throw new Error("Indica una URL HTTP o HTTPS válida para interpretar los enlaces.");
  const baseUrl = pageUrl.href;
  const tags = [...source.matchAll(/<([a-z][\w:-]*)\b[^>]*>/gi)].map((match) => ({
    name: match[1].toLowerCase(),
    raw: match[0],
  }));
  const metaTags = tags.filter((tag) => tag.name === "meta");
  const title = decodeEntities(source.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1]
    ?.replace(/<[^>]*>/g, " ").trim().slice(0, 180) || "");
  const generator = metaTags
    .map((tag) => /^(?:generator)$/i.test(attribute(tag.raw, "name")) ? attribute(tag.raw, "content") : "")
    .find(Boolean) || "";

  const resourceTags = tags.filter((tag) => ["script", "img", "iframe", "link", "source"].includes(tag.name));
  const resourceUrls = resourceTags
    .map((tag) => attribute(tag.raw, tag.name === "link" ? "href" : "src"))
    .filter(Boolean);
  const resourceHosts = [...new Set(resourceUrls.map((value) => hostOf(value, baseUrl)).filter(Boolean))].slice(0, 100);
  const signatureText = [source, generator, ...resourceUrls].join("\n");
  const technologies = technologyRules
    .filter(([, pattern]) => pattern.test(signatureText))
    .map(([name]) => name);
  if (generator) technologies.unshift(`Generador: ${generator.slice(0, 100)}`);

  const anchors = [...source.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)];
  const links = anchors
    .map((match) => ({
      href: attribute(`<a ${match[1]}>`, "href"),
      label: decodeEntities(match[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 140),
    }))
    .filter((item) => item.href)
    .map((item) => ({
      ...item,
      url: parseWebUrl(item.href, baseUrl)?.href || "",
    }))
    .filter((item) => item.url)
    .slice(0, 100);

  const redirects = [];
  for (const meta of metaTags) {
    if (/^refresh$/i.test(attribute(meta.raw, "http-equiv"))) {
      const content = attribute(meta.raw, "content");
      const target = content.match(/(?:^|;)\s*url\s*=\s*['"]?([^'"]+)['"]?/i)?.[1]?.trim();
      const url = target ? parseWebUrl(target, baseUrl) : null;
      if (url) redirects.push({ kind: "Meta refresh declarado", url: url.href });
    }
  }
  const scriptText = [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)]
    .map((match) => match[1])
    .join("\n");
  const redirectPatterns = [
    /(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/gi,
    /(?:window\.)?location\.(?:assign|replace)\s*\(\s*["']([^"']+)["']\s*\)/gi,
  ];
  for (const pattern of redirectPatterns) {
    for (const match of scriptText.matchAll(pattern)) {
      const url = parseWebUrl(match[1], baseUrl);
      if (url) redirects.push({ kind: "Posible redirección en script", url: url.href });
    }
  }

  const visibleText = source
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ");
  const emails = new Set();
  for (const anchor of anchors) {
    const href = attribute(`<a ${anchor[1]}>`, "href");
    const match = href.match(/^mailto:([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})$/i);
    if (match) emails.add(match[1].toLowerCase());
  }
  for (const match of decodeEntities(visibleText).matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) emails.add(match[0].toLowerCase());
  const business = collectOrganizationData(source);
  for (const record of business) {
    if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(record.email)) emails.add(record.email.toLowerCase());
  }

  const socials = [];
  for (const link of links) {
    const url = parseWebUrl(link.url);
    const match = socialHosts.find(([, pattern]) => pattern.test(url.hostname));
    if (match) socials.push({ network: match[0], url: url.href });
  }
  const uniqueSocials = socials
    .filter((item, index, all) => all.findIndex((candidate) => candidate.url === item.url) === index)
    .slice(0, 30);

  const forms = tags.filter((tag) => tag.name === "form").map((tag) => {
    const action = attribute(tag.raw, "action");
    const url = action ? parseWebUrl(action, baseUrl) : pageUrl;
    return { method: (attribute(tag.raw, "method") || "GET").toUpperCase(), url: url?.href || baseUrl };
  }).slice(0, 30);
  const hasCspMeta = metaTags.some((tag) => /^content-security-policy$/i.test(attribute(tag.raw, "http-equiv")));
  const securitySignals = [];
  if (pageUrl.protocol !== "https:") securitySignals.push("La URL aportada usa HTTP; no se puede confirmar un canal cifrado.");
  if (pageUrl.protocol === "https:" && resourceUrls.some((value) => /^http:\/\//i.test(value))) {
    securitySignals.push("El HTML declara recursos HTTP dentro de una página HTTPS; podría existir contenido mixto.");
  }
  if (forms.some((form) => new URL(form.url).origin !== pageUrl.origin)) {
    securitySignals.push("Hay formularios cuyo destino visible pertenece a otro origen; verifica que sea intencional.");
  }
  if (!hasCspMeta) securitySignals.push("No aparece una política CSP en una etiqueta meta; las cabeceras HTTP no se revisan con este archivo.");
  securitySignals.push("El archivo HTML no permite comprobar TLS, cabeceras HTTP, DNS ni el estado actual del servidor.");

  return {
    pageUrl: baseUrl,
    title,
    technologies: [...new Set(technologies)].slice(0, 20),
    redirects: redirects.filter((item, index, all) => all.findIndex((candidate) => candidate.url === item.url) === index).slice(0, 20),
    links,
    resourceHosts,
    emails: [...emails].slice(0, 30),
    business,
    socials: uniqueSocials,
    securitySignals,
    formCount: forms.length,
  };
}

export function comparePageSources(firstSource, firstUrl, secondSource, secondUrl) {
  const first = analyzePageSource(firstSource, firstUrl);
  const second = analyzePageSource(secondSource, secondUrl);
  const firstHosts = new Set(first.resourceHosts);
  const firstTechnologies = new Set(first.technologies);
  return {
    firstUrl: first.pageUrl,
    secondUrl: second.pageUrl,
    sharedTechnologies: second.technologies.filter((name) => firstTechnologies.has(name)),
    sharedVisibleResourceHosts: second.resourceHosts.filter((host) => firstHosts.has(host)),
    warning: "La coincidencia describe únicamente el HTML aportado; no demuestra que los dominios compartan propietario, servidor o infraestructura.",
  };
}

export function extractThreatIndicators(textInput, limit = 30) {
  const text = String(textInput || "").slice(0, 8_000);
  const withoutEmails = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, " ");
  const candidates = new Set();
  const urlPattern = /https?:\/\/[^\s<>"'`]+/gi;
  const urls = [...withoutEmails.matchAll(urlPattern)];
  for (const match of urls) {
    candidates.add(match[0].replace(/[),.;!?]+$/, ""));
  }
  const withoutUrls = withoutEmails.replace(urlPattern, " ");
  const domainPattern = /(?:^|[^\w@.-])((?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}(?:\/[^\s<>"']*)?)/gi;
  for (const match of withoutUrls.matchAll(domainPattern)) candidates.add(match[1].replace(/[),.;!?]+$/, ""));
  return [...candidates].slice(0, Math.max(0, Math.min(30, limit)));
}

export function parseDatedLines(textInput) {
  const events = [];
  const skipped = [];
  for (const rawLine of String(textInput || "").slice(0, 20_000).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4})(?:[ T,]+(\d{1,2}:\d{2}(?::\d{2})?))?\b/);
    if (!match) {
      skipped.push(line.slice(0, 300));
      continue;
    }
    let year;
    let month;
    let day;
    if (/^\d{4}-/.test(match[1])) [year, month, day] = match[1].split("-").map(Number);
    else [day, month, year] = match[1].split(/[/.]/).map(Number);
    const [hours = 12, minutes = 0, seconds = 0] = (match[2] || "").split(":").map(Number);
    const date = new Date(year, month - 1, day, hours, minutes, seconds);
    if (
      Number.isNaN(date.getTime()) ||
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      hours > 23 ||
      minutes > 59 ||
      seconds > 59
    ) {
      skipped.push(line.slice(0, 300));
      continue;
    }
    const details = line.replace(match[0], " ").replace(/^[\s:–—-]+/, "").trim();
    events.push({
      at: date.toISOString(),
      title: "Acontecimiento aportado",
      note: details.slice(0, 1200) || line.slice(0, 1200),
    });
  }
  return { events, skipped };
}

export function publicReputationLinks(domainInput) {
  const domain = String(domainInput || "").trim().toLowerCase();
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) {
    throw new Error("Escribe solo un dominio público válido, sin ruta ni credenciales.");
  }
  const encoded = encodeURIComponent(domain);
  return [
    { name: "VirusTotal", url: `https://www.virustotal.com/gui/domain/${encoded}` },
    { name: "Google Safe Browsing", url: `https://transparencyreport.google.com/safe-browsing/search?url=${encoded}` },
    { name: "URLhaus", url: `https://urlhaus.abuse.ch/browse.php?search=${encoded}` },
  ];
}
