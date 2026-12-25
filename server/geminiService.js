import { GoogleGenAI } from '@google/genai';

export class AiServiceError extends Error {
  constructor(message, status = 502, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
    this.code = code;
  }
}

export function getAiConfig() {
  const enabled = String(process.env.AI_ASSISTANT_ENABLED ?? 'true').toLowerCase() !== 'false';
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const model = String(process.env.GEMINI_MODEL || 'gemini-helium').trim() || 'gemini-helium';
  const maxRequestsPerUser = Math.max(1, Number(process.env.AI_MAX_REQUESTS_PER_USER || 30));
  const timeoutMs = Math.max(5000, Number(process.env.AI_REQUEST_TIMEOUT || 60) * 1000);
  const maxInputChars = Math.max(1000, Number(process.env.AI_MAX_INPUT_CHARS || 12000));
  const maxOutputTokens = Math.max(256, Number(process.env.AI_MAX_OUTPUT_TOKENS || 2048));
  return {
    enabled,
    apiKey,
    hasApiKey: Boolean(apiKey),
    model,
    maxRequestsPerUser,
    timeoutMs,
    maxInputChars,
    maxOutputTokens,
  };
}

export function estimateCostUsd(inputTokens, outputTokens) {
  return Number((((inputTokens / 1_000_000) * 0.15) + ((outputTokens / 1_000_000) * 0.6)).toFixed(6));
}

export function sanitizeAiText(value, maxChars = 14000) {
  return String(value ?? '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxChars);
}

export function wrapUntrusted(tag, value, maxChars = 8000) {
  const safe = String(value ?? '').replace(new RegExp(`</${tag}>`, 'gi'), `[/${tag}]`).slice(0, maxChars);
  return `<${tag}>\n${safe}\n</${tag}>`;
}

export function parseStructuredJson(rawText, requiredKeys = []) {
  let cleaned = String(rawText ?? '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AiServiceError('AI returned malformed JSON output.', 502, 'MALFORMED_AI_OUTPUT');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AiServiceError('AI structured output must be a JSON object.', 502, 'MALFORMED_AI_OUTPUT');
  }
  for (const key of requiredKeys) {
    if (!(key in parsed)) {
      throw new AiServiceError(`AI structured output missing field: ${key}`, 502, 'MALFORMED_AI_OUTPUT');
    }
  }
  return parsed;
}

function classifyUpstreamError(err, model) {
  if (err instanceof AiServiceError) return err;
  const msg = String(err?.message || err || 'Unknown Gemini API error.');
  const status = Number(err?.status || err?.statusCode || 0);
  const lower = msg.toLowerCase();

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('429')) {
    return new AiServiceError(
      'Gemini API quota or rate limit reached. Please retry shortly or check your billing-enabled API key in Settings > Secrets.',
      429,
      'RATE_LIMITED'
    );
  }
  if (status === 403 || lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('api key')) {
    return new AiServiceError(
      'Gemini API key was rejected or lacks permission. Please verify your API key in Settings > Secrets.',
      403,
      'API_KEY_INVALID'
    );
  }
  if (status === 404 || lower.includes('not_found')) {
    return new AiServiceError(
      `Configured Gemini model "${model}" was not found. Verify GEMINI_MODEL in environment configuration.`,
      404,
      'MODEL_NOT_FOUND'
    );
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new AiServiceError('Gemini API request timed out. Please retry.', 504, 'TIMEOUT');
  }
  return new AiServiceError(`Gemini API request failed: ${msg.slice(0, 240)}`, 502, 'GEMINI_UPSTREAM_ERROR');
}

function isTransientError(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  const lower = String(err?.message || '').toLowerCase();
  return status === 429 || status === 500 || status === 503 || lower.includes('timeout') || lower.includes('temporarily');
}

function extractUsage(interaction, promptChars, outputChars) {
  const usage = interaction?.usage || interaction?.usage_metadata || null;
  const inputTokens = Math.max(
    1,
    Number(usage?.input_tokens ?? usage?.prompt_token_count ?? usage?.total_input_tokens ?? Math.round(promptChars / 4))
  );
  const outputTokens = Math.max(
    1,
    Number(usage?.output_tokens ?? usage?.candidates_token_count ?? usage?.total_output_tokens ?? Math.round(outputChars / 4))
  );
  return { inputTokens, outputTokens, estimatedCost: estimateCostUsd(inputTokens, outputTokens) };
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new AiServiceError('Gemini API request timed out.', 504, 'TIMEOUT'));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

export function createGeminiService({ clientOverride = null, configOverride = null } = {}) {
  let cachedClient = null;
  let cachedKey = '';

  function getCfg() {
    return { ...getAiConfig(), ...(configOverride || {}) };
  }

  function getClient(cfg) {
    if (clientOverride) return clientOverride;
    if (!cfg.enabled) {
      throw new AiServiceError('AI Assistant is currently disabled by server configuration.', 503, 'AI_DISABLED');
    }
    if (!cfg.apiKey) {
      throw new AiServiceError(
        'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable live Gemini responses.',
        503,
        'MISSING_API_KEY'
      );
    }
    if (!cachedClient || cachedKey !== cfg.apiKey) {
      cachedClient = new GoogleGenAI({
        apiKey: cfg.apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      cachedKey = cfg.apiKey;
    }
    return cachedClient;
  }

  async function generate({
    input,
    systemInstruction = '',
    jsonSchema = null,
    retries = 2,
  }) {
    const cfg = getCfg();
    const client = getClient(cfg);
    const promptChars = typeof input === 'string' ? input.length : JSON.stringify(input).length;
    const boundedInput = typeof input === 'string' ? input.slice(0, cfg.maxInputChars) : input;

    const payload = {
      model: cfg.model,
      input: boundedInput,
      store: false,
      ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
      ...(jsonSchema
        ? {
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: jsonSchema,
            },
          }
        : {}),
    };

    const started = Date.now();
    let lastErr = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const interaction = await withTimeout(
          client.interactions.create(payload),
          cfg.timeoutMs
        );
        const text = String(interaction?.output_text ?? '').trim();
        const usage = extractUsage(interaction, promptChars, text.length);
        return {
          text,
          model: cfg.model,
          provider: 'gemini',
          latencyMs: Date.now() - started,
          ...usage,
        };
      } catch (err) {
        lastErr = err;
        if (attempt < retries && isTransientError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
          continue;
        }
        break;
      }
    }

    throw classifyUpstreamError(lastErr, cfg.model);
  }

  async function generateStream({
    input,
    systemInstruction = '',
    onDelta,
  }) {
    const cfg = getCfg();
    const client = getClient(cfg);
    const boundedInput = typeof input === 'string' ? input.slice(0, cfg.maxInputChars) : input;
    const started = Date.now();

    try {
      const stream = await withTimeout(
        client.interactions.create({
          model: cfg.model,
          input: boundedInput,
          store: false,
          stream: true,
          ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        }),
        cfg.timeoutMs
      );

      let fullText = '';
      for await (const event of stream) {
        if (event?.event_type === 'step.delta' && event?.delta?.type === 'text' && event.delta.text) {
          fullText += event.delta.text;
          onDelta?.(event.delta.text);
        }
      }
      const usage = extractUsage(null, boundedInput.length, fullText.length);
      return {
        text: fullText.trim(),
        model: cfg.model,
        provider: 'gemini',
        latencyMs: Date.now() - started,
        ...usage,
      };
    } catch (err) {
      throw classifyUpstreamError(err, cfg.model);
    }
  }

  return { getConfig: getCfg, generate, generateStream };
}
