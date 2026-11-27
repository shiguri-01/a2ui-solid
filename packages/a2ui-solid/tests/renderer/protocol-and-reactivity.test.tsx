import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import {
  A2uiRecursionError,
  AgentFunction,
  Catalog,
  ComponentModel,
  type OutboundActionMessage,
  RELAXED_VALIDATION,
  setValue as setCoreValue,
  signal as coreSignal,
  STRICT_VALIDATION,
} from "@a2ui/web_core";
import { toStandardJsonSchema } from "@valibot/to-json-schema";
import { createRoot, flush } from "solid-js";
import * as v from "valibot";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  a2ui,
  BASIC_CATALOG_ID,
  basicCatalog,
  createComponentImplementation,
  fromA2uiSignal,
  useA2uiNode,
} from "../../src";
import { fireClick, fireInput, mountA2uiSurface } from "../helpers";

const require = createRequire(import.meta.url);

function findPackageRoot(entryPath: string): string {
  let dir = dirname(entryPath);
  while (!existsSync(join(dir, "package.json"))) {
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error(`Could not locate package root from ${entryPath}`);
    }
    dir = parent;
  }
  return dir;
}

const webCoreDir = findPackageRoot(require.resolve("@a2ui/web_core"));

function loadBasicExample(filename: string): { messages: unknown[] } {
  const filePath = join(webCoreDir, "src/v1_0/schemas/catalogs/basic/examples", filename);
  return JSON.parse(readFileSync(filePath, "utf8")) as { messages: unknown[] };
}

