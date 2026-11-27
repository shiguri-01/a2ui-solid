import { dynamic } from "@solidjs/web";

// Vite packs a single entry for both browsers and Node imports. These native
// tags are created at render time, so module evaluation needs no DOM template.
export const Audio = dynamic(() => "audio", { static: true });
export const Button = dynamic(() => "button", { static: true });
export const Div = dynamic(() => "div", { static: true });
export const Em = dynamic(() => "em", { static: true });
export const Hr = dynamic(() => "hr", { static: true });
export const Img = dynamic(() => "img", { static: true });
export const Input = dynamic(() => "input", { static: true });
export const Label = dynamic(() => "label", { static: true });
export const Li = dynamic(() => "li", { static: true });
export const Path = dynamic(() => "path", { static: true });
export const Span = dynamic(() => "span", { static: true });
export const Svg = dynamic(() => "svg", { static: true });
export const Textarea = dynamic(() => "textarea", { static: true });
export const Ul = dynamic(() => "ul", { static: true });
export const Video = dynamic(() => "video", { static: true });
