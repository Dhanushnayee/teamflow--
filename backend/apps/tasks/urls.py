from django.urls import path

from .views import (
    MyTasksView,
    TaskActivitiesView,
    TaskAttachmentDetailView,
    TaskAttachmentDownloadView,
    TaskAttachmentListCreateView,
    TaskCalendarView,
    TaskCommentDetailView,
    TaskCommentListCreateView,
    TaskDetailView,
    TaskKanbanView,
    TaskListCreateView,
    TaskStatisticsView,
    TaskStatusUpdateView,
)

urlpatterns = [
    path("my-tasks/", MyTasksView.as_view(), name="task-my-tasks"),
    path("statistics/", TaskStatisticsView.as_view(), name="task-statistics"),
    path("kanban/", TaskKanbanView.as_view(), name="task-kanban"),
    path("calendar/", TaskCalendarView.as_view(), name="task-calendar"),
    path("", TaskListCreateView.as_view(), name="task-list-create"),
    path("<int:pk>/", TaskDetailView.as_view(), name="task-detail"),
    path("<int:pk>/status/", TaskStatusUpdateView.as_view(), name="task-status-update"),
    path("<int:pk>/activities/", TaskActivitiesView.as_view(), name="task-activities"),
    path("<int:pk>/comments/", TaskCommentListCreateView.as_view(), name="task-comment-list-create"),
    path("<int:pk>/comments/<int:comment_id>/", TaskCommentDetailView.as_view(), name="task-comment-detail"),
    path("<int:pk>/attachments/", TaskAttachmentListCreateView.as_view(), name="task-attachment-list-create"),
    path("<int:pk>/attachments/<int:attachment_id>/download/", TaskAttachmentDownloadView.as_view(), name="task-attachment-download"),
    path("<int:pk>/attachments/<int:attachment_id>/", TaskAttachmentDetailView.as_view(), name="task-attachment-detail"),
]
