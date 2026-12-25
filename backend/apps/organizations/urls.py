from django.urls import path

from .views import (
    OrganizationDetailView,
    OrganizationEmployeeDetailView,
    OrganizationEmployeeListCreateView,
    OrganizationListCreateView,
    OrganizationStatisticsView,
)

urlpatterns = [
    path("", OrganizationListCreateView.as_view(), name="organization-list-create"),
    path("<int:pk>/", OrganizationDetailView.as_view(), name="organization-detail"),
    path(
        "<int:pk>/employees/",
        OrganizationEmployeeListCreateView.as_view(),
        name="organization-employee-list-create",
    ),
    path(
        "<int:pk>/employees/<str:employee_id>/",
        OrganizationEmployeeDetailView.as_view(),
        name="organization-employee-detail",
    ),
    path(
        "<int:pk>/statistics/",
        OrganizationStatisticsView.as_view(),
        name="organization-statistics",
    ),
]
