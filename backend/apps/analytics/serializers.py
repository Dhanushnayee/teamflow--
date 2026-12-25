from rest_framework import serializers

from .models import Report, ReportFormat, ReportType


class ReportSerializer(serializers.ModelSerializer):
    generated_by_name = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = [
            "id",
            "organization",
            "generated_by",
            "generated_by_name",
            "title",
            "report_type",
            "export_format",
            "filters",
            "status",
            "row_count",
            "file_size",
            "summary_snapshot",
            "error_message",
            "download_url",
            "created_at",
        ]
        read_only_fields = fields

    def get_generated_by_name(self, obj):
        return obj.generated_by.full_name if obj.generated_by else "TeamFlow System"

    def get_download_url(self, obj):
        return f"/api/reports/{obj.id}/download/"


class GenerateReportSerializer(serializers.Serializer):
    organization = serializers.IntegerField(min_value=1)
    report_type = serializers.ChoiceField(choices=ReportType.choices)
    export_format = serializers.ChoiceField(choices=ReportFormat.choices, default=ReportFormat.CSV)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    filters = serializers.DictField(required=False, default=dict)
