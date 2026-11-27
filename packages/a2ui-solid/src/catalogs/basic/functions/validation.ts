import { A2uiExpressionError, analyzeRegex, MAX_REGEX_VALUE_CODE_POINTS } from "@a2ui/web_core";

import { a2ui, createFunctionImplementation, field, jsonSchema, record } from "../../../schema";
import type { StandardJSONSchema } from "../../../types";
import { numberField, stringField } from "../fields";

function check(valid: boolean, message: string) {
  return valid ? { valid } : { valid, message };
}

function range(value: number, min: number | undefined, max: number | undefined, label: string) {
  if (min !== undefined && value < min) return check(false, `Minimum ${label} is ${min}.`);
  if (max !== undefined && value > max) return check(false, `Maximum ${label} is ${max}.`);
  return { valid: true };
}

const minLength = a2ui.optional(
  field<number>(
    { type: "integer", minimum: 0 },
    (value) => typeof value === "number" && Number.isInteger(value) && value >= 0,
  ),
);

function bounds<T extends StandardJSONSchema<any, any>>(schema: T): T {
  const source = schema["~standard"];
  const required = [{ required: ["min"] }, { required: ["max"] }];
  return {
    ...schema,
    "~standard": {
      ...source,
      validate: (value: unknown) =>
        record(value) && value.min === undefined && value.max === undefined
          ? { issues: [{ message: "At least one of min and max must be provided." }] }
          : source.validate(value),
      jsonSchema: {
        input: () => ({ ...jsonSchema(schema, "input"), anyOf: required }),
        output: () => ({ ...jsonSchema(schema), anyOf: required }),
      },
    },
  };
}

export const requiredFunction = createFunctionImplementation(
  {
    name: "required",
    returnType: "validationResult",
    schema: a2ui.object({ value: field<unknown>({}, (value) => value !== undefined) }),
  },
  ({ value }) =>
    check(
      value != null && value !== "" && (!Array.isArray(value) || value.length > 0),
      "This field is required.",
    ),
);

export const regexFunction = createFunctionImplementation(
  {
    name: "regex",
    returnType: "validationResult",
    schema: a2ui.object({ value: a2ui.dynamicString(), pattern: stringField }),
  },
  ({ value, pattern }) => {
    const analysis = analyzeRegex(pattern);
    if (!analysis.ok)
      throw new A2uiExpressionError(
        `Invalid or unsafe regex pattern (${analysis.reason})`,
        "regex",
      );
    const text = value ?? "";
    if (
      text.length > MAX_REGEX_VALUE_CODE_POINTS &&
      Array.from(text).length > MAX_REGEX_VALUE_CODE_POINTS
    ) {
      return check(false, "Value exceeds the maximum length for pattern matching.");
    }
    return check(new RegExp(pattern, "u").test(text), "Value does not match required pattern.");
  },
);

export const lengthFunction = createFunctionImplementation(
  {
    name: "length",
    returnType: "validationResult",
    schema: bounds(a2ui.object({ value: a2ui.dynamicString(), min: minLength, max: minLength })),
  },
  ({ value, min, max }) => range(value?.length ?? 0, min, max, "length"),
);

export const numericFunction = createFunctionImplementation(
  {
    name: "numeric",
    returnType: "validationResult",
    schema: bounds(
      a2ui.object({
        value: a2ui.dynamicNumber(),
        min: a2ui.optional(numberField),
        max: a2ui.optional(numberField),
      }),
    ),
  },
  ({ value, min, max }) => {
    const number = Number(value);
    return Number.isFinite(number)
      ? range(number, min, max, "value")
      : check(false, "Value must be a valid number.");
  },
);

export const emailFunction = createFunctionImplementation(
  {
    name: "email",
    returnType: "validationResult",
    schema: a2ui.object({ value: a2ui.dynamicString() }),
  },
  ({ value }) =>
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value)
      ? { valid: true }
      : {
          valid: false,
          code: "INVALID_EMAIL",
          severity: "error",
          message: "Please enter a valid email address (e.g. user@example.com).",
        },
);
