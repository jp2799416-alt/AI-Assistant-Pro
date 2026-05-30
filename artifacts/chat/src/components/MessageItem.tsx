import { useState, useRef } from "react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";
import {
  CopyIcon, CheckIcon, VolumeIcon, PencilIcon, RefreshCwIcon,
  UserIcon,
} from "lucide-react";
import type { OpenaiMessage } from "@workspace/api-client-react";
import { streamResponse } from "@/lib/streaming";

interface MessageItemProps {
  message: OpenaiMessage;
  isLast: boolean;
  conversationId: number;
  onEdit: (messageId: number, newContent: string) => void;
  onRegenerate: () => void;
}

export default function MessageItem({
  message,
  isLast,
  conversationId,
  onEdit,
  onRegenerate,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function playTts() {
    if (ttsPlaying) {
      audioRef.current?.pause();
      setTtsPlaying(false);
      return;
    }
    setTtsPlaying(true);
    let audioData = "";
    await streamResponse(
      "/api/openai/tts",
      { text: message.content, voice: "Fritz-PlayAI" },
      () => {},
      () => {},
      () => setTtsPlaying(false),
    );
    // Use EventSource-like manual approach for TTS
    try {
      const res = await fetch("/api/openai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message.content, voice: "Fritz-PlayAI" }),
      });
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.type === "audio") audioData = parsed.data;
          } catch {}
        }
      }
      if (audioData) {
        const audio = new Audio(`data:audio/wav;base64,${audioData}`);
        audioRef.current = audio;
        audio.onended = () => setTtsPlaying(false);
        await audio.play();
      }
    } catch {
      setTtsPlaying(false);
    }
  }

  function startEdit() {
    setEditing(true);
    setEditContent(message.content);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
        textareaRef.current.style.height = textareaRef.current.scrollHeight + "px";
        textareaRef.current.focus();
      }
    }, 50);
  }

  function cancelEdit() {
    setEditing(false);
    setEditContent(message.content);
  }

  async function submitEdit() {
    if (!editContent.trim()) return;
    onEdit(message.id, editContent.trim());
    setEditing(false);
  }

  // Code block component with copy button
  const CodeBlock = ({ children, className }: { children?: React.ReactNode; className?: string }) => {
    const [codeCopied, setCodeCopied] = useState(false);
    const codeText = typeof children === "string" ? children : "";
    const lang = className?.replace("language-", "") ?? "";

    function copyCode() {
      navigator.clipboard.writeText(codeText);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    }

    return (
      <div className="relative group/code my-3 rounded-xl overflow-hidden border border-border">
        <div className="flex items-center justify-between px-4 py-2 bg-muted/50 border-b border-border text-xs text-muted-foreground">
          <span>{lang || "code"}</span>
          <button
            onClick={copyCode}
            className="flex items-center gap-1 hover:text-foreground transition-colors"
            data-testid="button-copy-code"
          >
            {codeCopied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
            {codeCopied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="overflow-x-auto p-4 text-sm bg-[hsl(224_25%_8%)] text-[hsl(220_16%_88%)]">
          <code className={className}>{children}</code>
        </pre>
      </div>
    );
  };

  if (message.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-end mb-4 group"
        data-testid={`message-user-${message.id}`}
      >
        <div className="max-w-[75%] flex flex-col items-end gap-1">
          {editing ? (
            <div className="w-full max-w-xl">
              <textarea
                ref={textareaRef}
                className="w-full rounded-2xl bg-primary/10 border border-primary/30 px-4 py-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
                value={editContent}
                onChange={(e) => {
                  setEditContent(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = e.target.scrollHeight + "px";
                }}
                data-testid="input-edit-message"
              />
              <div className="flex gap-2 mt-2 justify-end">
                <button
                  onClick={cancelEdit}
                  className="px-3 py-1.5 text-xs rounded-lg border border-border hover:bg-accent/10 transition-colors"
                  data-testid="button-cancel-edit"
                >
                  Cancel
                </button>
                <button
                  onClick={submitEdit}
                  className="px-3 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
                  data-testid="button-submit-edit"
                >
                  Save & Resend
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-2xl rounded-tr-sm bg-primary/12 dark:bg-primary/15 border border-primary/20 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                {message.content}
              </div>
              <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                <button
                  onClick={startEdit}
                  className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/10 transition-colors"
                  data-testid={`button-edit-${message.id}`}
                >
                  <PencilIcon size={12} />
                </button>
              </div>
            </>
          )}
        </div>
        <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center ml-3 shrink-0 mt-1">
          <UserIcon size={14} className="text-primary" />
        </div>
      </motion.div>
    );
  }

  // Assistant message
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-6 group"
      data-testid={`message-assistant-${message.id}`}
    >
      <div className="prose prose-sm prose-chat dark:prose-invert max-w-none leading-7">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight]}
          components={{
            code({ className, children, ...props }) {
              const isInline = !className;
              if (isInline) {
                return (
                  <code
                    className="px-1.5 py-0.5 rounded-md bg-muted text-sm font-mono"
                    {...props}
                  >
                    {children}
                  </code>
                );
              }
              return <CodeBlock className={className}>{children}</CodeBlock>;
            },
            pre({ children }) {
              return <>{children}</>;
            },
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>

      <div className="flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={() => copyToClipboard(message.content)}
          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-accent/10 transition-colors"
          data-testid={`button-copy-${message.id}`}
        >
          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          onClick={playTts}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-xs transition-colors ${
            ttsPlaying
              ? "text-primary bg-primary/10"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/10"
          }`}
          data-testid={`button-tts-${message.id}`}
        >
          <VolumeIcon size={12} />
          {ttsPlaying ? "Stop" : "Read"}
        </button>
        {isLast && (
          <button
            onClick={onRegenerate}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-accent/10 transition-colors"
            data-testid="button-regenerate"
          >
            <RefreshCwIcon size={12} />
            Regenerate
          </button>
        )}
      </div>
    </motion.div>
  );
}
