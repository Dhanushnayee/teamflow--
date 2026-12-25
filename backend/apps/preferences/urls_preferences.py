from django.urls import path

from .views import (
    AppearancePreferencesView,
    LocalePreferencesView,
    UserPreferencesView,
    UserWorkspacePinView,
    UserWorkspacePreferenceView,
    UserWorkspaceRecentItemView,
    UserWorkspaceUnpinView,
)

urlpatterns = [
    path("", UserPreferencesView.as_view(), name="preferences-detail"),
    path("appearance/", AppearancePreferencesView.as_view(), name="preferences-appearance"),
    path("locale/", LocalePreferencesView.as_view(), name="preferences-locale"),
    path("workspace/", UserWorkspacePreferenceView.as_view(), name="preferences-workspace"),
    path("workspace/pin/", UserWorkspacePinView.as_view(), name="preferences-workspace-pin"),
    path("workspace/pin/<int:project_id>/", UserWorkspaceUnpinView.as_view(), name="preferences-workspace-unpin"),
    path("workspace/recent/", UserWorkspaceRecentItemView.as_view(), name="preferences-workspace-recent"),
]
