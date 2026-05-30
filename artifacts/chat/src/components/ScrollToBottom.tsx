import { motion, AnimatePresence } from "framer-motion";
import { ChevronDownIcon } from "lucide-react";

interface ScrollToBottomProps {
  visible: boolean;
  onClick: () => void;
  keyboardHeight?: number;
}

export default function ScrollToBottom({ visible, onClick, keyboardHeight = 0 }: ScrollToBottomProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          onClick={onClick}
          className="fixed right-6 z-20 h-9 w-9 rounded-full border border-border bg-background shadow-lg flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          style={{
            bottom: keyboardHeight + 144,
            transition: "bottom 0.2s ease",
          }}
          data-testid="button-scroll-to-bottom"
        >
          <ChevronDownIcon size={16} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
