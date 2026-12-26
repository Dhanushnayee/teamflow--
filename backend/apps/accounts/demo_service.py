"""Idempotent, isolated MySQL demo workspace provisioning for TeamFlow.

Creates or verifies:
- One isolated demo organization (`teamflow-demo-workspace`)
- Three separate demo accounts (`admin`, `manager`, `employee`) with unusable passwords
- Sample teams, projects, milestones, tasks, chat channels/messages, and calendar events

Never creates duplicate records on repeated runs and never modifies or deletes real user data.
"""
from datetime import date, timedelta
import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from apps.calendar_events.models import (
    CalendarEvent,
    EventParticipant,
    EventStatus,
    EventType,
    EventVisibility,
    InvitationStatus,
)
from apps.chat.models import (
    Conversation,
    ConversationParticipant,
    ConversationType,
    Message,
    MessageType,
    ParticipantRole,
)
from apps.organizations.models import (
    MembershipStatus,
    Organization,
    OrganizationActivity,
    OrganizationMembership,
    OrganizationRole,
    OrganizationStatus,
)
from apps.projects.models import (
    Milestone,
    MilestoneStatus,
    Project,
    ProjectMemberRole,
    ProjectMembership,
    ProjectPriority,
    ProjectStatus,
)
from apps.tasks.models import Task, TaskPriority, TaskStatus
from apps.teams.models import Team, TeamMemberRole, TeamMembership, TeamStatus

from .models import UserSecurityProfile
from .permissions import ROLE_LABELS

logger = logging.getLogger(__name__)

DEMO_ORG_SLUG = "teamflow-demo-workspace"
DEMO_ORG_NAME = "TeamFlow Demo Workspace"

DEMO_ACCOUNT_SPECS = [
    {
        "key": "admin",
        "label": "Demo Admin",
        "username": "demo.admin",
        "email": "demo.admin@teamflow.demo",
        "first_name": "Alex",
        "last_name": "Rivera",
        "full_name": "Alex Rivera",
        "employee_id": "DEMO-1001",
        "role": OrganizationRole.ADMIN,
        "job_title": "Head of Operations",
        "department": "Leadership",
        "dashboard_path": "/",
    },
    {
        "key": "manager",
        "label": "Demo Manager",
        "username": "demo.manager",
        "email": "demo.manager@teamflow.demo",
        "first_name": "Rohan",
        "last_name": "Kulkarni",
        "full_name": "Rohan Kulkarni",
        "employee_id": "DEMO-1002",
        "role": OrganizationRole.PROJECT_MANAGER,
        "job_title": "Technical Project Manager",
        "department": "Product",
        "dashboard_path": "/",
    },
    {
        "key": "employee",
        "label": "Demo Employee",
        "username": "demo.employee",
        "email": "demo.employee@teamflow.demo",
        "first_name": "David",
        "last_name": "Patel",
        "full_name": "David Patel",
        "employee_id": "DEMO-1003",
        "role": OrganizationRole.EMPLOYEE,
        "job_title": "Software Engineer",
        "department": "Engineering",
        "dashboard_path": "/workspace",
    },
]

DEMO_SPEC_BY_KEY = {spec["key"]: spec for spec in DEMO_ACCOUNT_SPECS}


def is_demo_account_enabled() -> bool:
    """Returns True unless explicitly disabled via DEMO_ACCOUNT_ENABLED or DEMO_MODE."""
    if hasattr(settings, "DEMO_ACCOUNT_ENABLED"):
        return bool(settings.DEMO_ACCOUNT_ENABLED)
    return bool(getattr(settings, "DEMO_MODE", True))


def get_demo_account_catalog() -> list[dict]:
    """Public, secret-free descriptors for the Login page Explore Demo section."""
    if not is_demo_account_enabled():
        return []
    return [
        {
            "key": spec["key"],
            "label": spec["label"],
            "email": spec["email"],
            "username": spec["username"],
            "full_name": spec["full_name"],
            "role": spec["role"],
            "role_label": ROLE_LABELS.get(spec["role"], spec["role"]),
            "job_title": spec["job_title"],
            "dashboard_path": spec["dashboard_path"],
        }
        for spec in DEMO_ACCOUNT_SPECS
    ]


