from decimal import Decimal
from io import BytesIO
from os.path import splitext
from uuid import uuid4

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import models
from django.utils import timezone
from django.utils.text import slugify
from PIL import Image, UnidentifiedImageError


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        self._convert_image_fields_to_webp()
        super().save(*args, **kwargs)

    def _convert_image_fields_to_webp(self):
        for field in self._meta.fields:
            if not isinstance(field, models.ImageField):
                continue

            file_obj = getattr(self, field.name, None)
            if not file_obj or getattr(file_obj, "_committed", True):
                continue

            try:
                file_obj.seek(0)
                image = Image.open(file_obj)
                if image.mode not in ("RGB", "RGBA"):
                    image = image.convert("RGBA" if "A" in image.getbands() else "RGB")

                output = BytesIO()
                image.save(output, format="WEBP", quality=85, method=6)
                output.seek(0)

                base_name, _ = splitext(file_obj.name or field.name)
                setattr(self, field.name, ContentFile(output.read(), name=f"{base_name}.webp"))
            except (UnidentifiedImageError, OSError, ValueError):
                # Keep original upload if Pillow cannot process the file as an image.
                continue

    class Meta:
        abstract = True


class User(AbstractUser, TimeStampedModel):
    class RoleChoices(models.TextChoices):
        ADMIN = "admin", "Admin"
        CUSTOMER = "customer", "Customer"

    username = models.CharField(max_length=150, unique=True, null=True, blank=True)
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=20, choices=RoleChoices.choices, default=RoleChoices.CUSTOMER)
    phone = models.CharField(max_length=20, blank=True)
    profile_photo = models.ImageField(upload_to="users/profiles/", blank=True, null=True)
    last_login_at = models.DateTimeField(blank=True, null=True)
    referral_code = models.CharField(max_length=32, unique=True, blank=True)
    earn_code = models.CharField(max_length=32, unique=True, blank=True)
    points = models.PositiveIntegerField(default=0)
    google_id = models.CharField(max_length=255, blank=True)
    referred_by = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="referrals")
    email_verified_at = models.DateTimeField(blank=True, null=True)
    remember_token = models.TextField(blank=True)
    fcm_token = models.TextField(blank=True, default="")

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]

    def save(self, *args, **kwargs):
        if not self.referral_code:
            self.referral_code = self.generate_referral_code()
        if not self.earn_code:
            self.earn_code = self.generate_earn_code()
        super().save(*args, **kwargs)

    def generate_referral_code(self):
        return f"REF-{uuid4().hex[:10].upper()}"

    def generate_earn_code(self):
        return f"EARN-{uuid4().hex[:8].upper()}"

    def use_points(self, points):
        if points > self.points:
            return False
        self.points -= points
        self.save(update_fields=["points", "updated_at"])
        return True

    def get_available_points(self):
        return self.points

    def __str__(self):
        full_name = self.get_full_name().strip()
        return f"{full_name or self.email} ({self.role})"


class WebPushToken(TimeStampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="web_push_tokens")
    token = models.CharField(max_length=255, unique=True)
    user_agent = models.CharField(max_length=500, blank=True)
    is_active = models.BooleanField(default=True)
    last_seen_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ("-last_seen_at", "-id")

    def __str__(self):
        return f"{self.user_id}:{self.token[:18]}"


