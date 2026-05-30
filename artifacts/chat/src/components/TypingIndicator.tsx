import { motion } from "framer-motion";

export default function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="flex items-center gap-1.5 mb-6 py-2"
      data-testid="typing-indicator"
    >
      <div className="flex items-center gap-1 px-4 py-3 rounded-2xl bg-muted/50 border border-border">
        <div className="typing-dot w-1.5 h-1.5 rounded-full bg-muted-foreground" />
        <div className="typing-dot w-1.5 h-1.5 rounded-full bg-muted-foreground" />
        <div className="typing-dot w-1.5 h-1.5 rounded-full bg-muted-foreground" />
      </div>
    </motion.div>
  );
}
