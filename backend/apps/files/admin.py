from django.contrib import admin

from .models import (
    FileActivity,
    FileComment,
    FileFolder,
    FilePermission,
    FileVersion,
    ManagedFile,
)

admin.site.register(FileFolder)
admin.site.register(ManagedFile)
admin.site.register(FileVersion)
admin.site.register(FilePermission)
admin.site.register(FileComment)
admin.site.register(FileActivity)
