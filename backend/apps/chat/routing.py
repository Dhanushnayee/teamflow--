from django.urls import re_path

from .consumers import ConversationConsumer, PresenceConsumer

websocket_urlpatterns = [
    re_path(
        r"^ws/chat/conversations/(?P<conversation_id>\d+)/$",
        ConversationConsumer.as_asgi(),
    ),
    re_path(r"^ws/chat/presence/$", PresenceConsumer.as_asgi()),
]