class Setting(TimeStampedModel):
    site_name = models.CharField(max_length=200, default="Ecommerce Store")
    site_meta_description = models.TextField(
        blank=True,
        default="",
        help_text="Default meta description for the storefront (home page and SEO fallback).",
    )
    site_logo = models.ImageField(upload_to="settings/", blank=True, null=True)
    site_favicon = models.ImageField(upload_to="settings/", blank=True, null=True)
    cover_image = models.ImageField(upload_to="settings/", blank=True, null=True)
    scrolling_text = models.CharField(max_length=300, blank=True)
    scrolling_text_bg_color = models.CharField(max_length=20, blank=True, default="")
    qr_payment_image = models.ImageField(upload_to="settings/payments/", blank=True, null=True)
    esewa_qr = models.ImageField(upload_to="settings/payments/", blank=True, null=True)
    khalti_qr = models.ImageField(upload_to="settings/payments/", blank=True, null=True)
    bank_qr = models.ImageField(upload_to="settings/payments/", blank=True, null=True)
    whatsapp_share_number = models.CharField(max_length=30, blank=True)
    contact_email = models.CharField(max_length=254, blank=True)
    contact_address = models.TextField(blank=True)
    map_url = models.TextField(
        blank=True,
        default="",
        help_text="Google Maps embed URL, iframe HTML snippet, or a map link for the contact page.",
    )
    facebook_url = models.URLField(max_length=500, blank=True, default="")
    instagram_url = models.URLField(max_length=500, blank=True, default="")
    youtube_url = models.URLField(max_length=500, blank=True, default="")
    tiktok_url = models.URLField(max_length=500, blank=True, default="")
    google_analytics_script = models.TextField(blank=True, default="")
    microsoft_clarity_script = models.TextField(blank=True, default="")
    facebook_pixel_script = models.TextField(blank=True, default="")
    chatbot_script = models.TextField(blank=True, default="")
    emi_enable = models.BooleanField(default=False)
    emi_minimum_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    emi_interest_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    emi_tenure_options = models.JSONField(default=list, blank=True)
    emi_processing_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    per_refer_point = models.PositiveIntegerField(default=0)
    per_order_commission = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    per_order_point = models.PositiveIntegerField(default=0)
    google_login_enable = models.BooleanField(default=False)
    google_client_id = models.CharField(max_length=255, blank=True)
    google_client_secret = models.CharField(max_length=255, blank=True)
    email_username = models.CharField(max_length=255, blank=True)
    email_password = models.CharField(max_length=255, blank=True)
    email_from_email = models.CharField(max_length=254, blank=True)
    email_from_name = models.CharField(max_length=255, blank=True)
    apply_share_link = models.URLField(blank=True)
    balance = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    free_shipping_above = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=20000,
        help_text="Orders with subtotal at or above this amount get shipping fee 0.",
    )
    color_json = models.JSONField(
        default=dict,
        blank=True,
        help_text="Storefront and admin theme overrides (camelCase keys, e.g. primary, textPrimary).",
    )
    STOREFRONT_THEME_GENERAL = "general"
    STOREFRONT_THEME_COSMETIC = "cosmetic"
    STOREFRONT_THEME_CHOICES = [
        (STOREFRONT_THEME_GENERAL, "General (blue)"),
        (STOREFRONT_THEME_COSMETIC, "Cosmetic (pink)"),
    ]
    storefront_theme = models.CharField(
        max_length=20,
        choices=STOREFRONT_THEME_CHOICES,
        default=STOREFRONT_THEME_GENERAL,
        help_text="Storefront layout and default color palette (general or cosmetic).",
    )
    nav_json = models.JSONField(
        default=list,
        blank=True,
        help_text="Storefront header navigation tree (order, active/inactive, nested submenus).",
    )

    def __str__(self):
        return self.site_name


