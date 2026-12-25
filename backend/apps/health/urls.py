from django.urls import path

from .views import health_check, liveness_check, readiness_check

urlpatterns = [
    path("", health_check, name="health-check"),
    path("live/", liveness_check, name="health-live"),
    path("ready/", readiness_check, name="health-ready"),
]
