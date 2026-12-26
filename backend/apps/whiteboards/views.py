"""REST API views for TeamFlow Infinite Whiteboard module (MySQL-backed)."""
import io
import os
import re
import uuid
import xml.sax.saxutils as saxutils
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.teams.models import Team, TeamMembership

from .models import (
    Whiteboard,
    WhiteboardAsset,
    WhiteboardCollaborator,
    WhiteboardObject,
    WhiteboardRole,
    WhiteboardTemplate,
    WhiteboardVersion,
    WhiteboardVisibility,
)
from .permissions import (
    ADMIN_ROLES,
    can_edit_board,
    can_manage_board,
    can_view_board,
    get_board_access_role,
    resolve_actor_membership,
)
from .serializers import (
    WhiteboardCollaboratorSerializer,
    WhiteboardListSerializer,
    WhiteboardObjectSerializer,
    WhiteboardTemplateSerializer,
    WhiteboardVersionSerializer,
)
from .templates_data import BUILT_IN_TEMPLATES

ALLOWED_ASSET_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
ALLOWED_BACKGROUNDS = {"dots", "grid", "blank", "lines"}
MAX_ASSET_BYTES = 5 * 1024 * 1024
SAFE_OBJ_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def _parse_optional_int(raw_value, field_name):
    if raw_value in (None, ""):
        return None, None
    try:
        parsed = int(raw_value)
    except (TypeError, ValueError):
        return None, f"Invalid {field_name} ID."
    if parsed <= 0:
        return None, f"Invalid {field_name} ID."
    return parsed, None


def _resolve_org_team_and_project(organization_id, raw_team, raw_project):
    team_id, team_err = _parse_optional_int(raw_team, "team")
    if team_err:
        return None, None, team_err
    project_id, project_err = _parse_optional_int(raw_project, "project")
    if project_err:
        return None, None, project_err
    if team_id is not None and not Team.objects.filter(pk=team_id, organization_id=organization_id).exists():
        return None, None, "Selected team does not exist in this organization."
    if project_id is not None and not Project.objects.filter(pk=project_id, organization_id=organization_id).exists():
        return None, None, "Selected project does not exist in this organization."
    return team_id, project_id, None


def _asset_root() -> Path:
    root = Path(getattr(settings, "MEDIA_ROOT", settings.BASE_DIR / "private_media")) / "whiteboards"
    root.mkdir(parents=True, exist_ok=True)
    return root.resolve()


def _serialize_board_detail(board: Whiteboard, membership):
    objects_qs = list(board.board_objects.all().order_by("z_index", "id"))
    data = WhiteboardListSerializer(board).data
    data["object_count"] = len(objects_qs)
    data["my_role"] = get_board_access_role(board, membership)
    data["viewport"] = board.viewport or {"x": 0, "y": 0, "zoom": 1}
    data["objects"] = WhiteboardObjectSerializer(objects_qs, many=True).data
    data["collaborators"] = WhiteboardCollaboratorSerializer(
        board.collaborators.select_related("member", "member__employee").all(), many=True
    ).data
    return data


def _accessible_boards_qs(membership):
    base = Whiteboard.objects.filter(
        organization_id=membership.organization_id,
        is_archived=False,
    ).select_related("owner", "owner__employee", "team", "project")
    if membership.role in ADMIN_ROLES:
        return base.annotate(object_count=Count("board_objects"))
    team_ids = list(TeamMembership.objects.filter(organization_membership=membership).values_list("team_id", flat=True))
    project_ids = list(ProjectMembership.objects.filter(organization_membership=membership).values_list("project_id", flat=True))
    collab_ids = list(WhiteboardCollaborator.objects.filter(member=membership).values_list("board_id", flat=True))
    return (
        base.filter(
            Q(owner=membership)
            | Q(id__in=collab_ids)
            | Q(visibility=WhiteboardVisibility.ORGANIZATION)
            | (Q(visibility=WhiteboardVisibility.TEAM) & Q(team_id__in=team_ids))
            | (Q(visibility=WhiteboardVisibility.PROJECT) & Q(project_id__in=project_ids))
        )
        .distinct()
        .annotate(object_count=Count("board_objects"))
    )


