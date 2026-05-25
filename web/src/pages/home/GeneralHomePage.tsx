import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Send } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import ProductCard from "@/components/shared/ProductCard";
import PreferredGoogleSourceCard from "@/components/shared/PreferredGoogleSourceCard";
import colors from "@/constants/colors";
import { CountdownTimer, HeroSlider, ScrollingBanner, TrustBadges } from "@/pages/home/homeShared";
import { useHomepageData } from "@/pages/home/useHomepageData";

const GeneralHomePage = () => {
  const d = useHomepageData();

  return (
    <WebsiteLayout>
      <ScrollingBanner text={d.scrollText} bgColor={d.scrollTextBgColor} />
      <HeroSlider banners={d.bannerSlides} />

      <div className="max-w-[1280px] mx-auto px-4">
        <TrustBadges freeShippingAboveLabel={d.freeShippingAboveLabel} />

        <section className="py-8 md:py-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>
              Shop by Category
            </h2>
            <Link to="/category/all" className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: colors.primary }}>
              See all <ArrowRight size={14} />
            </Link>
          </div>
          {d.categories.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>No categories yet.</p>
          ) : (
            <div className="flex justify-start items-start gap-4 overflow-x-auto scrollbar-hidden pb-2 -mx-1 px-1">
              {d.categories.map(cat => (
                <Link key={cat.id} to={`/category/${cat.slug}`} className="group flex flex-shrink-0 flex-col items-center text-center min-w-[88px] max-w-[160px]">
                  <div className="h-[68px] w-[68px] sm:h-[76px] sm:w-[76px] md:h-[84px] md:w-[84px] overflow-hidden rounded-xl">
                    <img src={cat.image || "/placeholder.svg"} alt={cat.name} className="w-full h-full object-cover grayscale transition-[filter] duration-300 ease-in-out group-hover:grayscale-0" loading="lazy" />
                  </div>
                  <p className="mt-3 text-[10px] sm:text-[11px] md:text-xs font-medium leading-tight tracking-wide uppercase" style={{ color: colors.textPrimary }}>{cat.name}</p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="py-8 md:py-10 section-alt -mx-4 px-4 md:rounded-2xl">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>Featured Products</h2>
            <Link to="/category/all" className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: colors.primary }}>
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {d.featuredProducts.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>No featured products.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
              {d.featuredProducts.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
        </section>

        <div className="relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2">
          <ScrollingBanner text={d.scrollText} bgColor={d.scrollTextBgColor} />
        </div>

        <section className="py-8 md:py-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>Latest Arrivals</h2>
            <Link to="/category/all" className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: colors.primary }}>
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {d.latestProducts.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>No new launches yet.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
              {d.latestProducts.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
        </section>

        {d.showFlashDeal && (
          <section className="py-8 md:py-10">
            <div className="rounded-2xl p-5 md:p-8 shadow-banner" style={{ background: `linear-gradient(135deg, ${colors.secondary} 0%, ${colors.primaryDark} 100%)` }}>
              <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <div className="flex items-center gap-4 flex-wrap">
                  <h2 className="text-lg md:text-xl font-bold" style={{ color: colors.white }}>⚡ {d.flashDeal.title}</h2>
                  <CountdownTimer endTime={d.flashDeal.endTime} />
                </div>
                <Link to="/flash-deals" className="text-sm font-medium transition-colors hover:opacity-80" style={{ color: colors.primaryLight }}>
                  View All
                </Link>
              </div>
              {d.flashDeal.products.length === 0 ? (
                <p className="text-sm" style={{ color: colors.gray400 }}>No active flash sale.</p>
              ) : (
                <div className="flex gap-4 md:gap-5 overflow-x-auto scrollbar-hidden pb-2">
                  {d.flashDeal.products.map(p => (
                    <div key={p.id} className="flex-shrink-0 w-[200px] md:w-[240px]">
                      <ProductCard product={p} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {d.showBrands && (
          <section className="py-8 md:py-10 section-alt -mx-4 px-4 md:rounded-2xl" aria-labelledby="home-brands-heading">
            <h2 id="home-brands-heading" className="text-xl md:text-2xl font-bold mb-6" style={{ color: colors.textPrimary }}>Top Brands</h2>
            {d.brandsWithLogos.length === 0 ? (
              <p className="text-sm" style={{ color: colors.textMuted }}>{d.brands.length === 0 ? "No brands yet." : "No brand logos to show yet."}</p>
            ) : (
              <div className="overflow-hidden group/marquee py-1" style={{ maskImage: "linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)" }}>
                <div className="flex w-max items-center gap-12 md:gap-16 px-4 md:px-8 py-4 group-hover/marquee:[animation-play-state:paused]" style={{ animation: `marquee ${d.brandMarqueeDurationSec}s linear infinite` }}>
                  {d.brandMarqueeItems.map((b, i) => (
                    <Link key={`${b.id}-${i}`} to={`/brand/${b.slug}`} aria-label={b.name} className="group block h-16 w-28 shrink-0 overflow-hidden rounded-lg md:h-[72px] md:w-32">
                      <img src={b.image!} alt="" className="w-full h-full object-cover grayscale transition-[filter] duration-300 ease-out group-hover:grayscale-0" loading="lazy" draggable={false} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {d.showBlog && (
          <section className="py-8 md:py-10">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg md:text-xl font-bold" style={{ color: colors.textPrimary }}>{d.blogSectionTitle}</h2>
              <Link to="/blog" className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: colors.primary }}>
                Read more <ArrowRight size={14} />
              </Link>
            </div>
            {d.blogPosts.length === 0 ? (
              <p className="text-sm" style={{ color: colors.textMuted }}>No blog posts yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {d.blogPosts.slice(0, 3).map(post => (
                  <Link key={post.id} to={`/blog/${post.slug}`} className="rounded-2xl overflow-hidden group shadow-premium hover:shadow-premium-lg transition-all duration-300 hover:-translate-y-1" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                    {post.featuredImage && (
                      <div className="aspect-[16/9] overflow-hidden">
                        <img src={post.featuredImage} alt={post.featuredImageAlt || post.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                      </div>
                    )}
                    <div className="p-3.5">
                      {post.categoryName && (
                        <span className="text-[10px] px-2 py-0.5 rounded-lg font-medium" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>{post.categoryName}</span>
                      )}
                      <h3 className="text-sm font-semibold mt-2 mb-1 line-clamp-1" style={{ color: colors.textPrimary }}>{post.title}</h3>
                      <p className="text-xs line-clamp-1" style={{ color: colors.textMuted }}>{post.publishedAt} · {post.readingTime} min</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="py-8 md:py-10" aria-labelledby="home-faq-contact-heading">
          <h2 id="home-faq-contact-heading" className="text-xl md:text-2xl font-bold mb-6" style={{ color: colors.textPrimary }}>Questions & contact</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 items-start">
            <div className="rounded-2xl p-5 md:p-6 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <h3 className="text-lg font-semibold mb-4" style={{ color: colors.textPrimary }}>Frequently asked questions</h3>
              {d.faqEntries.length === 0 ? (
                <p className="text-sm" style={{ color: colors.textMuted }}>No questions have been published yet.</p>
              ) : (
                <ul className="space-y-2">
                  {d.faqEntries.map(item => {
                    const open = d.openFaqId === item.id;
                    return (
                      <li key={item.id}>
                        <button type="button" className="w-full flex items-center justify-between gap-3 text-left rounded-xl px-3.5 py-3 transition-colors" style={{ backgroundColor: open ? colors.primaryLight : colors.gray50, border: `1px solid ${open ? colors.primary : colors.border}` }} aria-expanded={open} onClick={() => d.setOpenFaqId(open ? null : item.id)}>
                          <span className="text-sm font-medium" style={{ color: colors.textPrimary }}>{item.question}</span>
                          <ChevronDown size={18} className="flex-shrink-0 transition-transform duration-200" style={{ color: colors.primary, transform: open ? "rotate(180deg)" : undefined }} />
                        </button>
                        {open && <p className="text-sm px-3.5 pt-2 pb-1 leading-relaxed" style={{ color: colors.textSecondary }}>{item.answer}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="rounded-2xl p-5 md:p-6 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <h3 className="text-lg font-semibold mb-1" style={{ color: colors.textPrimary }}>Send us a message</h3>
              <p className="text-xs mb-4" style={{ color: colors.textMuted }}>We will reply as soon as we can.</p>
              {d.contactSent ? (
                <div className="text-center py-8">
                  <p className="text-lg font-medium mb-2" style={{ color: colors.success }}>Message sent!</p>
                  <p className="text-sm" style={{ color: colors.textSecondary }}>We will get back to you soon.</p>
                  <button type="button" className="mt-6 text-sm font-medium underline-offset-2 hover:underline" style={{ color: colors.primary }} onClick={() => { d.setContactSent(false); d.setContactErr(""); }}>Send another message</button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {d.contactErr && <p className="text-sm" style={{ color: colors.error }}>{d.contactErr}</p>}
                  {([{ key: "name", label: "Name", type: "text" }, { key: "email", label: "Email", type: "email" }, { key: "phone", label: "Phone", type: "tel" }, { key: "subject", label: "Subject", type: "text" }] as const).map(f => (
                    <div key={f.key}>
                      <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>{f.label}</label>
                      <input type={f.type} className="w-full h-10 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }} value={d.contactForm[f.key]} onChange={e => d.setContactForm({ ...d.contactForm, [f.key]: e.target.value })} />
                    </div>
                  ))}
                  <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>Message</label>
                    <textarea className="w-full min-h-[120px] px-3 py-2 rounded-xl text-sm resize-y" style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }} value={d.contactForm.message} onChange={e => d.setContactForm({ ...d.contactForm, message: e.target.value })} required />
                  </div>
                  <button type="button" disabled={d.contactSubmitting} className="h-11 px-6 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-60 transition-opacity" style={{ backgroundColor: colors.primary, color: colors.white }} onClick={d.submitHomeContact}>
                    <Send size={16} /> {d.contactSubmitting ? "Sending…" : "Send message"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <PreferredGoogleSourceCard />

        <section className="py-8 md:py-10 mb-6">
          <div className="rounded-2xl p-6 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-banner relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${colors.secondary} 0%, ${colors.primaryDark} 100%)` }}>
            <div className="absolute inset-0 opacity-5" style={{ backgroundImage: `radial-gradient(circle at 30% 50%, ${colors.primary} 0%, transparent 50%)` }} />
            <div className="relative">
              <h2 className="text-xl md:text-2xl font-bold mb-1" style={{ color: colors.white }}>Subscribe to Our Newsletter</h2>
              <p className="text-sm" style={{ color: colors.gray400 }}>Get the latest deals and updates straight to your inbox.</p>
            </div>
            <form className="flex w-full md:w-auto gap-2 relative flex-col sm:flex-row" onSubmit={e => { e.preventDefault(); if (d.newsletterEmail.trim()) d.subscribe.mutate(d.newsletterEmail.trim()); }}>
              <input type="email" required placeholder="Your email" value={d.newsletterEmail} onChange={e => d.setNewsletterEmail(e.target.value)} className="flex-1 md:w-[280px] h-12 px-4 rounded-xl text-sm" style={{ backgroundColor: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.15)", color: colors.white }} />
              <button type="submit" disabled={d.subscribe.isPending} className="h-12 px-6 rounded-xl text-sm font-semibold transition-all duration-300 hover:scale-105 disabled:opacity-60" style={{ backgroundColor: colors.primary, color: colors.white }}>
                {d.subscribe.isPending ? "…" : "Subscribe"}
              </button>
            </form>
            {d.subscribe.isSuccess && <p className="text-xs text-green-400 relative md:absolute md:bottom-2">Thanks for subscribing!</p>}
            {d.subscribe.isError && <p className="text-xs text-red-400 relative">{(d.subscribe.error as Error).message || "Could not subscribe."}</p>}
          </div>
        </section>
      </div>
    </WebsiteLayout>
  );
};

export default GeneralHomePage;
