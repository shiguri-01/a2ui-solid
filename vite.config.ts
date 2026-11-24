import solid from "@solidjs/vite-plugin";
import solidV2 from "eslint-plugin-solid/configs/v2";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    sortImports: true,
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }, "eslint-plugin-solid"],
    ignorePatterns: ["**/*.gen.*", "dist"],
    settings: solidV2.settings,
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      ...solidV2.rules,
    },
    options: { typeAware: true, typeCheck: true },
  },
  plugins: lazyPlugins(() => [solid({ start: true, diagnostics: true })]),
  server: {
    port: 3000,
  },
  build: {
    target: "esnext",
    assetsInlineLimit: 0,
  },
});