class Category(TimeStampedModel):
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, blank=True)
    image = models.ImageField(upload_to="categories/", blank=True, null=True)
    status = models.BooleanField(default=True)
    featured = models.BooleanField(default=False)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class SubCategory(TimeStampedModel):
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="subcategories")
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, blank=True)
    image = models.ImageField(upload_to="subcategories/", blank=True, null=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class ChildCategory(TimeStampedModel):
    sub_category = models.ForeignKey(SubCategory, on_delete=models.CASCADE, related_name="child_categories")
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, blank=True)
    image = models.ImageField(upload_to="childcategories/", blank=True, null=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Brand(TimeStampedModel):
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, blank=True)
    image = models.ImageField(upload_to="brands/", blank=True, null=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Unit(TimeStampedModel):
    name = models.CharField(max_length=50, unique=True)

    def __str__(self):
        return self.name


class Product(TimeStampedModel):
    class DiscountTypeChoices(models.TextChoices):
        FLAT = "flat", "Flat"
        PERCENTAGE = "percentage", "Percentage"

    name = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, blank=True)
    sku = models.CharField(max_length=100, unique=True)
    is_pos = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    short_description = models.TextField(blank=True)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name="products")
    subcategory = models.ForeignKey(SubCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name="products")
    child_category = models.ForeignKey(ChildCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name="products")
    brand = models.ForeignKey(Brand, on_delete=models.SET_NULL, null=True, blank=True, related_name="products")
    unit = models.ForeignKey(Unit, on_delete=models.SET_NULL, null=True, blank=True, related_name="products")
    stock = models.PositiveIntegerField(default=0)
    weight = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_type = models.CharField(max_length=20, choices=DiscountTypeChoices.choices, default=DiscountTypeChoices.FLAT)
    is_active = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    emi_eligible = models.BooleanField(default=False)
    emi_downpayment_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        help_text="Minimum down payment as % of financed price when EMI applies; 0 = no product-specific minimum.",
    )
    has_variations = models.BooleanField(default=False)
    meta_title = models.CharField(max_length=255, blank=True)
    meta_description = models.TextField(blank=True)
    seo_keywords = models.CharField(max_length=255, blank=True)
    is_launch = models.BooleanField(default=True)
    prebook_advance = models.BooleanField(default=False)
    prebook_advance_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    free_product = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="products_with_this_as_free")
    is_featured_free_gift = models.BooleanField(default=False)
    variants_data = models.JSONField(default=dict, blank=True)
    is_guaranteed = models.BooleanField(default=False)
    guarantee_text = models.CharField(max_length=255, blank=True)
    views = models.PositiveIntegerField(default=0)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def clean(self):
        errors = {}
        if self.prebook_advance and self.prebook_advance_amount <= 0:
            errors["prebook_advance_amount"] = "Advance amount must be greater than zero for pre-book products."
        pct = self.emi_downpayment_percentage or Decimal("0")
        if pct < 0:
            errors["emi_downpayment_percentage"] = "Cannot be negative."
        elif pct >= Decimal("100"):
            errors["emi_downpayment_percentage"] = "Must be less than 100 so a financed principal remains."
        if errors:
            raise ValidationError(errors)

    @property
    def final_price(self):
        if self.discount <= 0:
            return self.price
        if self.discount_type == self.DiscountTypeChoices.PERCENTAGE:
            return self.price - ((self.price * self.discount) / Decimal("100"))
        return max(self.price - self.discount, Decimal("0"))

    def __str__(self):
        return self.name


class ProductImage(TimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    variation = models.CharField(max_length=120, blank=True)
    image_url = models.ImageField(upload_to="products/images/")
    is_main = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.product.name} image"


class Cart(TimeStampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name="carts")
    session_id = models.CharField(max_length=100, blank=True)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="cart_lines")
    parent_product = models.ForeignKey(
        Product, on_delete=models.CASCADE, null=True, blank=True, related_name="free_gift_cart_lines"
    )
    is_free_gift = models.BooleanField(default=False)
    variations_data = models.JSONField(default=dict, blank=True)
    variation_details = models.CharField(max_length=255, blank=True)
    quantity = models.PositiveIntegerField(default=1)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    def __str__(self):
        return f"Cart #{self.id}"


class Wishlist(TimeStampedModel):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="wishlists")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="wishlists")

    class Meta:
        unique_together = ("customer", "product")

    def __str__(self):
        return f"{self.customer} -> {self.product}"


