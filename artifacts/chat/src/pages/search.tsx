import { useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { SearchIcon, ArrowLeftIcon, MessageSquareIcon } from "lucide-react";
import { useSearchOpenaiConversations, getSearchOpenaiConversationsQueryKey } from "@workspace/api-client-react";
import { formatDistanceToNow } from "date-fns";

export default function SearchPage() {
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState("");

  const { data: results = [], isFetching } = useSearchOpenaiConversations(
    { q: query },
    { query: { enabled: query.length >= 2, queryKey: getSearchOpenaiConversationsQueryKey({ q: query }) } }
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-4 pt-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => setLocation("/")}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-accent/10 text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-back"
          >
            <ArrowLeftIcon size={16} />
          </button>
          <h1 className="font-semibold">Search conversations</h1>
        </div>

        {/* Search input */}
        <div className="relative mb-6">
          <SearchIcon
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 transition-shadow"
            data-testid="input-search"
          />
          {isFetching && (
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>

        {/* Results */}
        {query.length >= 2 && (
          <div className="space-y-2">
            {results.length === 0 && !isFetching && (
              <p className="text-center text-sm text-muted-foreground py-8">
                No conversations found for "{query}"
              </p>
            )}
            {results.map((conv, i) => (
              <motion.button
                key={conv.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => setLocation(`/c/${conv.id}`)}
                className="w-full text-left flex items-start gap-3 p-4 rounded-xl border border-border bg-card hover:bg-accent/8 hover:border-primary/20 transition-all"
                data-testid={`search-result-${conv.id}`}
              >
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                  <MessageSquareIcon size={14} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{conv.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {formatDistanceToNow(new Date(conv.updatedAt), { addSuffix: true })} · {conv.model}
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        )}

        {query.length === 0 && (
          <div className="text-center text-sm text-muted-foreground py-12">
            Start typing to search through your conversations
          </div>
        )}
      </div>
    </div>
  );
}
