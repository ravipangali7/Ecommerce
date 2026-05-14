"""Shared admin list: pagination, search, sort, filters → normalized JSON."""
from __future__ import annotations

from dataclasses import dataclass
from math import ceil
from typing import Any, Callable, Iterable

from django.db.models import CharField, Q, QuerySet
from django.db.models.functions import Cast
from django.http import HttpRequest


DEFAULT_PAGE_LIMIT = 25
MAX_PAGE_LIMIT = 200


def _int_param(raw: str | None) -> int | None:
    if raw is None or raw == "":
        return None
    try:
        return int(raw)
    except (ValueError, TypeError):
        return None


def _truthy_param(raw: str | None) -> bool | None:
    if raw is None or raw == "":
        return None
    s = str(raw).strip().lower()
    if s in ("true", "1", "yes", "on"):
        return True
    if s in ("false", "0", "no", "off"):
        return False
    return None


@dataclass
class AdminListParams:
    page: int
    limit: int
    search: str
    sort_by: str | None
    sort_dir: str  # asc | desc


def parse_admin_list_params(request: HttpRequest) -> AdminListParams:
    page = max(1, _int_param(request.GET.get("page")) or 1)
    lim = _int_param(request.GET.get("limit"))
    if lim is None or lim < 1:
        lim = DEFAULT_PAGE_LIMIT
    lim = min(lim, MAX_PAGE_LIMIT)
    search = (request.GET.get("search") or request.GET.get("q") or "").strip()
    sort_by = (request.GET.get("sortBy") or request.GET.get("sort_by") or "").strip() or None
    sort_dir = (request.GET.get("sortDir") or request.GET.get("sort_dir") or "desc").strip().lower()
    if sort_dir not in ("asc", "desc"):
        sort_dir = "desc"
    return AdminListParams(page=page, limit=lim, search=search, sort_by=sort_by, sort_dir=sort_dir)


def apply_icontains_search(qs: QuerySet, term: str, fields: Iterable[str]) -> QuerySet:
    if not term:
        return qs
    fields_list = list(fields)
    # Integer PKs: icontains on id requires a text cast (supported across DBs).
    if "id" in fields_list:
        qs = qs.annotate(_admin_search_id_text=Cast("id", CharField()))
    q = Q()
    for f in fields_list:
        if f == "id":
            q |= Q(_admin_search_id_text__icontains=term)
        else:
            q |= Q(**{f"{f}__icontains": term})
    return qs.filter(q).distinct()


def apply_sort(
    qs: QuerySet,
    params: AdminListParams,
    sort_map: dict[str, str],
    default_order: tuple[str, ...] | list[str],
) -> QuerySet:
    if params.sort_by and params.sort_by in sort_map:
        field = sort_map[params.sort_by]
        prefix = "-" if params.sort_dir == "desc" else ""
        return qs.order_by(f"{prefix}{field}", "-id")
    return qs.order_by(*default_order)


def slice_paginate(qs: QuerySet, page: int, limit: int) -> tuple[list[Any], int]:
    total = qs.count()
    start = (page - 1) * limit
    return list(qs[start : start + limit]), total


def build_list_payload(
    *,
    params: AdminListParams,
    results: list[Any],
    total: int,
) -> dict[str, Any]:
    total_pages = max(1, ceil(total / params.limit)) if total else 0
    return {
        "results": results,
        "count": total,
        "page": params.page,
        "limit": params.limit,
        "totalPages": total_pages,
        "hasNext": params.page * params.limit < total,
        "hasPrev": params.page > 1 and total > 0,
    }


def admin_list_response(
    request: HttpRequest,
    base_qs: QuerySet,
    *,
    search_fields: Iterable[str],
    sort_map: dict[str, str],
    default_order: tuple[str, ...] | list[str],
    serialize: Callable[[Any], Any],
    apply_filters: Callable[[QuerySet, HttpRequest], QuerySet] | None = None,
) -> dict[str, Any]:
    params = parse_admin_list_params(request)
    qs = base_qs.all()
    if apply_filters:
        qs = apply_filters(qs, request)
    qs = apply_icontains_search(qs, params.search, search_fields)
    qs = apply_sort(qs, params, sort_map, default_order)
    rows, total = slice_paginate(qs, params.page, params.limit)
    return build_list_payload(params=params, results=[serialize(r) for r in rows], total=total)
