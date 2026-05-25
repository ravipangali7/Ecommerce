import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import colors from "@/constants/colors";
import { useIsCosmeticTheme } from "@/hooks/useStorefrontTheme";
import { cn } from "@/lib/utils";

type StorefrontSectionProps = {
  title: string;
  children: React.ReactNode;
  viewAllHref?: string;
  viewAllLabel?: string;
  className?: string;
  altBackground?: boolean;
};

const StorefrontSection = ({
  title,
  children,
  viewAllHref,
  viewAllLabel = "View all",
  className,
  altBackground = false,
}: StorefrontSectionProps) => {
  const isCosmetic = useIsCosmeticTheme();

  if (isCosmetic) {
    return (
      <section
        className={cn("py-10 md:py-12", altBackground && "-mx-4 px-4 md:mx-0 md:px-0 md:rounded-3xl md:py-14", className)}
        style={altBackground ? { backgroundColor: colors.gray50 } : undefined}
      >
        <div className="flex items-end justify-between gap-4 mb-6 md:mb-8">
          <h2 className="text-xl md:text-2xl font-bold tracking-tight cosmetic-display-title" style={{ color: colors.primary }}>
            {title}
          </h2>
          {viewAllHref && (
            <Link to={viewAllHref} className="text-sm font-medium flex items-center gap-1 hover:opacity-80" style={{ color: colors.primary }}>
              {viewAllLabel} <ArrowRight size={14} />
            </Link>
          )}
        </div>
        {children}
      </section>
    );
  }

  return (
    <section className={cn("py-8 md:py-10", altBackground && "section-alt -mx-4 px-4 md:rounded-2xl", className)}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>
          {title}
        </h2>
        {viewAllHref && (
          <Link to={viewAllHref} className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: colors.primary }}>
            {viewAllLabel} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
};

export default StorefrontSection;
