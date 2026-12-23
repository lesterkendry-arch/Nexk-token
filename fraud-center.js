import {
  analyzePageSource,
  comparePageSources,
  extractThreatIndicators,
  parseDatedLines,
  publicReputationLinks,
} from "./fraud-analysis.mjs";
import { readDocumentMetadata } from "./fraud-documents.mjs";
import {
  isVerificationToken,
  normalizeAuthorizedDomain,
  normalizeToolDomain,
  verificationRecordName,
} from "./fraud-domain-verification.mjs";

const CASE_STORAGE_KEY = "nex-fraud-center-cases-v1";
const INTEL_STORAGE_KEY = "nex-fraud-center-intel-v1";
const TIMELINE_STORAGE_KEY = "nex-fraud-center-timeline-v1";
const TOOL_F_STORAGE_KEY = "nex-fraud-tool-f-html-v1";
const TOOL_F_DOMAINS_KEY = "nex-fraud-tool-f-domains-v1";
const MAX_CASES = 100;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TOOL_F_HTML_CHARS = 1_000_000;
const MAX_TOOL_F_DOMAINS = 10;
const MAX_TIMELINE_EVENTS = 300;
let activeDomainChallenge = null;
let activeToolFChallenge = null;
let toolFRunning = false;

export function loadToolFHtml(storage = globalThis.localStorage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible.");
  return storage.getItem(TOOL_F_STORAGE_KEY) || "";
}

export function saveToolFHtml(source, storage = globalThis.localStorage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible.");
  const html = String(source ?? "");
  if (html.length > MAX_TOOL_F_HTML_CHARS) {
    throw new Error("El código supera el límite de 1.000.000 caracteres.");
  }
  storage.setItem(TOOL_F_STORAGE_KEY, html);
  return html.length;
}

export function clearToolFHtml(storage = globalThis.localStorage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible.");
  storage.removeItem(TOOL_F_STORAGE_KEY);
}

export function loadToolFAllowedDomains(storage = globalThis.localStorage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible.");
  const raw = storage.getItem(TOOL_F_DOMAINS_KEY);
  if (!raw) return [];
  let entries;
  try {
    entries = JSON.parse(raw);
  } catch {
    throw new Error("La lista local de dominios no se pudo leer.");
  }
  if (!Array.isArray(entries) || entries.length > MAX_TOOL_F_DOMAINS) {
    throw new Error("La lista local de dominios no es válida.");
  }
  const seen = new Set();
  return entries.map((entry) => {
    const domain = normalizeToolDomain(entry?.domain);
    if (!isVerificationToken(entry?.token) || seen.has(domain)) {
      throw new Error("La lista local contiene una verificación inválida.");
    }
    seen.add(domain);
    return { domain, token: String(entry.token) };
  });
}

export function saveToolFAllowedDomain(domainInput, token, storage = globalThis.localStorage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible.");
  const domain = normalizeToolDomain(domainInput);
  if (!isVerificationToken(token)) throw new Error("El token TXT no es válido.");
  const entries = loadToolFAllowedDomains(storage).filter((entry) => entry.domain !== domain);
  if (entries.length >= MAX_TOOL_F_DOMAINS) {
    throw new Error(`Puedes guardar hasta ${MAX_TOOL_F_DOMAINS} dominios verificados.`);
  }
  entries.push({ domain, token: String(token) });
  storage.setItem(TOOL_F_DOMAINS_KEY, JSON.stringify(entries));
  return entries;
}

export function removeToolFAllowedDomain(domainInput, storage = globalThis.localStorage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible.");
  const domain = normalizeToolDomain(domainInput);
  const entries = loadToolFAllowedDomains(storage).filter((entry) => entry.domain !== domain);
  storage.setItem(TOOL_F_DOMAINS_KEY, JSON.stringify(entries));
  return entries;
}

export function buildToolFDocument(source, allowedDomains = []) {
  const html = String(source ?? "");
  if (html.length > MAX_TOOL_F_HTML_CHARS) throw new Error("El código supera el límite de 1.000.000 caracteres.");
  const origins = [...new Set(allowedDomains.map((entry) => `https://${normalizeToolDomain(entry?.domain)}`))];
  const externalSources = origins.length ? origins.join(" ") : "'none'";
  const contentSecurityPolicy = [
    "default-src 'none'",
    `script-src 'unsafe-inline' ${origins.join(" ")}`.trim(),
    `style-src 'unsafe-inline' ${origins.join(" ")}`.trim(),
    `img-src data: blob: ${origins.join(" ")}`.trim(),
    `font-src data: ${origins.join(" ")}`.trim(),
    `connect-src ${externalSources}`,
    `media-src data: blob: ${origins.join(" ")}`.trim(),
    `frame-src ${externalSources}`,
    `form-action ${externalSources}`,
    "object-src 'none'",
    "base-uri 'none'",
    `navigate-to ${externalSources}`,
    "worker-src 'none'",
    "manifest-src 'none'",
  ].join("; ");
  const escapedPolicy = contentSecurityPolicy.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escapedPolicy}"></head><body>${html}</body></html>`;
}

const shortenerHosts = new Set([
  "bit.ly", "tinyurl.com", "t.co", "cutt.ly", "rb.gy", "is.gd", "rebrand.ly",
]);

export function parsePublicIndicator(input) {
  const raw = String(input || "").trim();
  if (!raw || raw.length > 2048 || /\s/.test(raw) || raw.startsWith("//")) {
    throw new Error("Escribe un dominio o una URL pública válida.");
  }

  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new Error("No pude interpretar ese dominio o enlace.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Solo se permiten enlaces HTTP o HTTPS, sin credenciales.");
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Usa un dominio público, no una dirección local.");
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const octets = host.split(".").map(Number);
    const privateAddress =
      octets.some((value) => value > 255) ||
      octets[0] === 0 ||
      octets[0] === 10 ||
      octets[0] === 127 ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168);
    if (privateAddress) throw new Error("No se consultan direcciones IP privadas o locales.");
  } else if (!host.includes(".") || !/^[a-z0-9.-]+$/i.test(host)) {
    throw new Error("Usa un dominio o una URL pública válida.");
  }

  return { url, host: host.replace(/^www\./, ""), enteredHost: host };
}

export function assessPublicIndicator(input) {
  const { url, host } = parsePublicIndicator(input);
  const signals = [];
  const lowerUrl = url.href.toLowerCase();
  const labels = host.split(".");

  if (url.protocol !== "https:") signals.push("El enlace usa HTTP, no HTTPS.");
  if (host.split(".").some((label) => label.startsWith("xn--"))) {
    signals.push("El dominio usa caracteres internacionalizados (punycode); revisa si imita otro nombre.");
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    signals.push("La dirección usa una IP en lugar de un nombre de dominio.");
  }
  if (labels.length >= 5) signals.push("El dominio tiene varios subdominios; comprueba cuál es el dominio principal.");
  if ([...shortenerHosts].some((shortener) => host === shortener || host.endsWith(`.${shortener}`))) {
    signals.push("El enlace usa un acortador y oculta su destino final.");
  }
  if (/(login|signin|verify|verification|password|pix|bonus|prize|support|urgent|claim|wallet|secure)/i.test(lowerUrl)) {
    signals.push("La URL contiene palabras que suelen aparecer en páginas de inicio de sesión o reclamos; verifica el contexto.");
  }
  if (url.port && !["80", "443"].includes(url.port)) signals.push("El enlace usa un puerto poco habitual.");

  return {
    url,
    host,
    signals,
    level: signals.length >= 3 ? "signal" : signals.length ? "review" : "none",
  };
}

function createNode(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function readCases() {
  try {
    const value = JSON.parse(localStorage.getItem(CASE_STORAGE_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => item && typeof item.id === "string" && typeof item.title === "string" &&
        typeof item.host === "string" && typeof item.indicator === "string")
      .slice(0, MAX_CASES)
      .map((item) => ({
        ...item,
        evidence: Array.isArray(item.evidence) ? item.evidence.filter((evidence) => evidence && typeof evidence.at === "string") : [],
        events: Array.isArray(item.events) ? item.events.filter((event) => event && typeof event.at === "string" && typeof event.title === "string") : [],
      }));
  } catch {
    return [];
  }
}

function saveCases(cases) {
  localStorage.setItem(CASE_STORAGE_KEY, JSON.stringify(cases.slice(0, MAX_CASES)));
}

function formatDate(value, withTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es", withTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" }).format(date);
}

