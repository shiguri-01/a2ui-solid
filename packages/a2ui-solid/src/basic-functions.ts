import {
  A2uiExpressionError,
  analyzeRegex,
  computed,
  ExpressionParser,
  getValue,
  MAX_REGEX_VALUE_CODE_POINTS,
} from "@a2ui/web_core";

import { arrayOf, numberField, stringField } from "./basic-fields";
import { createFunctionImplementation } from "./registration";
import { a2ui, field, jsonSchema, record } from "./schema";
import type { DataContext, StandardJSONSchema } from "./types";

function check(valid: boolean, message: string) {
  return valid ? { valid } : { valid, message };
}

function range(value: number, min: number | undefined, max: number | undefined, label: string) {
  if (min !== undefined && value < min) return check(false, `Minimum ${label} is ${min}.`);
  if (max !== undefined && value > max) return check(false, `Maximum ${label} is ${max}.`);
  return { valid: true };
}

const parser = new ExpressionParser();

function expressionValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expressionValue);
  if (!record(value)) return value;
  if (typeof value.path === "string") return { "@path": value.path };
  if (typeof value.call === "string") {
    return {
      "@call": value.call,
      args: expressionValue(value.args ?? {}),
      ...(value.catalogId === undefined ? {} : { catalogId: value.catalogId }),
    };
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, expressionValue(entry)]),
  );
}

function interpolate(template: string, context: DataContext, abortSignal?: AbortSignal) {
  const signals = parser
    .parse(template)
    .map((part) => context.resolveSignal(context.atLeastV10 ? expressionValue(part) : part));
  const unsubscribe = () => {
    for (const part of signals) part.unsubscribe?.();
  };
  abortSignal?.addEventListener("abort", unsubscribe, { once: true });
  const result = computed(() =>
    signals
      .map((part) => {
        const value = getValue(part);
        return typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
      })
      .join(""),
  );
  result.unsubscribe = unsubscribe;
  return result;
}

const locale = "en-US";

function decimalsOptions(
  decimals: number | undefined,
  grouping: boolean | undefined,
): Intl.NumberFormatOptions {
  return {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouping,
  };
}

function formatCurrency(
  value: number,
  input: string,
  decimals: number | undefined,
  grouping: boolean | undefined,
) {
  if (!Number.isFinite(value)) return "";
  const currency = input.toUpperCase();
  const options = { ...decimalsOptions(decimals ?? 2, grouping), style: "currency" } as const;
  if (/^[A-Z]{3}$/.test(currency)) {
    return new Intl.NumberFormat(locale, { ...options, currency }).format(value);
  }
  return new Intl.NumberFormat(locale, {
    ...options,
    currency: "USD",
    currencyDisplay: "code",
  })
    .formatToParts(value)
    .map((part) => (part.type === "currency" ? currency : part.value))
    .join("");
}

function formatDate(value: unknown, pattern: string) {
  if (typeof value !== "string") return "";
  const fields =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      value,
    );
  if (!fields) return "";
  const zone = fields[7];
  const local = zone ? value.slice(0, -zone.length) : value;
  const date = new Date(local + "Z");
  if (!Number.isFinite(date.getTime())) return "";
  const canonicalFields = [
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  ];
  if (
    fields
      .slice(1, 7)
      .some((field, index) => field !== undefined && Number(field) !== canonicalFields[index])
  )
    return "";
  if (pattern === "ISO") {
    const instant = new Date(zone ? value : local + "Z");
    return Number.isFinite(instant.getTime()) ? instant.toISOString() : "";
  }
  const name = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: "UTC",
    }).format(date);
  const hour = date.getUTCHours();
  const hour12 = hour % 12 || 12;
  const two = (number: number) => String(number).padStart(2, "0");
  const tokens: Record<string, () => string> = {
    yyyy: () => fields[1]!,
    yy: () => fields[1]!.slice(-2),
    MMMM: () => name({ month: "long" }),
    MMM: () => name({ month: "short" }),
    MM: () => fields[2]!,
    M: () => String(date.getUTCMonth() + 1),
    EEEE: () => name({ weekday: "long" }),
    E: () => name({ weekday: "short" }),
    dd: () => fields[3]!,
    d: () => String(date.getUTCDate()),
    HH: () => two(hour),
    H: () => String(hour),
    hh: () => two(hour12),
    h: () => String(hour12),
    mm: () => two(date.getUTCMinutes()),
    ss: () => two(date.getUTCSeconds()),
    a: () => (hour < 12 ? "AM" : "PM"),
  };
  return (pattern || "yyyy-MM-dd").replace(
    /'([^']*(?:''[^']*)*)'|yyyy|yy|MMMM|MMM|MM|M|EEEE|E|dd|d|HH|H|hh|h|mm|ss|a/g,
    (token, literal?: string) =>
      literal === undefined ? tokens[token]!() : literal.replace(/''/g, "'"),
  );
}

