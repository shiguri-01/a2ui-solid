import type { OutboundActionMessage, ProcessableMessage } from "@a2ui/web_core";
import { BASIC_CATALOG_ID } from "a2ui-solid";

export const surfaceId = "display-name";
const saveAction = "saveDisplayName";
const draftName = { "@path": "/draftName" };
const nameCheck = {
  condition: { "@call": "regex", args: { value: draftName, pattern: "\\S" } },
  message: "Enter a display name.",
};

export const initialMessages = {
  createSurface: {
    version: "1.0",
    createSurface: { surfaceId, catalogId: BASIC_CATALOG_ID },
  },
  updateDataModel: {
    version: "1.0",
    updateDataModel: {
      surfaceId,
      value: { currentName: "Guest", draftName: "Guest" },
    },
  },
  updateComponents: {
    version: "1.0",
    updateComponents: {
      surfaceId,
      components: [
        {
          id: "root",
          component: "Column",
          children: ["current_name", "name_input", "save"],
        },
        {
          id: "name_input",
          component: "TextField",
          label: "New display name",
          value: draftName,
          "@checks": [nameCheck],
        },
        {
          id: "save",
          component: "Button",
          child: "save_label",
          variant: "primary",
          "@checks": [nameCheck],
          action: { event: { name: saveAction, context: { name: draftName } } },
        },
        { id: "save_label", component: "Text", text: "Save" },
        {
          id: "current_name",
          component: "Text",
          text: {
            "@call": "formatString",
            args: { value: "Current display name: ${/currentName}" },
          },
          "@accessibility": { live: "polite" },
        },
      ],
    },
  },
} satisfies Record<string, ProcessableMessage>;

// This local handler stands in for an agent receiving and replying to the action.
export function respondToSave(message: OutboundActionMessage) {
  const action = message.action;
  if (action.surfaceId !== surfaceId || action.name !== saveAction) return;

  const name: unknown = action.context?.name;
  if (typeof name !== "string" || !name.trim()) return;

  return {
    version: "1.0",
    updateDataModel: {
      surfaceId,
      path: "/currentName",
      value: name.trim(),
    },
  } satisfies ProcessableMessage;
}
