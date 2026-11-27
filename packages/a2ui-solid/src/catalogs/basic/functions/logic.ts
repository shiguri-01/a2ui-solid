import { a2ui, createFunctionImplementation } from "../../../schema";
import { arrayOf } from "../fields";

const booleanOperands = a2ui.object({ values: arrayOf(a2ui.dynamicBoolean(), 2) });

export const andFunction = createFunctionImplementation(
  { name: "and", returnType: "boolean", schema: booleanOperands },
  ({ values }) => values.every(Boolean),
);

export const orFunction = createFunctionImplementation(
  { name: "or", returnType: "boolean", schema: booleanOperands },
  ({ values }) => values.some(Boolean),
);

export const notFunction = createFunctionImplementation(
  { name: "not", returnType: "boolean", schema: a2ui.object({ value: a2ui.dynamicBoolean() }) },
  ({ value }) => !value,
);
