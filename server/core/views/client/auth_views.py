"""JWT auth: register, login, refresh, me, and password recovery."""
from __future__ import annotations

import json
import secrets
from datetime import datetime, timedelta
from hashlib import sha256
import logging
from typing import Any

from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import get_random_string
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from core.api_json import user_me_dict
from core.models import CustomerProfile, Referral, Setting, User
from core.services.sms_service import SMS_BRAND, send_sms
from core.services.email_service import send_password_reset_otp_email

OTP_TTL_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
PASSWORD_RESET_PURPOSE = "password_reset"
FCM_TOKEN_MIN_LENGTH = 8
FCM_TOKEN_MAX_LENGTH = 8192
logger = logging.getLogger(__name__)


def _user_payload(request, user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["email"] = user.email
    access = refresh.access_token
    access["role"] = user.role
    access["email"] = user.email
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
        "user": user_me_dict(request, user),
    }


def _setting() -> Setting:
    s = Setting.objects.first()
    if s:
        return s
    return Setting.objects.create(site_name="Ecommerce Store")


def _otp_hash(raw: str) -> str:
    return sha256(raw.encode("utf-8")).hexdigest()


def _mask_email(email: str) -> str:
    if "@" not in email:
        return email
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        safe_local = f"{local[0]}*" if local else "*"
    else:
        safe_local = f"{local[:2]}{'*' * max(1, len(local) - 2)}"
    return f"{safe_local}@{domain}"


def _mask_phone(phone: str) -> str:
    p = str(phone or "").strip()
    if len(p) <= 4:
        return p
    return f"{'*' * max(4, len(p) - 4)}{p[-4:]}"


