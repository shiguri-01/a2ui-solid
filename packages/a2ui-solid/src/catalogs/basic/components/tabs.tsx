import { createEffect, createMemo, createSignal, createUniqueId, For } from "solid-js";

import { A2uiNode, Button, Div, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { arrayOf, basicComponent, componentSchema } from "../fields";

export const A2uiTabs = basicComponent(
  "Tabs",
  componentSchema({
    tabs: arrayOf(a2ui.object({ title: a2ui.dynamicString(), child: a2ui.child() }), 1),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    const [selected, setSelected] = createSignal(0);
    const id = createUniqueId();
    const panelId = id + "-panel";
    const active = createMemo(() => Math.max(0, Math.min(selected(), props.tabs.length - 1)));

    createEffect(active, (index) => {
      setSelected(index);
    });

    return (
      <>
        <Div ref={accessibilityTargetRef} role="tablist">
          <For each={props.tabs} keyed={false}>
            {(tab, index) => (
              <Button
                type="button"
                role="tab"
                id={id + "-" + index}
                aria-selected={String(index === active()) as "true" | "false"}
                aria-controls={panelId}
                tabindex={index === active() ? 0 : -1}
                onClick={() => setSelected(index)}
                onKeyDown={(event) => {
                  const length = props.tabs.length;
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
                  event.currentTarget.ownerDocument.getElementById(id + "-" + next)?.focus();
                }}
              >
                {tab().title}
              </Button>
            )}
          </For>
        </Div>
        <Div role="tabpanel" id={panelId} aria-labelledby={id + "-" + active()} tabindex={0}>
          <A2uiNode node={props.tabs[active()]?.child} />
        </Div>
      </>
    );
  },
);