export function groupAlertsByDate(alerts) {
  const counts = new Map();
  for (const alert of Array.isArray(alerts) ? alerts : []) {
    const timestamp = Date.parse(alert?.publishedAt || "");
    if (!Number.isFinite(timestamp)) continue;
    const date = new Date(timestamp).toISOString().slice(0, 10);
    counts.set(date, (counts.get(date) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([date, count]) => ({ date, timestamp: Date.parse(`${date}T00:00:00Z`), count }))
    .sort((left, right) => left.timestamp - right.timestamp);
}

function linkForPublicSource(label, url) {
  const link = createNode("a", "fc-related-link", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function makeCaseFromForm({ title: rawTitle, indicator: rawIndicator, summary: rawSummary, evidenceUrl: rawEvidenceUrl }) {
  const title = String(rawTitle || "").trim();
  const indicator = String(rawIndicator || "").trim();
  const summary = String(rawSummary || "").trim();
  const evidenceInput = String(rawEvidenceUrl || "").trim();
  if (!title || !summary) throw new Error("Completa el nombre y el resumen del caso.");
  if (title.length > 100 || summary.length > 1200) throw new Error("Revisa el límite de caracteres.");

  const parsed = parsePublicIndicator(indicator);
  let evidenceUrl = "";
  if (evidenceInput) {
    try {
      const evidence = new URL(evidenceInput);
      if (evidence.protocol !== "https:" || evidence.username || evidence.password) throw new Error();
      evidenceUrl = evidence.toString();
    } catch {
      throw new Error("El enlace de evidencia debe usar HTTPS y no incluir credenciales.");
    }
  }

  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title,
    indicator: parsed.url.href,
    host: parsed.host,
    summary,
    createdAt: now,
    evidence: evidenceUrl ? [{ url: evidenceUrl, note: "Enlace añadido al crear el caso.", at: now }] : [],
    events: [{ id: crypto.randomUUID(), title: "Caso creado", note: summary, at: now }],
  };
}

function renderCases(cases, selectedId, onSelect) {
  const list = document.getElementById("fraudCaseList");
  const history = document.getElementById("fraudHistoryList");
  if (!list || !history) return;
  list.replaceChildren();
  history.replaceChildren();

  if (!cases.length) {
    list.append(createNode("div", "fc-empty", "Todavía no hay expedientes en este navegador."));
    history.append(createNode("div", "fc-empty", "El historial está vacío."));
    return;
  }

  for (const item of [...cases].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const button = createNode("button", `fc-case-card${item.id === selectedId ? " is-selected" : ""}`);
    button.type = "button";
    button.append(createNode("strong", "", item.title), createNode("span", "", item.host));
    button.addEventListener("click", () => onSelect(item.id));
    list.append(button);

    const historyCard = createNode("article", "fc-history-card");
    const summary = createNode("div");
    summary.append(
      createNode("h3", "", item.title),
      createNode("p", "", `${item.host} · ${formatDate(item.createdAt)}`),
    );
    const open = createNode("button", "fc-button fc-button-secondary", "Abrir");
    open.type = "button";
    open.addEventListener("click", () => {
      document.querySelector('[data-fraud-tab="cases"]')?.click();
      onSelect(item.id);
    });
    historyCard.append(summary, open);
    history.append(historyCard);
  }
}

function renderCaseDetail(cases, selectedId, onChange) {
  const container = document.getElementById("fraudCaseDetail");
  const item = cases.find((candidate) => candidate.id === selectedId);
  container.replaceChildren();
  if (!item) {
    const empty = createNode("div", "fc-empty");
    empty.append(
      createNode("strong", "", "No hay un expediente seleccionado."),
      createNode("span", "", "Crea un caso para añadir notas, evidencia y eventos a su cronología."),
    );
    container.append(empty);
    return;
  }

  const card = createNode("article", "fc-case-detail-card");
  const header = createNode("div", "fc-case-detail-header");
  const titleBlock = createNode("div");
  titleBlock.append(
    createNode("p", "fc-eyebrow", `EXPEDIENTE · ${formatDate(item.createdAt)}`),
    createNode("h3", "", item.title),
    createNode("p", "fc-case-indicator", item.indicator),
  );
  const print = createNode("button", "fc-button fc-button-secondary", "Imprimir / PDF");
  print.type = "button";
  print.addEventListener("click", () => printCase());
  header.append(titleBlock, print);
  card.append(header);

  const facts = createNode("div", "fc-case-facts");
  let signalCount = 0;
  try { signalCount = assessPublicIndicator(item.indicator).signals.length; } catch {}
  [
    ["Indicador", item.host],
    ["Señales heurísticas", signalCount ? String(signalCount) : "Ninguna detectada"],
    ["Eventos", String(item.events.length)],
  ].forEach(([label, value]) => {
    const fact = createNode("div", "fc-fact");
    fact.append(createNode("small", "", label), createNode("strong", "", value));
    facts.append(fact);
  });
  card.append(facts, createNode("p", "", item.summary));

  const evidenceHeading = createNode("strong", "", "Evidencias públicas registradas");
  card.append(evidenceHeading);
  const evidenceList = createNode("ul", "fc-evidence-list");
  if (item.evidence.length) {
    for (const evidence of item.evidence) {
      const entry = createNode("li");
      if (evidence.url) {
        const anchor = linkForPublicSource(evidence.url, evidence.url);
        anchor.className = "fc-external-link";
        entry.append(anchor);
      }
      if (evidence.note) entry.append(document.createTextNode(` ${evidence.note}`));
      entry.append(document.createTextNode(` · ${formatDate(evidence.at, true)}`));
      evidenceList.append(entry);
    }
  } else {
    evidenceList.append(createNode("li", "", "No se añadieron enlaces públicos."));
  }
  card.append(evidenceList, createNode("strong", "", "Cronología"));

  const timeline = createNode("div", "fc-timeline");
  for (const event of [...item.events].sort((a, b) => a.at.localeCompare(b.at))) {
    const entry = createNode("div", "fc-timeline-item");
    entry.append(
      createNode("time", "", formatDate(event.at, true)),
      createNode("strong", "", event.title),
      createNode("p", "", event.note),
    );
    timeline.append(entry);
  }
  card.append(timeline);

  const form = createNode("form", "fc-inline-form");
  form.innerHTML = `
    <label for="fraudTimelineTitle">Añadir evento o nota a la cronología</label>
    <input id="fraudTimelineTitle" name="timelineTitle" maxlength="100" required placeholder="Qué ocurrió o qué se observó">
    <textarea name="timelineNote" rows="2" maxlength="1200" placeholder="Detalles observables; evita datos personales." required></textarea>
    <label for="fraudEvidenceUrl">Añadir enlace público de evidencia</label>
    <input id="fraudEvidenceUrl" name="evidenceUrl" type="url" maxlength="2048" placeholder="https://…">
    <button class="fc-button fc-button-secondary" type="submit">Guardar en el caso</button>`;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const titleValue = String(form.elements.timelineTitle.value || "").trim();
      const noteValue = String(form.elements.timelineNote.value || "").trim();
      const evidenceValue = String(form.elements.evidenceUrl.value || "").trim();
      if (!titleValue || !noteValue) throw new Error("Escribe el evento y sus detalles.");
      const now = new Date().toISOString();
      const current = cases.find((candidate) => candidate.id === selectedId);
      let safeEvidenceUrl = "";
      if (evidenceValue) {
        try {
          const safeUrl = new URL(evidenceValue);
          if (safeUrl.protocol !== "https:" || safeUrl.username || safeUrl.password) throw new Error();
          safeEvidenceUrl = safeUrl.toString();
        } catch {
          throw new Error("El enlace de evidencia debe usar HTTPS y no incluir credenciales.");
        }
      }
      current.events.push({ id: crypto.randomUUID(), title: titleValue, note: noteValue, at: now });
      if (safeEvidenceUrl) current.evidence.push({ url: safeEvidenceUrl, note: "", at: now });
      saveCases(cases);
      onChange();
    } catch (error) {
      alert(error.message || "No se pudo guardar el evento.");
    }
  });
  card.append(form);

  const actions = createNode("div", "fc-detail-actions");
  const remove = createNode("button", "fc-button fc-button-danger", "Eliminar expediente");
  remove.type = "button";
  remove.addEventListener("click", () => {
    if (!confirm("¿Eliminar este expediente y su cronología de este navegador?")) return;
    onChange(item.id);
  });
  actions.append(remove);
  card.append(actions);
  container.append(card);
}

function printCase() {
  const view = document.getElementById("fraudCenterView");
  view.classList.add("printing-case");
  document.body.classList.add("printing-fraud-report");
  const cleanup = () => {
    view.classList.remove("printing-case");
    document.body.classList.remove("printing-fraud-report");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(cleanup, 1500);
}

function renderConnections(cases) {
  const empty = document.getElementById("fraudConnectionsEmpty");
  const wrap = document.getElementById("fraudConnectionMapWrap");
  const svg = document.getElementById("fraudConnectionMap");
  svg.replaceChildren();
  if (!cases.length) {
    empty.hidden = false;
    wrap.hidden = true;
    return;
  }

  empty.hidden = true;
  wrap.hidden = false;
  const ns = "http://www.w3.org/2000/svg";
  const orderedCases = [...cases].sort((left, right) => String(right.createdAt || "").localeCompare(String(left.createdAt || "")));
  const selectedCases = orderedCases.slice(0, 80);
  const hosts = [...new Set(selectedCases.map((item) => item.host))].slice(0, 80);
  const caption = document.getElementById("fraudConnectionCaption");
  caption.textContent = cases.length > selectedCases.length
    ? `Vista de ${selectedCases.length} expedientes recientes de ${cases.length}. Las líneas conectan dominios exactos y no prueban quién controla un sitio.`
    : "Las líneas muestran coincidencias exactas en tus expedientes; no confirman que dos sitios o casos tengan el mismo responsable.";
  const nodes = [];
  const centerX = 450;
  const centerY = 270;
  const ringRadius = Math.min(205, 80 + Math.max(hosts.length, selectedCases.length) * 4);

  hosts.forEach((host, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(hosts.length, 1);
    nodes.push({ id: `host-${host}`, label: host, kind: "host", x: centerX + Math.cos(angle) * ringRadius, y: centerY + Math.sin(angle) * ringRadius });
  });
  selectedCases.forEach((item, index) => {
    const angle = Math.PI / Math.max(selectedCases.length, 1) + (index * 2 * Math.PI) / Math.max(selectedCases.length, 1);
    nodes.push({ id: item.id, label: item.title, kind: "case", host: item.host, x: centerX + Math.cos(angle) * 105, y: centerY + Math.sin(angle) * 105 });
  });

  for (const item of selectedCases) {
    const hostNode = nodes.find((node) => node.kind === "host" && node.label === item.host);
    const caseNode = nodes.find((node) => node.kind === "case" && node.id === item.id);
    if (!hostNode || !caseNode) continue;
    const edge = document.createElementNS(ns, "line");
    edge.setAttribute("x1", String(hostNode.x));
    edge.setAttribute("y1", String(hostNode.y));
    edge.setAttribute("x2", String(caseNode.x));
    edge.setAttribute("y2", String(caseNode.y));
    edge.setAttribute("class", "fc-graph-edge");
    svg.append(edge);
  }

  for (const node of nodes) {
    const group = document.createElementNS(ns, "g");
    group.setAttribute("class", `fc-graph-node${node.kind === "case" ? " case-node" : ""}`);
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", String(node.x));
    circle.setAttribute("cy", String(node.y));
    circle.setAttribute("r", node.kind === "host" ? "11" : "9");
    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", String(node.x));
    text.setAttribute("y", String(node.y + 27));
    text.textContent = node.label.length > 24 ? `${node.label.slice(0, 21)}…` : node.label;
    const title = document.createElementNS(ns, "title");
    title.textContent = node.label;
    group.append(circle, text, title);
    svg.append(group);
  }
}

function renderDashboardActivity(alerts) {
  const chart = document.getElementById("fraudOverviewChart");
  const footnote = document.getElementById("fraudChartFootnote");
  if (!chart) return;
  const allPoints = groupAlertsByDate(alerts);
  chart.replaceChildren();
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "fc-generated-chart");
  svg.setAttribute("viewBox", "0 0 620 190");
  svg.setAttribute("role", "img");

  if (!allPoints.length) {
    svg.setAttribute("aria-label", "No hay alertas oficiales con fecha para graficar.");
    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", "310");
    text.setAttribute("y", "92");
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("class", "fc-chart-empty-label");
    text.textContent = "No hay alertas fechadas disponibles";
    svg.append(text);
    chart.append(svg);
    if (footnote) footnote.textContent = "El gráfico mostrará datos reales cuando las fuentes publiquen fechas.";
    return;
  }

  const points = allPoints.slice(-14);
  const trimmed = allPoints.length > points.length;
  const maxCount = Math.max(...points.map((point) => point.count), 1);
  const left = 42;
  const right = 15;
  const top = 20;
  const baseline = 143;
  const plotWidth = 620 - left - right;
  const plotHeight = baseline - top;
  const firstTimestamp = points[0].timestamp;
  const lastTimestamp = points[points.length - 1].timestamp;
  const span = lastTimestamp - firstTimestamp;
  const xFor = (timestamp, index) => span === 0
    ? left + plotWidth / 2
    : left + ((timestamp - firstTimestamp) / span) * plotWidth;

  for (let line = 0; line <= 3; line++) {
    const y = top + (plotHeight / 3) * line;
    const grid = document.createElementNS(ns, "line");
    grid.setAttribute("x1", String(left));
    grid.setAttribute("x2", String(620 - right));
    grid.setAttribute("y1", String(y));
    grid.setAttribute("y2", String(y));
    grid.setAttribute("class", "fc-chart-gridline");
    svg.append(grid);
  }

  const averageStep = points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;
  const barWidth = Math.max(9, Math.min(28, averageStep * 0.58));
  points.forEach((point, index) => {
    const x = xFor(point.timestamp, index);
    const height = (point.count / maxCount) * (plotHeight - 8);
    const rect = document.createElementNS(ns, "rect");
    rect.setAttribute("x", String(x - barWidth / 2));
    rect.setAttribute("y", String(baseline - height));
    rect.setAttribute("width", String(barWidth));
    rect.setAttribute("height", String(height));
    rect.setAttribute("rx", "3");
    rect.setAttribute("class", "fc-chart-bar");
    const title = document.createElementNS(ns, "title");
    title.textContent = `${point.date}: ${point.count} ${point.count === 1 ? "alerta oficial" : "alertas oficiales"}`;
    rect.append(title);
    svg.append(rect);

    const value = document.createElementNS(ns, "text");
    value.setAttribute("x", String(x));
    value.setAttribute("y", String(Math.max(top + 9, baseline - height - 5)));
    value.setAttribute("text-anchor", "middle");
    value.setAttribute("class", "fc-chart-value");
    value.textContent = String(point.count);
    svg.append(value);

    if (index === 0 || index === points.length - 1 || index === Math.floor((points.length - 1) / 2)) {
      const label = document.createElementNS(ns, "text");
      label.setAttribute("x", String(x));
      label.setAttribute("y", "168");
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("class", "fc-chart-date");
      label.textContent = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(point.timestamp));
      svg.append(label);
    }
  });

  svg.setAttribute("aria-label", `Cantidad diaria de alertas oficiales por fecha. ${allPoints.reduce((sum, point) => sum + point.count, 0)} alertas en ${allPoints.length} fechas.`);
  chart.append(svg);
  if (footnote) {
    footnote.textContent = trimmed
      ? `Mostrando las 14 fechas más recientes de ${allPoints.length}; el conteo es de publicaciones, no de estafas.`
      : `Alertas oficiales agrupadas por fecha de publicación; no mide la cantidad de estafas.`;
  }
}

