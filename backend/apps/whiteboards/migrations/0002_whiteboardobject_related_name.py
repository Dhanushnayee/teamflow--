"""State-only migration updating WhiteboardObject.board related_name to avoid shadowing Whiteboard.objects."""
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("whiteboards", "0001_initial"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[],
            state_operations=[
                migrations.AlterField(
                    model_name="whiteboardobject",
                    name="board",
                    field=models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="board_objects",
                        to="whiteboards.whiteboard",
                    ),
                ),
            ],
        ),
    ]
