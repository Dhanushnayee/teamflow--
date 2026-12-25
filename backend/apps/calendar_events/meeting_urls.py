from django.urls import path

from .models import InvitationStatus
from .views import (
    EventDetailView,
    MeetingCancelView,
    MeetingListCreateView,
    MeetingRescheduleView,
    MeetingResponseView,
)

urlpatterns = [
    path("", MeetingListCreateView.as_view(), name="meeting-list"),
    path("<int:pk>/", EventDetailView.as_view(), name="meeting-detail"),
    path("<int:pk>/accept/", MeetingResponseView.as_view(response_status=InvitationStatus.ACCEPTED), name="meeting-accept"),
    path("<int:pk>/decline/", MeetingResponseView.as_view(response_status=InvitationStatus.DECLINED), name="meeting-decline"),
    path("<int:pk>/tentative/", MeetingResponseView.as_view(response_status=InvitationStatus.TENTATIVE), name="meeting-tentative"),
    path("<int:pk>/cancel/", MeetingCancelView.as_view(), name="meeting-cancel"),
    path("<int:pk>/reschedule/", MeetingRescheduleView.as_view(), name="meeting-reschedule"),
]
