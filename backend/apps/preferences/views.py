import mimetypes
import os

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from django.utils import timezone

from apps.organizations.models import Organization
from apps.projects.models import Project
from apps.tasks.models import Task

from .models import (
    UserPreference,
    UserProfileExtension,
    UserWorkspacePreference,
    WorkspacePreference,
    default_workspace_layout,
    validate_image_upload,
)
from .permissions import (
    assert_can_edit_org_settings,
    assert_can_view_org_settings,
    resolve_profile_actor,
)
from .serializers import (
    ProfileUpdateSerializer,
    RecentWorkspaceItemSerializer,
    UserPreferenceSerializer,
    UserWorkspacePreferenceUpdateSerializer,
    WorkspaceSettingsSerializer,
    compute_profile_completion,
)


def _serialize_profile(membership):
    user = membership.employee
    ext, _ = UserProfileExtension.objects.get_or_create(user=user)
    prefs, _ = UserPreference.objects.get_or_create(user=user)
    full_name = user.get_full_name().strip() or user.username
    teams = [
        {"id": tm.team_id, "name": tm.team.name, "role": tm.role}
        for tm in membership.team_memberships.select_related("team").all()
    ]
    return {
        "id": membership.id,
        "user_id": user.id,
        "organization_id": membership.organization_id,
        "organization_name": membership.organization.name,
        "full_name": full_name,
        "email": user.email,
        "phone": ext.phone or membership.phone,
        "job_title": membership.job_title,
        "department": membership.department,
        "employee_id": membership.employee_code,
        "role": membership.role,
        "bio": ext.bio,
        "location": ext.location,
        "timezone": prefs.timezone,
        "language": prefs.language,
        "joined_at": membership.joined_at.isoformat() if membership.joined_at else None,
        "avatar_url": "/api/profile/me/avatar/" if ext.avatar else None,
        "completion_percentage": compute_profile_completion(membership, ext),
        "teams": teams,
        "identity_mode": "development_only",
    }


def _serialize_org_settings(org, ws, actor):
    return {
        "organization_id": org.id,
        "name": org.name,
        "description": org.description,
        "industry": org.industry,
        "website": org.website,
        "email": org.email,
        "phone": org.phone,
        "address": org.address,
        "location": org.location,
        "timezone": org.timezone,
        "date_format": org.date_format,
        "default_language": org.default_language,
        "logo_url": f"/api/organizations/{org.id}/logo/" if ws.logo_file else (org.logo or None),
        "working_days": ws.working_days or ["mon", "tue", "wed", "thu", "fri"],
        "work_start_time": ws.work_start_time,
        "work_end_time": ws.work_end_time,
        "week_starts_on": ws.week_starts_on,
        "default_date_format": ws.default_date_format,
        "default_theme": ws.default_theme,
        "can_edit": actor.role == "organization_admin",
    }


class MyProfileView(APIView):
    def get(self, request):
        actor = resolve_profile_actor(request)
        return Response(_serialize_profile(actor))

    @transaction.atomic
    def patch(self, request):
        actor = resolve_profile_actor(request)
        serializer = ProfileUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = actor.employee
        ext, _ = UserProfileExtension.objects.get_or_create(user=user)
        prefs, _ = UserPreference.objects.get_or_create(user=user)

        if "full_name" in data:
            parts = data["full_name"].strip().split(" ", 1)
            user.first_name = parts[0]
            user.last_name = parts[1] if len(parts) > 1 else ""
            user.save(update_fields=["first_name", "last_name"])
        if "phone" in data:
            ext.phone = data["phone"]
            actor.phone = data["phone"]
            actor.save(update_fields=["phone"])
        if "bio" in data:
            ext.bio = data["bio"]
        if "location" in data:
            ext.location = data["location"]
        ext.save()

        if "job_title" in data:
            actor.job_title = data["job_title"]
            actor.save(update_fields=["job_title"])
        if "timezone" in data:
            prefs.timezone = data["timezone"]
        if "language" in data:
            prefs.language = data["language"]
        prefs.save()

        return Response(_serialize_profile(actor))


