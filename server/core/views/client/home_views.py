"""Storefront / public API (function-based). Prefix: /api/ — see dynamic.md."""
from __future__ import annotations

import csv
from decimal import ROUND_HALF_UP
from decimal import Decimal
from io import StringIO

from django.conf import settings as django_settings
from django.db.models import Case, Count, IntegerField, Q, Value, When
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.html import strip_tags
from django.utils import timezone
from django.utils.html import escape
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.flash_pricing import apply_flash_discount_to_base, flash_pivot_map_for_request
from core.api_json import (
    _abs_media,
    _product_primary_image,
    banner_dict,
    blog_post_detail_dict,
    blog_post_list_dict,
    brand_dict,
    category_dict,
    flash_deal_active_dict,
    location_dict,
    page_public_dict,
    product_detail_dict,
    product_list_dict,
    product_review_aggregate,
    product_review_public_dict,
    setting_public_dict,
    feature_setting_dict,
    shipping_place_dict,
    faq_public_dict,
)
from core.models import (
    Banner,
    FeatureSetting,
    BlogPost,
    Brand,
    Category,
    ContactMessage,
    FaqEntry,
    FlashDeal,
    Location,
    Order,
    OrderItem,
    Page,
    Product,
    ProductInquiry,
    ProductReview,
    Setting,
    ShippingPlace,
    Subscriber,
)

META_CATALOG_CURRENCY = "NPR"


def _meta_catalog_storefront_base(request) -> str:
    storefront = (getattr(django_settings, "STOREFRONT_PUBLIC_URL", None) or "").strip().rstrip("/")
    if not storefront:
        storefront = request.build_absolute_uri("/").rstrip("/")
    return storefront


def _iso_lastmod(value) -> str:
    if not value:
        return ""
    try:
        return value.date().isoformat()
    except Exception:
        return ""


def _sitemap_entry(loc: str, lastmod: str = "", changefreq: str = "daily", priority: str = "0.7") -> str:
    parts = [f"<loc>{escape(loc)}</loc>"]
    if lastmod:
        parts.append(f"<lastmod>{escape(lastmod)}</lastmod>")
    parts.append(f"<changefreq>{escape(changefreq)}</changefreq>")
    parts.append(f"<priority>{escape(priority)}</priority>")
    return "<url>" + "".join(parts) + "</url>"


def iter_meta_catalog_product_rows(request):
    """Yield one dict per active product for Meta/Google-style catalog feeds (CSV or RSS XML)."""
    storefront = _meta_catalog_storefront_base(request)
    fp_map = flash_pivot_map_for_request(request)

    def quant(d: Decimal) -> Decimal:
        return d.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    qs = (
        Product.objects.filter(is_active=True)
        .select_related("brand", "category")
        .prefetch_related("images")
        .order_by("id")
    )
    for p in qs:
        imgs = list(p.images.order_by("-is_main", "id"))
        image_urls: list[str] = []
        for im in imgs:
            u = (_abs_media(request, im.image_url) if im else "") or ""
            if u and u not in image_urls:
                image_urls.append(u)
        image_url = image_urls[0] if image_urls else ""
        additional_image_links = image_urls[1:11]

        availability = "in stock" if int(p.stock or 0) > 0 else "out of stock"
        regular = quant(p.price)
        frow = fp_map.get(p.id)
        if frow is not None:
            effective = quant(apply_flash_discount_to_base(p.price, frow.discount_type, frow.discount_value))
        else:
            effective = quant(p.final_price)
        if effective < regular:
            price_str = f"{regular} {META_CATALOG_CURRENCY}"
            sale_str = f"{effective} {META_CATALOG_CURRENCY}"
        else:
            price_str = f"{effective} {META_CATALOG_CURRENCY}"
            sale_str = ""

        rating_avg, review_count = product_review_aggregate(p.id)
        description = strip_tags((p.meta_description or p.short_description or p.description or p.name) or "").strip()
        if not description:
            description = p.name
        sku = (p.sku or "").strip()
        yield {
            "id": f"product-{p.id}",
            "title": p.name.strip() or f"Product {p.id}",
            "description": description[:5000],
            "availability": availability,
            "condition": "new",
            "price": price_str,
            "link": f"{storefront}/product/{p.slug}",
            "image_link": image_url,
            "additional_image_links": additional_image_links,
            "brand": (p.brand.name if p.brand_id and p.brand else "").strip(),
            "category_slug": (p.category.slug if p.category_id and p.category else "").strip(),
            "category_name": (p.category.name if p.category_id and p.category else "").strip(),
            "sale_price": sale_str,
            "mpn": sku,
            "stock_quantity": str(int(p.stock or 0)),
            "updated_at": p.updated_at.isoformat() if getattr(p, "updated_at", None) else "",
            "rating": str(rating_avg),
            "review_count": str(review_count),
        }


