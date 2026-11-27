import { A2uiExpressionError } from "@a2ui/web_core";

import { a2ui, createFunctionImplementation } from "../../../schema";

function openUrlValue(value: string) {
  if (typeof window === "undefined" || !value) return;
  let url: URL;
  try {
    url = new URL(value, window.location.href);
  } catch (error) {
    throw new A2uiExpressionError("Invalid URL", "openUrl", error);
  }
  if (!["http:", "https:", "mailto:", "tel:"].includes(url.protocol)) {
    throw new A2uiExpressionError(`Unsupported URL scheme: ${url.protocol}`, "openUrl");
  }
  window.open(url.href, "_blank", "noopener,noreferrer");
}

export const openUrlFunction = createFunctionImplementation(
  {
    name: "openUrl",
    returnType: "void",
    requiresUserActivation: true,
    allowedCallers: "rendererOnly",
    schema: a2ui.object({ url: a2ui.dynamicString() }),
  },
  ({ url }) => openUrlValue(url),
);
