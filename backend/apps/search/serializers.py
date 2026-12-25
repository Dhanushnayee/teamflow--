from rest_framework import serializers

from .filters import validate_saved_filters, validate_sort_field
from .models import SavedSearch, SearchHistory, SearchType, SortOrder
from .permissions import can_share_search


class SavedSearchSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="organization_membership.full_name", read_only=True)
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = SavedSearch
        fields = [
            "id",
            "organization",
            "organization_membership",
            "owner_name",
            "is_owner",
            "name",
            "search_type",
            "query",
            "filters",
            "sort_by",
            "sort_order",
            "is_shared",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "organization",
            "organization_membership",
            "owner_name",
            "is_owner",
            "created_at",
            "updated_at",
        ]

    def get_is_owner(self, obj):
        actor = self.context.get("actor")
        if not actor:
            return False
        return int(obj.organization_membership_id) == int(actor.id)

    def validate_search_type(self, value):
        if value not in SearchType.values:
            raise serializers.ValidationError("Unsupported search type.")
        return value

    def validate_sort_order(self, value):
        if value not in SortOrder.values:
            raise serializers.ValidationError("Sort order must be 'asc' or 'desc'.")
        return value

    def validate(self, attrs):
        search_type = attrs.get(
            "search_type", getattr(self.instance, "search_type", SearchType.ALL)
        )
        filters = attrs.get("filters", getattr(self.instance, "filters", {}))
        sort_by = attrs.get("sort_by", getattr(self.instance, "sort_by", "relevance"))
        attrs["filters"] = validate_saved_filters(search_type, filters)
        attrs["sort_by"] = validate_sort_field(search_type, sort_by)

        actor = self.context.get("actor")
        if attrs.get("is_shared") and actor and not can_share_search(actor):
            raise serializers.ValidationError(
                {"is_shared": "Only admins, project managers, and team leads can share saved searches."}
            )
        return attrs


class SearchHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SearchHistory
        fields = ["id", "query", "search_type", "searched_at"]
        read_only_fields = fields
