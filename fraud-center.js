const CASE_STORAGE_KEY = "nex-fraud-center-cases-v1";
const MAX_CASES = 100;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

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

function showPhotoMetadata(file, metadata, onStrip) {
  const results = document.getElementById("fraudPhotoResults");
  const container = document.getElementById("fraudPhotoMetadata");
  const button = document.getElementById("fraudStripMetadata");
  const status = document.getElementById("fraudPhotoStatus");
  container.replaceChildren();
  results.hidden = false;
  button.disabled = false;
  button.onclick = onStrip;
  const fields = [
    ["Archivo", file.name],
    ["Tamaño", `${(file.size / 1024 / 1024).toFixed(2)} MB`],
    ["Formato", file.type || "No identificado"],
    ["Cámara", metadata.model || "No disponible"],
    ["Fecha EXIF", metadata.date || "No disponible"],
    ["Programa", metadata.software || "No disponible"],
    ["GPS", metadata.gps ? "Ubicación presente (oculta)" : "No se encontraron coordenadas EXIF"],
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
  status.textContent = "El análisis se hizo en este dispositivo; no se envió el archivo.";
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

function showFraudPage(pageName) {
  const pages = [...document.querySelectorAll("[data-fraud-page]")];
  const target = pages.find((page) => page.dataset.fraudPage === pageName);
  if (!target) return;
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

  document.getElementById("fraudCenterBack").addEventListener("click", closeFraudCenter);

  document.getElementById("fraudAlertsRefresh").addEventListener("click", () => loadAlerts(cases));
  document.getElementById("fraudSearchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    renderSearch(document.getElementById("fraudSearchInput").value, cases);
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
    document.getElementById("fraudPhotoResults").hidden = true;
    publicSearch.disabled = true;
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      status.textContent = "Selecciona un JPG, PNG o WebP de hasta 10 MB.";
      event.currentTarget.value = "";
      return;
    }
    try {
      const metadata = findExif(await file.arrayBuffer());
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
      });
      publicSearch.disabled = false;
    } catch {
      status.textContent = "No se pudieron leer metadatos de este archivo. La imagen no se subió.";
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

async function openFraudCenter() {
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
    showFraudPage("home");
  } catch (error) {
    renderAccessScreen(mount, {
      message: error.message || "No se pudo completar el inicio de sesión con Google.",
    });
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.abrirCentroAlertas = openFraudCenter;
}
