import { For } from "solid-js";

import { A2uiNode } from "../../../renderer";
import { basicComponent, flexContainerSchema } from "../fields";

export const A2uiColumn = basicComponent("Column", flexContainerSchema, (props) => (
  <For each={props.children}>{(node) => <A2uiNode node={node} />}</For>
));
