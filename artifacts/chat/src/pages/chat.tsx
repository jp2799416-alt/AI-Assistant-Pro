import { useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { MenuIcon, SparklesIcon } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import InputBar from "@/components/InputBar";
import { useCreateOpenaiConversation, getListOpenaiConversationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { streamResponse } from "@/lib/streaming";

const STARTERS = [
  "Explain quantum entanglement in simple terms",
  "Write a Python script to analyze CSV data",
  "Help me brainstorm a startup idea",
  "What are the best practices for REST API design?",
  "Summarize the key ideas from 'Thinking Fast and Slow'",
  "Write a short story set in a post-AI world",
];

export default function ChatPage() {
  const [, setLocation] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const queryClient = useQueryClient();
  const createConversation = useCreateOpenaiConversation();
  const abortRef = { current: false };

  async function handleSend(content: string, model: string) {
    setStreaming(true);
    abortRef.current = false;
    try {
      // Create conversation
      const conv = await createConversation.mutateAsync({
        data: { title: content.slice(0, 60), model },
      });
      queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
      // Navigate to conversation immediately — the streaming will happen there
      setLocation(`/c/${conv.id}?msg=${encodeURIComponent(content)}&model=${encodeURIComponent(model)}`);
    } catch {
      setStreaming(false);
    }
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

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
          <h1 className="text-sm font-medium text-muted-foreground">New conversation</h1>
        </header>

        {/* Main content */}
        <main className="flex-1 flex flex-col items-center justify-center px-4 pb-40">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="text-center mb-10"
          >
            <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
              <SparklesIcon size={24} className="text-primary" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight mb-2">How can I help you today?</h2>
            <p className="text-sm text-muted-foreground">
              Powered by Groq — ultra-fast AI inference
            </p>
          </motion.div>

          {/* Starter prompts */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.4 }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-2xl"
          >
            {STARTERS.map((s, i) => (
              <motion.button
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.04 }}
                onClick={() => handleSend(s, localStorage.getItem("nexus-model") ?? "llama-3.3-70b-versatile")}
                className="text-left px-4 py-3 rounded-xl border border-border bg-card hover:bg-accent/8 hover:border-primary/30 transition-all text-sm text-foreground/80 hover:text-foreground"
                data-testid={`starter-${i}`}
              >
                {s}
              </motion.button>
            ))}
          </motion.div>
        </main>

        <InputBar
          isStreaming={streaming}
          onSend={handleSend}
          onStop={() => { abortRef.current = true; setStreaming(false); }}
        />
      </div>
    </div>
  );
}
