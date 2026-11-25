import {
  type ActionPayload,
  Catalog,
  ComponentModel,
  getValue,
  MessageProcessor,
  NodeResolver,
  SurfaceModel,
} from "@a2ui/web_core";
import { ChildListSchema, CommonSchemas, ComponentIdSchema } from "@a2ui/web_core/v1_0";
import { createContext, createSignal, For, Show, useContext } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  A2uiSurface,
  createBinderlessComponentImplementation,
  createComponentImplementation,
  createNodeView,
  createSignalValue,
  type SolidCatalogComponent,
  type SolidComponentImplementation,
  useA2uiSurface,
} from "../src";
import type { SolidHostElement } from "../src/catalog/solid-host-element";
import { toWebComponent } from "../src/catalog/to-web-component";
import { actSolid, cleanup, renderSolid, waitFor } from "./utils";

const mounts = new Map<string, number>();
function bump(key: string): void {
  mounts.set(key, (mounts.get(key) ?? 0) + 1);
}
function mountsOf(key: string): number {
  return mounts.get(key) ?? 0;
}

function tagOf(implementation: SolidComponentImplementation): string {
  return toWebComponent(implementation).tagName;
}

const TextImpl = createComponentImplementation(
  { name: "Text", schema: z.object({ text: CommonSchemas.DynamicString.optional() }) },
  (p) => {
    bump(`Text:${p.context.componentModel.id}@${p.context.dataContext.path}`);
    return <span>{String(p.props.text ?? "")}</span>;
  },
);

const ColumnImpl = createComponentImplementation(
  { name: "Column", schema: z.object({ children: ChildListSchema.optional() }) },
  (p) => {
    bump(`Column:${p.context.componentModel.id}`);
    return (
      <div>
        <For each={Array.isArray(p.props.children) ? p.props.children : []}>
          {(ref) =>
            typeof ref === "string" ? p.buildChild(ref) : p.buildChild(ref.id, ref.basePath)
          }
        </For>
      </div>
    );
  },
);

const CardImpl = createComponentImplementation(
  { name: "Card", schema: z.object({ child: ComponentIdSchema.optional() }) },
  (p) => {
    bump(`Card:${p.context.componentModel.id}`);
    return <div>{p.props.child ? p.buildChild(p.props.child) : null}</div>;
  },
);

const TextFieldImpl = createComponentImplementation(
  { name: "TextField", schema: z.object({ value: CommonSchemas.DynamicString.optional() }) },
  (p) => {
    bump(`TextField:${p.context.componentModel.id}@${p.context.dataContext.path}`);
    const setValue = (p.props as { setValue: (value: string) => void }).setValue;
    return (
      <input
        data-testid={`input-${p.context.dataContext.path}`}
        data-setter={typeof setValue}
        value={String(p.props.value ?? "")}
        onInput={(event) => setValue(event.currentTarget.value)}
      />
    );
  },
);

const ButtonImpl = createComponentImplementation(
  { name: "Button", schema: z.object({ action: CommonSchemas.Action.optional() }) },
  (p) => {
    bump(`Button:${p.context.componentModel.id}`);
    return (
      <button
        data-testid={`btn-${p.context.componentModel.id}`}
        onClick={() => (p.props.action as (() => void) | undefined)?.()}
      >
        go
      </button>
    );
  },
);

const ProbeImpl: SolidComponentImplementation = {
  name: "Probe",
  schema: z.object({}),
  render: () => <span>probe</span>,
  view: (p) => <span>{`id:${p.node.instanceId}`}</span>,
};

const RawItemImpl: SolidComponentImplementation = {
  name: "RawItem",
  schema: z.object({
    child: ComponentIdSchema.optional(),
    children: ChildListSchema.optional(),
  }),
  render: (p) => {
    const properties = p.context.componentModel.properties;
    const childId = properties.child as string | undefined;
    const childIds = properties.children as string[] | undefined;
    return (
      <div>
        {childId ? p.buildChild(childId) : null}
        <For each={Array.isArray(childIds) ? childIds : []}>{(id) => p.buildChild(id)}</For>
      </div>
    );
  },
};

const UnmarkedParentImpl = createComponentImplementation(
  { name: "UnmarkedParent", schema: z.object({ content: z.string().optional() }) },
  (p) => <div>{p.props.content ? p.buildChild(p.props.content) : null}</div>,
);

const Theme = createContext("no provider");
const PanelTheme = createContext("no panel provider");

