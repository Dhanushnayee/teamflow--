"""Celery background tasks for asynchronous webhook delivery and calendar synchronization."""
import json
import time
from datetime import timedelta
from urllib.request import Request, urlopen

from celery import shared_task
from django.utils import timezone

from apps.integrations.models import DeliveryStatus, IntegrationConnection, WebhookDelivery
from apps.integrations.services.token_service import (
    decrypt_secret,
    sign_webhook_payload,
    validate_safe_webhook_url,
)

MAX_ATTEMPTS = 5


@shared_task(bind=True, max_retries=0)
def deliver_webhook_task(self, delivery_id: int):
    try:
        delivery = WebhookDelivery.objects.select_related("endpoint").get(pk=delivery_id)
    except WebhookDelivery.DoesNotExist:
        return {"status": "missing"}

    endpoint = delivery.endpoint
    if not endpoint.enabled:
        delivery.status = DeliveryStatus.FAILED
        delivery.sanitized_error = "Webhook endpoint is disabled."
        delivery.save(update_fields=["status", "sanitized_error"])
        return {"status": "disabled"}

    delivery.attempt_count += 1
    delivery.last_attempt_at = timezone.now()

    try:
        url = validate_safe_webhook_url(endpoint.destination_url)
        secret = decrypt_secret(endpoint.encrypted_secret)
        body_bytes = json.dumps(
            {
                "id": delivery.delivery_id,
                "event": delivery.event_type,
                "data": delivery.payload,
            }
        ).encode("utf-8")
        signature = sign_webhook_payload(secret, int(time.time()), body_bytes)
        req = Request(
            url,
            data=body_bytes,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "X-TeamFlow-Event": delivery.event_type,
                "X-TeamFlow-Delivery": delivery.delivery_id,
                "X-TeamFlow-Signature": signature,
            },
        )
        with urlopen(req, timeout=8) as resp:
            delivery.response_status = resp.status
            delivery.status = DeliveryStatus.DELIVERED if 200 <= resp.status < 300 else DeliveryStatus.FAILED
            delivery.next_retry_at = None if delivery.status == DeliveryStatus.DELIVERED else _next_retry(delivery.attempt_count)
            delivery.sanitized_error = ""
    except Exception as exc:
        delivery.status = DeliveryStatus.FAILED
        delivery.sanitized_error = str(exc)[:300]
        delivery.next_retry_at = _next_retry(delivery.attempt_count)

    delivery.save()
    return {"status": delivery.status, "attempt": delivery.attempt_count}


def _next_retry(attempt_count: int):
    if attempt_count >= MAX_ATTEMPTS:
        return None
    delay_sec = min(3600, 30 * (2 ** max(0, attempt_count - 1)))
    return timezone.now() + timedelta(seconds=delay_sec)


@shared_task
def retry_failed_webhooks():
    due = WebhookDelivery.objects.filter(
        status=DeliveryStatus.FAILED,
        next_retry_at__lte=timezone.now(),
        attempt_count__lt=MAX_ATTEMPTS,
    ).values_list("id", flat=True)[:50]
    for del_id in due:
        deliver_webhook_task.delay(del_id)
    return {"queued": len(due)}


@shared_task
def sync_connected_calendars():
    conns = IntegrationConnection.objects.filter(
        provider="google_calendar",
        status="connected",
    ).count()
    return {"checked": conns}
