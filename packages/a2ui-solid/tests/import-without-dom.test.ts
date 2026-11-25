// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vite-plus/test";

const srcDir = resolve(import.meta.dirname, "../src");
const distEntry = resolve(import.meta.dirname, "../dist/index.js");

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.tsx?$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function collectNamedSolidWebImports(): string[] {
  const names = new Set<string>();
  const importRe = /import\s*\{([^}]+)\}\s*from\s*["']@solidjs\/web["']/g;
  for (const file of collectSourceFiles(srcDir)) {
    const content = readFileSync(file, "utf8");
    for (const match of content.matchAll(importRe)) {
      for (const spec of match[1]!.split(",")) {
        const trimmed = spec.trim();
        if (!trimmed || trimmed.startsWith("type ")) continue;
        const importedName = trimmed.split(/\s+as\s+/)[0]!.trim();
        if (importedName) names.add(importedName);
      }
    }
  }
  return [...names];
}

describe("import without DOM (SSR / Node safety)", () => {
  it("imports the public facade without accessing DOM globals", async () => {
    expect(typeof globalThis.HTMLElement).toBe("undefined");
    const mod = await import("../src/index");
    expect(typeof mod.A2uiSurface).toBe("function");
    expect(typeof mod.createComponentImplementation).toBe("function");
    expect(typeof mod.createBinderlessComponentImplementation).toBe("function");
    expect(typeof mod.createA2uiSurfaces).toBe("function");
    expect(typeof mod.createNodeView).toBe("function");
    expect(typeof mod.createSignalValue).toBe("function");
  });

  it("only statically imports @solidjs/web runtime exports that exist under plain Node", () => {
    const importedNames = collectNamedSolidWebImports();
    const script = [
      `const solidWeb = await import("@solidjs/web");`,
      `const required = ${JSON.stringify(importedNames)};`,
      `for (const name of required) { if (!(name in solidWeb)) throw new Error("Missing @solidjs/web Node export: " + name); }`,
    ].join(" ");
    execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: resolve(import.meta.dirname, ".."),
      stdio: "pipe",
    });
  });

  it.skipIf(!existsSync(distEntry))(
    "imports the packed ESM entry in plain Node without browser conditions",
    () => {
      const distUrl = pathToFileURL(distEntry).href;
      const script = [
        `const mod = await import(${JSON.stringify(distUrl)});`,
        `const keys = ["A2uiSurface", "createA2uiSurfaces", "createComponentImplementation", "createBinderlessComponentImplementation", "createNodeView", "createSignalValue"];`,
        `for (const key of keys) { if (typeof mod[key] !== "function") throw new Error("Missing export: " + key); }`,
      ].join(" ");
      execFileSync(process.execPath, ["--input-type=module", "-e", script], {
        stdio: "pipe",
      });
    },
  );
});
