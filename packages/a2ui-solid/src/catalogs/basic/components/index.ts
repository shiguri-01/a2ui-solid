import type { SolidComponentImplementation } from "../../../types";
import { A2uiAudioPlayer } from "./audio-player";
import { A2uiButton } from "./button";
import { A2uiCard } from "./card";
import { A2uiCheckBox } from "./check-box";
import { A2uiChoicePicker } from "./choice-picker";
import { A2uiColumn } from "./column";
import { A2uiDateTimeInput } from "./date-time-input";
import { A2uiDivider } from "./divider";
import { A2uiIcon } from "./icon";
import { A2uiImage } from "./image";
import { A2uiList } from "./list";
import { A2uiModal } from "./modal";
import { A2uiRow } from "./row";
import { A2uiSlider } from "./slider";
import { A2uiTabs } from "./tabs";
import { A2uiText } from "./text";
import { A2uiTextField } from "./text-field";
import { A2uiVideo } from "./video";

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

export const SOLID_BASIC_COMPONENTS: readonly SolidComponentImplementation<never>[] = [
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
