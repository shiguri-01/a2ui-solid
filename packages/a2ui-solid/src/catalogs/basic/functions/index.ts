import {
  formatCurrencyFunction,
  formatDateFunction,
  formatNumberFunction,
  formatStringFunction,
  pluralizeFunction,
} from "./formatting";
import { andFunction, notFunction, orFunction } from "./logic";
import { openUrlFunction } from "./navigation";
import {
  emailFunction,
  lengthFunction,
  numericFunction,
  regexFunction,
  requiredFunction,
} from "./validation";

export const BASIC_FUNCTIONS = [
  requiredFunction,
  regexFunction,
  lengthFunction,
  numericFunction,
  emailFunction,
  formatStringFunction,
  formatNumberFunction,
  formatCurrencyFunction,
  formatDateFunction,
  pluralizeFunction,
  openUrlFunction,
  andFunction,
  orFunction,
  notFunction,
] as const;
