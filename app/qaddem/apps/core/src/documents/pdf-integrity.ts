export function hasPdfMarkers(bytes: Buffer): boolean {
  return /^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/.test(bytes.subarray(0, 16).toString("ascii")) &&
    /%%EOF\s*$/.test(bytes.subarray(-1024).toString("ascii"));
}
