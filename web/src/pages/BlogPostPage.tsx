import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import { BlogPostSocialShare } from "@/components/shared/BlogPostSocialShare";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { htmlWithLazyImages, richTextOrPlainToHtml } from "@/lib/utils";

type Post = {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featuredImage?: string | null;
  featuredImageAlt?: string;
  publishedAt?: string | null;
  readingTime: number;
  categoryName?: string;
  metaTitle?: string;
  metaDescription?: string;
};

const BlogPostPage = () => {
  const { slug } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["blog-post", slug],
    queryFn: () => apiGet<Post>(`/blog-posts/${slug}/`),
    enabled: !!slug,
  });

  const { data: allPosts = [], isLoading: listLoading } = useQuery({
    queryKey: ["blog-posts"],
    queryFn: () => apiGet<Post[]>("/blog-posts/"),
  });

  usePageMeta(
    data
      ? {
          title: (data.metaTitle || "").trim() || data.title,
          description:
            ((data.metaDescription || "").trim() ||
              (data.excerpt || data.content || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 180),
          ogType: "article",
          ogImage: data.featuredImage || undefined,
          twitterImage: data.featuredImage || undefined,
          canonicalUrl: `/blog/${data.slug}`,
          jsonLd: [
            {
              "@type": "Article",
              headline: data.title,
              description:
                ((data.metaDescription || "").trim() ||
                  (data.excerpt || data.content || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 5000),
              image: data.featuredImage || undefined,
              datePublished: data.publishedAt || undefined,
              mainEntityOfPage: `/blog/${data.slug}`,
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "/" },
                { "@type": "ListItem", position: 2, name: "Blog", item: "/blog" },
                { "@type": "ListItem", position: 3, name: data.title, item: `/blog/${data.slug}` },
              ],
            },
          ],
        }
      : null,
  );

  const recentOthers = allPosts.filter(p => p.slug !== slug).slice(0, 6);

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-8">
        <Link to="/blog" className="text-sm mb-6 inline-block" style={{ color: colors.primary }}>
          ← Back to blog
        </Link>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-8 lg:gap-10 items-start">
          <article className="min-w-0">
            {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
            {error && <p style={{ color: colors.error }}>{(error as Error).message}</p>}
            {data && (
              <>
                <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>
                  {data.title}
                </h1>
                <p className="text-sm mb-6" style={{ color: colors.textMuted }}>
                  {data.publishedAt} · {data.readingTime} min read
                </p>
                {data.featuredImage && (
                  <img
                    src={data.featuredImage}
                    alt={data.featuredImageAlt || data.title}
                    className="w-full rounded-2xl mb-6 object-cover max-h-[400px]"
                    loading="lazy"
                  />
                )}
                <BlogPostSocialShare slug={data.slug} title={data.title} featuredImage={data.featuredImage} />
                <div
                  className="storefront-rich-html prose prose-slate prose-sm max-w-none overflow-x-auto"
                  style={{ color: colors.textSecondary }}
                  dangerouslySetInnerHTML={{ __html: htmlWithLazyImages(richTextOrPlainToHtml(data.content)) }}
                />
              </>
            )}
          </article>

          <aside
            className="lg:sticky lg:top-24 rounded-xl p-4 lg:p-5"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <h2 className="text-sm font-semibold uppercase tracking-wide mb-4" style={{ color: colors.textMuted }}>
              Recent posts
            </h2>
            {listLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
            {!listLoading && recentOthers.length === 0 && (
              <p className="text-sm" style={{ color: colors.textMuted }}>
                No other posts yet.
              </p>
            )}
            <ul className="flex flex-col gap-4">
              {recentOthers.map(post => (
                <li key={post.id}>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="group flex gap-3 rounded-lg -m-1 p-1 transition-colors hover:opacity-95"
                    style={{ color: colors.textPrimary }}
                  >
                    <div
                      className="shrink-0 w-20 h-14 rounded-lg overflow-hidden"
                      style={{ backgroundColor: colors.gray100 }}
                    >
                      {post.featuredImage ? (
                        <img
                          src={post.featuredImage}
                          alt={post.featuredImageAlt || post.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px]" style={{ color: colors.textMuted }}>
                          No image
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      {post.categoryName && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded-full inline-block mb-0.5"
                          style={{ backgroundColor: colors.primaryLight, color: colors.primary }}
                        >
                          {post.categoryName}
                        </span>
                      )}
                      <p className="text-sm font-medium leading-snug line-clamp-2 group-hover:underline">{post.title}</p>
                      <p className="text-[11px] mt-0.5" style={{ color: colors.textMuted }}>
                        {post.publishedAt}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to="/blog"
              className="text-xs font-medium mt-4 inline-block"
              style={{ color: colors.primary }}
            >
              View all posts →
            </Link>
          </aside>
        </div>
      </div>
    </WebsiteLayout>
  );
};

export default BlogPostPage;
