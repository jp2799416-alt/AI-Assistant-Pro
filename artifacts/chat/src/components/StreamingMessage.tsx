import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";

interface StreamingMessageProps {
  content: string;
}

export default function StreamingMessage({ content }: StreamingMessageProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-6"
      data-testid="streaming-message"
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
              return (
                <div className="relative my-3 rounded-xl overflow-hidden border border-border">
                  <div className="px-4 py-2 bg-muted/50 border-b border-border text-xs text-muted-foreground">
                    {className?.replace("language-", "") || "code"}
                  </div>
                  <pre className="overflow-x-auto p-4 text-sm bg-[hsl(224_25%_8%)] text-[hsl(220_16%_88%)]">
                    <code className={className}>{children}</code>
                  </pre>
                </div>
              );
            },
            pre({ children }) { return <>{children}</>; },
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
      <span className="inline-block w-0.5 h-4 bg-primary animate-pulse ml-0.5 align-middle" />
    </motion.div>
  );
}
