"""Build API payloads with camelCase keys for the React app (see dynamic.md)."""
from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.conf import settings
from django.db.models import Avg, Count, F, Sum
from django.http import HttpRequest

from core.models import (
    Banner,
    Booking,
    BookingType,
    FeatureSetting,
    BlogCategory,
    BlogPost,
    Brand,
    Cart,
    Category,
    ChildCategory,
    ContactMessage,
    Coupon,
    EmiApplication,
    FaqEntry,
    FlashDeal,
    FlashDealProduct,
    Location,
    Order,
    OrderItem,
    Page,
    PartialPayment,
    PointsTransaction,
    PreBooking,
    Product,
    ProductReview,
    Referral,
    Refund,
    Setting,
    ShippingPlace,
    SubCategory,
    User,
    Wishlist,
)
from core.flash_pricing import apply_flash_discount_to_base, flash_pivot_map_for_request
from core.services.business import order_refund_available


def _money(v: Decimal | int | float | None) -> str:
    if v is None:
        return "0.00"
    d = v if isinstance(v, Decimal) else Decimal(str(v))
    return format(d.quantize(Decimal("0.01")), "f")


COLOR_JSON_KEYS: frozenset[str] = frozenset(
    {
        "primary",
        "primaryHover",
        "primaryLight",
        "primaryDark",
        "secondary",
        "secondaryLight",
        "accent",
        "accentLight",
        "white",
        "gray50",
        "gray100",
        "gray200",
        "gray300",
        "gray400",
        "gray500",
        "gray600",
        "gray700",
        "gray800",
        "gray900",
        "black",
        "success",
        "successLight",
        "freeGiftBannerGradient",
        "warning",
        "warningLight",
        "error",
        "errorLight",
        "info",
        "infoLight",
        "bgPage",
        "bgCard",
        "bgAdminPage",
        "bgAdminSidebar",
        "bgAdminHeader",
        "textPrimary",
        "textSecondary",
        "textMuted",
        "textInverse",
        "textLink",
        "border",
        "borderFocus",
        "overlay",
        "overlayLight",
        "mobileBottomBar",
        "mobileNavActive",
        "mobileNavInactive",
    }
)


def sanitize_color_json(raw: Any) -> dict[str, str]:
    if not isinstance(raw, dict):
        return {}
    out: dict[str, str] = {}
    for key, value in raw.items():
        if key not in COLOR_JSON_KEYS or value is None:
            continue
        text = str(value).strip()
        if text:
            out[key] = text[:240]
    return out


def setting_color_json(s: Setting) -> dict[str, str]:
    stored = s.color_json if isinstance(s.color_json, dict) else {}
    return sanitize_color_json(stored)


def _abs_media(request: HttpRequest, f) -> str | None:
    if not f:
        return None
    try:
        url = f.url
    except ValueError:
        return None
    if url.startswith("http"):
        return url
    return request.build_absolute_uri(url)


def setting_public_dict(request: HttpRequest, s: Setting) -> dict[str, Any]:
    return {
        "siteName": s.site_name,
        "siteMetaDescription": (s.site_meta_description or "").strip(),
        "siteLogo": _abs_media(request, s.site_logo),
        "siteFavicon": _abs_media(request, s.site_favicon),
        "coverImage": _abs_media(request, s.cover_image),
        "scrollingText": s.scrolling_text,
        "scrollingTextBgColor": (s.scrolling_text_bg_color or "").strip(),
        "qrPaymentImage": _abs_media(request, s.qr_payment_image),
        "esewaQr": _abs_media(request, s.esewa_qr),
        "khaltiQr": _abs_media(request, s.khalti_qr),
        "bankQr": _abs_media(request, s.bank_qr),
        "whatsappShareNumber": s.whatsapp_share_number,
        "contactEmail": (s.contact_email or "").strip(),
        "contactAddress": (s.contact_address or "").strip(),
        "mapUrl": (s.map_url or "").strip(),
        "facebookUrl": (s.facebook_url or "").strip(),
        "instagramUrl": (s.instagram_url or "").strip(),
        "youtubeUrl": (s.youtube_url or "").strip(),
        "tiktokUrl": (s.tiktok_url or "").strip(),
        "googleAnalyticsScript": s.google_analytics_script or "",
        "microsoftClarityScript": s.microsoft_clarity_script or "",
        "facebookPixelScript": s.facebook_pixel_script or "",
        "chatbotScript": s.chatbot_script or "",
        "emiEnable": s.emi_enable,
        "emiMinimumAmount": _money(s.emi_minimum_amount),
        "emiInterestRate": _money(s.emi_interest_rate),
        "emiTenureOptions": s.emi_tenure_options or [],
        "emiProcessingFee": _money(s.emi_processing_fee),
        "perReferPoint": s.per_refer_point,
        "perOrderCommission": _money(s.per_order_commission),
        "perOrderPoint": s.per_order_point,
        "applyShareLink": s.apply_share_link or "",
        "freeShippingAbove": _money(s.free_shipping_above),
        "colorJson": setting_color_json(s),
        "storefrontTheme": _storefront_theme_value(s),
        "navTree": _setting_nav_tree(request, s),
    }


def _storefront_theme_value(s: Setting) -> str:
    raw = (getattr(s, "storefront_theme", None) or "general").strip().lower()
    return raw if raw in ("general", "cosmetic") else "general"


def _setting_nav_tree(request: HttpRequest, s: Setting) -> list[dict[str, Any]]:
    from core.nav import get_nav_json, resolve_nav_tree

    return resolve_nav_tree(request, get_nav_json(s))