function renderDashboardMap(cases) {
  const container = document.getElementById("fraudDashboardMap");
  if (!container) return;
  container.querySelector("svg")?.remove();
  let empty = container.querySelector(".fc-mini-map-empty");
  if (!cases.length) {
    if (!empty) {
      empty = createNode("div", "fc-mini-map-empty");
      empty.append(createNode("strong", "", "Sin relaciones registradas"), createNode("span", "", "El mapa usa coincidencias exactas de host."));
      container.append(empty);
    }
    container.setAttribute("aria-label", "Sin expedientes locales para mostrar en el mapa de relaciones.");
    return;
  }

  empty?.remove();
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "fc-mini-map-svg");
  svg.setAttribute("viewBox", "0 0 520 115");
  svg.setAttribute("role", "img");
  const latest = [...cases]
    .sort((left, right) => String(right.createdAt || "").localeCompare(String(left.createdAt || "")))
    .slice(0, 6);
  const hosts = [...new Set(latest.map((item) => item.host))].slice(0, 6);
  const hostX = 170;
  const caseX = 350;
  const hostY = new Map(hosts.map((host, index) => [host, 18 + (index * 78) / Math.max(hosts.length - 1, 1)]));
  const caseY = new Map(latest.map((item, index) => [item.id, 18 + (index * 78) / Math.max(latest.length - 1, 1)]));

  for (const item of latest) {
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", String(hostX));
    line.setAttribute("y1", String(hostY.get(item.host)));
    line.setAttribute("x2", String(caseX));
    line.setAttribute("y2", String(caseY.get(item.id)));
    line.setAttribute("class", "fc-mini-map-edge");
    svg.append(line);
  }

  for (const [host, y] of hostY) {
    const label = document.createElementNS(ns, "text");
    label.setAttribute("x", "8");
    label.setAttribute("y", String(y + 3));
    label.setAttribute("class", "fc-mini-map-label");
    label.textContent = host.length > 23 ? `${host.slice(0, 20)}…` : host;
    svg.append(label);
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", String(hostX));
    circle.setAttribute("cy", String(y));
    circle.setAttribute("r", "5");
    circle.setAttribute("class", "fc-mini-map-host");
    const title = document.createElementNS(ns, "title");
    title.textContent = host;
    circle.append(title);
    svg.append(circle);
  }
  for (const item of latest) {
    const label = document.createElementNS(ns, "text");
    label.setAttribute("x", "362");
    label.setAttribute("y", String(caseY.get(item.id) + 3));
    label.setAttribute("class", "fc-mini-map-label");
    const titleText = item.title.length > 22 ? `${item.title.slice(0, 19)}…` : item.title;
    label.textContent = titleText;
    svg.append(label);
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", String(caseX));
    circle.setAttribute("cy", String(caseY.get(item.id)));
    circle.setAttribute("r", "5");
    circle.setAttribute("class", "fc-mini-map-case");
    const title = document.createElementNS(ns, "title");
    title.textContent = `${item.title} · ${item.host}`;
    circle.append(title);
    svg.append(circle);
  }
  container.append(svg);
  container.setAttribute("aria-label", `Mapa local con ${hosts.length} dominios y ${latest.length} expedientes${cases.length > latest.length ? `, de ${cases.length} totales` : ""}.`);
}

function renderSearch(input, cases) {
  const results = document.getElementById("fraudSearchResults");
  const status = document.getElementById("fraudSearchStatus");
  results.replaceChildren();
  try {
    const report = assessPublicIndicator(input);
    status.textContent = "Análisis local completado. Las señales son indicios, no una conclusión.";
    const summary = createNode("div", "fc-risk-summary");
    summary.dataset.risk = report.level;
    const label = report.level === "signal"
      ? "Varias señales para revisar"
      : report.level === "review"
        ? "Hay una señal para revisar"
        : "No se detectaron señales en esta revisión local";
    summary.append(createNode("strong", "", label), createNode("span", "", report.host));
    if (report.signals.length) {
      const list = createNode("ul", "fc-risk-list");
      report.signals.forEach((signal) => list.append(createNode("li", "", signal)));
      summary.append(list);
    } else {
      summary.append(createNode("p", "", "Esto no demuestra que el sitio sea legítimo ni que esté libre de amenazas."));
    }
    results.append(summary);

    const matches = cases.filter((item) => item.host === report.host);
    const caseCard = createNode("div", "fc-result-card");
    caseCard.append(createNode("h3", "", "Coincidencias en tus expedientes locales"));
    if (!matches.length) {
      caseCard.append(createNode("p", "", "No hay coincidencias exactas en el historial guardado en este navegador."));
    } else {
      const list = createNode("ul", "fc-risk-list");
      matches.forEach((item) => {
        const line = createNode("li");
        const button = createNode("button", "fc-external-link", item.title);
        button.type = "button";
        button.addEventListener("click", () => {
          showFraudPage("cases");
          window.fraudCenterSelectCase?.(item.id);
        });
        line.append(button);
        list.append(line);
      });
      caseCard.append(list);
    }
    results.append(caseCard);

    const external = createNode("div", "fc-result-card");
    external.append(createNode("h3", "", "Fuentes públicas para verificar"));
    const sourceLinks = createNode("div");
    sourceLinks.append(
      linkForPublicSource("Google Safe Browsing", `https://transparencyreport.google.com/safe-browsing/search?url=${encodeURIComponent(report.url.href)}`),
      linkForPublicSource("VirusTotal", `https://www.virustotal.com/gui/domain/${encodeURIComponent(report.host)}`),
      linkForPublicSource("urlscan.io", `https://urlscan.io/search/#domain:${encodeURIComponent(report.host)}`),
    );
    external.append(sourceLinks, createNode("p", "fc-disclaimer", "Los enlaces abren servicios externos. La web no consulta ni almacena allí el resultado."));
    results.append(external);
  } catch (error) {
    status.textContent = error.message || "No se pudo analizar el indicador.";
  }
}

function decodeExifText(view, start, count) {
  const bytes = [];
  for (let index = 0; index < count; index++) {
    const value = view.getUint8(start + index);
    if (!value) break;
    bytes.push(value);
  }
  return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
}

