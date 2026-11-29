import type { Catalog, FunctionImplementation } from "@a2ui/web_core";
import {
  BASIC_FUNCTIONS as CORE_BASIC_FUNCTIONS,
  basicCatalog as coreBasicCatalog,
} from "@a2ui/web_core/catalogs/basic/v1";

import type { SolidComponentImplementation } from "../../types";
import { SOLID_BASIC_COMPONENTS } from "./components";

export * from "./components";

export const BASIC_CATALOG_ID = coreBasicCatalog.id;

export const BASIC_FUNCTIONS: readonly FunctionImplementation[] = CORE_BASIC_FUNCTIONS.filter(
  (fn) => !fn.name.startsWith("@"),
);

export const basicCatalog: Catalog<
  SolidComponentImplementation<never>,
  FunctionImplementation
> = coreBasicCatalog.withEntries([...SOLID_BASIC_COMPONENTS], [...BASIC_FUNCTIONS]);