class MyAvatarView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        actor = resolve_profile_actor(request)
        ext = UserProfileExtension.objects.filter(user=actor.employee).first()
        if not ext or not ext.avatar:
            return Response({"message": "No profile picture uploaded."}, status=status.HTTP_404_NOT_FOUND)
        mime = mimetypes.guess_type(ext.avatar.name)[0] or "application/octet-stream"
        response = FileResponse(ext.avatar.open("rb"), content_type=mime)
        response["X-Content-Type-Options"] = "nosniff"
        return response

    @transaction.atomic
    def post(self, request):
        actor = resolve_profile_actor(request)
        uploaded = request.FILES.get("avatar") or request.FILES.get("file")
        try:
            validate_image_upload(uploaded)
        except DjangoValidationError as exc:
            raise ValidationError({"avatar": exc.messages[0]})
        ext, _ = UserProfileExtension.objects.get_or_create(user=actor.employee)
        if ext.avatar:
            ext.avatar.delete(save=False)
        ext.avatar = uploaded
        ext.save()
        return Response(_serialize_profile(actor))

    @transaction.atomic
    def delete(self, request):
        actor = resolve_profile_actor(request)
        ext, _ = UserProfileExtension.objects.get_or_create(user=actor.employee)
        if ext.avatar:
            ext.avatar.delete(save=False)
            ext.avatar = None
            ext.save(update_fields=["avatar", "updated_at"])
        return Response(_serialize_profile(actor))


