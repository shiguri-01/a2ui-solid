import { sanitizeMediaUrl } from "@a2ui/web_core";
import { AudioPlayerApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createUniqueId, Show } from "solid-js";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiAudioPlayer: SolidComponentImplementation<
  ResolveSolidProps<{
    url: A2uiDynamicString;
    description?: A2uiDynamicString;
  }>
> = createComponentImplementation(AudioPlayerApi, (props) => {
  const id = createUniqueId();
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <>
      <audio
        ref={accessibilityTargetRef}
        controls
        src={sanitizeMediaUrl(props.url)}
        aria-labelledby={!props["@accessibility"]?.label && props.description ? id : undefined}
      />
      <Show when={props.description}>
        <span id={id}>{props.description}</span>
      </Show>
    </>
  );
});
