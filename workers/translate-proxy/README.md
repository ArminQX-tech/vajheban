# VocaVault Translation Proxy

Lightweight Cloudflare Worker that proxies translation requests to Nara Router
(or any OpenAI-compatible chat/completions endpoint). Keeps the API key on the
server and enforces CORS origin allowlist + per-IP rate limiting.

## Endpoint

```
POST /api/translate
Content-Type: application/json

{
  "text": "word",           // required, max 500 chars
  "context": "sentence",    // optional, max 500 chars
  "sourceLang": "en",       // optional, default "en"
  "targetLang": "fa"        // optional, default "fa"
}
```

### Response

```json
{ "translation": "ترجمه" }
```

Or on error:

```json
{ "error": "Too many requests" }
```

## Security

| Feature             | Implementation                                       |
| ------------------- | ---------------------------------------------------- |
| API key protection  | Key stored in Cloudflare secret, never sent to client |
| CORS                | Strict origin allowlist via `ALLOWED_ORIGINS`        |
| Rate limiting       | 30 requests / minute per IP (KV-backed or in-memory) |
| Input validation    | Max lengths, required fields, type checks            |
| Error sanitization  | Upstream errors never leak secrets or internal paths |

## Local development

1. Copy `.env.example` to `.env` and fill in your Nara Router API key.
2. Install wrangler: `npm install -g wrangler`
3. Run locally: `wrangler dev`

## Deployment

1. Copy `wrangler.toml.example` to `wrangler.toml`.
2. Update `ALLOWED_ORIGINS` to include your extension ID:
   ```
   ALLOWED_ORIGINS = "chrome-extension://your-extension-id"
   ```
3. Set the API key as a secret:
   ```bash
   wrangler secret put NARA_ROUTER_API_KEY
   ```
4. Deploy:
   ```bash
   wrangler deploy
   ```

The worker URL will be `https://vocavault-translate-proxy.<your-subdomain>.workers.dev`.
Configure the extension's proxy URL setting to point there.

## Rate-limit persistence

By default, rate-limit counters are in-memory per isolate (good for low traffic).
For production, bind a KV namespace:

```bash
wrangler kv:namespace create RATE_LIMIT_KV
```

Then add to `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "RATE_LIMIT_KV"
id = "<id-from-above>"
```