def setting_admin_dict(request: HttpRequest, s: Setting) -> dict[str, Any]:
    d = setting_public_dict(request, s)
    d["balance"] = _money(s.balance)
    d["emailUsername"] = s.email_username or ""
    d["emailPassword"] = s.email_password or ""
    d["emailFromEmail"] = s.email_from_email or ""
    d["emailFromName"] = s.email_from_email or ""
    from core.nav import get_nav_json

    d["navJson"] = get_nav_json(s)
    return d


def feature_setting_dict(fs: FeatureSetting) -> dict[str, Any]:
    return {
        "id": fs.id,
        "modelName": fs.model_name,
        "label": (fs.label or "").strip(),
        "isActive": fs.is_active,
        "inNavbar": fs.in_navbar,
    }


def category_dict(request: HttpRequest, c: Category, products_count: int = 0) -> dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "image": _abs_media(request, c.image),
        "status": c.status,
        "featured": c.featured,
        "productsCount": products_count,
    }


def category_admin_detail_dict(request: HttpRequest, c: Category) -> dict[str, Any]:
    """GET /admin/categories/:id/ — includes taxonomy + recent products for admin dashboard."""
    d = category_dict(request, c, c.products.filter(is_active=True).count())
    subs: list[dict[str, Any]] = []
    for sc in SubCategory.objects.filter(category=c).prefetch_related("child_categories").order_by("name"):
        row = subcategory_admin_list_dict(request, sc)
        row["childCategories"] = [
            child_category_admin_list_dict(request, cc) for cc in sc.child_categories.all()
        ]
        subs.append(row)
    d["subCategories"] = subs
    prows = (
        Product.objects.filter(category=c, is_active=True)
        .select_related("brand")
        .prefetch_related("images")
        .order_by("-created_at")[:16]
    )
    d["recentProducts"] = [product_list_dict(request, p) for p in prows]
    return d


def brand_admin_detail_dict(request: HttpRequest, b: Brand) -> dict[str, Any]:
    d = brand_dict(request, b)
    prows = (
        Product.objects.filter(brand=b, is_active=True)
        .select_related("category")
        .prefetch_related("images")
        .order_by("-created_at")[:24]
    )
    d["productsInBrand"] = [product_list_dict(request, p) for p in prows]
    return d


def subcategory_admin_list_dict(request: HttpRequest, sc: SubCategory) -> dict[str, Any]:
    d: dict[str, Any] = {
        "id": sc.id,
        "name": sc.name,
        "slug": sc.slug,
        "categoryId": sc.category_id,
        "image": _abs_media(request, sc.image),
    }
    if sc.category_id:
        d["categoryName"] = sc.category.name
    return d


def child_category_admin_list_dict(request: HttpRequest, cc: ChildCategory) -> dict[str, Any]:
    d: dict[str, Any] = {
        "id": cc.id,
        "name": cc.name,
        "slug": cc.slug,
        "subcategoryId": cc.sub_category_id,
        "image": _abs_media(request, cc.image),
    }
    if cc.sub_category_id:
        d["subcategoryName"] = cc.sub_category.name
        if cc.sub_category.category_id:
            d["categoryName"] = cc.sub_category.category.name
    return d


def brand_dict(request: HttpRequest, b: Brand) -> dict[str, Any]:
    return {
        "id": b.id,
        "name": b.name,
        "slug": b.slug,
        "image": _abs_media(request, b.image),
    }


def banner_dict(request: HttpRequest, b: Banner) -> dict[str, Any]:
    return {
        "id": b.id,
        "title": b.title,
        "image": _abs_media(request, b.image),
        "linkUrl": b.link_url or "",
        "position": b.position or "",
        "isActive": b.is_active,
    }


def _product_primary_image(p: Product):
    """Prefer explicit main image; otherwise oldest image (legacy ordering)."""
    row = p.images.filter(is_main=True).order_by("id").first()
    if row:
        return row
    return p.images.order_by("id").first()


def free_product_summary_dict(request: HttpRequest, fp: Product | None) -> dict[str, Any] | None:
    """Minimal storefront payload for the linked free-gift product."""
    if fp is None:
        return None
    primary = _product_primary_image(fp)
    img = _abs_media(request, primary.image_url) if primary else None
    return {
        "id": fp.id,
        "name": fp.name,
        "slug": fp.slug,
        "image": img or "",
    }


def product_review_aggregate(product_id: int) -> tuple[float, int]:
    agg = ProductReview.objects.filter(product_id=product_id, is_approved=True).aggregate(
        avg=Avg("rating"), cnt=Count("id")
    )
    avg = float(agg["avg"] or 0)
    cnt = int(agg["cnt"] or 0)
    return round(avg, 2), cnt


