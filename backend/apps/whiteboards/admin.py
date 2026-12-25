from django.contrib import admin

from .models import (
    Whiteboard,
    WhiteboardAsset,
    WhiteboardCollaborator,
    WhiteboardObject,
    WhiteboardTemplate,
    WhiteboardVersion,
)

admin.site.register(Whiteboard)
admin.site.register(WhiteboardCollaborator)
admin.site.register(WhiteboardObject)
admin.site.register(WhiteboardVersion)
admin.site.register(WhiteboardTemplate)
admin.site.register(WhiteboardAsset)
