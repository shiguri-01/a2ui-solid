import type { MarkdownRenderer } from "@a2ui/web_core";
import { getMarkdownRenderer, setMarkdownRenderer } from "@a2ui/web_core/universal";
import type { JSX } from "@solidjs/web";
import { For, Show, useContext } from "solid-js";

import { type HostOwner, ownerAbove, OwnerRegistry } from "./host-registry";
import { HostPortal } from "./HostPortal";
import { MarkdownComponentContext } from "./markdown-context";

const MARKDOWN_HOST_TAG = "a2ui-solid-markdown";
const MARKDOWN_ATTR = "data-markdown";

interface MarkdownHostEntry {
  readonly host: Element;
  readonly markdown: string;
}

class MarkdownHostRegistry extends OwnerRegistry<HostOwner, Element, MarkdownHostEntry> {
  add(host: Element, markdown: string, owner: HostOwner): void {
    this.upsert(
      host,
      owner,
      () => ({ host, markdown }),
      (prev) => prev.markdown === markdown,
    );
  }
}

const markdownHosts = new MarkdownHostRegistry();

/** Defines `<a2ui-solid-markdown>` lazily on first use (SSR-safe). */
function defineMarkdownHost(): void {
  if (typeof customElements === "undefined" || customElements.get(MARKDOWN_HOST_TAG)) return;
  customElements.define(
    MARKDOWN_HOST_TAG,
    class extends HTMLElement {
      connectedCallback() {
        this.style.display = "contents";
        const owner = ownerAbove(this);
        if (owner) markdownHosts.add(this, this.getAttribute(MARKDOWN_ATTR) ?? "", owner);
      }

      disconnectedCallback() {
        queueMicrotask(() => {
          if (!this.isConnected) markdownHosts.delete(this);
        });
      }
    },
  );
}

function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const renderMarkdownHost: MarkdownRenderer = async (markdown) => {
  defineMarkdownHost();
  return `<${MARKDOWN_HOST_TAG} ${MARKDOWN_ATTR}="${escapeAttribute(markdown)}"></${MARKDOWN_HOST_TAG}>`;
};

let hostRendererUsers = 0;
let rendererBeforeHosts: MarkdownRenderer | undefined;

/**
 * Registers `renderMarkdownHost` with web_core for a surface that has a
 * Markdown component, restoring the previous renderer when the last such
 * surface unmounts.
 */
export function registerMarkdownHostRenderer(): () => void {
  if (hostRendererUsers++ === 0) {
    rendererBeforeHosts = getMarkdownRenderer();
  }
  setMarkdownRenderer(renderMarkdownHost);
  return () => {
    if (--hostRendererUsers === 0 && getMarkdownRenderer() === renderMarkdownHost) {
      setMarkdownRenderer(rendererBeforeHosts);
    }
  };
}

/**
 * Portals the component in `MarkdownComponentContext` into each Markdown host
 * owned by `owner`. Renders nothing when the context has no component.
 */
export function HostedMarkdown(props: { owner: HostOwner }): JSX.Element {
  const MarkdownComponent = useContext(MarkdownComponentContext);
  return (
    <Show when={MarkdownComponent} keyed>
      {(Comp) => (
        <For each={markdownHosts.forOwner(props.owner)()}>
          {(entry) => (
            <HostPortal mount={entry.host}>
              <Comp markdown={entry.markdown} />
            </HostPortal>
          )}
        </For>
      )}
    </Show>
  );
}