def product_list_dict(request: HttpRequest, p: Product) -> dict[str, Any]:
    rating_avg, review_count = product_review_aggregate(p.id)
    primary = _product_primary_image(p)
    img = _abs_media(request, primary.image_url) if primary else None
    fp_map = flash_pivot_map_for_request(request)
    frow = fp_map.get(p.id)
    if frow is not None:
        base_mrp = p.price
        eff = apply_flash_discount_to_base(base_mrp, frow.discount_type, frow.discount_value)
        price_s = _money(base_mrp)
        discount_s = _money(Decimal("0"))
        discount_type_out = Product.DiscountTypeChoices.FLAT
        final_s = _money(eff)
        flash_active = True
        flash_dtype = frow.discount_type
        flash_dval = _money(frow.discount_value)
    else:
        price_s = _money(p.price)
        discount_s = _money(p.discount)
        discount_type_out = p.discount_type
        final_s = _money(p.final_price)
        flash_active = False
        flash_dtype = ""
        flash_dval = "0.00"
    return {
        "id": p.id,
        "name": p.name,
        "slug": p.slug,
        "sku": p.sku,
        "categoryId": p.category_id,
        "brandId": p.brand_id,
        "price": price_s,
        "discount": discount_s,
        "discountType": discount_type_out,
        "finalPrice": final_s,
        "flashDealActive": flash_active,
        "flashDiscountType": flash_dtype,
        "flashDiscountValue": flash_dval,
        "stock": p.stock,
        "isActive": p.is_active,
        "isFeatured": p.is_featured,
        "isLaunch": p.is_launch,
        "rating": rating_avg,
        "reviewCount": review_count,
        "image": img or "",
        "shortDescription": p.short_description,
        "emiEligible": p.emi_eligible,
        "emiDownpaymentPercentage": _money(p.emi_downpayment_percentage),
        "hasVariations": p.has_variations,
        "views": p.views,
        "prebookAdvance": p.prebook_advance,
        "prebookAdvanceAmount": _money(p.prebook_advance_amount),
        "freeProduct": free_product_summary_dict(request, p.free_product if p.free_product_id else None),
    }


def product_image_dict(request: HttpRequest, img) -> dict[str, Any]:
    return {
        "id": img.id,
        "variation": img.variation or "",
        "url": _abs_media(request, img.image_url),
        "isMain": bool(getattr(img, "is_main", False)),
    }


def product_summary_card_dict(request: HttpRequest, p: Product | None) -> dict[str, Any] | None:
    """Subset of product_list_dict for embedded cards (pre-booking, EMI, etc.)."""
    if p is None:
        return None
    d = product_list_dict(request, p)
    return {
        "id": d["id"],
        "name": d["name"],
        "slug": d["slug"],
        "sku": d["sku"],
        "image": d["image"],
        "price": d["price"],
        "discount": d["discount"],
        "discountType": d["discountType"],
        "finalPrice": d["finalPrice"],
        "stock": d["stock"],
        "rating": d["rating"],
        "reviewCount": d["reviewCount"],
        "emiEligible": d["emiEligible"],
        "hasVariations": d["hasVariations"],
        "prebookAdvance": d["prebookAdvance"],
    }


def product_detail_dict(request: HttpRequest, p: Product, bump_views: bool = False) -> dict[str, Any]:
    if bump_views:
        Product.objects.filter(pk=p.pk).update(views=F("views") + 1)
        p.refresh_from_db(fields=["views"])

    d = product_list_dict(request, p)
    d.update(
        {
            "description": p.description,
            "variantsData": p.variants_data or {},
            "metaTitle": p.meta_title,
            "metaDescription": p.meta_description,
            "seoKeywords": p.seo_keywords,
            "isGuaranteed": p.is_guaranteed,
            "guaranteeText": p.guarantee_text,
            "category": (
                {"id": p.category.id, "name": p.category.name, "slug": p.category.slug}
                if p.category_id
                else None
            ),
            "subcategory": (
                {
                    "id": p.subcategory.id,
                    "name": p.subcategory.name,
                    "slug": p.subcategory.slug,
                }
                if p.subcategory_id
                else None
            ),
            "childCategory": (
                {
                    "id": p.child_category.id,
                    "name": p.child_category.name,
                    "slug": p.child_category.slug,
                }
                if p.child_category_id
                else None
            ),
            "brand": brand_dict(request, p.brand) if p.brand_id else None,
            "images": [product_image_dict(request, i) for i in p.images.order_by("-is_main", "id")],
        }
    )
    return d


def shipping_place_dict(sp: ShippingPlace) -> dict[str, Any]:
    return {
        "id": sp.id,
        "place": sp.place,
        "price": _money(sp.price),
        "status": sp.status,
    }


def faq_public_dict(request: HttpRequest, faq: FaqEntry) -> dict[str, Any]:
    return {
        "id": faq.id,
        "question": faq.question,
        "answer": faq.answer,
    }


def faq_admin_dict(request: HttpRequest, faq: FaqEntry) -> dict[str, Any]:
    return {
        "id": faq.id,
        "question": faq.question,
        "answer": faq.answer,
        "position": faq.position,
        "isActive": bool(faq.is_active),
    }


def booking_type_admin_dict(bt: BookingType) -> dict[str, Any]:
    return {
        "id": bt.id,
        "name": bt.name,
    }


def booking_customer_dict(booking: Booking) -> dict[str, Any]:
    bt = booking.booking_type
    return {
        "id": booking.id,
        "name": booking.name,
        "email": booking.email,
        "date": booking.date.isoformat() if booking.date else "",
        "time": booking.time.strftime("%H:%M") if booking.time else "",
        "status": booking.status,
        "rejectReason": (booking.reject_reason or "") if booking.status == "rejected" else "",
        "bookingTypeId": booking.booking_type_id,
        "bookingTypeName": bt.name if bt else "",
        "createdAt": booking.created_at.isoformat() if booking.created_at else "",
    }


def booking_admin_dict(booking: Booking) -> dict[str, Any]:
    bt = booking.booking_type
    user = booking.user
    return {
        "id": booking.id,
        "userId": booking.user_id,
        "userEmail": user.email if user else "",
        "name": booking.name,
        "email": booking.email,
        "date": booking.date.isoformat() if booking.date else "",
        "time": booking.time.strftime("%H:%M") if booking.time else "",
        "status": booking.status,
        "rejectReason": booking.reject_reason or "",
        "bookingTypeId": booking.booking_type_id,
        "bookingTypeName": bt.name if bt else "",
        "createdAt": booking.created_at.isoformat() if booking.created_at else "",
    }


