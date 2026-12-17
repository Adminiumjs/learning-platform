/**
 * D47: one text format for teaching content, Markdown with no raw HTML; links `https:` and `mailto:` only; images only
 * from the school's own files. An import is re-sanitised: what another school wrote is never trusted as written.
 */
export interface Sanitised {
  text: string;
  /** What was taken out, counted, for the import's report. */
  removed: { html: number; links: number; images: number };
}

// A target may hold one level of parentheses (`javascript:alert(1)`), so the whole of it is judged and removed.
const LINK = /(!?)\[([^\]\n]*)\]\(((?:[^()\s]|\([^()\s]*\))*)(?:\s+"[^"\n]*")?\)/g;

export function sanitiseMarkdown(input: string, maxLength = 50000): Sanitised {
  const removed = { html: 0, links: 0, images: 0 };
  let text = input.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  // Raw HTML: comments, then any tag; the text between tags stays.
  text = text.replace(/<!--[\s\S]*?(-->|$)/g, () => {
    removed.html += 1;
    return "";
  });
  text = text.replace(/<\/?[A-Za-z][^>\n]*>?/g, () => {
    removed.html += 1;
    return "";
  });
  // Links and images: an image from elsewhere keeps its words; a link to anything but https or mailto keeps its words.
  text = text.replace(LINK, (_m, bang: string, words: string, target: string) => {
    if (bang === "!") {
      removed.images += 1;
      return words;
    }
    const ok = /^https:\/\/[^\s/]+\.[^\s]+$/i.test(target) || /^mailto:[^\s@]+@[^\s@]+$/i.test(target);
    if (!ok) {
      removed.links += 1;
      return words;
    }
    return `[${words}](${target})`;
  });
  // Bare autolinks of other schemes lose their brackets.
  text = text.replace(/<((?!https:|mailto:)[a-z][a-z0-9+.-]*:[^>\s]*)>/gi, (_m, u: string) => {
    removed.links += 1;
    return u.replace(/:/, ": ");
  });
  return { text: text.slice(0, maxLength), removed };
}
