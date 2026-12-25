from django.urls import re_path

from apps.meeting_intelligence.consumers import MeetingConsumer

websocket_urlpatterns = [
    re_path(r"^ws/meetings/(?P<meeting_id>\d+)/?$", MeetingConsumer.as_asgi()),
]
