import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";

type Brand = {
  id: number;
  name: string;
  slug: string;
  image?: string | null;
};

const BrandsPage = () => {
  const { data: brands = [], isLoading, error } = useQuery({
    queryKey: ["brands"],
    queryFn: () => apiGet<Brand[]>("/brands/"),
    staleTime: 120_000,
  });

  usePageMeta({
    title: "Brands",
    description: "Browse brands and shop products by your favorite names.",
    canonicalUrl: "/brands",
    jsonLd: [
      {
        "@type": "CollectionPage",
        name: "Brands",
        description: "Browse brands and shop products by your favorite names.",
        url: "/brands",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "/" },
          { "@type": "ListItem", position: 2, name: "Brands", item: "/brands" },
        ],
      },
      {
        "@type": "ItemList",
        name: "Brands list",
        itemListElement: brands.slice(0, 100).map((brand, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `/brand/${brand.slug}`,
          name: brand.name,
        })),
      },
    ],
  });

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2" style={{ color: colors.textPrimary }}>
          Brands
        </h1>
        <p className="text-sm mb-6" style={{ color: colors.textSecondary }}>
          Browse products by your favorite brands.
        </p>

        {isLoading ? <p style={{ color: colors.textMuted }}>Loading brands...</p> : null}
        {error ? <p style={{ color: colors.error }}>{(error as Error).message}</p> : null}

        {!isLoading && !error ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {brands.map(brand => (
              <Link
                key={brand.id}
                to={`/brand/${brand.slug}`}
                className="rounded-2xl p-4 text-center transition-all hover:-translate-y-0.5 shadow-premium"
                style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
              >
                {brand.image ? (
                  <img
                    src={brand.image}
                    alt={brand.name}
                    className="w-12 h-12 object-cover mx-auto mb-3 rounded-lg"
                    loading="lazy"
                  />
                ) : null}
                <p className="text-sm font-medium truncate" style={{ color: colors.textPrimary }}>
                  {brand.name}
                </p>
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </WebsiteLayout>
  );
};

export default BrandsPage;
