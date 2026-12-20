/**
 * O3's files (LA11): a pasted sheet or a CSV read into lines, and written back as the CSV Adminium's imports take. A
 * sheet pasted from a spreadsheet parts its cells by tabs; a file by commas or semicolons. Quotes keep a comma.
 */
export function parseCsv(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").filter((l) => l.trim() !== "");
  if (lines.length === 0) return [];
  const head = lines[0]!;
  const sep = head.includes("\t") ? "\t" : head.split(";").length > head.split(",").length ? ";" : ",";
  return lines.map((line) => {
    const out: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === sep) {
        out.push(cell.trim());
        cell = "";
      } else cell += ch;
    }
    out.push(cell.trim());
    return out;
  });
}

const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (rows: readonly (readonly string[])[]) => `${rows.map((r) => r.map(quote).join(",")).join("\n")}\n`;
