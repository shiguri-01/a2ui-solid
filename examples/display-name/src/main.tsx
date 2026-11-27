import { render } from "@solidjs/web";

import App from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

const dispose = render(() => <App />, root);
import.meta.hot?.dispose(dispose);
