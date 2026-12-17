/**
 * A QR code as one SVG path (the printed certificate's, S14): drawn from the modules, never as HTML, so nothing
 * the text holds reaches the page as markup. The generator is loaded only when a certificate is shown.
 */
export interface QrPath {
  /** Modules on a side, the quiet zone not counted. */
  size: number;
  /** One path: a 1×1 square per dark module. */
  d: string;
}

export async function qrPath(text: string): Promise<QrPath> {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (qr.isDark(r, c)) d += `M${String(c)} ${String(r)}h1v1h-1z`;
  return { size, d };
}