def blog_post_list_dict(request: HttpRequest, post: BlogPost) -> dict[str, Any]:
    cat = post.category
    return {
        "id": post.id,
        "title": post.title,
        "slug": post.slug,
        "excerpt": post.excerpt,
        "featuredImage": _abs_media(request, post.featured_image),
        "featuredImageAlt": post.featured_image_alt or "",
        "categoryId": post.category_id,
        "categoryName": cat.name if cat else "",
        "status": "published" if post.status else "draft",
        "views": post.views,
        "publishedAt": post.published_at.isoformat() if post.published_at else None,
        "readingTime": post.reading_time,
    }


def location_dict(request: HttpRequest, loc: Location) -> dict[str, Any]:
    return {
        "id": loc.id,
        "name": loc.name,
        "location": loc.location,
        "contact": loc.contact,
        "time": loc.time,
        "image": _abs_media(request, loc.image),
        "map": loc.map or "",
        "videoUrl": loc.video_url or "",
        "inValley": loc.in_valley,
    }


def flash_deal_active_dict(request: HttpRequest, deal: FlashDeal) -> dict[str, Any]:
    products = []
    for row in FlashDealProduct.objects.filter(flash_deal=deal).select_related(
        "product", "product__free_product"
    ).prefetch_related("product__images", "product__free_product__images"):
        pr = row.product
        if not pr.is_active:
            continue
        item = product_list_dict(request, pr)
        products.append(item)
    return {
        "id": deal.id,
        "title": deal.title,
        "startTime": deal.start_time.isoformat(),
        "endTime": deal.end_time.isoformat(),
        "bannerImage": _abs_media(request, deal.banner_image),
        "products": products,
    }


def order_item_dict(request: HttpRequest, it: OrderItem) -> dict[str, Any]:
    img = ""
    if it.product_id:
        first = _product_primary_image(it.product) if it.product_id else None
        if first:
            img = _abs_media(request, first.image_url) or ""
    return {
        "id": it.id,
        "productId": it.product_id,
        "name": it.product.name if it.product else "",
        "quantity": it.quantity,
        "price": _money(it.price),
        "discount": _money(it.discount),
        "variantCombination": it.variant_combination or "",
        "isFree": it.is_free,
        "image": img,
    }


def partial_payment_customer_dict(request: HttpRequest, p: PartialPayment) -> dict[str, Any]:
    return {
        "id": p.id,
        "paymentNumber": p.payment_number,
        "amount": _money(p.amount),
        "paymentMethod": p.payment_method,
        "paymentStatus": p.payment_status,
        "screenshotUrl": _abs_media(request, p.payment_screenshot) or "",
        "createdAt": p.created_at.isoformat(),
        "orderId": p.order_id,
        "preBookingId": p.pre_booking_id,
    }


def partial_payment_admin_dict(request: HttpRequest, p: PartialPayment) -> dict[str, Any]:
    d = partial_payment_customer_dict(request, p)
    d.update(
        {
            "notes": (p.notes or "")[:4000],
            "rejectionReason": p.rejection_reason or "",
            "transactionId": p.transaction_id or "",
            "paymentDate": p.payment_date.isoformat() if p.payment_date else "",
            "processedAt": p.processed_at.isoformat() if p.processed_at else "",
        }
    )
    if p.order_id:
        ord_ = p.order
        d["orderNumber"] = ord_.order_number if ord_ else ""
    else:
        d["orderNumber"] = ""
    if p.pre_booking_id:
        pb = p.pre_booking
        d["productName"] = pb.product.name if pb and pb.product_id else ""
    else:
        d["productName"] = ""
    cust = None
    if p.created_by_id:
        cust = p.created_by
    elif p.order_id and p.order and p.order.customer_id:
        cust = p.order.customer
    elif p.pre_booking_id and p.pre_booking and p.pre_booking.customer_id:
        cust = p.pre_booking.customer
    d["submitterName"] = (cust.get_full_name() or cust.email or "").strip() if cust else ""
    d["submitterEmail"] = cust.email if cust else ""
    return d


def _ncm_public_tracking_url(o: Order) -> str:
    base = str(getattr(settings, "NCM_PUBLIC_TRACKING_BASE_URL", "") or "").strip()
    tid = (o.ncm_track_id or "").strip()
    if not base or not tid:
        return ""
    if "{track_id}" in base or "{trackId}" in base:
        return base.replace("{track_id}", tid).replace("{trackId}", tid)
    return base.rstrip("/") + "/" + tid


