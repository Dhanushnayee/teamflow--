# TeamFlow — Environment Variables Reference

> **Security Rule:** Never commit real passwords, API keys, JWT secrets, or encryption keys to Git. Copy `.env.example` or `backend/.env.example` for local use and configure production values in the Render Dashboard.

## 1. Django Core & Security
| Variable | Required in Prod | Default / Example | Purpose |
| --- | --- | --- | --- |
| `DJANGO_ENV` | Yes | `production` | Selects settings profile (`development`, `testing`, `staging`, `production`). |
| `DJANGO_DEBUG` | Yes | `False` | Must be `False` in production. |
| `DJANGO_SECRET_KEY` | Yes | *(generate 50+ chars)* | Django cryptographic signing key (share across web + worker + beat). |
| `DJANGO_ALLOWED_HOSTS` | Yes | `your-app.onrender.com` | Comma-separated host allowlist (`RENDER_EXTERNAL_HOSTNAME` is auto-added). |
| `CORS_ALLOWED_ORIGINS` | Yes | `https://your-app.onrender.com` | Explicit allowed CORS origins (no wildcards). |
| `CSRF_TRUSTED_ORIGINS` | Yes | `https://your-app.onrender.com` | Explicit trusted CSRF origins (`https://{RENDER_EXTERNAL_HOSTNAME}` auto-added). |
| `TEAMFLOW_APP_BASE_URL` | Yes | `https://your-app.onrender.com` | Base URL for email verification, reset, and notification links. |
| `TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY` | No | `False` in prod | Dev-only identity header fallback; strictly forced `False` in `production.py`. |

## 2. Database (TiDB Cloud Starter / MySQL)
| Variable | Required in Prod | Default / Example | Purpose |
| --- | --- | --- | --- |
| `DB_HOST` | Yes | `gateway01.ap-southeast-1.prod.aws.tidbcloud.com` | Cannot be empty or `localhost` in production. |
| `DB_PORT` | Yes | `4000` (`3306` local) | Port `4000` triggers mandatory verified TLS automatically. |
| `DB_NAME` | Yes | `teamflow_db` | MySQL / TiDB database name. |
| `DB_USER` | Yes | *(Render secret)* | Database username (never hardcode). |
| `DB_PASSWORD` | Yes | *(Render secret)* | Database password (never hardcode). |
| `DB_SSL_MODE` | Recommended | `VERIFY_IDENTITY` | Disabling TLS on `*.tidbcloud.com` or port `4000` is rejected. |
| `DB_SSL_CA` | Recommended | `/etc/ssl/certs/ca-certificates.crt` | CA bundle path (falls back to system bundle or `certifi`). |
| `DB_CONN_MAX_AGE` | No | `60` | Persistent connection lifetime in seconds. |
| `DB_CONNECT_TIMEOUT` | No | `10` | Connection timeout in seconds. |
| `DB_READ_TIMEOUT` | No | `30` | Read timeout in seconds. |
| `DB_WRITE_TIMEOUT` | No | `30` | Write timeout in seconds. |

## 3. Redis & Celery
| Variable | Required in Prod | Default / Example | Purpose |
| --- | --- | --- | --- |
| `REDIS_URL` | Yes | *(from `teamflow-redis`)* | Django Channels layer Redis URL (`localhost` blocked in production). |
| `REDIS_HOST` / `REDIS_PORT` | Fallback if no `REDIS_URL` | `127.0.0.1` / `6379` | Used only when `REDIS_URL` is omitted (not allowed as localhost in prod). |
| `CELERY_BROKER_URL` | Yes | *(from `teamflow-redis`)* | Celery broker URL. |
| `CELERY_RESULT_BACKEND` | Yes | *(from `teamflow-redis`)* | Celery result backend URL. |
| `CELERY_TASK_ALWAYS_EAGER` | No | `False` (`True` in free tier) | Runs Celery tasks synchronously in-process when `True`. |
| `TEAMFLOW_FREE_TIER` | Free tier only | `false` | Enables zero-cost strategy (eager Celery, no Beat, no Gmail fallback, ephemeral upload guard). |
| `CELERY_BEAT_ENABLED` | No | `true` (`false` in free tier) | Disables periodic `beat_schedule` when `false`. |
| `ALLOW_EPHEMERAL_UPLOADS` | No | `true` (`false` in free tier) | Blocks permanent disk uploads on Render Free Tier unless external S3/R2 storage is configured. |
| `RUN_DB_INIT` | No | auto | Set to `false` to skip `migrate` + `ensure_demo_accounts` in `entrypoint.sh`. |

