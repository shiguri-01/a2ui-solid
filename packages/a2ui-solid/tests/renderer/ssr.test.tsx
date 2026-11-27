import { execFileSync, execSync } from "node:child_process";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vite-plus/test";

import { BASIC_CATALOG_ID, basicCatalog, isSolidComponentImplementation } from "../../src";
import { mountA2uiSurface } from "../helpers";

describe("Native Solid DOM rendering and SSR / non-DOM import safety", () => {
  it("renders standard light-DOM HTML elements without Custom Elements or Shadow DOM", () => {
    const defineSpy = vi.spyOn(customElements, "define");
    try {
      for (const comp of basicCatalog.components.values()) {
        expect(isSolidComponentImplementation(comp)).toBe(true);
      }

      const { container } = mountA2uiSurface({
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: { text: "Pure Solid", flag: true, slider: 50, choice: ["a"] },
              components: [
                {
                  id: "root",
                  component: "Card",
                  child: "col",
                },
                {
                  id: "col",
                  component: "Column",
                  children: ["txt", "btn", "tf", "cb", "cp", "sl", "div"],
                },
                { id: "txt", component: "Text", text: { "@path": "/text" } },
                {
                  id: "btn",
                  component: "Button",
                  child: "btn_txt",
                  action: { event: { name: "ping" } },
                },
                { id: "btn_txt", component: "Text", text: "Ping" },
                { id: "tf", component: "TextField", label: "Name", value: { "@path": "/text" } },
                { id: "cb", component: "CheckBox", label: "Check", value: { "@path": "/flag" } },
                {
                  id: "cp",
                  component: "ChoicePicker",
                  options: [{ label: "A", value: "a" }],
                  value: { "@path": "/choice" },
                },
                { id: "sl", component: "Slider", max: 100, value: { "@path": "/slider" } },
                { id: "div", component: "Divider" },
              ],
            },
          },
        ],
      });

      expect(defineSpy).not.toHaveBeenCalled();

      const allElements = Array.from(container.querySelectorAll("*"));
      expect(allElements.length).toBeGreaterThan(0);
      for (const el of allElements) {
        expect(el.tagName.includes("-")).toBe(false);
        expect(el.shadowRoot).toBeNull();
      }
    } finally {
      defineSpy.mockRestore();
    }
  });

  it("can be imported in a pure Node process where window, document, HTMLElement, and customElements are undefined", () => {
    const pkgDir = resolve(import.meta.dirname, "../..");
    const script = `
      delete globalThis.window;
      delete globalThis.document;
      delete globalThis.HTMLElement;
      delete globalThis.customElements;
      delete globalThis.MutationObserver;
      const mod = await import("./dist/index.js");
      if (mod.basicCatalog.components.size !== 18) {
        throw new Error("Expected 18 components in basicCatalog, got " + mod.basicCatalog.components.size);
      }
      if (mod.basicCatalog.functions.size !== 14) {
        throw new Error("Expected 14 functions in basicCatalog, got " + mod.basicCatalog.functions.size);
      }
    `;

    const vpCmd = process.platform === "win32" ? "vp.cmd" : "vp";
    const localVp = resolve(pkgDir, "../../node_modules/.bin", vpCmd);
    execSync(`"${localVp}" pack`, {
      cwd: pkgDir,
      stdio: "pipe",
    });

    execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: pkgDir,
      stdio: "pipe",
    });
  });
});
