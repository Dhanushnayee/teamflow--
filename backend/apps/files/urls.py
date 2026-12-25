from django.urls import path

from .views import (
    FileActivityListView,
    FileCommentDetailView,
    FileCommentListCreateView,
    FileFolderContentsView,
    FileFolderDetailView,
    FileFolderListCreateView,
    FilePermissionDetailView,
    FilePermissionListCreateView,
    FileVersionListCreateView,
    FileVersionRestoreView,
    ManagedFileDetailView,
    ManagedFileDownloadView,
    ManagedFileListCreateView,
)

urlpatterns = [
    path("files/", ManagedFileListCreateView.as_view(), name="managed-file-list"),
    path("files/<int:pk>/", ManagedFileDetailView.as_view(), name="managed-file-detail"),
    path("files/<int:pk>/download/", ManagedFileDownloadView.as_view(), name="managed-file-download"),
    path("files/<int:pk>/versions/", FileVersionListCreateView.as_view(), name="file-version-list"),
    path("files/<int:pk>/versions/<int:version_id>/restore/", FileVersionRestoreView.as_view(), name="file-version-restore"),
    path("files/<int:pk>/permissions/", FilePermissionListCreateView.as_view(), name="file-permission-list"),
    path("file-permissions/<int:pk>/", FilePermissionDetailView.as_view(), name="file-permission-detail"),
    path("files/<int:pk>/comments/", FileCommentListCreateView.as_view(), name="file-comment-list"),
    path("file-comments/<int:pk>/", FileCommentDetailView.as_view(), name="file-comment-detail"),
    path("files/<int:pk>/activity/", FileActivityListView.as_view(), name="file-activity-list"),
    path("file-folders/", FileFolderListCreateView.as_view(), name="file-folder-list"),
    path("file-folders/<int:pk>/", FileFolderDetailView.as_view(), name="file-folder-detail"),
    path("file-folders/<int:pk>/contents/", FileFolderContentsView.as_view(), name="file-folder-contents"),
]
