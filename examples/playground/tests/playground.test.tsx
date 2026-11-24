import { render } from "@solidjs/web";
import { flush } from "solid-js";
import { afterEach, describe, expect, it } from "vite-plus/test";

import App from "../src/App";

const cleanups: Array<() => void> = [];

async function waitFor(assertion: () => void, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() <= deadline) {
    try {
      flush();
      assertion();
      return;
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
  }
  throw lastError;
}

afterEach(() => {
  for (const fn of cleanups.splice(0)) {
    fn();
  }
});

describe("@a2ui-solid/playground", () => {
  it("renders the default v1.0 Booking & Form surface and switches presets without errors", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const dispose = render(() => <App />, container);
    cleanups.push(() => {
      dispose();
      container.remove();
    });
    flush();

    // 1. Default Booking & Form preset renders both Basic Catalog and custom Solid components
    await waitFor(() => {
      expect(container.querySelector("a2ui-basic-column")).not.toBeNull();
      expect(container.querySelector("a2ui-solid-metriccard")).not.toBeNull();
      expect(container.querySelector("a2ui-solid-statuspill")?.textContent).toContain(
        "Solid 2.0 + Basic Catalog",
      );
      expect(container.textContent).toContain("Ada Lovelace");
    });

    // 2. Switch to List Repeater preset and append an item
    const repeaterBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="preset-repeater"]',
    )!;
    repeaterBtn.click();
    flush();

    await waitFor(() => {
      expect(container.querySelectorAll("a2ui-solid-metriccard")).toHaveLength(3);
      expect(container.textContent).toContain("#0 · web_core");
    });

    const appendBtn = container.querySelector<HTMLButtonElement>('[data-testid="append-item"]')!;
    appendBtn.click();
    flush();

    await waitFor(() => {
      expect(container.querySelectorAll("a2ui-solid-metriccard")).toHaveLength(4);
      expect(container.textContent).toContain("Streamed item #4");
    });

    // 3. Switch to Streaming preset and verify deferred component upgrades in place
    const streamBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="preset-streaming"]',
    )!;
    streamBtn.click();
    flush();

    await waitFor(() => {
      expect(container.textContent).toContain("Arrived in place without remounting root!");
    });
  });
});