function parseTiff(view, base) {
  if (base + 8 > view.byteLength) return {};
  const byteOrder = view.getUint16(base, false);
  const little = byteOrder === 0x4949;
  if (!little && byteOrder !== 0x4d4d) return {};
  const u16 = (offset) => view.getUint16(offset, little);
  const u32 = (offset) => view.getUint32(offset, little);
  if (u16(base + 2) !== 42) return {};

  const readIfd = (relativeOffset) => {
    const start = base + relativeOffset;
    if (start + 2 > view.byteLength) return {};
    const count = Math.min(u16(start), 512);
    const entries = {};
    for (let index = 0; index < count; index++) {
      const offset = start + 2 + index * 12;
      if (offset + 12 > view.byteLength) break;
      const tag = u16(offset);
      const type = u16(offset + 2);
      const valueCount = u32(offset + 4);
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 })[type] || 0;
      if (!size || !valueCount || valueCount > 2048) continue;
      const total = size * valueCount;
      const dataStart = base + (total > 4 ? u32(offset + 8) : offset + 8 - base);
      if (dataStart < base || dataStart + total > view.byteLength) continue;
      let value;
      if (type === 2) {
        value = decodeExifText(view, dataStart, valueCount);
      } else if (type === 3) {
        value = valueCount === 1 ? u16(dataStart) : Array.from({ length: valueCount }, (_, i) => u16(dataStart + i * 2));
      } else if (type === 4) {
        value = valueCount === 1 ? u32(dataStart) : Array.from({ length: valueCount }, (_, i) => u32(dataStart + i * 4));
      } else if (type === 5) {
        value = Array.from({ length: valueCount }, (_, i) => {
          const numerator = u32(dataStart + i * 8);
          const denominator = u32(dataStart + i * 8 + 4);
          return denominator ? numerator / denominator : 0;
        });
      }
      if (value !== undefined) entries[tag] = value;
    }
    return entries;
  };

  const ifd0 = readIfd(u32(base + 4));
  const exif = Number.isInteger(ifd0[0x8769]) ? readIfd(ifd0[0x8769]) : {};
  const gps = Number.isInteger(ifd0[0x8825]) ? readIfd(ifd0[0x8825]) : {};
  const metadata = {
    model: ifd0[0x0110] || "",
    software: ifd0[0x0131] || "",
    date: exif[0x9003] || ifd0[0x0132] || "",
    orientation: ifd0[0x0112] || "",
  };
  const lat = gps[2];
  const lon = gps[4];
  if (Array.isArray(lat) && lat.length === 3 && Array.isArray(lon) && lon.length === 3) {
    const latitude = lat[0] + lat[1] / 60 + lat[2] / 3600;
    const longitude = lon[0] + lon[1] / 60 + lon[2] / 3600;
    metadata.gps = `${gps[1] === "S" ? "-" : ""}${latitude.toFixed(6)}, ${gps[3] === "W" ? "-" : ""}${longitude.toFixed(6)}`;
  }
  return metadata;
}

function findExif(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12) return {};
  if (view.getUint16(0, false) === 0xffd8) {
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      if (view.getUint8(offset) !== 0xff) { offset++; continue; }
      const marker = view.getUint8(offset + 1);
      if (marker === 0xd9 || marker === 0xda) break;
      const size = view.getUint16(offset + 2, false);
      const dataStart = offset + 4;
      if (size < 2 || dataStart + size - 2 > view.byteLength) break;
      if (marker === 0xe1 && dataStart + 8 < view.byteLength &&
          view.getUint32(dataStart, false) === 0x45786966 &&
          view.getUint16(dataStart + 4, false) === 0) {
        return parseTiff(view, dataStart + 6);
      }
      offset += size + 2;
    }
  }

  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (signature.every((value, index) => view.getUint8(index) === value)) {
    let offset = 8;
    while (offset + 12 <= view.byteLength) {
      const length = view.getUint32(offset, false);
      if (length > view.byteLength || offset + 12 + length > view.byteLength) break;
      const type = String.fromCharCode(view.getUint8(offset + 4), view.getUint8(offset + 5), view.getUint8(offset + 6), view.getUint8(offset + 7));
      if (type === "eXIf") {
        let base = offset + 8;
        if (view.getUint32(base, false) === 0x45786966) base += 6;
        return parseTiff(view, base);
      }
      offset += 12 + length;
    }
  }

  if (view.byteLength >= 16 &&
      view.getUint32(0, true) === 0x46464952 &&
      view.getUint32(8, false) === 0x57454250) {
    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const type = String.fromCharCode(
        view.getUint8(offset),
        view.getUint8(offset + 1),
        view.getUint8(offset + 2),
        view.getUint8(offset + 3),
      );
      const length = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      if (length > view.byteLength || dataStart + length > view.byteLength) break;
      if (type === "EXIF") {
        let base = dataStart;
        if (length >= 6 &&
            view.getUint32(base, false) === 0x45786966 &&
            view.getUint16(base + 4, false) === 0) {
          base += 6;
        }
        return parseTiff(view, base);
      }
      offset = dataStart + length + (length % 2);
    }
  }
  return {};
}

function showPhotoMetadata(file, metadata, onStrip, isImage) {
  const results = document.getElementById("fraudPhotoResults");
  const container = document.getElementById("fraudPhotoMetadata");
  const button = document.getElementById("fraudStripMetadata");
  const status = document.getElementById("fraudPhotoStatus");
  const publicSearch = document.getElementById("fraudPhotoPublicSearch");
  container.replaceChildren();
  results.hidden = false;
  button.hidden = !isImage;
  button.disabled = !isImage;
  button.onclick = onStrip;
  publicSearch.hidden = !isImage;
  publicSearch.disabled = !isImage;
  const fields = [
    ["Archivo", file.name],
    ["Tamaño", `${(file.size / 1024 / 1024).toFixed(2)} MB`],
    ["Formato", metadata.format || file.type || "No identificado"],
    ["Título", metadata.title || "No disponible"],
    ["Fecha de creación", metadata.createdAt || metadata.date || "No disponible"],
    ["Fecha de modificación", metadata.modifiedAt || "No disponible"],
    ["Dispositivo / cámara", metadata.model || "No disponible"],
    ["Software de creación", metadata.creatorSoftware || metadata.software || metadata.producerSoftware || "No disponible"],
    ["GPS", metadata.gps ? "Ubicación presente (oculta)" : isImage ? "No se encontraron coordenadas EXIF" : "No aplica"],
  ];
  fields.forEach(([label, value]) => {
    const item = createNode("div", "fc-metadata-item");
    item.append(createNode("small", "", label), createNode("strong", "", value));
    if (label === "GPS" && metadata.gps) {
      const reveal = createNode("button", "fc-related-link", "Mostrar coordenadas");
      reveal.type = "button";
      reveal.addEventListener("click", () => {
        item.querySelector("strong").textContent = metadata.gps;
        reveal.remove();
      });
      item.append(reveal);
    }
    container.append(item);
  });
  status.textContent = isImage
    ? "El análisis se hizo en este dispositivo; no se envió el archivo."
    : "Se leyeron solo propiedades disponibles en el documento, en este dispositivo.";
}

function stripPhotoMetadata(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No se pudo preparar la imagen.");
        context.drawImage(image, 0, 0);
        const mime = ["image/jpeg", "image/png", "image/webp"].includes(file.type) ? file.type : "image/png";
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          if (!blob) return reject(new Error("El navegador no pudo crear la copia."));
          resolve(blob);
        }, mime, 0.92);
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo abrir esta imagen."));
    };
    image.src = objectUrl;
  });
}

let currentAlerts = [];
let activeFraudPage = "home";

function renderToolFAllowedDomains() {
  const list = document.getElementById("fraudToolFDomainList");
  if (!list) return [];
  list.replaceChildren();
  let entries;
  try {
    entries = loadToolFAllowedDomains();
  } catch (error) {
    const status = document.getElementById("fraudToolFDnsStatus");
    if (status) status.textContent = error.message || "No se pudo leer la lista local.";
    return [];
  }
  if (!entries.length) {
    list.append(createNode("p", "fc-report-empty", "Todavía no hay dominios verificados."));
    return entries;
  }
  for (const entry of entries) {
    const row = createNode("div", "fc-tool-domain-row");
    row.append(createNode("code", "", `https://${entry.domain}`));
    const remove = createNode("button", "fc-tool-domain-remove", "Quitar");
    remove.type = "button";
    remove.addEventListener("click", () => {
      try {
        removeToolFAllowedDomain(entry.domain);
        const preview = document.getElementById("fraudToolFPreview");
        if (preview) {
          preview.srcdoc = "";
          preview.hidden = true;
        }
        renderToolFAllowedDomains();
        const status = document.getElementById("fraudToolFDnsStatus");
        if (status) status.textContent = `Se quitó ${entry.domain} de la lista permitida.`;
      } catch (error) {
        const status = document.getElementById("fraudToolFDnsStatus");
        if (status) status.textContent = error.message || "No se pudo quitar el dominio.";
      }
    });
    row.append(remove);
    list.append(row);
  }
  return entries;
}

async function runToolFPreview() {
  const editor = document.getElementById("fraudToolFSource");
  const status = document.getElementById("fraudToolFStatus");
  const preview = document.getElementById("fraudToolFPreview");
  const button = document.getElementById("fraudToolFRun");
  if (toolFRunning) return;
  const source = editor.value;
  if (!source.trim()) {
    status.textContent = "Pega o escribe código HTML antes de probarlo.";
    return;
  }
  let domains;
  try {
    domains = loadToolFAllowedDomains();
    if (!domains.length) throw new Error("Verifica al menos un dominio propio antes de ejecutar el HTML.");
    saveToolFHtml(source);
    buildToolFDocument(source, domains);
  } catch (error) {
    status.textContent = error.message || "No se pudo preparar la vista aislada.";
    return;
  }

  toolFRunning = true;
  button.disabled = true;
  document.querySelectorAll(".fc-tool-domain-remove").forEach((control) => { control.disabled = true; });
  status.textContent = "Volviendo a verificar los registros TXT permitidos…";
  try {
    const results = await Promise.all(domains.map((entry) =>
      postAuthorizedCheck({ action: "verify-tool-domain", domain: entry.domain, token: entry.token })
    ));
    if (results.some((result, index) => result.verified !== true || result.domain !== domains[index].domain)) {
      throw new Error("Uno de los dominios ya no tiene una prueba TXT válida. Verifícalo de nuevo.");
    }
    preview.srcdoc = buildToolFDocument(source, domains);
    preview.hidden = false;
    status.textContent = "Código ejecutado en un marco aislado. Las conexiones y recursos están limitados a los dominios verificados.";
  } catch (error) {
    preview.srcdoc = "";
    preview.hidden = true;
    status.textContent = error.message || "No se pudo verificar la lista de dominios.";
  } finally {
    toolFRunning = false;
    button.disabled = false;
    document.querySelectorAll(".fc-tool-domain-remove").forEach((control) => { control.disabled = false; });
  }
}

