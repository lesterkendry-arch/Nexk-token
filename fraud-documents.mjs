const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const textDecoder = new TextDecoder();

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function xmlValue(xml, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = String(xml || "").match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return decodeXml(match?.[1] || "");
}

function pdfString(source, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(new RegExp(`/${escaped}\\s*(?:\\(([^)]{0,500})\\)|<([0-9A-Fa-f]{2,1000})>)`));
  if (match?.[1]) return match[1].replace(/\\([()\\])/g, "$1").replace(/\\n/g, " ").trim();
  if (match?.[2]) {
    const bytes = match[2].match(/.{2}/g)?.map((byte) => parseInt(byte, 16)) || [];
    try { return new TextDecoder("utf-16be").decode(new Uint8Array(bytes)).trim(); } catch { return ""; }
  }
  return "";
}

function parsePdfDate(value) {
  const match = String(value || "").match(/^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/);
  if (!match) return "";
  const [, year, month = "01", day = "01", hour = "00", minute = "00", second = "00"] = match;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== "function") return "";
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return textDecoder.decode(await new Response(stream).arrayBuffer());
  } catch {
    return "";
  }
}

async function readZipXml(buffer, wantedPath) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const minimum = Math.max(0, view.byteLength - 65_557);
  let endOffset = -1;
  for (let offset = view.byteLength - 22; offset >= minimum; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) return "";
  const entryCount = Math.min(view.getUint16(endOffset + 10, true), 2000);
  const centralOffset = view.getUint32(endOffset + 16, true);
  const decoder = new TextDecoder();
  let offset = centralOffset;
  for (let index = 0; index < entryCount && offset + 46 <= view.byteLength; index++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const nameStart = offset + 46;
    const path = decoder.decode(bytes.slice(nameStart, nameStart + nameLength));
    if (path === wantedPath && uncompressedSize <= 1_000_000 && localOffset + 30 <= view.byteLength) {
      if (view.getUint32(localOffset, true) !== 0x04034b50) return "";
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      if (dataStart + compressedSize > view.byteLength) return "";
      const content = bytes.slice(dataStart, dataStart + compressedSize);
      if (method === 0) return decoder.decode(content);
      if (method === 8) return inflateRaw(content);
      return "";
    }
    offset = nameStart + nameLength + extraLength + commentLength;
  }
  return "";
}

export async function readDocumentMetadata(buffer, fileName = "", mimeType = "") {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength > MAX_DOCUMENT_BYTES) {
    throw new Error("El documento debe pesar 10 MB o menos.");
  }
  const name = String(fileName || "").slice(0, 180);
  const type = String(mimeType || "").toLowerCase();
  const isPdf = type === "application/pdf" || /\.pdf$/i.test(name);
  const isDocx = type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(name);
  if (!isPdf && !isDocx) throw new Error("Formato no compatible. Usa PDF o DOCX.");

  if (isPdf) {
    const source = new TextDecoder("latin1").decode(buffer);
    return {
      format: "PDF",
      title: pdfString(source, "Title"),
      createdAt: parsePdfDate(pdfString(source, "CreationDate")),
      modifiedAt: parsePdfDate(pdfString(source, "ModDate")),
      creatorSoftware: pdfString(source, "Creator"),
      producerSoftware: pdfString(source, "Producer"),
    };
  }

  const [core, app] = await Promise.all([
    readZipXml(buffer, "docProps/core.xml"),
    readZipXml(buffer, "docProps/app.xml"),
  ]);
  if (!core && !app) throw new Error("No se pudieron leer propiedades del DOCX en este navegador.");
  const createdRaw = xmlValue(core, "dcterms:created");
  const modifiedRaw = xmlValue(core, "dcterms:modified");
  const createdAt = Number.isNaN(Date.parse(createdRaw)) ? "" : new Date(createdRaw).toISOString();
  const modifiedAt = Number.isNaN(Date.parse(modifiedRaw)) ? "" : new Date(modifiedRaw).toISOString();
  return {
    format: "DOCX",
    title: xmlValue(core, "dc:title"),
    createdAt,
    modifiedAt,
    creatorSoftware: xmlValue(app, "Application"),
    producerSoftware: xmlValue(app, "AppVersion"),
  };
}
