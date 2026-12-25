"""Safe DRF exception handler that prevents leaking stack traces or internals."""
import logging

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger("teamflow.api")


def safe_api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        return response

    view = context.get("view")
    request = context.get("request")
    logger.exception(
        "Unhandled API exception on %s %s (%s)",
        getattr(request, "method", "UNKNOWN"),
        getattr(request, "path", "UNKNOWN"),
        view.__class__.__name__ if view is not None else "unknown_view",
    )
    return Response(
        {
            "status": "error",
            "message": "An unexpected internal error occurred. Please try again later.",
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
