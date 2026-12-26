from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import Organization, OrganizationMembership
from apps.organizations.permissions import require_permission

from .models import Team, TeamActivity, TeamMemberRole, TeamMembership, TeamStatus
from .serializers import (
    TeamActivitySerializer,
    TeamLeaderAssignSerializer,
    TeamMembershipSerializer,
    TeamMembershipUpdateSerializer,
    TeamMembershipWriteSerializer,
    TeamSerializer,
)
from .services import (
    build_team_statistics,
    build_team_workload,
    record_team_activity,
)


def _format_validation_errors(errors):
    return {
        "status": "error",
        "message": "Please fix the highlighted team fields.",
        "errors": errors,
    }


def _team_queryset():
    return Team.objects.select_related(
        "organization", "leader", "leader__employee"
    ).annotate(member_count=Count("memberships", distinct=True))


class TeamOverviewView(APIView):
    """Aggregated team dashboard statistics for an organization."""

    def get(self, request):
        require_permission(request, "team.view")
        org_id = request.query_params.get("organization")
        if org_id:
            organization = get_object_or_404(Organization, pk=org_id)
        else:
            organization = Organization.objects.order_by("id").first()
        if not organization:
            return Response(
                {
                    "organization_id": None,
                    "total_teams": 0,
                    "active_teams": 0,
                    "inactive_teams": 0,
                    "archived_teams": 0,
                    "total_team_members": 0,
                    "unique_assigned_employees": 0,
                    "total_employees": 0,
                    "available_employees": 0,
                    "average_team_size": 0,
                    "departments": [],
                    "recent_activities": [],
                }
            )

        teams = list(_team_queryset().filter(organization=organization))
        total_employees = OrganizationMembership.objects.filter(
            organization=organization
        ).count()
        assigned_emp_ids = set(
            TeamMembership.objects.filter(team__organization=organization).values_list(
                "organization_membership_id", flat=True
            )
        )
        total_memberships = TeamMembership.objects.filter(
            team__organization=organization
        ).count()

        dept_map = {}
        for team in teams:
            entry = dept_map.setdefault(
                team.department, {"department": team.department, "teams": 0, "members": 0}
            )
            entry["teams"] += 1
            entry["members"] += team.member_count

        recent_activities = TeamActivitySerializer(
            TeamActivity.objects.filter(team__organization=organization)
            .select_related("team")[:10],
            many=True,
        ).data

        return Response(
            {
                "organization_id": organization.id,
                "organization_name": organization.name,
                "total_teams": len(teams),
                "active_teams": sum(1 for t in teams if t.status == TeamStatus.ACTIVE),
                "inactive_teams": sum(1 for t in teams if t.status == TeamStatus.INACTIVE),
                "archived_teams": sum(1 for t in teams if t.status == TeamStatus.ARCHIVED),
                "total_team_members": total_memberships,
                "unique_assigned_employees": len(assigned_emp_ids),
                "total_employees": total_employees,
                "available_employees": max(total_employees - len(assigned_emp_ids), 0),
                "average_team_size": (
                    round(total_memberships / len(teams), 1) if teams else 0
                ),
                "departments": sorted(dept_map.values(), key=lambda x: x["department"]),
                "recent_activities": recent_activities,
            }
        )


