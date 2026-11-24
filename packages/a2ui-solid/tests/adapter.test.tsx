import {
  Catalog,
  ComponentContext,
  ComponentModel,
  MessageProcessor,
  SurfaceModel,
} from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { CommonSchemas } from "@a2ui/web_core/v1_0";
import { createRoot, flush } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import {
  A2uiSurface,
  createA2uiSurfaces,
  createComponentImplementation,
  type SolidCatalogComponent,
} from "../src";
import { actSolid, cleanup, renderSolid } from "./utils";

const emptyCatalog = new Catalog<SolidCatalogComponent>("https://example.org/test", "1.0", [], []);

afterEach(() => {
  cleanup();
});

describe("adapter (A2UI v1.0)", () => {
  it("renders component with resolved props via standalone render", () => {
    const surface = new SurfaceModel<SolidCatalogComponent>("test_surface", emptyCatalog);
    const compModel = new ComponentModel(
      "c1",
      "TestComp",
      { text: "Hello World", child: "child1" },
      emptyCatalog,
    );
    surface.componentsModel.addComponent(compModel);
    const context = new ComponentContext(surface, "c1", "/");

    const TestApiDef = {
      name: "TestComp",
      schema: z.object({
        text: CommonSchemas.DynamicString,
        child: CommonSchemas.ComponentId,
      }),
    };

    const TestComponent = createComponentImplementation(TestApiDef, (p) => (
      <div>
        <span data-testid="text">{p.props.text}</span>
        {p.props.child && p.buildChild(p.props.child)}
      </div>
    ));

    const buildChild = vi
      .fn()
      .mockImplementation((id: string) => <div data-testid={id}>Child</div>);

    const { container } = renderSolid(() => (
      <TestComponent.render context={context} buildChild={buildChild} />
    ));

    expect(container.querySelector('[data-testid="text"]')?.textContent).toBe("Hello World");
    expect(container.querySelector('[data-testid="child1"]')?.textContent).toBe("Child");
  });

  it("reacts to data model changes with fine-grained DOM updates (body runs once)", async () => {
    const surface = new SurfaceModel<SolidCatalogComponent>("test_surface", emptyCatalog);
    const compModel = new ComponentModel(
      "c1",
      "TestComp",
      { text: { "@path": "/greeting" } },
      emptyCatalog,
    );
    surface.componentsModel.addComponent(compModel);
    surface.dataModel.set("/greeting", "Hello Reactive");

    const context = new ComponentContext(surface, "c1", "/");
    let bodyRuns = 0;

    const TestComponent = createComponentImplementation(
      {
        name: "TestComp",
        schema: z.object({ text: CommonSchemas.DynamicString }),
      },
      (p) => {
        bodyRuns++;
        return <div data-testid="msg">{p.props.text}</div>;
      },
    );

    const { container } = renderSolid(() => (
      <TestComponent.render context={context} buildChild={() => null} />
    ));

    expect(container.querySelector('[data-testid="msg"]')?.textContent).toBe("Hello Reactive");
    expect(bodyRuns).toBe(1);

    await actSolid(() => {
      surface.dataModel.set("/greeting", "Updated Greeting");
    });

    expect(container.querySelector('[data-testid="msg"]')?.textContent).toBe("Updated Greeting");
    expect(bodyRuns).toBe(1);
  });

  it("cleans up GenericBinder listeners on unmount", () => {
    const surface = new SurfaceModel<SolidCatalogComponent>("test_surface", emptyCatalog);
    const compModel = new ComponentModel(
      "c1",
      "TestComp",
      { text: { "@path": "/greeting" } },
      emptyCatalog,
    );
    surface.componentsModel.addComponent(compModel);

    const context = new ComponentContext(surface, "c1", "/");
    const unsubscribeSpy = vi.fn();
    const spyAddListener = vi.spyOn(context.dataContext, "subscribeDynamicValue").mockReturnValue({
      value: "initial",
      unsubscribe: unsubscribeSpy,
    });

    const TestComponent = createComponentImplementation(
      {
        name: "TestComp",
        schema: z.object({ text: CommonSchemas.DynamicString }),
      },
      (p) => <div>{p.props.text}</div>,
    );

    const { unmount } = renderSolid(() => (
      <TestComponent.render context={context} buildChild={() => null} />
    ));

    expect(spyAddListener).toHaveBeenCalled();
    unmount();
    expect(unsubscribeSpy).toHaveBeenCalled();
  });

  it("preserves progressive rendering without remounting the parent", async () => {
    const ParentApiDef = {
      name: "TestParent",
      schema: z.object({ child: CommonSchemas.ComponentId }),
    };
    const ChildApiDef = {
      name: "TestChild",
      schema: z.object({ text: CommonSchemas.DynamicString }),
    };

    let parentMountCount = 0;

    const TestParent = createComponentImplementation(ParentApiDef, (p) => {
      parentMountCount++;
      return <div data-testid="parent">{p.props.child && p.buildChild(p.props.child)}</div>;
    });

    const TestChild = createComponentImplementation(ChildApiDef, (p) => (
      <span data-testid="resolved">{p.props.text}</span>
    ));

    const testCatalog = new Catalog<SolidCatalogComponent>(
      "https://example.org/test_progressive",
      "1.0",
      [TestParent, TestChild],
      [],
    );
    const surface = new SurfaceModel<SolidCatalogComponent>("test_surface", testCatalog);
    surface.componentsModel.addComponent(
      new ComponentModel("root", "TestParent", { child: "child1" }, testCatalog),
    );

    const { container } = renderSolid(() => <A2uiSurface surface={surface} />);
    const parentElBefore = container.querySelector('[data-testid="parent"]');
    expect(parentElBefore?.textContent).toBe("");
    expect(parentMountCount).toBe(1);

    await actSolid(() => {
      surface.componentsModel.addComponent(
        new ComponentModel("child1", "TestChild", { text: "Loaded Data" }, testCatalog),
      );
    });

    expect(container.querySelector('[data-testid="resolved"]')?.textContent).toBe("Loaded Data");
    expect(container.querySelector('[data-testid="parent"]')).toBe(parentElBefore);
    expect(parentMountCount).toBe(1);
  });

  it("tracks created and deleted surfaces via createA2uiSurfaces", () => {
    const processor = new MessageProcessor([basicCatalog]);

    createRoot((dispose) => {
      const surfaces = createA2uiSurfaces(processor);
      expect(surfaces()).toHaveLength(0);

      processor.processMessages([
        {
          version: "1.0",
          createSurface: { surfaceId: "s1", catalogId: basicCatalog.id },
        },
      ]);
      flush();
      expect(surfaces().map((s) => s.id)).toEqual(["s1"]);

      processor.processMessages([
        {
          version: "1.0",
          deleteSurface: { surfaceId: "s1" },
        },
      ]);
      flush();
      expect(surfaces()).toHaveLength(0);

      dispose();
    });
  });
});
