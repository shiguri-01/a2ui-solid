// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";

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
});
