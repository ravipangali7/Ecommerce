from rest_framework import permissions

from core.models import User


class IsAdminRole(permissions.BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and getattr(u, "role", None) == User.RoleChoices.ADMIN)


class IsCustomerRole(permissions.BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and getattr(u, "role", None) == User.RoleChoices.CUSTOMER)
