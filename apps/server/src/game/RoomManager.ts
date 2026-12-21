import type { AdminLiveRoomSummary } from '@regele/shared';
import type { ICatalogRepository } from '../db/index.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';
import { GameRoom, type RoomEventCallbacks } from './GameRoom.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 45 * 60 * 1000;

export class RoomManager {
  private readonly rooms = new Map<string, GameRoom>();
  private readonly socketRoomMap = new Map<string, string>();
  private readonly cleanupInterval: ReturnType<typeof setInterval>;

  constructor(
    private readonly catalog: ICatalogRepository,
    private readonly resolver: AudioPreviewResolver,
    private readonly callbacks: RoomEventCallbacks
  ) {
    this.cleanupInterval = setInterval(() => this.pruneIdleRooms(), 5 * 60 * 1000);
    this.cleanupInterval.unref?.();
  }

  public createRoom(): GameRoom {
    const code = this.generateUniqueCode();
    const room = new GameRoom(code, this.catalog, this.resolver, this.callbacks);
    this.rooms.set(code, room);
    return room;
  }

  public getRoom(code: string): GameRoom | null {
    return this.rooms.get(code.trim().toUpperCase()) ?? null;
  }

  public bindSocket(socketId: string, roomCode: string) {
    this.socketRoomMap.set(socketId, roomCode);
  }

  public unbindSocket(socketId: string) {
    this.socketRoomMap.delete(socketId);
  }

  public getRoomForSocket(socketId: string): GameRoom | null {
    const code = this.socketRoomMap.get(socketId);
    if (!code) return null;
    return this.rooms.get(code) ?? null;
  }

  public handleDisconnect(socketId: string) {
    const code = this.socketRoomMap.get(socketId);
    if (!code) return;
    this.socketRoomMap.delete(socketId);
    const room = this.rooms.get(code);
    if (!room) return;
    room.disconnectSocket(socketId);
  }

  public handleLeave(socketId: string) {
    const code = this.socketRoomMap.get(socketId);
    if (!code) return;
    this.socketRoomMap.delete(socketId);
    const room = this.rooms.get(code);
    if (!room) return;
    room.leavePlayer(socketId);
    if (room.getPlayerCount() === 0) {
      room.destroy();
      this.rooms.delete(code);
    }
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public listActiveRoomsSummary(): AdminLiveRoomSummary[] {
    return Array.from(this.rooms.values())
      .map((r) => r.getAdminSummary())
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  public destroyAll() {
    clearInterval(this.cleanupInterval);
    for (const r of this.rooms.values()) r.destroy();
    this.rooms.clear();
    this.socketRoomMap.clear();
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  private pruneIdleRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (
        (room.getConnectedCount() === 0 && now - room.lastActivityAt > 10 * 60 * 1000) ||
        now - room.lastActivityAt > ROOM_IDLE_TTL_MS
      ) {
        room.destroy();
        this.rooms.delete(code);
        for (const [sockId, mappedCode] of this.socketRoomMap.entries()) {
          if (mappedCode === code) this.socketRoomMap.delete(sockId);
        }
      }
    }
  }
}
