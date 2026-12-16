'use client';

import { env } from '@/lib/env';
import {
  getMockDocumentsStore,
  saveMockDocumentsStore,
} from '@/lib/mock-data';
import { websocketService } from '@/services/websocket.service';
import { DocumentItem, WebSocketDocumentEvent } from '@/types';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

interface DocumentRealtimeContextValue {
  isConnected: boolean;
  lastEvent: WebSocketDocumentEvent | null;
  applyEventToDocument: (doc: DocumentItem, event: WebSocketDocumentEvent) => DocumentItem;
  subscribe: (handler: (event: WebSocketDocumentEvent) => void) => () => void;
}

const DocumentRealtimeContext =
  createContext<DocumentRealtimeContextValue | null>(null);

export function applyDocumentEvent(
  doc: DocumentItem,
  event: WebSocketDocumentEvent,
): DocumentItem {
  if (doc.id !== event.fileId) {
    return doc;
  }

  const now = new Date().toISOString();
  return {
    ...doc,
    status: event.status,
    errorMessage:
      event.errorMessage !== undefined ? event.errorMessage : doc.errorMessage,
    updatedAt: now,
    processedAt:
      event.status === 'processed' ? (doc.processedAt ?? now) : doc.processedAt,
    progress: {
      processingStage:
        event.processingStage ?? doc.progress.processingStage,
      totalChunks:
        event.totalChunks !== undefined
          ? event.totalChunks
          : doc.progress.totalChunks,
      processedChunks:
        event.processedChunks !== undefined
          ? event.processedChunks
          : doc.progress.processedChunks,
      updatedAt: now,
    },
  };
}

export function DocumentRealtimeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<WebSocketDocumentEvent | null>(
    null,
  );

  useEffect(() => {
    websocketService.connect();
    const unsubConn = websocketService.subscribeConnection(setIsConnected);
    const unsubEvents = websocketService.subscribe((event) => {
      setLastEvent(event);
      if (env.useMockApi) {
        const docs = getMockDocumentsStore().map((doc) =>
          applyDocumentEvent(doc, event),
        );
        saveMockDocumentsStore(docs);
      }
    });

    // Subtle mock progression for active jobs when running in mock mode without WS URL
    let simTimer: ReturnType<typeof setInterval> | null = null;
    if (env.useMockApi && !env.wsBaseUrl) {
      setIsConnected(true);
      simTimer = setInterval(() => {
        const docs = getMockDocumentsStore();
        const active = docs.find(
          (d) =>
            d.status === 'queued' ||
            d.status === 'processing' ||
            d.status === 'parsed',
        );
        if (!active) {
          return;
        }

        let nextEvent: WebSocketDocumentEvent | null = null;
        if (active.status === 'queued') {
          nextEvent = {
            fileId: active.id,
            status: 'processing',
            processingStage: 'parsing',
            processedChunks: 0,
            totalChunks: 0,
          };
        } else if (
          active.status === 'processing' &&
          active.progress.processingStage === 'parsing'
        ) {
          nextEvent = {
            fileId: active.id,
            status: 'parsed',
            processingStage: 'chunking',
            processedChunks: 0,
            totalChunks: 24,
          };
        } else if (active.status === 'parsed') {
          nextEvent = {
            fileId: active.id,
            status: 'processing',
            processingStage: 'embedding',
            processedChunks: 8,
            totalChunks: active.progress.totalChunks || 24,
          };
        } else if (
          active.status === 'processing' &&
          active.progress.processingStage === 'embedding'
        ) {
          const total = active.progress.totalChunks || 24;
          const nextCount = Math.min(total, active.progress.processedChunks + 11);
          const done = nextCount >= total;
          nextEvent = {
            fileId: active.id,
            status: done ? 'processed' : 'processing',
            processingStage: done ? 'completed' : 'embedding',
            processedChunks: nextCount,
            totalChunks: total,
          };
        }

        if (nextEvent) {
          websocketService.emitMockEvent(nextEvent);
        }
      }, 4500);
    }

    return () => {
      unsubConn();
      unsubEvents();
      if (simTimer) {
        clearInterval(simTimer);
      }
      websocketService.disconnect();
    };
  }, []);

  const subscribe = useCallback(
    (handler: (event: WebSocketDocumentEvent) => void) =>
      websocketService.subscribe(handler),
    [],
  );

  return (
    <DocumentRealtimeContext.Provider
      value={{
        isConnected,
        lastEvent,
        applyEventToDocument: applyDocumentEvent,
        subscribe,
      }}
    >
      {children}
    </DocumentRealtimeContext.Provider>
  );
}

export function useDocumentRealtime(): DocumentRealtimeContextValue {
  const ctx = useContext(DocumentRealtimeContext);
  if (!ctx) {
    throw new Error(
      'useDocumentRealtime must be used inside DocumentRealtimeProvider',
    );
  }
  return ctx;
}
