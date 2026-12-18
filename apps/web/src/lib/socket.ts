import { io, type Socket } from 'socket.io-client';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
  }
  return socketInstance;
}

export interface StoredSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  playerName: string;
  avatar: string;
}

const SESSION_KEY = 'regele_manelelor_session_v1';
const PROFILE_KEY = 'regele_manelelor_profile_v1';

export function saveSession(session: StoredSession) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ playerName: session.playerName, avatar: session.avatar })
    );
  } catch {}
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function saveProfile(playerName: string, avatar: string) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ playerName, avatar }));
  } catch {}
}

export function loadSavedProfile(): { playerName: string; avatar: string } {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { playerName: '', avatar: 'av1:m:1:0:1:0' };
    return JSON.parse(raw) as { playerName: string; avatar: string };
  } catch {
    return { playerName: '', avatar: 'av1:m:1:0:1:0' };
  }
}
