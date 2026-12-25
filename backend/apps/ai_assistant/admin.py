from django.contrib import admin

from apps.ai_assistant.models import AIConversation, AIMessage, AIUsageLog

admin.site.register(AIConversation)
admin.site.register(AIMessage)
admin.site.register(AIUsageLog)