@api_view(["GET"])
@permission_classes([AllowAny])
def sitemap_xml(request):
    storefront = _meta_catalog_storefront_base(request)
    urls: list[str] = [
        _sitemap_entry(f"{storefront}/", changefreq="daily", priority="1.0"),
        _sitemap_entry(f"{storefront}/blog", changefreq="daily", priority="0.8"),
        _sitemap_entry(f"{storefront}/flash-deals", changefreq="hourly", priority="0.8"),
        _sitemap_entry(f"{storefront}/brands", changefreq="weekly", priority="0.6"),
        _sitemap_entry(f"{storefront}/contact", changefreq="monthly", priority="0.5"),
        _sitemap_entry(f"{storefront}/locations", changefreq="monthly", priority="0.5"),
    ]

    for c in Category.objects.filter(status=True).only("slug", "updated_at"):
        urls.append(
            _sitemap_entry(
                f"{storefront}/category/{c.slug}",
                lastmod=_iso_lastmod(getattr(c, "updated_at", None)),
                changefreq="daily",
                priority="0.8",
            )
        )
    for p in Product.objects.filter(is_active=True).only("slug", "updated_at"):
        urls.append(
            _sitemap_entry(
                f"{storefront}/product/{p.slug}",
                lastmod=_iso_lastmod(getattr(p, "updated_at", None)),
                changefreq="daily",
                priority="0.9",
            )
        )
    for post in BlogPost.objects.filter(status=True).only("slug", "updated_at"):
        urls.append(
            _sitemap_entry(
                f"{storefront}/blog/{post.slug}",
                lastmod=_iso_lastmod(getattr(post, "updated_at", None)),
                changefreq="weekly",
                priority="0.7",
            )
        )
    for page in Page.objects.filter(status=True).only("slug", "updated_at"):
        urls.append(
            _sitemap_entry(
                f"{storefront}/page/{page.slug}",
                lastmod=_iso_lastmod(getattr(page, "updated_at", None)),
                changefreq="monthly",
                priority="0.5",
            )
        )

    xml_text = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        + "".join(urls)
        + "</urlset>"
    )
    response = HttpResponse(xml_text, content_type="application/xml; charset=utf-8")
    response["Cache-Control"] = "public, max-age=900"
    return response


# When `search` is used, products in these categories rank first (then others).
_MOBILE_CATEGORY_FIRST_Q = (
    Q(category__slug__in=("mobile", "mobiles"))
    | Q(category__name__iexact="Mobile")
    | Q(category__name__iexact="Mobiles")
    | Q(subcategory__slug__in=("mobile", "mobiles", "mobile-phones"))
    | Q(subcategory__name__iexact="Mobile Phones")
)


def _get_or_create_setting() -> Setting:
    s = Setting.objects.first()
    if s:
        return s
    return Setting.objects.create(site_name="Ecommerce Store")


@api_view(["GET"])
@permission_classes([AllowAny])
def public_settings(request):
    s = _get_or_create_setting()
    return Response(setting_public_dict(request, s))


@api_view(["GET"])
@permission_classes([AllowAny])
def feature_settings_list(request):
    rows = FeatureSetting.objects.all().order_by("model_name")
    return Response([feature_setting_dict(fs) for fs in rows])


@api_view(["GET"])
@permission_classes([AllowAny])
def category_list(request):
    qs = Category.objects.filter(status=True).annotate(products_count=Count("products", filter=Q(products__is_active=True)))
    data = [category_dict(request, c, c.products_count) for c in qs]
    return Response(data)


