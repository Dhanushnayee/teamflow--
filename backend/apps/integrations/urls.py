from django.urls import path

from apps.integrations import views

urlpatterns = [
    path("available/", views.AvailableIntegrationsView.as_view(), name="integrations-available"),
    path("activity/", views.IntegrationActivityListView.as_view(), name="integrations-activity"),
    path("webhooks/github/", views.GitHubIncomingWebhookView.as_view(), name="integrations-github-webhook"),
    path("", views.IntegrationListView.as_view(), name="integrations-list"),
    path("<int:pk>/", views.IntegrationDetailView.as_view(), name="integration-detail"),
    path("<int:pk>/settings/", views.IntegrationSettingsView.as_view(), name="integration-settings"),
    path("<int:pk>/disconnect/", views.IntegrationDisconnectView.as_view(), name="integration-disconnect"),
]
