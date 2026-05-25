"""Admin CRUD APIs (JWT + admin role). JSON camelCase in/out; multipart for image fields."""
from __future__ import annotations

import json
from decimal import Decimal, InvalidOperation
from typing import Any

from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.crypto import get_random_string
from django.utils.dateparse import parse_date, parse_datetime, parse_time
from django.utils.text import slugify
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api_json import (
    banner_dict,
    blog_category_admin_detail_dict,
    blog_category_admin_dict,
    blog_post_admin_detail_dict,
    blog_post_admin_dict,
    brand_admin_detail_dict,
    brand_dict,
    category_admin_detail_dict,
    category_dict,
    child_category_admin_list_dict,
    coupon_admin_detail_dict,
    coupon_admin_dict,
    customer_admin_detail_dict,
    customer_admin_dict,
    booking_admin_dict,
    booking_type_admin_dict,
    faq_admin_dict,
    flash_deal_admin_detail_dict,
    flash_deal_admin_list_dict,
    location_dict,
    page_admin_detail_dict,
    page_admin_dict,
    product_admin_dict,
    product_image_dict,
    product_list_dict,
    shipping_place_dict,
    subcategory_admin_list_dict,
)
from core.models import (
    Banner,
    BlogCategory,
    BlogPost,
    Booking,
    BookingType,
    Brand,
    Category,
    ChildCategory,
    Coupon,
    FaqEntry,
    FlashDeal,
    FlashDealProduct,
    Location,
    Page,
    Product,
    ProductImage,
    ShippingPlace,
    SubCategory,
    Unit,
    User,
)
from core.permissions import IsAdminRole
from core.product_variants_sync import apply_variants_sync_to_product
from core.views.admin.admin_list_query import _truthy_param, admin_list_response

_SLUG_MODELS: dict[str, type] = {
    "category": Category,
    "brand": Brand,
    "product": Product,
    "page": Page,
    "blog_category": BlogCategory,
    "blog_post": BlogPost,
    "sub_category": SubCategory,
    "child_category": ChildCategory,
}


def _scalar_form_value(v: Any) -> Any:
    """QueryDict.dict() maps every key to a list; unwrap for normal field access."""
    if isinstance(v, (list, tuple)):
        if not v:
            return ""
        return v[-1]
    return v


def _data(request) -> dict[str, Any]:
    raw = request.data
    if hasattr(raw, "dict"):
        return {k: _scalar_form_value(v) for k, v in dict(raw).items()}
    if isinstance(raw, dict):
        return raw
    return {}


def _truthy(v: Any) -> bool | None:
    if v is None:
        return None
    if isinstance(v, bool):
        return v
    s = str(v).strip().lower()
    if s in ("true", "1", "yes", "on"):
        return True
    if s in ("false", "0", "no", "off", ""):
        return False
    return bool(v)


def _dec(v: Any) -> Decimal | None:
    if v is None or v == "":
        return None
    try:
        return Decimal(str(v))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _int(v: Any) -> int | None:
    if v is None or v == "":
        return None
    try:
        return int(v)
    except (ValueError, TypeError):
        return None


def _fk_id(data: dict[str, Any], *keys: str) -> int | None:
    for k in keys:
        if k not in data:
            continue
        v = data[k]
        if v is None or v == "":
            return None
        i = _int(v)
        return i
    return None


def _lines_from_data(data: dict[str, Any]) -> list[Any] | None:
    raw = data.get("lines")
    if isinstance(raw, list):
        return raw
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, list) else None
        except json.JSONDecodeError:
            return None
    return None


def _int_list(raw: Any) -> list[int]:
    values: list[Any]
    if raw is None or raw == "":
        return []
    if isinstance(raw, list):
        values = raw
    elif isinstance(raw, str):
        txt = raw.strip()
        if not txt:
            return []
        try:
            parsed = json.loads(txt)
            values = parsed if isinstance(parsed, list) else [txt]
        except json.JSONDecodeError:
            values = [x.strip() for x in txt.split(",")]
    else:
        values = [raw]
    out: list[int] = []
    seen: set[int] = set()
    for item in values:
        iv = _int(item)
        if iv is None or iv in seen:
            continue
        seen.add(iv)
        out.append(iv)
    return out


def _parse_json_field(raw: Any) -> Any:
    if raw is None or raw == "":
        return None
    if isinstance(raw, (dict, list)):
        return raw
    if isinstance(raw, str):
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return None
    return None


def _parse_api_datetime(raw: Any):
    dt = parse_datetime(str(raw or ""))
    if not dt:
        return None
    if timezone.is_naive(dt):
        return timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def _coupon_code_exists(code: str, *, exclude_id: int | None = None) -> bool:
    qs = Coupon.objects.filter(code__iexact=code)
    if exclude_id is not None:
        qs = qs.exclude(pk=exclude_id)
    return qs.exists()