@api_view(["GET"])
@permission_classes([AllowAny])
def category_detail(request, slug: str):
    c = get_object_or_404(Category, slug=slug, status=True)
    cnt = c.products.filter(is_active=True).count()
    return Response(category_dict(request, c, cnt))


@api_view(["GET"])
@permission_classes([AllowAny])
def brand_list(request):
    qs = Brand.objects.all().order_by("name")
    return Response([brand_dict(request, b) for b in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def banner_list(request):
    position = request.GET.get("position")
    qs = Banner.objects.filter(is_active=True).order_by("id")
    if position:
        qs = qs.filter(position=position)
    return Response([banner_dict(request, b) for b in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def product_list(request):
    qs = (
        Product.objects.filter(is_active=True)
        .select_related("category", "subcategory", "brand", "free_product")
        .prefetch_related("images", "free_product__images")
    )

    if slug := request.GET.get("category"):
        qs = qs.filter(category__slug=slug)
    if slug := request.GET.get("subcategory"):
        qs = qs.filter(subcategory__slug=slug)
    if slug := request.GET.get("child_category"):
        qs = qs.filter(child_category__slug=slug)
    if slug := request.GET.get("brand"):
        qs = qs.filter(brand__slug=slug)
    if request.GET.get("is_featured") in ("1", "true", "True"):
        qs = qs.filter(is_featured=True)
    if request.GET.get("is_launch") in ("1", "true", "True"):
        qs = qs.filter(is_launch=True)
    search_active = False
    if q := request.GET.get("search", "").strip():
        search_active = True
        # Storefront search: product name, primary category name, brand name only (not SKU/description).
        qs = qs.filter(
            Q(name__icontains=q) | Q(category__name__icontains=q) | Q(brand__name__icontains=q)
        )
        qs = qs.annotate(
            _search_mobile_first=Case(
                When(_MOBILE_CATEGORY_FIRST_Q, then=Value(0)),
                default=Value(1),
                output_field=IntegerField(),
            )
        )
    if request.GET.get("emi_eligible") in ("1", "true", "True"):
        qs = qs.filter(emi_eligible=True)

    if v := request.GET.get("min_price"):
        try:
            qs = qs.filter(price__gte=Decimal(v))
        except Exception:
            pass
    if v := request.GET.get("max_price"):
        try:
            qs = qs.filter(price__lte=Decimal(v))
        except Exception:
            pass

    ordering = request.GET.get("ordering", "")
    allowed = {
        "name": "name",
        "-name": "-name",
        "price": "price",
        "-price": "-price",
        "created_at": "created_at",
        "-created_at": "-created_at",
    }
    if search_active:
        tail = allowed[ordering] if ordering in allowed else "-created_at"
        qs = qs.order_by("_search_mobile_first", tail)
    elif ordering in allowed:
        qs = qs.order_by(allowed[ordering])
    else:
        qs = qs.order_by("-created_at")

    if raw_limit := request.GET.get("limit"):
        try:
            lim = int(raw_limit)
            if 1 <= lim <= 50:
                qs = qs[:lim]
        except ValueError:
            pass

    data = [product_list_dict(request, p) for p in qs]
    return Response(data)


@api_view(["GET"])
@permission_classes([AllowAny])
def meta_catalog_export(request):
    """
    Export active products as a Meta-compatible CSV feed.

    This endpoint is intentionally public so Meta can fetch it without auth.
    """
    out = StringIO()
    writer = csv.writer(out)
    writer.writerow(
        [
            "id",
            "title",
            "description",
            "availability",
            "condition",
            "price",
            "link",
            "image_link",
            "brand",
            "product_type",
            "sale_price",
            "quantity_to_sell_on_facebook",
            "custom_label_0",
            "custom_label_1",
            "custom_number_0",
            "custom_number_1",
        ]
    )
    for row in iter_meta_catalog_product_rows(request):
        writer.writerow(
            [
                row["id"],
                row["title"],
                row["description"],
                row["availability"],
                row["condition"],
                row["price"],
                row["link"],
                row["image_link"],
                row["brand"],
                row["category_name"],
                row["sale_price"],
                row["stock_quantity"],
                row["category_slug"],
                row["updated_at"],
                row["rating"],
                row["review_count"],
            ]
        )
    csv_text = out.getvalue()
    response = HttpResponse(csv_text, content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = 'inline; filename="meta-catalog-export.csv"'
    response["Cache-Control"] = "public, max-age=300"
    return response


@api_view(["GET"])
@permission_classes([AllowAny])
def meta_catalog_export_json(request):
    """
    Export active products as JSON feed rows.

    Useful for custom integrations and systems that prefer JSON over CSV/XML.
    """
    rows = list(iter_meta_catalog_product_rows(request))
    payload = {
        "format": "merchant-feed-json-v1",
        "currency": META_CATALOG_CURRENCY,
        "count": len(rows),
        "items": rows,
    }
    response = Response(payload)
    response["Cache-Control"] = "public, max-age=300"
    return response


@api_view(["GET"])
@permission_classes([AllowAny])
def meta_catalog_export_xml(request):
    """
    Google Merchant Center primary feed: RSS 2.0 with ``http://base.google.com/ns/1.0``.

    Register the feed URL in Merchant Center (Scheduled fetch). Same rows as ``meta_catalog_export``.
    """
    site = _get_or_create_setting()
    storefront = _meta_catalog_storefront_base(request)
    channel_title = escape((site.site_name or "Product catalog").strip() or "Product catalog")
    channel_link = escape(storefront)
    parts: list[str] = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
        "<channel>",
        f"<title>{channel_title}</title>",
        f"<link>{channel_link}</link>",
        f"<description>{channel_title}</description>",
    ]
    for row in iter_meta_catalog_product_rows(request):
        parts.append("<item>")
        parts.append(f"<g:id>{escape(row['id'])}</g:id>")
        parts.append(f"<g:title>{escape(row['title'])}</g:title>")
        parts.append(f"<g:description>{escape(row['description'])}</g:description>")
        parts.append(f"<g:availability>{escape(row['availability'])}</g:availability>")
        parts.append(f"<g:condition>{escape(row['condition'])}</g:condition>")
        parts.append(f"<g:price>{escape(row['price'])}</g:price>")
        parts.append(f"<g:link>{escape(row['link'])}</g:link>")
        if row["image_link"]:
            parts.append(f"<g:image_link>{escape(row['image_link'])}</g:image_link>")
        for extra in row.get("additional_image_links") or []:
            if extra:
                parts.append(f"<g:additional_image_link>{escape(extra)}</g:additional_image_link>")
        if row["brand"]:
            parts.append(f"<g:brand>{escape(row['brand'])}</g:brand>")
        if row.get("mpn"):
            parts.append(f"<g:mpn>{escape(row['mpn'])}</g:mpn>")
        if row["category_name"]:
            parts.append(f"<g:product_type>{escape(row['category_name'])}</g:product_type>")
        if row["sale_price"]:
            parts.append(f"<g:sale_price>{escape(row['sale_price'])}</g:sale_price>")
        if row["stock_quantity"]:
            parts.append(f"<g:quantity_to_sell_on_facebook>{escape(row['stock_quantity'])}</g:quantity_to_sell_on_facebook>")
        if row["category_slug"]:
            parts.append(f"<g:custom_label_0>{escape(row['category_slug'])}</g:custom_label_0>")
        if row["updated_at"]:
            parts.append(f"<g:custom_label_1>{escape(row['updated_at'])}</g:custom_label_1>")
        if row["rating"]:
            parts.append(f"<g:custom_number_0>{escape(row['rating'])}</g:custom_number_0>")
        if row["review_count"]:
            parts.append(f"<g:custom_number_1>{escape(row['review_count'])}</g:custom_number_1>")
        parts.append("</item>")
    parts.extend(["</channel>", "</rss>"])
    xml_text = "".join(parts)
    response = HttpResponse(xml_text, content_type="application/xml; charset=utf-8")
    response["Content-Disposition"] = 'inline; filename="meta-catalog-export.xml"'
    response["Cache-Control"] = "public, max-age=300"
    return response


@api_view(["GET"])
@permission_classes([AllowAny])
def product_detail(request, slug: str):
    p = get_object_or_404(
        Product.objects.select_related(
            "category", "subcategory", "child_category", "brand", "free_product"
        ).prefetch_related("images", "free_product__images"),
        slug=slug,
        is_active=True,
    )
    return Response(product_detail_dict(request, p, bump_views=True))


@api_view(["GET"])
@permission_classes([AllowAny])
def product_frequently_bought_together(request, slug: str):
    """Products that appear on the same orders as this item, with brand/category fallbacks."""
    p = get_object_or_404(
        Product.objects.select_related("category", "brand"),
        slug=slug,
        is_active=True,
    )
    max_items = 4
    non_cancelled = [
        Order.OrderStatusChoices.PENDING,
        Order.OrderStatusChoices.PROCESSING,
        Order.OrderStatusChoices.DELIVERED,
        Order.OrderStatusChoices.COMPLETED,
    ]
    order_ids = OrderItem.objects.filter(product_id=p.id).values("order_id")
    freq_rows = (
        OrderItem.objects.filter(order_id__in=order_ids, order__order_status__in=non_cancelled)
        .exclude(product_id=p.id)
        .exclude(product__isnull=True)
        .filter(product__is_active=True)
        .values("product_id")
        .annotate(freq=Count("id"))
        .order_by("-freq")[:24]
    )
    ordered_ids: list[int] = []
    seen: set[int] = {p.id}
    for row in freq_rows:
        pid = int(row["product_id"])
        if pid in seen:
            continue
        seen.add(pid)
        ordered_ids.append(pid)
        if len(ordered_ids) >= max_items:
            return Response(_products_ordered_by_id_list(request, ordered_ids))

    base = Product.objects.filter(is_active=True).select_related("category", "brand", "free_product").prefetch_related(
        "images", "free_product__images"
    )

    need = max_items - len(ordered_ids)
    if need > 0 and p.brand_id:
        for row in base.filter(brand_id=p.brand_id).exclude(id__in=seen).order_by("-created_at").values("id")[:need]:
            pid = int(row["id"])
            if pid in seen:
                continue
            seen.add(pid)
            ordered_ids.append(pid)
            if len(ordered_ids) >= max_items:
                break
        need = max_items - len(ordered_ids)

    if need > 0 and p.category_id:
        for row in (
            base.filter(category_id=p.category_id).exclude(id__in=seen).order_by("-created_at").values("id")[:need]
        ):
            pid = int(row["id"])
            if pid in seen:
                continue
            seen.add(pid)
            ordered_ids.append(pid)
            if len(ordered_ids) >= max_items:
                break

    return Response(_products_ordered_by_id_list(request, ordered_ids[:max_items]))


def _products_ordered_by_id_list(request, id_list: list[int]) -> list:
    if not id_list:
        return []
    whens = [When(pk=pk, then=Value(pos)) for pos, pk in enumerate(id_list)]
    qs = (
        Product.objects.filter(id__in=id_list, is_active=True)
        .select_related("category", "brand", "free_product")
        .prefetch_related("images", "free_product__images")
        .order_by(Case(*whens, output_field=IntegerField()))
    )
    return [product_list_dict(request, x) for x in qs]


def product_share_landing(request, slug: str):
    """HTML with Open Graph / Twitter meta for social crawlers; redirects humans to the SPA product URL."""
    p = get_object_or_404(
        Product.objects.select_related("category", "brand").prefetch_related("images"),
        slug=slug,
        is_active=True,
    )
    site = _get_or_create_setting()
    storefront = (getattr(django_settings, "STOREFRONT_PUBLIC_URL", None) or "").strip().rstrip("/")
    if not storefront:
        storefront = "http://127.0.0.1:8080"
    spa_url = f"{storefront}/product/{p.slug}"
    share_self = request.build_absolute_uri(request.get_full_path())

    primary = _product_primary_image(p)
    image_url = (_abs_media(request, primary.image_url) if primary else None) or ""
    if not image_url:
        image_url = _abs_media(request, site.site_logo) or _abs_media(request, site.cover_image) or ""

    title = (p.meta_title or "").strip() or p.name
    raw_desc = (p.meta_description or "").strip() or (p.short_description or "").strip() or p.name
    desc = raw_desc[:500]

    og_title = escape(title)
    og_desc = escape(desc)
    og_image = escape(image_url) if image_url else ""
    og_site = escape(site.site_name or "Store")

    img_tags = ""
    if og_image:
        img_tags = f"""
    <meta property="og:image" content="{og_image}" />
    <meta property="og:image:secure_url" content="{og_image}" />
    <meta name="twitter:image" content="{og_image}" />"""

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{og_title}</title>
    <meta name="description" content="{og_desc}" />
    <link rel="canonical" href="{escape(spa_url)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="{og_title}" />
    <meta property="og:description" content="{og_desc}" />
    <meta property="og:url" content="{escape(share_self)}" />
    <meta property="og:site_name" content="{og_site}" />{img_tags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{og_title}" />
    <meta name="twitter:description" content="{og_desc}" />
    <meta http-equiv="refresh" content="0;url={escape(spa_url)}" />
</head>
<body style="font-family:system-ui,sans-serif;padding:2rem;color:#333">
    <p>Opening product…</p>
    <p><a href="{escape(spa_url)}">Continue to store</a></p>
</body>
</html>"""
    return HttpResponse(html, content_type="text/html; charset=utf-8")


def blog_post_share_landing(request, slug: str):
    """HTML with Open Graph meta (featured image) for social crawlers; redirects humans to the SPA blog URL."""
    post = get_object_or_404(
        BlogPost.objects.select_related("category"),
        slug=slug,
        status=True,
    )
    site = _get_or_create_setting()
    storefront = (getattr(django_settings, "STOREFRONT_PUBLIC_URL", None) or "").strip().rstrip("/")
    if not storefront:
        storefront = "http://127.0.0.1:8080"
    spa_url = f"{storefront}/blog/{post.slug}"
    share_self = request.build_absolute_uri(request.get_full_path())

    image_url = _abs_media(request, post.featured_image) or ""
    if not image_url:
        image_url = _abs_media(request, site.site_logo) or _abs_media(request, site.cover_image) or ""

    title = (post.meta_title or "").strip() or post.title
    raw_desc = (post.meta_description or "").strip() or (post.excerpt or "").strip() or post.title
    desc = raw_desc[:500]

    og_title = escape(title)
    og_desc = escape(desc)
    og_image = escape(image_url) if image_url else ""
    og_site = escape(site.site_name or "Store")

    img_tags = ""
    if og_image:
        img_tags = f"""
    <meta property="og:image" content="{og_image}" />
    <meta property="og:image:secure_url" content="{og_image}" />
    <meta name="twitter:image" content="{og_image}" />"""

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{og_title}</title>
    <meta name="description" content="{og_desc}" />
    <link rel="canonical" href="{escape(spa_url)}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="{og_title}" />
    <meta property="og:description" content="{og_desc}" />
    <meta property="og:url" content="{escape(share_self)}" />
    <meta property="og:site_name" content="{og_site}" />{img_tags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{og_title}" />
    <meta name="twitter:description" content="{og_desc}" />
    <meta http-equiv="refresh" content="0;url={escape(spa_url)}" />
</head>
<body style="font-family:system-ui,sans-serif;padding:2rem;color:#333">
    <p>Opening article…</p>
    <p><a href="{escape(spa_url)}">Continue to blog</a></p>
</body>
</html>"""
    return HttpResponse(html, content_type="text/html; charset=utf-8")


@api_view(["GET"])
@permission_classes([AllowAny])
def flash_deals_active(request):
    now = timezone.now()
    deal = (
        FlashDeal.objects.filter(start_time__lte=now, end_time__gte=now).order_by("-start_time").first()
    )
    if not deal:
        return Response(None)
    return Response(flash_deal_active_dict(request, deal))


@api_view(["GET"])
@permission_classes([AllowAny])
def shipping_place_list(request):
    qs = ShippingPlace.objects.filter(status=True).order_by("place")
    return Response([shipping_place_dict(sp) for sp in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def blog_post_list(request):
    qs = (
        BlogPost.objects.filter(status=True)
        .select_related("category")
        .order_by("-published_at", "-created_at")[:100]
    )
    return Response([blog_post_list_dict(request, p) for p in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def faq_list(request):
    qs = FaqEntry.objects.filter(is_active=True).order_by("position", "id")
    return Response([faq_public_dict(request, f) for f in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def location_list(request):
    qs = Location.objects.all().order_by("name")
    return Response([location_dict(request, loc) for loc in qs])


@api_view(["POST"])
@permission_classes([AllowAny])
def contact_message_create(request):
    name = (request.data.get("name") or "").strip()
    email = (request.data.get("email") or "").strip()
    message = (request.data.get("message") or "").strip()
    if not name or not email or not message:
        return Response(
            {"detail": "name, email, and message are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    phone = (request.data.get("phone") or "").strip()
    subject = (request.data.get("subject") or "").strip()
    cm = ContactMessage.objects.create(name=name, email=email, phone=phone, subject=subject, message=message)
    return Response({"id": cm.id, "detail": "Message received."}, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([AllowAny])
def blog_post_detail(request, slug: str):
    post = get_object_or_404(
        BlogPost.objects.select_related("category"),
        slug=slug,
        status=True,
    )
    post.increment_views()
    return Response(blog_post_detail_dict(request, post))


@api_view(["GET"])
@permission_classes([AllowAny])
def page_list(request):
    qs = Page.objects.filter(status=True).prefetch_related("products", "products__images").order_by("position", "title")
    if request.GET.get("footer") in ("1", "true", "True"):
        qs = qs.filter(in_footer=True)
    if request.GET.get("header") in ("1", "true", "True"):
        qs = qs.filter(in_header=True)
    return Response([page_public_dict(request, p) for p in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def page_detail(request, slug: str):
    p = get_object_or_404(Page.objects.prefetch_related("products", "products__images"), slug=slug, status=True)
    return Response(page_public_dict(request, p))


@api_view(["POST"])
@permission_classes([AllowAny])
def subscriber_create(request):
    email = (request.data.get("email") or "").strip().lower()
    if not email:
        return Response({"detail": "email required."}, status=status.HTTP_400_BAD_REQUEST)
    sub, created = Subscriber.objects.get_or_create(email=email, defaults={"status": True})
    code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return Response({"id": sub.id, "created": created}, status=code)


@api_view(["GET"])
@permission_classes([AllowAny])
def product_reviews_public(request, product_id: int):
    qs = (
        ProductReview.objects.filter(product_id=product_id, is_approved=True)
        .select_related("customer")
        .order_by("-created_at")[:100]
    )
    return Response([product_review_public_dict(request, r) for r in qs])


def _product_inquiry_public_dict(inq: ProductInquiry) -> dict:
    return {
        "id": inq.id,
        "name": inq.name,
        "question": inq.question,
        "answer": inq.answer,
        "answeredAt": inq.answered_at.isoformat() if inq.answered_at else "",
        "createdAt": inq.created_at.isoformat(),
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def product_inquiries_public(request, product_id: int):
    """Public Q&A: only published inquiries that have an admin answer."""
    qs = (
        ProductInquiry.objects.filter(product_id=product_id, is_public=True)
        .exclude(answer="")
        .order_by("-answered_at", "-created_at")[:100]
    )
    return Response([_product_inquiry_public_dict(inq) for inq in qs])


@api_view(["POST"])
@permission_classes([AllowAny])
def product_inquiry_create(request, product_id: int):
    product = get_object_or_404(Product, pk=product_id, is_active=True)
    name = (request.data.get("name") or "").strip()
    email = (request.data.get("email") or "").strip()
    question = (request.data.get("question") or "").strip()
    phone = (request.data.get("phone") or "").strip()
    if not name or not email or not question:
        return Response(
            {"detail": "name, email, and question are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if "@" not in email or "." not in email.split("@", 1)[-1]:
        return Response({"detail": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)
    if len(question) > 4000:
        question = question[:4000]

    user = request.user if getattr(request, "user", None) and request.user.is_authenticated else None
    inq = ProductInquiry.objects.create(
        product=product,
        customer=user,
        name=name[:120],
        email=email[:254],
        phone=phone[:30],
        question=question,
    )
    return Response(
        {"id": inq.id, "detail": "Your question was sent. We'll reply by email."},
        status=status.HTTP_201_CREATED,
    )
