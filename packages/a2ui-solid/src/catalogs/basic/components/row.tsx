import { RowApi } from "@a2ui/web_core/catalogs/basic/v1";
import { For } from "solid-js";

import { A2uiNode, flexAlignment, withHostStyle } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiChildListRef,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiRow: SolidComponentImplementation<
  ResolveSolidProps<{
    children: A2uiChildListRef;
    justify?:
      | "start"
      | "center"
      | "end"
      | "spaceBetween"
      | "spaceAround"
      | "spaceEvenly"
      | "stretch";
    align?: "start" | "center" | "end" | "stretch";
  }>
> = withHostStyle(
  createComponentImplementation(RowApi, (props) => (
    <For each={props.children}>{(node) => <A2uiNode node={node} />}</For>
  )),
  (values) => ({
    display: "flex",
    "flex-direction": "row",
    "justify-content": flexAlignment(values.justify),
    "align-items": flexAlignment(values.align),
  }),
);
