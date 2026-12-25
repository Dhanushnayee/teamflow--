from django.urls import path

from .views import (
    WhiteboardAssetsView,
    WhiteboardCollaboratorsView,
    WhiteboardDetailView,
    WhiteboardDuplicateView,
    WhiteboardExportView,
    WhiteboardFavoriteView,
    WhiteboardListCreateView,
    WhiteboardStateSyncView,
    WhiteboardTemplatesView,
    WhiteboardVersionRestoreView,
    WhiteboardVersionsView,
)

urlpatterns = [
    path("templates/", WhiteboardTemplatesView.as_view(), name="whiteboard-templates"),
    path("", WhiteboardListCreateView.as_view(), name="whiteboard-list-create"),
    path("<int:pk>/", WhiteboardDetailView.as_view(), name="whiteboard-detail"),
    path("<int:pk>/state/", WhiteboardStateSyncView.as_view(), name="whiteboard-state-sync"),
    path("<int:pk>/duplicate/", WhiteboardDuplicateView.as_view(), name="whiteboard-duplicate"),
    path("<int:pk>/favorite/", WhiteboardFavoriteView.as_view(), name="whiteboard-favorite"),
    path("<int:pk>/collaborators/", WhiteboardCollaboratorsView.as_view(), name="whiteboard-collaborators"),
    path("<int:pk>/collaborators/<int:collab_id>/", WhiteboardCollaboratorsView.as_view(), name="whiteboard-collaborator-delete"),
    path("<int:pk>/versions/", WhiteboardVersionsView.as_view(), name="whiteboard-versions"),
    path("<int:pk>/versions/<int:version_id>/restore/", WhiteboardVersionRestoreView.as_view(), name="whiteboard-version-restore"),
    path("<int:pk>/assets/", WhiteboardAssetsView.as_view(), name="whiteboard-asset-upload"),
    path("<int:pk>/assets/<int:asset_id>/", WhiteboardAssetsView.as_view(), name="whiteboard-asset-download"),
    path("<int:pk>/export/", WhiteboardExportView.as_view(), name="whiteboard-export"),
]
