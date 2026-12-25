from django.contrib import admin

from .models import CalendarEvent, EventParticipant, EventRecurrenceRule, EventReminder


@admin.register(CalendarEvent)
class CalendarEventAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "event_type", "visibility", "status", "start_datetime", "end_datetime")
    list_filter = ("event_type", "visibility", "status", "organization")
    search_fields = ("title", "description", "location")


@admin.register(EventParticipant)
class EventParticipantAdmin(admin.ModelAdmin):
    list_display = ("id", "event", "organization_membership", "invitation_status", "is_organizer")
    list_filter = ("invitation_status", "is_organizer")


@admin.register(EventReminder)
class EventReminderAdmin(admin.ModelAdmin):
    list_display = ("id", "event", "organization_membership", "reminder_type", "remind_at", "is_sent")
    list_filter = ("reminder_type", "is_sent")


admin.site.register(EventRecurrenceRule)
