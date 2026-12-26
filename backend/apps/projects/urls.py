from django.urls import path

from .views import (
    MilestoneListView,
    ProjectActivitiesView,
    ProjectDetailView,
    ProjectListCreateView,
    ProjectMemberDetailView,
    ProjectMemberListCreateView,
    ProjectMilestoneListCreateView,
    ProjectProgressView,
    ProjectStatisticsView,
)

urlpatterns = [
    path("statistics/", ProjectStatisticsView.as_view(), name="project-statistics"),
    path("milestones/", MilestoneListView.as_view(), name="project-milestone-list-all"),
    path("", ProjectListCreateView.as_view(), name="project-list-create"),
    path("<int:pk>/", ProjectDetailView.as_view(), name="project-detail"),
    path("<int:pk>/members/", ProjectMemberListCreateView.as_view(), name="project-member-list-create"),
    path(
        "<int:pk>/members/<int:member_id>/",
        ProjectMemberDetailView.as_view(),
        name="project-member-detail",
    ),
    path(
        "<int:pk>/milestones/",
        ProjectMilestoneListCreateView.as_view(),
        name="project-milestone-list-create",
    ),
    path("<int:pk>/activities/", ProjectActivitiesView.as_view(), name="project-activities"),
    path("<int:pk>/progress/", ProjectProgressView.as_view(), name="project-progress"),
]
