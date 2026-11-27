import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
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

  it("packs browser, SSR, and preserved-JSX entries and renders via SSR in a pure Node process", () => {
    const pkgDir = resolve(import.meta.dirname, "../..");
    const vpCmd = process.platform === "win32" ? "vp.cmd" : "vp";
    const localVp = resolve(pkgDir, "../../node_modules/.bin", vpCmd);
    execSync(`"${localVp}" pack`, {
      cwd: pkgDir,
      stdio: "pipe",
    });

    const clientPath = resolve(pkgDir, "dist/index.js");
    const serverPath = resolve(pkgDir, "dist/server.js");
    const solidJsxPath = resolve(pkgDir, "dist/solid.jsx");
    const typesPath = resolve(pkgDir, "dist/index.d.ts");

    expect(existsSync(clientPath)).toBe(true);
    expect(existsSync(serverPath)).toBe(true);
    expect(existsSync(solidJsxPath)).toBe(true);
    expect(existsSync(typesPath)).toBe(true);

    const clientCode = readFileSync(clientPath, "utf8");
    const serverCode = readFileSync(serverPath, "utf8");
    const solidJsxCode = readFileSync(solidJsxPath, "utf8");

    expect(clientCode).toContain("template(");
    expect(serverCode).toContain("ssr");
    expect(serverCode).not.toContain("template(");
    expect(serverCode).not.toContain("delegateEvents(");
    expect(solidJsxCode).toContain("<div");
    expect(solidJsxCode).not.toContain("template(");

    const script = `
      delete globalThis.window;
      delete globalThis.document;
      delete globalThis.HTMLElement;
      delete globalThis.customElements;
      delete globalThis.MutationObserver;

      const resolved = import.meta.resolve("a2ui-solid");
      if (!resolved.endsWith("/dist/server.js")) {
        throw new Error("Expected a2ui-solid to resolve to dist/server.js in Node, got " + resolved);
      }

      const mod = await import("a2ui-solid");
      if (mod.basicCatalog.components.size !== 18) {
        throw new Error("Expected 18 components in basicCatalog, got " + mod.basicCatalog.components.size);
      }
      if (mod.basicCatalog.functions.size !== 14) {
        throw new Error("Expected 14 functions in basicCatalog, got " + mod.basicCatalog.functions.size);
      }

      const { MessageProcessor } = await import("@a2ui/web_core");
      const { createComponent } = await import("solid-js");
      const { renderToString } = await import("@solidjs/web");

      const processor = new MessageProcessor([mod.basicCatalog]);
      processor.processMessages([
        {
          version: "1.0",
          createSurface: {
            surfaceId: "main",
            catalogId: mod.BASIC_CATALOG_ID,
            dataModel: { greeting: "Hello from SSR" },
            components: [
              { id: "root", component: "Card", child: "col" },
              { id: "col", component: "Column", children: ["txt", "btn"] },
              { id: "txt", component: "Text", text: { "@path": "/greeting" } },
              {
                id: "btn",
                component: "Button",
                child: "btn_txt",
                action: { event: { name: "ping" } },
              },
              { id: "btn_txt", component: "Text", text: "SSR Action" },
            ],
          },
        },
      ]);

      const surface = processor.getSurface("main");
      const html = renderToString(() => createComponent(mod.A2uiSurface, {
        surface,
        markdownRenderer: async (text) => "<strong>" + text + "</strong>",
      }));
      processor.dispose();

      if (!html.includes('data-a2ui-surface="main"')) {
        throw new Error("Missing surface wrapper in SSR HTML: " + html);
      }
      if (!html.includes("Hello from SSR") || !html.includes("SSR Action")) {
        throw new Error("Missing rendered text content in SSR HTML: " + html);
      }
      if (html.includes("<strong>Hello from SSR</strong>")) {
        throw new Error("Expected plain text for Markdown-enabled content in SSR HTML: " + html);
      }
      if (!html.includes("<button")) {
        throw new Error("Missing native button tag in SSR HTML: " + html);
      }
    `;

    execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: pkgDir,
      stdio: "pipe",
    });
  });
});
