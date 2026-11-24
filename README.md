# a2ui-solid

Solid 2.0 renderer for [A2UI v1.0 (Agent-to-User Interface)](https://github.com/a2ui-project/a2ui) built on `@a2ui/web_core`.

## Workspace Structure

- [`packages/a2ui-solid`](packages/a2ui-solid) — The `a2ui-solid` Solid 2.0 renderer library
- [`examples/playground`](examples/playground) — Standalone interactive demo app using `a2ui-solid`

## Features

- **A2UI v1.0 Native**: Powered by `@a2ui/web_core`'s `MessageProcessor`, `NodeResolver`, and `@a2ui/web_core/catalogs/basic/v1`.
- **Fine-Grained Solid 2.0 Reactivity**: Custom components execute once on mount; dynamic prop reads (`p.props.*`) and `buildChild` slots update only the affected DOM bindings without re-running component bodies.
- **Universal Web Component Interop**: Mix Solid 2.0 components freely with `@a2ui/web_core`'s Basic Catalog Web Components (`Column`, `Row`, `List`, `Card`, `Text`, `Button`, `TextField`, `Slider`, etc.). Solid Context, `<Errored>` boundaries, and delegated events flow seamlessly through Web Component hosts (`<a2ui-solid-*>`).
- **Accessibility & Validation Plumbing**: Host elements automatically apply `@accessibility` ARIA attributes (`aria-label`, `aria-description`, `aria-live`, `aria-hidden`, `inert`) and forward them along with `aria-invalid` / `aria-describedby` to `accessibilityRef` and `validationErrorsRef`.
- **Markdown Support**: Supports both HTML-returning renderers (`MarkdownContext`, e.g. `@a2ui/markdown-it`) and Solid components (`MarkdownComponentContext`) portaled inside Basic Catalog `Text`.
- **SSR / DOM-less Import Safe**: Importing `a2ui-solid` does not touch browser globals.

## Quick Start

```tsx
import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { A2uiSurface, createA2uiSurfaces } from "a2ui-solid";
import { For } from "solid-js";

export default function App() {
  const processor = new MessageProcessor([basicCatalog]);
  const surfaces = createA2uiSurfaces(processor);

  processor.processMessages([
    {
      version: "1.0",
      createSurface: {
        surfaceId: "main_surface",
        catalogId: basicCatalog.id,
        dataModel: { title: "Hello from A2UI v1.0 + Solid 2.0!" },
        components: [
          { id: "root", component: "Column", children: ["greeting"] },
          { id: "greeting", component: "Text", text: { "@path": "/title" } },
        ],
      },
    },
  ]);

  return <For each={surfaces()}>{(surface) => <A2uiSurface surface={surface} />}</For>;
}
```

## Custom Solid 2.0 Components

```tsx
import { CommonSchemas } from "@a2ui/web_core/v1_0";
import { createComponentImplementation } from "a2ui-solid";
import { Show } from "solid-js";
import { z } from "zod";

export const ProfileCard = createComponentImplementation(
  {
    name: "ProfileCard",
    schema: z.object({
      name: CommonSchemas.DynamicString,
      onEdit: CommonSchemas.Action.optional(),
      "@checks": CommonSchemas.Checkable.shape["@checks"],
    }),
  },
  (p) => (
    <div>
      <input
        ref={p.accessibilityRef}
        value={p.props.name ?? ""}
        onInput={(e) => p.props.setName(e.currentTarget.value)}
      />
      <Show when={p.props.validationErrors?.length}>
        <div ref={p.validationErrorsRef}>{p.props.validationErrors?.join(" ")}</div>
      </Show>
      <button onClick={() => p.props.onEdit?.()}>Edit</button>
    </div>
  ),
);
```

## Development Commands

This workspace uses [Vite+](https://viteplus.dev/) (`vp`):

```bash
vp install                           # Install workspace dependencies
vp run dev                           # Run the playground app (http://localhost:3000)
vp run test                          # Run library + playground test suites
vp run build                         # Pack a2ui-solid and build the playground app
vp check                             # Format, lint, and type-check the whole workspace
```