async function loadAlerts(cases = []) {
  const status = document.getElementById("fraudAlertsStatus");
  const list = document.getElementById("fraudAlertsList");
  if (!status || !list) return;
  status.textContent = "Cargando fuentes oficiales…";
  list.replaceChildren();
  try {
    const response = await fetch("/api/scam-alerts", { cache: "no-store", headers: { Accept: "application/json" } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Las fuentes no respondieron.");
    const items = Array.isArray(payload.items) ? payload.items : [];
    currentAlerts = items;
    renderDashboardActivity(items);
    renderDashboardMap(cases);
    const unavailableSources = Array.isArray(payload.sources)
      ? payload.sources.filter((source) => source?.unavailable).map((source) => source.source).filter(Boolean)
      : [];
    if (!items.length) {
      status.textContent = unavailableSources.length
        ? `No se pudieron cargar estas fuentes: ${unavailableSources.join(", ")}. Puedes abrir los sitios oficiales enlazados abajo.`
        : "Las fuentes respondieron, pero no hay novedades disponibles ahora. Puedes abrir los sitios oficiales enlazados abajo.";
      return;
    }
    status.textContent = `${items.length} publicaciones oficiales disponibles.${unavailableSources.length ? ` Fuente no disponible ahora: ${unavailableSources.join(", ")}.` : ""}`;
    for (const item of items) {
      const card = createNode("article", "fc-alert-card");
      card.append(createNode("h3", "", item.title));
      if (item.summary) card.append(createNode("p", "", item.summary));
      const meta = createNode("div", "fc-alert-meta");
      meta.append(createNode("span", "", item.source || "Fuente oficial"));
      if (item.publishedAt) meta.append(createNode("time", "", formatDate(item.publishedAt)));
      const link = linkForPublicSource("Abrir publicación", item.link);
      meta.append(link);
      card.append(meta);
      list.append(card);
    }
  } catch (error) {
    currentAlerts = [];
    renderDashboardActivity([]);
    renderDashboardMap(cases);
    status.textContent = error.message || "No se pudieron cargar las fuentes oficiales. Prueba otra vez más tarde.";
  }
}

async function postAuthorizedCheck(payload) {
  const user = window.usuarioActual;
  if (typeof user?.getIdToken !== "function") throw new Error("Vuelve a iniciar sesión con la cuenta administradora.");
  const token = await user.getIdToken();
  const response = await fetch("/api/fraud-center-access", {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  let body = {};
  try { body = await response.json(); } catch {}
  if (!response.ok) throw new Error(body.error || "No se pudo verificar el dominio autorizado.");
  return body;
}

function renderAuthorizedCheckResult(result) {
  const container = document.getElementById("fraudAuthorizedCheckReport");
  if (!container) return;
  container.replaceChildren();
  const connection = createNode("section", "fc-report-section");
  connection.append(
    createNode("h3", "", "Respuesta de HTTPS"),
    createNode("p", "", `Dominio: ${result.domain}`),
    createNode("p", "", `Método: ${result.method} · HTTP ${result.status} · Resolución: IPv4 pública`),
    createNode("p", "", result.tlsAuthorized
      ? "La negociación TLS y la validación del certificado terminaron correctamente."
      : "No se pudo confirmar la validación del certificado."),
    createNode("p", "", "Se hizo una sola petición HEAD a la raíz. No se siguieron redirecciones ni se leyó contenido."),
  );
  if (result.headers?.location) {
    connection.append(createNode("p", "", `Redirección señalada, no seguida: ${result.headers.location}`));
  }
  container.append(connection);
  const headerNames = [
    ["strict-transport-security", "Strict-Transport-Security"],
    ["content-security-policy", "Content-Security-Policy"],
    ["x-content-type-options", "X-Content-Type-Options"],
    ["x-frame-options", "X-Frame-Options"],
    ["referrer-policy", "Referrer-Policy"],
    ["permissions-policy", "Permissions-Policy"],
  ];
  addReportSection(container, "Cabeceras que respondió el servidor", headerNames, (item, [key, label]) => {
    item.append(createNode("strong", "", `${label}: `));
    item.append(document.createTextNode(result.headers?.[key] || "No presente en la respuesta."));
  });
}

function showFraudPage(pageName) {
  const pages = [...document.querySelectorAll("[data-fraud-page]")];
  const target = pages.find((page) => page.dataset.fraudPage === pageName);
  if (!target) return;
  if (activeFraudPage === "tool-f" && pageName !== "tool-f") {
    const preview = document.getElementById("fraudToolFPreview");
    if (preview) {
      preview.srcdoc = "";
      preview.hidden = true;
    }
  }
  activeFraudPage = pageName;
  for (const page of pages) {
    const active = page === target;
    page.hidden = !active;
    page.setAttribute("aria-hidden", String(!active));
    page.classList.toggle("is-active", active);
  }
  document.getElementById("gamesPlaceholder")?.scrollTo({ top: 0, behavior: "smooth" });
  target.scrollIntoView({ block: "start", behavior: "smooth" });
  if (pageName === "network") renderConnections(readCases());
  if (pageName === "history") renderHistoryFilter(readCases());
  if (pageName === "alerts") renderIntelRecords();
  if (pageName === "tool-f") {
    const editor = document.getElementById("fraudToolFSource");
    const status = document.getElementById("fraudToolFStatus");
    const preview = document.getElementById("fraudToolFPreview");
    try {
      editor.value = loadToolFHtml();
      status.textContent = editor.value
        ? `Código cargado desde este navegador (${editor.value.length.toLocaleString("es")} caracteres). Pulsa Probar código para abrirlo.`
        : "No hay código guardado en este navegador.";
    } catch {
      editor.value = "";
      status.textContent = "El almacenamiento local no está disponible en este navegador.";
    }
    if (preview) {
      preview.srcdoc = "";
      preview.hidden = true;
    }
    renderToolFAllowedDomains();
  }
  if (pageName === "timeline") {
    renderReconstructedTimeline();
    const dateInput = document.getElementById("fraudTimelineDate");
    if (dateInput && !dateInput.value) {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      dateInput.value = now.toISOString().slice(0, 16);
    }
  }
}

function closeFraudCenter() {
  const mount = document.getElementById("fraudCenterMount");
  if (mount) {
    mount.hidden = true;
    mount.style.display = "none";
    mount.replaceChildren();
    delete mount.dataset.loaded;
  }
  initialized = false;
  currentAlerts = [];
  activeFraudPage = "home";
  window.fraudCenterSelectCase = null;
  window.nexPortalMode = null;
  window.nexPortalSection = null;
  document.getElementById("gamesPlaceholder").style.display = "none";
  document.getElementById("gamesPlaceholder").setAttribute("aria-hidden", "true");
  document.getElementById("gamesPlaceholder").classList.remove("fraud-center-active");
  document.getElementById("gamesBottomNav").style.display = "none";
  document.getElementById("entryGate").style.display = "flex";
}

function bindView() {
  const cases = readCases();
  let selectedId = cases[0]?.id || null;
  const refresh = () => {
    renderCases(cases, selectedId, (id) => {
      selectedId = id;
      refresh();
    });
    renderCaseDetail(cases, selectedId, (removedId) => {
      if (removedId) {
        const index = cases.findIndex((item) => item.id === removedId);
        if (index >= 0) cases.splice(index, 1);
        if (selectedId === removedId) selectedId = cases[0]?.id || null;
      }
      saveCases(cases);
      refresh();
    });
    renderConnections(cases);
    renderDashboardMap(cases);
    renderDashboardActivity(currentAlerts);
  };
  window.fraudCenterSelectCase = (id) => {
    selectedId = id;
    refresh();
  };

  document.querySelectorAll("[data-fraud-open]").forEach((button) => {
    button.addEventListener("click", () => showFraudPage(button.dataset.fraudOpen));
  });
  document.querySelectorAll("[data-fraud-back]").forEach((button) => {
    button.addEventListener("click", () => showFraudPage("home"));
  });
  document.querySelectorAll("[data-fraud-exit]").forEach((button) => {
    button.addEventListener("click", closeFraudCenter);
  });

  document.getElementById("fraudCenterBack").addEventListener("click", closeFraudCenter);
  const toolFDomainInput = document.getElementById("fraudToolFDomain");
  toolFDomainInput.addEventListener("input", () => {
    if (!activeToolFChallenge) return;
    let currentDomain = "";
    try { currentDomain = normalizeToolDomain(toolFDomainInput.value); } catch {}
    if (currentDomain === activeToolFChallenge.domain) return;
    activeToolFChallenge = null;
    document.getElementById("fraudToolFDnsChallenge").hidden = true;
    document.getElementById("fraudToolFDnsStatus").textContent = "Cambiaste el dominio. Prepara un TXT nuevo.";
  });
  document.getElementById("fraudToolFDomainForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("fraudToolFDnsStatus");
    try {
      const domain = normalizeToolDomain(toolFDomainInput.value);
      const existing = loadToolFAllowedDomains();
      if (!existing.some((entry) => entry.domain === domain) && existing.length >= MAX_TOOL_F_DOMAINS) {
        throw new Error(`Puedes guardar hasta ${MAX_TOOL_F_DOMAINS} dominios verificados.`);
      }
      const token = crypto.randomUUID();
      if (!isVerificationToken(token)) throw new Error("No se pudo generar el token DNS.");
      activeToolFChallenge = { domain, token };
      document.getElementById("fraudToolFDnsName").textContent = verificationRecordName(domain);
      document.getElementById("fraudToolFDnsValue").textContent = `nex-fraud-verification=${token}`;
      document.getElementById("fraudToolFDnsChallenge").hidden = false;
      status.textContent = "Publica el TXT en el DNS de tu dominio y luego verifica el registro.";
    } catch (error) {
      activeToolFChallenge = null;
      document.getElementById("fraudToolFDnsChallenge").hidden = true;
      status.textContent = error.message || "No se pudo preparar el dominio.";
    }
  });
  document.getElementById("fraudToolFCopyDns").addEventListener("click", async () => {
    const status = document.getElementById("fraudToolFDnsStatus");
    const recordName = document.getElementById("fraudToolFDnsName").textContent;
    const recordValue = document.getElementById("fraudToolFDnsValue").textContent;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Selecciona y copia manualmente el nombre y el valor TXT.");
      await navigator.clipboard.writeText(`Nombre: ${recordName}\nTXT: ${recordValue}`);
      status.textContent = "Registro TXT copiado.";
    } catch (error) {
      status.textContent = error.message || "No se pudo copiar el registro.";
    }
  });
  document.getElementById("fraudToolFVerifyDns").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const status = document.getElementById("fraudToolFDnsStatus");
    if (!activeToolFChallenge) {
      status.textContent = "Prepara un registro TXT antes de verificar.";
      return;
    }
    button.disabled = true;
    status.textContent = "Consultando el TXT público…";
    try {
      const result = await postAuthorizedCheck({ action: "verify-tool-domain", ...activeToolFChallenge });
      if (result.verified !== true || result.domain !== activeToolFChallenge.domain) {
        throw new Error("No se encontró el registro TXT esperado.");
      }
      saveToolFAllowedDomain(activeToolFChallenge.domain, activeToolFChallenge.token);
      const domain = activeToolFChallenge.domain;
      activeToolFChallenge = null;
      document.getElementById("fraudToolFDnsChallenge").hidden = true;
      toolFDomainInput.value = "";
      renderToolFAllowedDomains();
      status.textContent = `${domain} quedó verificado y agregado. Se volverá a validar antes de cada prueba.`;
    } catch (error) {
      status.textContent = error.message || "No se pudo verificar el dominio.";
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("fraudToolFSave").addEventListener("click", () => {
    const editor = document.getElementById("fraudToolFSource");
    const status = document.getElementById("fraudToolFStatus");
    try {
      const length = saveToolFHtml(editor.value);
      status.textContent = `Guardado solo en este navegador (${length.toLocaleString("es")} caracteres). No se envía al servidor.`;
    } catch (error) {
      status.textContent = error.message || "No se pudo guardar el contenido localmente.";
    }
  });
  document.getElementById("fraudToolFRun").addEventListener("click", runToolFPreview);
  document.getElementById("fraudToolFSource").addEventListener("input", () => {
    const preview = document.getElementById("fraudToolFPreview");
    preview.srcdoc = "";
    preview.hidden = true;
    document.getElementById("fraudToolFStatus").textContent = "El código cambió. Pulsa Probar código para ejecutarlo de nuevo.";
  });
  document.getElementById("fraudToolFClear").addEventListener("click", () => {
    if (!window.confirm("¿Borrar el código guardado en este navegador?")) return;
    const editor = document.getElementById("fraudToolFSource");
    const status = document.getElementById("fraudToolFStatus");
    const preview = document.getElementById("fraudToolFPreview");
    try {
      clearToolFHtml();
      editor.value = "";
      preview.srcdoc = "";
      preview.hidden = true;
      status.textContent = "Se borró el contenido guardado en este navegador.";
    } catch (error) {
      status.textContent = error.message || "No se pudo borrar el contenido local.";
    }
  });

  document.getElementById("fraudAlertsRefresh").addEventListener("click", () => loadAlerts(cases));
  document.getElementById("fraudSearchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    renderSearch(document.getElementById("fraudSearchInput").value, cases);
  });
  document.getElementById("fraudAuthorizedDomain").addEventListener("input", (event) => {
    if (!activeDomainChallenge) return;
    let currentDomain = "";
    try { currentDomain = normalizeAuthorizedDomain(event.currentTarget.value); } catch {}
    if (currentDomain === activeDomainChallenge.domain) return;
    activeDomainChallenge = null;
    document.getElementById("fraudDnsChallenge").hidden = true;
    document.getElementById("fraudAuthorizedCheck").hidden = true;
    document.getElementById("fraudRunAuthorizedCheck").disabled = true;
    document.getElementById("fraudDnsStatus").textContent = "Cambiaste el dominio. Genera un token nuevo para verificarlo.";
  });
  document.getElementById("fraudAuthorizedForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("fraudDnsStatus");
    try {
      const domain = normalizeAuthorizedDomain(document.getElementById("fraudAuthorizedDomain").value);
      const token = crypto.randomUUID();
      if (!isVerificationToken(token)) throw new Error("No se pudo generar un token DNS seguro.");
      activeDomainChallenge = { domain, token, verified: false };
      document.getElementById("fraudDnsRecordName").textContent = verificationRecordName(domain);
      document.getElementById("fraudDnsRecordValue").textContent = `nex-fraud-verification=${token}`;
      document.getElementById("fraudDnsChallenge").hidden = false;
      document.getElementById("fraudAuthorizedCheck").hidden = true;
      document.getElementById("fraudAuthorizedCheckReport").replaceChildren();
      document.getElementById("fraudRunAuthorizedCheck").disabled = true;
      status.textContent = "Añade el TXT exactamente como aparece y luego verifica el registro.";
    } catch (error) {
      activeDomainChallenge = null;
      document.getElementById("fraudDnsChallenge").hidden = true;
      status.textContent = error.message || "No se pudo preparar la verificación.";
    }
  });
  document.getElementById("fraudCopyDnsRecord").addEventListener("click", async () => {
    const status = document.getElementById("fraudDnsStatus");
    const recordName = document.getElementById("fraudDnsRecordName").textContent;
    const recordValue = document.getElementById("fraudDnsRecordValue").textContent;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("El navegador no permite copiar automáticamente; selecciona el nombre y el valor.");
      await navigator.clipboard.writeText(`Nombre: ${recordName}\nTXT: ${recordValue}`);
      status.textContent = "Registro copiado.";
    } catch (error) {
      status.textContent = error.message || "No se pudo copiar el registro.";
    }
  });
  document.getElementById("fraudVerifyDnsRecord").addEventListener("click", async () => {
    const status = document.getElementById("fraudDnsStatus");
    const button = document.getElementById("fraudVerifyDnsRecord");
    if (!activeDomainChallenge || !isVerificationToken(activeDomainChallenge.token)) {
      status.textContent = "Genera una prueba nueva para continuar.";
      return;
    }
    button.disabled = true;
    status.textContent = "Consultando el registro TXT público…";
    try {
      const result = await postAuthorizedCheck({ action: "verify", ...activeDomainChallenge });
      if (result.verified !== true) throw new Error("No se encontró el registro esperado.");
      activeDomainChallenge.verified = true;
      document.getElementById("fraudAuthorizedCheck").hidden = false;
      document.getElementById("fraudRunAuthorizedCheck").disabled = false;
      status.textContent = "Control DNS verificado. Puedes ejecutar una comprobación HTTPS limitada.";
    } catch (error) {
      activeDomainChallenge.verified = false;
      status.textContent = error.message || "El TXT todavía no aparece; comprueba el nombre y espera la propagación DNS.";
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("fraudRunAuthorizedCheck").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const status = document.getElementById("fraudAuthorizedCheckStatus");
    const record = activeDomainChallenge;
    if (!record?.verified || !isVerificationToken(record.token)) {
      button.disabled = true;
      status.textContent = "Verifica primero el TXT del dominio.";
      return;
    }
    const rateKey = `nex-fraud-head-check:${record.domain}`;
    const lastCheck = Number(localStorage.getItem(rateKey) || 0);
    const remaining = 60_000 - (Date.now() - lastCheck);
    if (remaining > 0) {
      status.textContent = `Por seguridad, espera ${Math.ceil(remaining / 1000)} segundos antes de repetir la comprobación.`;
      return;
    }
    button.disabled = true;
    localStorage.setItem(rateKey, String(Date.now()));
    status.textContent = "Verificando TXT y haciendo una petición HEAD…";
    try {
      const result = await postAuthorizedCheck({ action: "check", domain: record.domain, token: record.token });
      if (result.verified !== true || result.method !== "HEAD" || result.followedRedirects !== false) {
        throw new Error("La respuesta no cumple las condiciones de seguridad.");
      }
      renderAuthorizedCheckResult(result);
      status.textContent = "Comprobación terminada. Revisa el estado y las cabeceras; no se leyó el contenido del sitio.";
    } catch (error) {
      status.textContent = error.message || "No se pudo completar la comprobación HTTPS.";
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("fraudSiteHtmlFile").addEventListener("change", async (event) => {
    const file = event.currentTarget.files?.[0];
    const status = document.getElementById("fraudSiteStatus");
    if (!file) return;
    if (file.size > 1_000_000) {
      status.textContent = "El archivo HTML debe pesar 1 MB o menos.";
      event.currentTarget.value = "";
      return;
    }
    try {
      document.getElementById("fraudSiteSource").value = await file.text();
      status.textContent = "Archivo leído localmente. Aporta la URL de referencia y pulsa Analizar.";
    } catch {
      status.textContent = "No se pudo leer el archivo HTML local.";
    }
  });
  document.getElementById("fraudSiteForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("fraudSiteStatus");
    try {
      const source = document.getElementById("fraudSiteSource").value;
      if (source.length > 1_000_000) throw new Error("El HTML debe tener 1 MB o menos.");
      const publicPage = parsePublicIndicator(document.getElementById("fraudSiteUrl").value);
      const report = analyzePageSource(source, publicPage.url.href);
      renderSiteReport(report);
      status.textContent = "Análisis local terminado. No se visitó el dominio ni se envió el HTML.";
    } catch (error) {
      status.textContent = error.message || "No se pudo analizar el HTML aportado.";
    }
  });
  document.getElementById("fraudReputationForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const container = document.getElementById("fraudReputationLinks");
    const form = event.currentTarget;
    container.replaceChildren();
    try {
      const publicIndicator = parsePublicIndicator(document.getElementById("fraudReputationDomain").value);
      const links = publicReputationLinks(publicIndicator.host);
      for (const item of links) appendExternalLink(container, `Abrir ${item.name}`, item.url);
    } catch (error) {
      container.append(createNode("p", "fc-status", error.message || "Escribe un dominio público válido."));
    }
  });
  document.getElementById("fraudCompareForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("fraudCompareStatus");
    const firstFile = document.getElementById("fraudCompareFileA").files?.[0];
    const secondFile = document.getElementById("fraudCompareFileB").files?.[0];
    try {
      if (!firstFile || !secondFile) throw new Error("Selecciona los dos archivos HTML.");
      if (firstFile.size > 1_000_000 || secondFile.size > 1_000_000) throw new Error("Cada archivo HTML debe pesar 1 MB o menos.");
      const firstUrl = parsePublicIndicator(document.getElementById("fraudCompareUrlA").value).url.href;
      const secondUrl = parsePublicIndicator(document.getElementById("fraudCompareUrlB").value).url.href;
      const [firstSource, secondSource] = await Promise.all([firstFile.text(), secondFile.text()]);
      const comparison = comparePageSources(firstSource, firstUrl, secondSource, secondUrl);
      renderComparisonReport(comparison);
      status.textContent = "Comparación local terminada. No se consultaron los dominios ni su infraestructura.";
    } catch (error) {
      status.textContent = error.message || "No se pudieron comparar los archivos aportados.";
    }
  });
  document.getElementById("fraudIntelForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("fraudIntelStatus");
    try {
      const source = parsePublicIndicator(document.getElementById("fraudIntelSource").value);
      if (source.url.protocol !== "https:") throw new Error("La fuente pública debe usar HTTPS.");
      const campaign = document.getElementById("fraudIntelCampaign").value.trim().slice(0, 120);
      const indicators = extractThreatIndicators(document.getElementById("fraudIntelText").value)
        .map((candidate) => {
          try { return parsePublicIndicator(candidate).url.href; } catch { return ""; }
        })
        .filter((indicator, index, all) => indicator && all.indexOf(indicator) === index);
      if (!indicators.length) throw new Error("No se encontraron dominios o URLs públicas válidas en el texto.");
      const records = readStoredList(INTEL_STORAGE_KEY, 100);
      const createdAt = new Date().toISOString();
      const newItems = indicators.map((indicator) => ({
        id: crypto.randomUUID(),
        campaign,
        indicator,
        source: source.url.href,
        createdAt,
      }));
      saveStoredList(INTEL_STORAGE_KEY, [...newItems, ...records], 100);
      event.currentTarget.reset();
      renderIntelRecords();
      status.textContent = `Se guardaron ${newItems.length} indicadores. No se guardó el texto completo del boletín.`;
    } catch (error) {
      status.textContent = error.message || "No se pudieron guardar los indicadores.";
    }
  });
  document.getElementById("fraudTimelineTextForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("fraudTimelineTextStatus");
    const parsed = parseDatedLines(document.getElementById("fraudTimelineMessages").value);
    if (!parsed.events.length) {
      status.textContent = "No encontré fechas válidas. Usa AAAA-MM-DD o DD/MM/AAAA al comienzo de cada línea.";
      return;
    }
    const existing = readStoredList(TIMELINE_STORAGE_KEY, MAX_TIMELINE_EVENTS);
    const added = parsed.events.map((item) => ({ ...item, id: crypto.randomUUID(), origin: "texto aportado" }));
    saveStoredList(TIMELINE_STORAGE_KEY, [...added, ...existing], MAX_TIMELINE_EVENTS);
    event.currentTarget.reset();
    renderReconstructedTimeline();
    status.textContent = `Se guardaron ${added.length} líneas fechadas; ${parsed.skipped.length} líneas sin fecha se omitieron.`;
  });
  document.getElementById("fraudTimelineImportFiles").addEventListener("click", async () => {
    const input = document.getElementById("fraudTimelineFiles");
    const status = document.getElementById("fraudTimelineFileStatus");
    const files = [...(input.files || [])].slice(0, 10);
    if (!files.length) {
      status.textContent = "Selecciona al menos un archivo.";
      return;
    }
    const added = [];
    const issues = [];
    for (const file of files) {
      if (file.size > MAX_IMAGE_BYTES) {
        issues.push(`${file.name}: supera 10 MB.`);
        continue;
      }
      let metadata = {};
      try {
        metadata = await readLocalFileMetadata(file);
      } catch (error) {
        issues.push(`${file.name}: ${error.message || "no se leyeron metadatos"}. Se usará solo la fecha del archivo.`);
      }
      const candidates = [metadata.createdAt, metadata.date, metadata.modifiedAt, file.lastModified && new Date(file.lastModified).toISOString()];
      const chosen = candidates.find((value) => value && Number.isFinite(Date.parse(value)));
      if (!chosen) {
        issues.push(`${file.name}: no tiene una fecha legible.`);
        continue;
      }
      const basis = metadata.createdAt ? "fecha de creación del documento" :
        metadata.date ? "fecha EXIF de la imagen" :
          metadata.modifiedAt ? "fecha de modificación del documento" : "fecha de modificación del archivo";
      added.push({
        id: crypto.randomUUID(),
        at: new Date(chosen).toISOString(),
        title: `Archivo: ${file.name}`.slice(0, 160),
        note: `Fecha sugerida por ${basis}. Confirma manualmente que corresponda al acontecimiento.`,
        origin: "archivo aportado",
      });
    }
    const existing = readStoredList(TIMELINE_STORAGE_KEY, MAX_TIMELINE_EVENTS);
    saveStoredList(TIMELINE_STORAGE_KEY, [...added, ...existing], MAX_TIMELINE_EVENTS);
    renderReconstructedTimeline();
    status.textContent = `${added.length} fechas añadidas. ${issues.join(" ")}`.trim();
    input.value = "";
  });
  document.getElementById("fraudTimelineManualForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const dateValue = document.getElementById("fraudTimelineDate").value;
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return;
    const events = readStoredList(TIMELINE_STORAGE_KEY, MAX_TIMELINE_EVENTS);
    const eventItem = {
      id: crypto.randomUUID(),
      at: date.toISOString(),
      title: document.getElementById("fraudTimelineTitle").value.trim().slice(0, 120),
      note: document.getElementById("fraudTimelineDetail").value.trim().slice(0, 1200),
      origin: "manual",
    };
    saveStoredList(TIMELINE_STORAGE_KEY, [eventItem, ...events], MAX_TIMELINE_EVENTS);
    document.getElementById("fraudTimelineTitle").value = "";
    document.getElementById("fraudTimelineDetail").value = "";
    renderReconstructedTimeline();
  });
  document.getElementById("fraudTimelineClear").addEventListener("click", () => {
    if (!readStoredList(TIMELINE_STORAGE_KEY, MAX_TIMELINE_EVENTS).length ||
        !confirm("¿Borrar la cronología guardada solo en este dispositivo?")) return;
    saveStoredList(TIMELINE_STORAGE_KEY, [], MAX_TIMELINE_EVENTS);
    renderReconstructedTimeline();
  });
  document.getElementById("fraudCaseForm").addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      if (cases.length >= MAX_CASES) throw new Error(`El historial local admite hasta ${MAX_CASES} casos.`);
      const form = event.currentTarget;
      const item = makeCaseFromForm({
        title: document.getElementById("fraudCaseTitle").value,
        indicator: document.getElementById("fraudCaseIndicator").value,
        summary: document.getElementById("fraudCaseSummary").value,
        evidenceUrl: document.getElementById("fraudCaseEvidenceUrl").value,
      });
      cases.unshift(item);
      selectedId = item.id;
      saveCases(cases);
      form.reset();
      refresh();
      showFraudPage("cases");
    } catch (error) {
      alert(error.message || "No se pudo crear el expediente.");
    }
  });
  document.getElementById("fraudHistorySearch").addEventListener("input", (event) => {
    renderHistoryFilter(cases, event.currentTarget.value);
  });
  document.getElementById("fraudClearHistory").addEventListener("click", () => {
    if (!cases.length || !confirm("¿Borrar todos los expedientes e investigaciones guardados en este navegador?")) return;
    cases.splice(0, cases.length);
    selectedId = null;
    saveCases(cases);
    refresh();
    renderHistoryFilter(cases);
  });
  document.getElementById("fraudPhotoPublicSearch").addEventListener("click", () => {
    const dialog = document.getElementById("fraudPhotoSearchDialog");
    if (dialog && !dialog.open) dialog.showModal();
  });
  document.getElementById("fraudPhotoFile").addEventListener("change", async (event) => {
    const file = event.currentTarget.files?.[0];
    const status = document.getElementById("fraudPhotoStatus");
    const publicSearch = document.getElementById("fraudPhotoPublicSearch");
    const stripButton = document.getElementById("fraudStripMetadata");
    document.getElementById("fraudPhotoResults").hidden = true;
    publicSearch.disabled = true;
    publicSearch.hidden = true;
    stripButton.disabled = true;
    stripButton.hidden = true;
    if (!file) return;
    const isImage = ["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      /\.(?:jpe?g|png|webp)$/i.test(file.name);
    const isDocument = file.type === "application/pdf" || /\.pdf$/i.test(file.name) ||
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(file.name);
    if ((!isImage && !isDocument) || file.size > MAX_IMAGE_BYTES) {
      status.textContent = "Selecciona JPG, PNG, WebP, PDF o DOCX de hasta 10 MB.";
      event.currentTarget.value = "";
      return;
    }
    try {
      const metadata = isImage
        ? findExif(await file.arrayBuffer())
        : await readDocumentMetadata(await file.arrayBuffer(), file.name, file.type);
      showPhotoMetadata(file, metadata, async () => {
        try {
          const blob = await stripPhotoMetadata(file);
          const url = URL.createObjectURL(blob);
          const link = createNode("a");
          const extension = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
          link.href = url;
          link.download = `${file.name.replace(/\.[^.]+$/, "")}-sin-metadatos.${extension}`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 3000);
          status.textContent = "Copia limpia descargada. El archivo original no se modificó.";
        } catch (error) {
          status.textContent = error.message || "No se pudo crear la copia limpia.";
        }
      }, isImage);
    } catch (error) {
      status.textContent = error.message || "No se pudieron leer metadatos. El archivo no se subió.";
    }
  });

  refresh();
  activeFraudPage = "home";
  loadAlerts(cases);
}

