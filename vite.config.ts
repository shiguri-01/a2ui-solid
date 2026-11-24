import solidV2 from "eslint-plugin-solid/configs/v2";
import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    sortImports: true,
    ignorePatterns: ["**/node_modules/**", "**/dist/**"],
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }, "eslint-plugin-solid"],
    ignorePatterns: ["**/*.gen.*", "**/dist/**", "**/node_modules/**"],
    settings: solidV2.settings,
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      ...solidV2.rules,
    },
    options: { typeAware: true, typeCheck: true },
  },
});