const ThemedImpl = createComponentImplementation({ name: "Themed", schema: z.object({}) }, () => {
  const theme = useContext(Theme);
  const panelTheme = useContext(PanelTheme);
  return <span data-testid="themed">{`${theme}/${panelTheme}`}</span>;
});

const PanelImpl = createComponentImplementation(
  { name: "Panel", schema: z.object({ child: ComponentIdSchema.optional() }) },
  (p) => (
    <PanelTheme value="from panel">{p.props.child ? p.buildChild(p.props.child) : null}</PanelTheme>
  ),
);

function setup() {
  const catalog = new Catalog<SolidCatalogComponent>("https://example.org/node_solid", "1.0", [
    TextImpl,
    ColumnImpl,
    CardImpl,
    ButtonImpl,
    TextFieldImpl,
    ProbeImpl,
    RawItemImpl,
    UnmarkedParentImpl,
    ThemedImpl,
    PanelImpl,
  ]);
  return new SurfaceModel<SolidCatalogComponent>("surf_1", catalog);
}

function add(surface: SurfaceModel, id: string, type: string, props: Record<string, unknown>) {
  const catalog = surface.defaultCatalog;
  if (!catalog) throw new Error("add() needs a surface with a default catalog");
  surface.componentsModel.addComponent(new ComponentModel(id, type, props, catalog));
}

beforeEach(() => {
  mounts.clear();
});

afterEach(() => {
  cleanup();
});

