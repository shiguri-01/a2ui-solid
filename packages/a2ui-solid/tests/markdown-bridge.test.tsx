import { Catalog, ComponentModel, SurfaceModel } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { getMarkdownRenderer, setMarkdownRenderer } from "@a2ui/web_core/universal";
import { createContext, createSignal, Show, useContext } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  A2uiSurface,
  MarkdownComponentContext,
  type MarkdownComponentProps,
  MarkdownContext,
  type SolidCatalogComponent,
} from "../src";
import { actSolid, cleanup, renderSolid, waitFor } from "./utils";

const Text = basicCatalog.components.get("Text")!;
const catalog = new Catalog<SolidCatalogComponent>("https://example.org/markdown", "1.0", [Text]);

function surfaceWith(id: string, text: string) {
  const surface = new SurfaceModel<SolidCatalogComponent>(id, catalog);
  surface.componentsModel.addComponent(new ComponentModel("root", "Text", { text }, catalog));
  return surface;
}

const renderMarkdown = vi.fn(async (markdown: string) => `<em>${markdown}</em>`);
const hostRenderer = async (markdown: string) => `<strong>${markdown}</strong>`;

const Emphasis = createContext<"em" | "strong">("em");

function ChatMarkdown(props: MarkdownComponentProps) {
  const tag = useContext(Emphasis);
  return (
    <Show when={tag === "strong"} fallback={<em data-testid="chat-markdown">{props.markdown}</em>}>
      <strong data-testid="chat-markdown">{props.markdown}</strong>
    </Show>
  );
}

afterEach(() => {
  cleanup();
  renderMarkdown.mockClear();
  setMarkdownRenderer(undefined);
});

