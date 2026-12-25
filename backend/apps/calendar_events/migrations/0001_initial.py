import django.db.models.deletion
from django.db import migrations, models

import apps.calendar_events.models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
        ("teams", "0001_initial"),
        ("projects", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="EventRecurrenceRule",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "frequency",
                    models.CharField(
                        choices=[
                            ("NONE", "Does not repeat"),
                            ("DAILY", "Daily"),
                            ("WEEKLY", "Weekly"),
                            ("MONTHLY", "Monthly"),
                            ("YEARLY", "Yearly"),
                            ("CUSTOM", "Custom"),
                        ],
                        default="NONE",
                        max_length=16,
                    ),
                ),
                ("interval", models.PositiveIntegerField(default=1)),
                ("weekdays", models.JSONField(blank=True, default=list)),
                ("end_date", models.DateField(blank=True, null=True)),
                ("occurrence_limit", models.PositiveIntegerField(blank=True, null=True)),
                ("excluded_dates", models.JSONField(blank=True, default=list)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={"db_table": "teamflow_event_recurrence_rules"},
        ),
        migrations.CreateModel(
            name="CalendarEvent",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200)),
                ("description", models.TextField(blank=True, default="")),
                ("agenda", models.TextField(blank=True, default="")),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("MEETING", "Meeting"),
                            ("DEADLINE", "Deadline"),
                            ("MILESTONE", "Milestone"),
                            ("PERSONAL", "Personal"),
                            ("TEAM_EVENT", "Team Event"),
                            ("COMPANY_EVENT", "Company Event"),
                            ("HOLIDAY", "Holiday"),
                            ("OTHER", "Other"),
                        ],
                        db_index=True,
                        default="PERSONAL",
                        max_length=24,
                    ),
                ),
                ("start_datetime", models.DateTimeField(db_index=True)),
                ("end_datetime", models.DateTimeField(db_index=True)),
                ("all_day", models.BooleanField(default=False)),
                ("timezone", models.CharField(default="UTC", max_length=64)),
                ("location", models.CharField(blank=True, default="", max_length=255)),
                (
                    "meeting_link",
                    models.URLField(
                        blank=True,
                        default="",
                        max_length=500,
                        validators=[apps.calendar_events.models.validate_safe_meeting_url],
                    ),
                ),
                (
                    "visibility",
                    models.CharField(
                        choices=[
                            ("PERSONAL", "Personal"),
                            ("TEAM", "Team"),
                            ("PROJECT", "Project"),
                            ("ORGANIZATION", "Organization"),
                        ],
                        db_index=True,
                        default="PERSONAL",
                        max_length=20,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("SCHEDULED", "Scheduled"),
                            ("IN_PROGRESS", "In Progress"),
                            ("COMPLETED", "Completed"),
                            ("CANCELLED", "Cancelled"),
                        ],
                        db_index=True,
                        default="SCHEDULED",
                        max_length=20,
                    ),
                ),
                ("original_occurrence_date", models.DateField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="created_calendar_events",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="calendar_events",
                        to="organizations.organization",
                    ),
                ),
                (
                    "recurrence_rule",
                    models.OneToOneField(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="event",
                        to="calendar_events.eventrecurrencerule",
                    ),
                ),
                (
                    "related_project",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="calendar_events",
                        to="projects.project",
                    ),
                ),
                (
                    "related_team",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="calendar_events",
                        to="teams.team",
                    ),
                ),
                (
                    "series_parent",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="exceptions",
                        to="calendar_events.calendarevent",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_calendar_events",
                "ordering": ["start_datetime", "id"],
            },
        ),
        migrations.CreateModel(
            name="EventParticipant",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "invitation_status",
                    models.CharField(
                        choices=[
                            ("PENDING", "Pending"),
                            ("ACCEPTED", "Accepted"),
                            ("DECLINED", "Declined"),
                            ("TENTATIVE", "Tentative"),
                        ],
                        db_index=True,
                        default="PENDING",
                        max_length=16,
                    ),
                ),
                ("response_at", models.DateTimeField(blank=True, null=True)),
                ("is_organizer", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "event",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="participants",
                        to="calendar_events.calendarevent",
                    ),
                ),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="event_participations",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_event_participants",
                "ordering": ["-is_organizer", "created_at", "id"],
            },
        ),
        migrations.CreateModel(
            name="EventReminder",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "reminder_type",
                    models.CharField(
                        choices=[
                            ("AT_TIME", "At event time"),
                            ("5_MIN", "5 minutes before"),
                            ("15_MIN", "15 minutes before"),
                            ("30_MIN", "30 minutes before"),
                            ("1_HOUR", "1 hour before"),
                            ("1_DAY", "1 day before"),
                            ("CUSTOM", "Custom"),
                        ],
                        default="15_MIN",
                        max_length=16,
                    ),
                ),
                ("remind_at", models.DateTimeField(db_index=True)),
                ("is_sent", models.BooleanField(db_index=True, default=False)),
                ("sent_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "event",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="reminders",
                        to="calendar_events.calendarevent",
                    ),
                ),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="event_reminders",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_event_reminders",
                "ordering": ["remind_at", "id"],
            },
        ),
        migrations.AddIndex(
            model_name="calendarevent",
            index=models.Index(
                fields=["organization", "start_datetime", "end_datetime"],
                name="tf_cal_org_range_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="calendarevent",
            index=models.Index(
                fields=["organization", "event_type", "status"],
                name="tf_cal_org_type_st_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="calendarevent",
            index=models.Index(fields=["related_team", "start_datetime"], name="tf_cal_team_idx"),
        ),
        migrations.AddIndex(
            model_name="calendarevent",
            index=models.Index(fields=["related_project", "start_datetime"], name="tf_cal_proj_idx"),
        ),
        migrations.AddIndex(
            model_name="calendarevent",
            index=models.Index(fields=["visibility"], name="tf_cal_vis_idx"),
        ),
        migrations.AddConstraint(
            model_name="eventparticipant",
            constraint=models.UniqueConstraint(
                fields=("event", "organization_membership"),
                name="tf_unique_event_participant",
            ),
        ),
        migrations.AddIndex(
            model_name="eventparticipant",
            index=models.Index(
                fields=["organization_membership", "invitation_status"],
                name="tf_evpart_mem_st_idx",
            ),
        ),
        migrations.AddConstraint(
            model_name="eventreminder",
            constraint=models.UniqueConstraint(
                fields=("event", "organization_membership", "remind_at"),
                name="tf_unique_event_member_reminder",
            ),
        ),
        migrations.AddIndex(
            model_name="eventreminder",
            index=models.Index(fields=["is_sent", "remind_at"], name="tf_evrem_due_idx"),
        ),
    ]
