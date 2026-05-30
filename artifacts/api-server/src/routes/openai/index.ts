import { Router, type IRouter } from "express";
import { eq, desc, ilike, or } from "drizzle-orm";
import { db, conversations, messages } from "@workspace/db";
import { groq, AVAILABLE_MODELS, DEFAULT_MODEL } from "../../lib/groq";
import {
  CreateOpenaiConversationBody,
  UpdateOpenaiConversationBody,
  UpdateOpenaiConversationParams,
  DeleteOpenaiConversationParams,
  GetOpenaiConversationParams,
  PinOpenaiConversationParams,
  PinOpenaiConversationBody,
  ListOpenaiMessagesParams,
  SendOpenaiMessageParams,
  SendOpenaiMessageBody,
  UpdateOpenaiMessageParams,
  UpdateOpenaiMessageBody,
  RegenerateOpenaiResponseParams,
  RegenerateOpenaiResponseBody,
  SendOpenaiVoiceMessageParams,
  SendOpenaiVoiceMessageBody,
  SearchOpenaiConversationsQueryParams,
  TranscribeOpenaiAudioBody,
  TextToSpeechOpenaiBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

// List all conversations
router.get("/conversations", async (_req, res): Promise<void> => {
  const convs = await db
    .select()
    .from(conversations)
    .orderBy(desc(conversations.pinned), desc(conversations.updatedAt));
  res.json(convs);
});

// Create a new conversation
router.post("/conversations", async (req, res): Promise<void> => {
  const parsed = CreateOpenaiConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [conv] = await db
    .insert(conversations)
    .values({
      title: parsed.data.title,
      model: parsed.data.model ?? DEFAULT_MODEL,
    })
    .returning();
  res.status(201).json(conv);
});

// Search conversations
router.get("/conversations/search", async (req, res): Promise<void> => {
  const params = SearchOpenaiConversationsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const q = `%${params.data.q}%`;
  const convIds = await db
    .select({ id: messages.conversationId })
    .from(messages)
    .where(ilike(messages.content, q));

  const uniqueIds = [...new Set(convIds.map((r) => r.id))];

  const results = await db
    .select()
    .from(conversations)
    .where(
      or(
        ilike(conversations.title, q),
        uniqueIds.length > 0
          ? eq(conversations.id, uniqueIds[0])
          : undefined
      )
    )
    .orderBy(desc(conversations.updatedAt));

  res.json(results);
});

// Get conversation with messages
router.get("/conversations/:id", async (req, res): Promise<void> => {
  const params = GetOpenaiConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, params.data.id));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, params.data.id))
    .orderBy(messages.createdAt);
  res.json({ ...conv, messages: msgs });
});

// Update conversation title/model
router.patch("/conversations/:id", async (req, res): Promise<void> => {
  const params = UpdateOpenaiConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateOpenaiConversationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updateData: Partial<typeof conversations.$inferInsert> = {};
  if (body.data.title != null) updateData.title = body.data.title;
  if (body.data.model != null) updateData.model = body.data.model;

  const [conv] = await db
    .update(conversations)
    .set(updateData)
    .where(eq(conversations.id, params.data.id))
    .returning();
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.json(conv);
});

// Delete conversation
router.delete("/conversations/:id", async (req, res): Promise<void> => {
  const params = DeleteOpenaiConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [conv] = await db
    .delete(conversations)
    .where(eq(conversations.id, params.data.id))
    .returning();
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.sendStatus(204);
});

// Pin / unpin conversation
router.patch("/conversations/:id/pin", async (req, res): Promise<void> => {
  const params = PinOpenaiConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = PinOpenaiConversationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [conv] = await db
    .update(conversations)
    .set({ pinned: body.data.pinned })
    .where(eq(conversations.id, params.data.id))
    .returning();
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.json(conv);
});

// List messages in a conversation
router.get("/conversations/:id/messages", async (req, res): Promise<void> => {
  const params = ListOpenaiMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, params.data.id))
    .orderBy(messages.createdAt);
  res.json(msgs);
});

// Send message — streaming SSE
router.post("/conversations/:id/messages", async (req, res): Promise<void> => {
  const params = SendOpenaiMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = SendOpenaiMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, params.data.id));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  // Save user message
  await db.insert(messages).values({
    conversationId: params.data.id,
    role: "user",
    content: body.data.content,
  });

  // Update model if provided
  const model = body.data.model ?? conv.model ?? DEFAULT_MODEL;
  if (body.data.model && body.data.model !== conv.model) {
    await db
      .update(conversations)
      .set({ model: body.data.model })
      .where(eq(conversations.id, params.data.id));
  }

  // Auto-generate title from first message
  if (conv.title === "New Chat" || conv.title === "") {
    const titleSnippet = body.data.content.slice(0, 60);
    await db
      .update(conversations)
      .set({ title: titleSnippet })
      .where(eq(conversations.id, params.data.id));
  }

  const allMessages = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, params.data.id))
    .orderBy(messages.createdAt);

  const chatMessages = allMessages.map((m) => ({
    role: m.role as "user" | "assistant" | "system",
    content: m.content,
  }));

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  let fullResponse = "";
  try {
    const stream = await groq.chat.completions.create({
      model,
      max_completion_tokens: 8192,
      messages: chatMessages,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    // Save assistant message
    await db.insert(messages).values({
      conversationId: params.data.id,
      role: "assistant",
      content: fullResponse,
    });

    // Touch updatedAt
    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, params.data.id));

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  } catch (err) {
    req.log.error({ err }, "Streaming error");
    res.write(`data: ${JSON.stringify({ error: "Stream failed" })}\n\n`);
  }
  res.end();
});