def order_detail_dict(request: HttpRequest, o: Order) -> dict[str, Any]:
    cust_name = ""
    if o.customer_id:
        cust_name = o.customer.get_full_name() or o.customer.email
    refund_rows = sorted(o.refunds.all(), key=lambda r: r.created_at, reverse=True)[:15]
    refund_avail = order_refund_available(o)
    place_name = ""
    if o.shipping_place_id and o.shipping_place:
        place_name = o.shipping_place.place or ""
    pickup_location_name = ""
    if o.pickup_location_id and o.pickup_location:
        pickup_location_name = o.pickup_location.name or ""
    return {
        "id": o.id,
        "orderNumber": o.order_number,
        "customerId": o.customer_id,
        "customerName": cust_name,
        "customerEmail": o.shipping_email or (o.customer.email if o.customer_id else ""),
        "subtotal": _money(o.subtotal),
        "shippingFee": _money(o.shipping_fee),
        "discount": _money(o.discount),
        "total": _money(o.total),
        "paymentMethod": o.payment_method,
        "paymentStatus": o.payment_status,
        "orderStatus": o.order_status,
        "orderType": o.order_type,
        "placedAt": o.placed_at.isoformat(),
        "pickupLocationId": o.pickup_location_id,
        "pickupLocationName": pickup_location_name,
        "pickupDateTime": o.pickup_date_time.isoformat() if o.pickup_date_time else "",
        "items": [order_item_dict(request, i) for i in o.items.all()],
        "shippingName": o.shipping_name,
        "shippingEmail": o.shipping_email or "",
        "shippingPhone": o.shipping_phone,
        "shippingCity": o.shipping_city,
        "shippingPostalCode": o.shipping_postal_code or "",
        "shippingAddress": o.shipping_street_address,
        "shippingPlaceId": o.shipping_place_id,
        "shippingPlaceName": place_name,
        "paidAmount": _money(o.paid_amount),
        "amountDue": _money(o.due_amount()),
        "partialPayments": [partial_payment_customer_dict(request, p) for p in o.partial_payments.all()],
        "refundableAvailable": _money(refund_avail),
        "refundsOnOrder": [refund_dict(r) for r in refund_rows],
        "ncmTrackId": o.ncm_track_id or "",
        "ncmLastDeliveryStatus": o.ncm_last_delivery_status or "",
        "ncmStatusUpdatedAt": o.ncm_status_updated_at.isoformat() if o.ncm_status_updated_at else "",
        "ncmTrackingUrl": _ncm_public_tracking_url(o),
    }


def order_admin_detail_dict(request: HttpRequest, o: Order) -> dict[str, Any]:
    """Full order payload for admin detail (includes billing, notes, richer partial payments)."""
    d = order_detail_dict(request, o)
    place_name = ""
    if o.shipping_place_id and o.shipping_place:
        place_name = o.shipping_place.place or ""
    d["partialPayments"] = [partial_payment_admin_dict(request, p) for p in o.partial_payments.all()]
    d.update(
        {
            "orderNotes": (o.order_notes or "")[:8000],
            "adminNote": (o.admin_note or "")[:8000],
            "couponCode": o.coupon_code or "",
            "couponDiscountAmount": _money(o.coupon_discount_amount),
            "couponDiscountType": o.coupon_discount_type or "",
            "pointsUsed": o.points_used,
            "shippingCountry": o.shipping_country or "",
            "shippingState": o.shipping_state or "",
            "shippingPostalCode": o.shipping_postal_code or "",
            "shippingPlaceName": place_name,
            "billingName": o.billing_name or "",
            "billingEmail": o.billing_email or "",
            "billingPhone": o.billing_phone or "",
            "billingStreetAddress": o.billing_street_address or "",
            "billingCity": o.billing_city or "",
            "billingState": o.billing_state or "",
            "billingCountry": o.billing_country or "",
            "billingPostalCode": o.billing_postal_code or "",
            "cancellationReason": (o.cancellation_reason or "")[:4000],
            "cancelledAt": o.cancelled_at.isoformat() if o.cancelled_at else "",
            "ncmVendorOrderId": int(o.ncm_vendor_order_id) if o.ncm_vendor_order_id else None,
            "ncmFromBranch": o.ncm_from_branch or "",
            "ncmToBranch": o.ncm_to_branch or "",
            "ncmDeliveryType": o.ncm_delivery_type or "",
        }
    )
    return d


def order_admin_list_dict(request: HttpRequest, o: Order) -> dict[str, Any]:
    """Admin order list row: customer-visible order_detail plus NCM vendor id for refresh eligibility."""
    d = order_detail_dict(request, o)
    d["ncmVendorOrderId"] = int(o.ncm_vendor_order_id) if o.ncm_vendor_order_id else None
    return d


def ncm_admin_list_status_dict(request: HttpRequest, o: Order) -> dict[str, Any]:
    """NCM courier fields for admin list rows (matches order_detail_dict NCM keys)."""
    return {
        "ncmTrackId": o.ncm_track_id or "",
        "ncmLastDeliveryStatus": o.ncm_last_delivery_status or "",
        "ncmStatusUpdatedAt": o.ncm_status_updated_at.isoformat() if o.ncm_status_updated_at else "",
        "ncmTrackingUrl": _ncm_public_tracking_url(o),
    }


def customer_admin_dict(request: HttpRequest, u: User) -> dict[str, Any]:
    order_qs = Order.objects.filter(customer=u)
    total_orders = order_qs.count()
    spent = order_qs.aggregate(s=Sum("total"))["s"] or Decimal("0")
    return {
        "id": u.id,
        "name": u.get_full_name() or u.email,
        "firstName": u.first_name or "",
        "lastName": u.last_name or "",
        "email": u.email,
        "phone": u.phone or "",
        "profilePhoto": _abs_media(request, u.profile_photo),
        "isActive": u.is_active,
        "role": u.role,
        "totalOrders": total_orders,
        "totalSpent": _money(spent),
        "points": u.points,
        "referralCode": u.referral_code or "",
        "lastLoginAt": u.last_login_at.isoformat() if u.last_login_at else None,
        "createdAt": u.date_joined.isoformat(),
    }


