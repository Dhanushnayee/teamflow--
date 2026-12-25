"""URL configuration for TeamFlow API."""
from django.contrib import admin
from django.urls import include, path

from apps.preferences.views import OrganizationLogoView, OrganizationSettingsView
from apps.projects.views import MilestoneDetailView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", include("apps.health.urls")),
    path("api/organizations/", include("apps.organizations.urls")),
    path("api/teams/", include("apps.teams.urls")),
    path("api/projects/", include("apps.projects.urls")),
    path("api/tasks/", include("apps.tasks.urls")),
    path("api/chat/", include("apps.chat.urls")),
    path("api/calendar/", include("apps.calendar_events.urls")),
    path("api/meetings/", include("apps.calendar_events.meeting_urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/email/", include("apps.notifications.email_urls")),
    path("api/activity/", include("apps.notifications.activity_urls")),
    path("api/analytics/", include("apps.analytics.analytics_urls")),
    path("api/reports/", include("apps.analytics.reports_urls")),
    path("api/search/", include("apps.search.urls")),
    path("api/profile/", include("apps.preferences.urls_profile")),
    path("api/preferences/", include("apps.preferences.urls_preferences")),
    path("api/organizations/<int:pk>/settings/", OrganizationSettingsView.as_view(), name="org-settings"),
    path("api/organizations/<int:pk>/logo/", OrganizationLogoView.as_view(), name="org-logo"),
    path("api/milestones/<int:pk>/", MilestoneDetailView.as_view(), name="milestone-detail"),
    path("api/", include("apps.task_automation.urls")),
    path("api/", include("apps.files.urls")),
    path("api/", include("apps.meeting_intelligence.urls")),
    path("api/ai/", include("apps.ai_assistant.urls")),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/integrations/", include("apps.integrations.urls")),
    path("api/webhooks/", include("apps.integrations.webhook_urls")),
    path("api/whiteboards/", include("apps.whiteboards.urls")),
]
