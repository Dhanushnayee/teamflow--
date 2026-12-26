from django.urls import path

from apps.ai_assistant import views

urlpatterns = [
    path("status/", views.AIStatusView.as_view(), name="ai-status"),
    path("conversations/", views.AIConversationListCreateView.as_view(), name="ai-conversations"),
    path("conversations/<int:pk>/", views.AIConversationDetailView.as_view(), name="ai-conversation-detail"),
    path("conversations/<int:pk>/messages/", views.AIConversationMessageView.as_view(), name="ai-conversation-messages"),
    path("tasks/parse/", views.AITaskParseView.as_view(), name="ai-task-parse"),
    path("tasks/preview/", views.AITaskPreviewView.as_view(), name="ai-task-preview"),
    path("tasks/execute/", views.AITaskExecuteView.as_view(), name="ai-task-execute"),
    path("meetings/<int:pk>/summarize/", views.AIMeetingSummarizeView.as_view(), name="ai-meeting-summarize"),
    path("meetings/<int:pk>/agenda/", views.AIMeetingAgendaView.as_view(), name="ai-meeting-agenda"),
    path("meetings/<int:pk>/action-items/", views.AIMeetingActionItemsView.as_view(), name="ai-meeting-actions"),
    path("projects/<int:pk>/insights/", views.AIProjectInsightsView.as_view(), name="ai-project-insights"),
    path("projects/<int:pk>/analyze/", views.AIProjectAnalyzeView.as_view(), name="ai-project-analyze"),
    path("teams/<int:pk>/insights/", views.AITeamInsightsView.as_view(), name="ai-team-insights"),
    path("employees/<int:pk>/workload-insights/", views.AIEmployeeWorkloadView.as_view(), name="ai-employee-workload"),
    path("files/<int:pk>/summarize/", views.AIFileSummarizeView.as_view(), name="ai-file-summarize"),
    path("files/<int:pk>/ask/", views.AIFileAskView.as_view(), name="ai-file-ask"),
    path("usage/", views.AIUsageView.as_view(), name="ai-usage"),
]
