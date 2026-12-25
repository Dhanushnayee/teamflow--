from datetime import date

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification, NotificationCategory, NotificationPreference
from .permissions import assert_owns_notification, resolve_notification_actor
from .serializers import (
    NotificationPreferenceSerializer,
    NotificationPreferenceUpdateItemSerializer,
    NotificationSerializer,
)
from .services import (
    broadcast_to_recipient,
    build_unified_activity_feed,
    get_all_preferences,
    get_or_create_preference,
    get_unread_count,
)


def _parse_int(raw, default, min_val=0, max_val=100):
    try:
        val = int(raw)
    except (TypeError, ValueError):
        return default
    return max(min_val, min(val, max_val))


def _parse_iso_date(raw):
    if not raw:
        return None
    try:
        return date.fromisoformat(str(raw).strip()[:10])
    except ValueError:
        raise ValidationError("Invalid date format. Use YYYY-MM-DD.")


class NotificationListView(APIView):
    def get(self, request):
        actor = resolve_notification_actor(request)
        qs = Notification.objects.select_related("sender__employee").prefetch_related("deliveries").filter(
            organization_id=actor.organization_id,
            recipient=actor,
            is_archived=False,
        )

        category = request.query_params.get("category", "").strip().upper()
        if category and category in NotificationCategory.values:
            qs = qs.filter(category=category)

        is_read_param = request.query_params.get("is_read", "").strip().lower()
        if is_read_param == "true":
            qs = qs.filter(is_read=True)
        elif is_read_param == "false":
            qs = qs.filter(is_read=False)

        search = request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(message__icontains=search))

        sort_by = request.query_params.get("sort", "-created_at").strip()
        allowed_sorts = {"created_at", "-created_at", "priority", "-priority"}
        qs = qs.order_by(sort_by if sort_by in allowed_sorts else "-created_at")

        limit = _parse_int(request.query_params.get("page_size", 20), 20, 1, 100)
        offset = _parse_int(request.query_params.get("offset", 0), 0, 0, 100000)
        total = qs.count()
        rows = qs[offset : offset + limit]

        return Response(
            {
                "count": total,
                "unread_count": get_unread_count(actor),
                "results": NotificationSerializer(rows, many=True).data,
            }
        )


class NotificationArchivedListView(APIView):
    def get(self, request):
        actor = resolve_notification_actor(request)
        qs = Notification.objects.select_related("sender__employee").filter(
            organization_id=actor.organization_id,
            recipient=actor,
            is_archived=True,
        ).order_by("-archived_at", "-created_at")
        limit = _parse_int(request.query_params.get("page_size", 20), 20, 1, 100)
        offset = _parse_int(request.query_params.get("offset", 0), 0, 0, 100000)
        total = qs.count()
        return Response(
            {
                "count": total,
                "results": NotificationSerializer(qs[offset : offset + limit], many=True).data,
            }
        )


