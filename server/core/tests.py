from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import RequestFactory, SimpleTestCase, TestCase
from django.urls import reverse
from django.core.files.uploadedfile import SimpleUploadedFile

from django.test import override_settings

from core.models import (
    Cart,
    Category,
    NcmWebhookEvent,
    Order,
    OrderItem,
    PartialPayment,
    PointsTransaction,
    PreBooking,
    Product,
    Referral,
    Refund,
    Setting,
    User,
)
from core.services import (
    BusinessLogicError,
    approve_partial_payment,
    approve_refund,
    create_points_transaction,
    order_refund_available,
)
from core.views.admin.admin_list_query import AdminListParams, build_list_payload, parse_admin_list_params


class CoreBusinessLogicTests(TestCase):
    def setUp(self):
        self.setting = Setting.objects.create(site_name="Ecommerce", balance=1000, per_order_point=10)
        self.customer = User.objects.create_user(
            email="customer@example.com",
            username="customer",
            password="pass12345",
            points=100,
        )
        self.admin = User.objects.create_user(
            email="admin@example.com",
            username="admin",
            password="pass12345",
            role=User.RoleChoices.ADMIN,
        )
        self.category = Category.objects.create(name="Mobiles")
        self.product = Product.objects.create(
            name="Phone",
            sku="PH-1",
            category=self.category,
            price=1000,
            prebook_advance=True,
            prebook_advance_amount=100,
        )
        self.order = Order.objects.create(
            customer=self.customer,
            order_number="ORD-1",
            subtotal=500,
            total=500,
        )

    def test_meta_catalog_export_returns_csv_for_active_products(self):
        Product.objects.create(
            name="Inactive Phone",
            sku="PH-X",
            category=self.category,
            price=500,
            stock=0,
            is_active=False,
        )
        self.product.stock = 3
        self.product.discount = Decimal("100")
        self.product.discount_type = Product.DiscountTypeChoices.FLAT
        self.product.save(update_fields=["stock", "discount", "discount_type", "updated_at"])

        response = self.client.get(reverse("api_meta_catalog_export"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "text/csv; charset=utf-8")
        body = response.content.decode("utf-8")
        self.assertIn("id,title,description,availability,condition,price,link,image_link,brand", body)
        self.assertIn(f"product-{self.product.id},Phone,Phone,in stock,new,1000.00 NPR", body)
        self.assertIn("900.00 NPR", body)
        self.assertNotIn("Inactive Phone", body)

    def test_meta_catalog_export_xml_returns_rss(self):
        self.product.stock = 1
        self.product.discount = Decimal("100")
        self.product.discount_type = Product.DiscountTypeChoices.FLAT
        self.product.save(update_fields=["stock", "discount", "discount_type", "updated_at"])
        response = self.client.get(reverse("api_meta_catalog_export_xml"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("application/xml", response["Content-Type"])
        body = response.content.decode("utf-8")
        self.assertIn('xmlns:g="http://base.google.com/ns/1.0"', body)
        self.assertIn("<rss ", body)
        self.assertIn(f"<g:id>product-{self.product.id}</g:id>", body)
        self.assertIn("<g:title>Phone</g:title>", body)
        self.assertIn("<g:availability>in stock</g:availability>", body)
        self.assertIn("<g:mpn>PH-1</g:mpn>", body)
        self.assertIn("<g:price>1000.00 NPR</g:price>", body)
        self.assertIn("<g:sale_price>900.00 NPR</g:sale_price>", body)

    def test_meta_catalog_export_json_returns_feed_payload(self):
        self.product.stock = 2
        self.product.discount = Decimal("100")
        self.product.discount_type = Product.DiscountTypeChoices.FLAT
        self.product.save(update_fields=["stock", "discount", "discount_type", "updated_at"])

        response = self.client.get(reverse("api_meta_catalog_export_json"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("application/json", response["Content-Type"])
        self.assertEqual(response.data["format"], "merchant-feed-json-v1")
        self.assertEqual(response.data["currency"], "NPR")
        self.assertGreaterEqual(response.data["count"], 1)

        items = response.data["items"]
        self.assertTrue(any(item["id"] == f"product-{self.product.id}" for item in items))
        target = next(item for item in items if item["id"] == f"product-{self.product.id}")
        self.assertEqual(target["price"], "1000.00 NPR")
        self.assertEqual(target["sale_price"], "900.00 NPR")
        self.assertEqual(target["mpn"], "PH-1")

    def test_points_transaction_updates_balance(self):
        tx = create_points_transaction(
            user=self.customer,
            points=20,
            tx_type="earned",
            description="bonus",
            order=self.order,
        )
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.points, 120)
        self.assertEqual(tx.balance_before, 100)
        self.assertEqual(tx.balance_after, 120)

    def test_partial_payment_must_have_exactly_one_target(self):
        payment = PartialPayment(payment_number="PAY-1", amount=100)
        with self.assertRaises(ValidationError):
            payment.full_clean()

    def test_approve_partial_payment_updates_prebooking_and_balance(self):
        pb = PreBooking.objects.create(customer=self.customer, product=self.product, quantity=1)
        payment = PartialPayment.objects.create(
            pre_booking=pb,
            payment_number="PAY-2",
            amount=100,
            payment_status=PartialPayment.PaymentStatusChoices.PENDING,
        )
        approve_partial_payment(partial_payment=payment, approved_by=self.admin)
        self.setting.refresh_from_db()
        pb.refresh_from_db()
        payment.refresh_from_db()
        self.assertEqual(self.setting.balance, 1100)
        self.assertEqual(payment.payment_status, PartialPayment.PaymentStatusChoices.COMPLETED)
        self.assertEqual(pb.status, PreBooking.StatusChoices.CONFIRMED)

    def test_prebooking_requires_prebook_enabled_product(self):
        product2 = Product.objects.create(
            name="Laptop",
            sku="LP-1",
            category=self.category,
            price=2000,
            prebook_advance=False,
        )
        booking = PreBooking(customer=self.customer, product=product2, quantity=1)
        with self.assertRaises(ValidationError):
            booking.full_clean()

    def test_approve_refund_deducts_setting_balance(self):
        refund = Refund.objects.create(
            customer=self.customer,
            order=self.order,
            order_amount=500,
            refund_amount=200,
        )
        approve_refund(refund=refund, processed_by=self.admin)
        self.setting.refresh_from_db()
        refund.refresh_from_db()
        self.assertEqual(self.setting.balance, 800)
        self.assertEqual(refund.status, Refund.StatusChoices.APPROVED)

    def test_approve_refund_sets_order_payment_refunded_when_fully_refunded(self):
        self.order.payment_status = Order.PaymentStatusChoices.PAID
        self.order.paid_amount = Decimal("0")
        self.order.save(update_fields=["payment_status", "paid_amount", "updated_at"])
        refund = Refund.objects.create(
            customer=self.customer,
            order=self.order,
            order_amount=500,
            refund_amount=Decimal("500"),
        )
        approve_refund(refund=refund, processed_by=self.admin)
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, Order.PaymentStatusChoices.REFUNDED)

    def test_approve_partial_refund_does_not_set_order_refunded(self):
        self.order.payment_status = Order.PaymentStatusChoices.PAID
        self.order.paid_amount = Decimal("0")
        self.order.save(update_fields=["payment_status", "paid_amount", "updated_at"])
        refund = Refund.objects.create(
            customer=self.customer,
            order=self.order,
            order_amount=500,
            refund_amount=Decimal("100"),
        )
        approve_refund(refund=refund, processed_by=self.admin)
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, Order.PaymentStatusChoices.PAID)

    def test_approve_refund_rejects_insufficient_balance(self):
        self.setting.balance = 50
        self.setting.save(update_fields=["balance", "updated_at"])
        refund = Refund.objects.create(
            customer=self.customer,
            order=self.order,
            order_amount=500,
            refund_amount=200,
        )
        with self.assertRaises(BusinessLogicError):
            approve_refund(refund=refund, processed_by=self.admin)

    def test_prebooking_create_requires_advance_payment_proof(self):
        self.client.force_login(self.customer)
        url = reverse("api_prebooking_create")
        response = self.client.post(url, {"productId": self.product.id, "quantity": 1})
        self.assertEqual(response.status_code, 400)
        self.assertIn("proof", response.json().get("detail", "").lower())

    def test_prebooking_create_blocks_duplicate_pending_or_confirmed(self):
        PreBooking.objects.create(customer=self.customer, product=self.product, quantity=1)
        self.client.force_login(self.customer)
        url = reverse("api_prebooking_create")
        proof = SimpleUploadedFile("proof.jpg", b"fake-image-bytes", content_type="image/jpeg")
        response = self.client.post(
            url,
            {"productId": self.product.id, "quantity": 1, "paymentMethod": "esewa", "paymentProof": proof},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("already", response.json().get("detail", "").lower())

    def test_prebooking_create_records_mandatory_advance_payment(self):
        self.client.force_login(self.customer)
        url = reverse("api_prebooking_create")
        proof = SimpleUploadedFile("proof.jpg", b"fake-image-bytes", content_type="image/jpeg")
        response = self.client.post(
            url,
            {"productId": self.product.id, "quantity": 2, "paymentMethod": "khalti", "paymentProof": proof},
        )
        self.assertEqual(response.status_code, 201)
        pb = PreBooking.objects.get(customer=self.customer, product=self.product)
        payment = PartialPayment.objects.get(pre_booking=pb)
        self.assertEqual(payment.payment_status, PartialPayment.PaymentStatusChoices.PENDING)
        self.assertEqual(payment.amount, self.product.prebook_advance_amount * 2)

    def test_order_refund_available_respects_pending_requests(self):
        self.order.paid_amount = Decimal("200")
        self.order.total = Decimal("500")
        self.order.save(update_fields=["paid_amount", "total", "updated_at"])
        Refund.objects.create(
            customer=self.customer,
            order=self.order,
            order_amount=self.order.total,
            refund_amount=Decimal("50"),
            status=Refund.StatusChoices.PENDING,
        )
        self.assertEqual(order_refund_available(self.order), Decimal("150"))

    def test_refund_create_rejects_over_available(self):
        self.order.paid_amount = Decimal("100")
        self.order.total = Decimal("500")
        self.order.save(update_fields=["paid_amount", "total", "updated_at"])
        self.client.force_login(self.customer)
        url = reverse("api_refund_create")
        response = self.client.post(
            url,
            {"orderId": self.order.id, "refundAmount": "150", "reason": "too much"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("exceed", response.json().get("detail", "").lower())

    def test_approve_partial_payment_rejects_order_linked(self):
        payment = PartialPayment.objects.create(
            order=self.order,
            payment_number="PAY-ORD-1",
            amount=100,
            payment_status=PartialPayment.PaymentStatusChoices.PENDING,
        )
        with self.assertRaises(BusinessLogicError):
            approve_partial_payment(partial_payment=payment, approved_by=self.admin)

    def test_admin_order_delivered_deducts_product_stock(self):
        self.product.stock = 5
        self.product.has_variations = False
        self.product.save(update_fields=["stock", "has_variations", "updated_at"])
        OrderItem.objects.create(
            order=self.order,
            product=self.product,
            quantity=2,
            price=Decimal("100"),
        )
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_detail", kwargs={"pk": self.order.pk})
        response = self.client.patch(url, {"orderStatus": "delivered"}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)
        self.order.refresh_from_db()
        self.assertIsNotNone(self.order.inventory_deducted_at)
        self.assertEqual(self.order.order_status, Order.OrderStatusChoices.DELIVERED)

        response2 = self.client.patch(url, {"orderStatus": "completed"}, content_type="application/json")
        self.assertEqual(response2.status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)

    def test_admin_order_delivered_rejects_insufficient_stock(self):
        self.product.stock = 1
        self.product.has_variations = False
        self.product.save(update_fields=["stock", "has_variations", "updated_at"])
        OrderItem.objects.create(
            order=self.order,
            product=self.product,
            quantity=3,
            price=Decimal("100"),
        )
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_detail", kwargs={"pk": self.order.pk})
        response = self.client.patch(url, {"orderStatus": "delivered"}, content_type="application/json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("stock", response.json().get("detail", "").lower())
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 1)
        self.order.refresh_from_db()
        self.assertIsNone(self.order.inventory_deducted_at)

    def test_checkout_can_use_points_and_records_points_transaction(self):
        self.client.force_login(self.customer)
        Cart.objects.create(user=self.customer, product=self.product, quantity=1, price=Decimal("100"))
        url = reverse("api_checkout_create")
        response = self.client.post(
            url,
            {
                "fullName": "Test Customer",
                "email": "customer@example.com",
                "phone": "9800000000",
                "city": "Kathmandu",
                "address": "Baneshwor",
                "postalCode": "44600",
                "paymentMethod": "cod",
                "usePoints": 25,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        order = Order.objects.get(id=response.json()["id"])
        self.customer.refresh_from_db()
        self.assertEqual(order.points_used, 25)
        self.assertEqual(self.customer.points, 75)
        self.assertTrue(
            PointsTransaction.objects.filter(
                order=order,
                user=self.customer,
                type=PointsTransaction.TypeChoices.USED,
                points=-25,
            ).exists()
        )

    def test_checkout_points_cover_full_total_marks_paid_and_processing(self):
        self.client.force_login(self.customer)
        Cart.objects.create(user=self.customer, product=self.product, quantity=1, price=Decimal("100"))
        url = reverse("api_checkout_create")
        response = self.client.post(
            url,
            {
                "fullName": "Test Customer",
                "email": "customer@example.com",
                "phone": "9800000000",
                "city": "Kathmandu",
                "address": "Baneshwor",
                "postalCode": "44600",
                "paymentMethod": "cod",
                "usePoints": 100,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        order = Order.objects.get(id=response.json()["id"])
        self.assertEqual(order.total, Decimal("0"))
        self.assertEqual(order.payment_status, Order.PaymentStatusChoices.PAID)
        self.assertEqual(order.order_status, Order.OrderStatusChoices.PROCESSING)
        self.assertEqual(order.points_used, 100)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.points, 0)

    def test_delivered_paid_order_awards_earn_code_and_referral_points_once(self):
        referrer = User.objects.create_user(
            email="referrer@example.com",
            username="referrer",
            password="pass12345",
        )
        self.setting.per_order_commission = Decimal("10")
        self.setting.per_refer_point = 30
        self.setting.per_order_point = 10
        self.setting.save(update_fields=["per_order_commission", "per_refer_point", "per_order_point", "updated_at"])
        self.customer.referred_by = referrer
        self.customer.save(update_fields=["referred_by", "updated_at"])
        Referral.objects.create(referrer=referrer, referred_user=self.customer, status=Referral.StatusChoices.PENDING)
        self.order.subtotal = Decimal("500")
        self.order.total = Decimal("500")
        self.order.earn_code = referrer.earn_code
        self.order.payment_status = Order.PaymentStatusChoices.PAID
        self.order.save(update_fields=["subtotal", "total", "earn_code", "payment_status", "updated_at"])
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_detail", kwargs={"pk": self.order.pk})
        response = self.client.patch(url, {"orderStatus": "delivered"}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        referral = Referral.objects.get(referrer=referrer, referred_user=self.customer)
        self.assertEqual(referral.status, Referral.StatusChoices.AWARDED)
        self.assertEqual(referral.points_awarded, 30)
        self.assertTrue(
            PointsTransaction.objects.filter(
                order=self.order,
                user=referrer,
                type=PointsTransaction.TypeChoices.EARNED,
                points=50,
            ).exists()
        )
        response_2 = self.client.patch(url, {"adminNote": "retry"}, content_type="application/json")
        self.assertEqual(response_2.status_code, 200)
        self.assertEqual(
            PointsTransaction.objects.filter(order=self.order, type=PointsTransaction.TypeChoices.EARNED).count(),
            2,
        )

    def test_cancelled_order_refunds_used_points_once(self):
        create_points_transaction(
            user=self.customer,
            points=-20,
            tx_type=PointsTransaction.TypeChoices.USED,
            description="Pre-used points",
            order=self.order,
        )
        self.order.points_used = 20
        self.order.save(update_fields=["points_used", "updated_at"])
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_detail", kwargs={"pk": self.order.pk})
        response = self.client.patch(url, {"orderStatus": "cancelled"}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.points, 100)
        self.assertTrue(
            PointsTransaction.objects.filter(
                order=self.order,
                user=self.customer,
                type=PointsTransaction.TypeChoices.REFUNDED,
                points=20,
            ).exists()
        )
        response_2 = self.client.patch(url, {"adminNote": "second run"}, content_type="application/json")
        self.assertEqual(response_2.status_code, 200)
        self.assertEqual(
            PointsTransaction.objects.filter(order=self.order, type=PointsTransaction.TypeChoices.REFUNDED).count(),
            1,
        )


class NcmPhoneNormalizationTests(SimpleTestCase):
    def test_normalize_strips_977_and_formatting(self):
        from core.services.ncm_service import _normalize_phone_for_ncm

        self.assertEqual(_normalize_phone_for_ncm("+977 984-123-4567"), "9841234567")
        self.assertEqual(_normalize_phone_for_ncm("9779841234567"), "9841234567")

    def test_normalize_strips_leading_zero_on_09_mobile(self):
        from core.services.ncm_service import _normalize_phone_for_ncm

        self.assertEqual(_normalize_phone_for_ncm("09841234567"), "9841234567")
        self.assertEqual(_normalize_phone_for_ncm("09712345678"), "9712345678")

    def test_normalize_keeps_landline_without_09_prefix(self):
        from core.services.ncm_service import _normalize_phone_for_ncm

        self.assertEqual(_normalize_phone_for_ncm("01-5512345"), "015512345")

    def test_normalize_plain_ten_digit_mobile(self):
        from core.services.ncm_service import _normalize_phone_for_ncm

        self.assertEqual(_normalize_phone_for_ncm("9841234567"), "9841234567")

    def test_mask_phone_for_log(self):
        from core.services.ncm_service import _mask_phone_for_log

        self.assertEqual(_mask_phone_for_log("9841234567"), "***4567")
        self.assertEqual(_mask_phone_for_log("12"), "****")


class NcmWebhookAndAdminTests(TestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            email="ncm-cust@example.com",
            username="ncm-cust",
            password="pass12345",
        )
        self.admin = User.objects.create_user(
            email="ncm-admin@example.com",
            username="ncm-admin",
            password="pass12345",
            role=User.RoleChoices.ADMIN,
        )
        self.order = Order.objects.create(
            customer=self.customer,
            order_number="ORD-NCM-1",
            subtotal=100,
            total=100,
            shipping_phone="9800000001",
            shipping_name="Test Receiver",
            shipping_street_address="Street 1",
            shipping_city="Kathmandu",
        )

    def test_ncm_webhook_rejects_wrong_secret(self):
        with override_settings(NCM_WEBHOOK_SECRET="secret1", NCM_WEBHOOK_VALIDATE_USER_AGENT=False):
            url = reverse("api_ncm_webhook") + "?secret=wrong"
            r = self.client.post(
                url,
                {"order_id": "1", "event": "pickup_completed", "status": "Picked up", "timestamp": "t1"},
                content_type="application/json",
            )
            self.assertEqual(r.status_code, 403)

    def test_ncm_webhook_get_healthcheck_works(self):
        url = reverse("api_ncm_webhook")
        r = self.client.get(url)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json().get("ok"))

    def test_ncm_webhook_rejects_bad_user_agent_when_enabled(self):
        with override_settings(NCM_WEBHOOK_SECRET="", NCM_WEBHOOK_VALIDATE_USER_AGENT=True):
            url = reverse("api_ncm_webhook")
            r = self.client.post(
                url,
                {"order_id": "1", "event": "pickup_completed", "status": "Picked up", "timestamp": "t1"},
                content_type="application/json",
                HTTP_USER_AGENT="curl/8",
            )
            self.assertEqual(r.status_code, 403)

    def test_ncm_webhook_rejects_non_object_payload(self):
        with override_settings(NCM_WEBHOOK_SECRET="", NCM_WEBHOOK_VALIDATE_USER_AGENT=False):
            url = reverse("api_ncm_webhook")
            r = self.client.post(url, ["bad", "payload"], content_type="application/json")
            self.assertEqual(r.status_code, 400)

    def test_ncm_webhook_accepts_documented_test_payload_without_db_update(self):
        with override_settings(NCM_WEBHOOK_SECRET="", NCM_WEBHOOK_VALIDATE_USER_AGENT=False):
            url = reverse("api_ncm_webhook")
            body = {
                "event": "order.status.changed",
                "order_id": "TEST-123456",
                "status": "In Transit",
                "timestamp": "2024-01-01T12:00:00+05:45",
                "test": True,
            }
            r = self.client.post(url, body, content_type="application/json")
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.json().get("ok"))
            self.assertTrue(r.json().get("test"))
            self.assertEqual(NcmWebhookEvent.objects.count(), 0)

    def test_ncm_webhook_updates_order_and_idempotent(self):
        self.order.ncm_vendor_order_id = 55555
        self.order.order_status = Order.OrderStatusChoices.PROCESSING
        self.order.save(update_fields=["ncm_vendor_order_id", "order_status", "updated_at"])
        with override_settings(NCM_WEBHOOK_SECRET="s", NCM_WEBHOOK_VALIDATE_USER_AGENT=False):
            url = reverse("api_ncm_webhook") + "?secret=s"
            body = {
                "order_id": "55555",
                "event": "delivery_completed",
                "status": "Delivered to customer",
                "timestamp": "2026-01-02T12:00:00Z",
            }
            r = self.client.post(url, body, content_type="application/json")
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json().get("updated"), 1)
            self.order.refresh_from_db()
            self.assertEqual(self.order.order_status, Order.OrderStatusChoices.DELIVERED)
            self.assertIn("Delivered", self.order.ncm_last_delivery_status)

            r2 = self.client.post(url, body, content_type="application/json")
            self.assertEqual(r2.status_code, 200)
            self.assertTrue(r2.json().get("duplicate"))
            self.assertEqual(NcmWebhookEvent.objects.count(), 1)

    def test_ncm_vref_id_short_order_number(self):
        from core.services.ncm_service import _ncm_vref_id

        self.assertEqual(_ncm_vref_id(self.order), "ORD-NCM-1")

    def test_ncm_vref_id_falls_back_to_pk_when_order_number_too_long(self):
        from core.services.ncm_service import _ncm_vref_id

        self.order.order_number = "X" * 25
        self.order.save(update_fields=["order_number", "updated_at"])
        self.assertEqual(_ncm_vref_id(self.order), str(self.order.pk))

    def test_admin_ncm_shipment_501_without_api_token(self):
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_ncm_shipment", kwargs={"pk": self.order.pk})
        with override_settings(NCM_API_TOKEN=""):
            r = self.client.post(
                url,
                {"deliveryType": "Branch2Door", "fbranch": "TINKUNE", "branch": "BIRATNAGAR"},
                content_type="application/json",
            )
            self.assertEqual(r.status_code, 501)

    def test_admin_ncm_shipment_success_with_mock(self):
        from unittest import mock

        def fake_create(order, **kwargs):
            order.ncm_vendor_order_id = 4242
            order.ncm_track_id = "TRACK-XYZ"
            order.ncm_from_branch = kwargs.get("fbranch", "")
            order.ncm_to_branch = kwargs.get("branch", "")
            order.ncm_delivery_type = kwargs.get("delivery_type", "")
            order.save()

        self.client.force_login(self.admin)
        url = reverse("api_admin_order_ncm_shipment", kwargs={"pk": self.order.pk})
        with mock.patch("core.views.admin.x_views.create_shipment_from_order", side_effect=fake_create):
            with override_settings(NCM_API_TOKEN="dummy-token"):
                r = self.client.post(
                    url,
                    {"deliveryType": "Branch2Door", "fbranch": "TINKUNE", "branch": "BIRATNAGAR"},
                    content_type="application/json",
                )
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data.get("ncmVendorOrderId"), 4242)
        self.assertEqual(data.get("ncmTrackId"), "TRACK-XYZ")

    def test_admin_ncm_shipment_rejects_when_already_linked(self):
        self.order.ncm_vendor_order_id = 999
        self.order.save(update_fields=["ncm_vendor_order_id", "updated_at"])
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_ncm_shipment", kwargs={"pk": self.order.pk})
        r = self.client.post(
            url,
            {"deliveryType": "Branch2Door", "fbranch": "TINKUNE", "branch": "BIRATNAGAR"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("already", r.json().get("detail", "").lower())

    def test_admin_ncm_comments_requires_vendor_order(self):
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_ncm_comments", kwargs={"pk": self.order.pk})
        r = self.client.get(url)
        self.assertEqual(r.status_code, 400)

    def test_admin_ncm_comments_get_501_without_api_token(self):
        self.order.ncm_vendor_order_id = 4242
        self.order.save(update_fields=["ncm_vendor_order_id", "updated_at"])
        self.client.force_login(self.admin)
        url = reverse("api_admin_order_ncm_comments", kwargs={"pk": self.order.pk})
        with override_settings(NCM_API_TOKEN=""):
            r = self.client.get(url)
        self.assertEqual(r.status_code, 501)

    def test_admin_ncm_refresh_bulk_requires_auth(self):
        url = reverse("api_admin_orders_ncm_refresh_bulk")
        r = self.client.post(url, {"orderIds": [self.order.pk]}, content_type="application/json")
        self.assertEqual(r.status_code, 403)

    def test_admin_ncm_refresh_bulk_validates_body(self):
        self.client.force_login(self.admin)
        url = reverse("api_admin_orders_ncm_refresh_bulk")
        r = self.client.post(url, {}, content_type="application/json")
        self.assertEqual(r.status_code, 400)

    def test_admin_ncm_refresh_bulk_501_without_api_token(self):
        self.order.ncm_vendor_order_id = 4242
        self.order.save(update_fields=["ncm_vendor_order_id", "updated_at"])
        self.client.force_login(self.admin)
        url = reverse("api_admin_orders_ncm_refresh_bulk")
        with override_settings(NCM_API_TOKEN=""):
            r = self.client.post(url, {"orderIds": [self.order.pk]}, content_type="application/json")
        self.assertEqual(r.status_code, 501)

    def test_admin_ncm_refresh_bulk_success_with_mock(self):
        from unittest import mock

        def fake_refresh(order):
            order.ncm_last_delivery_status = "Out for delivery"
            order.save(update_fields=["ncm_last_delivery_status", "ncm_status_updated_at", "updated_at"])
            return {"ok": True, "source": "track"}

        self.order.ncm_track_id = "TRK-1"
        self.order.save(update_fields=["ncm_track_id", "updated_at"])
        self.client.force_login(self.admin)
        url = reverse("api_admin_orders_ncm_refresh_bulk")
        with mock.patch("core.views.admin.x_views.refresh_ncm_tracking", side_effect=fake_refresh):
            with override_settings(NCM_API_TOKEN="dummy-token"):
                r = self.client.post(url, {"orderIds": [self.order.pk]}, content_type="application/json")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(len(body.get("results", [])), 1)
        row = body["results"][0]
        self.assertTrue(row.get("ok"))
        self.assertEqual(row.get("id"), self.order.pk)
        self.assertIn("Out for delivery", row.get("ncmLastDeliveryStatus", ""))


class AdminListQueryTests(SimpleTestCase):
    def test_parse_admin_list_params_defaults(self):
        rf = RequestFactory()
        req = rf.get("/")
        p = parse_admin_list_params(req)
        self.assertEqual(p.page, 1)
        self.assertEqual(p.limit, 25)
        self.assertEqual(p.search, "")
        self.assertIsNone(p.sort_by)
        self.assertEqual(p.sort_dir, "desc")

    def test_parse_admin_list_params_search_and_page(self):
        rf = RequestFactory()
        req = rf.get("/", {"page": "2", "limit": "10", "search": "  foo  ", "sortBy": "name", "sortDir": "asc"})
        p = parse_admin_list_params(req)
        self.assertEqual(p.page, 2)
        self.assertEqual(p.limit, 10)
        self.assertEqual(p.search, "foo")
        self.assertEqual(p.sort_by, "name")
        self.assertEqual(p.sort_dir, "asc")

    def test_build_list_payload_shape(self):
        params = AdminListParams(page=1, limit=25, search="", sort_by=None, sort_dir="desc")
        out = build_list_payload(params=params, results=[{"id": 1}], total=60)
        self.assertEqual(out["results"], [{"id": 1}])
        self.assertEqual(out["count"], 60)
        self.assertEqual(out["page"], 1)
        self.assertEqual(out["limit"], 25)
        self.assertEqual(out["totalPages"], 3)
        self.assertTrue(out["hasNext"])
        self.assertFalse(out["hasPrev"])