def customer_admin_detail_dict(request: HttpRequest, u: User) -> dict[str, Any]:
    """GET /admin/customers/:id/ — adds orders, ledger, referrals, wishlist, reviews."""
    d = customer_admin_dict(request, u)
    orders = (
        Order.objects.filter(customer=u)
        .annotate(item_count=Count("items"))
        .order_by("-placed_at")[:15]
    )
    d["recentOrders"] = [
        {
            "id": o.id,
            "orderNumber": o.order_number,
            "total": _money(o.total),
            "orderStatus": o.order_status,
            "paymentStatus": o.payment_status,
            "placedAt": o.placed_at.isoformat(),
            "itemCount": o.item_count,
        }
        for o in orders
    ]
    d["pointsLedger"] = [
        points_transaction_dict(tx) for tx in PointsTransaction.objects.filter(user=u).order_by("-created_at")[:40]
    ]
    d["referralsGiven"] = [
        referral_dict(r)
        for r in Referral.objects.filter(referrer=u).select_related("referred_user").order_by("-created_at")[:30]
    ]
    d["wishlist"] = [
        product_list_dict(request, w.product)
        for w in Wishlist.objects.filter(customer=u)
        .select_related("product", "product__free_product")
        .prefetch_related("product__images", "product__free_product__images")[:30]
    ]
    d["productReviews"] = [
        {
            "id": r.id,
            "productId": r.product_id,
            "productName": r.product.name if r.product_id else "",
            "rating": r.rating,
            "review": (r.review or "")[:400],
            "isApproved": r.is_approved,
            "isReported": r.is_reported,
            "createdAt": r.created_at.isoformat(),
        }
        for r in ProductReview.objects.filter(customer=u).select_related("product").order_by("-created_at")[:30]
    ]
    return d


def coupon_admin_dict(c: Coupon) -> dict[str, Any]:
    return {
        "id": c.id,
        "code": c.code,
        "description": c.description,
        "discountType": c.discount_type,
        "discountValue": _money(c.discount_value),
        "startDate": c.start_date.isoformat(),
        "endDate": c.end_date.isoformat(),
        "usageLimit": c.usage_limit,
        "usedCount": c.used_count,
        "currentlyValid": c.is_valid(),
    }


def coupon_admin_detail_dict(request: HttpRequest, c: Coupon) -> dict[str, Any]:
    d = coupon_admin_dict(c)
    orders = (
        Order.objects.filter(coupon_code__iexact=c.code)
        .annotate(item_count=Count("items"))
        .select_related("customer")
        .order_by("-placed_at")[:25]
    )
    d["ordersWithCoupon"] = [
        {
            "id": o.id,
            "orderNumber": o.order_number,
            "customerName": (o.customer.get_full_name() or o.customer.email).strip() if o.customer_id else "",
            "total": _money(o.total),
            "couponDiscountAmount": _money(o.coupon_discount_amount),
            "orderStatus": o.order_status,
            "paymentStatus": o.payment_status,
            "placedAt": o.placed_at.isoformat(),
            "itemCount": o.item_count,
        }
        for o in orders
    ]
    return d


def cart_line_dict(request: HttpRequest, line: Cart) -> dict[str, Any]:
    p = line.product
    return {
        "id": line.id,
        "product": product_list_dict(request, p),
        "quantity": line.quantity,
        "variation": line.variation_details or "",
        "variationsData": line.variations_data or {},
        "linePrice": _money(line.price),
        "isFreeGift": bool(line.is_free_gift),
        "parentProductId": line.parent_product_id,
    }


def user_me_dict(request: HttpRequest, u: User) -> dict[str, Any]:
    profile = getattr(u, "customer_profile", None)
    return {
        "id": u.id,
        "email": u.email,
        "firstName": u.first_name or "",
        "lastName": u.last_name or "",
        "username": u.username or "",
        "phone": u.phone or "",
        "role": u.role,
        "points": u.points,
        "referralCode": u.referral_code or "",
        "earnCode": u.earn_code or "",
        "profilePhoto": _abs_media(request, u.profile_photo),
        "website": (profile.website if profile else "") or "",
        "shippingAddress": (profile.shipping_address if profile else {}) or {},
        "billingAddress": (profile.billing_address if profile else {}) or {},
    }


def _review_is_verified_buyer(r: ProductReview) -> bool:
    """True when this reviewer has a delivered/completed + paid order containing this product."""
    return OrderItem.objects.filter(
        product_id=r.product_id,
        order__customer_id=r.customer_id,
        order__order_status__in=(
            Order.OrderStatusChoices.COMPLETED,
            Order.OrderStatusChoices.DELIVERED,
        ),
        order__payment_status=Order.PaymentStatusChoices.PAID,
    ).exists()


def product_review_public_dict(request: HttpRequest, r: ProductReview) -> dict[str, Any]:
    return {
        "id": r.id,
        "customerName": r.customer.get_full_name() or r.customer.email,
        "rating": r.rating,
        "review": r.review,
        "createdAt": r.created_at.isoformat(),
        "images": r.images or [],
        "verifiedBuyer": _review_is_verified_buyer(r),
    }


def page_public_dict(request: HttpRequest, p: Page) -> dict[str, Any]:
    selected_products: list[dict[str, Any] | None] = []
    if p.is_product_section:
        selected_products = [
            product_summary_card_dict(request, product)
            for product in p.products.filter(is_active=True).prefetch_related("images")
        ]
    return {
        "id": p.id,
        "title": p.title,
        "slug": p.slug,
        "excerpt": p.excerpt,
        "content": p.content,
        "metaTitle": p.meta_title,
        "metaDescription": p.meta_description,
        "inFooter": p.in_footer,
        "inHeader": p.in_header,
        "isProductSection": p.is_product_section,
        "products": [prod for prod in selected_products if prod is not None],
        "featuredImage": _abs_media(request, p.featured_image),
        "publishedAt": p.published_at.isoformat() if p.published_at else None,
    }


def blog_post_detail_dict(request: HttpRequest, post: BlogPost) -> dict[str, Any]:
    d = blog_post_list_dict(request, post)
    d["content"] = post.content
    d["metaTitle"] = post.meta_title
    d["metaDescription"] = post.meta_description
    d["tags"] = post.tags or []
    return d


