from django.contrib import admin

from .models import SavedSearch, SearchHistory


@admin.register(SavedSearch)
class SavedSearchAdmin(admin.ModelAdmin):
    list_display = ("name", "search_type", "organization", "organization_membership", "is_shared", "updated_at")
    list_filter = ("search_type", "is_shared", "organization")
    search_fields = ("name", "query")


@admin.register(SearchHistory)
class SearchHistoryAdmin(admin.ModelAdmin):
    list_display = ("query", "search_type", "organization", "organization_membership", "searched_at")
    list_filter = ("search_type", "organization")
    search_fields = ("query",)