function renderHistoryFilter(cases, filter = "") {
  const list = document.getElementById("fraudHistoryList");
  if (!list) return;
  list.replaceChildren();
  const query = String(filter || "").trim().toLowerCase();
  const filtered = cases.filter((item) => !query || `${item.title} ${item.host}`.toLowerCase().includes(query));
  if (!filtered.length) {
    list.append(createNode("div", "fc-empty", query ? "No hay casos que coincidan con ese filtro." : "El historial está vacío."));
    return;
  }
  for (const item of filtered) {
    const card = createNode("article", "fc-history-card");
    const summary = createNode("div");
    summary.append(createNode("h3", "", item.title), createNode("p", "", `${item.host} · ${formatDate(item.createdAt)}`));
    const open = createNode("button", "fc-button fc-button-secondary", "Abrir");
    open.type = "button";
    open.addEventListener("click", () => {
      showFraudPage("cases");
      window.fraudCenterSelectCase?.(item.id);
    });
    card.append(summary, open);
    list.append(card);
  }
}

function readStoredList(key, maximum = 300) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item) => item && typeof item === "object").slice(0, maximum) : [];
  } catch {
    return [];
  }
}

function saveStoredList(key, items, maximum = 300) {
  localStorage.setItem(key, JSON.stringify(items.slice(0, maximum)));
}

