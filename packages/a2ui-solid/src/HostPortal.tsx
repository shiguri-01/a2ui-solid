import {
  getDelegatedRoot,
  insert,
  installHostTagging,
  type JSX,
  registerDelegatedContainer,
  unregisterDelegatedContainer,
} from "@solidjs/web";
import { createEffect, createRenderEffect, createRoot, getOwner, runWithOwner } from "solid-js";

/**
 * Mounts Solid children directly into an existing DOM host element (such as
 * `<a2ui-solid-*>` or `<a2ui-solid-markdown>`) without a wrapper node, while
 * preserving Solid Context, `<Errored>` boundaries, and delegated event
 * retargeting across Web Component / Shadow DOM boundaries.
 *
 * Unlike `@solidjs/web`'s built-in `Portal`, markers are inserted before child
 * evaluation and guarded on cleanup, so a synchronous throw from a portaled
 * child cleanly propagates to an enclosing `<Errored>` boundary without a
 * `NotFoundError` during teardown.
 */
export function HostPortal(props: { mount: Element; children: JSX.Element }): JSX.Element {
  const treeMarker = document.createTextNode("");
  const startMarker = document.createTextNode("");
  const endMarker = document.createTextNode("");
  const owner = getOwner();

  createRenderEffect(
    () => props.mount,
    (mount) => {
      mount.appendChild(startMarker);
      mount.appendChild(endMarker);

      const dispose = runWithOwner(owner, () =>
        createRoot((disposeRoot) => {
          installHostTagging();
          insert(mount, () => props.children, endMarker, undefined, {
            host: () => treeMarker.parentNode,
          });
          return disposeRoot;
        }),
      );

      return () => {
        dispose();
        let current: ChildNode | null = startMarker;
        while (current) {
          const next: ChildNode | null = current.nextSibling;
          if (current.parentNode === mount) {
            mount.removeChild(current);
          }
          if (current === endMarker) break;
          current = next;
        }
      };
    },
  );

  createEffect(
    () => props.mount,
    (mount) => {
      const ownerRoot = getDelegatedRoot(treeMarker);
      if (!ownerRoot || ownerRoot.contains(mount)) return;
      registerDelegatedContainer(mount, ownerRoot);
      return () => unregisterDelegatedContainer(mount, ownerRoot);
    },
  );

  return treeMarker;
}