class UserPreferencesView(APIView):
    def get(self, request):
        actor = resolve_profile_actor(request)
        prefs, _ = UserPreference.objects.get_or_create(user=actor.employee)
        return Response(UserPreferenceSerializer(prefs).data)

    @transaction.atomic
    def patch(self, request):
        actor = resolve_profile_actor(request)
        prefs, _ = UserPreference.objects.get_or_create(user=actor.employee)
        serializer = UserPreferenceSerializer(prefs, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class AppearancePreferencesView(APIView):
    @transaction.atomic
    def patch(self, request):
        actor = resolve_profile_actor(request)
        prefs, _ = UserPreference.objects.get_or_create(user=actor.employee)
        allowed = {
            k: v
            for k, v in request.data.items()
            if k in {"theme", "layout_density", "sidebar_collapsed", "reduced_motion"}
        }
        serializer = UserPreferenceSerializer(prefs, data=allowed, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class LocalePreferencesView(APIView):
    @transaction.atomic
    def patch(self, request):
        actor = resolve_profile_actor(request)
        prefs, _ = UserPreference.objects.get_or_create(user=actor.employee)
        allowed = {
            k: v
            for k, v in request.data.items()
            if k in {"timezone", "language", "date_format", "time_format"}
        }
        serializer = UserPreferenceSerializer(prefs, data=allowed, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class OrganizationSettingsView(APIView):
    def get(self, request, pk):
        from apps.accounts.demo_service import DEMO_ORG_SLUG, is_demo_user
        from rest_framework.exceptions import PermissionDenied

        org = get_object_or_404(Organization, pk=pk)
        if is_demo_user(request.user) and org.slug != DEMO_ORG_SLUG:
            raise PermissionDenied("Demo accounts can only view the isolated Demo Workspace.")
        actor = resolve_profile_actor(request, org.id)
        assert_can_view_org_settings(actor, org.id)
        ws, _ = WorkspacePreference.objects.get_or_create(organization=org)
        return Response(_serialize_org_settings(org, ws, actor))

    @transaction.atomic
    def patch(self, request, pk):
        from apps.accounts.demo_service import is_demo_user
        from rest_framework.exceptions import PermissionDenied

        if is_demo_user(request.user):
            raise PermissionDenied("Demo accounts cannot modify system-wide organization settings.")
        org = get_object_or_404(Organization, pk=pk)
        actor = resolve_profile_actor(request, org.id)
        assert_can_edit_org_settings(actor, org.id)
        ws, _ = WorkspacePreference.objects.get_or_create(organization=org)

        serializer = WorkspaceSettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        for field in (
            "name",
            "description",
            "industry",
            "website",
            "email",
            "phone",
            "address",
            "location",
            "timezone",
            "date_format",
            "default_language",
        ):
            if field in data:
                setattr(org, field, data[field])
        org.save()

        for field in (
            "working_days",
            "work_start_time",
            "work_end_time",
            "week_starts_on",
            "default_date_format",
            "default_theme",
        ):
            if field in data:
                setattr(ws, field, data[field])
        ws.save()

        return Response(_serialize_org_settings(org, ws, actor))


class OrganizationLogoView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, pk):
        org = get_object_or_404(Organization, pk=pk)
        ws = WorkspacePreference.objects.filter(organization=org).first()
        if not ws or not ws.logo_file:
            return Response({"message": "No organization logo uploaded."}, status=status.HTTP_404_NOT_FOUND)
        mime = mimetypes.guess_type(ws.logo_file.name)[0] or "application/octet-stream"
        response = FileResponse(ws.logo_file.open("rb"), content_type=mime)
        response["X-Content-Type-Options"] = "nosniff"
        return response

    @transaction.atomic
    def post(self, request, pk):
        org = get_object_or_404(Organization, pk=pk)
        actor = resolve_profile_actor(request, org.id)
        assert_can_edit_org_settings(actor, org.id)
        uploaded = request.FILES.get("logo") or request.FILES.get("file")
        try:
            validate_image_upload(uploaded)
        except DjangoValidationError as exc:
            raise ValidationError({"logo": exc.messages[0]})
        ws, _ = WorkspacePreference.objects.get_or_create(organization=org)
        if ws.logo_file:
            ws.logo_file.delete(save=False)
        ws.logo_file = uploaded
        ws.save()
        return Response(_serialize_org_settings(org, ws, actor))

    @transaction.atomic
    def delete(self, request, pk):
        org = get_object_or_404(Organization, pk=pk)
        actor = resolve_profile_actor(request, org.id)
        assert_can_edit_org_settings(actor, org.id)
        ws, _ = WorkspacePreference.objects.get_or_create(organization=org)
        if ws.logo_file:
            ws.logo_file.delete(save=False)
            ws.logo_file = None
            ws.save(update_fields=["logo_file", "updated_at"])
        return Response(_serialize_org_settings(org, ws, actor))


MAX_PINNED_PROJECTS = 12
MAX_RECENT_ITEMS = 10


def _serialize_user_workspace(actor, pref):
    org_project_ids = set(
        Project.objects.filter(organization_id=actor.organization_id).values_list("id", flat=True)
    )
    pinned = [pid for pid in (pref.pinned_project_ids or []) if pid in org_project_ids]
    recent_projects = [
        item for item in (pref.recent_projects or []) if isinstance(item, dict) and item.get("id") in org_project_ids
    ]
    layout = {**default_workspace_layout(), **(pref.layout_preferences or {})}
    return {
        "user_id": actor.id,
        "organization_id": actor.organization_id,
        "pinned_project_ids": pinned,
        "recent_projects": recent_projects,
        "recent_tasks": list(pref.recent_tasks or []),
        "layout_preferences": layout,
        "created_at": pref.created_at.isoformat() if pref.created_at else None,
        "updated_at": pref.updated_at.isoformat() if pref.updated_at else None,
    }


class UserWorkspacePreferenceView(APIView):
    def get(self, request):
        actor = resolve_profile_actor(request)
        pref, _ = UserWorkspacePreference.objects.get_or_create(user=actor.employee)
        return Response(_serialize_user_workspace(actor, pref))

    @transaction.atomic
    def patch(self, request):
        actor = resolve_profile_actor(request)
        pref, _ = UserWorkspacePreference.objects.get_or_create(user=actor.employee)
        serializer = UserWorkspacePreferenceUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if "pinned_project_ids" in data:
            deduped = list(dict.fromkeys(data["pinned_project_ids"]))[:MAX_PINNED_PROJECTS]
            valid_ids = set(
                Project.objects.filter(organization_id=actor.organization_id, id__in=deduped).values_list("id", flat=True)
            )
            if len(valid_ids) != len(deduped):
                return Response(
                    {"status": "error", "message": "One or more projects do not belong to your organization."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            pref.pinned_project_ids = deduped

        if "layout_preferences" in data:
            pref.layout_preferences = {
                **default_workspace_layout(),
                **(pref.layout_preferences or {}),
                **data["layout_preferences"],
            }

        pref.save()
        return Response(_serialize_user_workspace(actor, pref))


class UserWorkspacePinView(APIView):
    @transaction.atomic
    def post(self, request):
        actor = resolve_profile_actor(request)
        project_id = request.data.get("project_id")
        try:
            project_id = int(project_id)
        except (TypeError, ValueError):
            raise ValidationError({"project_id": "A valid project ID is required."})

        project = get_object_or_404(Project, pk=project_id)
        if project.organization_id != actor.organization_id:
            return Response(
                {"status": "error", "message": "You cannot pin a project from another organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        pref, _ = UserWorkspacePreference.objects.get_or_create(user=actor.employee)
        pinned = list(pref.pinned_project_ids or [])
        if project.id not in pinned:
            if len(pinned) >= MAX_PINNED_PROJECTS:
                raise ValidationError({"project_id": f"You can pin up to {MAX_PINNED_PROJECTS} projects."})
            pinned.append(project.id)
            pref.pinned_project_ids = pinned
            pref.save(update_fields=["pinned_project_ids", "updated_at"])
        return Response(_serialize_user_workspace(actor, pref))


class UserWorkspaceUnpinView(APIView):
    @transaction.atomic
    def delete(self, request, project_id):
        actor = resolve_profile_actor(request)
        pref, _ = UserWorkspacePreference.objects.get_or_create(user=actor.employee)
        pinned = [pid for pid in (pref.pinned_project_ids or []) if int(pid) != int(project_id)]
        if len(pinned) != len(pref.pinned_project_ids or []):
            pref.pinned_project_ids = pinned
            pref.save(update_fields=["pinned_project_ids", "updated_at"])
        return Response(_serialize_user_workspace(actor, pref))


class UserWorkspaceRecentItemView(APIView):
    @transaction.atomic
    def post(self, request):
        actor = resolve_profile_actor(request)
        serializer = RecentWorkspaceItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item_type = serializer.validated_data["item_type"]
        item_id = serializer.validated_data["item_id"]
        now_iso = timezone.now().isoformat()

        pref, _ = UserWorkspacePreference.objects.get_or_create(user=actor.employee)
        if item_type == "project":
            project = get_object_or_404(Project, pk=item_id)
            if project.organization_id != actor.organization_id:
                return Response(
                    {"status": "error", "message": "You cannot access a project from another organization."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            existing = [x for x in (pref.recent_projects or []) if isinstance(x, dict) and x.get("id") != project.id]
            pref.recent_projects = [{"id": project.id, "viewed_at": now_iso}, *existing][:MAX_RECENT_ITEMS]
            pref.save(update_fields=["recent_projects", "updated_at"])
        else:
            task = get_object_or_404(Task, pk=item_id)
            if task.organization_id != actor.organization_id:
                return Response(
                    {"status": "error", "message": "You cannot access a task from another organization."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            existing = [x for x in (pref.recent_tasks or []) if isinstance(x, dict) and x.get("id") != task.id]
            pref.recent_tasks = [{"id": task.id, "viewed_at": now_iso}, *existing][:MAX_RECENT_ITEMS]
            pref.save(update_fields=["recent_tasks", "updated_at"])

        return Response(_serialize_user_workspace(actor, pref))
