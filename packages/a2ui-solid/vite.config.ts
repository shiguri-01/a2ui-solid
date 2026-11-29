import { fileURLToPath } from "node:url";

import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

const deps = {
  neverBundle: [/^@a2ui\//, /^@solidjs\//, /^@standard-schema\//, "dompurify", "solid-js", "zod"],
};
const nodeTests = ["tests/renderer/ssr.test.tsx"];

export default defineConfig({
  pack: [
    {
      entry: { index: "src/index.ts" },
      format: ["esm"],
      platform: "browser",
      dts: true,
      sourcemap: true,
      clean: true,
      plugins: [solid()],
      deps,
    },
    {
      entry: { server: "src/index.ts" },
      format: ["esm"],
      platform: "node",
      fixedExtension: false,
      dts: false,
      sourcemap: true,
      clean: true,
      plugins: [solid({ solid: { generate: "ssr" } })],
      deps,
    },
    {
      entry: { solid: "src/index.ts" },
      format: ["esm"],
      platform: "neutral",
      dts: false,
      sourcemap: true,
      clean: true,
      outExtensions: () => ({ js: ".jsx" }),
      deps,
    },
  ],
  test: {
    projects: [
      {
        plugins: [solid()],
        resolve: {
          alias: {
            "@a2ui-examples": fileURLToPath(
              new URL(
                "./v1_0/schemas/catalogs/basic/examples",
                import.meta.resolve("@a2ui/web_core"),
              ),
            ),
          },
        },
        test: {
          name: "dom",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
          include: ["tests/**/*.test.{ts,tsx}"],
          exclude: nodeTests,
        },
      },
      {
        plugins: [solid()],
        test: {
          name: "node",
          environment: "node",
          include: nodeTests,
        },
      },
    ],
  },
});
