import {
  A2uiValidationError,
  Catalog,
  type ComponentNode,
  MessageProcessor,
  type NodeAction,
  PayloadValidator,
  STRICT_VALIDATION,
} from "@a2ui/web_core";
import type { StandardJSONSchemaV1, StandardSchemaV1 } from "@standard-schema/spec";
import { toStandardJsonSchema } from "@valibot/to-json-schema";
import { For, Show } from "solid-js";
import * as v from "valibot";
import { assert, describe, expect, expectTypeOf, it } from "vite-plus/test";

import {
  A2uiNode,
  A2uiText,
  a2ui,
  createComponentImplementation,
  createFunctionImplementation,
  isSolidComponentImplementation,
  type SolidComponentImplementation,
} from "../../src";
import { record } from "../../src/schema/standard";
import { fireClick, fireInput, mountA2uiSurface } from "../helpers";

function conversionOnly<T>(
  convert: StandardJSONSchemaV1.Converter["output"],
): StandardJSONSchemaV1<T> {
  return {
    "~standard": { version: 1, vendor: "test", jsonSchema: { input: convert, output: convert } },
  };
}

describe("Standard JSON Schema component and function registration", () => {
  describe("compile-time type inference", () => {
    it("infers resolved Solid props, two-way setters, actions, children, and validation flags", () => {
      const makeImpl = () => {
        const schema = a2ui.object({
          title: a2ui.dynamicString(),
          count: a2ui.dynamicNumber(),
          enabled: a2ui.dynamicBoolean(),
          tags: a2ui.dynamicStringList(),
          payload: a2ui.dynamicValue(),
          tone: a2ui.optional(toStandardJsonSchema(v.picklist(["neutral", "accent"])), "neutral"),
          staticId: toStandardJsonSchema(v.string()),
          onTrigger: a2ui.action(),
          header: a2ui.child(),
          items: a2ui.childList(),
          "@checks": a2ui.optional(a2ui.checks()),
          weight: a2ui.optional(a2ui.weight()),
        });

        return createComponentImplementation({ name: "RichCard", schema }, (props) => (
          <div>{props.title}</div>
        ));
      };

      type Impl = ReturnType<typeof makeImpl>;
      type RichProps = Parameters<Impl["render"]>[0];

      expectTypeOf<Impl>().toMatchTypeOf<SolidComponentImplementation<RichProps>>();
      expectTypeOf<RichProps["title"]>().toEqualTypeOf<string>();
      expectTypeOf<RichProps["setTitle"]>().toEqualTypeOf<(value: string) => void>();
      expectTypeOf<RichProps["count"]>().toEqualTypeOf<number>();
      expectTypeOf<RichProps["setCount"]>().toEqualTypeOf<(value: number) => void>();
      expectTypeOf<RichProps["enabled"]>().toEqualTypeOf<boolean>();
      expectTypeOf<RichProps["setEnabled"]>().toEqualTypeOf<(value: boolean) => void>();
      expectTypeOf<RichProps["tags"]>().toEqualTypeOf<string[]>();
      expectTypeOf<RichProps["setTags"]>().toEqualTypeOf<(value: string[]) => void>();
      expectTypeOf<RichProps["setPayload"]>().toEqualTypeOf<
        (value: string | number | boolean | unknown[] | Record<string, unknown>) => void
      >();
      expectTypeOf<RichProps["tone"]>().toEqualTypeOf<"neutral" | "accent">();
      expectTypeOf<RichProps["staticId"]>().toEqualTypeOf<string>();
      expectTypeOf<RichProps["onTrigger"]>().toEqualTypeOf<NodeAction>();
      expectTypeOf<RichProps["header"]>().toEqualTypeOf<ComponentNode>();
      expectTypeOf<RichProps["items"]>().toEqualTypeOf<ComponentNode[]>();
      expectTypeOf<RichProps["isValid"]>().toEqualTypeOf<boolean | undefined>();
      expectTypeOf<RichProps["validationErrors"]>().toEqualTypeOf<string[] | undefined>();
      expectTypeOf<RichProps>().not.toHaveProperty("setStaticId");
      expectTypeOf<RichProps>().not.toHaveProperty("setTone");
      expectTypeOf<RichProps>().not.toHaveProperty("@checks");

      expect(typeof makeImpl).toBe("function");
    });

    it("infers optional inputs and defaulted outputs from the same schema shape", () => {
      const schema = a2ui.object({
        label: toStandardJsonSchema(v.string()),
        note: toStandardJsonSchema(v.optional(v.string())),
        weight: a2ui.optional(a2ui.weight(), 0),
      } as const);

      expectTypeOf<StandardJSONSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
        label: string;
        note?: string;
        weight?: number;
      }>();
      expectTypeOf<StandardJSONSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
        label: string;
        note?: string;
        weight: number;
      }>();
      expect(schema["~standard"].jsonSchema.output({ target: "draft-2020-12" }).required).toEqual([
        "label",
      ]);
    });

    it("infers component props and function arguments from named schema output interfaces", () => {
      interface LabelFields {
        label: string;
      }

      const schema = conversionOnly<LabelFields>(() => ({
        type: "object",
        properties: { label: { type: "string" } },
        required: ["label"],
      }));
      const label = createComponentImplementation({ name: "InterfaceLabel", schema }, (props) => {
        expectTypeOf<typeof props.label>().toEqualTypeOf<string>();
        return <span>{props.label}</span>;
      });
      const formatLabel = createFunctionImplementation(
        { name: "formatInterfaceLabel", schema, returnType: "string" },
        (args) => {
          expectTypeOf<typeof args.label>().toEqualTypeOf<string>();
          return args.label.toUpperCase();
        },
      );

      expect(label.schema.safeParse({ label: "example" }).success).toBe(true);
      expect(formatLabel.schema.safeParse({ label: "example" }).success).toBe(true);
    });
  });

  describe("A2UI v1.0 component schema structure", () => {
    it.each([
      ["anyOf", [{ required: ["title"] }, { required: ["body"] }]],
      ["oneOf", [{ required: ["title"] }, { required: ["body"] }]],
      ["patternProperties", { "^tag_": { type: "string" } }],
    ])("rejects a top-level %s in a Standard JSON Schema definition", (keyword, constraint) => {
      const schema = conversionOnly<Record<string, unknown>>(() => ({
        type: "object",
        properties: { title: { type: "string" }, body: { type: "string" } },
        [keyword]: constraint,
      }));

      expect(() =>
        createComponentImplementation({ name: "Notice", schema }, () => <div />),
      ).toThrow(keyword);
    });

    it.each([
      ["anyOf", [{ required: ["title"] }, { required: ["body"] }]],
      ["oneOf", [{ required: ["title"] }, { required: ["body"] }]],
      ["patternProperties", { "^tag_": { type: "string" } }],
    ])("rejects a top-level %s in a catalog component definition", (keyword, constraint) => {
      const catalog = Catalog.fromJson({
        catalogId: "https://example.com/catalogs/notices.json",
        protocolVersion: "1.0",
        components: {
          Notice: {
            type: "object",
            properties: {
              component: { const: "Notice" },
              title: { type: "string" },
              body: { type: "string" },
            },
            required: ["component"],
            [keyword]: constraint,
          },
        },
      });

      expect(() =>
        createComponentImplementation(catalog.components.get("Notice")!, () => <div />),
      ).toThrow(keyword);
    });

    it("allows unions and pattern properties inside component property schemas", () => {
      const schema = conversionOnly<Record<string, unknown>>(() => ({
        type: "object",
        properties: {
          title: { anyOf: [{ type: "string" }, { type: "number" }] },
          body: { oneOf: [{ type: "string" }, { type: "boolean" }] },
          tags: {
            type: "object",
            patternProperties: { "^tag_": { type: "string" } },
            additionalProperties: false,
          },
        },
        required: ["title", "body", "tags"],
      }));
      const Notice = createComponentImplementation({ name: "Notice", schema }, () => <div />);
      const valid = { title: 42, body: false, tags: { tag_label: "General" } };

      expect(Notice.schema.safeParse(valid).success).toBe(true);
      expect(Notice.schema.safeParse({ ...valid, title: true }).success).toBe(false);
      expect(Notice.schema.safeParse({ ...valid, body: 42 }).success).toBe(false);
      expect(Notice.schema.safeParse({ ...valid, tags: { tag_label: 42 } }).success).toBe(false);
      expect(Notice.schema.safeParse({ ...valid, tags: { label: "General" } }).success).toBe(false);
    });
  });

  describe("Condition 1: StandardJSONSchemaV1 requirement (~standard.jsonSchema)", () => {
    it("rejects a validate-only Standard Schema at compile time and with a clear runtime error", () => {
      const validateOnlySchema: StandardSchemaV1<{ title: string }> = v.strictObject({
        title: v.string(),
      });

      expect(() =>
        createComponentImplementation(
          // @ts-expect-error Simulate a JS caller passing a validate-only schema without jsonSchema.
          { name: "BrokenWidget", schema: validateOnlySchema },
          () => <div />,
        ),
      ).toThrow(/jsonSchema|Standard JSON Schema/i);
    });

    it("round-trips conversion-only schemas without rebinding their local definitions", () => {
      const schema = conversionOnly<{ definitions: string; labels?: string[] }>(({ target }) => {
        expect(target).toBe("draft-2020-12");
        return {
          type: "object",
          $defs: { Field: { type: "string", minLength: 1, title: "Definition text" } },
          definitions: {
            "Labels/~unique": { type: "array", items: { type: "string" }, uniqueItems: true },
          },
          properties: {
            definitions: { $ref: "#/$defs/Field" },
            labels: { $ref: "#/definitions/Labels~1~0unique" },
          },
          required: ["definitions"],
        };
      });
      const Glossary = createComponentImplementation({ name: "Glossary", schema }, (props) => (
        <p>{props.definitions}</p>
      ));
      const getDefinitions = createFunctionImplementation(
        { name: "getDefinitions", returnType: "string", schema },
        (args) => args.definitions,
      );

      const catalog = new Catalog(
        "https://example.com/catalogs/glossary/v1.json",
        "1.0",
        [Glossary],
        [getDefinitions],
        { defs: { Field: { type: "number" } } },
      );
      const reloaded = Catalog.fromJson(catalog.toJson());
      const entries = [
        Glossary,
        getDefinitions,
        reloaded.components.get("Glossary")!,
        reloaded.functions.get("getDefinitions")!,
      ];
      const valid = { definitions: "A list of terms", labels: ["a", "b"] };
      for (const { schema } of entries) {
        expect(schema.safeParse(valid).success).toBe(true);
        expect(schema.safeParse({ ...valid, definitions: 42 }).success).toBe(false);
        expect(schema.safeParse({ ...valid, definitions: "" }).success).toBe(false);
        expect(schema.safeParse({ ...valid, labels: ["a", "a"] }).success).toBe(false);
      }
    });

    it("allows reference-shaped data in schema defaults", () => {
      const defaultValue = { $ref: "#display-only" };
      const schema = conversionOnly<Record<string, unknown>>(() => ({
        type: "object",
        properties: {
          data: { type: "object", properties: { $ref: { type: "string" } }, default: defaultValue },
        },
      }));
      const component = createComponentImplementation({ name: "Label", schema }, () => <div />);

      expect(component.schema.safeParse({ data: defaultValue }).success).toBe(true);
    });

    it("rejects standalone local references that cannot be inlined safely", () => {
      const properties = { root: { $ref: "#/$defs/Tree" } };
      const tree = { type: "object", properties };
      for (const schemaDoc of [tree, { ...tree, $defs: { Tree: tree } }]) {
        const schema = conversionOnly<Record<string, unknown>>(() => schemaDoc);
        expect(() =>
          createComponentImplementation({ name: "Tree", schema }, () => <div />),
        ).toThrow(/Tree.*direct property \$refs.*Inline/);
      }
    });

    it("accepts a Valibot schema wrapped with toStandardJsonSchema and renders on a v1.0 surface", () => {
      const StatusBadge = createComponentImplementation(
        {
          name: "StatusBadge",
          schema: toStandardJsonSchema(
            v.strictObject({
              label: v.string(),
              tone: v.optional(v.picklist(["info", "success", "warning"]), "info"),
            }),
          ),
        },
        (props) => (
          <span class="status-badge" data-tone={props.tone}>
            {props.label}
          </span>
        ),
      );

      expect(isSolidComponentImplementation(StatusBadge)).toBe(true);

      const customCatalog = new Catalog("https://example.com/catalogs/status/v1.json", "1.0", [
        StatusBadge,
      ]);

      const { container } = mountA2uiSurface({
        catalogs: [customCatalog],
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: customCatalog.id,
              components: [
                {
                  id: "root",
                  component: "StatusBadge",
                  label: "System Operational",
                },
              ],
            },
          },
        ],
      });

      const badge = container.querySelector(".status-badge");
      expect(badge).not.toBeNull();
      expect(badge?.textContent).toBe("System Operational");
      expect(badge?.getAttribute("data-tone")).toBe("info");
    });

    it("publishes standard A2UI v1.0 catalog JSON Schema and inline renderer capabilities", () => {
      const MetricCard = createComponentImplementation(
        {
          name: "MetricCard",
          allowedParents: ["Column"],
          allowedChildren: ["MetricValue"],
          metadata: { extensions: { vendor_ui: { category: "analytics" } } },
          schema: a2ui.object({
            heading: a2ui.dynamicString({ description: "Card heading" }),
            delta: a2ui.optional(toStandardJsonSchema(v.pipe(v.number(), v.minValue(-100))), 0),
            child: a2ui.child(),
            onInspect: a2ui.optional(a2ui.action()),
          }),
        },
        (props) => (
          <section class="metric-card">
            <h3>{props.heading}</h3>
            <A2uiNode node={props.child} />
          </section>
        ),
      );

      const catalog = new Catalog("https://example.com/catalogs/metrics/v1.json", "1.0", [
        MetricCard,
      ]);
      const doc = catalog.toJson();

      expect(doc).toMatchObject({
        catalogId: "https://example.com/catalogs/metrics/v1.json",
        protocolVersion: "1.0",
        components: {
          MetricCard: {
            properties: {
              component: { const: "MetricCard" },
              delta: { minimum: -100, default: 0 },
            },
            allowedParents: ["Column"],
            allowedChildren: ["MetricValue"],
            metadata: { extensions: { vendor_ui: { category: "analytics" } } },
          },
        },
      });
      const refs = { heading: "DynamicString", child: "Child", onInspect: "Action" };
      for (const [prop, ref] of Object.entries(refs)) {
        expect(doc).toHaveProperty(
          ["components", "MetricCard", "properties", prop, "$ref"],
          expect.stringContaining(`common_types.json#/$defs/${ref}`),
        );
      }

      const processor = new MessageProcessor([catalog]);
      const capabilities = processor.getRendererCapabilities({
        versions: ["1.0"],
        includeInlineCatalogs: true,
      });
      expect(capabilities).toBeDefined();
    });
  });

  describe("Condition 2: Runtime validation semantics match published catalog JSON Schema", () => {
    it("rejects undeclared properties even when authored with Valibot v.object (which strips unknown keys by default)", () => {
      const LooseByDefaultInValibot = createComponentImplementation(
        {
          name: "NoteBox",
          schema: toStandardJsonSchema(
            v.object({
              body: v.string(),
            }),
          ),
        },
        (props) => <p>{props.body}</p>,
      );

      const catalog = new Catalog("https://example.com/catalogs/notes/v1.json", "1.0", [
        LooseByDefaultInValibot,
      ]);
      const validator = new PayloadValidator(catalog, STRICT_VALIDATION);

      expect(() =>
        validator.validateComponent({
          id: "root",
          component: "NoteBox",
          body: "Valid body",
          undeclaredExtraProp: "must fail",
        }),
      ).toThrow(A2uiValidationError);

      expect(() =>
        validator.validateComponent({
          id: "root",
          component: "NoteBox",
          "@catalogId": catalog.id,
          body: "Valid body",
          "@accessibility": { label: "Important note", live: "polite" },
          "@metadata": { extensions: { custom_trace: 1 } },
        }),
      ).not.toThrow();

      expect(() =>
        validator.validateComponent({
          id: "root",
          component: "NoteBox",
          body: "Valid body",
          "@checks": [{ condition: { "@path": "/ok" } }],
        }),
      ).toThrow(A2uiValidationError);
    });

    it("allows unconstrained extra properties but rejects unsupported constraints on extra properties", () => {
      const OpenBag = createComponentImplementation(
        {
          name: "OpenBag",
          schema: a2ui.object(
            {
              title: toStandardJsonSchema(v.string()),
            },
            { allowAdditionalProperties: true },
          ),
        },
        (props) => <div>{props.title}</div>,
      );

      const catalog = new Catalog("https://example.com/catalogs/open/v1.json", "1.0", [OpenBag]);
      const validator = new PayloadValidator(catalog, STRICT_VALIDATION);

      expect(() =>
        validator.validateComponent({
          id: "root",
          component: "OpenBag",
          title: "Hello",
          extraVendorAttr: 42,
        }),
      ).not.toThrow();

      const { components } = catalog.toJson();
      const compDoc = record(components) ? components.OpenBag : undefined;
      assert(record(compDoc), "Expected an OpenBag component definition");
      expect([compDoc.unevaluatedProperties, compDoc.additionalProperties]).toContain(true);

      for (const keyword of ["additionalProperties", "unevaluatedProperties"]) {
        const schema = conversionOnly<{ title: string }>(() => ({
          type: "object",
          properties: { title: { type: "string" } },
          required: ["title"],
          [keyword]: { type: "number" },
        }));
        expect(() =>
          createComponentImplementation({ name: "NumericBag", schema }, () => <div />),
        ).toThrow(new RegExp(`NumericBag.*${keyword}`));
        expect(() =>
          createFunctionImplementation(
            { name: "numericBag", returnType: "string", schema },
            (args) => args.title,
          ),
        ).toThrow(new RegExp(`numericBag.*${keyword}`));
      }
    });

    it.each([true, false])(
      "rejects conflicting extra-property policies with additionalProperties: %s",
      (additionalProperties) => {
        const schema = conversionOnly<Record<string, unknown>>(() => ({
          type: "object",
          properties: { title: { type: "string" } },
          additionalProperties,
          unevaluatedProperties: !additionalProperties,
        }));
        expect(() =>
          createComponentImplementation({ name: "ConflictingBag", schema }, () => <div />),
        ).toThrow(/conflicting additionalProperties and unevaluatedProperties/);
        expect(() =>
          createFunctionImplementation(
            { name: "conflictingBag", returnType: "string", schema },
            () => "",
          ),
        ).toThrow(/conflicting additionalProperties and unevaluatedProperties/);
      },
    );

    it("enforces Valibot value constraints (minLength, minValue, picklist) during message processing", () => {
      const ConstrainedInput = createComponentImplementation(
        {
          name: "ConstrainedBox",
          schema: toStandardJsonSchema(
            v.strictObject({
              code: v.pipe(v.string(), v.minLength(3)),
              priority: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(5)),
            }),
          ),
        },
        (props) => (
          <div>
            {props.code}:{props.priority}
          </div>
        ),
      );

      const catalog = new Catalog("https://example.com/catalogs/constrained/v1.json", "1.0", [
        ConstrainedInput,
      ]);
      const processor = new MessageProcessor([catalog], undefined, {
        validationConfig: STRICT_VALIDATION,
      });

      const errors = processor.processMessagesWithErrors([
        {
          version: "1.0",
          createSurface: {
            surfaceId: "s1",
            catalogId: catalog.id,
            components: [
              {
                id: "root",
                component: "ConstrainedBox",
                code: "ab",
                priority: 3,
              },
            ],
          },
        },
      ]);

      expect(errors).toHaveLength(1);
      expect(errors[0]?.error.code).toBe("VALIDATION_FAILED");
    });
  });

  describe("Dynamic bindings, two-way setters, children, actions, and custom functions via Valibot & a2ui helpers", () => {
    it("binds @path, two-way set*, ChildList, Action, and @checks in a custom component", () => {
      const dispatchedActions: Array<{ name: string; context: Record<string, unknown> }> = [];

      const CustomEditor = createComponentImplementation(
        {
          name: "CustomEditor",
          schema: a2ui.object({
            value: a2ui.dynamicString(),
            onSave: a2ui.action(),
            children: a2ui.optional(a2ui.childList()),
            "@checks": a2ui.optional(a2ui.checks()),
          }),
        },
        (props) => (
          <div class="custom-editor">
            <input
              class="editor-input"
              value={props.value}
              onInput={(e) => props.setValue(e.currentTarget.value)}
            />
            <button
              type="button"
              class="editor-save"
              disabled={props.isValid === false}
              onClick={() => props.onSave()}
            >
              Save
            </button>
            <Show when={props.isValid === false}>
              <ul class="editor-errors">
                <For each={props.validationErrors}>{(err) => <li>{err}</li>}</For>
              </ul>
            </Show>
            <div class="editor-children">
              <For each={props.children}>{(child) => <A2uiNode node={child} />}</For>
            </div>
          </div>
        ),
      );

      const ChildTag = createComponentImplementation(
        {
          name: "ChildTag",
          schema: a2ui.object({
            text: a2ui.dynamicString(),
          }),
        },
        (props) => <span class="child-tag">{props.text}</span>,
      );

      const NonEmptyFn = createFunctionImplementation(
        {
          name: "hasMinChars",
          returnType: "boolean",
          schema: a2ui.object({
            text: a2ui.dynamicString(),
            min: toStandardJsonSchema(v.number()),
          }),
        },
        (args) => args.text.trim().length >= args.min,
      );

      const catalog = new Catalog(
        "https://example.com/catalogs/editor/v1.json",
        "1.0",
        [CustomEditor, ChildTag],
        [NonEmptyFn],
      );

      const { container, processor } = mountA2uiSurface({
        catalogs: [catalog],
        actionHandler: (action) => {
          dispatchedActions.push({ name: action.name, context: action.context });
        },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              dataModel: {
                draft: "hi",
                tags: [{ label: "solid" }, { label: "a2ui" }],
              },
              components: [
                {
                  id: "root",
                  component: "CustomEditor",
                  value: { "@path": "/draft" },
                  children: { componentId: "tag_tpl", path: "/tags" },
                  "@checks": [
                    {
                      condition: {
                        "@call": "hasMinChars",
                        args: { text: { "@path": "/draft" }, min: 4 },
                      },
                      message: "At least 4 characters required",
                    },
                  ],
                  onSave: {
                    event: {
                      name: "saveDraft",
                      context: { currentDraft: { "@path": "/draft" } },
                    },
                  },
                },
                {
                  id: "tag_tpl",
                  component: "ChildTag",
                  text: { "@path": "label" },
                },
              ],
            },
          },
        ],
      });

      const input = container.querySelector<HTMLInputElement>(".editor-input")!;
      const saveBtn = container.querySelector<HTMLButtonElement>(".editor-save")!;
      expect(input.value).toBe("hi");
      expect(saveBtn.disabled).toBe(true);
      expect(container.querySelector(".editor-errors")?.textContent).toContain(
        "At least 4 characters required",
      );
      expect(
        Array.from(container.querySelectorAll(".child-tag")).map((el) => el.textContent),
      ).toEqual(["solid", "a2ui"]);

      fireInput(input, "hello world");

      expect(processor.getSurface("main")?.dataModel.get("/draft")).toBe("hello world");
      expect(saveBtn.disabled).toBe(false);
      expect(container.querySelector(".editor-errors")).toBeNull();

      fireClick(saveBtn);
      expect(dispatchedActions).toEqual([
        { name: "saveDraft", context: { currentDraft: "hello world" } },
      ]);
    });

    it("writes through a retained Valibot field setter after its binding changes", () => {
      const ValibotDynamicProp = v.pipe(
        v.union([
          v.string(),
          v.strictObject({ "@path": v.string() }),
          v.looseObject({ "@call": v.string() }),
        ]),
        v.metadata({ $ref: "common_types.json#/$defs/DynamicString" }),
      );

      let retainedSetHeadline: ((value: string) => void) | undefined;
      const Banner = createComponentImplementation(
        {
          name: "ValibotBanner",
          schema: toStandardJsonSchema(
            v.strictObject({
              headline: ValibotDynamicProp,
            }),
          ),
        },
        (props) => (
          <button
            type="button"
            class="valibot-banner"
            onClick={() => {
              retainedSetHeadline ??= props.setHeadline;
              retainedSetHeadline("Updated via Valibot");
            }}
          >
            {props.headline}
          </button>
        ),
      );

      const catalog = new Catalog("https://example.com/catalogs/vbanner/v1.json", "1.0", [Banner]);
      const { container, processor, send } = mountA2uiSurface({
        catalogs: [catalog],
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              dataModel: { title: "Initial Headline", alternate: "Alternate Headline" },
              components: [
                {
                  id: "root",
                  component: "ValibotBanner",
                  headline: { "@path": "/title" },
                },
              ],
            },
          },
        ],
      });

      const btn = container.querySelector<HTMLButtonElement>(".valibot-banner")!;
      expect(btn.textContent).toBe("Initial Headline");

      fireClick(btn);
      expect(processor.getSurface("main")?.dataModel.get("/title")).toBe("Updated via Valibot");
      expect(btn.textContent).toBe("Updated via Valibot");

      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [
              { id: "root", component: "ValibotBanner", headline: { "@path": "/alternate" } },
            ],
          },
        },
      ]);
      expect(btn.textContent).toBe("Alternate Headline");

      fireClick(btn);
      expect(processor.getSurface("main")?.dataModel.get("/alternate")).toBe("Updated via Valibot");
      expect(processor.getSurface("main")?.dataModel.get("/title")).toBe("Updated via Valibot");
    });

    it("accepts existing @a2ui/web_core ComponentApi entries (e.g. Catalog.fromJson and component re-skinning)", () => {
      const CustomText = createComponentImplementation(A2uiText, (props) => (
        <p class="custom-text-api" data-variant={props.variant ?? "body"}>
          {props.text}
        </p>
      ));

      const schemaOnly = Catalog.fromJson({
        catalogId: "https://example.com/catalogs/json-loaded/v1.json",
        protocolVersion: "1.0",
        components: {
          Callout: {
            type: "object",
            properties: {
              component: { const: "Callout" },
              message: { $ref: "common_types.json#/$defs/DynamicString" },
            },
            required: ["component", "message"],
          },
        },
      });
      const calloutApi = schemaOnly.components.get("Callout")!;
      const CalloutImpl = createComponentImplementation(calloutApi, (props) => (
        <aside class="json-callout">{typeof props.message === "string" ? props.message : ""}</aside>
      ));

      const catalog = new Catalog("https://example.com/catalogs/interop/v1.json", "1.0", [
        CustomText,
        CalloutImpl,
      ]);

      const { container } = mountA2uiSurface({
        catalogs: [catalog],
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: catalog.id,
              dataModel: { msg: "Loaded from JSON Schema" },
              components: [
                {
                  id: "root",
                  component: "Callout",
                  message: { "@path": "/msg" },
                },
              ],
            },
          },
        ],
      });

      expect(container.querySelector(".json-callout")?.textContent).toBe("Loaded from JSON Schema");
    });
  });
});
