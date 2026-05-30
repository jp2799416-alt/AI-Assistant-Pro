import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  SendIcon, StopCircleIcon, MicIcon, PaperclipIcon, ChevronDownIcon,
  SquareIcon,
} from "lucide-react";
import { useListOpenaiModels } from "@workspace/api-client-react";
import { audioToBase64 } from "@/lib/streaming";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";

interface InputBarProps {
  conversationId?: number;
  currentModel?: string;
  isStreaming: boolean;
  onSend: (content: string, model: string) => void;
  onStop: () => void;
}

const DRAFT_KEY = (id?: number) => `nexus-draft-${id ?? "new"}`;
const MODEL_KEY = "nexus-model";

export default function InputBar({
  conversationId,
  currentModel,
  isStreaming,
  onSend,
  onStop,
}: InputBarProps) {
  const keyboardHeight = useKeyboardHeight();
  const [input, setInput] = useState(() => localStorage.getItem(DRAFT_KEY(conversationId)) ?? "");
  const [model, setModel] = useState(localStorage.getItem(MODEL_KEY) ?? currentModel ?? "llama-3.3-70b-versatile");
  const [showModels, setShowModels] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const modelRef = useRef<HTMLDivElement>(null);

  const { data: models = [] } = useListOpenaiModels();

  // Auto-resize textarea
  function resize() {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 180) + "px";
  }

  useEffect(() => { resize(); }, [input]);

  // Sync model from conversation
  useEffect(() => {
    if (currentModel && currentModel !== model) setModel(currentModel);
  }, [currentModel]);

  // Restore draft when switching conversations
  useEffect(() => {
    const draft = localStorage.getItem(DRAFT_KEY(conversationId)) ?? "";
    setInput(draft);
  }, [conversationId]);

  // Save draft on change
  useEffect(() => {
    localStorage.setItem(DRAFT_KEY(conversationId), input);
  }, [input, conversationId]);

  // Close model dropdown on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setShowModels(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleSend() {
    const text = input.trim();
    if (!text || isStreaming) return;
    setInput("");
    localStorage.removeItem(DRAFT_KEY(conversationId));
    onSend(text, model);
  }

  function selectModel(id: string) {
    setModel(id);
    localStorage.setItem(MODEL_KEY, id);
    setShowModels(false);
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setTranscribing(true);
        try {
          const b64 = await audioToBase64(blob);
          const res = await fetch("/api/openai/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audio: b64 }),
          });
          const data = await res.json();
          if (data.text) setInput((prev) => prev + (prev ? " " : "") + data.text);
        } finally {
          setTranscribing(false);
        }
      };

      mr.start();
      setRecording(true);
    } catch {
      alert("Microphone access denied.");
    }
  }

  const selectedModel = models.find((m) => m.id === model);

  return (
    <div
      className="fixed left-0 right-0 z-20 flex justify-center px-4 pointer-events-none"
      style={{
        bottom: keyboardHeight + 12,
        transition: "bottom 0.2s ease",
      }}
    >
      <div className="w-full max-w-3xl pointer-events-auto">
        <AnimatePresence>
          {showModels && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="mb-2 rounded-xl border border-border bg-popover shadow-xl overflow-hidden"
              ref={modelRef}
            >
              {models.map((m) => (
                <button
                  key={m.id}
                  onClick={() => selectModel(m.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3 hover:bg-accent/10 transition-colors text-left ${
                    m.id === model ? "bg-primary/8" : ""
                  }`}
                  data-testid={`model-option-${m.id}`}
                >
                  <div className="flex-1">
                    <div className={`text-sm font-medium ${m.id === model ? "text-primary" : "text-foreground"}`}>
                      {m.name}
                    </div>
                    <div className="text-xs text-muted-foreground">{m.description}</div>
                  </div>
                  {m.id === model && (
                    <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                  )}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="glass-input rounded-2xl px-4 py-3">
          {/* Textarea */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              recording
                ? "Recording... click mic to stop"
                : transcribing
                ? "Transcribing..."
                : "Message NexusAI"
            }
            className="w-full resize-none bg-transparent outline-none text-sm leading-relaxed placeholder:text-muted-foreground/60 max-h-[180px] overflow-y-auto"
            disabled={recording || transcribing}
            data-testid="input-message"
          />

          {/* Bottom toolbar */}
          <div className="flex items-center justify-between mt-2.5 gap-2">
            <div className="flex items-center gap-1">
              {/* Model selector */}
              <button
                onClick={() => setShowModels((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/10 transition-colors border border-transparent hover:border-border"
                data-testid="button-model-selector"
              >
                {selectedModel?.name ?? model}
                <ChevronDownIcon size={11} />
              </button>

              {/* Voice input */}
              <button
                onClick={toggleRecording}
                className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors ${
                  recording
                    ? "bg-red-500/15 text-red-500 record-pulse"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/10"
                }`}
                data-testid="button-voice-input"
              >
                <MicIcon size={15} />
              </button>

              {/* File attach */}
              <label
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/10 transition-colors cursor-pointer"
                data-testid="button-attach"
              >
                <PaperclipIcon size={15} />
                <input type="file" accept="image/*,.pdf,.txt,.md" className="hidden" />
              </label>
            </div>

            {/* Send / Stop */}
            {isStreaming ? (
              <button
                onClick={onStop}
                className="h-9 w-9 rounded-xl bg-foreground/10 hover:bg-foreground/20 flex items-center justify-center transition-colors text-foreground"
                data-testid="button-stop"
              >
                <SquareIcon size={14} />
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!input.trim()}
                className="h-9 w-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center transition-all hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed"
                data-testid="button-send"
              >
                <SendIcon size={14} />
              </button>
            )}
          </div>
        </div>

        <p className="text-center text-[10px] text-muted-foreground/50 mt-2">
          NexusAI can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
