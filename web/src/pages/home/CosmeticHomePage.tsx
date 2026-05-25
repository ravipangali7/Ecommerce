import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Gift, Sparkles, Truck } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import ProductCard from "@/components/shared/ProductCard";
import StorefrontSection from "@/components/storefront/StorefrontSection";
import CosmeticCategoryTile, { cosmeticCategoryGridClass } from "@/components/storefront/CosmeticCategoryTile";
import colors from "@/constants/colors";
import { STOREFRONT_THEME_META } from "@/constants/theme_constants";
import { CountdownTimer, ScrollingBanner } from "@/pages/home/homeShared";
import { CosmeticHeroSlider } from "@/pages/home/CosmeticHeroSlider";
import { useHomepageData } from "@/pages/home/useHomepageData";
import { cn } from "@/lib/utils";

const meta = STOREFRONT_THEME_META.cosmetic;
const pastels = meta.categoryPastels;

const CosmeticHomePage = () => {
  const d = useHomepageData();

  return (
    <WebsiteLayout>
      <ScrollingBanner text={d.scrollText} bgColor={d.scrollTextBgColor} />
      <CosmeticHeroSlider banners={d.bannerSlides} />

      {d.categories.length > 0 && (
        <section className="cosmetic-category-strip border-b" style={{ borderColor: colors.border, backgroundColor: colors.white }}>
          <div className="max-w-[1280px] mx-auto px-4 py-5 md:py-6">
            <p className="text-center text-[10px] font-semibold uppercase tracking-[0.18em] mb-4" style={{ color: colors.primary }}>
              Shop by concern
            </p>
            <div className="flex gap-5 md:gap-8 overflow-x-auto scrollbar-hidden justify-start md:justify-center pb-1">
              {d.categories.slice(0, 10).map(cat => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="flex flex-col items-center gap-2.5 flex-shrink-0 min-w-[76px] group"
                >
                  <div
                    className="cosmetic-category-strip__avatar w-[60px] h-[60px] md:w-[68px] md:h-[68px] rounded-full overflow-hidden ring-2 ring-transparent transition-all group-hover:ring-[var(--color-primary)]"
                    style={{ backgroundColor: meta.pastelBlush }}
                  >
                    <img src={cat.image || "/placeholder.svg"} alt="" className="w-full h-full object-cover" loading="lazy" />
                  </div>
                  <span className="text-[10px] md:text-[11px] font-medium text-center uppercase tracking-wide max-w-[88px] leading-tight" style={{ color: colors.textPrimary }}>
                    {cat.name}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="max-w-[1280px] mx-auto px-4">
        <StorefrontSection title="Trending Now" viewAllHref="/category/all" viewAllLabel="See all">
          {d.featuredProducts.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: colors.textMuted }}>
              No featured products yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
              {d.featuredProducts.map(p => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </StorefrontSection>

        <div className="cosmetic-promo-banner rounded-2xl py-4 px-5 md:px-8 flex items-center justify-center gap-3 my-2 md:my-4">
          <Truck size={22} className="flex-shrink-0" style={{ color: colors.primary }} />
          <p className="text-sm md:text-base font-semibold text-center" style={{ color: colors.textPrimary }}>
            Free delivery on orders above {d.freeShippingAboveLabel}
          </p>
        </div>

        <StorefrontSection title="New Arrivals" viewAllHref="/category/all" altBackground>
          {d.latestProducts.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: colors.textMuted }}>
              No new arrivals yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
              {d.latestProducts.map(p => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </StorefrontSection>

        <Link
          to="/category/all"
          className="cosmetic-gift-card block rounded-2xl p-7 md:p-10 mb-10 text-center transition-transform hover:scale-[1.01]"
        >
          <Gift size={36} className="mx-auto mb-3" style={{ color: colors.primary }} />
          <h3 className="text-lg md:text-2xl font-bold mb-2 cosmetic-display-title" style={{ color: colors.primary }}>
            Gift Cards
          </h3>
          <p className="text-sm max-w-sm mx-auto mb-4" style={{ color: colors.textMuted }}>
            Perfect presents for every beauty lover
          </p>
          <span className="inline-flex items-center gap-1 text-sm font-bold uppercase tracking-wider" style={{ color: colors.primary }}>
            Shop gift cards <ArrowRight size={14} />
          </span>
        </Link>

        {d.showFlashDeal && d.flashDeal.products.length > 0 && (
          <section className="py-8 md:py-10 mb-6">
            <div className="rounded-2xl p-5 md:p-8 overflow-hidden relative" style={{ background: `linear-gradient(135deg, ${colors.primaryLight} 0%, ${meta.pastelLavender} 100%)` }}>
              <Sparkles size={120} className="absolute -right-8 -top-8 opacity-10" style={{ color: colors.primary }} />
              <div className="relative flex items-center justify-between mb-5 flex-wrap gap-3">
                <h2 className="text-lg md:text-xl font-bold cosmetic-display-title" style={{ color: colors.primary }}>
                  {d.flashDeal.title}
                </h2>
                <CountdownTimer endTime={d.flashDeal.endTime} />
              </div>
              <div className="relative flex gap-3 md:gap-4 overflow-x-auto scrollbar-hidden pb-2">
                {d.flashDeal.products.map(p => (
                  <div key={p.id} className="flex-shrink-0 w-[168px] md:w-[220px]">
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {d.showBrands && d.brandsWithLogos.length > 0 && (
          <section className="py-10 md:py-14 -mx-4 px-4 md:mx-0 md:rounded-3xl md:px-10 mb-6" style={{ backgroundColor: meta.pastelLavender }}>
            <h2 className="text-xl md:text-2xl font-bold text-center mb-2 cosmetic-display-title" style={{ color: colors.primary }}>
              Our Brands
            </h2>
            <p className="text-center text-xs mb-8 uppercase tracking-widest" style={{ color: colors.textMuted }}>
              Trusted beauty labels
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3 md:gap-4">
              {d.brandsWithLogos.slice(0, 12).map(b => (
                <Link
                  key={b.id}
                  to={`/brand/${b.slug}`}
                  className="block overflow-hidden rounded-xl bg-white/90 transition-all hover:bg-white hover:shadow-md aspect-[4/3] min-h-[72px]"
                >
                  <img src={b.image!} alt={b.name} className="w-full h-full object-cover" loading="lazy" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {d.categories.length > 0 && (() => {
          const showcase = d.categories.slice(0, 6);
          return (
            <StorefrontSection title="Shop by Category" viewAllHref="/category/all" className="mt-4">
              <div className={cn("grid gap-3 md:gap-4", cosmeticCategoryGridClass(showcase.length))}>
                {showcase.map((cat, i) => (
                  <CosmeticCategoryTile
                    key={cat.id}
                    name={cat.name}
                    slug={cat.slug}
                    image={cat.image}
                    backgroundColor={pastels[i % pastels.length]}
                  />
                ))}
              </div>
            </StorefrontSection>
          );
        })()}

        {d.showBlog && d.blogPosts.length > 0 && (
          <StorefrontSection title={d.blogSectionTitle} viewAllHref="/blog" viewAllLabel="Read more" altBackground>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {d.blogPosts.slice(0, 3).map(post => (
                <Link
                  key={post.id}
                  to={`/blog/${post.slug}`}
                  className="rounded-2xl overflow-hidden bg-white border transition-all hover:shadow-lg hover:-translate-y-0.5"
                  style={{ borderColor: colors.border }}
                >
                  {post.featuredImage && (
                    <img src={post.featuredImage} alt="" className="w-full aspect-[16/10] object-cover" loading="lazy" />
                  )}
                  <div className="p-4">
                    <h3 className="text-sm font-semibold line-clamp-2" style={{ color: colors.textPrimary }}>
                      {post.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </StorefrontSection>
        )}

        <section className="py-10 md:py-12 mb-6">
          <div className="rounded-2xl p-6 md:p-10 text-center cosmetic-newsletter">
            <h2 className="text-lg md:text-xl font-bold mb-2 cosmetic-display-title" style={{ color: colors.primary }}>
              Join our beauty community
            </h2>
            <p className="text-sm mb-5 max-w-md mx-auto" style={{ color: colors.textMuted }}>
              Get exclusive offers, new arrivals, and skincare tips in your inbox.
            </p>
            <form
              className="flex flex-col sm:flex-row gap-2 max-w-md mx-auto"
              onSubmit={e => {
                e.preventDefault();
                if (d.newsletterEmail.trim()) d.subscribe.mutate(d.newsletterEmail.trim());
              }}
            >
              <input
                type="email"
                required
                placeholder="Your email address"
                value={d.newsletterEmail}
                onChange={e => d.setNewsletterEmail(e.target.value)}
                className="flex-1 h-11 px-4 rounded-full text-sm border"
                style={{ borderColor: colors.border, backgroundColor: colors.white }}
              />
              <button
                type="submit"
                disabled={d.subscribe.isPending}
                className="h-11 px-8 rounded-full text-xs font-bold uppercase tracking-wider"
                style={{ backgroundColor: colors.primary, color: colors.white }}
              >
                Subscribe
              </button>
            </form>
          </div>
        </section>

        {d.faqEntries.length > 0 && (
          <section className="pb-14">
            <h2 className="text-xl font-bold mb-6 text-center cosmetic-display-title" style={{ color: colors.primary }}>
              Beauty FAQ
            </h2>
            <ul className="max-w-2xl mx-auto space-y-2">
              {d.faqEntries.slice(0, 5).map(item => {
                const open = d.openFaqId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="w-full flex items-center justify-between gap-3 text-left rounded-xl px-4 py-3.5 bg-white border transition-colors"
                      style={{
                        borderColor: open ? colors.primary : colors.border,
                        backgroundColor: open ? colors.primaryLight : colors.white,
                      }}
                      onClick={() => d.setOpenFaqId(open ? null : item.id)}
                    >
                      <span className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                        {item.question}
                      </span>
                      <ChevronDown
                        size={18}
                        className="flex-shrink-0 transition-transform"
                        style={{ color: colors.primary, transform: open ? "rotate(180deg)" : undefined }}
                      />
                    </button>
                    {open && (
                      <p className="text-sm px-4 py-3 leading-relaxed" style={{ color: colors.textMuted }}>
                        {item.answer}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </WebsiteLayout>
  );
};

export default CosmeticHomePage;
