import { extractReadablePdfText } from "@/lib/security/document-firewall";

const MAX_PDF_TEXT_CHARS = 6000;
const PDF_PARSE_TIMEOUT_MS = 8000;

/**
 * True when the text looks like real document content rather than compressed-stream noise.
 */
export function hasMeaningfulText(text: string): boolean {
  const words = (text.match(/[A-Za-z]{3,}/g) || []).length;
  return words >= 12;
}

/**
 * Extracts the embedded text layer of a digital PDF.
 *
 * Most generated PDFs (bank NOCs, insurance schedules, RC printouts from Vahan, anything made
 * by LaTeX/Word/Chrome) store text in compressed streams with CID fonts, so the plain
 * literal-string scan in `extractReadablePdfText` returns noise. pdf.js (via `unpdf`) decodes
 * FlateDecode streams and ToUnicode maps properly. Falls back to the literal scan for
 * malformed files; scanned PDFs with no text layer return "" so OCR can take over.
 */
export async function extractPdfText(buffer: Buffer): Promise<string> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const parse = (async () => {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      return String(Array.isArray(text) ? text.join("\n") : text);
    })();
    const timeout = new Promise<string>((_, reject) =>
      setTimeout(() => reject(new Error("PDF parse timed out")), PDF_PARSE_TIMEOUT_MS)
    );
    const text = (await Promise.race([parse, timeout])).replace(/\s+\n/g, "\n").trim();
    if (hasMeaningfulText(text)) return text.slice(0, MAX_PDF_TEXT_CHARS);
  } catch {
    // Malformed or encrypted PDF: fall through to the literal-string scan
  }
  // Short or hand-built PDFs that pdf.js cannot open: keep the literal-string scan result
  // (the document-type and vehicle checks still run on it).
  const fallback = extractReadablePdfText(buffer).trim();
  return (fallback.match(/[A-Za-z]{3,}/g) || []).length >= 3 ? fallback.slice(0, MAX_PDF_TEXT_CHARS) : "";
}
