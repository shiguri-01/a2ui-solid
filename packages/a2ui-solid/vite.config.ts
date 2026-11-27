import solid from "@solidjs/vite-plugin";
import { defineConfig, lazyPlugins } from "vite-plus";

const deps = {
  neverBundle: [/^@a2ui\//, /^@solidjs\//, /^@standard-schema\//, "dompurify", "solid-js"],
};

export default defineConfig({
  plugins: lazyPlugins(() => [solid()]),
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
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
