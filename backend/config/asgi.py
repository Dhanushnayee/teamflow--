"""ASGI config for TeamFlow project with Django Channels WebSocket routing."""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator

from apps.chat.routing import websocket_urlpatterns as chat_ws_urlpatterns
from apps.meeting_intelligence.routing import websocket_urlpatterns as meeting_ws_urlpatterns
from apps.notifications.routing import websocket_urlpatterns as notification_ws_urlpatterns
from apps.whiteboards.routing import websocket_urlpatterns as whiteboard_ws_urlpatterns

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        "websocket": AllowedHostsOriginValidator(
            URLRouter(
                chat_ws_urlpatterns
                + notification_ws_urlpatterns
                + meeting_ws_urlpatterns
                + whiteboard_ws_urlpatterns
            )
        ),
    }
)