class Coupon(TimeStampedModel):
    class DiscountTypeChoices(models.TextChoices):
        FLAT = "flat", "Flat"
        PERCENTAGE = "percentage", "Percentage"

    code = models.CharField(max_length=30, unique=True)
    description = models.TextField(blank=True)
    discount_type = models.CharField(max_length=20, choices=DiscountTypeChoices.choices, default=DiscountTypeChoices.FLAT)
    discount_value = models.DecimalField(max_digits=12, decimal_places=2)
    start_date = models.DateTimeField()
    end_date = models.DateTimeField()
    usage_limit = models.PositiveIntegerField(default=0)
    used_count = models.PositiveIntegerField(default=0)

    def is_valid(self):
        now = timezone.now()
        within_date = self.start_date <= now <= self.end_date
        within_limit = self.usage_limit == 0 or self.used_count < self.usage_limit
        return within_date and within_limit

    def calculate_discount(self, amount):
        if self.discount_type == self.DiscountTypeChoices.PERCENTAGE:
            return (amount * self.discount_value) / Decimal("100")
        return min(amount, self.discount_value)

    def increment_used_count(self):
        self.used_count += 1
        self.save(update_fields=["used_count", "updated_at"])

    def __str__(self):
        return self.code


class FlashDeal(TimeStampedModel):
    title = models.CharField(max_length=150)
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()
    banner_image = models.ImageField(upload_to="flash-deals/", blank=True, null=True)
    products = models.ManyToManyField(Product, through="FlashDealProduct", related_name="flash_deals")

    def __str__(self):
        return self.title


class FlashDealProduct(TimeStampedModel):
    class DiscountTypeChoices(models.TextChoices):
        FLAT = "flat", "Flat"
        PERCENTAGE = "percentage", "Percentage"

    flash_deal = models.ForeignKey(FlashDeal, on_delete=models.CASCADE)
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    discount_type = models.CharField(max_length=20, choices=DiscountTypeChoices.choices, default=DiscountTypeChoices.FLAT)
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    class Meta:
        unique_together = ("flash_deal", "product")


class PushNotificationCampaign(TimeStampedModel):
    class TypeChoices(models.TextChoices):
        NEW_PRODUCT = "new_product", "New Product"
        FLASH_DEAL = "flash_deal", "Flash Deal"
        COUPON = "coupon", "Coupon"
        GENERAL = "general", "General Notification"

    type = models.CharField(max_length=30, choices=TypeChoices.choices, default=TypeChoices.GENERAL)
    title = models.CharField(max_length=150)
    body = models.TextField()
    image_url = models.URLField(max_length=1000, blank=True)
    redirect_url = models.URLField(max_length=1000, blank=True)
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name="push_campaigns")
    flash_deal = models.ForeignKey(FlashDeal, on_delete=models.SET_NULL, null=True, blank=True, related_name="push_campaigns")
    coupon = models.ForeignKey(Coupon, on_delete=models.SET_NULL, null=True, blank=True, related_name="push_campaigns")
    sent_count = models.PositiveIntegerField(default=0)
    failed_count = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_push_campaigns",
    )

    class Meta:
        ordering = ("-created_at", "-id")

    def __str__(self):
        return f"{self.get_type_display()} - {self.title}"


class ShippingPlace(TimeStampedModel):
    place = models.CharField(max_length=120)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.BooleanField(default=True)

    def __str__(self):
        return self.place


