from django.urls import path

from .views import MyAvatarView, MyProfileView

urlpatterns = [
    path("me/", MyProfileView.as_view(), name="profile-me"),
    path("me/avatar/", MyAvatarView.as_view(), name="profile-me-avatar"),
]
