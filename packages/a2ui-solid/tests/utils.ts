import { type JSX, render as solidRender } from "@solidjs/web";
import { flush } from "solid-js";

export interface MountedResult {
  readonly container: HTMLDivElement;
  unmount: () => void;
}

const activeCleanups = new Set<() => void>();

/**
 * Mounts a Solid 2.0 element into a detached container attached to `document.body`
 * and flushes initial reactive work. Automatically cleaned up by `cleanup()`.
 */
export function renderSolid(ui: () => JSX.Element): MountedResult {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const dispose = solidRender(ui, container);
  flush();

  let disposed = false;
  const unmount = () => {
    if (disposed) return;
    disposed = true;
    dispose();
    container.remove();
    activeCleanups.delete(unmount);
  };
  activeCleanups.add(unmount);

  return { container, unmount };
}

/** Unmounts all trees created with `renderSolid`. Call in `afterEach`. */
export function cleanup(): void {
  for (const unmount of activeCleanups) {
    unmount();
  }
}

/** Runs `fn`, flushes Solid 2.0 reactive updates, and awaits a microtask. */
export async function actSolid(fn: () => void | Promise<void>): Promise<void> {
  await fn();
  flush();
  await Promise.resolve();
  flush();
}

/** Waits for all Lit elements inside `container` and Solid updates to settle. */
export async function settleDom(container: HTMLElement): Promise<void> {
  for (let pass = 0; pass < 3; pass++) {
    flush();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const elements = Array.from(container.querySelectorAll("*"));
    for (const el of elements) {
      const litEl = el as unknown as { updateComplete?: Promise<boolean> };
      if (litEl.updateComplete) {
        await litEl.updateComplete;
      }
    }
    flush();
  }
}

/** Polls `assertion` until it passes or `timeoutMs` elapses. */
export async function waitFor(assertion: () => void, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() <= deadline) {
    try {
      flush();
      assertion();
      return;
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
  throw lastError;
}
