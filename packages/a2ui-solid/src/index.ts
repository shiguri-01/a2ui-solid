import { Catalog, type FunctionImplementation } from "@a2ui/web_core";

import {
  A2uiAudioPlayer,
  A2uiCard,
  A2uiColumn,
  A2uiDivider,
  A2uiIcon,
  A2uiImage,
  A2uiList,
  A2uiModal,
  A2uiRow,
  A2uiTabs,
  A2uiText,
  A2uiVideo,
} from "./basic-display";
import { BASIC_FUNCTIONS } from "./basic-functions";
import {
  A2uiButton,
  A2uiCheckBox,
  A2uiChoicePicker,
  A2uiDateTimeInput,
  A2uiSlider,
  A2uiTextField,
} from "./basic-inputs";
import type { SolidComponentImplementation } from "./types";

export * from "./types";
export { a2ui } from "./schema";
export {
  createComponentImplementation,
  createFunctionImplementation,
  isSolidComponentImplementation,
} from "./registration";
export { A2uiNode, A2uiSurface, fromA2uiSignal, useA2uiNode, useA2uiSurface } from "./render";
export {
  A2uiAudioPlayer,
  A2uiButton,
  A2uiCard,
  A2uiCheckBox,
  A2uiChoicePicker,
  A2uiColumn,
  A2uiDateTimeInput,
  A2uiDivider,
  A2uiIcon,
  A2uiImage,
  A2uiList,
  A2uiModal,
  A2uiRow,
  A2uiSlider,
  A2uiTabs,
  A2uiText,
  A2uiTextField,
  A2uiVideo,
};

export const BASIC_CATALOG_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

export const SOLID_BASIC_COMPONENTS: readonly SolidComponentImplementation<any>[] = [
  A2uiText,
  A2uiImage,
  A2uiIcon,
  A2uiVideo,
  A2uiAudioPlayer,
  A2uiRow,
  A2uiColumn,
  A2uiList,
  A2uiCard,
  A2uiTabs,
  A2uiModal,
  A2uiDivider,
  A2uiButton,
  A2uiTextField,
  A2uiCheckBox,
  A2uiChoicePicker,
  A2uiSlider,
  A2uiDateTimeInput,
];

export const basicCatalog: Catalog<
  SolidComponentImplementation<any>,
  FunctionImplementation
> = new Catalog(BASIC_CATALOG_ID, "1.0", SOLID_BASIC_COMPONENTS, BASIC_FUNCTIONS);
