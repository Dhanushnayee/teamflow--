from django.urls import path

from .views import (
    ChatSearchView,
    ConversationDetailView,
    ConversationListCreateView,
    ConversationMessageListCreateView,
    ConversationParticipantDeleteView,
    ConversationParticipantListCreateView,
    ConversationReadStatusView,
    ConversationThreadListView,
    MessageAttachmentDetailView,
    MessageAttachmentUploadView,
    MessageDetailView,
    MessagePinToggleView,
    MessageReadReceiptCreateView,
)

urlpatterns = [
    path("conversations/", ConversationListCreateView.as_view(), name="chat-conversation-list"),
    path("conversations/<int:pk>/", ConversationDetailView.as_view(), name="chat-conversation-detail"),
    path(
        "conversations/<int:pk>/participants/",
        ConversationParticipantListCreateView.as_view(),
        name="chat-participant-list",
    ),
    path(
        "conversations/<int:pk>/participants/<int:participant_id>/",
        ConversationParticipantDeleteView.as_view(),
        name="chat-participant-delete",
    ),
    path(
        "conversations/<int:pk>/messages/",
        ConversationMessageListCreateView.as_view(),
        name="chat-message-list",
    ),
    path(
        "conversations/<int:pk>/threads/",
        ConversationThreadListView.as_view(),
        name="chat-thread-list",
    ),
    path(
        "conversations/<int:pk>/read-status/",
        ConversationReadStatusView.as_view(),
        name="chat-read-status",
    ),
    path("messages/<int:pk>/", MessageDetailView.as_view(), name="chat-message-detail"),
    path("messages/<int:pk>/pin/", MessagePinToggleView.as_view(), name="chat-message-pin"),
    path("messages/<int:pk>/read/", MessageReadReceiptCreateView.as_view(), name="chat-message-read"),
    path(
        "messages/<int:pk>/attachments/",
        MessageAttachmentUploadView.as_view(),
        name="chat-attachment-upload",
    ),
    path("attachments/<int:pk>/", MessageAttachmentDetailView.as_view(), name="chat-attachment-detail"),
    path("search/", ChatSearchView.as_view(), name="chat-search"),
]