class TeamListCreateView(APIView):
    def get(self, request):
        require_permission(request, "team.view")
        qs = _team_queryset()

        org_id = request.query_params.get("organization")
        if org_id:
            qs = qs.filter(organization_id=org_id)

        all_departments = sorted(
            qs.values_list("department", flat=True).distinct()
        )

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(department__icontains=search)
                | Q(description__icontains=search)
            )

        department = (request.query_params.get("department") or "").strip()
        if department and department.lower() != "all":
            qs = qs.filter(department__iexact=department)

        team_status = (request.query_params.get("status") or "").strip()
        if team_status and team_status.lower() != "all":
            qs = qs.filter(status=team_status)

        sort = (request.query_params.get("sort") or "name").strip()
        allowed_sorts = {
            "name",
            "-name",
            "created_at",
            "-created_at",
            "department",
            "-department",
            "member_count",
            "-member_count",
            "status",
            "-status",
        }
        qs = qs.order_by(sort if sort in allowed_sorts else "name")

        try:
            page = max(int(request.query_params.get("page", 1)), 1)
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = min(max(int(request.query_params.get("page_size", 9)), 1), 50)
        except (TypeError, ValueError):
            page_size = 9

        total = qs.count()
        total_pages = max((total + page_size - 1) // page_size, 1)
        page = min(page, total_pages)
        start = (page - 1) * page_size
        serializer = TeamSerializer(qs[start : start + page_size], many=True)

        return Response(
            {
                "count": total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "departments": all_departments,
                "results": serializer.data,
            }
        )

    def post(self, request):
        require_permission(request, "team.create")
        serializer = TeamSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                _format_validation_errors(serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        member_ids = serializer.validated_data.pop("member_ids", [])
        with transaction.atomic():
            team = serializer.save()
            leader = team.leader
            if leader and leader.id not in member_ids:
                member_ids = [leader.id, *member_ids]

            memberships_by_id = {
                m.id: m
                for m in OrganizationMembership.objects.filter(
                    organization=team.organization, id__in=member_ids
                )
            }
            for mid in member_ids:
                org_member = memberships_by_id.get(mid)
                if not org_member:
                    continue
                role = (
                    TeamMemberRole.LEADER
                    if leader and org_member.id == leader.id
                    else TeamMemberRole.MEMBER
                )
                TeamMembership.objects.get_or_create(
                    team=team,
                    organization_membership=org_member,
                    defaults={"role": role, "joined_at": timezone.now().date()},
                )
            record_team_activity(
                team, "team_created", f"Created team '{team.name}' in {team.department}."
            )

        hydrated = _team_queryset().get(pk=team.pk)
        return Response(TeamSerializer(hydrated).data, status=status.HTTP_201_CREATED)


class TeamDetailView(APIView):
    def get_team(self, pk):
        return get_object_or_404(_team_queryset(), pk=pk)

    def get(self, request, pk):
        require_permission(request, "team.view")
        return Response(TeamSerializer(self.get_team(pk)).data)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def _update(self, request, pk, partial):
        require_permission(request, "team.update")
        team = self.get_team(pk)
        serializer = TeamSerializer(team, data=request.data, partial=partial)
        if not serializer.is_valid():
            return Response(
                _format_validation_errors(serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.validated_data.pop("member_ids", None)
        if (
            "organization" in serializer.validated_data
            and serializer.validated_data["organization"].id != team.organization_id
        ):
            return Response(
                _format_validation_errors(
                    {"organization": ["Team cannot be moved to a different organization."]}
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            updated = serializer.save()
            if updated.leader:
                tm, created = TeamMembership.objects.get_or_create(
                    team=updated,
                    organization_membership=updated.leader,
                    defaults={
                        "role": TeamMemberRole.LEADER,
                        "joined_at": timezone.now().date(),
                    },
                )
                if not created and tm.role != TeamMemberRole.LEADER:
                    tm.role = TeamMemberRole.LEADER
                    tm.save(update_fields=["role"])
            record_team_activity(
                updated, "team_updated", f"Updated team '{updated.name}' settings."
            )

        return Response(TeamSerializer(self.get_team(pk)).data)

    def delete(self, request, pk):
        require_permission(request, "team.delete")
        team = get_object_or_404(Team, pk=pk)
        team.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TeamMembershipListView(APIView):
    """List team memberships across an organization with optional team/search filters."""

    def get(self, request):
        require_permission(request, "team.view")
        qs = TeamMembership.objects.select_related(
            "organization_membership", "organization_membership__employee", "team"
        )
        org_id = request.query_params.get("organization")
        if org_id:
            if not str(org_id).isdigit():
                return Response(
                    _format_validation_errors({"organization": ["Invalid organization ID."]}),
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qs = qs.filter(team__organization_id=int(org_id))

        team_id = request.query_params.get("team")
        if team_id and str(team_id).lower() != "all":
            if not str(team_id).isdigit():
                return Response(
                    _format_validation_errors({"team": ["Invalid team ID."]}),
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qs = qs.filter(team_id=int(team_id))

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(organization_membership__employee_code__icontains=search)
                | Q(organization_membership__job_title__icontains=search)
                | Q(organization_membership__department__icontains=search)
                | Q(organization_membership__employee__first_name__icontains=search)
                | Q(organization_membership__employee__last_name__icontains=search)
                | Q(organization_membership__employee__email__icontains=search)
                | Q(team__name__icontains=search)
            )

        rows = list(qs.order_by("team__name", "id"))
        return Response(
            {
                "count": len(rows),
                "results": TeamMembershipSerializer(rows, many=True).data,
            }
        )


class TeamMemberListCreateView(APIView):
    def get(self, request, pk):
        require_permission(request, "team.view")
        team = get_object_or_404(Team, pk=pk)
        qs = team.memberships.select_related(
            "organization_membership", "organization_membership__employee", "team"
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(organization_membership__employee_code__icontains=search)
                | Q(organization_membership__job_title__icontains=search)
                | Q(organization_membership__department__icontains=search)
                | Q(organization_membership__employee__first_name__icontains=search)
                | Q(organization_membership__employee__last_name__icontains=search)
                | Q(organization_membership__employee__email__icontains=search)
            )
        return Response(
            {
                "count": qs.count(),
                "results": TeamMembershipSerializer(qs, many=True).data,
            }
        )

    def post(self, request, pk):
        require_permission(request, "team.member_manage")
        team = get_object_or_404(Team, pk=pk)
        serializer = TeamMembershipWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                _format_validation_errors(serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        org_member = serializer.validated_data["organization_membership"]
        if org_member.organization_id != team.organization_id:
            return Response(
                _format_validation_errors(
                    {
                        "organization_membership": [
                            "Only employees from this organization can join this team."
                        ]
                    }
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                membership = TeamMembership.objects.create(
                    team=team,
                    organization_membership=org_member,
                    role=serializer.validated_data.get("role", TeamMemberRole.MEMBER),
                    joined_at=serializer.validated_data.get(
                        "joined_at", timezone.now().date()
                    ),
                )
                if membership.role == TeamMemberRole.LEADER and not team.leader_id:
                    team.leader = org_member
                    team.save(update_fields=["leader", "updated_at"])
                record_team_activity(
                    team,
                    "member_added",
                    f"Added {org_member.employee_code} to {team.name}.",
                )
        except IntegrityError:
            return Response(
                _format_validation_errors(
                    {
                        "organization_membership": [
                            "This employee is already a member of this team."
                        ]
                    }
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            TeamMembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )


class TeamMemberDetailView(APIView):
    def patch(self, request, pk, member_id):
        require_permission(request, "team.member_manage")
        team = get_object_or_404(Team, pk=pk)
        membership = get_object_or_404(
            TeamMembership.objects.select_related("organization_membership", "team"),
            pk=member_id,
            team=team,
        )
        serializer = TeamMembershipUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                _format_validation_errors(serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_team = serializer.validated_data.get("target_team")
        new_role = serializer.validated_data.get("role", membership.role)

        with transaction.atomic():
            if target_team and target_team.id != team.id:
                if target_team.organization_id != team.organization_id:
                    return Response(
                        _format_validation_errors(
                            {
                                "target_team": [
                                    "Cannot transfer a member to a team in another organization."
                                ]
                            }
                        ),
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if TeamMembership.objects.filter(
                    team=target_team,
                    organization_membership=membership.organization_membership,
                ).exists():
                    return Response(
                        _format_validation_errors(
                            {
                                "target_team": [
                                    "Employee is already a member of the target team."
                                ]
                            }
                        ),
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if team.leader_id == membership.organization_membership_id:
                    team.leader = None
                    team.save(update_fields=["leader", "updated_at"])
                old_name = team.name
                membership.team = target_team
                membership.role = new_role
                membership.save()
                record_team_activity(
                    team,
                    "member_transferred",
                    f"Transferred {membership.organization_membership.employee_code} to {target_team.name}.",
                )
                record_team_activity(
                    target_team,
                    "member_added",
                    f"Transferred {membership.organization_membership.employee_code} from {old_name}.",
                )
            else:
                membership.role = new_role
                membership.save(update_fields=["role"])
                record_team_activity(
                    team,
                    "member_role_updated",
                    f"Updated role for {membership.organization_membership.employee_code} to {membership.get_role_display()}.",
                )

        return Response(TeamMembershipSerializer(membership).data)

    def delete(self, request, pk, member_id):
        require_permission(request, "team.member_manage")
        team = get_object_or_404(Team, pk=pk)
        membership = get_object_or_404(
            TeamMembership.objects.select_related("organization_membership"),
            pk=member_id,
            team=team,
        )
        emp_code = membership.organization_membership.employee_code
        with transaction.atomic():
            if team.leader_id == membership.organization_membership_id:
                team.leader = None
                team.save(update_fields=["leader", "updated_at"])
            membership.delete()
            record_team_activity(
                team, "member_removed", f"Removed {emp_code} from {team.name}."
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class TeamLeaderAssignView(APIView):
    def patch(self, request, pk):
        require_permission(request, "team.update")
        team = get_object_or_404(_team_queryset(), pk=pk)
        serializer = TeamLeaderAssignSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                _format_validation_errors(serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        leader = serializer.validated_data["leader"]
        if leader and leader.organization_id != team.organization_id:
            return Response(
                _format_validation_errors(
                    {"leader": ["Team leader must belong to the same organization."]}
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            previous_leader_id = team.leader_id
            team.leader = leader
            team.save(update_fields=["leader", "updated_at"])
            if previous_leader_id and (not leader or leader.id != previous_leader_id):
                TeamMembership.objects.filter(
                    team=team,
                    organization_membership_id=previous_leader_id,
                    role=TeamMemberRole.LEADER,
                ).update(role=TeamMemberRole.MEMBER)
            if leader:
                tm, created = TeamMembership.objects.get_or_create(
                    team=team,
                    organization_membership=leader,
                    defaults={
                        "role": TeamMemberRole.LEADER,
                        "joined_at": timezone.now().date(),
                    },
                )
                if not created:
                    tm.role = TeamMemberRole.LEADER
                    tm.save(update_fields=["role"])
                record_team_activity(
                    team,
                    "leader_changed",
                    f"Assigned {leader.employee_code} as Team Leader.",
                )
            else:
                record_team_activity(team, "leader_changed", "Cleared team leader.")

        return Response(TeamSerializer(_team_queryset().get(pk=team.pk)).data)


class TeamStatisticsView(APIView):
    def get(self, request, pk):
        require_permission(request, "team.view")
        team = get_object_or_404(Team, pk=pk)
        return Response(build_team_statistics(team))


class TeamWorkloadView(APIView):
    def get(self, request, pk):
        require_permission(request, "team.view")
        team = get_object_or_404(Team, pk=pk)
        return Response(build_team_workload(team))
