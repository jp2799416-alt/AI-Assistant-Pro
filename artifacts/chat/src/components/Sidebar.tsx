import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  PlusIcon, SearchIcon, PinIcon, TrashIcon, PencilIcon,
  ChevronLeftIcon, SunIcon, MoonIcon, MessageSquareIcon,
  MoreHorizontalIcon,
} from "lucide-react";
import {
  useListOpenaiConversations,
  useCreateOpenaiConversation,
  useDeleteOpenaiConversation,
  useUpdateOpenaiConversation,
  usePinOpenaiConversation,
  getListOpenaiConversationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getTheme, setTheme, type Theme } from "@/lib/theme";
import { formatDistanceToNow } from "date-fns";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  currentId?: number;
}

export default function Sidebar({ open, onClose, currentId }: SidebarProps) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const editRef = useRef<HTMLInputElement>(null);

  const { data: conversations = [] } = useListOpenaiConversations();
  const createConversation = useCreateOpenaiConversation();
  const deleteConversation = useDeleteOpenaiConversation();
  const updateConversation = useUpdateOpenaiConversation();
  const pinConversation = usePinOpenaiConversation();

  useEffect(() => {
    if (editingId && editRef.current) editRef.current.focus();
  }, [editingId]);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setThemeState(next);
  }

  async function handleNewChat() {
    const conv = await createConversation.mutateAsync({
      data: { title: "New Chat" },
    });
    queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
    setLocation(`/c/${conv.id}`);
    if (window.innerWidth < 768) onClose();
  }

  async function handleDelete(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    await deleteConversation.mutateAsync({ id });
    queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
    if (currentId === id) setLocation("/");
    setOpenMenu(null);
  }

  async function handleRename(id: number) {
    if (!editTitle.trim()) return;
    await updateConversation.mutateAsync({ id, data: { title: editTitle.trim() } });
    queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
    setEditingId(null);
  }

  async function handlePin(id: number, pinned: boolean) {
    await pinConversation.mutateAsync({ id, data: { pinned: !pinned } });
    queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
    setOpenMenu(null);
  }

  function startEdit(id: number, title: string) {
    setEditingId(id);
    setEditTitle(title);
    setOpenMenu(null);
  }

  const pinned = conversations.filter((c) => c.pinned);
  const recent = conversations.filter((c) => !c.pinned);

  const ConvItem = ({ conv }: { conv: typeof conversations[0] }) => (
    <div
      key={conv.id}
      data-testid={`conv-item-${conv.id}`}
      className={`group relative flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors text-sm ${
        currentId === conv.id
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "hover:bg-sidebar-accent/60 text-sidebar-foreground"
      }`}
      onClick={() => {
        if (editingId === conv.id) return;
        setLocation(`/c/${conv.id}`);
        if (window.innerWidth < 768) onClose();
      }}
    >
      {editingId === conv.id ? (
        <input
          ref={editRef}
          className="flex-1 bg-transparent outline-none text-sm"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          onBlur={() => handleRename(conv.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleRename(conv.id);
            if (e.key === "Escape") setEditingId(null);
          }}
          onClick={(e) => e.stopPropagation()}
          data-testid={`input-rename-${conv.id}`}
        />
      ) : (
        <>
          <span className="flex-1 truncate">{conv.title}</span>
          <span className="hidden group-hover:block text-xs text-muted-foreground shrink-0">
            {formatDistanceToNow(new Date(conv.updatedAt), { addSuffix: false })}
          </span>
          <button
            data-testid={`button-menu-${conv.id}`}
            className="hidden group-hover:flex h-5 w-5 items-center justify-center rounded hover:bg-border text-muted-foreground"
            onClick={(e) => { e.stopPropagation(); setOpenMenu(openMenu === conv.id ? null : conv.id); }}
          >
            <MoreHorizontalIcon size={14} />
          </button>
        </>
      )}

      <AnimatePresence>
        {openMenu === conv.id && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.1 }}
            className="absolute right-0 top-8 z-50 min-w-[140px] rounded-lg border border-border bg-popover shadow-lg py-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm hover:bg-accent/10 text-foreground"
              onClick={() => startEdit(conv.id, conv.title)}
              data-testid={`button-rename-${conv.id}`}
            >
              <PencilIcon size={13} /> Rename
            </button>
            <button
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm hover:bg-accent/10 text-foreground"
              onClick={() => handlePin(conv.id, conv.pinned)}
              data-testid={`button-pin-${conv.id}`}
            >
              <PinIcon size={13} /> {conv.pinned ? "Unpin" : "Pin"}
            </button>
            <button
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm hover:bg-destructive/10 text-destructive"
              onClick={(e) => handleDelete(conv.id, e)}
              data-testid={`button-delete-${conv.id}`}
            >
              <TrashIcon size={13} /> Delete
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      {/* Mobile overlay */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{ x: open ? 0 : "-100%" }}
        transition={{ type: "spring", stiffness: 340, damping: 34 }}
        className="fixed left-0 top-0 bottom-0 z-40 w-72 flex flex-col bg-sidebar border-r border-sidebar-border md:translate-x-0 md:static md:z-auto md:animate-none"
        style={{ transform: open ? undefined : undefined }}
        data-testid="sidebar"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-sidebar-border">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <MessageSquareIcon size={14} className="text-white" />
            </div>
            <span className="font-semibold text-sm tracking-tight">NexusAI</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleTheme}
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-sidebar-accent text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-toggle-theme"
            >
              {theme === "dark" ? <SunIcon size={15} /> : <MoonIcon size={15} />}
            </button>
            <button
              onClick={() => setLocation("/search")}
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-sidebar-accent text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-search"
            >
              <SearchIcon size={15} />
            </button>
            <button
              onClick={onClose}
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-sidebar-accent text-muted-foreground hover:text-foreground transition-colors md:hidden"
              data-testid="button-close-sidebar"
            >
              <ChevronLeftIcon size={15} />
            </button>
          </div>
        </div>

        {/* New Chat */}
        <div className="px-3 pt-3 pb-2">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
            data-testid="button-new-chat"
          >
            <PlusIcon size={15} />
            New chat
          </button>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-4" onClick={() => setOpenMenu(null)}>
          {pinned.length > 0 && (
            <div>
              <p className="px-3 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Pinned
              </p>
              {pinned.map((conv) => <ConvItem key={conv.id} conv={conv} />)}
            </div>
          )}
          {recent.length > 0 && (
            <div>
              {pinned.length > 0 && (
                <p className="px-3 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Recent
                </p>
              )}
              {recent.map((conv) => <ConvItem key={conv.id} conv={conv} />)}
            </div>
          )}
          {conversations.length === 0 && (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              No conversations yet
            </div>
          )}
        </div>
      </motion.aside>
    </>
  );
}
