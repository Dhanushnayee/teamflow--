from django.urls import path

from .email_views import (
    EmailAdminDeliveryAttemptsView,
    EmailAdminDeliveryListView,
    EmailAdminStatusView,
    ResendWebhookView,
)

urlpatterns = [
    path("admin/status/", EmailAdminStatusView.as_view(), name="email-admin-status"),
    path("admin/deliveries/", EmailAdminDeliveryListView.as_view(), name="email-admin-deliveries"),
    path(
        "admin/deliveries/<int:pk>/attempts/",
        EmailAdminDeliveryAttemptsView.as_view(),
        name="email-admin-delivery-attempts",
    ),
    path("webhooks/resend/", ResendWebhookView.as_view(), name="email-webhook-resend"),
]
