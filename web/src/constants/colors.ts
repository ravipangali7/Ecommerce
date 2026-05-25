import { COLOR_KEYS, type ColorKey } from "@/constants/theme_constants";
import { getResolvedColor } from "@/lib/theme";

export { COLOR_KEYS, type ColorKey } from "@/constants/theme_constants";

const colors = new Proxy({} as Record<ColorKey, string>, {
  get(_target, prop: string | symbol) {
    if (typeof prop !== "string" || !COLOR_KEYS.includes(prop as ColorKey)) {
      return undefined;
    }
    return getResolvedColor(prop as ColorKey);
  },
});

export default colors;
