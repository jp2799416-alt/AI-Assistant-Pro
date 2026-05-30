---
name: Groq API Setup
description: User chose Groq (OpenAI-compatible) instead of Replit AI integrations; secret is GROQ_API_KEY
---

The user declined Replit AI integrations and provided their own Groq API key.

**Secret name:** `GROQ_API_KEY`

**Client setup** (in `artifacts/api-server/src/lib/groq.ts`):
```typescript
import OpenAI from "openai";
export const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});
```

**Why:** Groq is OpenAI SDK-compatible, so the `openai` npm package works directly with just a different `baseURL`. No special SDK needed.

**How to apply:** Any future AI features for this project should use this `groq` client from `artifacts/api-server/src/lib/groq.ts`. Install `openai` as a dependency of `api-server` if not present. For TTS, Groq supports `playai-tts` model with voices like `Fritz-PlayAI`. For STT, use `whisper-large-v3` model.
