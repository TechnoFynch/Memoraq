import { getAccessToken } from '@/lib/auth';
import { env } from '@/lib/env';
import { WebSocketDocumentEvent } from '@/types';
import { io, Socket } from 'socket.io-client';

type DocumentEventListener = (event: WebSocketDocumentEvent) => void;
type ConnectionListener = (connected: boolean) => void;

const DOCUMENT_EVENTS = [
  'document:update',
  'document:status',
  'document:progress',
] as const;

class WebSocketService {
  private socket: Socket | null = null;
  private listeners = new Set<DocumentEventListener>();
  private connectionListeners = new Set<ConnectionListener>();
  private isConnected = false;

  connect(): void {
    if (typeof window === 'undefined' || !env.wsBaseUrl) {
      return;
    }
    if (this.socket?.connected || this.socket?.active) {
      return;
    }

    const token = getAccessToken();

    const socket = io(env.wsBaseUrl, {
      auth: token ? { token } : undefined,
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30_000,
    });

    this.socket = socket;

    socket.on('connect', () => {
      this.setConnected(true);
    });

    socket.on('disconnect', () => {
      this.setConnected(false);
    });

    socket.on('connect_error', () => {
      this.setConnected(false);
    });

    const handleEvent = (payload: unknown) => {
      if (
        payload &&
        typeof payload === 'object' &&
        'fileId' in payload &&
        typeof (payload as WebSocketDocumentEvent).fileId === 'string'
      ) {
        const event = payload as WebSocketDocumentEvent;
        this.listeners.forEach((listener) => listener(event));
      }
    };

    for (const eventName of DOCUMENT_EVENTS) {
      socket.on(eventName, handleEvent);
    }
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.setConnected(false);
  }

  subscribe(listener: DocumentEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeConnection(listener: ConnectionListener): () => void {
    this.connectionListeners.add(listener);
    listener(this.isConnected);
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  emitMockEvent(event: WebSocketDocumentEvent): void {
    this.listeners.forEach((listener) => listener(event));
  }

  private setConnected(value: boolean): void {
    this.isConnected = value;
    this.connectionListeners.forEach((listener) => listener(value));
  }
}

export const websocketService = new WebSocketService();
