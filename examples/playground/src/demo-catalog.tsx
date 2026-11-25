import { Catalog, createFunctionImplementation } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { CommonSchemas } from "@a2ui/web_core/v1_0";
import {
  createBinderlessComponentImplementation,
  createComponentImplementation,
  type SolidCatalogComponent,
} from "a2ui-solid";
import { createSignal, onCleanup, untrack } from "solid-js";
import { z } from "zod";

export const DEMO_CATALOG_ID = "https://a2ui-solid.dev/catalogs/demo/v1.json";
export const DEMO_SURFACE_ID = "demo_surface";

const MetricCard = createComponentImplementation(
  {
    name: "MetricCard",
    schema: z.object({
      title: CommonSchemas.DynamicString,
      value: CommonSchemas.DynamicString,
      accent: CommonSchemas.DynamicString.optional(),
    }),
  },
  (p) => (
    <div
      class="demo-metric-card"
      style={p.props.accent ? { "--metric-accent": p.props.accent } : undefined}
    >
      <span class="demo-metric-title">{p.props.title}</span>
      <strong class="demo-metric-value">{p.props.value}</strong>
    </div>
  ),
);

const StatusPill = createBinderlessComponentImplementation(
  {
    name: "StatusPill",
    schema: z.object({
      label: z.string(),
      tone: z.enum(["ok", "warn", "info"]).optional(),
    }),
  },
  (p) => {
    const model = untrack(() => p.context.componentModel);
    const readProps = () => ({
      label: String(model.properties.label ?? ""),
      tone: String(model.properties.tone ?? "info"),
    });
    const [pill, setPill] = createSignal(readProps(), { ownedWrite: true });
    const sub = model.onUpdated.subscribe(() => {
      setPill(readProps());
    });
    onCleanup(() => sub.unsubscribe());

    return (
      <span
        ref={p.accessibilityRef}
        class={[
          "demo-status-pill",
          {
            "demo-status-pill--ok": pill().tone === "ok",
            "demo-status-pill--warn": pill().tone === "warn",
            "demo-status-pill--info": pill().tone === "info",
          },
        ]}
      >
        {pill().label}
      </span>
    );
  },
);

const incrementCounter = createFunctionImplementation(
  {
    name: "incrementCounter",
    returnType: "void",
    schema: z.object({
      path: z.string(),
      step: z.number().optional(),
    }),
  },
  (args, context) => {
    const current = Number(context.dataModel.get(args.path) ?? 0);
    context.dataModel.set(args.path, current + (args.step ?? 1));
  },
);

/** Builds the playground catalog mixing A2UI v1.0 Basic Catalog with custom Solid 2.0 components. */
export function createDemoCatalog(): Catalog<SolidCatalogComponent> {
  return new Catalog<SolidCatalogComponent>(
    DEMO_CATALOG_ID,
    "1.0",
    [...basicCatalog.components.values(), MetricCard, StatusPill],
    [...basicCatalog.functions.values(), incrementCounter],
  );
}
