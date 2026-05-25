import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import colors from "@/constants/colors";
import { cn } from "@/lib/utils";

export type CosmeticCategoryTileProps = {
  name: string;
  slug: string;
  image?: string | null;
  backgroundColor: string;
  className?: string;
};

/** Beauty storefront category card — balanced layout, soft image blend, no harsh image boxes. */
const CosmeticCategoryTile = ({ name, slug, image, backgroundColor, className }: CosmeticCategoryTileProps) => (
  <Link
    to={`/category/${slug}`}
    className={cn(
      "cosmetic-category-card group relative flex min-h-[148px] overflow-hidden rounded-2xl border transition-all duration-300",
      "hover:-translate-y-0.5 hover:shadow-premium-lg md:min-h-[172px]",
      className,
    )}
    style={{
      backgroundColor,
      borderColor: "transparent",
    }}
  >
    <div className="relative z-10 flex flex-1 flex-col justify-between p-5 md:p-6 max-w-[52%]">
      <h3
        className="cosmetic-display-title text-base font-semibold leading-snug md:text-lg"
        style={{ color: colors.primaryDark }}
      >
        {name}
      </h3>
      <span
        className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider opacity-80 transition-opacity group-hover:opacity-100"
        style={{ color: colors.primary }}
      >
        Shop now <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </div>

    <div className="cosmetic-category-card__media pointer-events-none absolute inset-y-0 right-0 w-[50%] md:w-[48%]" aria-hidden>
      <div className="cosmetic-category-card__glow absolute inset-0" />
      <img
        src={image || "/placeholder.svg"}
        alt=""
        className="cosmetic-category-card__img relative z-[1] h-full w-full object-cover object-center"
        loading="lazy"
      />
    </div>
  </Link>
);

/** Balanced grid columns so 3–6 categories do not leave a lone orphan tile. */
export function cosmeticCategoryGridClass(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-1 sm:grid-cols-2";
  if (count === 3) return "grid-cols-1 sm:grid-cols-3";
  if (count === 4) return "grid-cols-2 lg:grid-cols-4";
  if (count === 5) return "grid-cols-2 md:grid-cols-6 [&>*:nth-child(5)]:md:col-span-2 [&>*:nth-child(5)]:md:col-start-3";
  return "grid-cols-2 md:grid-cols-3";
}

export default CosmeticCategoryTile;
