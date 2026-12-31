/**
 * A printed paper (an invoice) in a new tab.
 *
 * On the customer side Adminium gives a person's paper only to a request that carries their session, which a new tab
 * does not send: the page fetches it and the tab shows the browser's own copy. A PDF is drawn by the browser itself; a
 * page (a language the PDF has no letters for) would run in this address as if it were ours, so that one is saved.
 */
export interface Paper {
  url: string;
  name: string;
  /** False where no tab may draw it: it is saved instead. */
  drawn: boolean;
}

/** The name the server gave the file: `attachment; filename="…"`, percent-encoded. */
function nameIn(disposition: string | null): string | null {
  const given = /filename="([^"]+)"/.exec(disposition ?? "")?.[1];
  if (given === undefined) return null;
  try {
    return decodeURIComponent(given);
  } catch {
    return given;
  }
}

export function paperOf(blob: Blob, disposition: string | null, name: string): Paper {
  const drawn = /^application\/pdf\b/i.test(blob.type);
  return { url: URL.createObjectURL(blob), name: nameIn(disposition) ?? `${name}.${drawn ? "pdf" : "html"}`, drawn };
}

/**
 * An invoice's original is made by Adminium as the invoice goes out and is there a few seconds later. Whoever opens it
 * sooner is told so by a code of its own, and is asked for it again; every other refusal is passed on at once.
 */
const BEING_MADE = /^(PUBLIC_)?DOCUMENT_BEING_MADE$/;
const WAITS = [1, 2, 3, 4, 5, 5] as const;

export async function whenMade<T>(ask: () => Promise<T>, waits: readonly number[] = WAITS): Promise<T> {
  for (const wait of waits) {
    try {
      return await ask();
    } catch (error) {
      if (!BEING_MADE.test(String((error as { code?: unknown } | null)?.code ?? ""))) throw error;
    }
    await new Promise<void>((done) => setTimeout(done, wait * 1000));
  }
  return ask();
}

function save(url: string, name: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Opens a paper. The tab opens at once, on the press, so no pop-up blocker stops it, and says `waiting` until the paper
 * is there. Where the browser opens no tab (a phone, a page opened out of another app) the paper is saved.
 */
export async function openPaper(paper: () => Promise<Paper>, waiting: string): Promise<void> {
  const tab = window.open("about:blank", "_blank");
  try {
    if (tab !== null) {
      tab.opener = null;
      tab.document.title = waiting;
      tab.document.body.textContent = waiting;
    }
    const found = await paper();
    if (tab !== null && !tab.closed && found.drawn) tab.location.replace(found.url);
    else {
      tab?.close();
      save(found.url, found.name);
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