class Order(TimeStampedModel):
    class OrderTypeChoices(models.TextChoices):
        DELIVERY = "delivery", "Delivery"
        PICKUP = "pickup", "Pickup"

    class PaymentStatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    class OrderStatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        DELIVERED = "delivered", "Delivered"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="customer_orders")
    shipping_place = models.ForeignKey(ShippingPlace, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    pickup_location = models.ForeignKey("Location", on_delete=models.SET_NULL, null=True, blank=True, related_name="pickup_orders")
    order_type = models.CharField(max_length=20, choices=OrderTypeChoices.choices, default=OrderTypeChoices.DELIVERY)
    pickup_date_time = models.DateTimeField(blank=True, null=True)
    order_number = models.CharField(max_length=40, unique=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    shipping_fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    payment_method = models.CharField(max_length=40, blank=True)
    payment_status = models.CharField(max_length=20, choices=PaymentStatusChoices.choices, default=PaymentStatusChoices.PENDING)
    order_status = models.CharField(max_length=20, choices=OrderStatusChoices.choices, default=OrderStatusChoices.PENDING)
    placed_at = models.DateTimeField(default=timezone.now)
    order_notes = models.TextField(blank=True)
    shipping_name = models.CharField(max_length=120, blank=True)
    shipping_email = models.EmailField(blank=True)
    shipping_phone = models.CharField(max_length=30, blank=True)
    shipping_country = models.CharField(max_length=80, blank=True)
    shipping_street_address = models.CharField(max_length=255, blank=True)
    shipping_city = models.CharField(max_length=80, blank=True)
    shipping_state = models.CharField(max_length=80, blank=True)
    shipping_postal_code = models.CharField(max_length=20, blank=True)
    billing_name = models.CharField(max_length=120, blank=True)
    billing_email = models.EmailField(blank=True)
    billing_phone = models.CharField(max_length=30, blank=True)
    billing_country = models.CharField(max_length=80, blank=True)
    billing_street_address = models.CharField(max_length=255, blank=True)
    billing_city = models.CharField(max_length=80, blank=True)
    billing_state = models.CharField(max_length=80, blank=True)
    billing_postal_code = models.CharField(max_length=20, blank=True)
    coupon_code = models.CharField(max_length=30, blank=True)
    coupon_discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    coupon_discount_type = models.CharField(max_length=20, blank=True)
    points_used = models.PositiveIntegerField(default=0)
    earn_code = models.CharField(max_length=32, blank=True)
    cancelled_at = models.DateTimeField(blank=True, null=True)
    cancellation_reason = models.TextField(blank=True)
    admin_note = models.TextField(blank=True)
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    inventory_deducted_at = models.DateTimeField(blank=True, null=True)
    ncm_vendor_order_id = models.PositiveBigIntegerField(blank=True, null=True, db_index=True)
    ncm_track_id = models.CharField(max_length=64, blank=True)
    ncm_last_delivery_status = models.CharField(max_length=255, blank=True)
    ncm_status_updated_at = models.DateTimeField(blank=True, null=True)
    ncm_delivery_type = models.CharField(max_length=40, blank=True)
    ncm_from_branch = models.CharField(max_length=80, blank=True)
    ncm_to_branch = models.CharField(max_length=80, blank=True)

    def calculate_totals(self):
        self.total = (self.subtotal + self.shipping_fee) - self.discount
        return self.total

    def due_amount(self):
        return max(self.total - self.paid_amount, Decimal("0"))

    def __str__(self):
        return self.order_number


class NcmWebhookEvent(TimeStampedModel):
    """Idempotency log for Nepal Can Move webhook deliveries."""

    idempotency_key = models.CharField(max_length=190, unique=True)
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="ncm_webhook_events")
    event_name = models.CharField(max_length=80, blank=True)
    payload_hash = models.CharField(max_length=64, blank=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self):
        return self.idempotency_key[:40]


class OrderItem(TimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, related_name="order_items")
    variant_combination = models.CharField(max_length=255, blank=True)
    quantity = models.PositiveIntegerField(default=1)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, default="pending")
    is_free = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.order.order_number} - {self.product}"


class PreBooking(TimeStampedModel):
    class StatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="pre_bookings")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="pre_bookings")
    quantity = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    notes = models.TextField(blank=True)

    def clean(self):
        if self.product_id and not self.product.prebook_advance:
            raise ValidationError({"product": "Selected product does not allow pre-booking."})

    def __str__(self):
        return f"Pre-booking #{self.id}"