function openUrl(value: string) {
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
const booleanOperands = a2ui.object({ values: arrayOf(a2ui.dynamicBoolean(), 2) });
const textArg = a2ui.object({ value: a2ui.dynamicString() });
const decimals = a2ui.optional(a2ui.dynamicNumber());
const grouping = a2ui.optional(a2ui.dynamicBoolean());
const numberOptions = { decimals, grouping };
const form = a2ui.optional(a2ui.dynamicString());
const pluralRules = new Intl.PluralRules(locale);

export const BASIC_FUNCTIONS = [
  createFunctionImplementation(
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
  ),
  createFunctionImplementation(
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
  ),
  createFunctionImplementation(
    {
      name: "length",
      returnType: "validationResult",
      schema: bounds(a2ui.object({ value: a2ui.dynamicString(), min: minLength, max: minLength })),
    },
    ({ value, min, max }) => range(value?.length ?? 0, min, max, "length"),
  ),
  createFunctionImplementation(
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
  ),
  createFunctionImplementation(
    { name: "email", returnType: "validationResult", schema: textArg },
    ({ value }) =>
      /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value)
        ? { valid: true }
        : {
            valid: false,
            code: "INVALID_EMAIL",
            severity: "error",
            message: "Please enter a valid email address (e.g. user@example.com).",
          },
  ),
  createFunctionImplementation(
    { name: "formatString", returnType: "string", schema: textArg },
    ({ value }, context, signal) => interpolate(value, context, signal),
  ),
  createFunctionImplementation(
    {
      name: "formatNumber",
      returnType: "string",
      schema: a2ui.object({ value: a2ui.dynamicNumber(), ...numberOptions }),
    },
    ({ value, decimals, grouping }) =>
      Number.isFinite(value)
        ? new Intl.NumberFormat(locale, decimalsOptions(decimals, grouping)).format(value)
        : "",
  ),
  createFunctionImplementation(
    {
      name: "formatCurrency",
      returnType: "string",
      schema: a2ui.object({
        value: a2ui.dynamicNumber(),
        currency: a2ui.dynamicString(),
        ...numberOptions,
      }),
    },
    (args) => formatCurrency(args.value, args.currency, args.decimals, args.grouping),
  ),
  createFunctionImplementation(
    {
      name: "formatDate",
      returnType: "string",
      schema: a2ui.object({ value: a2ui.dynamicValue(), format: a2ui.dynamicString() }),
    },
    (args) => formatDate(args.value, args.format),
  ),
  createFunctionImplementation(
    {
      name: "pluralize",
      returnType: "string",
      schema: a2ui.object({
        value: a2ui.dynamicNumber(),
        zero: form,
        one: form,
        two: form,
        few: form,
        many: form,
        other: a2ui.dynamicString(),
      }),
    },
    ({ value, ...forms }) => {
      const exact =
        value === 0 ? forms.zero : value === 1 ? forms.one : value === 2 ? forms.two : undefined;
      return exact ?? forms[pluralRules.select(value)] ?? forms.other;
    },
  ),
  createFunctionImplementation(
    {
      name: "openUrl",
      returnType: "void",
      requiresUserActivation: true,
      allowedCallers: "rendererOnly",
      schema: a2ui.object({ url: a2ui.dynamicString() }),
    },
    ({ url }) => openUrl(url),
  ),
  createFunctionImplementation(
    { name: "and", returnType: "boolean", schema: booleanOperands },
    ({ values }) => values.every(Boolean),
  ),
  createFunctionImplementation(
    { name: "or", returnType: "boolean", schema: booleanOperands },
    ({ values }) => values.some(Boolean),
  ),
  createFunctionImplementation(
    { name: "not", returnType: "boolean", schema: a2ui.object({ value: a2ui.dynamicBoolean() }) },
    ({ value }) => !value,
  ),
] as const;
