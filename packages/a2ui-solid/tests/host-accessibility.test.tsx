import { Catalog, ComponentModel, SurfaceModel } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { CommonSchemas } from "@a2ui/web_core/v1_0";
import { Show } from "solid-js";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  A2uiSurface,
  createBinderlessComponentImplementation,
  createComponentImplementation,
  type SolidCatalogComponent,
} from "../src";
import { actSolid, cleanup, renderSolid, waitFor } from "./utils";

const Card = createComponentImplementation(
  { name: "Card", schema: z.object({ title: CommonSchemas.DynamicString.optional() }) },
  (p) => <div data-testid="card">{String(p.props.title ?? "")}</div>,
);

const Field = createComponentImplementation(
  { name: "Field", schema: z.object({ showInput: z.boolean().optional() }) },
  (p) => (
    <div data-testid="field">
      <Show when={p.props.showInput !== false}>
        <input data-testid="input" ref={p.accessibilityRef} />
      </Show>
    </div>
  ),
);

const RawButton = createBinderlessComponentImplementation(
  { name: "RawButton", schema: z.object({}) },
  (p) => (
    <button data-testid="button" ref={p.accessibilityRef}>
      Go
    </button>
  ),
);

const CheckedField = createComponentImplementation(
  {
    name: "CheckedField",
    schema: z.object({
      value: CommonSchemas.DynamicString.optional(),
      "@checks": CommonSchemas.Checkable.shape["@checks"],
    }),
  },
  (p) => (
    <div>
      <input data-testid="input" ref={p.accessibilityRef} />
      <Show when={p.props.validationErrors?.length}>
        <div data-testid="errors" ref={p.validationErrorsRef}>
          {p.props.validationErrors?.join(" ")}
        </div>
      </Show>
    </div>
  ),
);

const Column = basicCatalog.components.get("Column")!;

const catalog = new Catalog<SolidCatalogComponent>("https://example.org/a11y", "1.0", [
  Card,
  Field,
  CheckedField,
  RawButton,
  Column,
]);

function surfaceWith(id: string, ...components: ComponentModel[]) {
  const surface = new SurfaceModel<SolidCatalogComponent>(id, catalog);
  for (const component of components) {
    surface.componentsModel.addComponent(component);
  }
  return surface;
}

function host(container: HTMLElement, tagName: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(tagName);
  if (!element) {
    throw new Error(`no ${tagName}`);
  }
  return element;
}

afterEach(() => {
  cleanup();
});