def points_transaction_dict(tx: PointsTransaction) -> dict[str, Any]:
    return {
        "id": tx.id,
        "points": tx.points,
        "type": tx.type,
        "description": tx.description,
        "balanceBefore": tx.balance_before,
        "balanceAfter": tx.balance_after,
        "createdAt": tx.created_at.isoformat(),
        "orderId": tx.order_id,
    }


def referral_dict(r: Referral) -> dict[str, Any]:
    ru = r.referred_user
    name = (ru.get_full_name() or ru.email)[:32] if ru else ""
    return {
        "id": r.id,
        "referredUserName": name,
        "pointsAwarded": r.points_awarded,
        "status": r.status,
        "createdAt": r.created_at.isoformat(),
    }


def prebooking_dict(pb: PreBooking, request: HttpRequest | None = None) -> dict[str, Any]:
    product = pb.product if pb.product_id else None
    advance_due = Decimal("0")
    if product and product.prebook_advance:
        advance_due = (product.prebook_advance_amount or Decimal("0")) * Decimal(pb.quantity)
    paid_completed = Decimal("0")
    advance_pending = False
    partial_rows: list[dict[str, Any]] = []
    for pp in pb.partial_payments.all():
        if pp.payment_status == PartialPayment.PaymentStatusChoices.COMPLETED:
            paid_completed += pp.amount or Decimal("0")
        elif pp.payment_status == PartialPayment.PaymentStatusChoices.PENDING:
            advance_pending = True
        if request is not None:
            partial_rows.append(partial_payment_customer_dict(request, pp))
    advance_satisfied = advance_due > 0 and paid_completed >= advance_due

    d: dict[str, Any] = {
        "id": pb.id,
        "productId": pb.product_id,
        "productSlug": (product.slug if product else "") or "",
        "productName": (product.name if product else "") or "",
        "quantity": pb.quantity,
        "status": pb.status,
        "notes": pb.notes or "",
        "createdAt": pb.created_at.isoformat(),
        "prebookAdvance": bool(product.prebook_advance) if product else False,
        "prebookAdvanceAmount": _money(product.prebook_advance_amount) if product else "0.00",
        "advanceDueTotal": _money(advance_due),
        "advancePaidTotal": _money(paid_completed),
        "advancePendingVerification": advance_pending,
        "advanceSatisfied": advance_satisfied,
        "partialPayments": partial_rows if request is not None else [],
    }
    if request is not None and pb.product_id and product:
        d["product"] = product_summary_card_dict(request, product)
    else:
        d["product"] = None
    return d


def refund_dict(r: Refund) -> dict[str, Any]:
    return {
        "id": r.id,
        "orderId": r.order_id,
        "orderNumber": r.order.order_number if r.order_id else "",
        "refundAmount": _money(r.refund_amount),
        "status": r.status,
        "customerReason": r.customer_reason,
        "createdAt": r.created_at.isoformat(),
    }


def refund_admin_dict(request: HttpRequest, r: Refund) -> dict[str, Any]:
    cust = r.customer if r.customer_id else None
    proc = r.processed_by if r.processed_by_id else None
    d = refund_dict(r)
    d.update(
        {
            "customerName": (cust.get_full_name() or cust.email or "").strip() if cust else "",
            "customerEmail": cust.email if cust else "",
            "orderAmount": _money(r.order_amount),
            "currency": r.currency or "",
            "adminNotes": (r.admin_notes or "")[:4000],
            "rejectedReason": r.rejected_reason or "",
            "processedAt": r.processed_at.isoformat() if r.processed_at else "",
            "processedByName": (proc.get_full_name() or proc.email or "").strip() if proc else "",
            "adminAttachmentUrl": _abs_media(request, r.admin_attachment),
        }
    )
    return d


def emi_application_dict(e: EmiApplication, request: HttpRequest | None = None) -> dict[str, Any]:
    slug = ""
    if e.product_id:
        slug = (e.product.slug or "") if e.product else ""
    d: dict[str, Any] = {
        "id": e.id,
        "productId": e.product_id,
        "productSlug": slug,
        "productName": e.product.name if e.product_id else "",
        "productPrice": _money(e.product_price),
        "downpayment": _money(e.downpayment),
        "emiAmount": _money(e.emi_amount),
        "tenureMonths": e.tenure_months,
        "interestRate": _money(e.interest_rate),
        "totalAmount": _money(e.total_amount),
        "status": e.status,
        "createdAt": e.created_at.isoformat(),
        "customerName": e.customer_name or "",
        "customerEmail": e.customer_email or "",
        "customerPhone": e.customer_phone or "",
        "customerAddress": e.customer_address or "",
        "nid": e.nid or "",
        "remarks": e.remarks or "",
    }
    if request is not None and getattr(e, "id_proof", None) and e.id_proof:
        d["idProofUrl"] = _abs_media(request, e.id_proof) or ""
    else:
        d["idProofUrl"] = ""
    if request is not None and e.product_id:
        d["product"] = product_summary_card_dict(request, e.product)
    else:
        d["product"] = None
    return d


def emi_application_admin_dict(request: HttpRequest, e: EmiApplication) -> dict[str, Any]:
    d = emi_application_dict(e, request)
    if e.customer_id:
        u = e.customer
        d["customerId"] = u.id
        d["accountName"] = (u.get_full_name() or u.email or "").strip()
        d["accountEmail"] = u.email
        d["accountPhone"] = getattr(u, "phone", None) or ""
    return d


