import { TabsApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import { A2uiNode, useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiChildRef,
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiTabs: SolidComponentImplementation<
  ResolveSolidProps<{
    tabs: Array<{ title: A2uiDynamicString; child: A2uiChildRef }>;
  }>
> = createComponentImplementation(TabsApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  const [selected, setSelected] = createSignal(0);
  const id = createUniqueId();
  const panelId = `${id}-panel`;
  const tabs = () => props.tabs ?? [];
  const active = createMemo(() => Math.max(0, Math.min(selected(), tabs().length - 1)));

  return (
    <>
      <div ref={accessibilityTargetRef} role="tablist">
        <For each={tabs()} keyed={false}>
          {(tab, index) => (
            <button
              type="button"
              role="tab"
              id={`${id}-${index}`}
              aria-selected={String(index === active()) as "true" | "false"}
              aria-controls={panelId}
              tabindex={index === active() ? 0 : -1}
              onClick={() => setSelected(index)}
              onKeyDown={(event) => {
                const length = tabs().length;
                if (!length) return;
                const next =
                  event.key === "ArrowRight"
                    ? (index + 1) % length
                    : event.key === "ArrowLeft"
                      ? (index + length - 1) % length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? length - 1
                          : undefined;
                if (next === undefined) return;
                event.preventDefault();
                setSelected(next);
                const tablist = event.currentTarget.parentElement;
                tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
              }}
            >
              {tab().title}
            </button>
          )}
        </For>
      </div>
      <Show when={tabs().length > 0}>
        <div role="tabpanel" id={panelId} aria-labelledby={`${id}-${active()}`} tabindex={0}>
          <A2uiNode node={tabs()[active()]?.child} />
        </div>
      </Show>
    </>
  );
});