class PartialPayment(TimeStampedModel):
    class PaymentMethodChoices(models.TextChoices):
        ESEWA = "esewa", "eSewa"
        KHALTI = "khalti", "Khalti"
        BANK_TRANSFER = "bank_transfer", "Bank Transfer"
        CASH_ON_DELIVERY = "cash_on_delivery", "Cash On Delivery"
        CASH = "cash", "Cash"
        QR_PAYMENT = "qr_payment", "QR Payment"

    class PaymentStatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"
        REJECTED = "rejected", "Rejected"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, null=True, blank=True, related_name="partial_payments")
    pre_booking = models.ForeignKey(PreBooking, on_delete=models.CASCADE, null=True, blank=True, related_name="partial_payments")
    payment_number = models.CharField(max_length=40, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=30, choices=PaymentMethodChoices.choices, default=PaymentMethodChoices.CASH)
    payment_status = models.CharField(max_length=20, choices=PaymentStatusChoices.choices, default=PaymentStatusChoices.PENDING)
    transaction_id = models.CharField(max_length=120, blank=True)
    gateway_response = models.JSONField(default=dict, blank=True)
    payment_date = models.DateTimeField(default=timezone.now)
    notes = models.TextField(blank=True)
    payment_screenshot = models.ImageField(upload_to="partial-payments/", blank=True, null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_partial_payments")
    processed_at = models.DateTimeField(blank=True, null=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_partial_payments")
    approved_at = models.DateTimeField(blank=True, null=True)
    rejected_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="rejected_partial_payments")
    rejected_at = models.DateTimeField(blank=True, null=True)
    rejection_reason = models.TextField(blank=True)

    def clean(self):
        errors = {}
        if bool(self.order_id) == bool(self.pre_booking_id):
            errors["order"] = "Partial payment must be linked to exactly one target: order or pre-booking."
        if self.amount is not None and self.amount <= 0:
            errors["amount"] = "Amount must be greater than zero."
        if self.payment_status == self.PaymentStatusChoices.REJECTED and not self.rejection_reason:
            errors["rejection_reason"] = "Rejection reason is required when payment is rejected."
        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return self.payment_number


class PaymentMethod(TimeStampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="payment_methods")
    type = models.CharField(max_length=40)
    title = models.CharField(max_length=120)
    details = models.JSONField(default=dict, blank=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)

    def set_as_default(self):
        PaymentMethod.objects.filter(user=self.user).update(is_default=False)
        self.is_default = True
        self.save(update_fields=["is_default", "updated_at"])

    @property
    def display_name(self):
        return f"{self.title} ({self.type})"

    def __str__(self):
        return self.display_name


class Refund(TimeStampedModel):
    class StatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="refunds")
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="refunds")
    payment_method = models.ForeignKey(PaymentMethod, on_delete=models.SET_NULL, null=True, blank=True, related_name="withdrawals")
    order_amount = models.DecimalField(max_digits=12, decimal_places=2)
    refund_amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=10, default="NPR")
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    customer_reason = models.TextField(blank=True)
    admin_notes = models.TextField(blank=True)
    admin_attachment = models.FileField(upload_to="refunds/", blank=True, null=True)
    processed_at = models.DateTimeField(blank=True, null=True)
    rejected_reason = models.TextField(blank=True)
    processed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="processed_refunds")

    def __str__(self):
        return f"Refund {self.id} - {self.status}"


class Transaction(TimeStampedModel):
    class TransactionTypeChoices(models.TextChoices):
        DEPOSIT = "deposit", "Deposit"
        WITHDRAWAL = "withdrawal", "Withdrawal"
        REFUND = "refund", "Refund"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="transactions")
    transaction_type = models.CharField(max_length=20, choices=TransactionTypeChoices.choices)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    balance_before = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    balance_after = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="transactions")
    reference_type = models.CharField(max_length=80, blank=True)
    reference_id = models.PositiveIntegerField(blank=True, null=True)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, default="completed")
    meta_data = models.JSONField(default=dict, blank=True)
    transaction_date = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"{self.transaction_type} - {self.amount}"


class CustomerProfile(TimeStampedModel):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="customer_profile")
    shipping_address = models.JSONField(default=dict, blank=True)
    billing_address = models.JSONField(default=dict, blank=True)
    website = models.CharField(max_length=500, blank=True)

    def __str__(self):
        return f"{self.user} profile"


class ProductReview(TimeStampedModel):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    rating = models.PositiveSmallIntegerField(default=5)
    review = models.TextField(blank=True)
    is_reported = models.BooleanField(default=False)
    report_reason = models.TextField(blank=True)
    is_approved = models.BooleanField(default=False)
    images = models.JSONField(default=list, blank=True)

    def __str__(self):
        return f"{self.product} - {self.rating}/5"


