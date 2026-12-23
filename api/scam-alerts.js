const FEEDS = [
  {
    name: "CERT.br · Novedades",
    url: "https://cert.br/rss/certbr-rss.xml",
  },
  {
    name: "Cartilla de Seguridad para Internet",
    url: "https://cartilha.cert.br/rss/cartilha-rss.xml",
  },
];

function sendJson(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, number) => {
      const point = Number(number);
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, number) => {
      const point = parseInt(number, 16);
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'");
}

function readTag(block, tagName) {
  const pattern = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(pattern);
  if (!match) return "";
  return decodeXml(match[1])
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function safeLink(value) {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function parseFeed(xml, source) {
  const matches = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  return matches.slice(0, 25).map((item) => {
    const title = readTag(item, "title");
    const link = safeLink(readTag(item, "link"));
    const dateText = readTag(item, "pubDate") || readTag(item, "dc:date");
    const description = readTag(item, "description");
    const parsedDate = Date.parse(dateText);
    return {
      title: title.slice(0, 240),
      link,
      source,
      summary: description.slice(0, 520),
      publishedAt: Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : null,
    };
  }).filter((item) => item.title && item.link);
}

async function fetchFeed(feed) {
  try {
    const response = await fetch(feed.url, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
    });
    if (!response.ok) return { source: feed.name, items: [], unavailable: true };
    const text = await response.text();
    if (text.length > 1_000_000 || !/<rss|<rdf:RDF/i.test(text)) {
      return { source: feed.name, items: [], unavailable: true };
    }
    return { source: feed.name, items: parseFeed(text, feed.name), unavailable: false };
  } catch {
    return { source: feed.name, items: [], unavailable: true };
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Método no permitido." });
  }

  const results = await Promise.all(FEEDS.map(fetchFeed));
  const items = results.flatMap((result) => result.items)
    .sort((left, right) => (Date.parse(right.publishedAt || "") || 0) - (Date.parse(left.publishedAt || "") || 0))
    .slice(0, 24);

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600");
  return res.status(200).json({
    items,
    sources: results.map(({ source, unavailable }) => ({ source, unavailable })),
  });
}
