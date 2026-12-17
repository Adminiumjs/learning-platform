/**
 * A small zip: files stored (no compression), each checked by its CRC-32 when read. It writes what an export needs
 * and reads what it wrote; a zip packed another way (deflated, split, encrypted, zip64) is refused, never guessed at.
 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

/** A name inside the zip: relative, `/`-separated, no `..`, no leading slash, printable. */
export function safeName(name: string): boolean {
  return name.length > 0 && name.length <= 200 && !name.startsWith("/") && !name.includes("\\") && !name.split("/").some((p) => p === "" || p === "." || p === "..") && /^[\x20-\x7e]+$/.test(name);
}

export function writeZip(entries: readonly ZipEntry[], at = new Date(Date.UTC(2026, 0, 1))): Uint8Array {
  const time = ((at.getUTCHours() << 11) | (at.getUTCMinutes() << 5) | Math.floor(at.getUTCSeconds() / 2)) & 0xffff;
  const date = (((at.getUTCFullYear() - 1980) << 9) | ((at.getUTCMonth() + 1) << 5) | at.getUTCDate()) & 0xffff;
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    if (!safeName(e.name)) throw new Error(`zip: bad name ${e.name}`);
    const name = enc.encode(e.name);
    const crc = crc32(e.bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, e.bytes.length, true);
    local.setUint32(22, e.bytes.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, e.bytes);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, time, true);
    c.setUint16(14, date, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, e.bytes.length, true);
    c.setUint32(24, e.bytes.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + e.bytes.length;
  }
  const centralSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at2 = 0;
  for (const p of all) {
    out.set(p, at2);
    at2 += p.length;
  }
  return out;
}

export class ZipError extends Error {}

/** Read a zip this module wrote: stored entries only, names safe, every CRC right, at most `maxBytes` in all. */
export function readZip(bytes: Uint8Array, maxBytes = 50 * 1024 * 1024): ZipEntry[] {
  if (bytes.length < 22 || bytes.length > maxBytes) throw new ZipError("size");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let endAt = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i -= 1)
    if (view.getUint32(i, true) === 0x06054b50) {
      endAt = i;
      break;
    }
  if (endAt < 0) throw new ZipError("not a zip");
  const count = view.getUint16(endAt + 10, true);
  let p = view.getUint32(endAt + 16, true);
  if (count > 2000) throw new ZipError("too many files");
  const out: ZipEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw new ZipError("central directory");
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const size = view.getUint32(p + 20, true);
    const raw = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extra = view.getUint16(p + 30, true);
    const comment = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    if (method !== 0 || size !== raw || (flags & 0x1) !== 0) throw new ZipError("packed another way");
    let name: string;
    try {
      name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    } catch {
      throw new ZipError("name");
    }
    if (!safeName(name)) throw new ZipError(`name ${name}`);
    if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new ZipError("local header");
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + size > bytes.length) throw new ZipError("truncated");
    const data = bytes.slice(start, start + size);
    if (crc32(data) !== crc) throw new ZipError(`crc ${name}`);
    out.push({ name, bytes: data });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}