class ProductInquiry(TimeStampedModel):
    """Customer-submitted question/inquiry about a specific product."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="inquiries")
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="product_inquiries",
    )
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True)
    question = models.TextField()
    answer = models.TextField(blank=True)
    answered_at = models.DateTimeField(null=True, blank=True)
    answered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="answered_product_inquiries",
    )
    is_public = models.BooleanField(default=False)
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Product inquiry"
        verbose_name_plural = "Product inquiries"

    def __str__(self):
        head = (self.question or "").strip().splitlines()[0] if self.question else ""
        return f"{self.product} - {head[:80]}"


class EmiApplication(TimeStampedModel):
    class StatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="emi_applications")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="emi_applications")
    product_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    downpayment = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    emi_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tenure_months = models.PositiveIntegerField(default=3)
    interest_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    customer_name = models.CharField(max_length=120, blank=True)
    customer_email = models.EmailField(blank=True)
    customer_phone = models.CharField(max_length=30, blank=True)
    customer_address = models.TextField(blank=True)
    nid = models.CharField(max_length=80, blank=True)
    id_proof = models.FileField(upload_to="emi/id-proof/", blank=True, null=True)
    remarks = models.TextField(blank=True)

    def __str__(self):
        return f"EMI #{self.id}"


class Page(TimeStampedModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, blank=True)
    content = models.TextField()
    excerpt = models.TextField(blank=True)
    meta_title = models.CharField(max_length=255, blank=True)
    meta_description = models.TextField(blank=True)
    meta_keywords = models.CharField(max_length=255, blank=True)
    status = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    in_footer = models.BooleanField(default=False)
    in_header = models.BooleanField(default=False)
    is_product_section = models.BooleanField(default=False)
    products = models.ManyToManyField("Product", blank=True, related_name="pages")
    featured_image = models.ImageField(upload_to="cms/pages/", blank=True, null=True)
    template = models.CharField(max_length=100, blank=True)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="pages")
    published_at = models.DateTimeField(blank=True, null=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.title)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title


class BlogCategory(TimeStampedModel):
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, blank=True)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to="blogs/categories/", blank=True, null=True)
    meta_title = models.CharField(max_length=255, blank=True)
    meta_description = models.TextField(blank=True)
    meta_keywords = models.CharField(max_length=255, blank=True)
    status = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    parent = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="children")

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class BlogPost(TimeStampedModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, blank=True)
    excerpt = models.TextField(blank=True)
    content = models.TextField()
    featured_image = models.ImageField(upload_to="blogs/posts/", blank=True, null=True)
    featured_image_alt = models.CharField(max_length=255, blank=True)
    meta_title = models.CharField(max_length=255, blank=True)
    meta_description = models.TextField(blank=True)
    meta_keywords = models.CharField(max_length=255, blank=True)
    status = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    views = models.PositiveIntegerField(default=0)
    reading_time = models.PositiveIntegerField(default=1)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="blog_posts")
    category = models.ForeignKey(BlogCategory, on_delete=models.SET_NULL, null=True, related_name="blog_posts")
    published_at = models.DateTimeField(blank=True, null=True)
    tags = models.JSONField(default=list, blank=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.title)
        if self.content:
            word_count = len(self.content.split())
            self.reading_time = max(1, round(word_count / 200))
        super().save(*args, **kwargs)

    def increment_views(self):
        self.views += 1
        self.save(update_fields=["views", "updated_at"])

    def __str__(self):
        return self.title


class Banner(TimeStampedModel):
    title = models.CharField(max_length=120)
    image = models.ImageField(upload_to="banners/")
    link_url = models.URLField(blank=True)
    position = models.CharField(max_length=60, blank=True)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.title


class Subscriber(TimeStampedModel):
    email = models.EmailField(unique=True)
    status = models.BooleanField(default=True)
    unsubscribe_token = models.CharField(max_length=64, unique=True, blank=True)

    def save(self, *args, **kwargs):
        if not self.unsubscribe_token:
            self.unsubscribe_token = uuid4().hex
        super().save(*args, **kwargs)

    def __str__(self):
        return self.email


class NewsletterMessage(TimeStampedModel):
    class StatusChoices(models.TextChoices):
        DRAFT = "draft", "Draft"
        SENT = "sent", "Sent"

    subject = models.CharField(max_length=255)
    message = models.TextField()
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.DRAFT)
    sent_at = models.DateTimeField(blank=True, null=True)
    sent_count = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="newsletter_messages")

    def __str__(self):
        return self.subject


class ContactMessage(TimeStampedModel):
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True)
    subject = models.CharField(max_length=255, blank=True)
    message = models.TextField()
    is_read = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.name} - {self.subject}"


class BookingType(TimeStampedModel):
    name = models.CharField(max_length=120, unique=True)

    class Meta:
        ordering = ["name", "id"]

    def __str__(self):
        return self.name


class Booking(TimeStampedModel):
    class StatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"
        COMPLETED = "completed", "Completed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    name = models.CharField(max_length=120)
    email = models.EmailField()
    date = models.DateField()
    time = models.TimeField()
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    reject_reason = models.TextField(blank=True)
    booking_type = models.ForeignKey(BookingType, on_delete=models.PROTECT, related_name="bookings")

    class Meta:
        ordering = ["-date", "-time", "-id"]

    def clean(self):
        if self.status == self.StatusChoices.REJECTED and not (self.reject_reason or "").strip():
            raise ValidationError({"reject_reason": "Reject reason is required when status is rejected."})

    def __str__(self):
        return f"Booking #{self.id} - {self.name} ({self.date})"


class FaqEntry(TimeStampedModel):
    """Homepage FAQ items (managed in admin)."""

    question = models.CharField(max_length=300)
    answer = models.TextField()
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "id"]
        verbose_name = "FAQ"
        verbose_name_plural = "FAQs"

    def __str__(self):
        return self.question[:120]


class Location(TimeStampedModel):
    name = models.CharField(max_length=120)
    location = models.CharField(max_length=255)
    contact = models.CharField(max_length=50, blank=True)
    time = models.CharField(max_length=100, blank=True)
    image = models.ImageField(upload_to="locations/", blank=True, null=True)
    map = models.URLField(blank=True)
    video_url = models.URLField(blank=True)
    in_valley = models.BooleanField(default=False)

    def __str__(self):
        return self.name


class Referral(TimeStampedModel):
    class StatusChoices(models.TextChoices):
        PENDING = "pending", "Pending"
        AWARDED = "awarded", "Awarded"

    referrer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="given_referrals")
    referred_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="received_referrals")
    points_awarded = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)

    class Meta:
        unique_together = ("referrer", "referred_user")

    def __str__(self):
        return f"{self.referrer} -> {self.referred_user}"


class PointsTransaction(TimeStampedModel):
    class TypeChoices(models.TextChoices):
        EARNED = "earned", "Earned"
        USED = "used", "Used"
        EXPIRED = "expired", "Expired"
        REFUNDED = "refunded", "Refunded"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="points_transactions")
    points = models.IntegerField()
    type = models.CharField(max_length=20, choices=TypeChoices.choices)
    description = models.TextField(blank=True)
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="points_transactions")
    balance_before = models.IntegerField(default=0)
    balance_after = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.user} - {self.points} ({self.type})"


class FeatureSetting(models.Model):
    """Toggle and label storefront/admin UI modules (managed in Django admin only)."""

    model_name = models.CharField(
        max_length=64,
        unique=True,
        help_text="Lowercase module key, e.g. product, flashdeal, blogpost.",
    )
    label = models.CharField(
        max_length=120,
        blank=True,
        help_text="Custom label in admin sidebar and storefront. Leave blank for the default UI label.",
    )
    is_active = models.BooleanField(default=True)
    in_navbar = models.BooleanField(
        default=False,
        help_text="When active, show this module in the storefront header/mobile nav.",
    )

    class Meta:
        ordering = ("model_name",)
        verbose_name = "Feature setting"
        verbose_name_plural = "Feature settings"

    def __str__(self):
        return self.label.strip() or self.model_name
