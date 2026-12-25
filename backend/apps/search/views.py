from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .filters import sanitize_query
from .models import SavedSearch, SearchHistory
from .permissions import (
    assert_saved_search_modify,
    assert_saved_search_read,
    assert_search_history_owner,
    resolve_search_actor,
)
from .serializers import SavedSearchSerializer, SearchHistorySerializer
from .services import (
    _record_history,
    global_search,
    search_employees,
    search_files,
    search_meetings,
    search_messages,
    search_projects,
    search_suggestions,
    search_tasks,
    search_teams,
)


def _org_param(request):
    return request.query_params.get("organization") or request.query_params.get("organization_id")


class GlobalSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        return Response(global_search(actor, query, record_history=bool(query)))


class SearchSuggestionsView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        return Response(search_suggestions(actor, query))


class SearchAllView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        return Response(global_search(actor, query, record_history=bool(query), per_category=20))


class ProjectSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "projects")
        return Response(search_projects(actor, query, request.query_params))


class TaskSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "tasks")
        return Response(search_tasks(actor, query, request.query_params))


class TeamSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "teams")
        return Response(search_teams(actor, query, request.query_params))


class EmployeeSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "employees")
        return Response(search_employees(actor, query, request.query_params))


class MessageSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "messages")
        return Response(search_messages(actor, query, request.query_params))


class MeetingSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "meetings")
        return Response(search_meetings(actor, query, request.query_params))


class FileSearchView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        query = sanitize_query(request.query_params.get("q"))
        if query:
            _record_history(actor, query, "files")
        return Response(search_files(actor, query, request.query_params))


class SavedSearchListCreateView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        qs = (
            SavedSearch.objects.filter(organization_id=actor.organization_id)
            .filter(Q(organization_membership_id=actor.id) | Q(is_shared=True))
            .select_related("organization_membership")
        )
        search_type = request.query_params.get("search_type")
        if search_type:
            qs = qs.filter(search_type=search_type)
        serializer = SavedSearchSerializer(qs, many=True, context={"actor": actor})
        return Response({"count": qs.count(), "results": serializer.data})

    def post(self, request):
        actor = resolve_search_actor(request, request.data.get("organization") or _org_param(request))
        serializer = SavedSearchSerializer(data=request.data, context={"actor": actor})
        serializer.is_valid(raise_exception=True)
        instance = serializer.save(
            organization_id=actor.organization_id,
            organization_membership_id=actor.id,
        )
        return Response(
            SavedSearchSerializer(instance, context={"actor": actor}).data,
            status=status.HTTP_201_CREATED,
        )


class SavedSearchDetailView(APIView):
    def get(self, request, pk):
        saved = get_object_or_404(SavedSearch.objects.select_related("organization_membership"), pk=pk)
        actor = resolve_search_actor(request, saved.organization_id)
        assert_saved_search_read(actor, saved)
        return Response(SavedSearchSerializer(saved, context={"actor": actor}).data)

    def patch(self, request, pk):
        saved = get_object_or_404(SavedSearch.objects.select_related("organization_membership"), pk=pk)
        actor = resolve_search_actor(request, saved.organization_id)
        assert_saved_search_modify(actor, saved)
        serializer = SavedSearchSerializer(
            saved, data=request.data, partial=True, context={"actor": actor}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(SavedSearchSerializer(saved, context={"actor": actor}).data)

    def delete(self, request, pk):
        saved = get_object_or_404(SavedSearch, pk=pk)
        actor = resolve_search_actor(request, saved.organization_id)
        assert_saved_search_modify(actor, saved)
        saved.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SavedSearchRunView(APIView):
    def post(self, request, pk):
        saved = get_object_or_404(SavedSearch, pk=pk)
        actor = resolve_search_actor(request, saved.organization_id)
        assert_saved_search_read(actor, saved)
        merged = dict(saved.filters or {})
        merged["sort_by"] = saved.sort_by
        merged["sort_order"] = saved.sort_order
        dispatch = {
            "projects": search_projects,
            "tasks": search_tasks,
            "teams": search_teams,
            "employees": search_employees,
            "messages": search_messages,
            "meetings": search_meetings,
            "files": search_files,
        }
        handler = dispatch.get(saved.search_type)
        if handler:
            result = handler(actor, saved.query, merged)
        else:
            result = global_search(actor, saved.query, record_history=False)
        return Response(
            {
                "saved_search": SavedSearchSerializer(saved, context={"actor": actor}).data,
                "data": result,
            }
        )


class SearchHistoryListView(APIView):
    def get(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        qs = SearchHistory.objects.filter(
            organization_id=actor.organization_id,
            organization_membership_id=actor.id,
        )[:30]
        serializer = SearchHistorySerializer(qs, many=True)
        return Response({"count": len(serializer.data), "results": serializer.data})


class SearchHistoryDeleteView(APIView):
    def delete(self, request, pk):
        item = get_object_or_404(SearchHistory, pk=pk)
        actor = resolve_search_actor(request, item.organization_id)
        assert_search_history_owner(actor, item)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SearchHistoryClearView(APIView):
    def post(self, request):
        actor = resolve_search_actor(request, _org_param(request))
        deleted, _ = SearchHistory.objects.filter(
            organization_id=actor.organization_id,
            organization_membership_id=actor.id,
        ).delete()
        return Response({"deleted": deleted})
