import { Catalog, type FunctionImplementation } from "@a2ui/web_core";

import type { SolidComponentImplementation } from "../../types";
import { SOLID_BASIC_COMPONENTS } from "./components";
import { BASIC_FUNCTIONS } from "./functions";

export * from "./components";
export { BASIC_FUNCTIONS } from "./functions";

export const BASIC_CATALOG_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

export const basicCatalog: Catalog<
  SolidComponentImplementation<any>,
  FunctionImplementation
> = new Catalog(BASIC_CATALOG_ID, "1.0", SOLID_BASIC_COMPONENTS, BASIC_FUNCTIONS);
