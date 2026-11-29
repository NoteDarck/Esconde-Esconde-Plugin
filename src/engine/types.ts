export type GameState =
  | 'WAITING'
  | 'STARTING'
  | 'ROLE_SELECTION'
  | 'HIDING'
  | 'HUNTING'
  | 'ROUND_ENDING'
  | 'GAME_ENDING';

export type PlayerRole = 'HIDER' | 'HUNTER';

export type EntryResult = 'JOINED' | 'SPECTATOR' | 'SAME_ARENA' | 'BUSY' | 'INVALID';

export type SpawnPointKey =
  | 'lobby'
  | 'hider-spawn'
  | 'hunter-spawn'
  | 'spectator-spawn'
  | 'exit'
  | 'pos1'
  | 'pos2';

export interface ArenaLocation {
  world: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export type NametagVisibilityMode = 'never' | 'hideForOtherTeams';

export interface ArenaMechanics {
  translocation: boolean;
  fireworks: boolean;
  catchByDamage: boolean;
  disableLocatorBar: boolean;
  hideNametags: boolean;
  nametagVisibility: NametagVisibilityMode;
}

export interface ArenaObstacle {
  id: string;
  label: string;
  x: number;
  z: number;
  w: number;
  h: number;
  kind: 'wall' | 'desk' | 'pillar' | 'cover';
}

export interface ArenaDefinition {
  id: string;
  enabled: boolean;
  minPlayers: number;
  maxPlayers: number;
  hunters: number;
  autoStart: boolean;
  autoStartSeconds: number;
  rounds: number;
  preparationSeconds: number;
  roundSeconds: number;
  betweenRoundsSeconds: number;
  hiderHits: number;
  fireworkIntervalSeconds: number;
  spectatorsAllowJoin: boolean;
  spectatorsMax: number;
  mechanics: ArenaMechanics;
  locations: Partial<Record<SpawnPointKey, ArenaLocation>>;
  obstacles: ArenaObstacle[];
}

export interface RoleRouletteConfig {
  enabled: boolean;
  durationTicks: number;
  intervalTicks: number;
  revealTicks: number;
}

export interface SpectatorSettings {
  enabled: boolean;
  allowJoinDuringGame: boolean;
  allowJoinDuringFinalRound: boolean;
  allowJoinWhenArenaFull: boolean;
  maxSpectatorsPerArena: number;
}

export interface GlobalSettings {
  clearInventoryOnJoin: boolean;
  restorePlayersAfterGame: boolean;
  joinCooldownSeconds: number;
  roleRoulette: RoleRouletteConfig;
  spectatorSettings: SpectatorSettings;
  messages: Record<string, string>;
}

export interface ItemDefinition {
  id: string;
  enabled: boolean;
  material: string;
  amount: number;
  name: string;
  lore?: string[];
  slot?: number;
  allowMove?: boolean;
  allowDrop?: boolean;
  click?: string;
  glow?: boolean;
  color?: string;
  enchantments?: Record<string, number>;
  actions?: string[];
}

export interface SimPlayer {
  id: string;
  name: string;
  isHuman: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingAngle: number;
  role: PlayerRole | null;
  isSpectator: boolean;
  hitsRemaining: number;
  maxHits: number;
  translocationsUsed: number;
  fireworksRemaining: number;
  fireworkTimerSeconds: number;
  glowing: boolean;
  blinded: boolean;
  lastHitAt: number;
  aiTargetX?: number;
  aiTargetZ?: number;
  aiTimer?: number;
}

export interface ArenaParticle {
  id: string;
  x: number;
  z: number;
  color: string;
  radius: number;
  alpha: number;
  kind: 'firework' | 'translocate' | 'hit' | 'knockback';
  createdAt: number;
}

export interface RouletteState {
  active: boolean;
  ticksElapsed: number;
  totalTicks: number;
  revealTicksLeft: number;
  phase: 'SPINNING' | 'REVEALED';
  centerIsHunter: boolean;
}

export interface ArenaSession {
  arenaId: string;
  state: GameState;
  round: number;
  remainingSeconds: number;
  hiderWins: number;
  hunterWins: number;
  nextRoundHunterId: string | null;
  players: SimPlayer[];
  spectators: SimPlayer[];
  roulette: RouletteState | null;
  particles: ArenaParticle[];
  titleBanner: { title: string; subtitle: string; expiresAt: number } | null;
  actionBar: string;
}

export interface ConsoleLogEntry {
  id: string;
  timestamp: string;
  source: 'PLUGIN' | 'COMMAND' | 'ARENA' | 'ACTION';
  arenaId?: string;
  text: string;
}
