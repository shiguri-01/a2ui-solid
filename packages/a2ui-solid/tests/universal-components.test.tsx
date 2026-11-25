import { Catalog, ComponentModel, MessageProcessor, SurfaceModel } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import {
  A2uiLitElement,
  type A2uiWebComponentElement,
  type WebComponentImplementation,
} from "@a2ui/web_core/universal";
import { CommonSchemas, ComponentIdSchema } from "@a2ui/web_core/v1_0";
import { createContext, createSignal, Errored, For, useContext } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import {
  A2uiSurface,
  createBinderlessComponentImplementation,
  createComponentImplementation,
  type SolidCatalogComponent,
  type SolidComponentImplementation,
} from "../src";
import type { SolidHostElement } from "../src/catalog/solid-host-element";
import { toWebComponent } from "../src/catalog/to-web-component";
import { HostRegistry } from "../src/host-registry";
import { actSolid, cleanup, renderSolid, settleDom, waitFor } from "./utils";

const Theme = createContext("no provider");

const Badge = createComponentImplementation(
  { name: "Badge", schema: z.object({ label: CommonSchemas.DynamicString.optional() }) },
  (p) => <span data-testid="badge">{String(p.props.label ?? "")}</span>,
);

const Panel = createComponentImplementation(
  { name: "Panel", schema: z.object({ child: ComponentIdSchema.optional() }) },
  (p) => <div data-testid="panel">{p.props.child ? p.buildChild(p.props.child) : null}</div>,
);

const Themed = createComponentImplementation({ name: "Themed", schema: z.object({}) }, () => {
  const theme = useContext(Theme);
  return <span data-testid="themed">{theme}</span>;
});

const ThemedPanel = createComponentImplementation(
  { name: "ThemedPanel", schema: z.object({ child: ComponentIdSchema.optional() }) },
  (p) => <Theme value="from panel">{p.props.child ? p.buildChild(p.props.child) : null}</Theme>,
);

const Thrower = createComponentImplementation({ name: "Thrower", schema: z.object({}) }, () => {
  throw new Error("nested component failed");
});

const clicks = new Map<string, number>();
const Clicker = createComponentImplementation(
  { name: "Clicker", schema: z.object({ child: ComponentIdSchema.optional() }) },
  (p) => (
    <div
      data-testid={`clicker-${p.context.componentModel.id}`}
      onClick={() =>
        clicks.set(p.context.componentModel.id, (clicks.get(p.context.componentModel.id) ?? 0) + 1)
      }
    >
      {p.props.child ? p.buildChild(p.props.child) : null}
    </div>
  ),
);

const StatefulCounter = createComponentImplementation(
  { name: "StatefulCounter", schema: z.object({ label: CommonSchemas.DynamicString.optional() }) },
  (p) => {
    const [count, setCount] = createSignal(0);
    return (
      <button data-testid="stateful-counter" onClick={() => setCount((c) => c + 1)}>
        {`${String(p.props.label ?? "Count")}: ${count()}`}
      </button>
    );
  },
);

const HandPanel: SolidComponentImplementation = {
  name: "HandPanel",
  schema: z.object({ child: ComponentIdSchema.optional() }),
  render: (p) => {
    const child = p.context.componentModel.properties.child as string | undefined;
    return <div data-testid="hand-panel">{child ? p.buildChild(child) : null}</div>;
  },
};

const Column = basicCatalog.components.get("Column")!;
const List = basicCatalog.components.get("List")!;

const catalog = new Catalog<SolidCatalogComponent>("https://example.org/mixed_v1", "1.0", [
  Badge,
  Panel,
  Themed,
  ThemedPanel,
  Thrower,
  Clicker,
  StatefulCounter,
  HandPanel,
  Column,
  List,
]);

function surfaceWith(id: string, ...components: ComponentModel[]) {
  const surface = new SurfaceModel<SolidCatalogComponent>(id, catalog);
  for (const component of components) {
    surface.componentsModel.addComponent(component);
  }
  return surface;
}

afterEach(() => {
  cleanup();
  clicks.clear();
  vi.restoreAllMocks();
});