def prebooking_admin_dict(request: HttpRequest, pb: PreBooking) -> dict[str, Any]:
    d = prebooking_dict(pb, request)
    u = pb.customer
    d["customerId"] = u.id
    d["accountName"] = (u.get_full_name() or u.email or "").strip()
    d["accountEmail"] = u.email
    d["accountPhone"] = getattr(u, "phone", None) or ""
    d["partialPayments"] = [partial_payment_admin_dict(request, pp) for pp in pb.partial_payments.all()]
    return d


def wishlist_item_dict(request: HttpRequest, w: Wishlist) -> dict[str, Any]:
    return product_list_dict(request, w.product)


def blog_category_mini_dict(request: HttpRequest, c: BlogCategory) -> dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "image": _abs_media(request, c.image),
    }


def blog_category_admin_dict(request: HttpRequest, c: BlogCategory) -> dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "description": c.description or "",
        "image": _abs_media(request, c.image),
        "metaTitle": c.meta_title or "",
        "metaDescription": c.meta_description or "",
        "metaKeywords": c.meta_keywords or "",
        "status": bool(c.status),
        "position": c.position,
        "parentId": c.parent_id,
    }


def page_admin_dict(request: HttpRequest, p: Page) -> dict[str, Any]:
    d = page_public_dict(request, p)
    d.update(
        {
            "status": p.status,
            "position": p.position,
            "inFooter": p.in_footer,
            "inHeader": p.in_header,
            "metaKeywords": p.meta_keywords or "",
            "template": p.template or "",
            "authorId": p.author_id,
        }
    )
    return d


def page_admin_detail_dict(request: HttpRequest, p: Page) -> dict[str, Any]:
    d = page_admin_dict(request, p)
    if p.author_id:
        au = p.author
        d["author"] = {
            "id": au.id,
            "name": (au.get_full_name() or au.email or "").strip(),
            "email": au.email,
        }
    else:
        d["author"] = None
    return d


def blog_category_admin_detail_dict(request: HttpRequest, c: BlogCategory) -> dict[str, Any]:
    d = blog_category_admin_dict(request, c)
    if c.parent_id:
        d["parentCategory"] = blog_category_mini_dict(request, c.parent)
    else:
        d["parentCategory"] = None
    children = BlogCategory.objects.filter(parent_id=c.pk).order_by("position", "name")[:40]
    d["childBlogCategories"] = [blog_category_mini_dict(request, ch) for ch in children]
    posts = BlogPost.objects.filter(category_id=c.pk).order_by("-created_at")[:24]
    d["blogPostsInCategory"] = [blog_post_list_dict(request, p) for p in posts]
    return d


def blog_post_admin_dict(request: HttpRequest, post: BlogPost) -> dict[str, Any]:
    cat = post.category
    tags = post.tags or []
    if not isinstance(tags, list):
        tags = []
    return {
        "id": post.id,
        "title": post.title,
        "slug": post.slug,
        "excerpt": post.excerpt,
        "content": post.content,
        "featuredImage": _abs_media(request, post.featured_image),
        "featuredImageAlt": post.featured_image_alt or "",
        "categoryId": post.category_id,
        "categoryName": cat.name if cat else "",
        "published": bool(post.status),
        "isFeatured": post.is_featured,
        "views": post.views,
        "readingTime": post.reading_time,
        "metaTitle": post.meta_title or "",
        "metaDescription": post.meta_description or "",
        "metaKeywords": post.meta_keywords or "",
        "tags": tags,
        "publishedAt": post.published_at.isoformat() if post.published_at else None,
    }


def blog_post_admin_detail_dict(request: HttpRequest, post: BlogPost) -> dict[str, Any]:
    d = blog_post_admin_dict(request, post)
    if post.category_id:
        d["category"] = blog_category_mini_dict(request, post.category)
    else:
        d["category"] = None
    if post.author_id:
        au = post.author
        d["author"] = {
            "id": au.id,
            "name": (au.get_full_name() or au.email or "").strip(),
            "email": au.email,
        }
    else:
        d["author"] = None
    return d


def product_admin_dict(request: HttpRequest, p: Product) -> dict[str, Any]:
    d = product_detail_dict(request, p, bump_views=False)
    d.update(
        {
            "sku": p.sku,
            "isPos": p.is_pos,
            "categoryId": p.category_id,
            "subcategoryId": p.subcategory_id,
            "childCategoryId": p.child_category_id,
            "brandId": p.brand_id,
            "unitId": p.unit_id,
            "weight": str(p.weight),
            "freeProductId": p.free_product_id,
            "isFeaturedFreeGift": p.is_featured_free_gift,
        }
    )
    return d


def flash_deal_admin_list_dict(request: HttpRequest, deal: FlashDeal) -> dict[str, Any]:
    cnt = FlashDealProduct.objects.filter(flash_deal=deal).count()
    return {
        "id": deal.id,
        "title": deal.title,
        "startTime": deal.start_time.isoformat(),
        "endTime": deal.end_time.isoformat(),
        "bannerImage": _abs_media(request, deal.banner_image),
        "productCount": cnt,
    }


def flash_deal_admin_detail_dict(request: HttpRequest, deal: FlashDeal) -> dict[str, Any]:
    d = flash_deal_admin_list_dict(request, deal)
    rows = FlashDealProduct.objects.filter(flash_deal=deal).select_related("product")
    d["lines"] = [
        {
            "id": row.id,
            "productId": row.product_id,
            "productName": row.product.name if row.product_id else "",
            "productSku": row.product.sku if row.product_id else "",
            "discountType": row.discount_type,
            "discountValue": _money(row.discount_value),
        }
        for row in rows
    ]
    return d
