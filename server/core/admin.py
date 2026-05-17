from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.utils.html import format_html

from .models import (
    FeatureSetting,
    Banner,
    BlogCategory,
    BlogPost,
    Booking,
    BookingType,
    Brand,
    Cart,
    Category,
    ChildCategory,
    ContactMessage,
    Coupon,
    FaqEntry,
    CustomerProfile,
    EmiApplication,
    FlashDeal,
    FlashDealProduct,
    Location,
    NewsletterMessage,
    Order,
    OrderItem,
    Page,
    PartialPayment,
    PaymentMethod,
    PointsTransaction,
    PreBooking,
    Product,
    ProductImage,
    ProductInquiry,
    ProductReview,
    Referral,
    Refund,
    Setting,
    ShippingPlace,
    SubCategory,
    Subscriber,
    Transaction,
    Unit,
    User,
    Wishlist,
)


class ImagePreviewAdminMixin:
    @admin.display(description="Image")
    def image_preview(self, obj):
        image = None
        for field_name in ["image", "image_url", "featured_image", "site_logo", "banner_image", "profile_photo"]:
            image = getattr(obj, field_name, None)
            if image:
                break
        if image:
            return format_html(
                '<img src="{}" loading="lazy" style="height:48px;width:48px;object-fit:cover;border-radius:6px;" />',
                image.url,
            )
        return "-"


class ProductImageInline(admin.StackedInline):
    model = ProductImage
    extra = 1
    fields = ("variation", "image_url")


class FlashDealProductInline(admin.StackedInline):
    model = FlashDealProduct
    extra = 1
    autocomplete_fields = ("product",)


class OrderItemInline(admin.StackedInline):
    model = OrderItem
    extra = 0
    autocomplete_fields = ("product",)
    fields = ("product", "variant_combination", "quantity", "price", "discount", "status", "is_free")


class PartialPaymentInline(admin.StackedInline):
    model = PartialPayment
    extra = 0
    fields = (
        "payment_number",
        "amount",
        "payment_method",
        "payment_status",
        "transaction_id",
        "payment_date",
        "payment_screenshot",
        "notes",
    )


@admin.register(User)
class UserAdmin(BaseUserAdmin, ImagePreviewAdminMixin):
    list_display = (
        "id",
        "image_preview",
        "email",
        "username",
        "role",
        "phone",
        "points",
        "is_active",
        "is_staff",
        "last_login_at",
        "created_at",
    )
    list_filter = ("role", "is_active", "is_staff", "is_superuser")
    search_fields = ("email", "username", "first_name", "last_name", "phone", "referral_code", "earn_code")
    ordering = ("-created_at",)
    readonly_fields = ("referral_code", "earn_code", "last_login_at", "date_joined", "last_login", "image_preview")
    fieldsets = (
        ("Account", {"fields": ("email", "username", "password", "role", "is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Profile", {"fields": ("first_name", "last_name", "phone", "profile_photo", "image_preview", "google_id")}),
        ("Referral & Points", {"fields": ("referral_code", "earn_code", "referred_by", "points")}),
        ("Auth Timestamps", {"fields": ("last_login", "last_login_at", "date_joined", "email_verified_at")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "username", "password1", "password2", "role", "is_staff", "is_active")}),
    )


@admin.register(FeatureSetting)
class FeatureSettingAdmin(admin.ModelAdmin):
    list_display = ("id", "model_name", "label", "is_active", "in_navbar")
    list_filter = ("is_active", "in_navbar")
    search_fields = ("model_name", "label")
    ordering = ("model_name",)


@admin.register(Setting)
class SettingAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "site_name", "emi_enable", "per_refer_point", "per_order_point", "balance", "updated_at")
    search_fields = ("site_name", "whatsapp_share_number")
    readonly_fields = ("image_preview",)


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "name", "slug", "status", "featured", "created_at")
    search_fields = ("name", "slug")
    list_filter = ("status", "featured")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(SubCategory)
class SubCategoryAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "name", "category", "slug", "created_at")
    search_fields = ("name", "slug", "category__name")
    list_filter = ("category",)
    autocomplete_fields = ("category",)


@admin.register(ChildCategory)
class ChildCategoryAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "name", "sub_category", "slug", "created_at")
    search_fields = ("name", "slug", "sub_category__name")
    autocomplete_fields = ("sub_category",)


@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "name", "slug", "created_at")
    search_fields = ("name", "slug")


