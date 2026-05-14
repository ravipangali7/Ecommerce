import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { htmlWithLazyImages } from "@/lib/utils";

type PageDetail = {
  id: number;
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  featuredImage?: string | null;
  publishedAt?: string | null;
  metaTitle?: string;
  metaDescription?: string;
  isProductSection?: boolean;
  products?: {
    id: number;
    name: string;
    slug: string;
    image?: string;
    finalPrice?: string;
  }[];
};

const CmsPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, error } = useQuery({
    queryKey: ["page", slug],
    queryFn: () => apiGet<PageDetail>(`/pages/${slug}/`),
    enabled: !!slug,
  });

  usePageMeta(
    data
      ? {
          title: (data.metaTitle || "").trim() || data.title,
          description:
            ((data.metaDescription || "").trim() ||
              (data.excerpt || data.content || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 180),
          canonicalUrl: `/page/${data.slug}`,
          jsonLd: [
            {
              "@type": "WebPage",
              name: data.title,
              description:
                ((data.metaDescription || "").trim() ||
                  (data.excerpt || data.content || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 5000),
              url: `/page/${data.slug}`,
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "/" },
                { "@type": "ListItem", position: 2, name: data.title, item: `/page/${data.slug}` },
              ],
            },
          ],
        }
      : null,
  );

  return (
    <WebsiteLayout>
      <div className="max-w-[800px] mx-auto px-4 py-8">
        {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
        {error && (
          <div>
            <p style={{ color: colors.error }}>{(error as Error).message}</p>
            <Link to="/" className="text-sm mt-4 inline-block" style={{ color: colors.primary }}>
              Home
            </Link>
          </div>
        )}
        {data && (
          <article>
            {data.featuredImage && (
              <img src={data.featuredImage} alt="" className="w-full rounded-2xl mb-6 object-cover max-h-[320px]" loading="lazy" />
            )}
            <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>
              {data.title}
            </h1>
            {data.publishedAt && (
              <p className="text-sm mb-6" style={{ color: colors.textMuted }}>
                {new Date(data.publishedAt).toLocaleDateString()}
              </p>
            )}
            <div className="storefront-rich-html prose prose-slate max-w-none text-sm leading-relaxed overflow-x-auto" style={{ color: colors.textSecondary }}>
              <div dangerouslySetInnerHTML={{ __html: htmlWithLazyImages(data.content) }} />
            </div>
            {data.isProductSection && (data.products?.length ?? 0) > 0 && (
              <section className="mt-10">
                <h2 className="text-xl font-semibold mb-4" style={{ color: colors.textPrimary }}>
                  Products
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {(data.products || []).map(product => (
                    <Link
                      key={product.id}
                      to={`/product/${product.slug}`}
                      className="rounded-xl overflow-hidden block"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.bgCard }}
                    >
                      {product.image && (
                        <img src={product.image} alt={product.name} className="w-full h-40 object-cover" loading="lazy" />
                      )}
                      <div className="p-3">
                        <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
                          {product.name}
                        </p>
                        {product.finalPrice && (
                          <p className="text-sm mt-1" style={{ color: colors.primary }}>
                            Rs {product.finalPrice}
                          </p>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </article>
        )}
      </div>
    </WebsiteLayout>
  );
};

export default CmsPage;