function addReportSection(container, title, values, renderValue = (value) => String(value)) {
  const section = createNode("section", "fc-report-section");
  section.append(createNode("h3", "", title));
  if (!values?.length) {
    section.append(createNode("p", "fc-report-empty", "No se encontró información visible en el archivo aportado."));
  } else {
    const list = createNode("ul", "fc-report-list");
    for (const value of values) {
      const item = createNode("li");
      renderValue(item, value);
      list.append(item);
    }
    section.append(list);
  }
  container.append(section);
}

function appendExternalLink(parent, label, href) {
  const link = createNode("a", "", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  parent.append(link);
  return link;
}

function renderSiteReport(report) {
  const container = document.getElementById("fraudSiteReport");
  if (!container) return;
  container.replaceChildren();
  const summary = createNode("section", "fc-report-section");
  summary.append(
    createNode("h3", "", report.title || "Página sin título visible"),
    createNode("p", "", report.pageUrl),
    createNode("p", "", `${report.links.length} enlaces · ${report.resourceHosts.length} hosts de recursos · ${report.formCount} formularios`),
  );
  container.append(summary);
  const tech = createNode("section", "fc-report-section");
  tech.append(createNode("h3", "", "Tecnologías visibles"));
  if (report.technologies.length) {
    const badges = createNode("div", "fc-report-badges");
    report.technologies.forEach((name) => badges.append(createNode("span", "fc-report-badge", name)));
    tech.append(badges);
  } else {
    tech.append(createNode("p", "fc-report-empty", "No se encontraron marcadores visibles de tecnologías conocidas."));
  }
  container.append(tech);

  addReportSection(container, "Redirecciones declaradas", report.redirects, (item, redirect) => {
    item.append(createNode("strong", "", `${redirect.kind}: `));
    appendExternalLink(item, redirect.url, redirect.url);
  });
  addReportSection(container, "Correos publicados", report.emails);
  addReportSection(container, "Información empresarial publicada", report.business, (item, company) => {
    const parts = [company.name && `Nombre: ${company.name}`, company.legalName && `Razón social: ${company.legalName}`, company.location && `Ubicación: ${company.location}`].filter(Boolean);
    item.textContent = parts.join(" · ") || "Registro de organización";
    if (company.url && /^https?:\/\//i.test(company.url)) {
      item.append(document.createTextNode(" · "));
      appendExternalLink(item, company.url, company.url);
    }
  });
  addReportSection(container, "Redes sociales enlazadas", report.socials, (item, social) => {
    item.append(document.createTextNode(`${social.network}: `));
    appendExternalLink(item, social.url, social.url);
  });
  addReportSection(container, "Señales técnicas para revisar", report.securitySignals);
  addReportSection(container, "Enlaces encontrados en el HTML", report.links.slice(0, 30), (item, link) => {
    item.append(document.createTextNode(`${link.label || "Enlace"}: `));
    appendExternalLink(item, link.url, link.url);
  });
}

function renderComparisonReport(comparison) {
  const container = document.getElementById("fraudCompareReport");
  if (!container) return;
  container.replaceChildren();
  const summary = createNode("section", "fc-report-section");
  summary.append(
    createNode("h3", "", "Comparación de archivos"),
    createNode("p", "", `${comparison.firstUrl} ↔ ${comparison.secondUrl}`),
    createNode("p", "", comparison.warning),
  );
  container.append(summary);
  addReportSection(container, "Tecnologías visibles en ambos archivos", comparison.sharedTechnologies);
  addReportSection(container, "Hosts de recursos visibles en ambos archivos", comparison.sharedVisibleResourceHosts);
}

function renderIntelRecords() {
  const container = document.getElementById("fraudIntelList");
  if (!container) return;
  const items = readStoredList(INTEL_STORAGE_KEY, 100);
  container.replaceChildren();
  if (!items.length) {
    container.append(createNode("div", "fc-empty", "Todavía no hay indicadores aportados por el administrador."));
    return;
  }
  for (const record of items) {
    const card = createNode("article", "fc-intel-indicator");
    card.append(createNode("h4", "", record.campaign || "Alerta sin nombre"));
    card.append(createNode("p", "", `${record.indicator} · ${formatDate(record.createdAt, true)}`));
    if (record.source) {
      const meta = createNode("div", "fc-alert-meta");
      appendExternalLink(meta, "Abrir fuente", record.source);
      card.append(meta);
    }
    const remove = createNode("button", "fc-button fc-button-danger", "Eliminar");
    remove.type = "button";
    remove.addEventListener("click", () => {
      const next = readStoredList(INTEL_STORAGE_KEY, 100).filter((item) => item.id !== record.id);
      saveStoredList(INTEL_STORAGE_KEY, next, 100);
      renderIntelRecords();
    });
    card.append(remove);
    container.append(card);
  }
}

function renderReconstructedTimeline() {
  const container = document.getElementById("fraudReconstructedTimeline");
  if (!container) return;
  const events = readStoredList(TIMELINE_STORAGE_KEY, MAX_TIMELINE_EVENTS)
    .filter((event) => typeof event.at === "string" && typeof event.note === "string")
    .sort((left, right) => left.at.localeCompare(right.at));
  container.replaceChildren();
  if (!events.length) {
    container.append(createNode("div", "fc-reconstructed-empty", "La cronología está vacía. Aporta texto fechado o archivos para comenzar."));
    return;
  }
  for (const event of events) {
    const item = createNode("article", "fc-reconstructed-event");
    const time = createNode("time", "", formatDate(event.at, true));
    time.dateTime = event.at;
    item.append(time, createNode("strong", "", event.title || "Acontecimiento aportado"), createNode("p", "", event.note));
    const remove = createNode("button", "fc-button fc-button-danger", "Quitar");
    remove.type = "button";
    remove.addEventListener("click", () => {
      const next = readStoredList(TIMELINE_STORAGE_KEY, MAX_TIMELINE_EVENTS).filter((candidate) => candidate.id !== event.id);
      saveStoredList(TIMELINE_STORAGE_KEY, next, MAX_TIMELINE_EVENTS);
      renderReconstructedTimeline();
    });
    item.append(remove);
    container.append(item);
  }
}

function parseExifDate(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  const parsed = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6]))
    : new Date(raw);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

