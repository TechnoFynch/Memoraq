import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ACCESS_TOKEN_COOKIE } from '@/common/constants/auth.constants.js';

@WebSocketGateway()
export class WebsocketGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly config: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  afterInit(server: Server) {
    server.engine.opts.cors = {
      origin: this.config.get<string>('app.frontendUrl'),
      credentials: true,
    };
    console.log('WebSocket initialized');
  }

  async handleConnection(client: Socket) {
    const token = this.readCookie(client.handshake.headers.cookie) ?? client.handshake.auth?.token;
    if (typeof token !== 'string') {
      client.disconnect(true);
      return;
    }
    try {
      const user = await this.jwtService.verifyAsync<{ id: string }>(token);
      if (!user.id) throw new Error('Token has no user id');
      await client.join(this.userRoom(user.id));
    } catch {
      client.disconnect(true);
    }
  }

  private readCookie(cookieHeader: string | undefined): string | undefined {
    if (!cookieHeader) return undefined;
    const prefix = `${ACCESS_TOKEN_COOKIE}=`;
    const pair = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
    if (!pair) return undefined;
    try {
      return decodeURIComponent(pair.slice(prefix.length));
    } catch {
      return undefined;
    }
  }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
  }

  emitDocumentUpdate(userId: string, update: {
    fileId: string;
    status: string;
    processingStage?: string;
    totalChunks?: number;
    processedChunks?: number;
    errorMessage?: string | null;
  }) {
    this.server?.to(this.userRoom(userId)).emit('document:update', update);
  }

  private userRoom(userId: string) {
    return `user:${userId}`;
  }
}
