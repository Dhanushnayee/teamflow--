from django.urls import path

from .views import (
    ReportDetailView,
    ReportDownloadView,
    ReportGenerateView,
    ReportListView,
)

urlpatterns = [
    path("", ReportListView.as_view(), name="reports-list"),
    path("generate/", ReportGenerateView.as_view(), name="reports-generate"),
    path("<int:pk>/", ReportDetailView.as_view(), name="reports-detail"),
    path("<int:pk>/download/", ReportDownloadView.as_view(), name="reports-download"),
]
