import { sanitizeMediaUrl } from "@a2ui/web_core";
import { VideoApi } from "@a2ui/web_core/catalogs/basic/v1";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiVideo: SolidComponentImplementation<
  ResolveSolidProps<{
    url: A2uiDynamicString;
    posterUrl?: A2uiDynamicString;
  }>
> = createComponentImplementation(VideoApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <video
      ref={accessibilityTargetRef}
      controls
      src={sanitizeMediaUrl(props.url)}
      poster={sanitizeMediaUrl(props.posterUrl)}
    />
  );
});
