from django.urls import path

from .views import (
    TeamDetailView,
    TeamLeaderAssignView,
    TeamListCreateView,
    TeamMemberDetailView,
    TeamMemberListCreateView,
    TeamMembershipListView,
    TeamOverviewView,
    TeamStatisticsView,
    TeamWorkloadView,
)

urlpatterns = [
    path("overview/", TeamOverviewView.as_view(), name="team-overview"),
    path("memberships/", TeamMembershipListView.as_view(), name="team-membership-list"),
    path("", TeamListCreateView.as_view(), name="team-list-create"),
    path("<int:pk>/", TeamDetailView.as_view(), name="team-detail"),
    path("<int:pk>/members/", TeamMemberListCreateView.as_view(), name="team-member-list-create"),
    path(
        "<int:pk>/members/<int:member_id>/",
        TeamMemberDetailView.as_view(),
        name="team-member-detail",
    ),
    path("<int:pk>/leader/", TeamLeaderAssignView.as_view(), name="team-leader-assign"),
    path("<int:pk>/statistics/", TeamStatisticsView.as_view(), name="team-statistics"),
    path("<int:pk>/workload/", TeamWorkloadView.as_view(), name="team-workload"),
]