## 4. Authentication, Demo Mode & OTP
| Variable | Required in Prod | Default / Example | Purpose |
| --- | --- | --- | --- |
| `JWT_SECRET_KEY` | Recommended | falls back to `DJANGO_SECRET_KEY` | HS256 JWT signing secret. |
| `JWT_ACCESS_TTL_MINUTES` | No | `15` | Short-lived access token lifetime. |
| `JWT_REFRESH_TTL_DAYS` | No | `7` | Refresh cookie lifetime. |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | No | `True` in prod | Require email verification for non-demo accounts. |
| `DEMO_ACCOUNT_ENABLED` | No | `true` | Enabled by default in dev and production. Set `false` to disable demo login. |
| `DEMO_MODE` | No | `true` | Enables Express preview mirror demo mode when running locally. |
| `TEST_OTP_EMAIL` | No | `dummy280805@gmail.com` | Dev/testing-only unlimited resend recipient. |
| `TEST_OTP_UNLIMITED_RESEND` | No | `False` | Always ignored in production (`TEAMFLOW_ENV=production`). |
| `OTP_EXPIRY_MINUTES` | No | `10` | OTP expiration window. |
| `OTP_LENGTH` | No | `6` | Digits per OTP code. |
| `OTP_MAX_VERIFY_ATTEMPTS` | No | `5` | Max failed attempts before OTP invalidation. |
| `OTP_RESEND_COOLDOWN_SECONDS` | No | `60` | Cooldown between resends. |
| `OTP_MAX_RESENDS_PER_HOUR` | No | `5` | Hourly resend cap for standard users. |

## 5. Email (Resend Primary + Gmail SMTP Fallback)
| Variable | Required in Prod | Default / Example | Purpose |
| --- | --- | --- | --- |
| `EMAIL_PROVIDER` | No | `resend` | Primary transactional email provider. |
| `EMAIL_FALLBACK_PROVIDER` | No | `gmail` | Fallback provider on primary failure. |
| `RESEND_API_KEY` | Yes (for Resend) | *(Render secret)* | Resend API key. |
| `RESEND_API_URL` | No | `https://api.resend.com/emails` | Resend endpoint. |
| `RESEND_WEBHOOK_SECRET` | Optional | *(Render secret)* | Webhook signature verification secret. |
| `GMAIL_EMAIL` / `EMAIL_HOST_USER` | Optional fallback | *(Render secret)* | Gmail address for SMTP fallback. |
| `GMAIL_APP_PASSWORD` / `EMAIL_HOST_PASSWORD` | Optional fallback | *(Render secret)* | Gmail App Password (not account password). |
| `EMAIL_BACKEND` | Yes in prod | `django.core.mail.backends.smtp.EmailBackend` | Django email backend. |
| `EMAIL_HOST` / `EMAIL_PORT` | Optional fallback | `smtp.gmail.com` / `587` | SMTP server and port. |
| `DEFAULT_FROM_EMAIL` | Yes | `no-reply@yourdomain.com` | Verified sender address. |

## 6. AI, Integrations, Monitoring & Frontend
| Variable | Required in Prod | Default / Example | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Optional | *(Render secret)* | Server-side Google Gemini API key (never expose to browser). |
| `GEMINI_MODEL` | No | `gemini-helium` | Model alias used by AI Assistant backend. |
| `INTEGRATION_ENCRYPTION_KEY` | Yes (if integrations used) | *(Render secret)* | Encryption key for stored OAuth tokens. |
| `SENTRY_DSN` | Optional | *(empty)* | Sentry error reporting DSN. |
| `DJANGO_LOG_LEVEL` / `DJANGO_LOG_FORMAT` | No | `INFO` / `console` | Logging verbosity and format. |
| `VITE_API_BASE_URL` | Build arg | `/api` | Same-origin API prefix baked into React build. |
| `VITE_WS_BASE_URL` | Build arg | *(empty)* | Empty uses same-origin `wss://<host>`/`ws://<host>`. |