def _render_svg(board: Whiteboard, objects):
    xs, ys = [], []
    for obj in objects:
        if obj.object_type == "connector":
            continue
        xs.extend([obj.x, obj.x + max(obj.width, 40)])
        ys.extend([obj.y, obj.y + max(obj.height, 40)])
    min_x = (min(xs) - 48) if xs else 0
    min_y = (min(ys) - 48) if ys else 0
    max_x = (max(xs) + 48) if xs else 960
    max_y = (max(ys) + 48) if ys else 600
    w = max(400, max_x - min_x)
    h = max(300, max_y - min_y)

    by_id = {o.object_id: o for o in objects}
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{min_x:.1f} {min_y:.1f} {w:.1f} {h:.1f}" width="{w:.0f}" height="{h:.0f}">',
        f'<rect x="{min_x:.1f}" y="{min_y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="#f8fafc"/>',
    ]
    for obj in objects:
        d = obj.data or {}
        fill = saxutils.escape(str(d.get("fill", "#ffffff")))
        stroke = saxutils.escape(str(d.get("stroke", "#334155")))
        text = saxutils.escape(str(d.get("text") or d.get("title") or ""))
        if obj.object_type == "connector":
            src = by_id.get(d.get("fromId"))
            dst = by_id.get(d.get("toId"))
            if src and dst:
                x1, y1 = src.x + src.width / 2, src.y + src.height / 2
                x2, y2 = dst.x + dst.width / 2, dst.y + dst.height / 2
                parts.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="2"/>')
        elif obj.object_type in {"rect", "sticky", "uml_class"}:
            rx = float(d.get("cornerRadius", 8))
            parts.append(f'<rect x="{obj.x:.1f}" y="{obj.y:.1f}" width="{obj.width:.1f}" height="{obj.height:.1f}" rx="{rx:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
            if text:
                parts.append(f'<text x="{obj.x + obj.width/2:.1f}" y="{obj.y + obj.height/2:.1f}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" fill="#0f172a">{text}</text>')
        elif obj.object_type == "circle":
            cx, cy = obj.x + obj.width / 2, obj.y + obj.height / 2
            parts.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{obj.width/2:.1f}" ry="{obj.height/2:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
            if text:
                parts.append(f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" fill="#0f172a">{text}</text>')
        elif obj.object_type == "diamond":
            cx, cy = obj.x + obj.width / 2, obj.y + obj.height / 2
            pts = f"{cx:.1f},{obj.y:.1f} {obj.x+obj.width:.1f},{cy:.1f} {cx:.1f},{obj.y+obj.height:.1f} {obj.x:.1f},{cy:.1f}"
            parts.append(f'<polygon points="{pts}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
            if text:
                parts.append(f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" fill="#0f172a">{text}</text>')
        elif obj.object_type == "text" and text:
            parts.append(f'<text x="{obj.x:.1f}" y="{obj.y + 18:.1f}" font-family="sans-serif" font-size="{int(d.get("fontSize", 16))}" fill="{fill}">{text}</text>')
    parts.append("</svg>")
    return "\n".join(parts)


class WhiteboardListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        org_id = request.query_params.get("organization")
        membership = resolve_actor_membership(request, org_id)
        if not membership:
            return Response({"status": "error", "message": "Organization membership required."}, status=403)
        qs = _accessible_boards_qs(membership)
        scope = request.query_params.get("scope", "all")
        if scope == "mine":
            qs = qs.filter(owner=membership)
        elif scope == "shared":
            qs = qs.exclude(owner=membership)
        elif scope == "recent":
            qs = qs.order_by("-last_opened_at", "-updated_at")
        elif scope == "favorites":
            rows = [b for b in qs if membership.id in (b.favorite_member_ids or [])]
            return Response({"count": len(rows), "results": WhiteboardListSerializer(rows, many=True).data})

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search) | Q(category__icontains=search))
        visibility = request.query_params.get("visibility")
        if visibility:
            qs = qs.filter(visibility=visibility)
        team_id, team_err = _parse_optional_int(request.query_params.get("team"), "team")
        if team_err:
            return Response({"status": "error", "message": team_err}, status=400)
        if team_id is not None:
            qs = qs.filter(team_id=team_id)
        project_id, project_err = _parse_optional_int(request.query_params.get("project"), "project")
        if project_err:
            return Response({"status": "error", "message": project_err}, status=400)
        if project_id is not None:
            qs = qs.filter(project_id=project_id)
        rows = list(qs[:200])
        return Response({"count": len(rows), "results": WhiteboardListSerializer(rows, many=True).data})

    def post(self, request):
        org_id = request.data.get("organization")
        membership = resolve_actor_membership(request, org_id)
        if not membership:
            return Response({"status": "error", "message": "Organization membership required."}, status=403)
        title = str(request.data.get("title") or "").strip()
        if len(title) < 2:
            return Response({"status": "error", "message": "Board title must be at least 2 characters."}, status=400)
        visibility = request.data.get("visibility") or WhiteboardVisibility.ORGANIZATION
        if visibility not in dict(WhiteboardVisibility.choices):
            return Response({"status": "error", "message": "Invalid visibility setting."}, status=400)
        background = str(request.data.get("background") or "dots").strip().lower()
        if background not in ALLOWED_BACKGROUNDS:
            return Response({"status": "error", "message": "Invalid canvas background."}, status=400)

        team_id, project_id, ref_err = _resolve_org_team_and_project(
            membership.organization_id,
            request.data.get("team"),
            request.data.get("project"),
        )
        if ref_err:
            return Response({"status": "error", "message": ref_err}, status=400)

        with transaction.atomic():
            board = Whiteboard.objects.create(
                organization_id=membership.organization_id,
                owner=membership,
                title=title[:180],
                description=str(request.data.get("description") or "").strip(),
                visibility=visibility,
                category=str(request.data.get("category") or "general").strip()[:64],
                team_id=team_id,
                project_id=project_id,
                background=background,
                viewport={"x": 0, "y": 0, "zoom": 1},
            )
            template_slug = str(request.data.get("template_slug") or "").strip()
            if template_slug:
                tpl = next((t for t in BUILT_IN_TEMPLATES if t["slug"] == template_slug), None)
                if tpl:
                    for idx, obj in enumerate(tpl["objects"]):
                        WhiteboardObject.objects.create(
                            board=board,
                            object_id=obj["id"],
                            object_type=obj["type"],
                            x=float(obj.get("x", 0)),
                            y=float(obj.get("y", 0)),
                            width=float(obj.get("width", 160)),
                            height=float(obj.get("height", 100)),
                            z_index=idx,
                            data=obj.get("data") or {},
                            updated_by=membership,
                        )
        board = (
            Whiteboard.objects.select_related("owner", "owner__employee", "team", "project")
            .get(pk=board.pk)
        )
        return Response(_serialize_board_detail(board, membership), status=status.HTTP_201_CREATED)


class WhiteboardDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        board = get_object_or_404(
            Whiteboard.objects.select_related("owner", "owner__employee", "team", "project"),
            pk=pk,
            is_archived=False,
        )
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_view_board(board, membership):
            return Response({"status": "error", "message": "You do not have access to this board."}, status=403)
        board.last_opened_at = timezone.now()
        board.save(update_fields=["last_opened_at"])
        return Response(_serialize_board_detail(board, membership))

    def patch(self, request, pk):
        board = get_object_or_404(
            Whiteboard.objects.select_related("owner", "owner__employee", "team", "project"),
            pk=pk,
            is_archived=False,
        )
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_edit_board(board, membership):
            return Response({"status": "error", "message": "Edit permission required."}, status=403)
        if "title" in request.data:
            new_title = str(request.data["title"] or "").strip()
            if len(new_title) < 2:
                return Response({"status": "error", "message": "Board title must be at least 2 characters."}, status=400)
            board.title = new_title[:180]
        if "description" in request.data:
            board.description = str(request.data["description"] or "").strip()
        if "category" in request.data:
            board.category = str(request.data["category"] or "general").strip()[:64]
        if "background" in request.data:
            bg = str(request.data["background"] or "").strip().lower()
            if bg not in ALLOWED_BACKGROUNDS:
                return Response({"status": "error", "message": "Invalid canvas background."}, status=400)
            board.background = bg
        if "thumbnail_svg" in request.data and isinstance(request.data["thumbnail_svg"], str):
            board.thumbnail_svg = request.data["thumbnail_svg"]
        if "visibility" in request.data and can_manage_board(board, membership):
            vis = request.data["visibility"]
            if vis in dict(WhiteboardVisibility.choices):
                board.visibility = vis
        if ("team" in request.data or "project" in request.data) and can_manage_board(board, membership):
            raw_team = request.data["team"] if "team" in request.data else board.team_id
            raw_project = request.data["project"] if "project" in request.data else board.project_id
            team_id, project_id, ref_err = _resolve_org_team_and_project(
                board.organization_id, raw_team, raw_project
            )
            if ref_err:
                return Response({"status": "error", "message": ref_err}, status=400)
            board.team_id = team_id
            board.project_id = project_id
        board.save()
        board = (
            Whiteboard.objects.select_related("owner", "owner__employee", "team", "project")
            .get(pk=board.pk)
        )
        return Response(_serialize_board_detail(board, membership))

    def delete(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_manage_board(board, membership):
            return Response({"status": "error", "message": "Only the board owner or admin can delete this board."}, status=403)
        board.is_archived = True
        board.save(update_fields=["is_archived", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class WhiteboardStateSyncView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_edit_board(board, membership):
            return Response({"status": "error", "message": "Edit permission required."}, status=403)
        objects_payload = request.data.get("objects")
        if not isinstance(objects_payload, list):
            return Response({"status": "error", "message": "objects must be a list."}, status=400)
        with transaction.atomic():
            WhiteboardObject.objects.filter(board=board).delete()
            bulk = []
            for idx, item in enumerate(objects_payload[:2000]):
                oid = str(item.get("id") or f"obj-{uuid.uuid4().hex[:10]}")
                if not SAFE_OBJ_ID_RE.match(oid):
                    continue
                bulk.append(
                    WhiteboardObject(
                        board=board,
                        object_id=oid,
                        object_type=str(item.get("type") or "rect")[:32],
                        x=float(item.get("x") or 0),
                        y=float(item.get("y") or 0),
                        width=float(item.get("width") or 0),
                        height=float(item.get("height") or 0),
                        rotation=float(item.get("rotation") or 0),
                        z_index=int(item.get("z_index", idx)),
                        group_id=str(item.get("groupId") or "")[:64],
                        locked=bool(item.get("locked", False)),
                        data=item.get("data") if isinstance(item.get("data"), dict) else {},
                        updated_by=membership,
                    )
                )
            WhiteboardObject.objects.bulk_create(bulk)
            board.revision += 1
            if isinstance(request.data.get("viewport"), dict):
                board.viewport = request.data["viewport"]
            if isinstance(request.data.get("thumbnail_svg"), str):
                board.thumbnail_svg = request.data["thumbnail_svg"]
            board.save(update_fields=["revision", "viewport", "thumbnail_svg", "updated_at"])
        return Response({"status": "saved", "revision": board.revision, "saved_at": board.updated_at})


class WhiteboardDuplicateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        source = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, source.organization_id)
        if not can_view_board(source, membership):
            return Response({"status": "error", "message": "Access denied."}, status=403)
        with transaction.atomic():
            copy = Whiteboard.objects.create(
                organization_id=source.organization_id,
                owner=membership,
                team=source.team,
                project=source.project,
                title=f"{source.title} (Copy)"[:180],
                description=source.description,
                visibility=source.visibility,
                category=source.category,
                background=source.background,
                viewport=source.viewport,
                thumbnail_svg=source.thumbnail_svg,
            )
            objs = [
                WhiteboardObject(
                    board=copy,
                    object_id=o.object_id,
                    object_type=o.object_type,
                    x=o.x,
                    y=o.y,
                    width=o.width,
                    height=o.height,
                    rotation=o.rotation,
                    z_index=o.z_index,
                    group_id=o.group_id,
                    locked=o.locked,
                    data=o.data,
                    updated_by=membership,
                )
                for o in source.board_objects.all()
            ]
            WhiteboardObject.objects.bulk_create(objs)
        return Response(_serialize_board_detail(copy, membership), status=status.HTTP_201_CREATED)


class WhiteboardFavoriteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_view_board(board, membership):
            return Response({"status": "error", "message": "Access denied."}, status=403)
        favs = set(board.favorite_member_ids or [])
        if membership.id in favs:
            favs.remove(membership.id)
            is_fav = False
        else:
            favs.add(membership.id)
            is_fav = True
        board.favorite_member_ids = sorted(favs)
        board.save(update_fields=["favorite_member_ids", "updated_at"])
        return Response({"is_favorite": is_fav, "favorite_member_ids": board.favorite_member_ids})


class WhiteboardCollaboratorsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_view_board(board, membership):
            return Response({"status": "error", "message": "Access denied."}, status=403)
        return Response(
            {"results": WhiteboardCollaboratorSerializer(board.collaborators.select_related("member"), many=True).data}
        )

    def post(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_manage_board(board, membership):
            return Response({"status": "error", "message": "Owner permission required to share this board."}, status=403)
        target_member_id = request.data.get("member_id")
        role = request.data.get("role", WhiteboardRole.EDITOR)
        if role not in {WhiteboardRole.EDITOR, WhiteboardRole.VIEWER}:
            return Response({"status": "error", "message": "Invalid collaborator role."}, status=400)
        target = get_object_or_404(OrganizationMembership, pk=target_member_id, organization_id=board.organization_id)
        collab, _ = WhiteboardCollaborator.objects.update_or_create(
            board=board,
            member=target,
            defaults={"role": role, "added_by": membership},
        )
        return Response(WhiteboardCollaboratorSerializer(collab).data, status=status.HTTP_201_CREATED)

    def delete(self, request, pk, collab_id):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_manage_board(board, membership):
            return Response({"status": "error", "message": "Owner permission required."}, status=403)
        collab = get_object_or_404(WhiteboardCollaborator, pk=collab_id, board=board)
        collab.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WhiteboardVersionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_view_board(board, membership):
            return Response({"status": "error", "message": "Access denied."}, status=403)
        return Response(
            {"results": WhiteboardVersionSerializer(board.versions.select_related("created_by")[:50], many=True).data}
        )

    def post(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_edit_board(board, membership):
            return Response({"status": "error", "message": "Edit permission required."}, status=403)
        last = board.versions.order_by("-version_number").first()
        next_num = (last.version_number + 1) if last else 1
        snap = WhiteboardObjectSerializer(board.board_objects.all().order_by("z_index", "id"), many=True).data
        version = WhiteboardVersion.objects.create(
            board=board,
            version_number=next_num,
            label=str(request.data.get("label") or f"Snapshot v{next_num}")[:120],
            objects_snapshot=snap,
            viewport_snapshot=board.viewport or {},
            created_by=membership,
        )
        return Response(WhiteboardVersionSerializer(version).data, status=status.HTTP_201_CREATED)


class WhiteboardVersionRestoreView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk, version_id):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_edit_board(board, membership):
            return Response({"status": "error", "message": "Edit permission required."}, status=403)
        version = get_object_or_404(WhiteboardVersion, pk=version_id, board=board)
        with transaction.atomic():
            WhiteboardObject.objects.filter(board=board).delete()
            bulk = [
                WhiteboardObject(
                    board=board,
                    object_id=item["id"],
                    object_type=item["type"],
                    x=float(item.get("x") or 0),
                    y=float(item.get("y") or 0),
                    width=float(item.get("width") or 0),
                    height=float(item.get("height") or 0),
                    rotation=float(item.get("rotation") or 0),
                    z_index=int(item.get("z_index") or idx),
                    group_id=str(item.get("groupId") or "")[:64],
                    locked=bool(item.get("locked", False)),
                    data=item.get("data") or {},
                    updated_by=membership,
                )
                for idx, item in enumerate(version.objects_snapshot or [])
            ]
            WhiteboardObject.objects.bulk_create(bulk)
            board.revision += 1
            board.save(update_fields=["revision", "updated_at"])
        return Response(_serialize_board_detail(board, membership))


class WhiteboardAssetsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_edit_board(board, membership):
            return Response({"status": "error", "message": "Edit permission required."}, status=403)
        upload = request.FILES.get("file")
        if not upload:
            return Response({"status": "error", "message": "No image file provided."}, status=400)
        if upload.content_type not in ALLOWED_ASSET_TYPES:
            return Response({"status": "error", "message": "Only PNG, JPEG, WEBP, and GIF images are allowed."}, status=400)
        if upload.size > MAX_ASSET_BYTES:
            return Response({"status": "error", "message": "Image exceeds 5 MB limit."}, status=400)
        from apps.files.storage import EPHEMERAL_UPLOAD_ERROR_MESSAGE, is_ephemeral_upload_blocked

        if is_ephemeral_upload_blocked():
            return Response(
                {
                    "status": "error",
                    "message": EPHEMERAL_UPLOAD_ERROR_MESSAGE,
                    "code": "ephemeral_storage_disabled",
                },
                status=503,
            )
        ext = ALLOWED_ASSET_TYPES[upload.content_type]
        stored_name = f"{board.id}_{uuid.uuid4().hex}{ext}"
        root = _asset_root()
        target_path = (root / stored_name).resolve()
        if not str(target_path).startswith(str(root) + os.sep):
            return Response({"status": "error", "message": "Invalid asset path."}, status=400)
        with open(target_path, "wb+") as dest:
            for chunk in upload.chunks():
                dest.write(chunk)
        asset = WhiteboardAsset.objects.create(
            board=board,
            original_filename=os.path.basename(upload.name)[:220],
            stored_filename=stored_name,
            mime_type=upload.content_type,
            size_bytes=upload.size,
            uploaded_by=membership,
        )
        return Response(
            {
                "id": asset.id,
                "url": f"/api/whiteboards/{board.id}/assets/{asset.id}/",
                "filename": asset.original_filename,
                "mime_type": asset.mime_type,
                "size_bytes": asset.size_bytes,
            },
            status=status.HTTP_201_CREATED,
        )

    def get(self, request, pk, asset_id):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_view_board(board, membership):
            return Response({"status": "error", "message": "Access denied."}, status=403)
        asset = get_object_or_404(WhiteboardAsset, pk=asset_id, board=board)
        root = _asset_root()
        target = (root / asset.stored_filename).resolve()
        if not str(target).startswith(str(root) + os.sep) or not target.exists():
            return Response({"status": "error", "message": "Asset not found."}, status=404)
        resp = FileResponse(open(target, "rb"), content_type=asset.mime_type)
        resp["X-Content-Type-Options"] = "nosniff"
        return resp


class WhiteboardExportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        board = get_object_or_404(Whiteboard, pk=pk, is_archived=False)
        membership = resolve_actor_membership(request, board.organization_id)
        if not can_view_board(board, membership):
            return Response({"status": "error", "message": "Access denied."}, status=403)
        fmt = str(request.query_params.get("format") or "svg").lower()
        objects = list(board.board_objects.all().order_by("z_index", "id"))
        safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", board.title.lower()).strip("-") or "whiteboard"

        if fmt == "svg":
            svg = _render_svg(board, objects)
            resp = HttpResponse(svg, content_type="image/svg+xml; charset=utf-8")
            resp["Content-Disposition"] = f'attachment; filename="{safe_slug}.svg"'
            return resp
        if fmt == "json":
            return Response(_serialize_board_detail(board, membership))
        if fmt == "pdf":
            from reportlab.lib.pagesizes import landscape, letter
            from reportlab.pdfgen import canvas

            buf = io.BytesIO()
            c = canvas.Canvas(buf, pagesize=landscape(letter))
            c.setFont("Helvetica-Bold", 16)
            c.drawString(40, 560, board.title)
            c.setFont("Helvetica", 10)
            c.drawString(40, 542, f"TeamFlow Whiteboard Export - {len(objects)} objects")
            c.showPage()
            c.save()
            buf.seek(0)
            resp = HttpResponse(buf.getvalue(), content_type="application/pdf")
            resp["Content-Disposition"] = f'attachment; filename="{safe_slug}.pdf"'
            return resp
        return Response({"status": "error", "message": "Unsupported export format."}, status=400)


class WhiteboardTemplatesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        db_rows = list(WhiteboardTemplate.objects.all())
        if db_rows:
            return Response({"results": WhiteboardTemplateSerializer(db_rows, many=True).data})
        return Response(
            {
                "results": [
                    {
                        "id": idx + 1,
                        "slug": t["slug"],
                        "title": t["title"],
                        "category": t["category"],
                        "description": t["description"],
                        "objects_template": t["objects"],
                        "is_system": True,
                    }
                    for idx, t in enumerate(BUILT_IN_TEMPLATES)
                ]
            }
        )