describe("A2UI v1.0 protocol lifecycle, streaming, expressions, and fine-grained Solid reactivity", () => {
  describe("fromA2uiSignal reactive bridge", () => {
    it("tracks @a2ui/web_core Signal updates in Solid and unsubscribes on root disposal", () => {
      const src = coreSignal("initial");
      let readValue!: () => string;
      let disposeRoot!: () => void;

      createRoot((dispose) => {
        disposeRoot = dispose;
        readValue = fromA2uiSignal(src);
        expect(readValue()).toBe("initial");
      });

      setCoreValue(src, "second");
      flush();
      expect(readValue()).toBe("second");

      disposeRoot();
      // Updating after disposal must not throw or leak
      setCoreValue(src, "after-dispose");
      flush();
    });
  });

  describe("Surface lifecycle and out-of-order streaming", () => {
    it("renders fallback until surface and root component arrive, then unmounts on deleteSurface", () => {
      const { container, send } = mountA2uiSurface({
        fallback: <div class="empty-fallback">Waiting for surface...</div>,
      });

      expect(container.querySelector(".empty-fallback")?.textContent).toBe(
        "Waiting for surface...",
      );

      // Step 1: createSurface with no components yet -> still shows fallback
      send([
        {
          version: "1.0",
          createSurface: {
            surfaceId: "main",
            catalogId: BASIC_CATALOG_ID,
          },
        },
      ]);
      expect(container.querySelector(".empty-fallback")).not.toBeNull();

      // Step 2: root arrives referencing a child ("greeting") that hasn't streamed yet
      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [
              {
                id: "root",
                component: "Card",
                child: "greeting",
              },
            ],
          },
        },
      ]);
      expect(container.querySelector(".empty-fallback")).toBeNull();
      expect(container.textContent?.trim()).toBe("");

      // Step 3: pending child definition arrives -> upgrades in place!
      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [
              {
                id: "greeting",
                component: "Text",
                text: "Streamed Greeting!",
              },
            ],
          },
        },
      ]);
      expect(container.textContent).toContain("Streamed Greeting!");

      // Step 4: deleteSurface tears down the rendered tree and restores fallback
      send([
        {
          version: "1.0",
          deleteSurface: {
            surfaceId: "main",
          },
        },
      ]);
      expect(container.textContent).not.toContain("Streamed Greeting!");
      expect(container.querySelector(".empty-fallback")).not.toBeNull();
    });

    it("tolerates unknown component types and cyclic references as silent placeholders while reporting surface errors", () => {
      const errors: Array<{ code: string; message: string }> = [];

      const { container, processor } = mountA2uiSurface({
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
            },
          },
        ],
      });

      const surface = processor.getSurface("main")!;
      surface.onError.subscribe((err) => {
        errors.push({ code: err.code, message: err.message });
      });

      // 1. Unknown component types under RELAXED_VALIDATION emit UNKNOWN_COMPONENT_TYPE and render silent placeholders
      processor.processMessages(
        [
          {
            version: "1.0",
            updateComponents: {
              surfaceId: "main",
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["valid_txt", "unknown_widget", "cycle_a"],
                },
                {
                  id: "valid_txt",
                  component: "Text",
                  text: "Still Alive",
                },
                {
                  id: "unknown_widget",
                  component: "NonExistentWidget",
                },
              ],
            },
          },
        ],
        {
          validationConfig: RELAXED_VALIDATION,
        },
      );
      flush();

      expect(container.textContent).toContain("Still Alive");
      expect(errors.map((e) => e.code)).toContain("UNKNOWN_COMPONENT_TYPE");

      // 2. MessageProcessor rejects cyclic updates at the protocol gate even under RELAXED_VALIDATION
      expect(() =>
        processor.processMessages(
          [
            {
              version: "1.0",
              updateComponents: {
                surfaceId: "main",
                components: [
                  { id: "cycle_a", component: "Card", child: "cycle_b" },
                  { id: "cycle_b", component: "Card", child: "cycle_a" },
                ],
              },
            },
          ],
          { validationConfig: RELAXED_VALIDATION },
        ),
      ).toThrow(A2uiRecursionError);

      // 3. NodeResolver + <A2uiNode> also guard against cyclic models directly in componentsModel
      surface.componentsModel.addComponent(
        new ComponentModel("cycle_a", "Card", { child: "cycle_b" }, basicCatalog),
      );
      surface.componentsModel.addComponent(
        new ComponentModel("cycle_b", "Card", { child: "cycle_a" }, basicCatalog),
      );
      flush();

      expect(container.textContent).toContain("Still Alive");
      expect(errors.map((e) => e.code)).toContain("CYCLIC_REFERENCE");
    });

    it("renders repeated sibling references to the same componentId as distinct DOM instances", () => {
      const { allByA2uiId } = mountA2uiSurface({
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Row",
                  children: ["shared_chip", "shared_chip"],
                },
                {
                  id: "shared_chip",
                  component: "Text",
                  text: "Repeated",
                },
              ],
            },
          },
        ],
      });

      const instances = allByA2uiId("shared_chip");
      expect(instances).toHaveLength(2);
      expect(instances[0]).not.toBe(instances[1]);
      expect(instances[0]?.textContent).toContain("Repeated");
      expect(instances[1]?.textContent).toContain("Repeated");
    });
  });

  describe("Solid 2.0 fine-grained DOM updates (zero VDOM re-mounting)", () => {
    it("updates bound properties in place without re-running component setup or replacing DOM nodes", () => {
      let leafRenderCalls = 0;

      const TrackedLeaf = createComponentImplementation(
        {
          name: "TrackedLeaf",
          schema: a2ui.object({
            label: a2ui.dynamicString(),
          }),
        },
        (props) => {
          leafRenderCalls++;
          return <span class="tracked-leaf">{props.label}</span>;
        },
      );

      const catalog = basicCatalog.derive({
        catalogId: "https://example.com/catalogs/fine-grained/v1.json",
        components: ["Row", "Text", TrackedLeaf],
      });

      const { container, send } = mountA2uiSurface({
        catalogs: [catalog],
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              dataModel: {
                items: [{ name: "Alpha" }, { name: "Beta" }],
              },
              components: [
                {
                  id: "root",
                  component: "Row",
                  children: { componentId: "leaf_tpl", path: "/items" },
                },
                {
                  id: "leaf_tpl",
                  component: "TrackedLeaf",
                  label: { "@path": "name" },
                },
              ],
            },
          },
        ],
      });

      expect(leafRenderCalls).toBe(2);
      const initialLeaves = Array.from(container.querySelectorAll(".tracked-leaf"));
      expect(initialLeaves).toHaveLength(2);
      const [firstLeafBefore, secondLeafBefore] = initialLeaves;

      // Update ONLY first item's data -> zero new leaf component calls, exact same DOM elements!
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/items/0/name",
            value: "Alpha Updated",
          },
        },
      ]);

      expect(leafRenderCalls).toBe(2);
      const afterDataUpdate = Array.from(container.querySelectorAll(".tracked-leaf"));
      expect(afterDataUpdate[0]).toBe(firstLeafBefore);
      expect(afterDataUpdate[1]).toBe(secondLeafBefore);
      expect(afterDataUpdate[0]?.textContent).toBe("Alpha Updated");
      expect(afterDataUpdate[1]?.textContent).toBe("Beta");

      // Append a third item -> mounts ONLY 1 new TrackedLeaf, preserving first two DOM nodes!
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/items/2",
            value: { name: "Gamma" },
          },
        },
      ]);

      expect(leafRenderCalls).toBe(3);
      const afterAppend = Array.from(container.querySelectorAll(".tracked-leaf"));
      expect(afterAppend).toHaveLength(3);
      expect(afterAppend[0]).toBe(firstLeafBefore);
      expect(afterAppend[1]).toBe(secondLeafBefore);
      expect(afterAppend[2]?.textContent).toBe("Gamma");
    });
  });

  describe("Expressions, @index, requiresUserActivation, outbound messages, @metadata, and multi-catalog", () => {
    it("evaluates formatString, formatNumber, pluralize, and @index inside template items", () => {
      const { allByA2uiId } = mountA2uiSurface({
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: {
                cart: [
                  { title: "Notebook", qty: 1 },
                  { title: "Pen", qty: 3 },
                ],
              },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: { componentId: "line_item", path: "/cart" },
                },
                {
                  id: "line_item",
                  component: "Row",
                  children: ["line_index", "line_summary"],
                },
                {
                  id: "line_index",
                  component: "Text",
                  text: {
                    "@call": "formatNumber",
                    args: {
                      value: { "@call": "@index", args: { offset: 1 } },
                      grouping: false,
                    },
                  },
                },
                {
                  id: "line_summary",
                  component: "Text",
                  text: {
                    "@call": "formatString",
                    args: {
                      value:
                        "${title}: ${qty} ${pluralize(value: ${qty}, one: 'item', other: 'items')}",
                    },
                  },
                },
              ],
            },
          },
        ],
      });

      const indices = allByA2uiId("line_index").map((el) => el.textContent?.trim());
      const summaries = allByA2uiId("line_summary").map((el) => el.textContent?.trim());
      expect(indices).toEqual(["1", "2"]);
      expect(summaries).toEqual(["Notebook: 1 item", "Pen: 3 items"]);
    });

    it("dispatches v1.0 outbound action envelope with userMessage, context, and sendDataModel reporting", () => {
      const outboundMessages: unknown[] = [];

      const { byA2uiId, processor } = mountA2uiSurface({
        processorOptions: {
          version: "1.0",
          outboundListener: (msg) => {
            outboundMessages.push(msg);
          },
          unifiedOutbound: true,
        },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              sendDataModel: true,
              dataModel: {
                orderId: "ORD-42",
                user: "Alice",
              },
              components: [
                {
                  id: "root",
                  component: "Button",
                  child: "btn_label",
                  action: {
                    event: {
                      name: "confirmOrder",
                      userMessage: {
                        "@call": "formatString",
                        args: { value: "Confirmed order ${/orderId} for ${/user}" },
                      },
                      context: {
                        id: { "@path": "/orderId" },
                        confirmed: true,
                      },
                    },
                  },
                },
                {
                  id: "btn_label",
                  component: "Text",
                  text: "Confirm",
                },
              ],
            },
          },
        ],
      });

      const rootEl = byA2uiId("root");
      expect(rootEl).not.toBeNull();
      const btn = rootEl!.querySelector("button")!;
      expect(btn).toBeTruthy();
      fireClick(btn);

      expect(outboundMessages).toHaveLength(1);
      const msg = outboundMessages[0] as OutboundActionMessage;
      expect(msg.version).toBe("1.0");
      expect(msg.action.name).toBe("confirmOrder");
      expect(msg.action.surfaceId).toBe("main");
      expect(msg.action.sourceComponentId).toBe("root");
      expect(msg.action.userMessage).toBe("Confirmed order ORD-42 for Alice");
      expect(msg.action.context).toEqual({ id: "ORD-42", confirmed: true });
      expect(typeof msg.action.timestamp).toBe("string");

      const reportedData = processor.getRendererDataModel("1.0");
      expect(reportedData).toBeDefined();
    });

    it("enforces requiresUserActivation on openUrl: blocks passive binding and executes on button click", () => {
      const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
      try {
        const { byA2uiId, processor } = mountA2uiSurface({
          messages: [
            {
              version: "1.0",
              createSurface: {
                surfaceId: "main",
                catalogId: BASIC_CATALOG_ID,
                components: [
                  {
                    id: "root",
                    component: "Button",
                    child: "label",
                    action: {
                      functionCall: {
                        "@call": "openUrl",
                        args: { url: "https://a2ui.org" },
                      },
                    },
                  },
                  {
                    id: "label",
                    component: "Text",
                    text: "Visit A2UI",
                  },
                ],
              },
            },
          ],
        });

        expect(openSpy).not.toHaveBeenCalled();

        // Passive evaluation of openUrl in a property binding must fail without calling window.open
        const surfaceErrors: string[] = [];
        processor.getSurface("main")!.onError.subscribe((e) => {
          surfaceErrors.push(e.code);
        });
        processor.processMessages([
          {
            version: "1.0",
            updateComponents: {
              surfaceId: "main",
              components: [
                {
                  id: "label",
                  component: "Text",
                  text: {
                    "@call": "openUrl",
                    args: { url: "https://evil.example.com" },
                  } as never,
                },
              ],
            },
          },
        ]);
        flush();
        expect(openSpy).not.toHaveBeenCalled();
        expect(surfaceErrors).toContain("EXPRESSION_ERROR");

        // User-activated click on Button executes openUrl
        const button = byA2uiId("root")!.querySelector("button")!;
        fireClick(button);
        expect(openSpy).toHaveBeenCalledTimes(1);
        expect(String(openSpy.mock.calls[0]?.[0])).toContain("https://a2ui.org");
      } finally {
        openSpy.mockRestore();
      }
    });

    it("resolves async AgentFunction calls when agentFunctionResponse arrives", async () => {
      const outboundCalls: Array<Record<string, any>> = [];
      const remoteLookup = new AgentFunction({
        name: "fetchGreeting",
        returnType: "string",
        schema: {
          type: "object",
          properties: { user: { type: "string" } },
          required: ["user"],
          additionalProperties: false,
        },
        handler: (args) => `Welcome back, ${typeof args.user === "string" ? args.user : ""}!`,
      });

      const catalog = basicCatalog.copyWith({
        catalogId: "https://example.com/catalogs/agent-fn/v1.json",
        agentFunctions: [remoteLookup],
      });

      const { byA2uiId, send } = mountA2uiSurface({
        catalogs: [catalog],
        processorOptions: {
          version: "1.0",
          outboundListener: (msg) => {
            outboundCalls.push(msg as Record<string, any>);
          },
        },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              components: [
                {
                  id: "root",
                  component: "Text",
                  text: {
                    "@call": "fetchGreeting",
                    args: { user: "Nakar" },
                  },
                },
              ],
            },
          },
        ],
      });

      await Promise.resolve();
      expect(outboundCalls).toHaveLength(1);
      const callId = outboundCalls[0]?.callAgentFunction?.functionCallId as string;
      expect(typeof callId).toBe("string");

      send([
        {
          version: "1.0",
          agentFunctionResponse: {
            functionCallId: callId,
            value: "Welcome back, Nakar!",
          },
        },
      ]);
      await new Promise((resolve) => setTimeout(resolve, 0));
      flush();

      expect(byA2uiId("root")?.textContent).toContain("Welcome back, Nakar!");
    });

    it("renders multi-catalog surfaces (@catalogId override) and exposes reactive @metadata via useA2uiNode", () => {
      const MetaChip = createComponentImplementation(
        {
          name: "MetaChip",
          schema: a2ui.object({
            title: toStandardJsonSchema(v.string()),
          }),
        },
        (props) => {
          const ctx = useA2uiNode();
          const readTag = () => {
            const rawTag = (ctx.metadata()?.extensions as Record<string, unknown> | undefined)
              ?.vendor_tag;
            return typeof rawTag === "string" ? rawTag : "";
          };
          return (
            <div class="meta-chip" data-comp-id={ctx.node().componentId} data-tag={readTag()}>
              {props.title}
            </div>
          );
        },
      );

      const secondaryCatalog = new Catalog(
        "https://example.com/catalogs/secondary/v1.json",
        "1.0",
        [MetaChip],
      );

      const { container, send } = mountA2uiSurface({
        catalogs: [basicCatalog, secondaryCatalog],
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["ext_chip"],
                },
                {
                  id: "ext_chip",
                  component: "MetaChip",
                  "@catalogId": secondaryCatalog.id,
                  title: "Secondary Catalog Item",
                  "@metadata": {
                    extensions: { vendor_tag: "v1-initial" },
                  },
                },
              ],
            },
          },
        ],
      });

      const chip = container.querySelector(".meta-chip")!;
      expect(chip).not.toBeNull();
      expect(chip.textContent).toBe("Secondary Catalog Item");
      expect(chip.getAttribute("data-comp-id")).toBe("ext_chip");
      expect(chip.getAttribute("data-tag")).toBe("v1-initial");

      // Updating @metadata reactively updates the component without replacing the DOM node
      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [
              {
                id: "ext_chip",
                component: "MetaChip",
                "@catalogId": secondaryCatalog.id,
                title: "Secondary Catalog Item",
                "@metadata": {
                  extensions: { vendor_tag: "v2-updated" },
                },
              },
            ],
          },
        },
      ]);

      expect(container.querySelector(".meta-chip")).toBe(chip);
      expect(chip.getAttribute("data-tag")).toBe("v2-updated");
    });
  });

  describe("Official A2UI v1.0 specification example fixtures (end-to-end)", () => {
    it("executes official login-form.json fixture end-to-end: validation errors, reactive enablement, and action dispatch", () => {
      const loginFormExample = loadBasicExample("login-form.json");
      const actions: Array<{ name: string; context: Record<string, unknown> }> = [];
      const { byA2uiId } = mountA2uiSurface({
        surfaceId: "gallery-login-form",
        processorOptions: { validationConfig: STRICT_VALIDATION },
        actionHandler: (a) => {
          actions.push({ name: a.name, context: a.context });
        },
        messages: loginFormExample.messages as never,
      });

      const emailInput = byA2uiId("email_field")!.querySelector("input")!;
      const passwordInput = byA2uiId("password_field")!.querySelector("input")!;
      const loginBtn = byA2uiId("login_btn")!.querySelector("button")!;

      expect(passwordInput.type).toBe("password");
      // Initially empty -> required & email/length checks fail -> Sign in button is disabled
      expect(loginBtn.disabled).toBe(true);
      expect(byA2uiId("email_field")!.textContent).toContain("Email is required");
      expect(byA2uiId("password_field")!.textContent).toContain("Password is required");

      fireInput(emailInput, "not-an-email");
      expect(byA2uiId("email_field")!.textContent).toContain("Please enter a valid email address");
      expect(loginBtn.disabled).toBe(true);

      fireInput(emailInput, "user@example.com");
      fireInput(passwordInput, "short");
      expect(byA2uiId("password_field")!.textContent).toContain(
        "Password must be at least 8 characters long",
      );
      expect(loginBtn.disabled).toBe(true);

      fireInput(passwordInput, "supersecret123");
      expect(loginBtn.disabled).toBe(false);

      fireClick(loginBtn);
      expect(actions).toEqual([{ name: "login", context: { email: "user@example.com" } }]);
    });

    it("executes official scaffold-incremental.json streaming fixture step-by-step", () => {
      const scaffoldIncrementalExample = loadBasicExample("scaffold-incremental.json");
      const actions: Array<{ name: string; context: Record<string, unknown> }> = [];
      const { allByA2uiId, send } = mountA2uiSurface({
        surfaceId: "gallery-incremental",
        actionHandler: (a) => {
          actions.push({ name: a.name, context: a.context });
        },
      });

      // Stream each message one by one as an LLM stream would
      for (const message of scaffoldIncrementalExample.messages) {
        send([message as never]);
      }

      const titles = allByA2uiId("rc_title").map((el) => el.textContent?.trim());
      expect(titles).toEqual(["The Golden Fork", "Ocean's Bounty", "Pizzeria Roma", "Spice Route"]);

      const buttons = allByA2uiId("rc_button").map((el) => el.querySelector("button")!);
      expect(buttons).toHaveLength(4);

      fireClick(buttons[3]!);
      expect(actions).toEqual([{ name: "book_now", context: { restaurantName: "Spice Route" } }]);
    });
  });
});
