from django.urls import path

from apps.integrations import views

urlpatterns = [
    path("", views.WebhookListCreateView.as_view(), name="webhooks-list-create"),
    path("<int:pk>/", views.WebhookDetailView.as_view(), name="webhook-detail"),
    path("<int:pk>/deliveries/", views.WebhookDeliveriesView.as_view(), name="webhook-deliveries"),
    path("<int:pk>/retry/", views.WebhookRetryView.as_view(), name="webhook-retry"),
    path("<int:pk>/rotate-secret/", views.WebhookRotateSecretView.as_view(), name="webhook-rotate-secret"),
]
