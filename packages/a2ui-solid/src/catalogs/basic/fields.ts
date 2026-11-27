import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { Component } from "solid-js";

import { a2ui, createComponentImplementation, field } from "../../schema";
import type {
  ResolveSolidProps,
  SolidComponentImplementation,
  StandardJSONSchema,
} from "../../types";

export const stringField = field<string>({ type: "string" }, (value) => typeof value === "string");
export const numberField = field<number>(
  { type: "number" },
  (value) => typeof value === "number" && Number.isFinite(value),
);
export const booleanField = field<boolean>(
  { type: "boolean" },
  (value) => typeof value === "boolean",
);
export const positiveInteger = field<number>(
  { type: "integer", minimum: 1 },
  (value) => typeof value === "number" && Number.isInteger(value) && value >= 1,
);

export function choices<const T extends string>(...values: T[]) {
  return field<T>({ enum: values }, (value) => values.includes(value as T));
}

export function arrayOf<T>(item: StandardJSONSchema<any, T>, minItems = 0) {
  const itemSchema = item["~standard"];
  return field<T[]>(
    {
      type: "array",
      items: itemSchema.jsonSchema.output({ target: "draft-2020-12" }),
      ...(minItems && { minItems }),
    },
    (value) =>
      Array.isArray(value) &&
      value.length >= minItems &&
      value.every((entry) => {
        const result = itemSchema.validate(entry);
        return !(result instanceof Promise) && !result.issues;
      }),
  );
}

export const alignField = a2ui.optional(choices("start", "center", "end", "stretch"), "stretch");

const weight = a2ui.optional(a2ui.weight());
export const checks = a2ui.optional(a2ui.checks());

export function componentSchema<const S extends Record<string, StandardJSONSchema<any, any>>>(
  shape: S,
) {
  return a2ui.object({ weight, ...shape });
}

export const flexContainerSchema = componentSchema({
  children: a2ui.childList(),
  align: alignField,
  justify: a2ui.optional(
    choices("start", "center", "end", "spaceBetween", "spaceAround", "spaceEvenly", "stretch"),
    "start",
  ),
});

export function basicComponent<S extends StandardJSONSchema<any, Record<string, any>>>(
  name: string,
  schema: S,
  render: Component<ResolveSolidProps<StandardSchemaV1.InferOutput<S>>>,
): SolidComponentImplementation<any> {
  return createComponentImplementation({ name, schema }, render);
}
