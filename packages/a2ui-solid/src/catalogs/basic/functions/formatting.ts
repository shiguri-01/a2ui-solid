import { computed, ExpressionParser, getValue } from "@a2ui/web_core";

import { a2ui, createFunctionImplementation, record } from "../../../schema";
import type { DataContext } from "../../../types";

const parser = new ExpressionParser();
const locale = "en-US";
const pluralRules = new Intl.PluralRules(locale);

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

function formatCurrencyValue(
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

function formatDateValue(value: unknown, pattern: string) {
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

const decimals = a2ui.optional(a2ui.dynamicNumber());
const grouping = a2ui.optional(a2ui.dynamicBoolean());
const numberOptions = { decimals, grouping };
const form = a2ui.optional(a2ui.dynamicString());

export const formatStringFunction = createFunctionImplementation(
  {
    name: "formatString",
    returnType: "string",
    schema: a2ui.object({ value: a2ui.dynamicString() }),
  },
  ({ value }, context, signal) => interpolate(value, context, signal),
);

export const formatNumberFunction = createFunctionImplementation(
  {
    name: "formatNumber",
    returnType: "string",
    schema: a2ui.object({ value: a2ui.dynamicNumber(), ...numberOptions }),
  },
  ({ value, decimals, grouping }) =>
    Number.isFinite(value)
      ? new Intl.NumberFormat(locale, decimalsOptions(decimals, grouping)).format(value)
      : "",
);

export const formatCurrencyFunction = createFunctionImplementation(
  {
    name: "formatCurrency",
    returnType: "string",
    schema: a2ui.object({
      value: a2ui.dynamicNumber(),
      currency: a2ui.dynamicString(),
      ...numberOptions,
    }),
  },
  (args) => formatCurrencyValue(args.value, args.currency, args.decimals, args.grouping),
);

export const formatDateFunction = createFunctionImplementation(
  {
    name: "formatDate",
    returnType: "string",
    schema: a2ui.object({ value: a2ui.dynamicValue(), format: a2ui.dynamicString() }),
  },
  (args) => formatDateValue(args.value, args.format),
);

export const pluralizeFunction = createFunctionImplementation(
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
);
