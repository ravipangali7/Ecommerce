import { getActiveStorefrontTheme, getThemePalette } from "@/lib/storefrontTheme";
import { COLOR_KEYS, type ColorKey } from "@/constants/theme_constants";

/** Active theme palette (base before runtime color_json overrides). */
function getActivePalette() {
  return getThemePalette(getActiveStorefrontTheme());
}

const COLOR_CONSTANTS = new Proxy({} as ReturnType<typeof getThemePalette>, {
  get(_target, prop: string) {
    const palette = getActivePalette();
    if (prop in palette) {
      return palette[prop as ColorKey];
    }
    return undefined;
  },
});

export type { ColorKey };
export { COLOR_KEYS };
export { COLOR_CONSTANTS };
export default COLOR_CONSTANTS;
