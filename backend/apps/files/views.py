from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import OrganizationMembership

from .models import (
    FileActivity,
    FileComment,
    FileFolder,
    FilePermission,
    FileVersion,
    ManagedFile,
)
from .serializers import (
    FileActivitySerializer,
    FileCommentSerializer,
    FileFolderSerializer,
    FilePermissionSerializer,
    FileVersionSerializer,
    ManagedFileSerializer,
)
from .storage import (
    EPHEMERAL_UPLOAD_ERROR_MESSAGE,
    generate_safe_storage_name,
    get_private_storage,
    is_ephemeral_upload_blocked,
    resolve_confined_path,
    validate_uploaded_file_content,
)


def _get_actor(request):
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        return OrganizationMembership.objects.filter(employee=user).first()
    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        return None
    raw = request.headers.get("X-TeamFlow-Actor-Id") or request.query_params.get("actor_id")
    try:
        actor_id = int(raw) if raw else 1
    except (TypeError, ValueError):
        return None
    return OrganizationMembership.objects.filter(id=actor_id).first()


def _user_permission_level(managed_file, actor):
    if not actor or actor.organization_id != managed_file.organization_id:
        return None
    if actor.role == "organization_admin":
        return "owner"
    if managed_file.uploaded_by_id == actor.id:
        return "owner"
    explicit = FilePermission.objects.filter(managed_file=managed_file, user=actor).first()
    if explicit:
        return explicit.permission
    return None


def _can_view(managed_file, actor):
    return _user_permission_level(managed_file, actor) in {"owner", "editor", "viewer"}


def _can_edit(managed_file, actor):
    return _user_permission_level(managed_file, actor) in {"owner", "editor"}


def _can_manage(managed_file, actor):
    return _user_permission_level(managed_file, actor) == "owner"


def _has_folder_cycle(folder_id, new_parent_id):
    if new_parent_id is None:
        return False
    if int(folder_id) == int(new_parent_id):
        return True
    cur_id = int(new_parent_id)
    visited = set()
    while cur_id is not None and cur_id not in visited:
        visited.add(cur_id)
        if cur_id == int(folder_id):
            return True
        parent = (
            FileFolder.objects.filter(id=cur_id)
            .values_list("parent_folder_id", flat=True)
            .first()
        )
        cur_id = parent
    return False


def _record_activity(managed_file, actor, action, metadata=None):
    FileActivity.objects.create(
        managed_file=managed_file,
        actor=actor,
        action=action,
        metadata=metadata or {},
    )


