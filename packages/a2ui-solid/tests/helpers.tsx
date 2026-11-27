import {
  type ActionListener,
  type Catalog,
  MessageProcessor,
  type MessageProcessorOptions,
  type ProcessableMessagePayload,
  type SurfaceModel,
} from "@a2ui/web_core";
import { render, type JSX } from "@solidjs/web";
import { type Accessor, createSignal, flush } from "solid-js";
import { afterEach } from "vite-plus/test";

import { A2uiSurface, basicCatalog, type MarkdownRenderer } from "../src";

const activeDisposers: Array<() => void> = [];

afterEach(() => {
  while (activeDisposers.length > 0) {
    const dispose = activeDisposers.pop();
    dispose?.();
  }
});

export interface MountHarnessOptions {
  catalogs?: Catalog<any, any>[];
  actionHandler?: ActionListener;
  processorOptions?: MessageProcessorOptions;
  surfaceId?: string;
  messages?: ProcessableMessagePayload;
  markdownRenderer?: MarkdownRenderer;
  fallback?: JSX.Element;
}

export interface MountHarnessResult {
  container: HTMLDivElement;
  processor: MessageProcessor<any>;
  surface: Accessor<SurfaceModel<any> | undefined>;
  setSurface: (next: SurfaceModel<any> | undefined) => void;
  send: (messages: ProcessableMessagePayload) => void;
  dispose: () => void;
  byA2uiId: (componentId: string) => HTMLElement | null;
  allByA2uiId: (componentId: string) => HTMLElement[];
}

export function mountA2uiSurface(options: MountHarnessOptions = {}): MountHarnessResult {
  const surfaceId = options.surfaceId ?? "main";
  const catalogs = options.catalogs ?? [basicCatalog];
  const processor = new MessageProcessor<any>(
    catalogs,
    options.actionHandler,
    options.processorOptions,
  );

  const [surface, setSurface] = createSignal<SurfaceModel<any> | undefined>(undefined);

  const syncSurface = () => {
    setSurface(processor.getSurface(surfaceId));
    flush();
  };

  const createdSub = processor.onSurfaceCreated((created) => {
    if (created.id === surfaceId) {
      setSurface(created);
      flush();
    }
  });
  const deletedSub = processor.onSurfaceDeleted((deletedId) => {
    if (deletedId === surfaceId) {
      setSurface(undefined);
      flush();
    }
  });

  if (options.messages !== undefined) {
    processor.processMessages(options.messages);
    syncSurface();
  }

  const container = document.createElement("div");
  document.body.appendChild(container);

  const unmount = render(
    () => (
      <A2uiSurface
        surface={surface()}
        markdownRenderer={options.markdownRenderer}
        fallback={options.fallback}
      />
    ),
    container,
  );
  flush();

  const send = (messages: ProcessableMessagePayload) => {
    processor.processMessages(messages);
    syncSurface();
  };

  let cleaned = false;
  const dispose = () => {
    if (cleaned) return;
    cleaned = true;
    createdSub.unsubscribe();
    deletedSub.unsubscribe();
    unmount();
    processor.dispose();
    container.remove();
  };

  activeDisposers.push(dispose);

  return {
    container,
    processor,
    surface,
    setSurface: (next: SurfaceModel<any> | undefined) => {
      setSurface(next);
      flush();
    },
    send,
    dispose,
    byA2uiId: (componentId: string) =>
      container.querySelector<HTMLElement>(`[data-a2ui-id="${CSS.escape(componentId)}"]`),
    allByA2uiId: (componentId: string) =>
      Array.from(
        container.querySelectorAll<HTMLElement>(`[data-a2ui-id="${CSS.escape(componentId)}"]`),
      ),
  };
}

export function mountJsx(view: () => JSX.Element): {
  container: HTMLDivElement;
  dispose: () => void;
} {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const unmount = render(view, container);
  flush();

  let cleaned = false;
  const dispose = () => {
    if (cleaned) return;
    cleaned = true;
    unmount();
    container.remove();
  };
  activeDisposers.push(dispose);

  return { container, dispose };
}

export function fireInput(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
  flush();
}

export function fireChange(element: HTMLInputElement | HTMLSelectElement, value?: string): void {
  if (value !== undefined) {
    element.value = value;
  }
  element.dispatchEvent(new Event("change", { bubbles: true }));
  flush();
}

export function fireCheckboxChange(element: HTMLInputElement, checked: boolean): void {
  element.checked = checked;
  element.dispatchEvent(new Event("change", { bubbles: true }));
  flush();
}

export function fireClick(element: HTMLElement): void {
  element.click();
  flush();
}