async function readLocalFileMetadata(file) {
  const image = ["image/jpeg", "image/png", "image/webp"].includes(file.type) || /\.(?:jpe?g|png|webp)$/i.test(file.name);
  if (image) return { ...findExif(await file.arrayBuffer()), format: file.type || "Imagen" };
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name) ||
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(file.name)) {
    return readDocumentMetadata(await file.arrayBuffer(), file.name, file.type);
  }
  return { format: file.type || "Archivo", modifiedAt: file.lastModified ? new Date(file.lastModified).toISOString() : "" };
}

let initialized = false;

function renderAccessScreen(mount, { denied = false, message = "" } = {}) {
  mount.replaceChildren();
  mount.hidden = false;
  mount.style.display = "block";

  const screen = createNode("main", "fc-access-screen");
  screen.setAttribute("aria-live", "polite");
  const card = createNode("section", "fc-access-card");
  const mark = createNode("span", "fc-access-mark");
  mark.setAttribute("aria-hidden", "true");
  const title = createNode("h1", "", denied ? "¡Caíste por chismoso!" : "No se pudo verificar el acceso");
  const description = createNode(
    "p",
    "",
    denied
      ? "Este espacio solo está disponible para la cuenta Google administradora."
      : "Vuelve a intentarlo y confirma la cuenta Google administradora."
  );
  card.append(mark, title, description);

  if (message) {
    const notice = createNode("p", "fc-access-error", message);
    notice.setAttribute("role", "alert");
    card.append(notice);
  }

  const actions = createNode("div", "fc-access-actions");
  const retry = createNode("button", "fc-access-retry", "Elegir otra cuenta");
  retry.type = "button";
  retry.addEventListener("click", () => openFraudCenter());
  const back = createNode("button", "fc-access-back", "Volver");
  back.type = "button";
  back.addEventListener("click", closeFraudCenter);
  actions.append(retry, back);
  card.append(actions);
  screen.append(card);
  mount.append(screen);
}

async function loadView() {
  const mount = document.getElementById("fraudCenterMount");
  if (!mount) throw new Error("No se encontró el espacio del centro de alertas.");
  if (!mount.dataset.loaded) {
    const user = window.usuarioActual;
    if (typeof user?.getIdToken !== "function") throw new Error("Inicia sesión con la cuenta Google autorizada.");
    const token = await user.getIdToken();
    const response = await fetch("/api/fraud-center-view", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, Accept: "text/html" },
    });
    if (response.status === 401 || response.status === 403) {
      throw new Error("La cuenta no tiene permiso para abrir este centro.");
    }
    if (!response.ok) throw new Error("No se pudo cargar el centro de alertas.");
    mount.innerHTML = await response.text();
    mount.dataset.loaded = "true";
  }
  if (!initialized) {
    bindView();
    initialized = true;
  }
  return mount;
}

async function openFraudCenter(initialPage = "home") {
  const mount = document.getElementById("fraudCenterMount");
  if (!mount) return;
  window.nexPortalMode = "fraud-center";
  window.nexPortalSection = "game";
  initialized = false;
  currentAlerts = [];
  window.fraudCenterSelectCase = null;
  mount.replaceChildren();
  delete mount.dataset.loaded;
  mount.hidden = false;
  mount.style.display = "block";
  document.getElementById("entryGate").style.display = "none";
  document.querySelector(".top-bar").style.display = "none";
  document.getElementById("welcomeSection").style.display = "none";
  document.getElementById("appContent").style.display = "none";
  document.getElementById("gamesPlaceholder").style.display = "block";
  document.getElementById("gamesPlaceholder").setAttribute("aria-hidden", "false");
  document.getElementById("gamesPlaceholder").classList.add("fraud-center-active");
  document.getElementById("gamesBottomNav").style.display = "none";
  document.getElementById("gamesHomeView").style.display = "none";
  document.getElementById("minesweeperGameView").style.display = "none";
  document.getElementById("aviatorGameView").style.display = "none";
  document.getElementById("walletView").style.display = "none";

  try {
    if (typeof window.verificarAccesoCentroAlertas !== "function") {
      throw new Error("No se pudo iniciar la verificación de Google.");
    }
    const authorized = await window.verificarAccesoCentroAlertas();
    if (!authorized) {
      renderAccessScreen(mount, { denied: true });
      return;
    }
    await loadView();
    showFraudPage(initialPage === "tool-f" ? "tool-f" : "home");
  } catch (error) {
    renderAccessScreen(mount, {
      message: error.message || "No se pudo completar el inicio de sesión con Google.",
    });
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.abrirCentroAlertas = openFraudCenter;
}
