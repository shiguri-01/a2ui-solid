import { sanitizeMediaUrl } from "@a2ui/web_core";
import { createUniqueId, Show } from "solid-js";

import { Audio, Span, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, componentSchema } from "../fields";

export const A2uiAudioPlayer = basicComponent(
  "AudioPlayer",
  componentSchema({
    url: a2ui.dynamicString(),
    description: a2ui.optional(a2ui.dynamicString()),
  }),
  (props) => {
    const id = createUniqueId();
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <>
        <Audio
          ref={accessibilityTargetRef}
          controls
          src={sanitizeMediaUrl(props.url)}
          aria-labelledby={!props["@accessibility"]?.label && props.description ? id : undefined}
        />
        <Show when={props.description}>
          <Span id={id}>{props.description}</Span>
        </Show>
      </>
    );
  },
);