@admin.register(Unit)
class UnitAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "created_at")
    search_fields = ("name",)


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = (
        "id",
        "name",
        "sku",
        "category",
        "brand",
        "price",
        "discount",
        "discount_type",
        "final_price_display",
        "stock",
        "is_active",
        "is_featured",
        "views",
        "created_at",
    )
    list_filter = ("is_active", "is_featured", "emi_eligible", "category", "brand")
    search_fields = ("name", "sku", "slug", "meta_title")
    autocomplete_fields = ("category", "subcategory", "child_category", "brand", "unit", "free_product")
    inlines = (ProductImageInline,)
    readonly_fields = ("final_price_display",)

    @admin.display(description="Final Price")
    def final_price_display(self, obj):
        return obj.final_price


@admin.register(ProductImage)
class ProductImageAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "product", "variation", "created_at")
    search_fields = ("product__name", "variation")
    autocomplete_fields = ("product",)


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "session_id", "product", "quantity", "price", "created_at")
    search_fields = ("session_id", "product__name", "user__email")
    autocomplete_fields = ("user", "product")


@admin.register(Wishlist)
class WishlistAdmin(admin.ModelAdmin):
    list_display = ("id", "customer", "product", "created_at")
    search_fields = ("customer__email", "product__name")
    autocomplete_fields = ("customer", "product")


@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = ("id", "code", "discount_type", "discount_value", "start_date", "end_date", "usage_limit", "used_count")
    list_filter = ("discount_type",)
    search_fields = ("code", "description")


@admin.register(FlashDeal)
class FlashDealAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "title", "image_preview", "start_time", "end_time", "created_at")
    inlines = (FlashDealProductInline,)
    search_fields = ("title",)


@admin.register(FlashDealProduct)
class FlashDealProductAdmin(admin.ModelAdmin):
    list_display = ("id", "flash_deal", "product", "discount_type", "discount_value", "created_at")
    autocomplete_fields = ("flash_deal", "product")


@admin.register(ShippingPlace)
class ShippingPlaceAdmin(admin.ModelAdmin):
    list_display = ("id", "place", "price", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("place",)


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "order_number",
        "customer",
        "payment_method",
        "payment_status",
        "order_status",
        "subtotal",
        "discount",
        "shipping_fee",
        "total",
        "paid_amount",
        "due_amount_display",
        "placed_at",
    )
    list_filter = ("payment_status", "order_status", "payment_method")
    search_fields = ("order_number", "customer__email", "shipping_name", "shipping_phone")
    autocomplete_fields = ("customer", "shipping_place")
    inlines = (OrderItemInline, PartialPaymentInline)
    readonly_fields = ("due_amount_display",)

    @admin.display(description="Due Amount")
    def due_amount_display(self, obj):
        return obj.due_amount()


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ("id", "order", "product", "variant_combination", "quantity", "price", "discount", "status", "is_free")
    list_filter = ("status", "is_free")
    autocomplete_fields = ("order", "product")
    search_fields = ("order__order_number", "product__name", "variant_combination")


@admin.register(PartialPayment)
class PartialPaymentAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "payment_number", "order", "pre_booking", "amount", "payment_method", "payment_status", "payment_date")
    list_filter = ("payment_status", "payment_method")
    search_fields = ("payment_number", "transaction_id")
    autocomplete_fields = ("order", "pre_booking", "created_by", "approved_by", "rejected_by")


@admin.register(PreBooking)
class PreBookingAdmin(admin.ModelAdmin):
    list_display = ("id", "customer", "product", "quantity", "status", "created_at")
    list_filter = ("status",)
    autocomplete_fields = ("customer", "product")
    search_fields = ("customer__email", "product__name")


@admin.register(PaymentMethod)
class PaymentMethodAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "title", "type", "is_default", "is_active", "created_at")
    list_filter = ("type", "is_default", "is_active")
    search_fields = ("title", "user__email")
    autocomplete_fields = ("user",)


@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = ("id", "customer", "order", "refund_amount", "currency", "status", "processed_at")
    list_filter = ("status", "currency")
    search_fields = ("order__order_number", "customer__email")
    autocomplete_fields = ("customer", "order", "payment_method", "processed_by")


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "transaction_type", "amount", "balance_before", "balance_after", "status", "transaction_date")
    list_filter = ("transaction_type", "status")
    search_fields = ("user__email", "description", "reference_type")
    autocomplete_fields = ("user", "order")


