import {
  type ComponentApi,
  type MessageProcessor,
  NodeResolver,
  type SurfaceModel,
} from "@a2ui/web_core";
import { setMarkdownRenderer } from "@a2ui/web_core/universal";
import type { JSX } from "@solidjs/web";
import { type Accessor, createSignal, onCleanup, Show, untrack, useContext } from "solid-js";

import { prepareCatalogs } from "./catalog/to-web-component";
import { MarkdownComponentContext, useMarkdownRenderer } from "./markdown-context";
import { registerMarkdownHostRenderer } from "./markdown-hosts";
import { HostedChildren, NodeElement, SurfaceContext } from "./node-view";
import { createSignalValue } from "./reactivity";
import type { SolidCatalogComponent } from "./types";

export interface A2uiSurfaceProps {
  surface: SurfaceModel<SolidCatalogComponent>;
}

/** Reactively tracks the active surfaces owned by a `MessageProcessor`. */
export function createA2uiSurfaces<T extends ComponentApi = SolidCatalogComponent>(
  processor: MessageProcessor<T>,
): Accessor<SurfaceModel<T>[]> {
  const readSurfaces = () => Array.from(processor.model.surfacesMap.values());
  const [surfaces, setSurfaces] = createSignal<SurfaceModel<T>[]>(readSurfaces(), {
    ownedWrite: true,
  });

  const sync = () => setSurfaces(() => readSurfaces());
  const createdSub = processor.onSurfaceCreated(sync);
  const deletedSub = processor.onSurfaceDeleted(sync);

  onCleanup(() => {
    createdSub.unsubscribe();
    deletedSub.unsubscribe();
  });

  return surfaces;
}

function SurfaceInstance(props: A2uiSurfaceProps): JSX.Element {
  const surface = untrack(() => props.surface);

  // Configure web_core's global markdown renderer synchronously during mount so
  // it is in place before any basic catalog Lit `Text` element updates.
  if (useContext(MarkdownComponentContext) !== null) {
    onCleanup(registerMarkdownHostRenderer());
  } else {
    const markdownRenderer = useMarkdownRenderer();
    if (markdownRenderer) {
      setMarkdownRenderer(markdownRenderer);
    }
  }

  prepareCatalogs(surface);
  const onCreatedSub = surface.componentsModel.onCreated.subscribe(() => {
    prepareCatalogs(surface);
  });

  const resolver = new NodeResolver(surface, surface.defaultCatalog);
  const root = createSignalValue(resolver.rootNode);

  onCleanup(() => {
    onCreatedSub.unsubscribe();
    resolver.dispose();
  });

  return (
    <Show when={root()} keyed>
      {(rootNode) => (
        <SurfaceContext value={surface}>
          <NodeElement node={rootNode} />
          <HostedChildren surface={surface} owner={null} />
        </SurfaceContext>
      )}
    </Show>
  );
}

/**
 * Renders an A2UI `SurfaceModel` using Solid 2.0's fine-grained reactive graph.
 * Owns one `NodeResolver` per mounted surface and disposes all subscriptions on unmount.
 */
export function A2uiSurface(props: A2uiSurfaceProps): JSX.Element {
  return (
    <Show when={props.surface} keyed>
      {(surface) => <SurfaceInstance surface={surface} />}
    </Show>
  );
}
