from django.urls import path

from .views import (
    NotificationArchivedListView,
    NotificationArchiveView,
    NotificationClearReadView,
    NotificationDetailView,
    NotificationListView,
    NotificationMarkReadView,
    NotificationPreferencesView,
    NotificationReadAllView,
    NotificationUnreadCountView,
)

urlpatterns = [
    path("", NotificationListView.as_view(), name="notification-list"),
    path("unread-count/", NotificationUnreadCountView.as_view(), name="notification-unread-count"),
    path("read-all/", NotificationReadAllView.as_view(), name="notification-read-all"),
    path("archived/", NotificationArchivedListView.as_view(), name="notification-archived"),
    path("clear-read/", NotificationClearReadView.as_view(), name="notification-clear-read"),
    path("preferences/", NotificationPreferencesView.as_view(), name="notification-preferences"),
    path("<int:pk>/", NotificationDetailView.as_view(), name="notification-detail"),
    path("<int:pk>/read/", NotificationMarkReadView.as_view(), name="notification-read"),
    path("<int:pk>/archive/", NotificationArchiveView.as_view(), name="notification-archive"),
]