describe("Solid host accessibility (A2UI v1.0)", () => {
  it("labels the host as a group when the component passes no accessibilityRef", () => {
    const surface = surfaceWith(
      "group",
      new ComponentModel(
        "root",
        "Card",
        {
          title: "Deal",
          "@accessibility": { label: "Featured Deal", description: "Ends today", live: "polite" },
        },
        catalog,
      ),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    const card = host(container, "a2ui-solid-card");
    expect(card.getAttribute("role")).toBe("group");
    expect(card.getAttribute("aria-label")).toBe("Featured Deal");
    expect(card.getAttribute("aria-description")).toBe("Ends today");
    expect(card.getAttribute("aria-live")).toBe("polite");
  });

  it("labels a host under a Lit parent", async () => {
    const surface = surfaceWith(
      "under_lit",
      new ComponentModel("root", "Column", { children: ["card"] }, catalog),
      new ComponentModel("card", "Card", { "@accessibility": { label: "Featured Deal" } }, catalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    await waitFor(() => {
      const card = host(container, "a2ui-basic-column a2ui-solid-card");
      expect(card.getAttribute("role")).toBe("group");
      expect(card.getAttribute("aria-label")).toBe("Featured Deal");
    });
  });

  it("hides a host and makes it inert", () => {
    const surface = surfaceWith(
      "hidden",
      new ComponentModel("root", "Card", { "@accessibility": { hidden: true } }, catalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    const card = host(container, "a2ui-solid-card");
    expect(card.getAttribute("aria-hidden")).toBe("true");
    expect(card.inert).toBe(true);
    expect(card.hasAttribute("role")).toBe(false);
  });

  it("puts label and description on the accessibilityRef element", () => {
    const surface = surfaceWith(
      "target",
      new ComponentModel(
        "root",
        "Field",
        { "@accessibility": { label: "Email", description: "Work address", live: "polite" } },
        catalog,
      ),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    const input = container.querySelector('[data-testid="input"]')!;
    expect(input.getAttribute("aria-label")).toBe("Email");
    expect(input.getAttribute("aria-description")).toBe("Work address");

    const field = host(container, "a2ui-solid-field");
    expect(field.hasAttribute("role")).toBe(false);
    expect(field.hasAttribute("aria-label")).toBe(false);
    expect(field.getAttribute("aria-live")).toBe("polite");
  });

  it("puts the label on the accessibilityRef element of a binderless component", () => {
    const surface = surfaceWith(
      "binderless",
      new ComponentModel(
        "root",
        "RawButton",
        { "@accessibility": { label: "Submit form" } },
        catalog,
      ),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);

    expect(container.querySelector('[data-testid="button"]')?.getAttribute("aria-label")).toBe(
      "Submit form",
    );
    expect(host(container, "a2ui-solid-rawbutton").hasAttribute("aria-label")).toBe(false);
  });

  it("moves the label back to the host when the accessibilityRef element unmounts", async () => {
    const surface = surfaceWith(
      "unmount_target",
      new ComponentModel("root", "Field", { "@accessibility": { label: "Email" } }, catalog),
    );
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const input = container.querySelector('[data-testid="input"]')!;
    expect(input.getAttribute("aria-label")).toBe("Email");

    await actSolid(() => {
      surface.componentsModel.get("root")!.properties = {
        showInput: false,
        "@accessibility": { label: "Email" },
      };
    });

    await waitFor(() => {
      expect(container.querySelector('[data-testid="input"]')).toBeNull();
      expect(input.hasAttribute("aria-label")).toBe(false);
      const field = host(container, "a2ui-solid-field");
      expect(field.getAttribute("role")).toBe("group");
      expect(field.getAttribute("aria-label")).toBe("Email");
    });
  });

  it("follows a label bound to the data model", async () => {
    const surface = surfaceWith(
      "bound",
      new ComponentModel(
        "root",
        "Card",
        { "@accessibility": { label: { "@path": "/label" } } },
        catalog,
      ),
    );
    surface.dataModel.set("/label", "Before");
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const card = host(container, "a2ui-solid-card");
    expect(card.getAttribute("aria-label")).toBe("Before");

    await actSolid(() => {
      surface.dataModel.set("/label", "After");
    });

    expect(card.getAttribute("aria-label")).toBe("After");
  });

  it("marks accessibilityRef invalid and wires aria-describedby to validationErrorsRef", async () => {
    const surface = surfaceWith(
      "invalid",
      new ComponentModel(
        "root",
        "CheckedField",
        { "@checks": [{ condition: { "@path": "/ok" }, message: "Fix this" }] },
        catalog,
      ),
    );
    surface.dataModel.set("/ok", false);

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const input = container.querySelector('[data-testid="input"]')!;
    const errors = container.querySelector('[data-testid="errors"]')!;

    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(errors.id).not.toBe("");
    expect(input.getAttribute("aria-describedby")).toBe(errors.id);

    await actSolid(() => {
      surface.dataModel.set("/ok", true);
    });

    await waitFor(() => {
      expect(container.querySelector('[data-testid="errors"]')).toBeNull();
      expect(input.hasAttribute("aria-invalid")).toBe(false);
      expect(input.hasAttribute("aria-describedby")).toBe(false);
    });
  });

  it("passes accessibilityRef and validationErrorsRef to hand-written render-only implementations", () => {
    const HandRenderOnly = {
      name: "HandRenderOnly",
      schema: z.object({
        "@checks": CommonSchemas.Checkable.shape["@checks"],
      }),
      render: (p: {
        accessibilityRef?: (el: Element | null) => void;
        validationErrorsRef?: (el: Element | null) => void;
      }) => (
        <div>
          <input data-testid="hand-input" ref={p.accessibilityRef} />
          <div data-testid="hand-errors" ref={p.validationErrorsRef}>
            Invalid
          </div>
        </div>
      ),
    };
    const handCatalog = new Catalog<SolidCatalogComponent>("https://example.org/hand_a11y", "1.0", [
      HandRenderOnly,
    ]);
    const surface = new SurfaceModel<SolidCatalogComponent>("surf_hand_a11y", handCatalog);
    surface.dataModel.set("/ok", false);
    surface.componentsModel.addComponent(
      new ComponentModel(
        "root",
        "HandRenderOnly",
        {
          "@accessibility": { label: "Hand Input" },
          "@checks": [{ condition: { "@path": "/ok" }, message: "Invalid" }],
        },
        handCatalog,
      ),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const input = container.querySelector('[data-testid="hand-input"]')!;
    const errors = container.querySelector('[data-testid="hand-errors"]')!;
    expect(input.getAttribute("aria-label")).toBe("Hand Input");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(errors.id).not.toBe("");
    expect(input.getAttribute("aria-describedby")).toBe(errors.id);
    expect(host(container, "a2ui-solid-handrenderonly").hasAttribute("aria-label")).toBe(false);
  });

  it("clears accessibilityRef and restores host fallback when the target moves outside its host", async () => {
    const surface = surfaceWith(
      "moved_target",
      new ComponentModel("root", "Field", { "@accessibility": { label: "Moved Label" } }, catalog),
    );
    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const input = container.querySelector<HTMLInputElement>('[data-testid="input"]')!;
    expect(input.getAttribute("aria-label")).toBe("Moved Label");

    // Moving the element elsewhere in the document keeps `isConnected === true`
    // while leaving the host's composed subtree.
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    try {
      outside.appendChild(input);
      await waitFor(() => {
        expect(input.hasAttribute("aria-label")).toBe(false);
        const field = host(container, "a2ui-solid-field");
        expect(field.getAttribute("role")).toBe("group");
        expect(field.getAttribute("aria-label")).toBe("Moved Label");
      });
    } finally {
      outside.remove();
    }
  });

  it("clears accessibilityRef and restores host fallback when a target inside a nested shadow root is removed", async () => {
    let shadowInput: HTMLInputElement | null = null;
    const ShadowField = createComponentImplementation(
      { name: "ShadowField", schema: z.object({}) },
      (p) => (
        <div
          ref={(wrapper) => {
            const shadow = wrapper.attachShadow({ mode: "open" });
            shadowInput = document.createElement("input");
            shadow.appendChild(shadowInput);
            p.accessibilityRef?.(shadowInput);
          }}
        />
      ),
    );
    const shadowCatalog = new Catalog<SolidCatalogComponent>(
      "https://example.org/shadow_a11y",
      "1.0",
      [ShadowField],
    );
    const shadowSurface = new SurfaceModel<SolidCatalogComponent>("surf_shadow", shadowCatalog);
    shadowSurface.componentsModel.addComponent(
      new ComponentModel(
        "root",
        "ShadowField",
        { "@accessibility": { label: "Shadow Label" } },
        shadowCatalog,
      ),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={shadowSurface} />);
    expect(shadowInput!.getAttribute("aria-label")).toBe("Shadow Label");

    shadowInput!.remove();
    await waitFor(() => {
      expect(shadowInput!.hasAttribute("aria-label")).toBe(false);
      const shadowHost = host(container, "a2ui-solid-shadowfield");
      expect(shadowHost.getAttribute("role")).toBe("group");
      expect(shadowHost.getAttribute("aria-label")).toBe("Shadow Label");
    });
  });
});