def _username_from_email(email: str) -> str:
    username = (email.split("@")[0] or "googleuser")[:30]
    base_username = username
    n = 0
    while User.objects.filter(username=username).exists():
        n += 1
        username = f"{base_username}{n}"[:150]
    return username


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    email = (request.data.get("email") or "").strip().lower()
    password = request.data.get("password") or ""
    first_name = (request.data.get("firstName") or "").strip()
    last_name = (request.data.get("lastName") or "").strip()
    phone = str(request.data.get("phone") or "").strip()[:20]
    referral_code = (request.data.get("referralCode") or "").strip()

    if not email or not password:
        return Response({"detail": "email and password are required."}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(email=email).exists():
        return Response({"detail": "Email already registered."}, status=status.HTTP_400_BAD_REQUEST)

    username = (request.data.get("username") or "").strip() or email.split("@")[0][:30]
    base_username = username
    n = 0
    while User.objects.filter(username=username).exists():
        n += 1
        username = f"{base_username}{n}"[:150]

    with transaction.atomic():
        user = User.objects.create_user(
            email=email,
            username=username,
            password=password,
            first_name=first_name,
            last_name=last_name,
            phone=phone,
            role=User.RoleChoices.CUSTOMER,
        )
        if referral_code:
            ref_user = User.objects.filter(referral_code__iexact=referral_code).exclude(pk=user.pk).first()
            if ref_user:
                user.referred_by = ref_user
                user.save(update_fields=["referred_by", "updated_at"])
                Referral.objects.get_or_create(
                    referrer=ref_user,
                    referred_user=user,
                    defaults={"status": Referral.StatusChoices.PENDING},
                )

    return Response(_user_payload(request, user), status=status.HTTP_201_CREATED)


def _resolve_recovery_user(identifier: str) -> User | None:
    ident = (identifier or "").strip().lower()
    if not ident:
        return None
    if "@" in ident:
        return User.objects.filter(email=ident).first()
    return User.objects.filter(phone__iexact=identifier.strip()).first()


def _issue_password_reset_otp(user: User, channel: str) -> tuple[bool, str, str, dict[str, Any] | None]:
    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = timezone.now() + timedelta(minutes=OTP_TTL_MINUTES)
    session_token = secrets.token_urlsafe(32)
    destination = user.email if channel == "email" else user.phone
    if not destination:
        return False, "", "No destination available for selected channel.", None

    user.remember_token = json.dumps(
        {
            "purpose": PASSWORD_RESET_PURPOSE,
            "session": session_token,
            "channel": channel,
            "destination": destination,
            "otpHash": _otp_hash(otp_code),
            "attempts": 0,
            "expiresAt": expires_at.isoformat(),
            "verifiedAt": "",
            "resetToken": "",
            "consumedAt": "",
        }
    )
    user.save(update_fields=["remember_token", "updated_at"])

    if channel == "email":
        email_result = send_password_reset_otp_email(
            destination=destination,
            otp_code=otp_code,
            minutes=OTP_TTL_MINUTES,
            full_name=user.get_full_name().strip(),
        )
        if not email_result.get("success"):
            logger.warning("Password reset email send failed for user_id=%s: %s", user.id, email_result)
            return False, "", "Email OTP delivery failed.", None
        return True, _mask_email(destination), "", None

    sms_result = send_sms(
        destination,
        f"{SMS_BRAND} password reset OTP: {otp_code}. Valid for {OTP_TTL_MINUTES} minutes.",
    )
    raw = sms_result.get("sms_response")
    if not sms_result.get("success"):
        print("[forgot-password SMS] send_sms result:", sms_result, flush=True)
        return False, "", str(sms_result.get("message") or "SMS OTP delivery failed."), raw if isinstance(raw, dict) else None
    return True, _mask_phone(destination), "", raw if isinstance(raw, dict) else None


@api_view(["POST"])
@permission_classes([AllowAny])
def forgot_password(request):
    identifier = str(request.data.get("identifier") or "").strip()
    requested_channel = str(request.data.get("channel") or "").strip().lower()
    if not identifier:
        return Response({"detail": "Email or phone is required."}, status=status.HTTP_400_BAD_REQUEST)

    user = _resolve_recovery_user(identifier)
    if not user or not user.is_active:
        return Response({"detail": "No active user found for this account."}, status=status.HTTP_404_NOT_FOUND)

    channels: list[str] = []
    if (user.email or "").strip():
        channels.append("email")
    if (user.phone or "").strip():
        channels.append("phone")
    if not channels:
        return Response({"detail": "No recovery channel is configured for this user."}, status=status.HTTP_400_BAD_REQUEST)

    if len(channels) > 1 and requested_channel not in channels:
        return Response(
            {
                "detail": "Select where to receive the OTP.",
                "requireChannelSelection": True,
                "availableChannels": channels,
            },
            status=status.HTTP_200_OK,
        )

    selected_channel = requested_channel if requested_channel in channels else channels[0]
    try:
        sent, masked_destination, err, sms_response = _issue_password_reset_otp(user, selected_channel)
    except Exception:
        return Response({"detail": "Unable to send OTP right now. Please try again shortly."}, status=status.HTTP_502_BAD_GATEWAY)

    if not sent:
        body: dict[str, Any] = {"detail": err or "OTP delivery failed."}
        if sms_response is not None:
            body["sms_response"] = sms_response
        return Response(body, status=status.HTTP_400_BAD_REQUEST)

    token_data = json.loads(user.remember_token or "{}")
    ok_body: dict[str, Any] = {
        "detail": f"OTP sent to your {selected_channel}.",
        "channel": selected_channel,
        "maskedDestination": masked_destination,
        "otpSession": token_data.get("session", ""),
    }
    if selected_channel == "phone" and sms_response is not None:
        ok_body["sms_response"] = sms_response
    return Response(ok_body)


@api_view(["POST"])
@permission_classes([AllowAny])
def verify_password_reset_otp(request):
    otp_session = str(request.data.get("otpSession") or "").strip()
    otp = str(request.data.get("otp") or "").strip()
    if not otp_session or not otp:
        return Response({"detail": "otpSession and otp are required."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.filter(remember_token__contains=otp_session).first()
    if not user:
        return Response({"detail": "Invalid or expired OTP session."}, status=status.HTTP_400_BAD_REQUEST)

    token_data = json.loads(user.remember_token or "{}")
    if token_data.get("session") != otp_session or token_data.get("purpose") != PASSWORD_RESET_PURPOSE:
        return Response({"detail": "Invalid OTP session."}, status=status.HTTP_400_BAD_REQUEST)
    if token_data.get("consumedAt"):
        return Response({"detail": "This OTP session has already been used."}, status=status.HTTP_400_BAD_REQUEST)

    expires_at_raw = token_data.get("expiresAt") or ""
    try:
        expires_at = datetime.fromisoformat(expires_at_raw)
        if timezone.is_naive(expires_at):
            expires_at = timezone.make_aware(expires_at, timezone.get_current_timezone())
    except Exception:
        return Response({"detail": "OTP session is invalid."}, status=status.HTTP_400_BAD_REQUEST)
    if timezone.now() > expires_at:
        return Response({"detail": "OTP has expired."}, status=status.HTTP_400_BAD_REQUEST)

    attempts = int(token_data.get("attempts") or 0)
    if attempts >= OTP_MAX_ATTEMPTS:
        return Response({"detail": "Too many invalid attempts. Please request a new OTP."}, status=status.HTTP_429_TOO_MANY_REQUESTS)

    if _otp_hash(otp) != str(token_data.get("otpHash") or ""):
        token_data["attempts"] = attempts + 1
        user.remember_token = json.dumps(token_data)
        user.save(update_fields=["remember_token", "updated_at"])
        return Response({"detail": "Invalid OTP code."}, status=status.HTTP_400_BAD_REQUEST)

    reset_token = secrets.token_urlsafe(36)
    token_data["verifiedAt"] = timezone.now().isoformat()
    token_data["resetToken"] = reset_token
    user.remember_token = json.dumps(token_data)
    user.save(update_fields=["remember_token", "updated_at"])
    return Response({"detail": "OTP verified.", "resetToken": reset_token})


@api_view(["POST"])
@permission_classes([AllowAny])
def reset_password(request):
    reset_token = str(request.data.get("resetToken") or "").strip()
    new_password = str(request.data.get("password") or "")
    if not reset_token or not new_password:
        return Response({"detail": "resetToken and password are required."}, status=status.HTTP_400_BAD_REQUEST)
    if len(new_password) < 8:
        return Response({"detail": "Password must be at least 8 characters."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.filter(remember_token__contains=reset_token).first()
    if not user:
        return Response({"detail": "Invalid or expired reset token."}, status=status.HTTP_400_BAD_REQUEST)

    token_data = json.loads(user.remember_token or "{}")
    if token_data.get("purpose") != PASSWORD_RESET_PURPOSE or token_data.get("resetToken") != reset_token:
        return Response({"detail": "Invalid reset token."}, status=status.HTTP_400_BAD_REQUEST)
    if not token_data.get("verifiedAt"):
        return Response({"detail": "Verify OTP before resetting password."}, status=status.HTTP_400_BAD_REQUEST)
    if token_data.get("consumedAt"):
        return Response({"detail": "Reset token has already been used."}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(new_password)
    token_data["consumedAt"] = timezone.now().isoformat()
    user.remember_token = json.dumps(token_data)
    user.save(update_fields=["password", "remember_token", "updated_at"])
    return Response({"detail": "Password updated successfully."})


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    email = (request.data.get("email") or "").strip().lower()
    password = request.data.get("password") or ""
    if not email or not password:
        return Response({"detail": "email and password are required."}, status=status.HTTP_400_BAD_REQUEST)
    user = authenticate(request, username=email, password=password)
    if not user or not user.is_active:
        return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)
    return Response(_user_payload(request, user))


@api_view(["POST"])
@permission_classes([AllowAny])
def google_login(request):
    email = str(request.data.get("email") or "").strip().lower()
    google_sub = str(request.data.get("googleId") or "").strip()
    given_name = str(request.data.get("firstName") or "").strip()
    family_name = str(request.data.get("lastName") or "").strip()
    if not email or not google_sub:
        return Response({"detail": "email and googleId are required."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.filter(email=email).first()
    if user:
        changed = False
        if not user.google_id:
            user.google_id = google_sub
            changed = True
        if not user.first_name and given_name:
            user.first_name = given_name[:150]
            changed = True
        if not user.last_name and family_name:
            user.last_name = family_name[:150]
            changed = True
        if changed:
            user.save(update_fields=["google_id", "first_name", "last_name", "updated_at"])
    else:
        username = _username_from_email(email)
        user = User.objects.create_user(
            email=email,
            username=username,
            role=User.RoleChoices.CUSTOMER,
            first_name=given_name[:150],
            last_name=family_name[:150],
            password=get_random_string(24),
        )
        user.google_id = google_sub
        user.save(update_fields=["google_id", "updated_at"])

    if not user.is_active:
        return Response({"detail": "This account is inactive."}, status=status.HTTP_403_FORBIDDEN)
    return Response(_user_payload(request, user))


@api_view(["POST"])
@permission_classes([AllowAny])
def token_refresh(request):
    ser = TokenRefreshSerializer(data=request.data)
    if not ser.is_valid():
        return Response(ser.errors, status=status.HTTP_401_UNAUTHORIZED)
    return Response(ser.validated_data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def register_fcm_token(request):
    """Persist ``fcm_token`` from the JSON body on ``User.fcm_token`` (Firebase FCM pattern; see firebase.md)."""
    token = str(request.data.get("fcm_token") or request.data.get("token") or "").strip()
    if not token:
        return Response({"detail": "fcm_token is required."}, status=status.HTTP_400_BAD_REQUEST)
    if len(token) < FCM_TOKEN_MIN_LENGTH or len(token) > FCM_TOKEN_MAX_LENGTH:
        return Response({"detail": "Invalid fcm_token length."}, status=status.HTTP_400_BAD_REQUEST)
    user = request.user
    user.fcm_token = token
    user.save(update_fields=["fcm_token", "updated_at"])
    return Response({"ok": True})


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def me(request):
    user = request.user
    if request.method == "GET":
        return Response(user_me_dict(request, user))

    data = request.data
    current_password = data.get("currentPassword")
    new_password = data.get("newPassword")
    if current_password is not None or new_password is not None:
        current_password = str(current_password or "")
        new_password = str(new_password or "")
        if not current_password or not new_password:
            return Response({"detail": "currentPassword and newPassword are required."}, status=status.HTTP_400_BAD_REQUEST)
        if not user.check_password(current_password):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(new_password, user)
        except ValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(new_password)

    if "firstName" in data:
        user.first_name = str(data.get("firstName") or "")[:150]
    if "lastName" in data:
        user.last_name = str(data.get("lastName") or "")[:150]
    if "phone" in data:
        user.phone = str(data.get("phone") or "")[:20]
    photo = request.FILES.get("profilePhoto") or request.FILES.get("profile_photo")
    if photo:
        user.profile_photo = photo
    user.save()

    profile = getattr(user, "customer_profile", None)
    if "website" in data:
        if profile is None:
            profile = CustomerProfile.objects.create(user=user)
        profile.website = str(data.get("website") or "").strip()[:500]
        profile.save(update_fields=["website", "updated_at"])
    if profile is None:
        profile = getattr(user, "customer_profile", None)
    if profile:
        addr_changed = False
        if "shippingAddress" in data and isinstance(data.get("shippingAddress"), dict):
            profile.shipping_address = data["shippingAddress"]
            addr_changed = True
        if "billingAddress" in data and isinstance(data.get("billingAddress"), dict):
            profile.billing_address = data["billingAddress"]
            addr_changed = True
        if addr_changed:
            profile.save(update_fields=["shipping_address", "billing_address", "updated_at"])
    return Response(user_me_dict(request, user))
