'use client';

import { Button } from '@/components/ui/Button';
import { getUserFacingErrorMessage } from '@/lib/user-facing-errors';
import { aiChatService } from '@/services/ai-chat.service';
import { documentsService } from '@/services/documents.service';
import { ChatConversation, ChatMessage, DocumentItem } from '@/types';
import { AlertCircle, BookOpen, ChevronRight, Download, FileText, Loader2, MessageSquare, Plus, Send, X } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';

interface ProjectChatPanelProps {
  projectId: string;
  readyDocumentCount: number;
  failedDocumentCount: number;
  documents: DocumentItem[];
  totalDocumentCount: number;
  collapsed: boolean;
  onToggle: () => void;
  panelClass: string;
}

export function ProjectChatPanel({
  projectId,
  readyDocumentCount,
  failedDocumentCount,
  documents,
  totalDocumentCount,
  collapsed,
  onToggle,
  panelClass,
}: ProjectChatPanelProps) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [selectedDocuments, setSelectedDocuments] = useState<DocumentItem[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [pendingStage, setPendingStage] = useState('Submitting your request');
  const [pendingPercent, setPendingPercent] = useState(0);
  const [pendingJobId, setPendingJobId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [sourceMessage, setSourceMessage] = useState<ChatMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeJobRef = useRef<{ conversationId: string; jobId: string } | null>(null);

  useEffect(() => {
    if (!sourceMessage) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setSourceMessage(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sourceMessage]);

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
    setSourceMessage(null);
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
        if (!disposed) {
          void aiChatService.getRecoverableMessageJob(conversationId).then((job) => {
            if (disposed || !job) return;
            if (job.result) {
              void aiChatService.getConversation(conversationId).then((fresh) => {
                if (!disposed) setMessages(fresh?.messages ?? conversation?.messages ?? []);
              }).catch(() => undefined);
              return;
            }
            if (job.status !== 'waiting' && job.status !== 'active' && job.status !== 'delayed') return;
            activeJobRef.current = { conversationId, jobId: job.jobId };
            setPendingJobId(job.jobId);
            setPendingQuestion(job.query ?? '');
            setPendingStage(typeof job.progress === 'object' && job.progress?.stage ? job.progress.stage : 'Working on your request');
            setPendingPercent(typeof job.progress === 'object' ? job.progress?.percent ?? 0 : 0);
            setSending(true);
            void (async () => {
              try {
                let result = job.result;
                while (!result) {
                  await new Promise((resolve) => window.setTimeout(resolve, 1500));
                  const status = await aiChatService.getMessageJob(conversationId, job.jobId);
                  if (disposed) return;
                  if (typeof status.progress === 'object' && status.progress) {
                    setPendingStage(status.progress.stage ?? 'Working on your request');
                    setPendingPercent(status.progress.percent ?? 0);
                  }
                  if (status.status === 'failed') throw new Error(status.error || 'Chat generation failed. Please try again.');
                  if (status.status === 'completed') result = status.result;
                }
                if (!result) throw new Error('The chat job completed without a response.');
                const fresh = await aiChatService.getConversation(conversationId);
                if (!disposed) setMessages(fresh?.messages ?? [...(conversation?.messages ?? []), result.userMessage, result.assistantMessage]);
              } catch (resumeError) {
                if (!disposed) setError(getUserFacingErrorMessage(resumeError, 'We couldn’t restore the pending answer.'));
              } finally {
                if (!disposed) {
                  setPendingQuestion(null);
                  setPendingJobId(null);
                  setSending(false);
                  activeJobRef.current = null;
                }
              }
            })();
          }).catch(() => undefined);
        }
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
    setPendingStage('Request queued');
    setPendingPercent(0);
    setError(null);
    try {
      const { jobId } = await aiChatService.sendMessage(conversationId, question, selectedDocuments.map((document) => document.id));
      activeJobRef.current = { conversationId, jobId };
      setPendingJobId(jobId);
      let result: Awaited<ReturnType<typeof aiChatService.getMessageJob>>['result'];
      while (!result) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        const job = await aiChatService.getMessageJob(conversationId, jobId);
        if (typeof job.progress === 'object' && job.progress) {
          setPendingStage(job.progress.stage ?? 'Working on your request');
          setPendingPercent(job.progress.percent ?? 0);
        } else if (job.status === 'active') {
          setPendingStage('Working on your request');
        }
        if (job.status === 'failed') throw new Error(job.error || 'Chat generation failed. Please try again.');
        if (job.status === 'completed') {
          if (!job.result) throw new Error('The chat job completed without a response.');
          result = job.result;
        }
      }
      if (!result) throw new Error('The chat job ended without a response.');
      setMessages((current) => [...current, result.userMessage, result.assistantMessage]);
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === conversationId
            ? { ...conversation, messageCount: conversation.messageCount + 2, updatedAt: result.assistantMessage.createdAt }
            : conversation,
        ).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      );
      setInput('');
      setSelectedDocuments([]);
      setMentionOpen(false);
      setPendingQuestion(null);
      setPendingPercent(100);
      setPendingJobId(null);
      setCancelling(false);
    } catch (sendError) {
      setPendingQuestion(null);
      setError(getUserFacingErrorMessage(sendError, 'We couldn’t get an answer. Please try again.'));
    } finally {
      setSending(false);
      activeJobRef.current = null;
      setPendingJobId(null);
      setCancelling(false);
    }
  };

  const stopRequest = async () => {
    const active = activeJobRef.current;
    if (!active || cancelling) return;
    setCancelling(true);
    setPendingStage('Stopping request…');
    try {
      await aiChatService.cancelMessageJob(active.conversationId, active.jobId);
    } catch (cancelError) {
      setCancelling(false);
      setError(getUserFacingErrorMessage(cancelError, 'We couldn’t stop this request.'));
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    const mention = value.match(/(?:^|\s)@([^\s@]*)$/);
    setMentionOpen(Boolean(mention));
    setMentionQuery(mention?.[1] ?? '');
  };

  const chooseDocument = (document: DocumentItem) => {
    if (document.status !== 'processed') return;
    const mention = input.match(/(?:^|\s)@([^\s@]*)$/);
    const replacement = `@${document.name} `;
    const nextInput = mention ? input.slice(0, mention.index) + (mention[0].startsWith(' ') ? ' ' : '') + replacement : `${input}${replacement}`;
    setInput(nextInput);
    setSelectedDocuments((current) => current.some((item) => item.id === document.id) ? current : [...current, document]);
    setMentionOpen(false);
    setMentionQuery('');
  };

  const matchingDocuments = documents.filter((document) => document.name.toLowerCase().includes(mentionQuery.toLowerCase()));

  const downloadGeneratedFile = async (id: string, name: string) => {
    try {
      const blob = await documentsService.download(id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(getUserFacingErrorMessage(downloadError, 'We couldn’t download the generated file.'));
    }
  };

  return <>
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
            ) : !conversationId ? (
              <div className="rounded-xl border border-dashed border-[#3B4359] p-5 text-center">
                <p className="text-xs text-[#9299AB]">Start a conversation when you’re ready. Your project documents will be available after processing.</p>
                <Button className="mt-3" variant="primary" size="sm" onClick={() => void createConversation()} disabled={creatingConversation}>Start chat</Button>
              </div>
            ) : messages.length === 0 ? (
              <div className="max-w-[92%] rounded-xl rounded-tl-sm border border-[#343B4D] bg-[#1B2030] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#A995FF]">AI assistant</p>
                <p className="mt-1.5 text-xs leading-5 text-[#D5D8E2]">Ask a question about the documents linked to this project.</p>
              </div>
            ) : messages.map((message) => (
              <article key={message.id} className={`max-w-[92%] rounded-xl border p-3 ${message.role === 'user' ? 'ml-auto rounded-tr-sm border-[#55448D] bg-[#2A2340]' : 'rounded-tl-sm border-[#343B4D] bg-[#1B2030]'}`}>
                <p className={`text-[10px] font-semibold uppercase tracking-wide ${message.role === 'user' ? 'text-[#C5B7FF]' : 'text-[#A995FF]'}`}>{message.role === 'user' ? 'You' : 'AI assistant'}</p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#E1E3EB]">{message.content}</p>
                {message.role === 'assistant' && message.generatedFile && <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#55448D] bg-[#2A2340]/70 px-3 py-2 text-[11px] font-medium text-[#D7CEFF]"><FileText className="h-4 w-4 shrink-0" /><Link href={`/documents/${message.generatedFile.id}`} className="min-w-0 truncate hover:underline">{message.generatedFile.name}</Link><button type="button" onClick={() => void downloadGeneratedFile(message.generatedFile!.id, message.generatedFile!.name)} className="ml-auto inline-flex shrink-0 items-center gap-1 text-[10px] text-[#B8A8FF] hover:text-white"><Download className="h-3 w-3" /> Download</button></div>}
                {message.role === 'assistant' && message.sources && message.sources.length > 0 && <button type="button" onClick={() => setSourceMessage(message)} className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[#3B4359] px-2 py-1.5 text-[10px] font-medium text-[#C7B9FF] hover:border-[#7663C7] hover:bg-[#26213A]" aria-label={`View ${message.sources.length} sources`}><BookOpen className="h-3.5 w-3.5" /> View sources <span className="text-[#9299AB]">({message.sources.length})</span></button>}
              </article>
            ))}
            {pendingQuestion && <>
              <article className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm border border-[#55448D] bg-[#2A2340] p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#C5B7FF]">You</p><p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#E1E3EB]">{pendingQuestion}</p></article>
              <div role="status" aria-live="polite" className="flex items-start gap-2 rounded-lg border border-[#55448D]/50 bg-[#2A2340]/40 px-3 py-2 text-xs text-[#D7CEFF]"><Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" /><div className="min-w-0 flex-1"><p className="font-medium">{pendingStage}{pendingPercent > 0 ? ` · ${pendingPercent}%` : ''}</p><p className="mt-0.5 text-[10px] text-[#B9B0D9]">Long requests can take a few minutes. Memoraq is still working on it.</p></div>{pendingJobId && <button type="button" onClick={() => void stopRequest()} disabled={cancelling} className="shrink-0 rounded-md border border-[#675A91] px-2 py-1 text-[10px] font-semibold hover:bg-[#3A3155] disabled:opacity-60">{cancelling ? 'Stopping…' : 'Stop'}</button>}</div>
            </>}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="shrink-0 border-t border-[#2B3142] p-4">
          {error && <div role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 p-2.5 text-xs text-rose-200"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{error}</div>}
          {totalDocumentCount > 0 && <p className="mb-2 text-[10px] text-[#9299AB]">{readyDocumentCount} of {totalDocumentCount} linked documents ready for chat</p>}
          {readyDocumentCount === 0 && (failedDocumentCount > 0 ? <p className="mb-2 text-xs text-rose-200">{failedDocumentCount} linked document{failedDocumentCount === 1 ? ' has' : 's have'} failed processing. Retry from the document details page before chatting.</p> : <p className="mb-2 text-xs text-amber-200">Chat becomes available once a project document finishes processing. Upload a document or wait for processing to complete.</p>)}
          {selectedDocuments.length > 0 && <div className="mb-2 flex flex-wrap items-center gap-1.5"><span className="text-[10px] text-[#9299AB]">Only use:</span>{selectedDocuments.map((document) => <button key={document.id} type="button" onClick={() => setSelectedDocuments((current) => current.filter((item) => item.id !== document.id))} className="max-w-full truncate rounded-full border border-[#55448D] bg-[#2A2340] px-2 py-1 text-[10px] text-[#D7CEFF] hover:bg-[#392E59]" title={`Remove ${document.name} from context`}>{document.name} ×</button>)}</div>}
          <form onSubmit={(event) => void handleSubmit(event)} className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                aria-label="Ask about project documents"
                value={input}
                onChange={(event) => handleInputChange(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape') setMentionOpen(false); }}
                maxLength={1000}
                disabled={sending || loadingConversations || loadingMessages || !conversationId || readyDocumentCount === 0}
                placeholder={conversationId ? 'Ask a question; type @ to choose files…' : 'Start a chat to ask a question…'}
                className="h-10 w-full min-w-0 rounded-lg border border-[#343B4D] bg-[#10131B] px-3 text-xs text-[#F5F5FA] placeholder:text-[#777F91] focus:border-[#8B6CFF] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              {mentionOpen && <div className="absolute bottom-full left-0 z-20 mb-2 max-h-56 w-full overflow-y-auto rounded-lg border border-[#3B4359] bg-[#151A26] p-1.5 shadow-xl"><p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#9299AB]">Use only selected files</p>{matchingDocuments.length === 0 ? <p className="px-2 py-3 text-xs text-[#9299AB]">No matching project files</p> : matchingDocuments.map((document) => <button key={document.id} type="button" disabled={document.status !== 'processed'} onClick={() => chooseDocument(document)} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-xs text-[#E1E3EB] hover:bg-[#22283A] disabled:cursor-not-allowed disabled:opacity-50"><span className="truncate">{document.name}</span><span className="shrink-0 text-[10px] text-[#9299AB]">{document.status === 'processed' ? 'Ready' : document.status}</span></button>)}</div>}
            </div>
            <Button type="submit" variant="primary" size="md" disabled={!input.trim() || sending || loadingConversations || loadingMessages || !conversationId || readyDocumentCount === 0} aria-label="Send message">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
          <p className="mt-2 text-[10px] text-[#777F91]">{selectedDocuments.length ? 'The AI will answer using only the selected files.' : 'Answers use the processed documents linked to this project.'}</p>
        </div>
      </>}
    </section>
    {sourceMessage?.sources && <div className="absolute inset-0 z-[60] rounded-xl bg-black/45" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSourceMessage(null); }}>
      <aside role="dialog" aria-modal="true" aria-label="Message sources" className="absolute inset-y-0 right-0 flex h-full w-full max-w-md flex-col overflow-hidden rounded-xl border border-[#2B3142] bg-[#151A26] shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#2B3142] px-4"><div><h2 className="text-sm font-semibold text-[#F5F5FA]">Sources</h2><p className="text-[10px] text-[#9299AB]">{sourceMessage.sources.length} passages used for this answer</p></div><button type="button" onClick={() => setSourceMessage(null)} aria-label="Close sources" className="rounded-md p-1.5 text-[#9299AB] hover:bg-[#22283A] hover:text-white"><X className="h-4 w-4" /></button></header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">{sourceMessage.sources.map((source, index) => <article key={`${source.id}-${index}`} className="rounded-lg border border-[#343B4D] bg-[#1B2030] p-3"><Link onClick={() => setSourceMessage(null)} href={`/documents/${source.documentId}`} className="text-xs font-semibold text-[#B8A8FF] hover:underline">{source.documentName}{source.headingPath ? ` · ${source.headingPath}` : ''}</Link><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#C4C9D6]">{source.content}</p></article>)}</div>
      </aside>
    </div>}
  </>;
}