class NotificationDetailView(APIView):
    def get(self, request, pk):
        notification = get_object_or_404(Notification, pk=pk)
        actor = resolve_notification_actor(request, notification.organization_id)
        assert_owns_notification(notification, actor)
        return Response(NotificationSerializer(notification).data)

    def delete(self, request, pk):
        notification = get_object_or_404(Notification, pk=pk)
        actor = resolve_notification_actor(request, notification.organization_id)
        assert_owns_notification(notification, actor)
        notification.delete()
        broadcast_to_recipient(
            actor.id,
            "notification.unread_count",
            {"unread_count": get_unread_count(actor)},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class NotificationMarkReadView(APIView):
    def post(self, request, pk):
        notification = get_object_or_404(Notification, pk=pk)
        actor = resolve_notification_actor(request, notification.organization_id)
        assert_owns_notification(notification, actor)
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save(update_fields=["is_read", "read_at"])
        unread = get_unread_count(actor)
        broadcast_to_recipient(
            actor.id,
            "notification.updated",
            {"notification_id": notification.id, "is_read": True, "unread_count": unread},
        )
        return Response(
            {
                "notification": NotificationSerializer(notification).data,
                "unread_count": unread,
            }
        )


class NotificationReadAllView(APIView):
    def post(self, request):
        actor = resolve_notification_actor(request)
        now = timezone.now()
        updated = Notification.objects.filter(
            organization_id=actor.organization_id,
            recipient=actor,
            is_read=False,
            is_archived=False,
        ).update(is_read=True, read_at=now)
        broadcast_to_recipient(
            actor.id,
            "notification.read_all",
            {"unread_count": 0},
        )
        return Response({"updated": updated, "unread_count": 0})


class NotificationUnreadCountView(APIView):
    def get(self, request):
        actor = resolve_notification_actor(request)
        return Response({"unread_count": get_unread_count(actor)})


class NotificationArchiveView(APIView):
    def post(self, request, pk):
        notification = get_object_or_404(Notification, pk=pk)
        actor = resolve_notification_actor(request, notification.organization_id)
        assert_owns_notification(notification, actor)
        notification.is_archived = True
        notification.archived_at = timezone.now()
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
        notification.save(update_fields=["is_archived", "archived_at", "is_read", "read_at"])
        unread = get_unread_count(actor)
        broadcast_to_recipient(
            actor.id,
            "notification.updated",
            {"notification_id": notification.id, "is_archived": True, "unread_count": unread},
        )
        return Response(
            {
                "notification": NotificationSerializer(notification).data,
                "unread_count": unread,
            }
        )


class NotificationClearReadView(APIView):
    def delete(self, request):
        actor = resolve_notification_actor(request)
        deleted_count, _ = Notification.objects.filter(
            organization_id=actor.organization_id,
            recipient=actor,
            is_read=True,
            is_archived=False,
        ).delete()
        return Response({"deleted": deleted_count})


class NotificationPreferencesView(APIView):
    def get(self, request):
        actor = resolve_notification_actor(request)
        prefs = get_all_preferences(actor)
        return Response({"results": NotificationPreferenceSerializer(prefs, many=True).data})

    def patch(self, request):
        actor = resolve_notification_actor(request)
        items = request.data.get("preferences")
        if items is None:
            items = [request.data]
        if not isinstance(items, list):
            raise ValidationError("Expected a preferences list or preference object.")

        updated = []
        for raw_item in items:
            ser = NotificationPreferenceUpdateItemSerializer(data=raw_item)
            ser.is_valid(raise_exception=True)
            data = ser.validated_data
            pref = get_or_create_preference(actor, data["category"])
            if "in_app_enabled" in data:
                pref.in_app_enabled = data["in_app_enabled"]
            if "email_enabled" in data:
                pref.email_enabled = data["email_enabled"]
            pref.save()
            updated.append(pref)

        return Response(
            {"results": NotificationPreferenceSerializer(get_all_preferences(actor), many=True).data}
        )


class ActivityFeedView(APIView):
    def get(self, request):
        actor = resolve_notification_actor(request)
        category = request.query_params.get("category", "").strip().upper() or None
        raw_user_id = request.query_params.get("user_id")
        raw_project_id = request.query_params.get("project_id")
        raw_team_id = request.query_params.get("team_id")

        user_id = int(raw_user_id) if raw_user_id and raw_user_id.isdigit() else None
        project_id = int(raw_project_id) if raw_project_id and raw_project_id.isdigit() else None
        team_id = int(raw_team_id) if raw_team_id and raw_team_id.isdigit() else None

        start_date = _parse_iso_date(request.query_params.get("start"))
        end_date = _parse_iso_date(request.query_params.get("end"))
        if start_date and end_date and end_date < start_date:
            raise ValidationError("End date cannot be earlier than start date.")

        limit = _parse_int(request.query_params.get("page_size", 25), 25, 1, 100)
        offset = _parse_int(request.query_params.get("offset", 0), 0, 0, 100000)

        payload = build_unified_activity_feed(
            actor.organization_id,
            category=category,
            user_id=user_id,
            project_id=project_id,
            team_id=team_id,
            start_date=start_date,
            end_date=end_date,
            limit=limit,
            offset=offset,
        )
        return Response(payload)
