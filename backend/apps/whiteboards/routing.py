from django.urls import re_path

from .consumers import WhiteboardConsumer

websocket_urlpatterns = [
    re_path(r"^ws/whiteboards/(?P<board_id>\d+)/?$", WhiteboardConsumer.as_asgi()),
]
