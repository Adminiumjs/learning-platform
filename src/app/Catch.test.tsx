/** A screen that cannot be drawn is said, never a blank page. The browser's own proof (a file that is gone) is by hand. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../i18n/index.tsx";
import { ScreenFailed } from "../staff/parts.tsx";
import { Catch } from "./Catch.tsx";

describe("a part of the page that cannot be drawn", () => {
  it("draws what it holds, and what stands in once that failed", () => {
    expect(renderToStaticMarkup(<Catch instead="instead">held</Catch>)).toBe("held");
    expect(Catch.getDerivedStateFromError()).toEqual({ failed: true });
    const caught = new Catch({ instead: "instead", children: "held" });
    caught.state = Catch.getDerivedStateFromError();
    expect(caught.render()).toBe("instead");
  });
  it("tells whoever placed it, once React caught it", () => {
    let told = 0;
    new Catch({ instead: null, onCaught: () => (told += 1), children: null }).componentDidCatch();
    expect(told).toBe(1);
  });
  it("says the page may be older than the app, with a button to load it again", () => {
    const html = renderToStaticMarkup(
      <I18nProvider locale="en-US">
        <ScreenFailed />
      </I18nProvider>,
    );
    expect(html).toContain("may have been updated");
    expect(html).toContain("Load again");
  });
});
