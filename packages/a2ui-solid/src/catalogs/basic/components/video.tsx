import { sanitizeMediaUrl } from "@a2ui/web_core";

import { useA2uiNode, Video } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, componentSchema } from "../fields";

export const A2uiVideo = basicComponent(
  "Video",
  componentSchema({
    url: a2ui.dynamicString(),
    posterUrl: a2ui.optional(a2ui.dynamicString()),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <Video
        ref={accessibilityTargetRef}
        controls
        src={sanitizeMediaUrl(props.url)}
        poster={sanitizeMediaUrl(props.posterUrl)}
      />
    );
  },
);
