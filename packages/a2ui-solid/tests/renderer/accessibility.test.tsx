import { Catalog, STRICT_VALIDATION } from "@a2ui/web_core";
import { toStandardJsonSchema } from "@valibot/to-json-schema";
import { createSignal, flush, Show } from "solid-js";
import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";

import { a2ui, BASIC_CATALOG_ID, createComponentImplementation, useA2uiNode } from "../../src";
import { mountA2uiSurface } from "../helpers";

describe("A2UI v1.0 Accessibility & ARIA Conformance", () => {
  describe("Host-level @accessibility.live and @accessibility.hidden (with inert focus blocking)", () => {
    it("reactively updates aria-live, aria-hidden, and inert (including null -> false coercion)", () => {
      const { byA2uiId, container, send } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: {
                isHidden: true,
                statusLabel: "Initial Status",
              },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["live_banner", "hidden_row"],
                },
                {
                  id: "live_banner",
                  component: "Text",
                  text: "System Ready",
                  "@accessibility": {
                    label: { "@path": "/statusLabel" },
                    description: "Live status feed",
                    live: "polite",
                  },
                },
                {
                  id: "hidden_row",
                  component: "Row",
                  children: ["nested_btn"],
                  "@accessibility": {
                    hidden: { "@path": "/isHidden" },
                  },
                },
                {
                  id: "nested_btn",
                  component: "Button",
                  child: "nested_btn_txt",
                  action: { event: { name: "noop" } },
                },
                {
                  id: "nested_btn_txt",
                  component: "Text",
                  text: "Focusable Action",
                },
              ],
            },
          },
        ],
      });

      const liveHost = byA2uiId("live_banner")!;
      expect(liveHost.getAttribute("aria-live")).toBe("polite");
      // Inner semantic target carries role='note', aria-label, aria-description without duplicating aria-label on outer host
      const noteEl =
        liveHost.getAttribute("role") === "note"
          ? liveHost
          : liveHost.querySelector<HTMLElement>("[role='note']")!;
      expect(noteEl).not.toBeNull();
      expect(noteEl.getAttribute("aria-label")).toBe("Initial Status");
      expect(noteEl.getAttribute("aria-description")).toBe("Live status feed");
      if (noteEl !== liveHost) {
        expect(liveHost.hasAttribute("aria-label")).toBe(false);
      }

      // aria-hidden-focus invariant: focusable button inside aria-hidden='true' subtree MUST have an [inert] ancestor
      const hiddenRow = byA2uiId("hidden_row")!;
      expect(hiddenRow.getAttribute("aria-hidden")).toBe("true");
      expect(hiddenRow.hasAttribute("inert")).toBe(true);

      const nestedBtn = container.querySelector("button")!;
      expect(nestedBtn.closest("[inert]")).toBe(hiddenRow);

      // Update dynamic label and flip hidden -> false
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/statusLabel",
            value: "Updated Status",
          },
        },
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/isHidden",
            value: false,
          },
        },
      ]);

      expect(noteEl.getAttribute("aria-label")).toBe("Updated Status");
      expect(hiddenRow.getAttribute("aria-hidden")).toBe("false");
      expect(hiddenRow.hasAttribute("inert")).toBe(false);

      // Setting DynamicBoolean path to null coerces to false per A2UI v1.0 spec
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/isHidden",
            value: null,
          },
        },
      ]);
      expect(hiddenRow.getAttribute("aria-hidden")).toBe("false");
      expect(hiddenRow.hasAttribute("inert")).toBe(false);
    });
  });

  describe("Custom component accessibility contracts (group fallback vs accessibilityTargetRef)", () => {
    it("places the accessible name and description on the current target or the host fallback", () => {
      const [showTarget, setShowTarget] = createSignal(true);
      const PlainWidget = createComponentImplementation(
        {
          name: "PlainWidget",
          schema: toStandardJsonSchema(v.strictObject({ text: v.string() })),
        },
        (props) => {
          const { accessibilityTargetRef } = useA2uiNode();
          return (
            <Show when={showTarget()} fallback={<span>{props.text}</span>}>
              <button ref={accessibilityTargetRef()}>{props.text}</button>
            </Show>
          );
        },
      );

      const catalog = new Catalog("https://example.com/catalogs/a11y-custom/v1.json", "1.0", [
        PlainWidget,
      ]);

      const { byA2uiId, send } = mountA2uiSurface({
        catalogs: [catalog],
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              components: [
                {
                  id: "root",
                  component: "PlainWidget",
                  text: "Summary",
                  "@accessibility": {
                    label: "Summary Group",
                    description: "Detailed summary group",
                  },
                },
              ],
            },
          },
        ],
      });

      const host = byA2uiId("root")!;
      expect(host.querySelector("button")?.getAttribute("aria-label")).toBe("Summary Group");
      expect(host.hasAttribute("aria-label")).toBe(false);

      setShowTarget(false);
      flush();
      expect(host.querySelector("button")).toBeNull();
      expect(host.getAttribute("role")).toBe("group");
      expect(host.getAttribute("aria-label")).toBe("Summary Group");
      expect(host.getAttribute("aria-description")).toBe("Detailed summary group");

      // Removing @accessibility removes synthesized role='group' and aria-*
      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [
              {
                id: "root",
                component: "PlainWidget",
                text: "Summary",
              },
            ],
          },
        },
      ]);
      expect(host.hasAttribute("role")).toBe(false);
      expect(host.hasAttribute("aria-label")).toBe(false);
      expect(host.hasAttribute("aria-description")).toBe(false);
    });

    it("forwards aria-label, aria-description, aria-invalid, and aria-describedby to accessibilityTargetRef while preserving component's own aria-describedby tokens", () => {
      const AccessibleField = createComponentImplementation(
        {
          name: "AccessibleField",
          schema: a2ui.object({
            value: a2ui.dynamicString(),
            "@checks": a2ui.optional(a2ui.checks()),
          }),
        },
        (props) => {
          const { accessibilityTargetRef, validationErrorsRef } = useA2uiNode();
          return (
            <div class="field-wrap">
              <span id="hint-token">Format hint</span>
              <input
                ref={accessibilityTargetRef}
                aria-describedby="hint-token"
                value={props.value}
                onInput={(e) => props.setValue(e.currentTarget.value)}
              />
              <Show when={props.isValid === false && (props.validationErrors?.length ?? 0) > 0}>
                <div ref={validationErrorsRef()} class="field-errors">
                  {props.validationErrors?.join(", ")}
                </div>
              </Show>
            </div>
          );
        },
      );

      const catalog = new Catalog(
        "https://example.com/catalogs/a11y-target/v1.json",
        "1.0",
        [AccessibleField],
        [],
      );

      const { byA2uiId, send } = mountA2uiSurface({
        catalogs: [catalog],
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              dataModel: { validFlag: false, code: "" },
              components: [
                {
                  id: "root",
                  component: "AccessibleField",
                  value: { "@path": "/code" },
                  "@accessibility": {
                    label: "Verification Code",
                    description: "6-digit code",
                  },
                  "@checks": [
                    {
                      condition: { "@path": "/validFlag" },
                      message: "Invalid verification code",
                    },
                  ],
                },
              ],
            },
          },
        ],
      });

      const host = byA2uiId("root")!;
      const input = host.querySelector("input")!;
      const errorsEl = host.querySelector<HTMLElement>(".field-errors")!;

      // Outer host must NOT steal aria-label when target is registered
      expect(host.hasAttribute("aria-label")).toBe(false);
      expect(input.getAttribute("aria-label")).toBe("Verification Code");
      expect(input.getAttribute("aria-description")).toBe("6-digit code");
      expect(input.getAttribute("aria-invalid")).toBe("true");

      const describedByTokens = (input.getAttribute("aria-describedby") ?? "").split(/\s+/);
      expect(describedByTokens).toContain("hint-token");
      expect(errorsEl.id).toBeTruthy();
      expect(describedByTokens).toContain(errorsEl.id);

      // Once valid, aria-invalid is removed and hint-token is preserved!
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/validFlag",
            value: true,
          },
        },
      ]);

      expect(input.hasAttribute("aria-invalid")).toBe(false);
      expect(input.getAttribute("aria-describedby")).toBe("hint-token");
    });
  });
});