describe("A2uiSurface markdown bridge (A2UI v1.0)", () => {
  it("renders web_core's Text through MarkdownContext", async () => {
    const { container } = renderSolid(() => (
      <MarkdownContext value={renderMarkdown}>
        <A2uiSurface surface={surfaceWith("md_1", "hello")} />
      </MarkdownContext>
    ));

    await waitFor(() => {
      expect(container.querySelector("em")?.textContent).toBe("hello");
    });
    expect(renderMarkdown).toHaveBeenCalledWith("hello", undefined);
  });

  it("leaves a host-registered renderer untouched when context has none", async () => {
    setMarkdownRenderer(hostRenderer);
    const { container } = renderSolid(() => <A2uiSurface surface={surfaceWith("md_2", "plain")} />);

    await waitFor(() => {
      expect(container.querySelector("strong")?.textContent).toBe("plain");
    });
  });

  it("renders a Solid MarkdownComponentContext inside Lit Text reading app context", async () => {
    const { container } = renderSolid(() => (
      <Emphasis value="strong">
        <MarkdownComponentContext value={ChatMarkdown}>
          <A2uiSurface surface={surfaceWith("mdc_1", 'Say "hi" & <b>wave</b>')} />
        </MarkdownComponentContext>
      </Emphasis>
    ));

    await waitFor(() => {
      const rendered = container.querySelector('[data-testid="chat-markdown"]');
      expect(rendered?.tagName).toBe("STRONG");
      expect(rendered?.textContent).toBe('Say "hi" & <b>wave</b>');
      expect(rendered?.closest("a2ui-basic-text")).not.toBeNull();
    });
  });

  it("takes precedence over MarkdownContext and updates when text changes", async () => {
    const surface = surfaceWith("mdc_2", "before");
    const { container } = renderSolid(() => (
      <MarkdownContext value={renderMarkdown}>
        <MarkdownComponentContext value={ChatMarkdown}>
          <A2uiSurface surface={surface} />
        </MarkdownComponentContext>
      </MarkdownContext>
    ));

    await waitFor(() => {
      expect(container.querySelector('[data-testid="chat-markdown"]')?.textContent).toBe("before");
    });
    expect(renderMarkdown).not.toHaveBeenCalled();

    await actSolid(() => {
      surface.componentsModel.get("root")!.properties = { text: "after" };
    });

    await waitFor(() => {
      expect(container.querySelector('[data-testid="chat-markdown"]')?.textContent).toBe("after");
      expect(container.querySelectorAll('[data-testid="chat-markdown"]')).toHaveLength(1);
    });
  });

  it("never mutates the global renderer across mount and unmount of multiple MarkdownComponentContext surfaces", async () => {
    setMarkdownRenderer(hostRenderer);
    const kept = surfaceWith("mdc_kept", "kept");
    const removed = surfaceWith("mdc_removed", "removed");
    const [both, setBoth] = createSignal(true);

    const { container, unmount } = renderSolid(() => (
      <MarkdownComponentContext value={ChatMarkdown}>
        <A2uiSurface surface={kept} />
        <Show when={both()}>
          <A2uiSurface surface={removed} />
        </Show>
      </MarkdownComponentContext>
    ));

    await waitFor(() => {
      expect(container.querySelectorAll('[data-testid="chat-markdown"]')).toHaveLength(2);
    });
    expect(getMarkdownRenderer()).toBe(hostRenderer);

    await actSolid(() => {
      setBoth(false);
    });
    expect(getMarkdownRenderer()).toBe(hostRenderer);

    await actSolid(() => {
      kept.componentsModel.get("root")!.properties = { text: "still kept" };
    });

    await waitFor(() => {
      expect(container.querySelector('[data-testid="chat-markdown"]')?.textContent).toBe(
        "still kept",
      );
    });

    unmount();
    expect(getMarkdownRenderer()).toBe(hostRenderer);
  });

  it("isolates MarkdownContext, MarkdownComponentContext, and global fallback across concurrent surfaces", async () => {
    setMarkdownRenderer(hostRenderer);
    const componentSurface = surfaceWith("iso_comp", "solid md");
    const htmlSurface = surfaceWith("iso_html", "html md");
    const globalSurface = surfaceWith("iso_global", "global md");
    const [showHtml, setShowHtml] = createSignal(true);

    const { container } = renderSolid(() => (
      <div>
        <div data-testid="comp-pane">
          <MarkdownComponentContext value={ChatMarkdown}>
            <A2uiSurface surface={componentSurface} />
          </MarkdownComponentContext>
        </div>
        <Show when={showHtml()}>
          <div data-testid="html-pane">
            <MarkdownContext value={renderMarkdown}>
              <A2uiSurface surface={htmlSurface} />
            </MarkdownContext>
          </div>
        </Show>
        <div data-testid="global-pane">
          <A2uiSurface surface={globalSurface} />
        </div>
      </div>
    ));

    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="comp-pane"] [data-testid="chat-markdown"]')
          ?.textContent,
      ).toBe("solid md");
      expect(container.querySelector('[data-testid="html-pane"] em')?.textContent).toBe("html md");
      expect(container.querySelector('[data-testid="global-pane"] strong')?.textContent).toBe(
        "global md",
      );
    });

    // Global renderer is never mutated by surface-scoped contexts.
    expect(getMarkdownRenderer()).toBe(hostRenderer);

    // Updating the Solid-Markdown surface while the HTML-Markdown surface is mounted keeps Solid Markdown.
    await actSolid(() => {
      componentSurface.componentsModel.get("root")!.properties = { text: "still solid" };
    });
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="comp-pane"] [data-testid="chat-markdown"]')
          ?.textContent,
      ).toBe("still solid");
    });

    // Unmounting the HTML-Markdown surface leaves other surfaces and global renderer untouched.
    await actSolid(() => {
      setShowHtml(false);
    });
    expect(getMarkdownRenderer()).toBe(hostRenderer);

    await actSolid(() => {
      componentSurface.componentsModel.get("root")!.properties = { text: "after unmount" };
    });
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="comp-pane"] [data-testid="chat-markdown"]')
          ?.textContent,
      ).toBe("after unmount");
    });
  });
});
