import {
  ArenaDefinition,
  ArenaObstacle,
  ArenaSession,
  GameState,
  GlobalSettings,
  SpawnPointKey,
} from './types';

export const ARENA_WIDTH = 100;
export const ARENA_HEIGHT = 60;

export function missingPoints(arena: ArenaDefinition): string[] {
  const missing: string[] = [];
  if (!arena.enabled) missing.push('arena desabilitada');
  if (!arena.locations.lobby) missing.push('lobby');
  if (!arena.locations['hider-spawn']) missing.push('hider');
  if (!arena.locations['hunter-spawn']) missing.push('hunter');
  if (!arena.locations['spectator-spawn']) missing.push('spectator');
  return missing;
}

export function isArenaReady(arena: ArenaDefinition): boolean {
  return arena.enabled && missingPoints(arena).length === 0;
}

export function isInsideBounds(arena: ArenaDefinition, x: number, z: number): boolean {
  const a = arena.locations.pos1;
  const b = arena.locations.pos2;
  if (!a || !b) {
    return x >= 2 && x <= ARENA_WIDTH - 2 && z >= 2 && z <= ARENA_HEIGHT - 2;
  }
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minZ = Math.min(a.z, b.z);
  const maxZ = Math.max(a.z, b.z);
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
}

export function clampInsideBounds(arena: ArenaDefinition, x: number, z: number): { x: number; z: number } {
  const a = arena.locations.pos1;
  const b = arena.locations.pos2;
  const minX = a && b ? Math.min(a.x, b.x) + 1 : 2;
  const maxX = a && b ? Math.max(a.x, b.x) - 1 : ARENA_WIDTH - 2;
  const minZ = a && b ? Math.min(a.z, b.z) + 1 : 2;
  const maxZ = a && b ? Math.max(a.z, b.z) - 1 : ARENA_HEIGHT - 2;
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    z: Math.max(minZ, Math.min(maxZ, z)),
  };
}

export function collidesObstacle(obstacles: ArenaObstacle[], x: number, z: number, radius = 1.2): boolean {
  for (const ob of obstacles) {
    if (
      x + radius > ob.x &&
      x - radius < ob.x + ob.w &&
      z + radius > ob.z &&
      z - radius < ob.z + ob.h
    ) {
      return true;
    }
  }
  return false;
}

export function findSafeRandomPoint(arena: ArenaDefinition): { x: number; z: number } {
  const a = arena.locations.pos1;
  const b = arena.locations.pos2;
  const minX = a && b ? Math.min(a.x, b.x) + 2 : 5;
  const maxX = a && b ? Math.max(a.x, b.x) - 2 : ARENA_WIDTH - 5;
  const minZ = a && b ? Math.min(a.z, b.z) + 2 : 5;
  const maxZ = a && b ? Math.max(a.z, b.z) - 2 : ARENA_HEIGHT - 5;

  for (let i = 0; i < 40; i++) {
    const rx = minX + Math.random() * Math.max(1, maxX - minX);
    const rz = minZ + Math.random() * Math.max(1, maxZ - minZ);
    if (!collidesObstacle(arena.obstacles, rx, rz, 1.5)) {
      return { x: rx, z: rz };
    }
  }
  const hSpawn = arena.locations['hider-spawn'];
  return { x: hSpawn?.x ?? 80, z: hSpawn?.z ?? 30 };
}

export function canJoinArena(arena: ArenaDefinition, session: ArenaSession): boolean {
  return (
    isArenaReady(arena) &&
    arena.enabled &&
    (session.state === 'WAITING' || session.state === 'STARTING') &&
    session.players.length < arena.maxPlayers
  );
}

export function canJoinSpectator(
  arena: ArenaDefinition,
  session: ArenaSession,
  settings: GlobalSettings
): boolean {
  if (!isArenaReady(arena) || !arena.enabled) return false;
  if (session.state === 'WAITING' || session.state === 'STARTING') return false;
  if (!settings.spectatorSettings.enabled || !settings.spectatorSettings.allowJoinDuringGame) return false;
  if (!arena.spectatorsAllowJoin) return false;
  if (!settings.spectatorSettings.allowJoinDuringFinalRound && session.round >= arena.rounds) return false;
  const maxSpec = Math.min(arena.spectatorsMax, settings.spectatorSettings.maxSpectatorsPerArena);
  return session.spectators.length < maxSpec;
}