# --- Products ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_products(request):
    if request.method == "GET":
        base = Product.objects.select_related("category", "brand", "subcategory", "child_category").prefetch_related(
            "images"
        )

        def _filters(qs, req):
            cid = _int(req.GET.get("categoryId") or req.GET.get("category"))
            if cid is not None:
                qs = qs.filter(category_id=cid)
            bid = _int(req.GET.get("brandId"))
            if bid is not None:
                qs = qs.filter(brand_id=bid)
            t = _truthy_param(req.GET.get("isActive"))
            if t is not None:
                qs = qs.filter(is_active=t)
            return qs

        payload = admin_list_response(
            request,
            base,
            search_fields=(
                "id",
                "name",
                "sku",
                "slug",
                "description",
                "short_description",
                "category__name",
                "subcategory__name",
                "child_category__name",
                "brand__name",
            ),
            sort_map={
                "name": "name",
                "sku": "sku",
                "price": "price",
                "stock": "stock",
                "views": "views",
                "createdAt": "created_at",
                "id": "id",
                "isActive": "is_active",
            },
            default_order=("-created_at",),
            serialize=lambda p: product_list_dict(request, p),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    sku = (data.get("sku") or "").strip()
    if not name or not sku:
        return Response({"name": ["Required"], "sku": ["Required"]}, status=400)
    price = _dec(data.get("price")) or Decimal("0")
    p = Product(name=name, sku=sku, price=price)
    _apply_product_fields(request, p, data, is_create=True)
    try:
        p.full_clean()
        p.save()
    except ValidationError as e:
        return Response(e.message_dict if hasattr(e, "message_dict") else {"detail": str(e)}, status=400)
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(product_admin_dict(request, p), status=201)


def _apply_product_fields(request, p: Product, data: dict[str, Any], *, is_create: bool) -> None:
    if "slug" in data and data["slug"]:
        p.slug = str(data["slug"]).strip()[:200]
    if "description" in data:
        p.description = str(data.get("description") or "")
    if "shortDescription" in data:
        p.short_description = str(data.get("shortDescription") or "")
    if "stock" in data:
        v = _int(data.get("stock"))
        if v is not None:
            p.stock = max(0, v)
    if "price" in data and not is_create:
        d = _dec(data.get("price"))
        if d is not None:
            p.price = d
    if "discount" in data:
        d = _dec(data.get("discount"))
        if d is not None:
            p.discount = d
    if "discountType" in data:
        p.discount_type = str(data.get("discountType") or "flat")
    if "isPos" in data:
        t = _truthy(data.get("isPos"))
        if t is not None:
            p.is_pos = t
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            p.is_active = t
    if "isFeatured" in data:
        t = _truthy(data.get("isFeatured"))
        if t is not None:
            p.is_featured = t
    if "isLaunch" in data:
        t = _truthy(data.get("isLaunch"))
        if t is not None:
            p.is_launch = t
    if "emiEligible" in data:
        t = _truthy(data.get("emiEligible"))
        if t is not None:
            p.emi_eligible = t
    if "emiDownpaymentPercentage" in data:
        d = _dec(data.get("emiDownpaymentPercentage"))
        if d is not None:
            p.emi_downpayment_percentage = max(Decimal("0"), min(d, Decimal("99.99")))
        else:
            p.emi_downpayment_percentage = Decimal("0")
    if "hasVariations" in data:
        t = _truthy(data.get("hasVariations"))
        if t is not None:
            p.has_variations = t
    if "prebookAdvance" in data:
        t = _truthy(data.get("prebookAdvance"))
        if t is not None:
            p.prebook_advance = t
    if "prebookAdvanceAmount" in data:
        d = _dec(data.get("prebookAdvanceAmount"))
        if d is not None:
            p.prebook_advance_amount = d
    if "weight" in data:
        d = _dec(data.get("weight"))
        if d is not None:
            p.weight = d
    if "metaTitle" in data:
        p.meta_title = str(data.get("metaTitle") or "")[:255]
    if "metaDescription" in data:
        p.meta_description = str(data.get("metaDescription") or "")
    if "seoKeywords" in data:
        p.seo_keywords = str(data.get("seoKeywords") or "")[:255]
    if "isGuaranteed" in data:
        t = _truthy(data.get("isGuaranteed"))
        if t is not None:
            p.is_guaranteed = t
    if "guaranteeText" in data:
        p.guarantee_text = str(data.get("guaranteeText") or "")[:255]
    if "isFeaturedFreeGift" in data:
        t = _truthy(data.get("isFeaturedFreeGift"))
        if t is not None:
            p.is_featured_free_gift = t

    cid = _fk_id(data, "categoryId")
    if "categoryId" in data:
        p.category_id = cid
    sid = _fk_id(data, "subcategoryId")
    if "subcategoryId" in data:
        p.subcategory_id = sid
    chid = _fk_id(data, "childCategoryId")
    if "childCategoryId" in data:
        p.child_category_id = chid
    bid = _fk_id(data, "brandId")
    if "brandId" in data:
        p.brand_id = bid
    uid = _fk_id(data, "unitId")
    if "unitId" in data:
        p.unit_id = uid
    fpid = _fk_id(data, "freeProductId")
    if "freeProductId" in data:
        p.free_product_id = fpid

    vd = None
    variants_in_request = "variantsData" in data or "variants_data" in data
    if "variantsData" in data:
        vd = data.get("variantsData")
    elif "variants_data" in data:
        vd = data.get("variants_data")
    if vd is not None:
        if isinstance(vd, str):
            vd = _parse_json_field(vd)
        if isinstance(vd, dict):
            p.variants_data = vd

    # Only recompute stock/price from variant combinations when the client sent variant JSON.
    # Partial PATCHes (e.g. list stock +/- with `{stock}`) must not overwrite `stock` from combos.
    if variants_in_request:
        apply_variants_sync_to_product(p)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_product_detail(request, pk: int):
    p = get_object_or_404(Product.objects.prefetch_related("images"), pk=pk)
    if request.method == "GET":
        return Response(product_admin_dict(request, p))
    if request.method == "DELETE":
        p.delete()
        return Response(status=204)
    data = _data(request)
    _apply_product_fields(request, p, data, is_create=False)
    try:
        p.full_clean()
        p.save()
    except ValidationError as e:
        return Response(e.message_dict if hasattr(e, "message_dict") else {"detail": str(e)}, status=400)
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    p.refresh_from_db()
    return Response(product_admin_dict(request, p))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([MultiPartParser, FormParser])
def admin_product_image_create(request, pk: int):
    p = get_object_or_404(Product, pk=pk)
    f = request.FILES.get("image") or request.FILES.get("file")
    if not f:
        return Response({"detail": "image file required"}, status=400)
    variation = str(request.data.get("variation") or "")
    raw_main = request.data.get("isMain") or request.data.get("main")
    is_main = str(raw_main or "").lower() in ("1", "true", "yes", "on")
    if is_main:
        ProductImage.objects.filter(product=p).update(is_main=False)
    img = ProductImage.objects.create(
        product=p, variation=variation[:120], image_url=f, is_main=is_main
    )
    return Response(product_image_dict(request, img), status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_product_image_detail(request, pk: int):
    img = get_object_or_404(ProductImage, pk=pk)
    img.delete()
    return Response(status=204)


# --- Categories ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_categories(request):
    if request.method == "GET":
        base = Category.objects.annotate(
            _active_product_count=Count("products", filter=Q(products__is_active=True)),
        )

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("status"))
            if t is not None:
                qs = qs.filter(status=t)
            f = _truthy_param(req.GET.get("featured"))
            if f is not None:
                qs = qs.filter(featured=f)
            return qs

        payload = admin_list_response(
            request,
            base,
            search_fields=("name", "slug"),
            sort_map={
                "name": "name",
                "id": "id",
                "featured": "featured",
                "status": "status",
                "productsCount": "_active_product_count",
            },
            default_order=("name",),
            serialize=lambda c: category_dict(request, c, int(getattr(c, "_active_product_count", 0))),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    c = Category(name=name)
    if "slug" in data and data["slug"]:
        c.slug = str(data["slug"]).strip()[:120]
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            c.status = t
    if "featured" in data:
        t = _truthy(data.get("featured"))
        if t is not None:
            c.featured = t
    if request.FILES.get("image"):
        c.image = request.FILES["image"]
    try:
        c.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    from core.nav import sync_nav_on_category

    sync_nav_on_category(c, c.featured)
    return Response(category_dict(request, c, 0), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_category_detail(request, pk: int):
    c = get_object_or_404(Category, pk=pk)
    if request.method == "GET":
        return Response(category_admin_detail_dict(request, c))
    if request.method == "DELETE":
        from core.nav import remove_nav_item

        remove_nav_item("category", ref_id=c.id)
        c.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        c.name = str(data.get("name") or "").strip()[:120] or c.name
    if "slug" in data:
        c.slug = str(data.get("slug") or "").strip()[:120] or c.slug
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            c.status = t
    if "featured" in data:
        t = _truthy(data.get("featured"))
        if t is not None:
            c.featured = t
    if request.FILES.get("image"):
        c.image = request.FILES["image"]
    try:
        c.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    from core.nav import sync_nav_on_category

    sync_nav_on_category(c, c.featured)
    return Response(category_admin_detail_dict(request, c))


# --- Brands ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_brands(request):
    if request.method == "GET":
        payload = admin_list_response(
            request,
            Brand.objects.all(),
            search_fields=("name", "slug"),
            sort_map={"name": "name", "id": "id"},
            default_order=("name",),
            serialize=lambda b: brand_dict(request, b),
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    b = Brand(name=name)
    if "slug" in data and data["slug"]:
        b.slug = str(data["slug"]).strip()[:120]
    if request.FILES.get("image"):
        b.image = request.FILES["image"]
    try:
        b.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(brand_dict(request, b), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_brand_detail(request, pk: int):
    b = get_object_or_404(Brand, pk=pk)
    if request.method == "GET":
        return Response(brand_admin_detail_dict(request, b))
    if request.method == "DELETE":
        b.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        b.name = str(data.get("name") or "").strip()[:120] or b.name
    if "slug" in data:
        b.slug = str(data.get("slug") or "").strip()[:120] or b.slug
    if request.FILES.get("image"):
        b.image = request.FILES["image"]
    try:
        b.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(brand_admin_detail_dict(request, b))


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_subcategories(request):
    if request.method == "GET":

        def _filters(qs, req):
            cid = _int(req.GET.get("categoryId") or req.GET.get("category"))
            if cid is not None:
                qs = qs.filter(category_id=cid)
            return qs

        payload = admin_list_response(
            request,
            SubCategory.objects.select_related("category"),
            search_fields=("name", "slug", "category__name"),
            sort_map={"name": "name", "id": "id"},
            default_order=("name",),
            serialize=lambda s: subcategory_admin_list_dict(request, s),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    cid = _fk_id(data, "categoryId")
    if not cid:
        return Response({"categoryId": ["Required"]}, status=400)
    if not Category.objects.filter(pk=cid).exists():
        return Response({"categoryId": ["Invalid category"]}, status=400)
    sc = SubCategory(name=name, category_id=cid)
    if "slug" in data and data["slug"]:
        sc.slug = str(data["slug"]).strip()[:120]
    if request.FILES.get("image"):
        sc.image = request.FILES["image"]
    try:
        sc.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    sc = SubCategory.objects.select_related("category").get(pk=sc.pk)
    return Response(subcategory_admin_list_dict(request, sc), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_subcategory_detail(request, pk: int):
    sc = get_object_or_404(SubCategory.objects.select_related("category"), pk=pk)
    if request.method == "GET":
        return Response(subcategory_admin_list_dict(request, sc))
    if request.method == "DELETE":
        sc.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        sc.name = str(data.get("name") or "").strip()[:120] or sc.name
    if "slug" in data:
        sc.slug = str(data.get("slug") or "").strip()[:120] or sc.slug
    if "categoryId" in data:
        cid = _fk_id(data, "categoryId")
        if not cid:
            return Response({"categoryId": ["Required"]}, status=400)
        if not Category.objects.filter(pk=cid).exists():
            return Response({"categoryId": ["Invalid category"]}, status=400)
        sc.category_id = cid
    if request.FILES.get("image"):
        sc.image = request.FILES["image"]
    try:
        sc.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    sc.refresh_from_db()
    sc = SubCategory.objects.select_related("category").get(pk=sc.pk)
    return Response(subcategory_admin_list_dict(request, sc))


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_child_categories(request):
    if request.method == "GET":

        def _filters(qs, req):
            sid = _int(req.GET.get("subcategoryId") or req.GET.get("subcategory"))
            if sid is not None:
                qs = qs.filter(sub_category_id=sid)
            cid = _int(req.GET.get("categoryId") or req.GET.get("category"))
            if cid is not None:
                qs = qs.filter(sub_category__category_id=cid)
            return qs

        payload = admin_list_response(
            request,
            ChildCategory.objects.select_related("sub_category", "sub_category__category"),
            search_fields=("name", "slug", "sub_category__name", "sub_category__category__name"),
            sort_map={"name": "name", "id": "id"},
            default_order=("name",),
            serialize=lambda c: child_category_admin_list_dict(request, c),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    sid = _fk_id(data, "subcategoryId")
    if not sid:
        return Response({"subcategoryId": ["Required"]}, status=400)
    if not SubCategory.objects.filter(pk=sid).exists():
        return Response({"subcategoryId": ["Invalid sub category"]}, status=400)
    cc = ChildCategory(name=name, sub_category_id=sid)
    if "slug" in data and data["slug"]:
        cc.slug = str(data["slug"]).strip()[:120]
    if request.FILES.get("image"):
        cc.image = request.FILES["image"]
    try:
        cc.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    cc = ChildCategory.objects.select_related("sub_category", "sub_category__category").get(pk=cc.pk)
    return Response(child_category_admin_list_dict(request, cc), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_child_category_detail(request, pk: int):
    cc = get_object_or_404(
        ChildCategory.objects.select_related("sub_category", "sub_category__category"),
        pk=pk,
    )
    if request.method == "GET":
        return Response(child_category_admin_list_dict(request, cc))
    if request.method == "DELETE":
        cc.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        cc.name = str(data.get("name") or "").strip()[:120] or cc.name
    if "slug" in data:
        cc.slug = str(data.get("slug") or "").strip()[:120] or cc.slug
    if "subcategoryId" in data:
        sid = _fk_id(data, "subcategoryId")
        if not sid:
            return Response({"subcategoryId": ["Required"]}, status=400)
        if not SubCategory.objects.filter(pk=sid).exists():
            return Response({"subcategoryId": ["Invalid sub category"]}, status=400)
        cc.sub_category_id = sid
    if request.FILES.get("image"):
        cc.image = request.FILES["image"]
    try:
        cc.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    cc.refresh_from_db()
    cc = ChildCategory.objects.select_related("sub_category", "sub_category__category").get(pk=cc.pk)
    return Response(child_category_admin_list_dict(request, cc))


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_units(request):
    return Response([{"id": u.id, "name": u.name} for u in Unit.objects.all().order_by("name")])


# --- Coupons ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser])
def admin_coupons(request):
    if request.method == "GET":

        def _filters(qs, req):
            dt = (req.GET.get("discountType") or "").strip()
            if dt:
                qs = qs.filter(discount_type=dt)
            return qs

        payload = admin_list_response(
            request,
            Coupon.objects.all(),
            search_fields=("code", "description"),
            sort_map={
                "createdAt": "created_at",
                "code": "code",
                "id": "id",
                "discountType": "discount_type",
                "discountValue": "discount_value",
                "usedCount": "used_count",
                "usageLimit": "usage_limit",
            },
            default_order=("-created_at",),
            serialize=coupon_admin_dict,
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    code = (data.get("code") or "").strip()
    if not code:
        return Response({"code": ["Required"]}, status=400)
    if _coupon_code_exists(code):
        return Response({"code": ["Coupon code already exists."]}, status=400)
    dv = _dec(data.get("discountValue"))
    if dv is None:
        return Response({"discountValue": ["Required"]}, status=400)
    sd = _parse_api_datetime(data.get("startDate"))
    ed = _parse_api_datetime(data.get("endDate"))
    if not sd or not ed:
        return Response({"startDate": ["Invalid"], "endDate": ["Invalid"]}, status=400)
    c = Coupon(
        code=code[:30],
        description=str(data.get("description") or ""),
        discount_type=str(data.get("discountType") or "flat"),
        discount_value=dv,
        start_date=sd,
        end_date=ed,
        usage_limit=max(0, _int(data.get("usageLimit")) or 0),
        used_count=0,
    )
    try:
        c.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(coupon_admin_dict(c), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser])
def admin_coupon_detail(request, pk: int):
    c = get_object_or_404(Coupon, pk=pk)
    if request.method == "GET":
        return Response(coupon_admin_detail_dict(request, c))
    if request.method == "DELETE":
        c.delete()
        return Response(status=204)
    data = _data(request)
    if "code" in data:
        incoming_code = str(data.get("code") or "").strip()[:30]
        if incoming_code:
            if _coupon_code_exists(incoming_code, exclude_id=c.pk):
                return Response({"code": ["Coupon code already exists."]}, status=400)
            c.code = incoming_code
    if "description" in data:
        c.description = str(data.get("description") or "")
    if "discountType" in data:
        c.discount_type = str(data.get("discountType") or c.discount_type)
    if "discountValue" in data:
        dv = _dec(data.get("discountValue"))
        if dv is not None:
            c.discount_value = dv
    if "startDate" in data:
        sd = _parse_api_datetime(data.get("startDate"))
        if sd:
            c.start_date = sd
    if "endDate" in data:
        ed = _parse_api_datetime(data.get("endDate"))
        if ed:
            c.end_date = ed
    if "usageLimit" in data:
        ul = _int(data.get("usageLimit"))
        if ul is not None:
            c.usage_limit = max(0, ul)
    try:
        c.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(coupon_admin_detail_dict(request, c))


# --- Customers ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_customers(request):
    if request.method == "GET":

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("isActive"))
            if t is not None:
                qs = qs.filter(is_active=t)
            return qs

        payload = admin_list_response(
            request,
            User.objects.filter(role=User.RoleChoices.CUSTOMER),
            search_fields=("email", "first_name", "last_name", "phone"),
            sort_map={"dateJoined": "date_joined", "id": "id", "email": "email"},
            default_order=("-date_joined",),
            serialize=lambda u: customer_admin_dict(request, u),
            apply_filters=_filters,
        )
        return Response(payload)

    data = _data(request)
    email = str(data.get("email") or "").strip().lower()
    if not email:
        return Response({"email": ["Required"]}, status=400)
    if User.objects.filter(email=email).exists():
        return Response({"email": ["A user with this email already exists."]}, status=400)

    username = str(data.get("username") or "").strip() or email.split("@")[0][:30]
    base_username = username
    n = 0
    while User.objects.filter(username=username).exists():
        n += 1
        username = f"{base_username}{n}"[:150]

    first_name = str(data.get("firstName") or "")[:150]
    last_name = str(data.get("lastName") or "")[:150]
    phone = str(data.get("phone") or "")[:20]
    is_active = True
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            is_active = t
    pt = _int(data.get("points"))
    if pt is None or pt < 0:
        pt = 0

    try:
        user = User.objects.create_user(
            email=email,
            username=username,
            password=get_random_string(24),
            first_name=first_name,
            last_name=last_name,
            phone=phone,
            role=User.RoleChoices.CUSTOMER,
            is_active=is_active,
            points=pt,
        )
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)

    photo = request.FILES.get("profilePhoto") or request.FILES.get("image")
    if photo:
        user.profile_photo = photo
        user.save(update_fields=["profile_photo", "updated_at"])

    return Response(customer_admin_detail_dict(request, user), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_customer_detail(request, pk: int):
    u = get_object_or_404(User, pk=pk, role=User.RoleChoices.CUSTOMER)
    if request.method == "GET":
        return Response(customer_admin_detail_dict(request, u))
    if request.method == "DELETE":
        u.is_active = False
        u.save(update_fields=["is_active", "updated_at"])
        return Response(status=204)
    data = _data(request)
    if "email" in data:
        new_email = str(data.get("email") or "").strip().lower()
        if not new_email:
            return Response({"email": ["Required"]}, status=400)
        if new_email != u.email:
            if User.objects.filter(email=new_email).exclude(pk=u.pk).exists():
                return Response({"email": ["A user with this email already exists."]}, status=400)
            u.email = new_email
    if "firstName" in data:
        u.first_name = str(data.get("firstName") or "")[:150]
    if "lastName" in data:
        u.last_name = str(data.get("lastName") or "")[:150]
    if "phone" in data:
        u.phone = str(data.get("phone") or "")[:20]
    if "points" in data:
        pt = _int(data.get("points"))
        if pt is not None and pt >= 0:
            u.points = pt
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            u.is_active = t
    if request.FILES.get("profilePhoto") or request.FILES.get("image"):
        u.profile_photo = request.FILES.get("profilePhoto") or request.FILES.get("image")
    u.save()
    return Response(customer_admin_detail_dict(request, u))


# --- Pages ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_pages(request):
    if request.method == "GET":

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("status"))
            if t is not None:
                qs = qs.filter(status=t)
            return qs

        payload = admin_list_response(
            request,
            Page.objects.prefetch_related("products", "products__images"),
            search_fields=("title", "slug", "excerpt"),
            sort_map={"position": "position", "title": "title", "id": "id"},
            default_order=("position", "title"),
            serialize=lambda p: page_admin_dict(request, p),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    title = (data.get("title") or "").strip()
    if not title:
        return Response({"title": ["Required"]}, status=400)
    p = Page(title=title, content=str(data.get("content") or ""))
    if "slug" in data and data["slug"]:
        p.slug = str(data["slug"]).strip()[:200]
    p.excerpt = str(data.get("excerpt") or "")
    p.meta_title = str(data.get("metaTitle") or "")[:255]
    p.meta_description = str(data.get("metaDescription") or "")
    p.meta_keywords = str(data.get("metaKeywords") or "")[:255]
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            p.status = t
    p.position = max(0, _int(data.get("position")) or 0)
    if "inFooter" in data:
        t = _truthy(data.get("inFooter"))
        if t is not None:
            p.in_footer = t
    if "inHeader" in data:
        t = _truthy(data.get("inHeader"))
        if t is not None:
            p.in_header = t
    if "isProductSection" in data:
        t = _truthy(data.get("isProductSection"))
        if t is not None:
            p.is_product_section = t
    p.template = str(data.get("template") or "")[:100]
    aid = _fk_id(data, "authorId")
    if aid:
        p.author_id = aid
    elif request.user.is_authenticated:
        p.author = request.user
    if "publishedAt" in data and data.get("publishedAt"):
        pa = parse_datetime(str(data["publishedAt"]))
        if pa:
            p.published_at = pa
    if request.FILES.get("featuredImage"):
        p.featured_image = request.FILES["featuredImage"]
    product_ids = _int_list(data.get("products")) if "products" in data else []
    try:
        p.save()
        if "products" in data:
            p.products.set(Product.objects.filter(id__in=product_ids))
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    from core.nav import sync_nav_on_page

    sync_nav_on_page(p, p.in_header)
    return Response(page_admin_dict(request, p), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_page_detail(request, pk: int):
    p = get_object_or_404(Page.objects.select_related("author").prefetch_related("products", "products__images"), pk=pk)
    if request.method == "GET":
        return Response(page_admin_detail_dict(request, p))
    if request.method == "DELETE":
        from core.nav import remove_nav_item

        remove_nav_item("page", ref_id=p.id)
        p.delete()
        return Response(status=204)
    data = _data(request)
    if "title" in data:
        p.title = str(data.get("title") or "").strip()[:200] or p.title
    if "slug" in data:
        p.slug = str(data.get("slug") or "").strip()[:200] or p.slug
    if "content" in data:
        p.content = str(data.get("content") or "")
    if "excerpt" in data:
        p.excerpt = str(data.get("excerpt") or "")
    if "metaTitle" in data:
        p.meta_title = str(data.get("metaTitle") or "")[:255]
    if "metaDescription" in data:
        p.meta_description = str(data.get("metaDescription") or "")
    if "metaKeywords" in data:
        p.meta_keywords = str(data.get("metaKeywords") or "")[:255]
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            p.status = t
    if "position" in data:
        pos = _int(data.get("position"))
        if pos is not None:
            p.position = max(0, pos)
    if "inFooter" in data:
        t = _truthy(data.get("inFooter"))
        if t is not None:
            p.in_footer = t
    if "inHeader" in data:
        t = _truthy(data.get("inHeader"))
        if t is not None:
            p.in_header = t
    if "template" in data:
        p.template = str(data.get("template") or "")[:100]
    if "isProductSection" in data:
        t = _truthy(data.get("isProductSection"))
        if t is not None:
            p.is_product_section = t
    if "authorId" in data:
        aid = _fk_id(data, "authorId")
        p.author_id = aid
    if "publishedAt" in data:
        if data.get("publishedAt"):
            pa = parse_datetime(str(data["publishedAt"]))
            p.published_at = pa
        else:
            p.published_at = None
    if request.FILES.get("featuredImage"):
        p.featured_image = request.FILES["featuredImage"]
    product_ids = _int_list(data.get("products")) if "products" in data else None
    try:
        p.save()
        if product_ids is not None:
            p.products.set(Product.objects.filter(id__in=product_ids))
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    from core.nav import sync_nav_on_page

    sync_nav_on_page(p, p.in_header)
    p = Page.objects.select_related("author").prefetch_related("products", "products__images").get(pk=p.pk)
    return Response(page_admin_detail_dict(request, p))


# --- Blog ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_blog_categories(request):
    if request.method == "GET":

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("status"))
            if t is not None:
                qs = qs.filter(status=t)
            return qs

        payload = admin_list_response(
            request,
            BlogCategory.objects.select_related("parent"),
            search_fields=("name", "slug", "description"),
            sort_map={"position": "position", "name": "name", "id": "id"},
            default_order=("position", "name"),
            serialize=lambda c: blog_category_admin_dict(request, c),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    c = BlogCategory(name=name[:120])
    if "slug" in data and data.get("slug"):
        c.slug = str(data["slug"]).strip()[:200]
    if "description" in data:
        c.description = str(data.get("description") or "")
    if "metaTitle" in data:
        c.meta_title = str(data.get("metaTitle") or "")[:255]
    if "metaDescription" in data:
        c.meta_description = str(data.get("metaDescription") or "")
    if "metaKeywords" in data:
        c.meta_keywords = str(data.get("metaKeywords") or "")[:255]
    if "status" in data:
        c.status = bool(_truthy(data.get("status")))
    if "position" in data:
        pos = _int(data.get("position"))
        if pos is not None:
            c.position = max(0, pos)
    pid = _fk_id(data, "parentId")
    if "parentId" in data:
        c.parent_id = pid
    if request.FILES.get("image"):
        c.image = request.FILES["image"]
    try:
        c.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(blog_category_admin_dict(request, c), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_blog_category_detail(request, pk: int):
    c = get_object_or_404(BlogCategory.objects.select_related("parent"), pk=pk)
    if request.method == "GET":
        return Response(blog_category_admin_detail_dict(request, c))
    if request.method == "DELETE":
        c.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        c.name = str(data.get("name") or "").strip()[:120] or c.name
    if "slug" in data:
        c.slug = str(data.get("slug") or "").strip()[:200] or c.slug
    if "description" in data:
        c.description = str(data.get("description") or "")
    if "metaTitle" in data:
        c.meta_title = str(data.get("metaTitle") or "")[:255]
    if "metaDescription" in data:
        c.meta_description = str(data.get("metaDescription") or "")
    if "metaKeywords" in data:
        c.meta_keywords = str(data.get("metaKeywords") or "")[:255]
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            c.status = t
    if "position" in data:
        pos = _int(data.get("position"))
        if pos is not None:
            c.position = max(0, pos)
    if "parentId" in data:
        pid = _fk_id(data, "parentId")
        if pid is not None and pid == c.pk:
            return Response({"parentId": ["Cannot be the same category"]}, status=400)
        c.parent_id = pid
    if request.FILES.get("image"):
        c.image = request.FILES["image"]
    try:
        c.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    c = BlogCategory.objects.select_related("parent").get(pk=c.pk)
    return Response(blog_category_admin_detail_dict(request, c))


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_blog_posts(request):
    if request.method == "GET":

        def _filters(qs, req):
            pub = _truthy_param(req.GET.get("published"))
            if pub is not None:
                qs = qs.filter(status=pub)
            cid = _int(req.GET.get("categoryId"))
            if cid is not None:
                qs = qs.filter(category_id=cid)
            feat = _truthy_param(req.GET.get("isFeatured"))
            if feat is not None:
                qs = qs.filter(is_featured=feat)
            return qs

        payload = admin_list_response(
            request,
            BlogPost.objects.select_related("category"),
            search_fields=("title", "slug", "excerpt", "category__name"),
            sort_map={
                "createdAt": "created_at",
                "title": "title",
                "id": "id",
                "published": "status",
                "isFeatured": "is_featured",
                "categoryName": "category__name",
            },
            default_order=("-created_at",),
            serialize=lambda p: blog_post_admin_dict(request, p),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    title = (data.get("title") or "").strip()
    if not title:
        return Response({"title": ["Required"]}, status=400)
    post = BlogPost(title=title, content=str(data.get("content") or ""))
    if "slug" in data and data["slug"]:
        post.slug = str(data["slug"]).strip()[:200]
    post.excerpt = str(data.get("excerpt") or "")
    post.featured_image_alt = str(data.get("featuredImageAlt") or "")[:255]
    post.meta_title = str(data.get("metaTitle") or "")[:255]
    post.meta_description = str(data.get("metaDescription") or "")
    post.meta_keywords = str(data.get("metaKeywords") or "")[:255]
    cid = _fk_id(data, "categoryId")
    if "categoryId" in data:
        post.category_id = cid
    if "published" in data:
        post.status = bool(_truthy(data.get("published")))
    if "isFeatured" in data:
        t = _truthy(data.get("isFeatured"))
        if t is not None:
            post.is_featured = t
    tags = data.get("tags")
    if isinstance(tags, list):
        post.tags = [str(t)[:80] for t in tags if str(t).strip()]
    elif isinstance(tags, str) and tags.strip():
        parsed = _parse_json_field(tags)
        if isinstance(parsed, list):
            post.tags = [str(t)[:80] for t in parsed if str(t).strip()]
    if "publishedAt" in data and data.get("publishedAt"):
        pa = parse_datetime(str(data["publishedAt"]))
        if pa:
            post.published_at = pa
    if request.user.is_authenticated:
        post.author = request.user
    if request.FILES.get("featuredImage"):
        post.featured_image = request.FILES["featuredImage"]
    try:
        post.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(blog_post_admin_dict(request, post), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_blog_post_detail(request, pk: int):
    post = get_object_or_404(BlogPost.objects.select_related("category", "author"), pk=pk)
    if request.method == "GET":
        return Response(blog_post_admin_detail_dict(request, post))
    if request.method == "DELETE":
        post.delete()
        return Response(status=204)
    data = _data(request)
    if "title" in data:
        post.title = str(data.get("title") or "").strip()[:200] or post.title
    if "slug" in data:
        post.slug = str(data.get("slug") or "").strip()[:200] or post.slug
    if "content" in data:
        post.content = str(data.get("content") or "")
    if "excerpt" in data:
        post.excerpt = str(data.get("excerpt") or "")
    if "featuredImageAlt" in data:
        post.featured_image_alt = str(data.get("featuredImageAlt") or "")[:255]
    if "metaTitle" in data:
        post.meta_title = str(data.get("metaTitle") or "")[:255]
    if "metaDescription" in data:
        post.meta_description = str(data.get("metaDescription") or "")
    if "metaKeywords" in data:
        post.meta_keywords = str(data.get("metaKeywords") or "")[:255]
    if "categoryId" in data:
        post.category_id = _fk_id(data, "categoryId")
    if "published" in data:
        post.status = bool(_truthy(data.get("published")))
    if "isFeatured" in data:
        t = _truthy(data.get("isFeatured"))
        if t is not None:
            post.is_featured = t
    if "tags" in data:
        tags = data.get("tags")
        if isinstance(tags, list):
            post.tags = [str(t)[:80] for t in tags if str(t).strip()]
        elif isinstance(tags, str):
            parsed = _parse_json_field(tags)
            if isinstance(parsed, list):
                post.tags = [str(t)[:80] for t in parsed if str(t).strip()]
            else:
                post.tags = []
    if "publishedAt" in data:
        if data.get("publishedAt"):
            pa = parse_datetime(str(data["publishedAt"]))
            post.published_at = pa
        else:
            post.published_at = None
    if request.FILES.get("featuredImage"):
        post.featured_image = request.FILES["featuredImage"]
    try:
        post.save()
    except IntegrityError as e:
        return Response({"detail": str(e)}, status=400)
    post = BlogPost.objects.select_related("category", "author").get(pk=post.pk)
    return Response(blog_post_admin_detail_dict(request, post))


# --- Banners ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_banners(request):
    if request.method == "GET":

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("isActive"))
            if t is not None:
                qs = qs.filter(is_active=t)
            return qs

        payload = admin_list_response(
            request,
            Banner.objects.all(),
            search_fields=("title", "position", "link_url"),
            sort_map={"id": "id", "title": "title"},
            default_order=("-id",),
            serialize=lambda b: banner_dict(request, b),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    title = (data.get("title") or "").strip()
    img = request.FILES.get("image")
    if not title or not img:
        return Response({"title": ["Required"], "image": ["Required"]}, status=400)
    b = Banner(title=title[:120], image=img, link_url=str(data.get("linkUrl") or "")[:200], position=str(data.get("position") or "")[:60])
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            b.is_active = t
    b.save()
    return Response(banner_dict(request, b), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_banner_detail(request, pk: int):
    b = get_object_or_404(Banner, pk=pk)
    if request.method == "GET":
        return Response(banner_dict(request, b))
    if request.method == "DELETE":
        b.delete()
        return Response(status=204)
    data = _data(request)
    if "title" in data:
        b.title = str(data.get("title") or "").strip()[:120] or b.title
    if "linkUrl" in data:
        b.link_url = str(data.get("linkUrl") or "")[:200]
    if "position" in data:
        b.position = str(data.get("position") or "")[:60]
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            b.is_active = t
    if request.FILES.get("image"):
        b.image = request.FILES["image"]
    b.save()
    return Response(banner_dict(request, b))


# --- Locations ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_locations(request):
    if request.method == "GET":

        def _filters(qs, req):
            v = _truthy_param(req.GET.get("inValley"))
            if v is not None:
                qs = qs.filter(in_valley=v)
            return qs

        payload = admin_list_response(
            request,
            Location.objects.all(),
            search_fields=("name", "location", "contact", "map"),
            sort_map={"name": "name", "id": "id"},
            default_order=("name",),
            serialize=lambda loc: location_dict(request, loc),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    loc_str = (data.get("location") or "").strip()
    if not name or not loc_str:
        return Response({"name": ["Required"], "location": ["Required"]}, status=400)
    loc = Location(name=name[:120], location=loc_str[:255])
    loc.contact = str(data.get("contact") or "")[:50]
    loc.time = str(data.get("time") or "")[:100]
    loc.map = str(data.get("map") or "")[:200]
    loc.video_url = str(data.get("videoUrl") or "")[:200]
    if "inValley" in data:
        t = _truthy(data.get("inValley"))
        if t is not None:
            loc.in_valley = t
    if request.FILES.get("image"):
        loc.image = request.FILES["image"]
    loc.save()
    return Response(location_dict(request, loc), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_location_detail(request, pk: int):
    loc = get_object_or_404(Location, pk=pk)
    if request.method == "GET":
        return Response(location_dict(request, loc))
    if request.method == "DELETE":
        loc.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        loc.name = str(data.get("name") or "").strip()[:120] or loc.name
    if "location" in data:
        loc.location = str(data.get("location") or "").strip()[:255] or loc.location
    if "contact" in data:
        loc.contact = str(data.get("contact") or "")[:50]
    if "time" in data:
        loc.time = str(data.get("time") or "")[:100]
    if "map" in data:
        loc.map = str(data.get("map") or "")[:200]
    if "videoUrl" in data:
        loc.video_url = str(data.get("videoUrl") or "")[:200]
    if "inValley" in data:
        t = _truthy(data.get("inValley"))
        if t is not None:
            loc.in_valley = t
    if request.FILES.get("image"):
        loc.image = request.FILES["image"]
    loc.save()
    return Response(location_dict(request, loc))


# --- Shipping places ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_shipping_places(request):
    if request.method == "GET":

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("status"))
            if t is not None:
                qs = qs.filter(status=t)
            return qs

        payload = admin_list_response(
            request,
            ShippingPlace.objects.all(),
            search_fields=("place",),
            sort_map={"place": "place", "price": "price", "id": "id"},
            default_order=("place",),
            serialize=shipping_place_dict,
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    place = (data.get("place") or "").strip()
    if not place:
        return Response({"place": ["Required"]}, status=400)
    price = _dec(data.get("price")) or Decimal("0")
    sp = ShippingPlace(place=place[:120], price=price, status=True)
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            sp.status = t
    sp.save()
    return Response(shipping_place_dict(sp), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_shipping_place_detail(request, pk: int):
    sp = get_object_or_404(ShippingPlace, pk=pk)
    if request.method == "GET":
        return Response(shipping_place_dict(sp))
    if request.method == "DELETE":
        sp.delete()
        return Response(status=204)
    data = _data(request)
    if "place" in data:
        sp.place = str(data.get("place") or "")[:120]
    if "price" in data:
        pr = _dec(data.get("price"))
        if pr is not None:
            sp.price = pr
    if "status" in data:
        t = _truthy(data.get("status"))
        if t is not None:
            sp.status = t
    sp.save()
    return Response(shipping_place_dict(sp))


# --- Booking types ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_booking_types(request):
    if request.method == "GET":
        payload = admin_list_response(
            request,
            BookingType.objects.all(),
            search_fields=("name",),
            sort_map={"name": "name", "id": "id"},
            default_order=("name", "id"),
            serialize=booking_type_admin_dict,
        )
        return Response(payload)
    data = _data(request)
    name = (data.get("name") or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    bt = BookingType(name=name[:120])
    try:
        bt.save()
    except IntegrityError:
        return Response({"name": ["A booking type with this name already exists."]}, status=400)
    return Response(booking_type_admin_dict(bt), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_booking_type_detail(request, pk: int):
    bt = get_object_or_404(BookingType, pk=pk)
    if request.method == "GET":
        return Response(booking_type_admin_dict(bt))
    if request.method == "DELETE":
        bt.delete()
        return Response(status=204)
    data = _data(request)
    if "name" in data:
        name = str(data.get("name") or "").strip()
        if not name:
            return Response({"name": ["Required"]}, status=400)
        bt.name = name[:120]
    try:
        bt.save()
    except IntegrityError:
        return Response({"name": ["A booking type with this name already exists."]}, status=400)
    return Response(booking_type_admin_dict(bt))


def _booking_status_allowed() -> set[str]:
    return {c for c, _ in Booking.StatusChoices.choices}


def _apply_booking_fields(booking: Booking, data: dict[str, Any], *, partial: bool) -> Response | None:
    if "userId" in data or not partial:
        uid = _int(data.get("userId")) if "userId" in data else booking.user_id
        if uid:
            if not User.objects.filter(pk=uid).exists():
                return Response({"userId": ["Invalid customer"]}, status=400)
            booking.user_id = uid
        elif "userId" in data:
            booking.user_id = None
    if "name" in data or not partial:
        name = str(data.get("name") or booking.name or "").strip()
        if not name:
            return Response({"name": ["Required"]}, status=400)
        booking.name = name[:120]
    if "email" in data or not partial:
        email = str(data.get("email") or booking.email or "").strip()
        if not email:
            return Response({"email": ["Required"]}, status=400)
        booking.email = email
    if "date" in data or not partial:
        raw_date = data.get("date") if "date" in data else (booking.date.isoformat() if booking.date else "")
        parsed_date = parse_date(str(raw_date).strip()) if raw_date else None
        if not parsed_date:
            return Response({"date": ["Valid date required (YYYY-MM-DD)"]}, status=400)
        booking.date = parsed_date
    if "time" in data or not partial:
        raw_time = data.get("time") if "time" in data else (booking.time.strftime("%H:%M") if booking.time else "")
        parsed_time = parse_time(str(raw_time).strip()) if raw_time else None
        if not parsed_time:
            return Response({"time": ["Valid time required (HH:MM)"]}, status=400)
        booking.time = parsed_time
    if "bookingTypeId" in data or not partial:
        bt_id = _int(data.get("bookingTypeId")) if "bookingTypeId" in data else booking.booking_type_id
        if not bt_id or not BookingType.objects.filter(pk=bt_id).exists():
            return Response({"bookingTypeId": ["Valid booking type required"]}, status=400)
        booking.booking_type_id = bt_id
    if "status" in data:
        status = str(data.get("status") or "").strip().lower()
        if status not in _booking_status_allowed():
            return Response({"status": ["Invalid status"]}, status=400)
        booking.status = status
    if "rejectReason" in data:
        booking.reject_reason = str(data.get("rejectReason") or "").strip()
    try:
        booking.full_clean()
    except ValidationError as exc:
        return Response(exc.message_dict, status=400)
    return None


# --- Bookings ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_bookings(request):
    if request.method == "GET":

        def _filters(qs, req):
            status = (req.GET.get("status") or "").strip().lower()
            if status:
                qs = qs.filter(status=status)
            bt_id = _int(req.GET.get("bookingTypeId"))
            if bt_id:
                qs = qs.filter(booking_type_id=bt_id)
            return qs

        payload = admin_list_response(
            request,
            Booking.objects.select_related("booking_type", "user").all(),
            search_fields=("name", "email", "user__email", "booking_type__name"),
            sort_map={"name": "name", "date": "date", "status": "status", "id": "id"},
            default_order=("-date", "-time", "-id"),
            serialize=booking_admin_dict,
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    booking = Booking()
    err = _apply_booking_fields(booking, data, partial=False)
    if err:
        return err
    if booking.status not in _booking_status_allowed():
        booking.status = Booking.StatusChoices.PENDING
    booking.save()
    booking = Booking.objects.select_related("booking_type", "user").get(pk=booking.pk)
    return Response(booking_admin_dict(booking), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_booking_detail(request, pk: int):
    booking = get_object_or_404(Booking.objects.select_related("booking_type", "user"), pk=pk)
    if request.method == "GET":
        return Response(booking_admin_dict(booking))
    if request.method == "DELETE":
        booking.delete()
        return Response(status=204)
    data = _data(request)
    err = _apply_booking_fields(booking, data, partial=True)
    if err:
        return err
    booking.save()
    booking.refresh_from_db()
    booking = Booking.objects.select_related("booking_type", "user").get(pk=booking.pk)
    return Response(booking_admin_dict(booking))


# --- FAQs ---


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_faqs(request):
    if request.method == "GET":

        def _filters(qs, req):
            t = _truthy_param(req.GET.get("isActive"))
            if t is not None:
                qs = qs.filter(is_active=t)
            return qs

        payload = admin_list_response(
            request,
            FaqEntry.objects.all(),
            search_fields=("question", "answer"),
            sort_map={"position": "position", "id": "id", "question": "question"},
            default_order=("position", "id"),
            serialize=lambda f: faq_admin_dict(request, f),
            apply_filters=_filters,
        )
        return Response(payload)
    data = _data(request)
    question = (data.get("question") or "").strip()
    answer = str(data.get("answer") or "").strip()
    if not question:
        return Response({"question": ["Required"]}, status=400)
    if not answer:
        return Response({"answer": ["Required"]}, status=400)
    faq = FaqEntry(question=question[:300], answer=answer)
    faq.position = max(0, _int(data.get("position")) or 0)
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            faq.is_active = t
    faq.save()
    return Response(faq_admin_dict(request, faq), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_faq_detail(request, pk: int):
    faq = get_object_or_404(FaqEntry, pk=pk)
    if request.method == "GET":
        return Response(faq_admin_dict(request, faq))
    if request.method == "DELETE":
        faq.delete()
        return Response(status=204)
    data = _data(request)
    if "question" in data:
        q = str(data.get("question") or "").strip()
        if q:
            faq.question = q[:300]
    if "answer" in data:
        faq.answer = str(data.get("answer") or "")
    if "position" in data:
        pos = _int(data.get("position"))
        if pos is not None:
            faq.position = max(0, pos)
    if "isActive" in data:
        t = _truthy(data.get("isActive"))
        if t is not None:
            faq.is_active = t
    faq.save()
    return Response(faq_admin_dict(request, faq))


# --- Flash deals ---


def _apply_flash_lines(deal: FlashDeal, lines: list[Any]) -> None:
    FlashDealProduct.objects.filter(flash_deal=deal).delete()
    seen: set[int] = set()
    for row in lines:
        if not isinstance(row, dict):
            continue
        pid = _int(row.get("productId"))
        if not pid or pid in seen:
            continue
        if not Product.objects.filter(pk=pid).exists():
            continue
        seen.add(pid)
        dt = str(row.get("discountType") or "flat")
        dv = _dec(row.get("discountValue")) or Decimal("0")
        FlashDealProduct.objects.create(flash_deal=deal, product_id=pid, discount_type=dt, discount_value=dv)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_flash_deals(request):
    if request.method == "GET":
        payload = admin_list_response(
            request,
            FlashDeal.objects.all(),
            search_fields=("title", "flashdealproduct_set__product__name", "flashdealproduct_set__product__sku"),
            sort_map={"startTime": "start_time", "endTime": "end_time", "id": "id", "title": "title"},
            default_order=("-start_time",),
            serialize=lambda d: flash_deal_admin_list_dict(request, d),
        )
        return Response(payload)
    data = _data(request)
    title = (data.get("title") or "").strip()
    st = parse_datetime(str(data.get("startTime") or ""))
    et = parse_datetime(str(data.get("endTime") or ""))
    if not title or not st or not et:
        return Response({"title": ["Required"], "startTime": ["Required"], "endTime": ["Required"]}, status=400)
    deal = FlashDeal(title=title[:150], start_time=st, end_time=et)
    if request.FILES.get("bannerImage"):
        deal.banner_image = request.FILES["bannerImage"]
    deal.save()
    lines = _lines_from_data(data)
    if lines is not None:
        _apply_flash_lines(deal, lines)
    return Response(flash_deal_admin_detail_dict(request, deal), status=201)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_flash_deal_detail(request, pk: int):
    deal = get_object_or_404(FlashDeal, pk=pk)
    if request.method == "GET":
        return Response(flash_deal_admin_detail_dict(request, deal))
    if request.method == "DELETE":
        deal.delete()
        return Response(status=204)
    data = _data(request)
    if "title" in data:
        deal.title = str(data.get("title") or "").strip()[:150] or deal.title
    if "startTime" in data:
        st = parse_datetime(str(data.get("startTime") or ""))
        if st:
            deal.start_time = st
    if "endTime" in data:
        et = parse_datetime(str(data.get("endTime") or ""))
        if et:
            deal.end_time = et
    if request.FILES.get("bannerImage"):
        deal.banner_image = request.FILES["bannerImage"]
    deal.save()
    if "lines" in data:
        lines = _lines_from_data(data)
        if lines is not None:
            _apply_flash_lines(deal, lines)
    return Response(flash_deal_admin_detail_dict(request, deal))


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_slug_availability(request):
    """Return slugify(slug) and whether that slug is unused for the given model (admin UI)."""
    resource = str(request.query_params.get("resource") or "").strip().lower()
    raw = str(request.query_params.get("slug") or "").strip()
    exclude_id = _int(request.query_params.get("excludeId"))

    model = _SLUG_MODELS.get(resource)
    if not model:
        return Response({"detail": "Unknown resource"}, status=400)

    normalized = slugify(raw) if raw else ""
    if not normalized:
        return Response({"normalizedSlug": "", "available": True})

    qs = model.objects.filter(slug=normalized)
    if exclude_id is not None:
        qs = qs.exclude(pk=exclude_id)
    return Response({"normalizedSlug": normalized, "available": not qs.exists()})
