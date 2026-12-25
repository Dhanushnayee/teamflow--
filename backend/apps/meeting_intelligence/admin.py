from django.contrib import admin

from apps.meeting_intelligence.models import (
    MeetingActionItem,
    MeetingActivity,
    MeetingAgendaItem,
    MeetingAttendanceRecord,
    MeetingDecision,
    MeetingMetadata,
    MeetingMinutes,
)

admin.site.register(MeetingMetadata)
admin.site.register(MeetingAgendaItem)
admin.site.register(MeetingMinutes)
admin.site.register(MeetingDecision)
admin.site.register(MeetingActionItem)
admin.site.register(MeetingAttendanceRecord)
admin.site.register(MeetingActivity)
