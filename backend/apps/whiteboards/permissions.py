"""Server-enforced access control for whiteboards (owner/editor/viewer + org/team/project)."""
from apps.organizations.models import MembershipStatus, OrganizationMembership
from apps.teams.models import TeamMembership
from apps.projects.models import ProjectMembership

from .models import WhiteboardCollaborator, WhiteboardRole, WhiteboardVisibility

ADMIN_ROLES = {"super_admin", "organization_owner", "organization_admin"}


def resolve_actor_membership(request, org_id=None):
    user = getattr(request, "user", None)
    if user and user.is_authenticated:
        qs = OrganizationMembership.objects.select_related("employee").filter(
            employee=user, status=MembershipStatus.ACTIVE
        )
        if org_id not in (None, ""):
            try:
                parsed_org_id = int(org_id)
            except (TypeError, ValueError):
                return None
            return qs.filter(organization_id=parsed_org_id).first()
        return qs.order_by("id").first()
    return None


def get_board_access_role(board, membership):
    """Return 'owner' | 'editor' | 'viewer' | None strictly enforcing org/team/project isolation."""
    if not board or not membership:
        return None
    if membership.status != MembershipStatus.ACTIVE:
        return None
    if membership.organization_id != board.organization_id:
        return None

    if board.owner_id == membership.id:
        return WhiteboardRole.OWNER

    if membership.role in ADMIN_ROLES:
        return WhiteboardRole.OWNER

    collab = WhiteboardCollaborator.objects.filter(board=board, member=membership).first()
    if collab:
        return collab.role

    if board.visibility == WhiteboardVisibility.ORGANIZATION:
        return WhiteboardRole.EDITOR

    if board.visibility == WhiteboardVisibility.TEAM and board.team_id:
        if TeamMembership.objects.filter(team_id=board.team_id, organization_membership=membership).exists():
            return WhiteboardRole.EDITOR

    if board.visibility == WhiteboardVisibility.PROJECT and board.project_id:
        if ProjectMembership.objects.filter(project_id=board.project_id, organization_membership=membership).exists():
            return WhiteboardRole.EDITOR

    return None


def can_view_board(board, membership):
    return get_board_access_role(board, membership) is not None


def can_edit_board(board, membership):
    return get_board_access_role(board, membership) in {WhiteboardRole.OWNER, WhiteboardRole.EDITOR}


def can_manage_board(board, membership):
    return get_board_access_role(board, membership) == WhiteboardRole.OWNER
