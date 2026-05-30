import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { MenuIcon, SparklesIcon } from "lucide-react";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import Sidebar from "@/components/Sidebar";
import InputBar from "@/components/InputBar";
import MessageItem from "@/components/MessageItem";
import StreamingMessage from "@/components/StreamingMessage";
import TypingIndicator from "@/components/TypingIndicator";
import ScrollToBottom from "@/components/ScrollToBottom";
import {
  useGetOpenaiConversation,
  getGetOpenaiConversationQueryKey,
  useUpdateOpenaiMessage,
  getListOpenaiConversationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { streamResponse } from "@/lib/streaming";
import type { OpenaiMessage } from "@workspace/api-client-react";

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const convId = parseInt(id ?? "0", 10);

  const keyboardHeight = useKeyboardHeight();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [showTyping, setShowTyping] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [localMessages, setLocalMessages] = useState<OpenaiMessage[]>([]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const queryClient = useQueryClient();
  const updateMessage = useUpdateOpenaiMessage();

  const { data: conversation } = useGetOpenaiConversation(convId, {
    query: { enabled: !!convId, queryKey: getGetOpenaiConversationQueryKey(convId) },
  });

  // Sync local messages from server
  useEffect(() => {
    if (conversation?.messages) {
      setLocalMessages(conversation.messages);
    }
  }, [conversation?.messages]);

  // Handle initial message from URL (when coming from new chat)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const msg = params.get("msg");
    const model = params.get("model");
    if (msg && convId) {
      window.history.replaceState({}, "", window.location.pathname);
      handleSend(msg, model ?? "llama-3.3-70b-versatile", true);
    }
  }, [convId]);

  // Scroll to bottom whenever the keyboard rises so the latest message stays visible
  useEffect(() => {
    if (keyboardHeight > 0) scrollToBottom(false);
  }, [keyboardHeight]);

  function scrollToBottom(smooth = true) {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "instant" });
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBtn(distFromBottom > 120);
  }

  const handleSend = useCallback(async (content: string, model: string, skipUserMsg = false) => {
    if (!convId) return;

    // Optimistically add user message
    if (!skipUserMsg) {
      const tempUserMsg: OpenaiMessage = {
        id: Date.now(),
        conversationId: convId,
        role: "user",
        content,
        createdAt: new Date().toISOString(),
      };
      setLocalMessages((prev) => [...prev, tempUserMsg]);
    }

    setShowTyping(true);
    setStreaming(true);
    setStreamContent("");
    setTimeout(() => scrollToBottom(), 50);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let built = "";
    await streamResponse(
      `/api/openai/conversations/${convId}/messages`,
      { content, model },
      (chunk) => {
        built += chunk;
        setStreamContent(built);
        setShowTyping(false);
        // Auto-scroll if near bottom
        const el = scrollRef.current;
        if (el) {
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (distFromBottom < 200) scrollToBottom(false);
        }
      },
      () => {
        setStreaming(false);
        setStreamContent("");
        setShowTyping(false);
        queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(convId) });
        queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
        scrollToBottom();
      },
      (err) => {
        setStreaming(false);
        setStreamContent("");
        setShowTyping(false);
        console.error("Stream error:", err);
      },
      controller.signal,
    );
  }, [convId, queryClient]);

  async function handleRegenerate() {
    if (!convId || streaming) return;
    setShowTyping(true);
    setStreaming(true);
    setStreamContent("");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let built = "";
    await streamResponse(
      `/api/openai/conversations/${convId}/regenerate`,
      { model: conversation?.model },
      (chunk) => {
        built += chunk;
        setStreamContent(built);
        setShowTyping(false);
        const el = scrollRef.current;
        if (el) {
          const d = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (d < 200) scrollToBottom(false);
        }
      },
      () => {
        setStreaming(false);
        setStreamContent("");
        setShowTyping(false);
        queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(convId) });
      },
      (err) => {
        setStreaming(false);
        setStreamContent("");
        setShowTyping(false);
        console.error("Regenerate error:", err);
      },
      controller.signal,
    );
  }

  async function handleEditMessage(messageId: number, newContent: string) {
    if (!convId) return;
    await updateMessage.mutateAsync({ id: convId, messageId, data: { content: newContent } });
    // Re-send from that point
    queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(convId) });
    await handleSend(newContent, conversation?.model ?? "llama-3.3-70b-versatile");
  }

  function handleStop() {
    abortControllerRef.current?.abort();
    setStreaming(false);
    setStreamContent("");
    setShowTyping(false);
  }

  const displayMessages = localMessages;
  const lastAssistantIdx = [...displayMessages].reverse().findIndex((m) => m.role === "assistant");
  const lastAssistantId = lastAssistantIdx >= 0
    ? displayMessages[displayMessages.length - 1 - lastAssistantIdx]?.id
    : null;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} currentId={convId} />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-border shrink-0">
          <button
            onClick={() => setSidebarOpen(true)}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-accent/10 text-muted-foreground hover:text-foreground transition-colors md:hidden"
            data-testid="button-open-sidebar"
          >
            <MenuIcon size={16} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-medium truncate">{conversation?.title ?? "Loading..."}</h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <SparklesIcon size={12} />
            <span>{conversation?.model ?? "—"}</span>
          </div>
        </header>

        {/* Messages */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4"
        >
          <div className="max-w-3xl mx-auto pt-6" style={{ paddingBottom: `${208 + keyboardHeight}px` }}>
            <AnimatePresence initial={false}>
              {displayMessages.map((msg, i) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isLast={msg.id === lastAssistantId}
                  conversationId={convId}
                  onEdit={handleEditMessage}
                  onRegenerate={handleRegenerate}
                />
              ))}
            </AnimatePresence>

            <AnimatePresence>
              {showTyping && <TypingIndicator />}
            </AnimatePresence>

            <AnimatePresence>
              {streaming && streamContent && !showTyping && (
                <StreamingMessage content={streamContent} />
              )}
            </AnimatePresence>

            <div ref={bottomRef} />
          </div>
        </div>

        <ScrollToBottom visible={showScrollBtn} onClick={() => scrollToBottom()} keyboardHeight={keyboardHeight} />

        <InputBar
          conversationId={convId}
          currentModel={conversation?.model}
          isStreaming={streaming}
          onSend={handleSend}
          onStop={handleStop}
        />
      </div>
    </div>
  );
}
