from django.urls import path

from apps.meeting_intelligence.models import DecisionStatus
from apps.meeting_intelligence.views import (
    AllMeetingMinutesListView,
    DecisionDetailView,
    DecisionListCreateView,
    DecisionTransitionView,
    MeetingActionItemCreateTaskView,
    MeetingActionItemDetailView,
    MeetingActionItemListCreateView,
    MeetingActivityListView,
    MeetingAgendaDetailView,
    MeetingAgendaListCreateView,
    MeetingAnalyticsView,
    MeetingAttendanceExportView,
    MeetingAttendanceView,
    MeetingMetadataView,
    MeetingMinutesDetailView,
    MeetingMinutesListCreateView,
    MeetingMinutesPublishView,
)

urlpatterns = [
    path("meetings/<int:pk>/metadata/", MeetingMetadataView.as_view(), name="meeting-metadata"),
    path("meetings/<int:pk>/agenda/", MeetingAgendaListCreateView.as_view(), name="meeting-agenda-list"),
    path("meeting-agenda/<int:pk>/", MeetingAgendaDetailView.as_view(), name="meeting-agenda-detail"),
    path("meetings/<int:pk>/minutes/", MeetingMinutesListCreateView.as_view(), name="meeting-minutes-list"),
    path("meeting-minutes/", AllMeetingMinutesListView.as_view(), name="meeting-minutes-list-all"),
    path("meeting-minutes/<int:pk>/", MeetingMinutesDetailView.as_view(), name="meeting-minutes-detail"),
    path("meeting-minutes/<int:pk>/publish/", MeetingMinutesPublishView.as_view(), name="meeting-minutes-publish"),
    path("decisions/", DecisionListCreateView.as_view(), name="decision-list"),
    path("decisions/<int:pk>/", DecisionDetailView.as_view(), name="decision-detail"),
    path(
        "decisions/<int:pk>/approve/",
        DecisionTransitionView.as_view(target_status=DecisionStatus.APPROVED),
        name="decision-approve",
    ),
    path(
        "decisions/<int:pk>/reject/",
        DecisionTransitionView.as_view(target_status=DecisionStatus.REJECTED),
        name="decision-reject",
    ),
    path("meetings/<int:pk>/action-items/", MeetingActionItemListCreateView.as_view(), name="meeting-action-items"),
    path("meeting-action-items/<int:pk>/", MeetingActionItemDetailView.as_view(), name="meeting-action-item-detail"),
    path("meeting-action-items/<int:pk>/create-task/", MeetingActionItemCreateTaskView.as_view(), name="meeting-action-item-create-task"),
    path("meetings/<int:pk>/attendance/", MeetingAttendanceView.as_view(), name="meeting-attendance"),
    path("meetings/<int:pk>/attendance/export/", MeetingAttendanceExportView.as_view(), name="meeting-attendance-export"),
    path("meetings/<int:pk>/activity/", MeetingActivityListView.as_view(), name="meeting-activity"),
    path("meeting-analytics/", MeetingAnalyticsView.as_view(), name="meeting-analytics"),
]