def is_demo_user(user) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    profile = getattr(user, "security_profile", None)
    if profile is not None:
        return bool(profile.is_demo)
    return UserSecurityProfile.objects.filter(user_id=user.pk, is_demo=True).exists()


@transaction.atomic
def ensure_demo_workspace(*, seed_sample_data: bool = True) -> dict:
    """Idempotently create or verify the isolated Demo Organization, users, and sample records.

    Safe to run on every deployment, container boot, or backend restart.
    """
    User = get_user_model()
    summary = {
        "organization_created": False,
        "users_created": 0,
        "memberships_created": 0,
        "teams_created": 0,
        "projects_created": 0,
        "tasks_created": 0,
        "conversations_created": 0,
        "messages_created": 0,
        "events_created": 0,
    }

    demo_org, org_created = Organization.objects.get_or_create(
        slug=DEMO_ORG_SLUG,
        defaults={
            "name": DEMO_ORG_NAME,
            "description": (
                "Isolated sandbox workspace for exploring TeamFlow across Admin, Manager, "
                "and Employee roles with sample collaboration data."
            ),
            "industry": "Software & SaaS",
            "company_size": "11-50",
            "location": "Remote",
            "email": "demo@teamflow.demo",
            "timezone": "UTC",
            "date_format": "YYYY-MM-DD",
            "default_language": "en",
            "status": OrganizationStatus.ACTIVE,
        },
    )
    summary["organization_created"] = org_created
    if org_created:
        OrganizationActivity.objects.create(
            organization=demo_org,
            action="organization_created",
            description="Isolated TeamFlow Demo Workspace initialized.",
            actor_name="System",
        )

    memberships = {}
    users = {}

    for spec in DEMO_ACCOUNT_SPECS:
        user = User.objects.filter(email__iexact=spec["email"]).first()
        if user is None:
            user = User.objects.filter(username__iexact=spec["username"]).first()
        if user is None:
            user = User(
                username=spec["username"],
                email=spec["email"],
                first_name=spec["first_name"],
                last_name=spec["last_name"],
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )
            # Demo accounts never authenticate with a password; demo login uses /api/auth/demo-login/.
            user.set_unusable_password()
            user.save()
            summary["users_created"] += 1
        else:
            # Verify safety invariants only on accounts explicitly flagged as demo or matching exact demo email.
            profile = getattr(user, "security_profile", None)
            if profile is None or profile.is_demo:
                updated_fields = []
                if not user.is_active:
                    user.is_active = True
                    updated_fields.append("is_active")
                if user.is_superuser:
                    user.is_superuser = False
                    updated_fields.append("is_superuser")
                if user.is_staff:
                    user.is_staff = False
                    updated_fields.append("is_staff")
                if user.has_usable_password():
                    user.set_unusable_password()
                    updated_fields.append("password")
                if updated_fields:
                    user.save(update_fields=updated_fields)

        profile, _ = UserSecurityProfile.objects.get_or_create(
            user=user,
            defaults={
                "is_email_verified": True,
                "email_verified_at": timezone.now(),
                "is_demo": True,
                "demo_key": spec["key"],
            },
        )
        profile_updates = []
        if not profile.is_demo:
            profile.is_demo = True
            profile_updates.append("is_demo")
        if profile.demo_key != spec["key"]:
            profile.demo_key = spec["key"]
            profile_updates.append("demo_key")
        if not profile.is_email_verified:
            profile.is_email_verified = True
            profile.email_verified_at = timezone.now()
            profile_updates.extend(["is_email_verified", "email_verified_at"])
        if profile_updates:
            profile.save(update_fields=profile_updates + ["updated_at"])

        membership, mem_created = OrganizationMembership.objects.get_or_create(
            organization=demo_org,
            employee=user,
            defaults={
                "employee_code": spec["employee_id"],
                "role": spec["role"],
                "department": spec["department"],
                "job_title": spec["job_title"],
                "status": MembershipStatus.ACTIVE,
            },
        )
        if not mem_created and membership.role != spec["role"]:
            membership.role = spec["role"]
            membership.status = MembershipStatus.ACTIVE
            membership.save(update_fields=["role", "status", "updated_at"])
        if mem_created:
            summary["memberships_created"] += 1

        users[spec["key"]] = user
        memberships[spec["key"]] = membership

    if not seed_sample_data:
        return summary

    admin_m = memberships["admin"]
    manager_m = memberships["manager"]
    employee_m = memberships["employee"]

    # --- Sample Teams ---
    eng_team, created = Team.objects.get_or_create(
        organization=demo_org,
        slug="demo-platform-engineering",
        defaults={
            "name": "Platform Engineering",
            "description": "Core platform services, UI reliability, and API performance.",
            "department": "Engineering",
            "leader": manager_m,
            "status": TeamStatus.ACTIVE,
        },
    )
    if created:
        summary["teams_created"] += 1

    prod_team, created = Team.objects.get_or_create(
        organization=demo_org,
        slug="demo-product-delivery",
        defaults={
            "name": "Product Delivery",
            "description": "Cross-functional roadmap planning, sprints, and release coordination.",
            "department": "Product",
            "leader": manager_m,
            "status": TeamStatus.ACTIVE,
        },
    )
    if created:
        summary["teams_created"] += 1

    for team, member, role in [
        (eng_team, admin_m, TeamMemberRole.MEMBER),
        (eng_team, manager_m, TeamMemberRole.LEADER),
        (eng_team, employee_m, TeamMemberRole.SENIOR_MEMBER),
        (prod_team, admin_m, TeamMemberRole.MEMBER),
        (prod_team, manager_m, TeamMemberRole.LEADER),
    ]:
        TeamMembership.objects.get_or_create(
            team=team,
            organization_membership=member,
            defaults={"role": role},
        )

    # --- Sample Projects ---
    today = date.today()
    core_project = Project.objects.filter(
        organization=demo_org, project_key__iexact="DEMO-CORE"
    ).first()
    if core_project is None:
        core_project = Project.objects.create(
            organization=demo_org,
            team=eng_team,
            name="Workspace Modernization",
            project_key="DEMO-CORE",
            description="Sample initiative upgrading navigation, analytics views, and task workflows.",
            manager=manager_m,
            start_date=today - timedelta(days=14),
            end_date=today + timedelta(days=30),
            priority=ProjectPriority.HIGH,
            status=ProjectStatus.ACTIVE,
        )
        summary["projects_created"] += 1

    portal_project = Project.objects.filter(
        organization=demo_org, project_key__iexact="DEMO-PORTAL"
    ).first()
    if portal_project is None:
        portal_project = Project.objects.create(
            organization=demo_org,
            team=prod_team,
            name="Customer Portal Refresh",
            project_key="DEMO-PORTAL",
            description="Design and rollout of streamlined onboarding and self-service guides.",
            manager=manager_m,
            start_date=today - timedelta(days=7),
            end_date=today + timedelta(days=45),
            priority=ProjectPriority.MEDIUM,
            status=ProjectStatus.ACTIVE,
        )
        summary["projects_created"] += 1

    for project, member, role in [
        (core_project, admin_m, ProjectMemberRole.VIEWER),
        (core_project, manager_m, ProjectMemberRole.MANAGER),
        (core_project, employee_m, ProjectMemberRole.CONTRIBUTOR),
        (portal_project, admin_m, ProjectMemberRole.VIEWER),
        (portal_project, manager_m, ProjectMemberRole.MANAGER),
        (portal_project, employee_m, ProjectMemberRole.CONTRIBUTOR),
    ]:
        ProjectMembership.objects.get_or_create(
            project=project,
            organization_membership=member,
            defaults={"role": role},
        )

    Milestone.objects.get_or_create(
        project=core_project,
        title="Beta Readiness Review",
        defaults={
            "description": "Validate role-based navigation and core collaboration flows.",
            "due_date": today + timedelta(days=10),
            "status": MilestoneStatus.IN_PROGRESS,
        },
    )

    # --- Sample Tasks ---
    task_specs = [
        (
            "DEMO-101",
            core_project,
            eng_team,
            "Audit role-based sidebar links",
            "Verify Admin, Manager, and Employee navigation visibility.",
            employee_m,
            TaskPriority.HIGH,
            TaskStatus.IN_PROGRESS,
            1,
            today + timedelta(days=3),
        ),
        (
            "DEMO-102",
            core_project,
            eng_team,
            "Finalize sprint metrics dashboard",
            "Confirm completion trends and workload breakdown widgets.",
            manager_m,
            TaskPriority.MEDIUM,
            TaskStatus.IN_REVIEW,
            2,
            today + timedelta(days=5),
        ),
        (
            "DEMO-103",
            core_project,
            eng_team,
            "Review Q1 security checklist",
            "Confirm isolated sandbox policies and token rotation checks.",
            admin_m,
            TaskPriority.HIGH,
            TaskStatus.TODO,
            3,
            today + timedelta(days=7),
        ),
        (
            "DEMO-104",
            core_project,
            eng_team,
            "Document API onboarding notes",
            "Summarize auth endpoints and sample workspace setup.",
            employee_m,
            TaskPriority.LOW,
            TaskStatus.DONE,
            4,
            today - timedelta(days=2),
        ),
        (
            "DEMO-201",
            portal_project,
            prod_team,
            "Draft onboarding walkthrough copy",
            "Prepare clear welcome tips for first-time portal users.",
            employee_m,
            TaskPriority.MEDIUM,
            TaskStatus.TODO,
            1,
            today + timedelta(days=9),
        ),
        (
            "DEMO-202",
            portal_project,
            prod_team,
            "Coordinate stakeholder demo",
            "Schedule walkthrough covering milestones and upcoming delivery.",
            manager_m,
            TaskPriority.HIGH,
            TaskStatus.IN_PROGRESS,
            2,
            today + timedelta(days=4),
        ),
    ]
    for (
        task_key,
        project,
        team,
        title,
        description,
        assignee,
        priority,
        task_status,
        position,
        due_date,
    ) in task_specs:
        if not Task.objects.filter(organization=demo_org, task_key__iexact=task_key).exists():
            Task.objects.create(
                organization=demo_org,
                project=project,
                team=team,
                title=title,
                task_key=task_key,
                description=description,
                assignee=assignee,
                created_by=manager_m,
                priority=priority,
                status=task_status,
                position=position,
                start_date=today - timedelta(days=3),
                due_date=due_date,
                estimated_hours=6,
            )
            summary["tasks_created"] += 1

    # --- Sample Chat Channels & Messages ---
    proj_channel = Conversation.objects.filter(
        organization=demo_org,
        conversation_type=ConversationType.PROJECT_CHANNEL,
        related_project=core_project,
        name="#workspace-modernization",
    ).first()
    if proj_channel is None:
        proj_channel = Conversation.objects.create(
            organization=demo_org,
            conversation_type=ConversationType.PROJECT_CHANNEL,
            name="#workspace-modernization",
            description="Sample channel for Workspace Modernization coordination.",
            created_by=manager_m,
            related_project=core_project,
            is_active=True,
        )
        summary["conversations_created"] += 1

    team_channel = Conversation.objects.filter(
        organization=demo_org,
        conversation_type=ConversationType.TEAM_CHANNEL,
        related_team=eng_team,
        name="#platform-engineering",
    ).first()
    if team_channel is None:
        team_channel = Conversation.objects.create(
            organization=demo_org,
            conversation_type=ConversationType.TEAM_CHANNEL,
            name="#platform-engineering",
            description="Engineering updates and sprint standups (Demo).",
            created_by=manager_m,
            related_team=eng_team,
            is_active=True,
        )
        summary["conversations_created"] += 1

    for conv in (proj_channel, team_channel):
        for member, p_role in [
            (admin_m, ParticipantRole.ADMIN),
            (manager_m, ParticipantRole.ADMIN),
            (employee_m, ParticipantRole.MEMBER),
        ]:
            if not ConversationParticipant.objects.filter(
                conversation=conv, organization_membership=member, is_active=True
            ).exists():
                ConversationParticipant.objects.create(
                    conversation=conv,
                    organization_membership=member,
                    role=p_role,
                    is_active=True,
                )

    if not Message.objects.filter(conversation=proj_channel).exists():
        Message.objects.create(
            conversation=proj_channel,
            sender=manager_m,
            message_type=MessageType.TEXT,
            content="Welcome to the Demo Workspace! Track tasks, timelines, and sprint progress here.",
        )
        Message.objects.create(
            conversation=proj_channel,
            sender=employee_m,
            message_type=MessageType.TEXT,
            content="Updated DEMO-101 after checking sidebar visibility across roles.",
        )
        summary["messages_created"] += 2

    if not Message.objects.filter(conversation=team_channel).exists():
        Message.objects.create(
            conversation=team_channel,
            sender=admin_m,
            message_type=MessageType.TEXT,
            content="Reminder: This sandbox workspace is isolated from real organization accounts.",
        )
        summary["messages_created"] += 1

    # --- Sample Calendar Events ---
    base_now = timezone.now().replace(minute=0, second=0, microsecond=0)
    event_specs = [
        (
            "Demo Sprint Planning",
            "Review active stories and assign priorities for the upcoming cycle.",
            EventType.MEETING,
            EventVisibility.TEAM,
            base_now + timedelta(days=1, hours=2),
            base_now + timedelta(days=1, hours=3),
            core_project,
            eng_team,
            manager_m,
        ),
        (
            "Portal Design Walkthrough",
            "Share progress on Customer Portal Refresh milestones.",
            EventType.MEETING,
            EventVisibility.PROJECT,
            base_now + timedelta(days=3, hours=1),
            base_now + timedelta(days=3, hours=2),
            portal_project,
            prod_team,
            manager_m,
        ),
        (
            "Workspace Release Check-in",
            "Cross-team readiness review before publishing milestone updates.",
            EventType.TEAM_EVENT,
            EventVisibility.ORGANIZATION,
            base_now + timedelta(days=5, hours=3),
            base_now + timedelta(days=5, hours=4),
            core_project,
            eng_team,
            admin_m,
        ),
    ]
    for (
        title,
        description,
        ev_type,
        visibility,
        start_dt,
        end_dt,
        project,
        team,
        creator,
    ) in event_specs:
        event = CalendarEvent.objects.filter(organization=demo_org, title=title).first()
        if event is None:
            event = CalendarEvent.objects.create(
                organization=demo_org,
                title=title,
                description=description,
                event_type=ev_type,
                visibility=visibility,
                status=EventStatus.SCHEDULED,
                start_datetime=start_dt,
                end_datetime=end_dt,
                timezone="UTC",
                location="Virtual Room (Demo)",
                created_by=creator,
                related_project=project,
                related_team=team,
            )
            summary["events_created"] += 1
        for member in (admin_m, manager_m, employee_m):
            EventParticipant.objects.get_or_create(
                event=event,
                organization_membership=member,
                defaults={
                    "invitation_status": InvitationStatus.ACCEPTED,
                    "is_organizer": member.pk == creator.pk,
                },
            )

    return summary


def get_or_provision_demo_user(role_key: str):
    """Return the requested demo User, provisioning the isolated workspace idempotently if needed."""
    normalized = str(role_key or "").strip().lower()
    spec = DEMO_SPEC_BY_KEY.get(normalized)
    if spec is None:
        return None

    User = get_user_model()
    user = (
        User.objects.select_related("security_profile")
        .filter(email__iexact=spec["email"], security_profile__is_demo=True)
        .first()
    )
    if user is None:
        ensure_demo_workspace(seed_sample_data=True)
        user = (
            User.objects.select_related("security_profile")
            .filter(email__iexact=spec["email"], security_profile__is_demo=True)
            .first()
        )
    else:
        # Guarantee isolated org membership exists even if tables were partially initialized
        has_demo_membership = OrganizationMembership.objects.filter(
            organization__slug=DEMO_ORG_SLUG,
            employee=user,
            status=MembershipStatus.ACTIVE,
        ).exists()
        if not has_demo_membership:
            ensure_demo_workspace(seed_sample_data=True)
    return user