@admin.register(CustomerProfile)
class CustomerProfileAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "created_at", "updated_at")
    autocomplete_fields = ("user",)


@admin.register(ProductReview)
class ProductReviewAdmin(admin.ModelAdmin):
    list_display = ("id", "customer", "product", "rating", "is_reported", "is_approved", "created_at")
    list_filter = ("rating", "is_reported", "is_approved")
    search_fields = ("customer__email", "product__name", "review")
    autocomplete_fields = ("customer", "product")


@admin.register(EmiApplication)
class EmiApplicationAdmin(admin.ModelAdmin):
    list_display = ("id", "customer", "product", "emi_amount", "tenure_months", "interest_rate", "total_amount", "status")
    list_filter = ("status",)
    search_fields = ("customer__email", "customer_name", "customer_phone", "product__name")
    autocomplete_fields = ("customer", "product")


@admin.register(Page)
class PageAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "title", "slug", "status", "position", "in_header", "in_footer", "author", "published_at")
    list_filter = ("status", "in_header", "in_footer")
    search_fields = ("title", "slug", "meta_title")
    autocomplete_fields = ("author",)
    prepopulated_fields = {"slug": ("title",)}


@admin.register(BlogCategory)
class BlogCategoryAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "name", "slug", "parent", "status", "position", "created_at")
    list_filter = ("status",)
    search_fields = ("name", "slug")
    autocomplete_fields = ("parent",)


@admin.register(BlogPost)
class BlogPostAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "title", "category", "author", "status", "is_featured", "views", "reading_time", "published_at")
    list_filter = ("status", "is_featured", "category")
    search_fields = ("title", "slug", "meta_title")
    autocomplete_fields = ("author", "category")
    prepopulated_fields = {"slug": ("title",)}


@admin.register(Banner)
class BannerAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "title", "position", "is_active", "created_at")
    list_filter = ("is_active", "position")
    search_fields = ("title", "position")


@admin.register(Subscriber)
class SubscriberAdmin(admin.ModelAdmin):
    list_display = ("id", "email", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("email",)


@admin.register(NewsletterMessage)
class NewsletterMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "subject", "status", "sent_count", "created_by", "sent_at", "created_at")
    list_filter = ("status",)
    search_fields = ("subject", "message")
    autocomplete_fields = ("created_by",)


@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "email", "subject", "is_read", "created_at")
    list_filter = ("is_read",)
    search_fields = ("name", "email", "subject", "message")


@admin.register(BookingType)
class BookingTypeAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "created_at")
    search_fields = ("name",)


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "name", "email", "booking_type", "date", "time", "status", "created_at")
    list_filter = ("status", "booking_type", "date")
    search_fields = ("name", "email", "user__email")
    autocomplete_fields = ("user", "booking_type")
    readonly_fields = ("created_at", "updated_at")


@admin.register(ProductInquiry)
class ProductInquiryAdmin(admin.ModelAdmin):
    list_display = ("id", "product", "name", "email", "is_public", "is_read", "created_at")
    list_filter = ("is_public", "is_read")
    search_fields = ("name", "email", "phone", "question", "answer", "product__name")
    autocomplete_fields = ("product", "customer", "answered_by")
    readonly_fields = ("created_at", "updated_at", "answered_at")


@admin.register(FaqEntry)
class FaqEntryAdmin(admin.ModelAdmin):
    list_display = ("id", "question", "position", "is_active", "updated_at")
    list_filter = ("is_active",)
    search_fields = ("question", "answer")
    ordering = ("position", "id")


@admin.register(Location)
class LocationAdmin(admin.ModelAdmin, ImagePreviewAdminMixin):
    list_display = ("id", "image_preview", "name", "location", "contact", "in_valley", "created_at")
    list_filter = ("in_valley",)
    search_fields = ("name", "location", "contact")


@admin.register(Referral)
class ReferralAdmin(admin.ModelAdmin):
    list_display = ("id", "referrer", "referred_user", "points_awarded", "status", "created_at")
    list_filter = ("status",)
    autocomplete_fields = ("referrer", "referred_user")


@admin.register(PointsTransaction)
class PointsTransactionAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "type", "points", "balance_before", "balance_after", "order", "created_at")
    list_filter = ("type",)
    search_fields = ("user__email", "description")
    autocomplete_fields = ("user", "order")
