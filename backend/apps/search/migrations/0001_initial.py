from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="SavedSearch",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=120)),
                (
                    "search_type",
                    models.CharField(
                        choices=[
                            ("all", "All"),
                            ("projects", "Projects"),
                            ("tasks", "Tasks"),
                            ("teams", "Teams"),
                            ("employees", "Employees"),
                            ("organizations", "Organizations"),
                            ("conversations", "Conversations"),
                            ("messages", "Messages"),
                            ("meetings", "Meetings & Events"),
                            ("files", "Files"),
                            ("notifications", "Notifications"),
                            ("activity", "Activity"),
                        ],
                        db_index=True,
                        default="all",
                        max_length=24,
                    ),
                ),
                ("query", models.CharField(blank=True, default="", max_length=200)),
                ("filters", models.JSONField(blank=True, default=dict)),
                ("sort_by", models.CharField(blank=True, default="relevance", max_length=40)),
                (
                    "sort_order",
                    models.CharField(
                        choices=[("asc", "Ascending"), ("desc", "Descending")],
                        default="desc",
                        max_length=4,
                    ),
                ),
                ("is_shared", models.BooleanField(db_index=True, default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True, db_index=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="saved_searches",
                        to="organizations.organization",
                    ),
                ),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="saved_searches",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_saved_searches",
                "ordering": ["-updated_at", "-id"],
            },
        ),
        migrations.CreateModel(
            name="SearchHistory",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("query", models.CharField(max_length=200)),
                (
                    "search_type",
                    models.CharField(
                        choices=[
                            ("all", "All"),
                            ("projects", "Projects"),
                            ("tasks", "Tasks"),
                            ("teams", "Teams"),
                            ("employees", "Employees"),
                            ("organizations", "Organizations"),
                            ("conversations", "Conversations"),
                            ("messages", "Messages"),
                            ("meetings", "Meetings & Events"),
                            ("files", "Files"),
                            ("notifications", "Notifications"),
                            ("activity", "Activity"),
                        ],
                        db_index=True,
                        default="all",
                        max_length=24,
                    ),
                ),
                ("searched_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="search_history",
                        to="organizations.organization",
                    ),
                ),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="search_history",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_search_history",
                "ordering": ["-searched_at", "-id"],
            },
        ),
        migrations.AddIndex(
            model_name="savedsearch",
            index=models.Index(
                fields=["organization", "organization_membership"],
                name="tf_saved_search_owner_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="savedsearch",
            index=models.Index(
                fields=["organization", "is_shared"],
                name="tf_saved_search_shared_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="savedsearch",
            index=models.Index(
                fields=["organization", "search_type"],
                name="tf_saved_search_type_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="searchhistory",
            index=models.Index(
                fields=["organization_membership", "-searched_at"],
                name="tf_search_hist_owner_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="searchhistory",
            index=models.Index(
                fields=["organization", "-searched_at"],
                name="tf_search_hist_org_idx",
            ),
        ),
    ]