describe("A2uiSurface (A2UI v1.0)", () => {
  it("renders a resolved tree end to end", () => {
    const surface = setup();
    add(surface, "root", "Column", { children: ["greeting", "card1"] });
    add(surface, "greeting", "Text", { text: "Hello" });
    add(surface, "card1", "Card", { child: "inner" });
    add(surface, "inner", "Text", { text: "Inner" });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    expect(container.textContent).toContain("Hello");
    expect(container.textContent).toContain("Inner");
  });

  it("updates only the affected DOM text node when data changes", async () => {
    const surface = setup();
    surface.dataModel.set("/username", "Alice");
    add(surface, "root", "Column", { children: ["static", "bound"] });
    add(surface, "static", "Text", { text: "Static" });
    add(surface, "bound", "Text", { text: { "@path": "/username" } });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.textContent).toContain("Alice");

    await actSolid(() => {
      surface.dataModel.set("/username", "Bob");
    });

    expect(container.textContent).toContain("Bob");
    expect(mountsOf("Text:bound@/")).toBe(1);
    expect(mountsOf("Text:static@/")).toBe(1);
    expect(mountsOf("Column:root")).toBe(1);
  });

  it("renders nothing for a missing component and upgrades it in place", async () => {
    const surface = setup();
    add(surface, "root", "Column", { children: ["late"] });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.textContent).toBe("");

    await actSolid(() => {
      add(surface, "late", "Text", { text: "Arrived" });
    });

    expect(container.textContent).toBe("Arrived");
  });

  it("renders nothing until the root arrives", async () => {
    const surface = setup();

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.innerHTML).toBe("");

    await actSolid(() => {
      add(surface, "root", "Text", { text: "Root" });
    });

    expect(container.textContent).toBe("Root");
  });

  it("renders nothing for unknown type and cyclic references and leaves reports to resolver", () => {
    const surface = setup();
    const codes: string[] = [];
    surface.onError.subscribe((e) => {
      codes.push((e as { code: string }).code);
    });
    add(surface, "root", "Column", { children: ["weird", "a"] });
    add(surface, "weird", "Bogus", {});
    add(surface, "a", "Column", { children: ["b"] });
    add(surface, "b", "Column", { children: ["a"] });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    expect(container.textContent).toBe("");
    expect(codes).toEqual(["UNKNOWN_COMPONENT_TYPE", "CYCLIC_REFERENCE"]);
  });

  it("renders template children and keeps existing items mounted on append", async () => {
    const surface = setup();
    surface.dataModel.set("/items", [{ name: "A" }, { name: "B" }]);
    add(surface, "root", "Column", { children: { componentId: "item", path: "/items" } });
    add(surface, "item", "Text", { text: { "@path": "name" } });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.textContent).toBe("AB");

    const item0Before = mountsOf("Text:item@/items/0");
    const item1Before = mountsOf("Text:item@/items/1");

    await actSolid(() => {
      surface.dataModel.set("/items", [{ name: "A" }, { name: "B" }, { name: "C" }]);
    });

    expect(container.textContent).toBe("ABC");
    expect(mountsOf("Text:item@/items/0")).toBe(item0Before);
    expect(mountsOf("Text:item@/items/1")).toBe(item1Before);
    expect(mountsOf("Text:item@/items/2")).toBe(1);
  });

  it("dispatches actions with context resolved at click time", async () => {
    const surface = setup();
    const actions: ActionPayload[] = [];
    surface.onAction.subscribe((action) => {
      actions.push(action);
    });
    surface.dataModel.set("/current_id", "stale");
    add(surface, "root", "Button", {
      action: { event: { name: "submit", context: { itemId: { "@path": "/current_id" } } } },
    });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    await actSolid(() => {
      surface.dataModel.set("/current_id", "fresh");
    });

    const button = container.querySelector<HTMLButtonElement>('[data-testid="btn-root"]')!;
    await actSolid(() => {
      button.click();
    });

    expect(actions).toHaveLength(1);
    expect(actions[0]?.name).toBe("submit");
    expect(actions[0]?.context).toEqual({ itemId: "fresh" });
  });

  it("writes scoped values through unwrapped two-way bindings", async () => {
    const surface = setup();
    surface.dataModel.set("/items", [{ value: "a" }, { value: "b" }]);
    add(surface, "root", "Column", { children: { componentId: "field", path: "/items" } });
    add(surface, "field", "TextField", { value: { "@path": "value" } });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const second = container.querySelector<HTMLInputElement>('[data-testid="input-/items/1"]')!;
    expect(second.value).toBe("b");

    await actSolid(() => {
      second.value = "edited";
      second.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(surface.dataModel.get("/items/1/value")).toBe("edited");
    expect(second.value).toBe("edited");
    expect(surface.dataModel.get("/items/0/value")).toBe("a");
  });

  it("handles omitted setters and nested optional setters as no-ops", async () => {
    const Grouped = createComponentImplementation(
      {
        name: "Grouped",
        schema: z.object({
          group: z.object({ value: CommonSchemas.DynamicString.optional() }).optional(),
        }),
      },
      (p) => (
        <input
          data-testid="nested-input"
          data-setter={typeof (p.props.group as { setValue?: unknown } | undefined)?.setValue}
          onInput={(e) =>
            (p.props.group as { setValue?: (v: string) => void } | undefined)?.setValue?.(
              e.currentTarget.value,
            )
          }
        />
      ),
    );
    const catalog = new Catalog<SolidCatalogComponent>("https://example.org/grouped", "1.0", [
      Grouped,
    ]);
    const surface = new SurfaceModel<SolidCatalogComponent>("surf_grouped", catalog);
    add(surface, "root", "Grouped", { group: {} });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const input = container.querySelector<HTMLInputElement>('[data-testid="nested-input"]')!;
    expect(input.dataset.setter).toBe("function");

    await actSolid(() => {
      input.value = "typed";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(surface.dataModel.get("/group/value")).toBeUndefined();
  });

  it("renders duplicate child references distinctly", () => {
    const surface = setup();
    add(surface, "root", "Column", { children: ["a", "a"] });
    add(surface, "a", "Probe", {});

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const hosts = [...container.querySelectorAll(tagOf(ProbeImpl))] as SolidHostElement[];
    expect(hosts.map((h) => h.node?.instanceId)).toEqual(["a", "a#2"]);
    expect(hosts.map((h) => h.textContent)).toEqual(["id:a", "id:a#2"]);
  });

  it("resolves duplicate raw ids, explicit edge tokens, and excess calls cleanly for render-only implementations", async () => {
    const surface = setup();
    const errors: Array<{ code?: string }> = [];
    surface.onError.subscribe((e) => {
      errors.push(e as { code?: string });
    });
    add(surface, "root", "RawItem", { children: ["p", "p", "b"] });
    add(surface, "p", "Probe", {});
    add(surface, "b", "Text", { text: "beta" });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const hosts = [...container.querySelectorAll(tagOf(ProbeImpl))] as SolidHostElement[];
    expect(hosts).toHaveLength(2);
    expect(hosts[0]?.node).not.toBe(hosts[1]?.node);
    expect(hosts.map((h) => h.node?.instanceId)).toEqual(["p", "p#2"]);
    expect(hosts.map((h) => h.textContent)).toEqual(["id:p", "id:p#2"]);
    expect(container.textContent).toBe("id:pid:p#2beta");
    expect(errors).toEqual([]);

    // Explicit edge token ("p#2") and excess calls beyond resolved references
    const ExcessRaw: SolidComponentImplementation = {
      name: "ExcessRaw",
      schema: z.object({ children: ChildListSchema.optional() }),
      render: (p) => (
        <div>
          <span data-testid="explicit">{p.buildChild("p#2")}</span>
          <span data-testid="first">{p.buildChild("p")}</span>
          <span data-testid="second">{p.buildChild("p")}</span>
          <span data-testid="third">{p.buildChild("p")}</span>
        </div>
      ),
    };
    const excessCatalog = new Catalog<SolidCatalogComponent>("https://example.org/excess", "1.0", [
      ExcessRaw,
      ProbeImpl,
    ]);
    const excessSurface = new SurfaceModel<SolidCatalogComponent>("surf_excess", excessCatalog);
    const excessErrors: Array<{ code?: string }> = [];
    excessSurface.onError.subscribe((e) => {
      excessErrors.push(e as { code?: string });
    });
    add(excessSurface, "root", "ExcessRaw", { children: ["p", "p"] });
    add(excessSurface, "p", "Probe", {});

    const { container: c2 } = renderSolid(() => <A2uiSurface surface={excessSurface} />);
    expect(c2.querySelector('[data-testid="explicit"]')?.textContent).toBe("id:p#2");
    expect(c2.querySelector('[data-testid="first"]')?.textContent).toBe("id:p");
    expect(c2.querySelector('[data-testid="second"]')?.textContent).toBe("id:p#2");
    expect(c2.querySelector('[data-testid="third"]')?.textContent).toBe("");
    await waitFor(() => {
      expect(excessErrors.filter((e) => e.code === "UNRESOLVED_CHILD_REFERENCE")).toHaveLength(1);
    });
  });

  it("tracks removal and re-addition of optional set*-named action properties alongside synthesized setters", async () => {
    const Actionable = createComponentImplementation(
      {
        name: "Actionable",
        schema: z.object({
          value: CommonSchemas.DynamicString.optional(),
          setThing: CommonSchemas.Action.optional(),
        }),
      },
      (p) => {
        const setValue = (p.props as { setValue: (v: string) => void }).setValue;
        return (
          <div>
            <span data-testid="value-setter">{typeof setValue}</span>
            <span data-testid="value-text">{String(p.props.value ?? "")}</span>
            <span data-testid="action-type">{typeof p.props.setThing}</span>
          </div>
        );
      },
    );
    const catalog = new Catalog<SolidCatalogComponent>("https://example.org/actionable", "1.0", [
      Actionable,
    ]);
    const surface = new SurfaceModel<SolidCatalogComponent>("surf_actionable", catalog);
    add(surface, "root", "Actionable", {
      value: "hello",
      setThing: { event: { name: "do_thing" } },
    });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const el = container.querySelector('[data-testid="action-type"]')!;
    expect(container.querySelector('[data-testid="value-setter"]')?.textContent).toBe("function");
    expect(container.querySelector('[data-testid="value-text"]')?.textContent).toBe("hello");
    expect(el.textContent).toBe("function");

    await actSolid(() => {
      surface.componentsModel.get("root")!.properties = { value: "hello" };
    });
    expect(el.textContent).toBe("undefined");

    await actSolid(() => {
      surface.componentsModel.get("root")!.properties = {
        value: "hello",
        setThing: { event: { name: "do_thing_again" } },
      };
    });
    expect(el.textContent).toBe("function");
  });

  it("reports an unmarked child reference after render settles", async () => {
    const surface = setup();
    const errors: Array<Record<string, unknown>> = [];
    surface.onError.subscribe((e) => {
      errors.push(e as Record<string, unknown>);
    });
    add(surface, "root", "UnmarkedParent", { content: "kid" });
    add(surface, "kid", "Text", { text: "never reached" });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    await waitFor(() => {
      const reported = errors.filter((e) => e.code === "UNRESOLVED_CHILD_REFERENCE");
      expect(reported).toHaveLength(1);
      expect(String(reported[0]?.message)).toContain("does not mark the referencing property");
    });
    expect(container.textContent).toBe("");
  });

  it("passes Solid context through nested A2UI components", () => {
    const surface = setup();
    add(surface, "root", "Panel", { child: "themed" });
    add(surface, "themed", "Themed", {});

    const { container } = renderSolid(() => (
      <Theme value="dark">
        <A2uiSurface surface={surface} />
      </Theme>
    ));

    expect(container.querySelector('[data-testid="themed"]')?.textContent).toBe("dark/from panel");
  });

  it("unmounts cleanly and releases all DataModel subscriptions", () => {
    const surface = setup();
    surface.dataModel.set("/username", "Alice");
    add(surface, "root", "Text", { text: { "@path": "/username" } });

    const { container, unmount } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.textContent).toBe("Alice");

    unmount();
    expect(() => surface.dataModel.set("/username", "Bob")).not.toThrow();
    const internalSubs = (surface.dataModel as unknown as { subscriptions: Set<unknown> })
      .subscriptions;
    expect(internalSubs.size).toBe(0);
  });

  it("replaces view identity when a component changes type under the same id", async () => {
    const surface = setup();
    add(surface, "root", "Text", { text: "Initially text" });

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const firstEl = container.firstElementChild;
    expect(firstEl?.tagName.toLowerCase()).toBe(tagOf(TextImpl));

    await actSolid(() => {
      surface.componentsModel.removeComponent("root");
      surface.componentsModel.addComponent(
        new ComponentModel("root", "Button", {}, surface.defaultCatalog!),
      );
    });

    const secondEl = container.firstElementChild;
    expect(secondEl?.tagName.toLowerCase()).toBe(tagOf(ButtonImpl));
    expect(secondEl).not.toBe(firstEl);
  });

  it("supports reactive metadata on node, surface, factory, and binderless components without re-running siblings", async () => {
    let basicMounts = 0;

    const BasicText = createComponentImplementation(
      { name: "Text", schema: z.object({ text: CommonSchemas.DynamicString.optional() }) },
      (p) => {
        basicMounts++;
        return <span data-testid="basic-text">{String(p.props.text ?? "")}</span>;
      },
    );

    const Column = createComponentImplementation(
      { name: "Column", schema: z.object({ children: ChildListSchema.optional() }) },
      (p) => (
        <div>
          <For each={Array.isArray(p.props.children) ? p.props.children : []}>
            {(id) => p.buildChild(typeof id === "string" ? id : id.id)}
          </For>
        </div>
      ),
    );

    const MetaProbe: SolidComponentImplementation = {
      name: "MetaProbe",
      schema: z.object({ label: CommonSchemas.DynamicString.optional() }),
      metadata: { extensions: { catalog_hint: "static-v1" } },
      render: () => null,
      view: (p) => {
        const viewState = createNodeView(p.node, p.buildChild);
        const surface = useA2uiSurface()!;
        const surfaceMeta = createSignalValue(surface.metadataSignal);
        return (
          <div data-testid="meta-probe">
            {`${(viewState.reactiveProps.label as string | undefined) ?? ""}|inst:${(viewState.metadata?.extensions?.badge as string | undefined) ?? "none"}|surf:${(surfaceMeta()?.extensions?.theme_mode as string | undefined) ?? "none"}|cat:${(p.node.impl?.metadata?.extensions?.catalog_hint as string | undefined) ?? "none"}`}
          </div>
        );
      },
    };

    const FactoryProbe = createComponentImplementation(
      {
        name: "FactoryProbe",
        schema: z.object({ label: CommonSchemas.DynamicString.optional() }),
      },
      (p) => (
        <div data-testid="factory-probe">
          {`${p.props.label ?? ""}|${(p.metadata?.extensions?.badge as string | undefined) ?? "none"}`}
        </div>
      ),
    );

    const BinderlessProbe = createBinderlessComponentImplementation(
      { name: "BinderlessProbe", schema: z.object({}) },
      (p) => (
        <div data-testid="binderless-probe">
          {`tag:${(p.context.componentModel.extensions?.tag as string | undefined) ?? "none"}`}
        </div>
      ),
    );

    const customCatalog = new Catalog<SolidCatalogComponent>(
      "https://example.org/meta_cat",
      "1.0",
      [BasicText, Column, MetaProbe, FactoryProbe, BinderlessProbe],
    );

    const processor = new MessageProcessor([customCatalog]);
    processor.processMessages([
      {
        version: "1.0",
        createSurface: {
          surfaceId: "s_meta",
          catalogId: customCatalog.id,
          metadata: { extensions: { theme_mode: "dark" } },
          components: [
            { id: "root", component: "Column", children: ["txt1", "probe1", "fp1", "bp1"] },
            { id: "txt1", component: "Text", text: "Stable Sibling" },
            {
              id: "probe1",
              component: "MetaProbe",
              label: "Probe",
              metadata: { extensions: { badge: "initial" } },
            },
            {
              id: "fp1",
              component: "FactoryProbe",
              label: "Factory",
              metadata: { extensions: { badge: "v1" } },
            },
            {
              id: "bp1",
              component: "BinderlessProbe",
              metadata: { extensions: { tag: "t1" } },
            },
          ],
        },
      },
    ]);

    const surface = processor.model.getSurface("s_meta")!;
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    expect(container.querySelector('[data-testid="meta-probe"]')?.textContent).toBe(
      "Probe|inst:initial|surf:dark|cat:static-v1",
    );
    expect(container.querySelector('[data-testid="factory-probe"]')?.textContent).toBe(
      "Factory|v1",
    );
    expect(container.querySelector('[data-testid="binderless-probe"]')?.textContent).toBe("tag:t1");

    await actSolid(() => {
      surface.componentsModel.get("probe1")!.setExtension("badge", "updated");
      surface.componentsModel.get("fp1")!.setExtension("badge", "v2");
      surface.componentsModel.get("bp1")!.setExtension("tag", "t2");
      surface.setExtension("theme_mode", "light");
    });

    expect(container.querySelector('[data-testid="meta-probe"]')?.textContent).toBe(
      "Probe|inst:updated|surf:light|cat:static-v1",
    );
    expect(container.querySelector('[data-testid="factory-probe"]')?.textContent).toBe(
      "Factory|v2",
    );
    expect(container.querySelector('[data-testid="binderless-probe"]')?.textContent).toBe("tag:t2");
    expect(basicMounts).toBe(1);
  });

  it("keeps rendering a node removed before mount commits", () => {
    const surface = setup();
    const resolver = new NodeResolver(surface, surface.defaultCatalog);
    add(surface, "root", "Text", { text: "hi" });
    const root = getValue(resolver.rootNode)!;
    surface.componentsModel.removeComponent("root");

    const impl = root.impl!;
    if (!("view" in impl) || !impl.view) {
      throw new Error("Expected Solid view implementation");
    }
    const View = impl.view;
    const { container } = renderSolid(() => <View node={root} buildChild={() => null} />);
    expect(container.textContent).toBe("hi");
    resolver.dispose();
  });

  it("re-renders A2uiSurface inside Show when surface swaps", async () => {
    const s1 = setup();
    add(s1, "root", "Text", { text: "Surface 1" });
    const s2 = setup();
    add(s2, "root", "Text", { text: "Surface 2" });

    const [active, setActive] = createSignal(s1);
    const { container } = renderSolid(() => (
      <Show when={active()}>{(s) => <A2uiSurface surface={s()} />}</Show>
    ));
    expect(container.textContent).toBe("Surface 1");

    await actSolid(() => {
      setActive(s2);
    });
    expect(container.textContent).toBe("Surface 2");
  });

  it("supports class-based SolidComponentImplementation with prototype render and view methods", () => {
    class ClassBasedCard implements SolidComponentImplementation {
      readonly name = "ClassCard";
      readonly schema = z.object({});
      private readonly prefix = "ClassPrefix";

      render() {
        return <span data-testid="class-render">{`${this.prefix}:render`}</span>;
      }
    }

    class ClassBasedViewCard implements SolidComponentImplementation {
      readonly name = "ClassViewCard";
      readonly schema = z.object({});
      private readonly prefix = "ViewPrefix";

      render() {
        return null;
      }

      view() {
        return <span data-testid="class-view">{`${this.prefix}:view`}</span>;
      }
    }

    const classCatalog = new Catalog<SolidCatalogComponent>(
      "https://example.org/class_impl",
      "1.0",
      [ColumnImpl, new ClassBasedCard(), new ClassBasedViewCard()],
    );
    const surface = new SurfaceModel<SolidCatalogComponent>("surf_class", classCatalog);
    add(surface, "root", "Column", { children: ["c1", "c2"] });
    add(surface, "c1", "ClassCard", {});
    add(surface, "c2", "ClassViewCard", {});

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    expect(container.querySelector('[data-testid="class-render"]')?.textContent).toBe(
      "ClassPrefix:render",
    );
    expect(container.querySelector('[data-testid="class-view"]')?.textContent).toBe(
      "ViewPrefix:view",
    );
  });
});