class FileFolderListCreateView(APIView):
    def get(self, request):
        actor = _get_actor(request)
        if not actor:
            return Response({"message": "Actor identity required."}, status=status.HTTP_403_FORBIDDEN)
        org_id = int(request.query_params.get("organization") or actor.organization_id)
        if actor.organization_id != org_id:
            return Response({"message": "Cross-organization access denied."}, status=status.HTTP_403_FORBIDDEN)
        qs = FileFolder.objects.filter(organization_id=org_id).select_related(
            "created_by", "related_project", "related_team"
        )
        search = request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(name__icontains=search)
        return Response({"count": qs.count(), "results": FileFolderSerializer(qs, many=True).data})

    def post(self, request):
        actor = _get_actor(request)
        if not actor:
            return Response({"message": "Actor identity required."}, status=status.HTTP_403_FORBIDDEN)
        org_id = int(request.data.get("organization") or actor.organization_id)
        if actor.organization_id != org_id:
            return Response({"message": "Cross-organization access denied."}, status=status.HTTP_403_FORBIDDEN)
        parent_id = request.data.get("parent_folder")
        if parent_id:
            parent = get_object_or_404(FileFolder, id=parent_id)
            if parent.organization_id != org_id:
                return Response({"message": "Parent folder belongs to another organization."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = FileFolderSerializer(data={**request.data, "organization": org_id})
        serializer.is_valid(raise_exception=True)
        folder = serializer.save(created_by=actor)
        return Response(FileFolderSerializer(folder).data, status=status.HTTP_201_CREATED)


class FileFolderDetailView(APIView):
    def patch(self, request, pk):
        actor = _get_actor(request)
        folder = get_object_or_404(FileFolder, id=pk)
        if not actor or actor.organization_id != folder.organization_id:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        if "parent_folder" in request.data:
            new_parent_id = request.data.get("parent_folder")
            if new_parent_id is not None:
                parent = get_object_or_404(FileFolder, id=new_parent_id)
                if parent.organization_id != folder.organization_id:
                    return Response({"message": "Cannot move folder across organizations."}, status=status.HTTP_400_BAD_REQUEST)
                if _has_folder_cycle(folder.id, new_parent_id):
                    return Response({"message": "Circular folder movement is not allowed."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = FileFolderSerializer(folder, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        folder = serializer.save()
        return Response(FileFolderSerializer(folder).data)

    def delete(self, request, pk):
        actor = _get_actor(request)
        folder = get_object_or_404(FileFolder, id=pk)
        if not actor or actor.organization_id != folder.organization_id:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        if actor.role != "organization_admin" and folder.created_by_id != actor.id:
            return Response({"message": "Only folder creator or admin can delete folders."}, status=status.HTTP_403_FORBIDDEN)
        if folder.files.filter(status="active").exists() or folder.subfolders.exists():
            return Response(
                {"message": "Folder is not empty. Move or remove contents before deleting."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        folder.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FileFolderContentsView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        folder = get_object_or_404(FileFolder, id=pk)
        if not actor or actor.organization_id != folder.organization_id:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        subfolders = folder.subfolders.all()
        files = [
            f
            for f in folder.files.filter(status="active").select_related(
                "uploaded_by", "related_project", "related_team", "related_task"
            )
            if _can_view(f, actor)
        ]
        return Response(
            {
                "folder": FileFolderSerializer(folder).data,
                "subfolders": FileFolderSerializer(subfolders, many=True).data,
                "files": ManagedFileSerializer(files, many=True).data,
            }
        )


class ManagedFileListCreateView(APIView):
    def get(self, request):
        actor = _get_actor(request)
        if not actor:
            return Response({"message": "Actor identity required."}, status=status.HTTP_403_FORBIDDEN)
        org_id = int(request.query_params.get("organization") or actor.organization_id)
        if actor.organization_id != org_id:
            return Response({"message": "Cross-organization access denied."}, status=status.HTTP_403_FORBIDDEN)

        qs = ManagedFile.objects.filter(organization_id=org_id, status="active").select_related(
            "folder", "uploaded_by", "related_project", "related_team", "related_task"
        )
        if actor.role != "organization_admin":
            qs = qs.filter(Q(uploaded_by=actor) | Q(permissions__user=actor)).distinct()

        scope = request.query_params.get("scope", "all")
        if scope == "mine":
            qs = qs.filter(uploaded_by=actor)
        elif scope == "shared":
            qs = qs.filter(permissions__user=actor).exclude(uploaded_by=actor)

        search = request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(original_filename__icontains=search))
        file_type = request.query_params.get("type", "").strip().lower()
        if file_type and file_type != "all":
            qs = qs.filter(extension=file_type)
        folder_id = request.query_params.get("folder")
        if folder_id == "root":
            qs = qs.filter(folder__isnull=True)
        elif folder_id:
            qs = qs.filter(folder_id=folder_id)
        project_id = request.query_params.get("project")
        if project_id:
            qs = qs.filter(related_project_id=project_id)
        team_id = request.query_params.get("team")
        if team_id:
            qs = qs.filter(related_team_id=team_id)

        sort_map = {
            "name": "name",
            "-name": "-name",
            "size": "size",
            "-size": "-size",
            "created_at": "created_at",
            "-created_at": "-created_at",
            "updated_at": "updated_at",
            "-updated_at": "-updated_at",
        }
        qs = qs.order_by(sort_map.get(request.query_params.get("sort", "-updated_at"), "-updated_at"))
        total = qs.count()
        page = max(1, int(request.query_params.get("page", 1)))
        page_size = min(100, max(1, int(request.query_params.get("page_size", 24))))
        items = qs[(page - 1) * page_size : page * page_size]
        return Response({"count": total, "page": page, "page_size": page_size, "results": ManagedFileSerializer(items, many=True).data})

    @transaction.atomic
    def post(self, request):
        actor = _get_actor(request)
        if not actor:
            return Response({"message": "Actor identity required."}, status=status.HTTP_403_FORBIDDEN)
        upload = request.FILES.get("file")
        if not upload:
            return Response({"message": "A file is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            meta = validate_uploaded_file_content(upload)
            stored_name = generate_safe_storage_name(meta["clean_name"])
        except DjangoValidationError as exc:
            return Response({"message": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)

        org_id = int(request.data.get("organization") or actor.organization_id)
        if actor.organization_id != org_id:
            return Response({"message": "Cross-organization upload denied."}, status=status.HTTP_403_FORBIDDEN)

        if is_ephemeral_upload_blocked():
            return Response(
                {"message": EPHEMERAL_UPLOAD_ERROR_MESSAGE, "code": "ephemeral_storage_disabled"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        storage = get_private_storage()
        saved_name = storage.save(stored_name, upload)
        display_name = (request.data.get("name") or meta["clean_name"]).strip()[:220]
        record = ManagedFile.objects.create(
            organization_id=org_id,
            folder_id=request.data.get("folder") or None,
            name=display_name,
            original_filename=meta["clean_name"],
            stored_filename=saved_name,
            extension=meta["extension"],
            mime_type=meta["mime_type"],
            size=meta["size"],
            current_version=1,
            uploaded_by=actor,
            related_project_id=request.data.get("related_project") or None,
            related_team_id=request.data.get("related_team") or None,
            related_task_id=request.data.get("related_task") or None,
        )
        FileVersion.objects.create(
            managed_file=record,
            version_number=1,
            stored_filename=saved_name,
            original_filename=meta["clean_name"],
            mime_type=meta["mime_type"],
            size=meta["size"],
            change_note="Initial upload",
            uploaded_by=actor,
        )
        FilePermission.objects.create(managed_file=record, user=actor, permission="owner", granted_by=actor)
        _record_activity(record, actor, "file_uploaded", {"filename": meta["clean_name"], "size": meta["size"]})
        return Response(ManagedFileSerializer(record).data, status=status.HTTP_201_CREATED)


class ManagedFileDetailView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "You do not have access to this file."}, status=status.HTTP_403_FORBIDDEN)
        return Response(ManagedFileSerializer(record).data)

    def patch(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_edit(record, actor):
            return Response({"message": "You do not have permission to edit this file."}, status=status.HTTP_403_FORBIDDEN)
        old_name, old_folder = record.name, record.folder_id
        if "folder" in request.data and request.data.get("folder") is not None:
            folder = get_object_or_404(FileFolder, id=request.data.get("folder"))
            if folder.organization_id != record.organization_id:
                return Response({"message": "Cannot move file across organizations."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = ManagedFileSerializer(record, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        record = serializer.save()
        if record.name != old_name:
            _record_activity(record, actor, "file_renamed", {"from": old_name, "to": record.name})
        if record.folder_id != old_folder:
            _record_activity(record, actor, "file_moved", {"from_folder": old_folder, "to_folder": record.folder_id})
        return Response(ManagedFileSerializer(record).data)

    def delete(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_manage(record, actor):
            return Response({"message": "Only the file owner or admin can delete this file."}, status=status.HTTP_403_FORBIDDEN)
        record.status = "deleted"
        record.save(update_fields=["status", "updated_at"])
        _record_activity(record, actor, "file_deleted", {"name": record.name})
        return Response(status=status.HTTP_204_NO_CONTENT)


class ManagedFileDownloadView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "You do not have permission to download this file."}, status=status.HTTP_403_FORBIDDEN)
        storage = get_private_storage()
        try:
            abs_path = resolve_confined_path(storage.location, record.stored_filename)
        except DjangoValidationError:
            return Response({"message": "Invalid storage path."}, status=status.HTTP_400_BAD_REQUEST)
        if not abs_path.exists():
            return Response({"message": "File content missing from storage."}, status=status.HTTP_404_NOT_FOUND)
        _record_activity(record, actor, "file_downloaded", {"version": record.current_version})
        inline = request.query_params.get("inline") == "1" and record.extension in {"png", "jpg", "jpeg", "webp", "pdf", "txt", "csv"}
        response = FileResponse(open(abs_path, "rb"), content_type=record.mime_type)
        disposition = "inline" if inline else "attachment"
        response["Content-Disposition"] = f'{disposition}; filename="{record.original_filename}"'
        response["X-Content-Type-Options"] = "nosniff"
        return response


class FileVersionListCreateView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        return Response({"results": FileVersionSerializer(record.versions.all(), many=True).data})

    @transaction.atomic
    def post(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_edit(record, actor):
            return Response({"message": "Editor or owner permission required to upload a new version."}, status=status.HTTP_403_FORBIDDEN)
        upload = request.FILES.get("file")
        if not upload:
            return Response({"message": "A file is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            meta = validate_uploaded_file_content(upload)
            stored_name = generate_safe_storage_name(meta["clean_name"])
        except DjangoValidationError as exc:
            return Response({"message": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        if is_ephemeral_upload_blocked():
            return Response(
                {"message": EPHEMERAL_UPLOAD_ERROR_MESSAGE, "code": "ephemeral_storage_disabled"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        storage = get_private_storage()
        saved_name = storage.save(stored_name, upload)
        next_ver = record.current_version + 1
        version = FileVersion.objects.create(
            managed_file=record,
            version_number=next_ver,
            stored_filename=saved_name,
            original_filename=meta["clean_name"],
            mime_type=meta["mime_type"],
            size=meta["size"],
            change_note=str(request.data.get("change_note") or "").strip()[:255],
            uploaded_by=actor,
        )
        record.stored_filename = saved_name
        record.original_filename = meta["clean_name"]
        record.extension = meta["extension"]
        record.mime_type = meta["mime_type"]
        record.size = meta["size"]
        record.current_version = next_ver
        record.save()
        _record_activity(record, actor, "version_uploaded", {"version": next_ver})
        return Response(FileVersionSerializer(version).data, status=status.HTTP_201_CREATED)


class FileVersionRestoreView(APIView):
    @transaction.atomic
    def post(self, request, pk, version_id):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_manage(record, actor):
            return Response({"message": "Only owner or admin can restore versions."}, status=status.HTTP_403_FORBIDDEN)
        ver = get_object_or_404(FileVersion, id=version_id, managed_file=record)
        record.stored_filename = ver.stored_filename
        record.original_filename = ver.original_filename
        record.mime_type = ver.mime_type
        record.size = ver.size
        record.current_version = record.current_version + 1
        record.save()
        restored = FileVersion.objects.create(
            managed_file=record,
            version_number=record.current_version,
            stored_filename=ver.stored_filename,
            original_filename=ver.original_filename,
            mime_type=ver.mime_type,
            size=ver.size,
            change_note=f"Restored from v{ver.version_number}",
            uploaded_by=actor,
        )
        _record_activity(record, actor, "file_restored", {"from_version": ver.version_number, "new_version": restored.version_number})
        return Response(ManagedFileSerializer(record).data)


class FilePermissionListCreateView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        perms = record.permissions.select_related("user", "granted_by")
        return Response({"results": FilePermissionSerializer(perms, many=True).data})

    def post(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_manage(record, actor):
            return Response({"message": "Only owner or admin can share this file."}, status=status.HTTP_403_FORBIDDEN)
        user_id = request.data.get("user")
        target = get_object_or_404(OrganizationMembership, id=user_id)
        if target.organization_id != record.organization_id:
            return Response({"message": "Cannot share files across organizations."}, status=status.HTTP_403_FORBIDDEN)
        perm_val = request.data.get("permission", "viewer")
        if perm_val not in {"owner", "editor", "viewer"}:
            return Response({"message": "Invalid permission level."}, status=status.HTTP_400_BAD_REQUEST)
        perm, created = FilePermission.objects.update_or_create(
            managed_file=record,
            user=target,
            defaults={"permission": perm_val, "granted_by": actor},
        )
        _record_activity(record, actor, "file_shared" if created else "permission_updated", {"user": target.id, "permission": perm_val})
        return Response(FilePermissionSerializer(perm).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class FilePermissionDetailView(APIView):
    def patch(self, request, pk):
        actor = _get_actor(request)
        perm = get_object_or_404(FilePermission, id=pk)
        if not _can_manage(perm.managed_file, actor):
            return Response({"message": "Only owner or admin can update permissions."}, status=status.HTTP_403_FORBIDDEN)
        serializer = FilePermissionSerializer(perm, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        perm = serializer.save()
        _record_activity(perm.managed_file, actor, "permission_updated", {"user": perm.user_id, "permission": perm.permission})
        return Response(FilePermissionSerializer(perm).data)

    def delete(self, request, pk):
        actor = _get_actor(request)
        perm = get_object_or_404(FilePermission, id=pk)
        if not _can_manage(perm.managed_file, actor):
            return Response({"message": "Only owner or admin can revoke permissions."}, status=status.HTTP_403_FORBIDDEN)
        mf, uid = perm.managed_file, perm.user_id
        perm.delete()
        _record_activity(mf, actor, "permission_revoked", {"user": uid})
        return Response(status=status.HTTP_204_NO_CONTENT)


class FileCommentListCreateView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        comments = record.comments.select_related("user")
        return Response({"results": FileCommentSerializer(comments, many=True).data})

    def post(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = FileCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.save(managed_file=record, user=actor)
        _record_activity(record, actor, "comment_added", {"comment_id": comment.id})
        return Response(FileCommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class FileCommentDetailView(APIView):
    def patch(self, request, pk):
        actor = _get_actor(request)
        comment = get_object_or_404(FileComment, id=pk)
        if not actor or comment.user_id != actor.id:
            return Response({"message": "You can only edit your own comments."}, status=status.HTTP_403_FORBIDDEN)
        serializer = FileCommentSerializer(comment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(FileCommentSerializer(serializer.save()).data)

    def delete(self, request, pk):
        actor = _get_actor(request)
        comment = get_object_or_404(FileComment, id=pk)
        if not actor or (comment.user_id != actor.id and actor.role != "organization_admin"):
            return Response({"message": "You can only delete your own comments."}, status=status.HTTP_403_FORBIDDEN)
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FileActivityListView(APIView):
    def get(self, request, pk):
        actor = _get_actor(request)
        record = get_object_or_404(ManagedFile, id=pk, status="active")
        if not _can_view(record, actor):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        activities = record.activities.select_related("actor")[:100]
        return Response({"results": FileActivitySerializer(activities, many=True).data})
