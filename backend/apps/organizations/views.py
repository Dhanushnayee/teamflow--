from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.demo_service import DEMO_ORG_SLUG, is_demo_user

from .models import Organization, OrganizationMembership
from .permissions import require_permission
from .serializers import (
    OrganizationEmployeeSerializer,
    OrganizationEmployeeWriteSerializer,
    OrganizationSerializer,
)
from .services import build_organization_statistics, record_activity

ALLOWED_EMPLOYEE_SORT_FIELDS = {
    "employee_id": "employee_code",
    "-employee_id": "-employee_code",
    "employee_code": "employee_code",
    "-employee_code": "-employee_code",
    "full_name": "employee__first_name",
    "-full_name": "-employee__first_name",
    "department": "department",
    "-department": "-department",
    "role": "role",
    "-role": "-role",
    "joined_at": "joined_at",
    "-joined_at": "-joined_at",
    "status": "status",
    "-status": "-status",
}


class EmployeePagination(PageNumberPagination):
    page_size = 8
    page_size_query_param = "page_size"
    max_page_size = 50


class OrganizationListCreateView(APIView):
    def get(self, request):
        require_permission(request, "organization.view")
        queryset = Organization.objects.all()
        if is_demo_user(request.user):
            queryset = queryset.filter(slug=DEMO_ORG_SLUG)
        search = (request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(industry__icontains=search)
                | Q(email__icontains=search)
            )
        serializer = OrganizationSerializer(queryset, many=True)
        return Response({"results": serializer.data, "count": queryset.count()})

    def post(self, request):
        require_permission(request, "organization.create")
        if is_demo_user(request.user):
            raise PermissionDenied("Demo accounts cannot create new organizations.")
        serializer = OrganizationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        organization = serializer.save()
        record_activity(
            organization,
            "organization_created",
            f"Organization '{organization.name}' was created.",
        )
        return Response(
            OrganizationSerializer(organization).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizationDetailView(APIView):
    def get_object(self, request, pk):
        org = get_object_or_404(Organization, pk=pk)
        if is_demo_user(request.user) and org.slug != DEMO_ORG_SLUG:
            raise PermissionDenied("Demo accounts can only access the isolated Demo Workspace.")
        return org

    def get(self, request, pk):
        require_permission(request, "organization.view")
        organization = self.get_object(request, pk)
        return Response(OrganizationSerializer(organization).data)

    def put(self, request, pk):
        require_permission(request, "organization.update")
        if is_demo_user(request.user):
            raise PermissionDenied("Demo accounts cannot modify organization-wide details.")
        organization = self.get_object(request, pk)
        serializer = OrganizationSerializer(organization, data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_activity(
            updated,
            "organization_updated",
            f"Organization '{updated.name}' details were updated.",
        )
        return Response(OrganizationSerializer(updated).data)

    def patch(self, request, pk):
        require_permission(request, "organization.update")
        if is_demo_user(request.user):
            raise PermissionDenied("Demo accounts cannot modify organization-wide settings.")
        organization = self.get_object(request, pk)
        serializer = OrganizationSerializer(
            organization,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_activity(
            updated,
            "organization_updated",
            f"Organization '{updated.name}' settings were updated.",
        )
        return Response(OrganizationSerializer(updated).data)

    def delete(self, request, pk):
        require_permission(request, "organization.delete")
        if is_demo_user(request.user):
            raise PermissionDenied("Demo accounts cannot delete organizations.")
        organization = self.get_object(request, pk)
        organization.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizationEmployeeListCreateView(APIView):
    def get(self, request, pk):
        require_permission(request, "employee.view")
        organization = get_object_or_404(Organization, pk=pk)
        queryset = OrganizationMembership.objects.select_related("employee").filter(
            organization=organization
        )

        search = (request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(
                Q(employee_code__icontains=search)
                | Q(employee__first_name__icontains=search)
                | Q(employee__last_name__icontains=search)
                | Q(employee__email__icontains=search)
                | Q(job_title__icontains=search)
            )

        department = (request.query_params.get("department") or "").strip()
        if department and department != "all":
            queryset = queryset.filter(department__iexact=department)

        role = (request.query_params.get("role") or "").strip()
        if role and role != "all":
            queryset = queryset.filter(role=role)

        sort_param = (request.query_params.get("sort") or "-joined_at").strip()
        order_field = ALLOWED_EMPLOYEE_SORT_FIELDS.get(sort_param, "-joined_at")
        queryset = queryset.order_by(order_field, "employee_code")

        paginator = EmployeePagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = OrganizationEmployeeSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request, pk):
        require_permission(request, "employee.create")
        organization = get_object_or_404(Organization, pk=pk)
        serializer = OrganizationEmployeeWriteSerializer(
            data=request.data,
            context={"organization": organization},
        )
        serializer.is_valid(raise_exception=True)
        membership = serializer.save()
        full_name = membership.employee.get_full_name().strip() or membership.employee.email
        record_activity(
            organization,
            "employee_added",
            f"{full_name} ({membership.employee_code}) joined {membership.department}.",
        )
        return Response(
            OrganizationEmployeeSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizationEmployeeDetailView(APIView):
    def get_membership(self, pk, employee_id):
        organization = get_object_or_404(Organization, pk=pk)
        queryset = OrganizationMembership.objects.select_related("employee").filter(
            organization=organization
        )
        if str(employee_id).isdigit():
            return get_object_or_404(queryset, pk=int(employee_id))
        return get_object_or_404(queryset, employee_code__iexact=employee_id)

    def get(self, request, pk, employee_id):
        require_permission(request, "employee.view")
        membership = self.get_membership(pk, employee_id)
        return Response(OrganizationEmployeeSerializer(membership).data)

    def patch(self, request, pk, employee_id):
        require_permission(request, "employee.update")
        membership = self.get_membership(pk, employee_id)
        serializer = OrganizationEmployeeWriteSerializer(
            membership,
            data=request.data,
            partial=True,
            context={"organization": membership.organization},
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        full_name = updated.employee.get_full_name().strip() or updated.employee.email
        record_activity(
            updated.organization,
            "employee_updated",
            f"Updated profile for {full_name} ({updated.employee_code}).",
        )
        return Response(OrganizationEmployeeSerializer(updated).data)

    def delete(self, request, pk, employee_id):
        require_permission(request, "employee.delete")
        membership = self.get_membership(pk, employee_id)
        org = membership.organization
        full_name = membership.employee.get_full_name().strip() or membership.employee.email
        code = membership.employee_code
        membership.delete()
        record_activity(
            org,
            "employee_removed",
            f"Removed {full_name} ({code}) from organization.",
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizationStatisticsView(APIView):
    def get(self, request, pk):
        require_permission(request, "statistics.view")
        organization = get_object_or_404(Organization, pk=pk)
        return Response(build_organization_statistics(organization))
