from django.urls import path

from .views import (
    CalendarSearchView,
    EventDetailView,
    EventListCreateView,
    EventParticipantDetailView,
    EventParticipantListCreateView,
    ReminderDetailView,
    ReminderListCreateView,
    ScopedCalendarView,
)

urlpatterns = [
    path("events/", EventListCreateView.as_view(), name="calendar-event-list"),
    path("events/<int:pk>/", EventDetailView.as_view(), name="calendar-event-detail"),
    path("events/<int:pk>/participants/", EventParticipantListCreateView.as_view(), name="calendar-event-participants"),
    path(
        "events/<int:pk>/participants/<int:participant_id>/",
        EventParticipantDetailView.as_view(),
        name="calendar-event-participant-detail",
    ),
    path("month/", ScopedCalendarView.as_view(), name="calendar-month"),
    path("week/", ScopedCalendarView.as_view(), name="calendar-week"),
    path("day/", ScopedCalendarView.as_view(), name="calendar-day"),
    path("my-events/", ScopedCalendarView.as_view(scope="my"), name="calendar-my-events"),
    path("team-events/", ScopedCalendarView.as_view(scope="team"), name="calendar-team-events"),
    path("project-events/", ScopedCalendarView.as_view(scope="project"), name="calendar-project-events"),
    path("organization-events/", ScopedCalendarView.as_view(scope="organization"), name="calendar-organization-events"),
    path("reminders/", ReminderListCreateView.as_view(), name="calendar-reminder-list"),
    path("reminders/<int:pk>/", ReminderDetailView.as_view(), name="calendar-reminder-detail"),
    path("search/", CalendarSearchView.as_view(), name="calendar-search"),
]
