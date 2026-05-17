import COLOR_CONSTANTS, { type ColorKey } from "./color_constants";
import { getResolvedColor } from "@/lib/theme";

export { COLOR_CONSTANTS, COLOR_KEYS, type ColorKey } from "./color_constants";

const colors = new Proxy({} as typeof COLOR_CONSTANTS, {
  get(_target, prop: string | symbol) {
    if (typeof prop !== "string" || !(prop in COLOR_CONSTANTS)) {
      return undefined;
    }
    return getResolvedColor(prop as ColorKey);
  },
});

export default colors;