export function selectBestArena(
  arenas: ArenaDefinition[],
  sessions: Record<string, ArenaSession>,
  settings: GlobalSettings,
  excludeArenaId?: string
): string | null {
  const poolFilter = (a: ArenaDefinition) => !excludeArenaId || a.id !== excludeArenaId;

  const joinable = arenas.filter((a) => {
    const s = sessions[a.id];
    return poolFilter(a) && s && canJoinArena(a, s);
  });

  if (joinable.length === 0) {
    const specChoices = arenas.filter((a) => {
      const s = sessions[a.id];
      return poolFilter(a) && s && canJoinSpectator(a, s, settings);
    });
    if (specChoices.length === 0) return null;
    return specChoices[Math.floor(Math.random() * specChoices.length)].id;
  }

  const occupied = joinable.filter((a) => sessions[a.id].players.length > 0);
  const pool = occupied.length > 0 ? occupied : joinable;
  const maxCount = Math.max(...pool.map((a) => sessions[a.id].players.length));
  const preferred = pool.filter((a) => sessions[a.id].players.length === maxCount);
  return preferred[Math.floor(Math.random() * preferred.length)].id;
}

export function resolveEscondePlaceholders(
  text: string,
  sessions: Record<string, ArenaSession>,
  playerName = 'NoteDarck',
  currentArenaId = ''
): string {
  let out = text
    .replaceAll('%player%', playerName)
    .replaceAll('%arena%', currentArenaId);

  out = out.replace(/%esconde_players_([a-zA-Z0-9_-]+)%/g, (_match, arenaKey: string) => {
    const targetKey = arenaKey.toLowerCase();
    const matchSession = Object.values(sessions).find(
      (s) => s.arenaId.toLowerCase() === targetKey
    );
    return String(matchSession ? matchSession.players.length : 0);
  });

  return out;
}

export function stateLabel(state: GameState): string {
  switch (state) {
    case 'WAITING':
      return 'Aguardando';
    case 'STARTING':
      return 'Iniciando';
    case 'ROLE_SELECTION':
      return 'Sorteio';
    case 'HIDING':
      return 'Escondendo';
    case 'HUNTING':
      return 'Procurando';
    case 'ROUND_ENDING':
      return 'Próxima rodada';
    case 'GAME_ENDING':
      return 'Finalizando';
  }
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMessage(
  settings: GlobalSettings,
  key: string,
  vars: Record<string, string | number> = {}
): string {
  let text = settings.messages[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`%${k}%`, String(v));
  }
  const prefix = settings.messages.prefix ?? '';
  return `${prefix}${text}`;
}

const MC_COLORS: Record<string, string> = {
  '0': '#000000',
  '1': '#0000AA',
  '2': '#00AA00',
  '3': '#00AAAA',
  '4': '#AA0000',
  '5': '#AA00AA',
  '6': '#FFAA00',
  '7': '#AAAAAA',
  '8': '#64748B',
  '9': '#5555FF',
  a: '#55FF55',
  b: '#55FFFF',
  c: '#FF5555',
  d: '#FF55FF',
  e: '#FFFF55',
  f: '#F8FAFC',
};

export interface ColoredSegment {
  text: string;
  color: string;
  bold: boolean;
}

export function parseMinecraftText(input: string): ColoredSegment[] {
  const segments: ColoredSegment[] = [];
  let currentColor = '#E2E8F0';
  let currentBold = false;
  let buffer = '';

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if ((ch === '&' || ch === '§') && i + 1 < input.length) {
      const code = input[i + 1].toLowerCase();
      if (MC_COLORS[code] || code === 'l' || code === 'r') {
        if (buffer) {
          segments.push({ text: buffer, color: currentColor, bold: currentBold });
          buffer = '';
        }
        if (code === 'r') {
          currentColor = '#E2E8F0';
          currentBold = false;
        } else if (code === 'l') {
          currentBold = true;
        } else if (MC_COLORS[code]) {
          currentColor = MC_COLORS[code];
        }
        i++;
        continue;
      }
    }
    buffer += ch;
  }

  if (buffer) {
    segments.push({ text: buffer, color: currentColor, bold: currentBold });
  }

  return segments;
}

export function stripMinecraftCodes(input: string): string {
  return input.replace(/[&§][0-9a-fklmnor]/gi, '');
}

export function resolveSpawnKey(raw: string): SpawnPointKey | null {
  switch (raw.toLowerCase()) {
    case 'lobby':
      return 'lobby';
    case 'hider':
    case 'escondedor':
    case 'escondidos':
      return 'hider-spawn';
    case 'hunter':
    case 'procurador':
    case 'procuradores':
      return 'hunter-spawn';
    case 'spectator':
    case 'espectador':
      return 'spectator-spawn';
    case 'exit':
    case 'saida':
    case 'spawn':
      return 'exit';
    case 'pos1':
      return 'pos1';
    case 'pos2':
      return 'pos2';
    default:
      return null;
  }
}

export function createInitialSession(arena: ArenaDefinition): ArenaSession {
  return {
    arenaId: arena.id,
    state: 'WAITING',
    round: 0,
    remainingSeconds: 0,
    hiderWins: 0,
    hunterWins: 0,
    nextRoundHunterId: null,
    players: [],
    spectators: [],
    roulette: null,
    particles: [],
    titleBanner: null,
    actionBar: '',
  };
}