describe("mixed Solid and Universal Web Component catalogs (A2UI v1.0)", () => {
  it("renders a Web Component root carrying its node", () => {
    const surface = surfaceWith(
      "wc_root",
      new ComponentModel("root", "Column", { children: [] }, catalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const element = container.firstElementChild as A2uiWebComponentElement;
    expect(element.tagName.toLowerCase()).toBe("a2ui-basic-column");
    expect(element.node?.componentId).toBe("root");
  });

  it("nests Solid -> Lit -> Solid and Lit -> Solid -> Lit seamlessly", async () => {
    const surface = surfaceWith(
      "lit_solid_lit",
      new ComponentModel("root", "Column", { children: ["panel_1"] }, catalog),
      new ComponentModel("panel_1", "Panel", { child: "column_2" }, catalog),
      new ComponentModel("column_2", "Column", { children: ["badge_1"] }, catalog),
      new ComponentModel("badge_1", "Badge", { label: "lit, solid, lit" }, catalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    await waitFor(() => {
      expect(
        container.querySelector(
          'a2ui-basic-column a2ui-solid-panel > [data-testid="panel"] > a2ui-basic-column a2ui-solid-badge > span',
        )?.textContent,
      ).toBe("lit, solid, lit");
    });
  });

  it("renders a hand-written Solid entry directly under a Lit parent", async () => {
    const surface = surfaceWith(
      "hand_under_lit",
      new ComponentModel("root", "Column", { children: ["hand_1"] }, catalog),
      new ComponentModel("hand_1", "HandPanel", {}, catalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    await waitFor(() => {
      expect(
        container.querySelector(
          'a2ui-basic-column a2ui-solid-handpanel > [data-testid="hand-panel"]',
        ),
      ).not.toBeNull();
    });
  });

  it("passes Solid context from above A2uiSurface and from a Solid parent through a Lit component", async () => {
    const surfaceAbove = surfaceWith(
      "ctx_above",
      new ComponentModel("root", "Column", { children: ["themed_1"] }, catalog),
      new ComponentModel("themed_1", "Themed", {}, catalog),
    );

    const { container: c1 } = renderSolid(() => (
      <Theme value="dark">
        <A2uiSurface surface={surfaceAbove} />
      </Theme>
    ));

    await waitFor(() => {
      expect(c1.querySelector('[data-testid="themed"]')?.textContent).toBe("dark");
    });

    const surfaceParent = surfaceWith(
      "ctx_parent",
      new ComponentModel("root", "ThemedPanel", { child: "col" }, catalog),
      new ComponentModel("col", "Column", { children: ["themed_1"] }, catalog),
      new ComponentModel("themed_1", "Themed", {}, catalog),
    );

    const { container: c2 } = renderSolid(() => <A2uiSurface surface={surfaceParent} />);

    await waitFor(() => {
      expect(c2.querySelector('[data-testid="themed"]')?.textContent).toBe("from panel");
    });
  });

  it("lets a Solid <Errored> boundary catch a throw from a component nested under a Lit parent", async () => {
    const surface = surfaceWith(
      "boundary_through_lit",
      new ComponentModel("root", "Column", { children: ["thrower_1"] }, catalog),
      new ComponentModel("thrower_1", "Thrower", {}, catalog),
    );

    const { container } = renderSolid(() => (
      <Errored
        fallback={(err) => (
          <div data-testid="caught">{`caught: ${String((err() as Error).message)}`}</div>
        )}
      >
        <A2uiSurface surface={surface} />
      </Errored>
    ));

    await waitFor(() => {
      expect(container.querySelector('[data-testid="caught"]')?.textContent).toBe(
        "caught: nested component failed",
      );
    });
  });

  it("bubbles Solid events once across Solid -> Lit -> Solid boundaries", async () => {
    const surface = surfaceWith(
      "events_through_hosts",
      new ComponentModel("root", "Clicker", { child: "mid" }, catalog),
      new ComponentModel("mid", "Clicker", { child: "col" }, catalog),
      new ComponentModel("col", "Column", { children: ["leaf"] }, catalog),
      new ComponentModel("leaf", "Clicker", { child: "badge_1" }, catalog),
      new ComponentModel("badge_1", "Badge", { label: "click me" }, catalog),
    );

    let above = 0;
    const { container } = renderSolid(() => (
      <div
        onClick={() => {
          above++;
        }}
      >
        <A2uiSurface surface={surface} />
      </div>
    ));

    await waitFor(() => {
      expect(container.querySelector('[data-testid="badge"]')).not.toBeNull();
    });

    const badge = container.querySelector<HTMLElement>('[data-testid="badge"]')!;
    await actSolid(() => {
      badge.click();
    });

    expect([...clicks]).toEqual([
      ["leaf", 1],
      ["mid", 1],
      ["root", 1],
    ]);
    expect(above).toBe(1);
  });

  it("resolves template children of a Lit List at scoped data paths and reacts to updates", async () => {
    const surface = surfaceWith(
      "lit_list_template",
      new ComponentModel(
        "root",
        "List",
        { children: { componentId: "item", path: "/items" } },
        catalog,
      ),
      new ComponentModel("item", "Badge", { label: { "@path": "name" } }, catalog),
    );
    surface.dataModel.set("/items", [{ name: "first" }, { name: "second" }]);

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    await waitFor(() => {
      expect(
        [...container.querySelectorAll("a2ui-list a2ui-solid-badge > span")].map(
          (span) => span.textContent,
        ),
      ).toEqual(["first", "second"]);
    });

    const paths = [...container.querySelectorAll("a2ui-solid-badge")].map(
      (host) => (host as SolidHostElement).node?.dataPath,
    );
    expect(paths).toEqual(["/items/0", "/items/1"]);

    await actSolid(() => {
      surface.dataModel.set("/items/0/name", "updated-first");
    });

    await waitFor(() => {
      expect(
        [...container.querySelectorAll("a2ui-list a2ui-solid-badge > span")].map(
          (span) => span.textContent,
        ),
      ).toEqual(["updated-first", "second"]);
    });
  });

  it("preserves portal Solid state when a host element is reparented synchronously", async () => {
    const surface = surfaceWith(
      "surf_host_move",
      new ComponentModel("root", "List", { children: ["counter1"] }, catalog),
      new ComponentModel("counter1", "StatefulCounter", { label: "Clicks" }, catalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    await settleDom(container);

    const hostTag = toWebComponent(StatefulCounter).tagName;
    const hostEl = container.querySelector<HTMLElement>(hostTag)!;
    expect(hostEl).not.toBeNull();
    expect(HostRegistry.forSurface(surface).entries()).toHaveLength(1);

    const button = container.querySelector<HTMLButtonElement>('[data-testid="stateful-counter"]')!;
    expect(button.textContent).toBe("Clicks: 0");

    await actSolid(() => {
      button.click();
      button.click();
    });
    expect(button.textContent).toBe("Clicks: 2");

    const newParent = document.createElement("div");
    hostEl.parentElement!.appendChild(newParent);
    await actSolid(() => {
      newParent.appendChild(hostEl);
    });

    expect(newParent.contains(hostEl)).toBe(true);
    expect(HostRegistry.forSurface(surface).entries()).toHaveLength(1);
    const movedButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="stateful-counter"]',
    )!;
    expect(movedButton.textContent).toBe("Clicks: 2");

    await actSolid(() => {
      movedButton.click();
    });
    expect(movedButton.textContent).toBe("Clicks: 3");
  });
});

describe("A2UI v1.0 surface & universal basicCatalog", () => {
  it("renders v1.0 basicCatalog TextField, Video, Slider with checks, and List @index", async () => {
    const processor = new MessageProcessor([basicCatalog]);
    processor.processMessages([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "v1_s1",
          catalogId: basicCatalog.id,
          dataModel: {
            form: { name: "", volume: 10 },
            items: [{ title: "First" }, { title: "Second" }],
          },
          components: [
            { id: "root", component: "Column", children: ["tf1", "vid1", "slider1", "list1"] },
            {
              id: "tf1",
              component: "TextField",
              label: "Full Name",
              placeholder: "Enter your full name",
              value: { "@path": "/form/name" },
            },
            {
              id: "vid1",
              component: "Video",
              url: "https://example.com/movie.mp4",
              posterUrl: "https://example.com/poster.jpg",
            },
            {
              id: "slider1",
              component: "Slider",
              label: "Volume",
              value: { "@path": "/form/volume" },
              min: 0,
              max: 100,
              steps: 20,
              checks: [
                {
                  condition: {
                    "@call": "numeric",
                    args: { value: { "@path": "/form/volume" }, min: 50 },
                  },
                  message: "Volume must be at least 50",
                },
              ],
            },
            {
              id: "list1",
              component: "List",
              children: { componentId: "row_item", path: "/items" },
            },
            { id: "row_item", component: "Row", children: ["item_idx", "item_title"] },
            { id: "item_idx", component: "Text", text: { "@call": "@index" } },
            { id: "item_title", component: "Text", text: { "@path": "title" } },
          ],
        },
      },
    ]);

    const surface = processor.model.getSurface("v1_s1")!;
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    await waitFor(() => {
      const textInput = container.querySelector<HTMLInputElement>("a2ui-basic-textfield input");
      expect(textInput?.getAttribute("placeholder")).toBe("Enter your full name");

      const videoEl = container.querySelector<HTMLVideoElement>("a2ui-video video");
      expect(videoEl?.getAttribute("poster")).toBe("https://example.com/poster.jpg");

      const sliderInput = container.querySelector<HTMLInputElement>(
        'a2ui-slider input[type="range"]',
      );
      expect(sliderInput?.getAttribute("step")).toBe("5");

      expect(container.querySelector("a2ui-slider .a2ui-error-message")?.textContent).toContain(
        "Volume must be at least 50",
      );
      expect(container.textContent).toContain("0");
      expect(container.textContent).toContain("First");
      expect(container.textContent).toContain("1");
      expect(container.textContent).toContain("Second");
    });

    await actSolid(() => {
      surface.dataModel.set("/form/volume", 75);
    });
    await settleDom(container);

    expect(container.querySelector("a2ui-slider .a2ui-error-message")).toBeNull();
  });

  it("overrides a basicCatalog Web Component with a custom Solid component and supports composition constraints", () => {
    const SolidText = createComponentImplementation(basicCatalog.components.get("Text")!, (p) => (
      <span data-testid="solid-text">{p.props.text}</span>
    ));

    const Box = createBinderlessComponentImplementation(
      {
        name: "Box",
        schema: z.object({ children: CommonSchemas.ChildList }),
        allowedChildren: ["Text"],
      },
      (p) => {
        const ids = (p.context.componentModel.properties.children as string[]) ?? [];
        return (
          <div data-testid="box">
            <For each={ids}>{(id) => p.buildChild(id)}</For>
          </div>
        );
      },
    );

    const catalogId = "https://example.com/solid_override_v1.json";
    const processor = new MessageProcessor([
      new Catalog<SolidCatalogComponent>(catalogId, "1.0", [SolidText, Box], []),
    ]);

    processor.processMessages([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "override_s1",
          catalogId,
          components: [
            { id: "root", component: "Box", children: ["t1"] },
            { id: "t1", component: "Text", text: "Rendered by Solid" },
          ],
        },
      },
    ]);

    const surface = processor.model.getSurface("override_s1")!;
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    expect(container.querySelector('[data-testid="solid-text"]')?.textContent).toBe(
      "Rendered by Solid",
    );
    expect(container.querySelector("a2ui-basic-text")).toBeNull();

    expect(() =>
      processor.processMessages([
        {
          version: "1.0",
          createSurface: {
            surfaceId: "bad_s1",
            catalogId,
            components: [
              { id: "root", component: "Box", children: ["b2"] },
              { id: "b2", component: "Box", children: [] },
            ],
          },
        },
      ]),
    ).toThrow(expect.objectContaining({ code: "UNALLOWED_CHILD" }));
  });

  it("renders a v1.0 surface with no default catalog when components name their catalogId", async () => {
    const processor = new MessageProcessor([basicCatalog]);
    processor.processMessages([
      { version: "1.0", createSurface: { surfaceId: "no_default" } },
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "no_default",
          components: [
            { id: "root", component: "Column", catalogId: basicCatalog.id, children: ["t"] },
            { id: "t", component: "Text", catalogId: basicCatalog.id, text: "Own catalog" },
          ],
        },
      },
    ]);

    const surface = processor.model.getSurface("no_default")!;
    expect(surface.defaultCatalog).toBeUndefined();

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    await waitFor(() => {
      expect(container.querySelector("a2ui-basic-column")).not.toBeNull();
      expect(container.textContent).toContain("Own catalog");
    });
  });

  it("allocates collision-free, valid custom-element tag names across overlapping component names", () => {
    const first = createComponentImplementation(
      { name: "CollisionItem", schema: z.object({}) },
      () => <span>1</span>,
    );
    const second = createComponentImplementation(
      { name: "CollisionItem", schema: z.object({}) },
      () => <span>2</span>,
    );
    const explicitSuffix = createComponentImplementation(
      { name: "CollisionItem-2", schema: z.object({}) },
      () => <span>3</span>,
    );
    const specialChars = createComponentImplementation(
      { name: "My / Weird Card!", schema: z.object({}) },
      () => <span>4</span>,
    );

    const tags = [first, second, explicitSuffix, specialChars].map(
      (impl) => toWebComponent(impl).tagName,
    );
    expect(new Set(tags).size).toBe(4);
    expect(tags[0]).toBe("a2ui-solid-collisionitem");
    expect(tags[1]).toBe("a2ui-solid-collisionitem-2");
    expect(tags[2]).toBe("a2ui-solid-collisionitem-2-2");
    expect(tags[3]).toBe("a2ui-solid-my-weird-card");

    const collisionCatalog = new Catalog<SolidCatalogComponent>(
      "https://example.org/collision_test",
      "1.0",
      [first, second, explicitSuffix, specialChars],
    );
    const surface = new SurfaceModel<SolidCatalogComponent>("surf_collision", collisionCatalog);
    surface.componentsModel.addComponent(
      new ComponentModel("root", "CollisionItem-2", {}, collisionCatalog),
    );
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.textContent).toBe("3");
  });

  it("ignores unrelated descendant _controller fields and disposes both light-DOM and shadow-DOM A2uiLitElement controllers on unmount", async () => {
    class ShadowLeafElement extends A2uiLitElement {
      override createRenderRoot() {
        return this.shadowRoot ?? this.attachShadow({ mode: "open" });
      }
      override render() {
        return null;
      }
    }

    const ShadowLeafImpl: WebComponentImplementation = {
      name: "ShadowLeaf",
      schema: z.object({}),
      tagName: "a2ui-test-shadow-leaf",
      element: ShadowLeafElement,
    };

    let shadowInnerEl: ShadowLeafElement | undefined;
    const WithForeignAndShadow = createComponentImplementation(
      { name: "ForeignAndShadowBox", schema: z.object({ child: ComponentIdSchema.optional() }) },
      (p) => (
        <div>
          <div
            ref={(el) => {
              (el as unknown as { _controller: AbortController })._controller =
                new AbortController();
            }}
          />
          <div
            ref={(host) => {
              const shadow = host.attachShadow({ mode: "open" });
              if (!customElements.get(ShadowLeafImpl.tagName)) {
                customElements.define(ShadowLeafImpl.tagName, ShadowLeafElement);
              }
              const leaf = document.createElement(ShadowLeafImpl.tagName) as ShadowLeafElement;
              leaf.context = p.context;
              shadow.appendChild(leaf);
              shadowInnerEl = leaf;
            }}
          />
          {p.props.child ? p.buildChild(p.props.child) : null}
        </div>
      ),
    );

    const testCatalog = new Catalog<SolidCatalogComponent>(
      "https://example.org/controller_teardown",
      "1.0",
      [WithForeignAndShadow, Column, ShadowLeafImpl],
    );
    const surface = new SurfaceModel<SolidCatalogComponent>("surf_teardown", testCatalog);
    surface.componentsModel.addComponent(
      new ComponentModel("root", "ForeignAndShadowBox", { child: "col" }, testCatalog),
    );
    surface.componentsModel.addComponent(
      new ComponentModel("col", "Column", { children: [] }, testCatalog),
    );

    const { container, unmount } = renderSolid(() => <A2uiSurface surface={surface} />);
    await settleDom(container);
    await shadowInnerEl?.updateComplete;

    const colEl = container.querySelector("a2ui-basic-column") as unknown as A2uiLitElement;
    expect(colEl.controller).toBeDefined();
    expect(shadowInnerEl?.controller).toBeDefined();

    const lightDisposeSpy = vi.spyOn(colEl.controller!, "dispose");
    const shadowDisposeSpy = vi.spyOn(shadowInnerEl!.controller!, "dispose");

    expect(() => unmount()).not.toThrow();
    await actSolid(() => {});
    expect(lightDisposeSpy).toHaveBeenCalledTimes(1);
    expect(shadowDisposeSpy).toHaveBeenCalledTimes(1);
  });
});
