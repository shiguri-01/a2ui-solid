import { MessageProcessor } from "@a2ui/web_core";
import { renderToString } from "@solidjs/web";
import { expect, it } from "vite-plus/test";

import { A2uiSurface, BASIC_CATALOG_ID, basicCatalog } from "../../src";

it("renders a surface to HTML in Node without a DOM", () => {
  const processor = new MessageProcessor([basicCatalog]);
  try {
    processor.processMessages([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "main",
          catalogId: BASIC_CATALOG_ID,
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
    const markdownRenderer = async (text: string) => `<strong>${text}</strong>`;
    const html = renderToString(() => (
      <A2uiSurface surface={surface} markdownRenderer={markdownRenderer} />
    ));

    expect(html).toContain('data-a2ui-surface="main"');
    expect(html).toContain("Hello from SSR");
    expect(html).toMatch(/<button\b/);
    expect(html).toContain("SSR Action");
    expect(html).not.toContain("<strong>Hello from SSR</strong>");
  } finally {
    processor.dispose();
  }
});
