import { execFile } from "node:child_process";
import type { PdfExtractionStatus } from "@qaddem/contracts";

export type PdfTextResult = { status: "READY"; text: string } |
  { status: Exclude<PdfExtractionStatus, "READY">; text: null };
const maxTextCharacters = 250_000;

export async function extractPdfText(bytes: Buffer): Promise<PdfTextResult> {
  return new Promise((resolve, reject) => {
    const child = execFile("pdftotext", ["-q", "-enc", "UTF-8", "-eol", "unix", "-nopgbrk", "-", "-"], {
      encoding: "utf8", timeout: 10_000, maxBuffer: 1024 * 1024, killSignal: "SIGKILL",
      env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
    }, (error, stdout) => {
      if (error) {
        // Poppler input/password errors are deterministic. Other failures can be retried.
        if (error.code === 1 || error.code === 3 || error.code === 99) {
          resolve({ status: "INVALID_PDF", text: null });
        } else {
          reject(new Error("PDF text extraction failed."));
        }
        return;
      }
      // Keep logical Unicode text, including Arabic, and discard PDF directional
      // formatting markers and non-printing controls. Preserve line breaks.
      const text = stdout.normalize("NFKC")
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
        .trim();
      if (text.length > maxTextCharacters) {
        reject(new Error("PDF text exceeds processing limit."));
        return;
      }
      resolve(/[\p{L}\p{N}]/u.test(text) ? { status: "READY", text } : { status: "NO_TEXT", text: null });
    });
    // A parser can close its input early when it rejects a malformed PDF.
    child.stdin?.on("error", () => {});
    child.stdin?.end(bytes);
  });
}