// Edit user message
router.patch(
  "/conversations/:id/messages/:messageId",
  async (req, res): Promise<void> => {
    const params = UpdateOpenaiMessageParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const body = UpdateOpenaiMessageBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }
    const [msg] = await db
      .update(messages)
      .set({ content: body.data.content })
      .where(eq(messages.id, params.data.messageId))
      .returning();
    if (!msg) {
      res.status(404).json({ error: "Message not found" });
      return;
    }
    res.json(msg);
  }
);

// Regenerate last assistant response — streaming SSE
router.post(
  "/conversations/:id/regenerate",
  async (req, res): Promise<void> => {
    const params = RegenerateOpenaiResponseParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const body = RegenerateOpenaiResponseBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }

    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, params.data.id));
    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    // Delete last assistant message
    const allMsgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, params.data.id))
      .orderBy(messages.createdAt);

    const lastAssistant = [...allMsgs].reverse().find((m) => m.role === "assistant");
    if (lastAssistant) {
      await db.delete(messages).where(eq(messages.id, lastAssistant.id));
    }

    const remainingMsgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, params.data.id))
      .orderBy(messages.createdAt);

    const chatMessages = remainingMsgs.map((m) => ({
      role: m.role as "user" | "assistant" | "system",
      content: m.content,
    }));

    const model = body.data.model ?? conv.model ?? DEFAULT_MODEL;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    let fullResponse = "";
    try {
      const stream = await groq.chat.completions.create({
        model,
        max_completion_tokens: 8192,
        messages: chatMessages,
        stream: true,
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          fullResponse += content;
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }

      await db.insert(messages).values({
        conversationId: params.data.id,
        role: "assistant",
        content: fullResponse,
      });

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    } catch (err) {
      req.log.error({ err }, "Regenerate stream error");
      res.write(`data: ${JSON.stringify({ error: "Stream failed" })}\n\n`);
    }
    res.end();
  }
);

// Voice message (base64 audio → STT → LLM → stream back text)
router.post(
  "/conversations/:id/voice-messages",
  async (req, res): Promise<void> => {
    const params = SendOpenaiVoiceMessageParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const body = SendOpenaiVoiceMessageBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }

    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, params.data.id));
    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    // Decode base64 audio and transcribe
    const audioBuffer = Buffer.from(body.data.audio, "base64");
    const audioFile = new File([audioBuffer], "audio.webm", {
      type: "audio/webm",
    });

    let userTranscript = "";
    try {
      const transcription = await groq.audio.transcriptions.create({
        file: audioFile,
        model: "whisper-large-v3",
        response_format: "json",
      });
      userTranscript = transcription.text;
    } catch (err) {
      req.log.error({ err }, "Transcription error");
      res.status(500).json({ error: "Transcription failed" });
      return;
    }

    // Save user message
    await db.insert(messages).values({
      conversationId: params.data.id,
      role: "user",
      content: userTranscript,
    });

    const allMessages = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, params.data.id))
      .orderBy(messages.createdAt);

    const chatMessages = allMessages.map((m) => ({
      role: m.role as "user" | "assistant" | "system",
      content: m.content,
    }));

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    res.write(`data: ${JSON.stringify({ type: "transcript", data: userTranscript })}\n\n`);

    let fullResponse = "";
    try {
      const stream = await groq.chat.completions.create({
        model: conv.model ?? DEFAULT_MODEL,
        max_completion_tokens: 8192,
        messages: chatMessages,
        stream: true,
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          fullResponse += content;
          res.write(`data: ${JSON.stringify({ type: "content", data: content })}\n\n`);
        }
      }

      await db.insert(messages).values({
        conversationId: params.data.id,
        role: "assistant",
        content: fullResponse,
      });

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    } catch (err) {
      req.log.error({ err }, "Voice stream error");
      res.write(`data: ${JSON.stringify({ error: "Stream failed" })}\n\n`);
    }
    res.end();
  }
);

// Transcribe audio
router.post("/transcribe", async (req, res): Promise<void> => {
  const body = TranscribeOpenaiAudioBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const audioBuffer = Buffer.from(body.data.audio, "base64");
  const audioFile = new File([audioBuffer], "audio.webm", {
    type: "audio/webm",
  });

  try {
    const transcription = await groq.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-large-v3",
      response_format: "json",
    });
    res.json({ text: transcription.text });
  } catch (err) {
    req.log.error({ err }, "Transcription error");
    res.status(500).json({ error: "Transcription failed" });
  }
});

// TTS — streaming SSE (text chunks → audio data URIs)
router.post("/tts", async (req, res): Promise<void> => {
  const body = TextToSpeechOpenaiBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    // Groq doesn't have TTS, use OpenAI-compatible TTS via groq base
    // For now: send the full text as base64 wav via a single response
    const mp3Response = await groq.audio.speech.create({
      model: "playai-tts",
      voice: (body.data.voice as "Fritz-PlayAI") ?? "Fritz-PlayAI",
      input: body.data.text,
      response_format: "wav",
    });

    const buffer = Buffer.from(await mp3Response.arrayBuffer());
    const b64 = buffer.toString("base64");
    res.write(`data: ${JSON.stringify({ type: "audio", data: b64, format: "wav" })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  } catch (err) {
    req.log.error({ err }, "TTS error");
    res.write(`data: ${JSON.stringify({ error: "TTS failed" })}\n\n`);
  }
  res.end();
});

// List available models
router.get("/models", async (_req, res): Promise<void> => {
  res.json(AVAILABLE_MODELS);
});

export default router;
