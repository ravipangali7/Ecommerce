import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";

type Post = {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  featuredImage?: string | null;
  featuredImageAlt?: string;
  categoryName?: string;
  publishedAt?: string | null;
  readingTime: number;
};

const BlogPage = () => {
  const { data: posts = [], isLoading, error } = useQuery({
    queryKey: ["blog-posts"],
    queryFn: () => apiGet<Post[]>("/blog-posts/"),
  });

  usePageMeta({
    title: "Blog",
    description: "Read the latest updates, tips, and stories from our store.",
    canonicalUrl: "/blog",
    jsonLd: [
      {
        "@type": "CollectionPage",
        name: "Blog",
        description: "Read the latest updates, tips, and stories from our store.",
        url: "/blog",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "/" },
          { "@type": "ListItem", position: 2, name: "Blog", item: "/blog" },
        ],
      },
      {
        "@type": "ItemList",
        name: "Blog posts",
        itemListElement: posts.slice(0, 24).map((post, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `/blog/${post.slug}`,
          name: post.title,
        })),
      },
    ],
  });

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold mb-6" style={{ color: colors.textPrimary }}>Blog</h1>
        {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
        {error && <p style={{ color: colors.error }}>{(error as Error).message}</p>}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {posts.map(post => (
            <Link key={post.id} to={`/blog/${post.slug}`} className="rounded-xl overflow-hidden group" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <div className="aspect-video overflow-hidden" style={{ backgroundColor: colors.gray100 }}>
                {post.featuredImage ? (
                  <img
                    src={post.featuredImage}
                    alt={post.featuredImageAlt || post.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs" style={{ color: colors.textMuted }}>No image</div>
                )}
              </div>
              <div className="p-4">
                {post.categoryName && <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>{post.categoryName}</span>}
                <h3 className="text-base font-semibold mt-2 mb-1 group-hover:underline" style={{ color: colors.textPrimary }}>{post.title}</h3>
                <p className="text-sm line-clamp-2 mb-3" style={{ color: colors.textSecondary }}>{post.excerpt}</p>
                <p className="text-xs" style={{ color: colors.textMuted }}>{post.publishedAt} · {post.readingTime} min read</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </WebsiteLayout>
  );
};

export default BlogPage;
