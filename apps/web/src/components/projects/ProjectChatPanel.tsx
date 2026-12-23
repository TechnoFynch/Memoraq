'use client';

import { Button } from '@/components/ui/Button';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { aiChatService } from '@/services/ai-chat.service';
import { ChatConversation, ChatMessage } from '@/types';
import { AlertCircle, ChevronRight, Loader2, MessageSquare, Plus, Send } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';

interface ProjectChatPanelProps {
  projectId: string;
  readyDocumentCount: number;
  totalDocumentCount: number;
  collapsed: boolean;
  onToggle: () => void;
  panelClass: string;
}

export function ProjectChatPanel({
  projectId,
  readyDocumentCount,
  totalDocumentCount,
  collapsed,
  onToggle,
  panelClass,
}: ProjectChatPanelProps) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    setLoadingConversations(true);
    setError(null);
    setConversations([]);
    setConversationId(null);
    setMessages([]);
    setLoadingMessages(false);

    const loadConversations = async () => {
      try {
        let items = await aiChatService.listConversations(projectId);
        if (disposed) return;
        if (items.length === 0) {
          const created = await aiChatService.createConversation(projectId);
          items = [created];
        }
        if (!disposed) {
          setConversations(items);
          setConversationId(items[0]?.id ?? null);
        }
      } catch (loadError) {
        if (!disposed) {
          setError(getUserFacingErrorMessage(loadError, 'We couldn’t load project chat. Please try again.'));
        }
      } finally {
        if (!disposed) setLoadingConversations(false);
      }
    };

    void loadConversations();
    return () => {
      disposed = true;
    };
  }, [projectId]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    let disposed = false;
    setMessages([]);
    setLoadingMessages(true);
    setError(null);
    void aiChatService
      .getConversation(conversationId)
      .then((conversation) => {
        if (!disposed) setMessages(conversation?.messages ?? []);
      })
      .catch((loadError: unknown) => {
        if (!disposed) {
          setError(getUserFacingErrorMessage(loadError, 'We couldn’t load this conversation. Please try again.'));
        }
      })
      .finally(() => {
        if (!disposed) setLoadingMessages(false);
      });

    return () => {
      disposed = true;
    };
  }, [conversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, pendingQuestion, loadingMessages]);

  const createConversation = async () => {
    setCreatingConversation(true);
    setError(null);
    try {
      const conversation = await aiChatService.createConversation(projectId);
      setConversations((current) => [conversation, ...current]);
      setConversationId(conversation.id);
    } catch (createError) {
      setError(getUserFacingErrorMessage(createError, 'We couldn’t start a new chat. Please try again.'));
    } finally {
      setCreatingConversation(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = input.trim();
    if (!question || !conversationId || sending) return;

    setSending(true);
    setPendingQuestion(question);
    setError(null);
    try {
      const result = await aiChatService.sendMessage(conversationId, question);
      setMessages((current) => [...current, result.userMessage, result.assistantMessage]);
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === conversationId
            ? { ...conversation, messageCount: conversation.messageCount + 2, updatedAt: result.assistantMessage.createdAt }
            : conversation,
        ).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      );
      setInput('');
      setPendingQuestion(null);
    } catch (sendError) {
      setPendingQuestion(null);
      setError(getUserFacingErrorMessage(sendError, 'We couldn’t get an answer. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={`${panelClass} flex min-h-[480px] flex-col lg:min-h-0`} aria-label="AI Chat">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#2B3142] px-4">
        <div className={`flex min-w-0 items-center gap-2 ${collapsed ? 'lg:hidden' : ''}`}>
          <MessageSquare className="h-4 w-4 shrink-0 text-[#8B6CFF]" />
          <h2 className="shrink-0 text-sm font-semibold">AI Chat</h2>
          {!collapsed && !loadingConversations && conversations.length > 0 && (
            <select
              aria-label="Select conversation"
              value={conversationId ?? ''}
              disabled={sending || loadingMessages}
              onChange={(event) => setConversationId(event.target.value || null)}
              className="ml-1 min-w-0 max-w-56 rounded-md border border-[#343B4D] bg-[#10131B] px-2 py-1 text-xs text-[#D5D8E2] focus:border-[#8B6CFF] focus:outline-none"
            >
              {conversations.map((conversation, index) => (
                <option key={conversation.id} value={conversation.id}>
                  Chat {conversations.length - index} · {new Date(conversation.createdAt).toLocaleDateString()}
                </option>
              ))}
            </select>
          )}
          {!collapsed && <Button variant="ghost" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createConversation()} disabled={creatingConversation || loadingConversations || sending}>New chat</Button>}
        </div>
        <button aria-label={collapsed ? 'Expand AI chat' : 'Collapse AI chat'} onClick={onToggle} className="rounded-md p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-white">
          <ChevronRight className={`h-4 w-4 transition-transform ${collapsed ? '' : 'rotate-180'}`} />
        </button>
      </div>

      {!collapsed && <>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {loadingConversations || loadingMessages ? (
              <div className="flex items-center gap-2 py-4 text-xs text-[#9299AB]"><Loader2 className="h-4 w-4 animate-spin" /> Loading conversation…</div>
            ) : messages.length === 0 ? (
              <div className="max-w-[92%] rounded-xl rounded-tl-sm border border-[#343B4D] bg-[#1B2030] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#A995FF]">AI assistant</p>
                <p className="mt-1.5 text-xs leading-5 text-[#D5D8E2]">Ask a question about the documents linked to this project.</p>
              </div>
            ) : messages.map((message) => (
              <article key={message.id} className={`max-w-[92%] rounded-xl border p-3 ${message.role === 'user' ? 'ml-auto rounded-tr-sm border-[#55448D] bg-[#2A2340]' : 'rounded-tl-sm border-[#343B4D] bg-[#1B2030]'}`}>
                <p className={`text-[10px] font-semibold uppercase tracking-wide ${message.role === 'user' ? 'text-[#C5B7FF]' : 'text-[#A995FF]'}`}>{message.role === 'user' ? 'You' : 'AI assistant'}</p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#E1E3EB]">{message.content}</p>
                {message.role === 'assistant' && (message.sourceChunkIds?.length ?? 0) > 0 && <p className="mt-2 text-[10px] text-[#9299AB]">Used {message.sourceChunkIds?.length} document sections</p>}
              </article>
            ))}
            {pendingQuestion && <>
              <article className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm border border-[#55448D] bg-[#2A2340] p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#C5B7FF]">You</p><p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#E1E3EB]">{pendingQuestion}</p></article>
              <div className="flex items-center gap-2 px-1 text-xs text-[#9299AB]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating an answer from your project documents…</div>
            </>}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="shrink-0 border-t border-[#2B3142] p-4">
          {error && <div role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 p-2.5 text-xs text-rose-200"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{error}</div>}
          {totalDocumentCount > 0 && <p className="mb-2 text-[10px] text-[#9299AB]">{readyDocumentCount} of {totalDocumentCount} linked documents ready for chat</p>}
          <form onSubmit={(event) => void handleSubmit(event)} className="flex items-center gap-2">
            <input
              aria-label="Ask about project documents"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={1000}
              disabled={sending || loadingConversations || loadingMessages || !conversationId}
              placeholder={conversationId ? 'Ask a question about your files…' : 'Start a chat to ask a question…'}
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#343B4D] bg-[#10131B] px-3 text-xs text-[#F5F5FA] placeholder:text-[#777F91] focus:border-[#8B6CFF] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
            <Button type="submit" variant="primary" size="md" disabled={!input.trim() || sending || loadingConversations || loadingMessages || !conversationId} aria-label="Send message">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
          <p className="mt-2 text-[10px] text-[#777F91]">Answers use the processed documents linked to this project.</p>
        </div>
      </>}
    </section>
  );
}
