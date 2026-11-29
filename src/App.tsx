import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArenaDefinition,
  ArenaSession,
  ConsoleLogEntry,
  GlobalSettings,
  ItemDefinition,
  PlayerRole,
  SimPlayer,
} from './engine/types';
import {
  BOT_NAMES,
  DEFAULT_ARENAS,
  DEFAULT_ITEMS,
  DEFAULT_SETTINGS,
} from './engine/defaults';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  canJoinArena,
  canJoinSpectator,
  clampInsideBounds,
  collidesObstacle,
  createInitialSession,
  findSafeRandomPoint,
  formatMessage,
  formatTime,
  isArenaReady,
  isInsideBounds,
  missingPoints,
  resolveEscondePlaceholders,
  resolveSpawnKey,
  selectBestArena,
  stateLabel,
} from './engine/pluginLogic';
import { soundEngine } from './engine/sound';
import { ArenaSimulator } from './components/ArenaSimulator';
import { ArenaManagerView } from './components/ArenaManagerView';
import { ItemsConfigView } from './components/ItemsConfigView';
import { CommandConsoleView } from './components/CommandConsoleView';

type AppTab = 'simulator' | 'arenas' | 'config' | 'console';

function nowStamp(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function makeBot(arena: ArenaDefinition, index: number): SimPlayer {
  const lobby = arena.locations.lobby ?? { x: 50, z: 30 };
  const name = BOT_NAMES[index % BOT_NAMES.length] + (index >= BOT_NAMES.length ? `_${index}` : '');
  return {
    id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    isHuman: false,
    x: lobby.x + (Math.random() - 0.5) * 8,
    z: lobby.z + (Math.random() - 0.5) * 8,
    vx: 0,
    vz: 0,
    facingAngle: Math.random() * Math.PI * 2,
    role: null,
    isSpectator: false,
    hitsRemaining: arena.hiderHits,
    maxHits: arena.hiderHits,
    translocationsUsed: 0,
    fireworksRemaining: 2,
    fireworkTimerSeconds: arena.fireworkIntervalSeconds,
    glowing: false,
    blinded: false,
    lastHitAt: 0,
    aiTimer: 0,
  };
}

function buildInitialSessions(arenas: ArenaDefinition[]): Record<string, ArenaSession> {
  const out: Record<string, ArenaSession> = {};
  for (const arena of arenas) {
    out[arena.id] = createInitialSession(arena);
  }
  return out;
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('simulator');
  const [arenas, setArenas] = useState<ArenaDefinition[]>(DEFAULT_ARENAS);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);
  const [items, setItems] = useState<ItemDefinition[]>(DEFAULT_ITEMS);
  const [sessions, setSessions] = useState<Record<string, ArenaSession>>(() =>
    buildInitialSessions(DEFAULT_ARENAS)
  );
  const [selectedArenaId, setSelectedArenaId] = useState<string>(DEFAULT_ARENAS[0].id);
  const [humanPlayerId, setHumanPlayerId] = useState<string>('player-local');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [joinCooldownLeft, setJoinCooldownLeft] = useState<number>(0);
  const [logs, setLogs] = useState<ConsoleLogEntry[]>(() => [
    {
      id: 'boot-1',
      timestamp: nowStamp(),
      source: 'PLUGIN',
      text: '&aEsconde-Esconde 1.4.0 ativado com gerenciamento transacional de sessões.',
    },
    {
      id: 'boot-2',
      timestamp: nowStamp(),
      source: 'PLUGIN',
      text: '&7Arenas carregadas: &fescola&7, &fhospital&7. Use &eEntrar na Partida &7ou digite &f/esconde ajuda&7.',
    },
  ]);

  const arenasRef = useRef(arenas);
  const settingsRef = useRef(settings);
  const sessionsRef = useRef(sessions);
  const humanIdRef = useRef(humanPlayerId);
  const joinCooldownUntilRef = useRef<number>(0);

  arenasRef.current = arenas;
  settingsRef.current = settings;
  sessionsRef.current = sessions;
  humanIdRef.current = humanPlayerId;

  const appendLog = useCallback(
    (text: string, source: ConsoleLogEntry['source'] = 'PLUGIN', arenaId?: string) => {
      setLogs((prev) => [
        ...prev.slice(-149),
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowStamp(),
          source,
          arenaId,
          text,
        },
      ]);
    },
    []
  );

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.enabled = next;
      return next;
    });
  }, []);

  const triggerJoinCooldown = useCallback(() => {
    const secs = Math.max(0, settingsRef.current.joinCooldownSeconds);
    if (secs <= 0) {
      joinCooldownUntilRef.current = 0;
      setJoinCooldownLeft(0);
      return;
    }
    joinCooldownUntilRef.current = Date.now() + secs * 1000;
    setJoinCooldownLeft(secs);
  }, []);

  const updateJoinCooldownSeconds = useCallback((seconds: number) => {
    const clamped = Math.max(0, Math.min(300, Math.round(seconds)));
    setSettings((prev) => ({ ...prev, joinCooldownSeconds: clamped }));
    if (clamped === 0) {
      joinCooldownUntilRef.current = 0;
      setJoinCooldownLeft(0);
    } else if (joinCooldownUntilRef.current > Date.now()) {
      const maxUntil = Date.now() + clamped * 1000;
      if (joinCooldownUntilRef.current > maxUntil) {
        joinCooldownUntilRef.current = maxUntil;
        setJoinCooldownLeft(clamped);
      }
    }
  }, []);

  // Begin round logic (mirrors ArenaGame.beginRound)
  const startRoundInSession = useCallback(
    (arena: ArenaDefinition, session: ArenaSession): ArenaSession => {
      const currSettings = settingsRef.current;
      const nextRound = session.round + 1;
      if (session.players.length < 2) {
        return {
          ...createInitialSession(arena),
          arenaId: arena.id,
        };
      }

      const ids = session.players.map((p) => p.id);
      const prevHunterIds = new Set(
        session.players.filter((p) => p.role === 'HUNTER').map((p) => p.id)
      );

      const hunterCount = Math.min(Math.max(1, arena.hunters), Math.max(1, ids.length - 1));
      let designatedHunter = nextRound === 1 ? null : session.nextRoundHunterId;
      if (!designatedHunter || !ids.includes(designatedHunter)) {
        designatedHunter = ids.find((id) => prevHunterIds.has(id)) ?? null;
      }

      const shuffled = [...ids].sort(() => Math.random() - 0.5);
      const assignedRoles: Record<string, PlayerRole> = {};
      if (designatedHunter) {
        assignedRoles[designatedHunter] = 'HUNTER';
      }
      for (const id of shuffled) {
        if (Object.keys(assignedRoles).length >= hunterCount) break;
        if (!assignedRoles[id]) assignedRoles[id] = 'HUNTER';
      }
      for (const id of shuffled) {
        if (!assignedRoles[id]) assignedRoles[id] = 'HIDER';
      }

      const updatedPlayers: SimPlayer[] = session.players.map((p) => ({
        ...p,
        role: assignedRoles[p.id],
        hitsRemaining: arena.hiderHits,
        maxHits: arena.hiderHits,
        translocationsUsed: 0,
        fireworksRemaining: 2,
        fireworkTimerSeconds: arena.fireworkIntervalSeconds,
        glowing: false,
        blinded: assignedRoles[p.id] === 'HUNTER',
      }));

      const useRoulette = nextRound === 1 && currSettings.roleRoulette.enabled;

      if (useRoulette) {
        return {
          ...session,
          state: 'ROLE_SELECTION',
          round: nextRound,
          nextRoundHunterId: null,
          players: updatedPlayers,
          roulette: {
            active: true,
            ticksElapsed: 0,
            totalTicks: currSettings.roleRoulette.durationTicks,
            revealTicksLeft: currSettings.roleRoulette.revealTicks,
            phase: 'SPINNING',
            centerIsHunter: false,
          },
          titleBanner: {
            title: 'ROLETA',
            subtitle: 'Sua função está sendo sorteada...',
            expiresAt: Date.now() + 2500,
          },
        };
      }

      // Skip roulette: teleport to spawns and start HIDING
      const hSpawn = arena.locations['hider-spawn'] ?? { x: 84, z: 30 };
      const kSpawn = arena.locations['hunter-spawn'] ?? { x: 14, z: 30 };

      const positioned = updatedPlayers.map((p) => {
        const sp = p.role === 'HUNTER' ? kSpawn : hSpawn;
        return {
          ...p,
          x: sp.x + (Math.random() - 0.5) * 4,
          z: sp.z + (Math.random() - 0.5) * 4,
          blinded: p.role === 'HUNTER',
        };
      });

      appendLog(
        `&eArena &f${arena.id} &e| Rodada &f${nextRound}&e/&f${arena.rounds} &einiciada.`,
        'ARENA',
        arena.id
      );

      return {
        ...session,
        state: 'HIDING',
        round: nextRound,
        remainingSeconds: arena.preparationSeconds,
        nextRoundHunterId: null,
        players: positioned,
        roulette: null,
        titleBanner: {
          title: `Rodada ${nextRound}/${arena.rounds}`,
          subtitle: 'Escondedores corram! Procuradores aguardam liberação.',
          expiresAt: Date.now() + 2500,
        },
      };
    },
    [appendLog]
  );

  const endRoundInSession = useCallback(
    (arena: ArenaDefinition, session: ArenaSession, huntersWon: boolean): ArenaSession => {
      if (
        session.state === 'ROUND_ENDING' ||
        session.state === 'GAME_ENDING' ||
        session.state === 'WAITING'
      ) {
        return session;
      }

      soundEngine.playRoundEnd(!huntersWon);

      const nextHunterWins = session.hunterWins + (huntersWon ? 1 : 0);
      const nextHiderWins = session.hiderWins + (huntersWon ? 0 : 1);
      const isFinal = session.round >= arena.rounds;
      const nextState = isFinal ? 'GAME_ENDING' : 'ROUND_ENDING';
      const nextRem = isFinal ? 6 : arena.betweenRoundsSeconds;

      appendLog(
        formatMessage(settingsRef.current, huntersWon ? 'hunters-win' : 'hiders-win', {
          round: session.round,
        }),
        'ARENA',
        arena.id
      );

      if (isFinal) {
        const hidersWonMatch = nextHiderWins >= nextHunterWins;
        appendLog(
          formatMessage(
            settingsRef.current,
            hidersWonMatch ? 'game-win-hiders' : 'game-win-hunters'
          ),
          'ARENA',
          arena.id
        );
      } else {
        appendLog(
          formatMessage(settingsRef.current, 'next-round', { time: nextRem }),
          'ARENA',
          arena.id
        );
      }

      return {
        ...session,
        state: nextState,
        remainingSeconds: nextRem,
        hunterWins: nextHunterWins,
        hiderWins: nextHiderWins,
        titleBanner: {
          title: huntersWon ? 'PROCURADORES VENCERAM' : 'ESCONDEDORES VENCERAM',
          subtitle: `Placar ${nextHunterWins} x ${nextHiderWins}`,
          expiresAt: Date.now() + 3000,
        },
      };
    },
    [appendLog]
  );

  // Apply hit from hunter onto hider (mirrors ArenaGame.onHunterHit & catchPlayer)
  const applyHunterHit = useCallback(
    (
      arena: ArenaDefinition,
      session: ArenaSession,
      hunterId: string,
      hiderId: string
    ): ArenaSession => {
      if (session.state !== 'HUNTING') return session;
      const hunter = session.players.find((p) => p.id === hunterId && p.role === 'HUNTER');
      const hider = session.players.find((p) => p.id === hiderId && p.role === 'HIDER');
      if (!hunter || !hider) return session;

      const now = Date.now();
      if (now - hider.lastHitAt < 750) return session;

      const remainingHits = arena.mechanics.catchByDamage ? 0 : hider.hitsRemaining - 1;
      const particles = [...session.particles];

      if (remainingHits > 0) {
        soundEngine.playHit();
        particles.push({
          id: `pt-${now}-${Math.random()}`,
          x: hider.x,
          z: hider.z,
          color: '#F59E0B',
          radius: 5,
          alpha: 1,
          kind: 'hit',
          createdAt: now,
        });

        const angle = Math.atan2(hider.z - hunter.z, hider.x - hunter.x);
        const pushed = clampInsideBounds(
          arena,
          hider.x + Math.cos(angle) * 2.5,
          hider.z + Math.sin(angle) * 2.5
        );

        const nextPlayers = session.players.map((p) =>
          p.id === hider.id
            ? {
                ...p,
                x: collidesObstacle(arena.obstacles, pushed.x, pushed.z) ? p.x : pushed.x,
                z: collidesObstacle(arena.obstacles, pushed.x, pushed.z) ? p.z : pushed.z,
                hitsRemaining: remainingHits,
                lastHitAt: now,
              }
            : p
        );

        return {
          ...session,
          players: nextPlayers,
          particles: particles.slice(-24),
          actionBar: `${hider.name} atingido! Restam ${remainingHits} golpes`,
        };
      }

      // Final hit: Catch player!
      soundEngine.playCatch();
      const kSpawn = arena.locations['hunter-spawn'] ?? { x: 14, z: 30 };
      particles.push({
        id: `pt-${now}-${Math.random()}`,
        x: hider.x,
        z: hider.z,
        color: '#EF4444',
        radius: 10,
        alpha: 1,
        kind: 'firework',
        createdAt: now,
      });

      const nextRoundHunterId = session.nextRoundHunterId ?? hider.id;
      const nextPlayers = session.players.map((p) =>
        p.id === hider.id
          ? {
              ...p,
              role: 'HUNTER' as PlayerRole,
              hitsRemaining: 0,
              x: kSpawn.x + (Math.random() - 0.5) * 3,
              z: kSpawn.z + (Math.random() - 0.5) * 3,
              lastHitAt: now,
            }
          : p
      );

      appendLog(
        formatMessage(settingsRef.current, 'caught', { player: hider.name }),
        'ARENA',
        arena.id
      );

      const updated: ArenaSession = {
        ...session,
        nextRoundHunterId,
        players: nextPlayers,
        particles: particles.slice(-24),
        actionBar: `${hider.name} foi capturado e virou PROCURADOR!`,
      };

      const remainingHiders = nextPlayers.filter((p) => p.role === 'HIDER').length;
      if (remainingHiders === 0) {
        return endRoundInSession(arena, updated, true);
      }
      return updated;
    },
    [appendLog, endRoundInSession]
  );

  // 1-second server game ticker (mirrors ArenaGame.runTicker)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const cooldownRem = Math.max(
        0,
        Math.ceil((joinCooldownUntilRef.current - Date.now()) / 1000)
      );
      setJoinCooldownLeft((prevLeft) => (prevLeft !== cooldownRem ? cooldownRem : prevLeft));

      setSessions((prev) => {
        let changed = false;
        const next: Record<string, ArenaSession> = { ...prev };

        for (const arena of arenasRef.current) {
          const s = prev[arena.id];
          if (!s || s.state === 'WAITING' || s.state === 'ROLE_SELECTION') continue;
          changed = true;

          if (s.state === 'STARTING') {
            if (s.remainingSeconds <= 0) {
              next[arena.id] = startRoundInSession(arena, s);
            } else {
              if (s.remainingSeconds <= 5) soundEngine.playTick();
              next[arena.id] = {
                ...s,
                remainingSeconds: s.remainingSeconds - 1,
                actionBar: `A partida inicia em ${s.remainingSeconds}s`,
              };
            }
          } else if (s.state === 'HIDING') {
            if (s.remainingSeconds <= 0) {
              soundEngine.playRelease();
              appendLog(formatMessage(settingsRef.current, 'released'), 'ARENA', arena.id);
              next[arena.id] = {
                ...s,
                state: 'HUNTING',
                remainingSeconds: arena.roundSeconds,
                players: s.players.map((p) => ({
                  ...p,
                  blinded: false,
                  glowing: false,
                  fireworkTimerSeconds: arena.fireworkIntervalSeconds,
                })),
                titleBanner: {
                  title: 'PROCURADORES LIBERADOS',
                  subtitle: 'Encontrem todos os escondedores!',
                  expiresAt: Date.now() + 2600,
                },
              };
            } else {
              const rem = s.remainingSeconds - 1;
              const banner =
                s.remainingSeconds === 30 || s.remainingSeconds === 10
                  ? {
                      title: `${s.remainingSeconds} segundos`,
                      subtitle: 'Continue escondido',
                      expiresAt: Date.now() + 2000,
                    }
                  : s.titleBanner;
              next[arena.id] = {
                ...s,
                remainingSeconds: rem,
                titleBanner: banner,
              };
            }
          } else if (s.state === 'HUNTING') {
            if (s.remainingSeconds <= 0) {
              next[arena.id] = endRoundInSession(arena, s, false);
            } else {
              const nowMs = Date.now();
              const extraParticles = [...s.particles];
              const updatedPlayers = s.players.map((p) => {
                if (p.role !== 'HIDER' || !arena.mechanics.fireworks) return p;

                const nextTimer = Math.max(0, p.fireworkTimerSeconds - 1);
                // Bot hiders occasionally launch a firework when glowing to clear it
                if (!p.isHuman && p.glowing && Math.random() < 0.15) {
                  extraParticles.push({
                    id: `fw-bot-${nowMs}-${p.id}`,
                    x: p.x,
                    z: p.z,
                    color: '#F59E0B',
                    radius: 10,
                    alpha: 1,
                    kind: 'firework',
                    createdAt: nowMs,
                  });
                  return {
                    ...p,
                    glowing: false,
                    fireworkTimerSeconds: arena.fireworkIntervalSeconds,
                  };
                }

                if (nextTimer === 0 && !p.glowing) {
                  appendLog(
                    `&e${p.name} &cnão usou fogos em ${formatTime(arena.fireworkIntervalSeconds)} e ficou visível (&eGLOWING&c)!`,
                    'ARENA',
                    arena.id
                  );
                  return {
                    ...p,
                    fireworkTimerSeconds: 0,
                    glowing: true,
                    fireworksRemaining: Math.max(1, p.fireworksRemaining),
                  };
                }

                return { ...p, fireworkTimerSeconds: nextTimer };
              });

              const hiders = updatedPlayers.filter((p) => p.role === 'HIDER').length;
              const hunters = updatedPlayers.filter((p) => p.role === 'HUNTER').length;
              const human = updatedPlayers.find((p) => p.id === humanIdRef.current);
              const fwHint =
                human?.role === 'HIDER' && arena.mechanics.fireworks
                  ? human.glowing
                    ? ' | GLOWING ATIVO (Use Fogos [F])'
                    : ` | Fogos: ${formatTime(human.fireworkTimerSeconds)}`
                  : '';

              next[arena.id] = {
                ...s,
                remainingSeconds: s.remainingSeconds - 1,
                players: updatedPlayers,
                particles: extraParticles.slice(-24),
                actionBar: `${formatTime(s.remainingSeconds - 1)} | Escondidos: ${hiders} | Procuradores: ${hunters}${fwHint}`,
              };
            }
          } else if (s.state === 'ROUND_ENDING') {
            if (s.remainingSeconds <= 0) {
              next[arena.id] = startRoundInSession(arena, s);
            } else {
              next[arena.id] = {
                ...s,
                remainingSeconds: s.remainingSeconds - 1,
              };
            }
          } else if (s.state === 'GAME_ENDING') {
            if (s.remainingSeconds <= 0) {
              const humanWasHere =
                s.players.some((p) => p.id === humanIdRef.current) ||
                s.spectators.some((p) => p.id === humanIdRef.current);
              if (humanWasHere && settingsRef.current.joinCooldownSeconds > 0) {
                joinCooldownUntilRef.current =
                  Date.now() + settingsRef.current.joinCooldownSeconds * 1000;
                setJoinCooldownLeft(settingsRef.current.joinCooldownSeconds);
              }
              if (arena.mechanics.hideNametags) {
                for (const pl of s.players) {
                  appendLog(`&8[team] &7/team leave ${pl.name}`, 'PLUGIN', arena.id);
                }
              }
              appendLog(
                `&aPartida finalizada em &f${arena.id}&a. Jogadores restaurados.`,
                'ARENA',
                arena.id
              );
              next[arena.id] = createInitialSession(arena);
            } else {
              next[arena.id] = {
                ...s,
                remainingSeconds: s.remainingSeconds - 1,
              };
            }
          }
        }

        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [appendLog, endRoundInSession, startRoundInSession]);

  // Role Roulette tick loop (1 tick = 50ms in Minecraft)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSessions((prev) => {
        let changed = false;
        const next = { ...prev };
        const rouletteCfg = settingsRef.current.roleRoulette;

        for (const arena of arenasRef.current) {
          const s = prev[arena.id];
          if (!s || s.state !== 'ROLE_SELECTION' || !s.roulette) continue;
          changed = true;

          const r = s.roulette;
          if (r.phase === 'SPINNING') {
            const nextElapsed = r.ticksElapsed + 1;
            const shouldFlip = nextElapsed % Math.max(1, rouletteCfg.intervalTicks) === 0;
            const nextIsHunter = shouldFlip ? !r.centerIsHunter : r.centerIsHunter;
            if (shouldFlip) soundEngine.playRouletteSpin(nextIsHunter);

            if (nextElapsed >= r.totalTicks) {
              const human = s.players.find((p) => p.id === humanIdRef.current);
              soundEngine.playRouletteReveal(human?.role === 'HUNTER');
              next[arena.id] = {
                ...s,
                roulette: {
                  ...r,
                  ticksElapsed: nextElapsed,
                  phase: 'REVEALED',
                },
              };
            } else {
              next[arena.id] = {
                ...s,
                roulette: {
                  ...r,
                  ticksElapsed: nextElapsed,
                  centerIsHunter: nextIsHunter,
                },
              };
            }
          } else {
            const nextRev = r.revealTicksLeft - 1;
            if (nextRev <= 0) {
              const hSpawn = arena.locations['hider-spawn'] ?? { x: 84, z: 30 };
              const kSpawn = arena.locations['hunter-spawn'] ?? { x: 14, z: 30 };
              const positioned = s.players.map((p) => {
                const sp = p.role === 'HUNTER' ? kSpawn : hSpawn;
                return {
                  ...p,
                  x: sp.x + (Math.random() - 0.5) * 4,
                  z: sp.z + (Math.random() - 0.5) * 4,
                  blinded: p.role === 'HUNTER',
                };
              });

              appendLog(
                `&eArena &f${arena.id} &e| Rodada &f${s.round}&e/&f${arena.rounds} &einiciada.`,
                'ARENA',
                arena.id
              );

              next[arena.id] = {
                ...s,
                state: 'HIDING',
                remainingSeconds: arena.preparationSeconds,
                players: positioned,
                roulette: null,
                titleBanner: {
                  title: `Rodada ${s.round}/${arena.rounds}`,
                  subtitle: 'Escondedores corram! Procuradores aguardam liberação.',
                  expiresAt: Date.now() + 2600,
                },
              };
            } else {
              next[arena.id] = {
                ...s,
                roulette: { ...r, revealTicksLeft: nextRev },
              };
            }
          }
        }

        return changed ? next : prev;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [appendLog]);

  // Bot AI movement & hunting loop (50ms)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSessions((prev) => {
        let changed = false;
        const next = { ...prev };
        const now = Date.now();

        for (const arena of arenasRef.current) {
          const s = prev[arena.id];
          if (!s || (s.state !== 'HIDING' && s.state !== 'HUNTING')) continue;

          const hasBots = s.players.some((p) => !p.isHuman);
          if (!hasBots) continue;

          changed = true;
          let updatedSession: ArenaSession = {
            ...s,
            particles: s.particles.filter((pt) => now - pt.createdAt < 750),
          };

          const hunters = updatedSession.players.filter((p) => p.role === 'HUNTER');
          const hiders = updatedSession.players.filter((p) => p.role === 'HIDER');

          const movedPlayers = updatedSession.players.map((p) => {
            if (p.isHuman) return p;

            // Blinded hunters cannot move during HIDING
            if (updatedSession.state === 'HIDING' && p.role === 'HUNTER') {
              return p;
            }

            let targetX = p.aiTargetX;
            let targetZ = p.aiTargetZ;
            let aiTimer = (p.aiTimer ?? 0) - 1;

            if (p.role === 'HIDER') {
              // Check nearest hunter
              let nearestHunter: SimPlayer | null = null;
              let minDist = Infinity;
              for (const h of hunters) {
                const d = Math.hypot(h.x - p.x, h.z - p.z);
                if (d < minDist) {
                  minDist = d;
                  nearestHunter = h;
                }
              }

              if (updatedSession.state === 'HUNTING' && nearestHunter && minDist < 16) {
                // Flee away from hunter
                const fleeAngle = Math.atan2(p.z - nearestHunter.z, p.x - nearestHunter.x);
                targetX = p.x + Math.cos(fleeAngle) * 14;
                targetZ = p.z + Math.sin(fleeAngle) * 14;
              } else if (aiTimer <= 0 || targetX === undefined || targetZ === undefined) {
                // Pick a hiding spot near cover/desks
                const covers = arena.obstacles.filter((o) => o.kind !== 'wall');
                if (covers.length > 0 && Math.random() < 0.7) {
                  const pick = covers[Math.floor(Math.random() * covers.length)];
                  targetX = pick.x + pick.w / 2 + (Math.random() - 0.5) * 6;
                  targetZ = pick.z + pick.h + 2 + (Math.random() - 0.5) * 3;
                } else {
                  const rnd = findSafeRandomPoint(arena);
                  targetX = rnd.x;
                  targetZ = rnd.z;
                }
                aiTimer = 30 + Math.floor(Math.random() * 50);
              }
            } else if (p.role === 'HUNTER' && updatedSession.state === 'HUNTING') {
              // Chase nearest hider within line-of-sight/patrol radius
              let nearestHider: SimPlayer | null = null;
              let minDist = Infinity;
              for (const h of hiders) {
                const d = Math.hypot(h.x - p.x, h.z - p.z);
                if (d < minDist) {
                  minDist = d;
                  nearestHider = h;
                }
              }
              if (nearestHider && minDist < 28) {
                targetX = nearestHider.x;
                targetZ = nearestHider.z;
              } else if (aiTimer <= 0 || targetX === undefined || targetZ === undefined) {
                const rnd = findSafeRandomPoint(arena);
                targetX = rnd.x;
                targetZ = rnd.z;
                aiTimer = 25 + Math.floor(Math.random() * 35);
              }
            }

            if (targetX === undefined || targetZ === undefined) {
              return { ...p, aiTimer };
            }

            const dx = targetX - p.x;
            const dz = targetZ - p.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.8) {
              return { ...p, aiTargetX: targetX, aiTargetZ: targetZ, aiTimer };
            }

            const speed = p.role === 'HUNTER' ? 0.54 : 0.48;
            const stepX = (dx / dist) * speed;
            const stepZ = (dz / dist) * speed;
            const clamped = clampInsideBounds(arena, p.x + stepX, p.z + stepZ);

            let nx = p.x;
            let nz = p.z;
            if (!collidesObstacle(arena.obstacles, clamped.x, p.z)) {
              nx = clamped.x;
            }
            if (!collidesObstacle(arena.obstacles, nx, clamped.z)) {
              nz = clamped.z;
            }
            // If stuck, force new target next tick
            if (nx === p.x && nz === p.z) {
              aiTimer = 0;
            }

            return {
              ...p,
              x: nx,
              z: nz,
              facingAngle: Math.atan2(dz, dx),
              aiTargetX: targetX,
              aiTargetZ: targetZ,
              aiTimer,
            };
          });

          updatedSession = { ...updatedSession, players: movedPlayers };

          // Bot hunters attempt hits on close hiders
          if (updatedSession.state === 'HUNTING') {
            const currentHunters = updatedSession.players.filter(
              (p) => p.role === 'HUNTER' && !p.isHuman
            );
            for (const bh of currentHunters) {
              const target = updatedSession.players.find(
                (t) => t.role === 'HIDER' && Math.hypot(t.x - bh.x, t.z - bh.z) < 3.6
              );
              if (target) {
                updatedSession = applyHunterHit(arena, updatedSession, bh.id, target.id);
              }
            }
          }

          next[arena.id] = updatedSession;
        }

        return changed ? next : prev;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [applyHunterHit]);

  // Transactional join/switch/leave helpers (mirrors GameManager)
  const leavePlayerById = useCallback(
    (playerId: string, silent = false): boolean => {
      let leftArenaId: string | null = null;
      let leftPlayerName = 'NoteDarck';
      let leftHideTags = false;

      setSessions((prev) => {
        const next = { ...prev };
        for (const arena of arenasRef.current) {
          const s = prev[arena.id];
          if (!s) continue;
          const foundPlayer = s.players.find((p) => p.id === playerId);
          const foundSpec = s.spectators.find((p) => p.id === playerId);
          if (!foundPlayer && !foundSpec) continue;

          leftArenaId = arena.id;
          leftPlayerName = (foundPlayer ?? foundSpec)!.name;
          leftHideTags = arena.mechanics.hideNametags && Boolean(foundPlayer);

          if (foundSpec) {
            next[arena.id] = {
              ...s,
              spectators: s.spectators.filter((p) => p.id !== playerId),
            };
            continue;
          }

          const remainingPlayers = s.players.filter((p) => p.id !== playerId);
          const remainingHiders = remainingPlayers.filter((p) => p.role === 'HIDER').length;
          if (s.state === 'STARTING' && remainingPlayers.length < arena.minPlayers) {
            next[arena.id] = {
              ...s,
              state: 'WAITING',
              remainingSeconds: 0,
              players: remainingPlayers,
            };
          } else if (s.state !== 'WAITING' && remainingPlayers.length === 0) {
            next[arena.id] = createInitialSession(arena);
          } else if (s.state === 'HUNTING' && remainingHiders === 0) {
            next[arena.id] = endRoundInSession(
              arena,
              { ...s, players: remainingPlayers },
              true
            );
          } else {
            next[arena.id] = { ...s, players: remainingPlayers };
          }
        }
        return next;
      });

      if (leftArenaId && leftHideTags) {
        appendLog(`&8[team] &7/team leave ${leftPlayerName}`, 'PLUGIN', leftArenaId);
      }

      if (leftArenaId && !silent) {
        triggerJoinCooldown();
        appendLog(
          formatMessage(settingsRef.current, 'left', { arena: leftArenaId }),
          'ACTION',
          leftArenaId
        );
      }
      return leftArenaId !== null;
    },
    [appendLog, endRoundInSession, triggerJoinCooldown]
  );

  const joinHumanToArena = useCallback(
    (arenaId: string, autoPopulateBotIfEmpty = true) => {
      const cooldownRem = Math.max(
        0,
        Math.ceil((joinCooldownUntilRef.current - Date.now()) / 1000)
      );
      if (cooldownRem > 0) {
        setJoinCooldownLeft(cooldownRem);
        appendLog(
          formatMessage(settingsRef.current, 'join-cooldown', { time: cooldownRem }),
          'COMMAND'
        );
        return;
      }

      const arena = arenasRef.current.find((a) => a.id.toLowerCase() === arenaId.toLowerCase());
      if (!arena) {
        appendLog(formatMessage(settingsRef.current, 'no-arena'), 'COMMAND');
        return;
      }
      if (!isArenaReady(arena)) {
        appendLog(
          formatMessage(settingsRef.current, 'arena-not-ready', {
            arena: arena.id,
            missing: missingPoints(arena).join(', '),
          }),
          'COMMAND'
        );
        return;
      }

      const currSess = sessionsRef.current[arena.id];
      if (!currSess) return;

      const alreadyHere =
        currSess.players.some((p) => p.id === humanIdRef.current) ||
        currSess.spectators.some((p) => p.id === humanIdRef.current);
      if (alreadyHere) {
        appendLog(`&eVocê já está na arena &f${arena.id}&e.`, 'COMMAND', arena.id);
        return;
      }

      const asSpectator = currSess.state !== 'WAITING' && currSess.state !== 'STARTING';
      if (asSpectator) {
        if (!canJoinSpectator(arena, currSess, settingsRef.current)) {
          appendLog(
            `&eNão foi possível entrar em &f${arena.id}&e: limite de espectadores atingido.`,
            'COMMAND'
          );
          return;
        }
      } else if (!canJoinArena(arena, currSess)) {
        appendLog(
          formatMessage(settingsRef.current, 'arena-busy', { arena: arena.id }),
          'COMMAND'
        );
        return;
      }

      // Leave previous arena cleanly (enterOrSwitch)
      leavePlayerById(humanIdRef.current, true);
      setSelectedArenaId(arena.id);

      setSessions((prev) => {
        const s = prev[arena.id] ?? createInitialSession(arena);
        if (asSpectator) {
          const sp = arena.locations['spectator-spawn'] ?? { x: 50, z: 30 };
          const specPlayer: SimPlayer = {
            id: humanIdRef.current,
            name: 'NoteDarck',
            isHuman: true,
            x: sp.x,
            z: sp.z,
            vx: 0,
            vz: 0,
            facingAngle: 0,
            role: null,
            isSpectator: true,
            hitsRemaining: 0,
            maxHits: arena.hiderHits,
            translocationsUsed: 0,
            fireworksRemaining: 0,
            fireworkTimerSeconds: arena.fireworkIntervalSeconds,
            glowing: false,
            blinded: false,
            lastHitAt: 0,
          };
          return {
            ...prev,
            [arena.id]: { ...s, spectators: [...s.spectators, specPlayer] },
          };
        }

        const lobby = arena.locations.lobby ?? { x: 50, z: 30 };
        const human: SimPlayer = {
          id: humanIdRef.current,
          name: 'NoteDarck',
          isHuman: true,
          x: lobby.x,
          z: lobby.z,
          vx: 0,
          vz: 0,
          facingAngle: 0,
          role: null,
          isSpectator: false,
          hitsRemaining: arena.hiderHits,
          maxHits: arena.hiderHits,
          translocationsUsed: 0,
          fireworksRemaining: 2,
          fireworkTimerSeconds: arena.fireworkIntervalSeconds,
          glowing: false,
          blinded: false,
          lastHitAt: 0,
        };

        const nextPlayers = [...s.players, human];
        if (autoPopulateBotIfEmpty && nextPlayers.length < arena.minPlayers) {
          nextPlayers.push(makeBot(arena, 0));
          if (arena.maxPlayers >= 3) {
            nextPlayers.push(makeBot(arena, 1));
          }
        }

        const shouldAutoStart = arena.autoStart && nextPlayers.length >= arena.minPlayers;
        return {
          ...prev,
          [arena.id]: {
            ...s,
            players: nextPlayers,
            state: shouldAutoStart ? 'STARTING' : s.state,
            remainingSeconds: shouldAutoStart ? arena.autoStartSeconds : s.remainingSeconds,
          },
        };
      });

      if (asSpectator) {
        appendLog(
          `&aVocê entrou como espectador da arena &f${arena.id}&a. Itens: &bPróximo Mapa &7| &cVoltar ao Lobby`,
          'ACTION',
          arena.id
        );
      } else {
        if (arena.mechanics.hideNametags) {
          appendLog(`&8[team] &7/team add sem_nick`, 'PLUGIN', arena.id);
          appendLog(
            `&8[team] &7/team modify sem_nick nametagVisibility ${arena.mechanics.nametagVisibility}`,
            'PLUGIN',
            arena.id
          );
          appendLog(`&8[team] &7/team join sem_nick NoteDarck`, 'PLUGIN', arena.id);
        }
        appendLog(
          formatMessage(settingsRef.current, 'joined', {
            arena: arena.id,
            players: currSess.players.length + 1,
          }),
          'ACTION',
          arena.id
        );
      }
    },
    [appendLog, leavePlayerById]
  );

  const addBotToArena = useCallback((arenaId: string) => {
    const arena = arenasRef.current.find((a) => a.id === arenaId);
    if (!arena) return;
    setSessions((prev) => {
      const s = prev[arenaId];
      if (!s || s.players.length >= arena.maxPlayers) return prev;
      if (s.state !== 'WAITING' && s.state !== 'STARTING') return prev;
      const bot = makeBot(arena, s.players.length);
      const nextPlayers = [...s.players, bot];
      const shouldStart = arena.autoStart && nextPlayers.length >= arena.minPlayers;
      return {
        ...prev,
        [arenaId]: {
          ...s,
          players: nextPlayers,
          state: shouldStart ? 'STARTING' : s.state,
          remainingSeconds: shouldStart ? arena.autoStartSeconds : s.remainingSeconds,
        },
      };
    });
  }, []);

  const removeBotFromArena = useCallback((arenaId: string) => {
    const arena = arenasRef.current.find((a) => a.id === arenaId);
    if (!arena) return;
    setSessions((prev) => {
      const s = prev[arenaId];
      if (!s) return prev;
      const idx = [...s.players].reverse().findIndex((p) => !p.isHuman);
      if (idx === -1) return prev;
      const removeIdx = s.players.length - 1 - idx;
      const nextPlayers = s.players.filter((_, i) => i !== removeIdx);
      if (s.state === 'STARTING' && nextPlayers.length < arena.minPlayers) {
        return {
          ...prev,
          [arenaId]: { ...s, state: 'WAITING', remainingSeconds: 0, players: nextPlayers },
        };
      }
      return {
        ...prev,
        [arenaId]: { ...s, players: nextPlayers },
      };
    });
  }, []);

  const forceStartArena = useCallback(
    (arenaId: string) => {
      const arena = arenasRef.current.find((a) => a.id === arenaId);
      if (!arena) return;
      setSessions((prev) => {
        const s = prev[arenaId];
        if (!s || s.state !== 'WAITING' || s.players.length < arena.minPlayers || !isArenaReady(arena)) {
          return prev;
        }
        return {
          ...prev,
          [arenaId]: {
            ...s,
            state: 'STARTING',
            remainingSeconds: Math.min(3, arena.autoStartSeconds),
          },
        };
      });
      appendLog(
        formatMessage(settingsRef.current, 'starting', { arena: arena.id, time: 3 }),
        'ARENA',
        arena.id
      );
    },
    [appendLog]
  );

  const forceStopArena = useCallback(
    (arenaId: string) => {
      const arena = arenasRef.current.find((a) => a.id === arenaId);
      if (!arena) return;
      setSessions((prev) => {
        const s = prev[arenaId];
        if (!s || s.state === 'WAITING') return prev;
        return { ...prev, [arenaId]: createInitialSession(arena) };
      });
      appendLog(
        formatMessage(settingsRef.current, 'stopped', { arena: arena.id }),
        'ARENA',
        arena.id
      );
    },
    [appendLog]
  );

  // Human player controls
  const handleHumanMove = useCallback((dx: number, dz: number) => {
    setSessions((prev) => {
      const next = { ...prev };
      let changed = false;

      for (const arena of arenasRef.current) {
        const s = prev[arena.id];
        if (!s) continue;
        const idx = s.players.findIndex((p) => p.id === humanIdRef.current);
        if (idx === -1) continue;

        const p = s.players[idx];
        // Blinded hunter frozen during HIDING
        if (s.state === 'HIDING' && p.role === 'HUNTER') return prev;

        const speed = p.role === 'HUNTER' ? 0.85 : 0.78;
        let nx = p.x + dx * speed;
        let nz = p.z + dz * speed;

        if ((s.state === 'HIDING' || s.state === 'HUNTING') && p.role === 'HIDER') {
          if (!isInsideBounds(arena, nx, nz)) {
            const clamped = clampInsideBounds(arena, nx, nz);
            nx = clamped.x;
            nz = clamped.z;
          }
        } else {
          nx = Math.max(2, Math.min(ARENA_WIDTH - 2, nx));
          nz = Math.max(2, Math.min(ARENA_HEIGHT - 2, nz));
        }

        const fx = collidesObstacle(arena.obstacles, nx, p.z) ? p.x : nx;
        const fz = collidesObstacle(arena.obstacles, fx, nz) ? p.z : nz;

        const updatedPlayers = [...s.players];
        updatedPlayers[idx] = {
          ...p,
          x: fx,
          z: fz,
          facingAngle: Math.atan2(dz, dx),
        };
        next[arena.id] = { ...s, players: updatedPlayers };
        changed = true;
      }

      return changed ? next : prev;
    });
  }, []);

  const handleHumanAction = useCallback(() => {
    setSessions((prev) => {
      const next = { ...prev };
      let changed = false;
      const now = Date.now();

      for (const arena of arenasRef.current) {
        const s = prev[arena.id];
        if (!s || s.state !== 'HUNTING') continue;
        const human = s.players.find((p) => p.id === humanIdRef.current);
        if (!human || !human.role) continue;

        if (human.role === 'HUNTER') {
          const target = s.players.find(
            (t) => t.role === 'HIDER' && Math.hypot(t.x - human.x, t.z - human.z) <= 5.5
          );
          if (target) {
            next[arena.id] = applyHunterHit(arena, s, human.id, target.id);
            changed = true;
          }
        } else if (human.role === 'HIDER') {
          // Stick do Escondedor (KNOCKBACK 10)
          const nearbyHunters = s.players.filter(
            (h) => h.role === 'HUNTER' && Math.hypot(h.x - human.x, h.z - human.z) <= 5.8
          );
          if (nearbyHunters.length > 0) {
            soundEngine.playKnockback();
            const pushedPlayers = s.players.map((pl) => {
              if (pl.role !== 'HUNTER') return pl;
              const d = Math.hypot(pl.x - human.x, pl.z - human.z);
              if (d > 5.8) return pl;
              const angle = Math.atan2(pl.z - human.z, pl.x - human.x);
              const pushed = clampInsideBounds(
                arena,
                pl.x + Math.cos(angle) * 14,
                pl.z + Math.sin(angle) * 14
              );
              return {
                ...pl,
                x: collidesObstacle(arena.obstacles, pushed.x, pushed.z) ? pl.x : pushed.x,
                z: collidesObstacle(arena.obstacles, pushed.x, pushed.z) ? pl.z : pushed.z,
              };
            });
            next[arena.id] = {
              ...s,
              players: pushedPlayers,
              particles: [
                ...s.particles,
                {
                  id: `kb-${now}`,
                  x: human.x,
                  z: human.z,
                  color: '#10B981',
                  radius: 10,
                  alpha: 1,
                  kind: 'knockback',
                  createdAt: now,
                },
              ],
              actionBar: 'Repulsão X aplicada nos procuradores próximos!',
            };
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [applyHunterHit]);

  const handleHumanTranslocate = useCallback(() => {
    setSessions((prev) => {
      const next = { ...prev };
      let changed = false;
      const now = Date.now();

      for (const arena of arenasRef.current) {
        const s = prev[arena.id];
        if (!s || (s.state !== 'HIDING' && s.state !== 'HUNTING')) continue;
        const idx = s.players.findIndex((p) => p.id === humanIdRef.current);
        if (idx === -1) continue;
        const p = s.players[idx];
        if (p.role !== 'HIDER' || !arena.mechanics.translocation || p.translocationsUsed >= 1) {
          continue;
        }
        const dest = findSafeRandomPoint(arena);
        soundEngine.playTranslocate();
        const updated = [...s.players];
        updated[idx] = { ...p, x: dest.x, z: dest.z, translocationsUsed: 1 };
        next[arena.id] = {
          ...s,
          players: updated,
          particles: [
            ...s.particles,
            {
              id: `tp-${now}`,
              x: dest.x,
              z: dest.z,
              color: '#D946EF',
              radius: 8,
              alpha: 1,
              kind: 'translocate',
              createdAt: now,
            },
          ],
          titleBanner: {
            title: 'TRANSLOCAÇÃO',
            subtitle: 'Você mudou de esconderijo',
            expiresAt: now + 1800,
          },
        };
        changed = true;
      }
      return changed ? next : prev;
    });
  }, []);

  const handleHumanFirework = useCallback(() => {
    setSessions((prev) => {
      const next = { ...prev };
      let changed = false;
      const now = Date.now();

      for (const arena of arenasRef.current) {
        const s = prev[arena.id];
        if (!s || s.state !== 'HUNTING') continue;
        const idx = s.players.findIndex((p) => p.id === humanIdRef.current);
        if (idx === -1) continue;
        const p = s.players[idx];
        if (p.role !== 'HIDER' || !arena.mechanics.fireworks || p.fireworksRemaining <= 0) {
          continue;
        }
        soundEngine.playFirework();
        const updated = [...s.players];
        updated[idx] = {
          ...p,
          fireworksRemaining: Math.max(1, p.fireworksRemaining - 1),
          fireworkTimerSeconds: arena.fireworkIntervalSeconds,
          glowing: false,
        };
        next[arena.id] = {
          ...s,
          players: updated,
          particles: [
            ...s.particles,
            {
              id: `fw-${now}`,
              x: p.x,
              z: p.z,
              color: '#F59E0B',
              radius: 12,
              alpha: 1,
              kind: 'firework',
              createdAt: now,
            },
          ],
          actionBar: `Fogos lançados! Timer reiniciado para ${formatTime(arena.fireworkIntervalSeconds)}.`,
        };
        changed = true;
      }
      return changed ? next : prev;
    });
  }, []);

  const handleSpectatorNextMap = useCallback(() => {
    const currentSpecSession = Object.values(sessionsRef.current).find((s) =>
      s.spectators.some((p) => p.id === humanIdRef.current)
    );
    const nextArenaId =
      selectBestArena(
        arenasRef.current,
        sessionsRef.current,
        settingsRef.current,
        currentSpecSession?.arenaId
      ) ?? selectBestArena(arenasRef.current, sessionsRef.current, settingsRef.current);

    if (!nextArenaId || nextArenaId === currentSpecSession?.arenaId) {
      appendLog('&eNenhum outro mapa disponível no momento.', 'ACTION');
      return;
    }
    joinHumanToArena(nextArenaId, true);
  }, [appendLog, joinHumanToArena]);

  const handleControlPlayer = useCallback((playerId: string) => {
    setSessions((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        next[key] = {
          ...next[key],
          players: next[key].players.map((p) => ({
            ...p,
            isHuman: p.id === playerId,
          })),
        };
      }
      return next;
    });
    setHumanPlayerId(playerId);
  }, []);

  // Arena CRUD
  const createArena = useCallback(
    (rawId: string): { ok: boolean; message: string } => {
      const id = rawId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (!id) {
        return { ok: false, message: 'Nome de arena inválido.' };
      }
      if (arenasRef.current.some((a) => a.id.toLowerCase() === id)) {
        return { ok: false, message: 'Essa arena já existe.' };
      }

      const newArena: ArenaDefinition = {
        id,
        enabled: true,
        minPlayers: 2,
        maxPlayers: 16,
        hunters: 1,
        autoStart: true,
        autoStartSeconds: 10,
        rounds: 3,
        preparationSeconds: 30,
        roundSeconds: 600,
        betweenRoundsSeconds: 8,
        hiderHits: 5,
        fireworkIntervalSeconds: 90,
        spectatorsAllowJoin: true,
        spectatorsMax: 20,
        mechanics: {
          translocation: false,
          fireworks: true,
          catchByDamage: false,
          disableLocatorBar: true,
          hideNametags: true,
          nametagVisibility: 'never',
        },
        locations: {},
        obstacles: [
          { id: `${id}-ob1`, label: 'Bloco Central', x: 42, z: 24, w: 16, h: 12, kind: 'cover' },
        ],
      };

      setArenas((prev) => [...prev, newArena]);
      setSessions((prev) => ({ ...prev, [id]: createInitialSession(newArena) }));
      setSelectedArenaId(id);
      const msg = formatMessage(settingsRef.current, 'created', { arena: id });
      appendLog(msg, 'COMMAND');
      return { ok: true, message: `Arena ${id} criada. Configure lobby, hider, hunter e spectator.` };
    },
    [appendLog]
  );

  const removeArena = useCallback(
    (id: string): { ok: boolean; message: string } => {
      const target = arenasRef.current.find((a) => a.id.toLowerCase() === id.toLowerCase());
      if (!target) return { ok: false, message: 'Arena inexistente.' };
      const sess = sessionsRef.current[target.id];
      if (sess && sess.state !== 'WAITING') {
        return { ok: false, message: 'Não é possível remover uma arena em funcionamento.' };
      }
      setArenas((prev) => prev.filter((a) => a.id !== target.id));
      setSessions((prev) => {
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
      if (selectedArenaId === target.id) {
        const remaining = arenasRef.current.filter((a) => a.id !== target.id);
        if (remaining[0]) setSelectedArenaId(remaining[0].id);
      }
      appendLog(formatMessage(settingsRef.current, 'removed', { arena: target.id }), 'COMMAND');
      return { ok: true, message: `Arena ${target.id} removida.` };
    },
    [appendLog, selectedArenaId]
  );

  const updateArena = useCallback((updated: ArenaDefinition) => {
    setArenas((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  }, []);

  const clearArenaPoints = useCallback(
    (arenaId: string, pointArg?: string): { ok: boolean; message: string } => {
      const target = arenasRef.current.find((a) => a.id.toLowerCase() === arenaId.toLowerCase());
      if (!target) return { ok: false, message: 'Arena inexistente.' };
      const sess = sessionsRef.current[target.id];
      if (sess && sess.state !== 'WAITING') {
        return { ok: false, message: 'Pare a partida antes de limpar os pontos da arena.' };
      }

      if (!pointArg || pointArg.toLowerCase() === 'all' || pointArg.toLowerCase() === 'todos') {
        setArenas((prev) =>
          prev.map((a) => (a.id === target.id ? { ...a, locations: {} } : a))
        );
        const msg = `Todos os sets da arena ${target.id} foram apagados.`;
        appendLog(`&a${msg}`, 'COMMAND', target.id);
        return { ok: true, message: msg };
      }

      const key = resolveSpawnKey(pointArg);
      if (!key) {
        return {
          ok: false,
          message: 'Ponto inválido: lobby, hider, hunter, spectator, exit, pos1, pos2 ou all.',
        };
      }
      setArenas((prev) =>
        prev.map((a) => {
          if (a.id !== target.id) return a;
          const nextLocs = { ...a.locations };
          delete nextLocs[key];
          return { ...a, locations: nextLocs };
        })
      );
      const msg = `Set ${key} da arena ${target.id} removido.`;
      appendLog(`&a${msg}`, 'COMMAND', target.id);
      return { ok: true, message: msg };
    },
    [appendLog]
  );

  // EscondeCommand parser (mirrors EscondeCommand.java)
  const executeCommand = useCallback(
    (rawCommand: string) => {
      const cleaned = rawCommand.startsWith('/') ? rawCommand.slice(1).trim() : rawCommand.trim();
      appendLog(`&7> /${cleaned}`, 'COMMAND');
      const parts = cleaned.split(/\s+/);
      if (parts.length === 0) return;
      const root = parts[0].toLowerCase();
      if (root !== 'esconde' && root !== 'hide' && root !== 'escondeesconde') {
        appendLog('&cComando desconhecido. Use &f/esconde ajuda', 'COMMAND');
        return;
      }

      const args = parts.slice(1);
      if (args.length === 0 || args[0].toLowerCase() === 'ajuda' || args[0].toLowerCase() === 'help') {
        appendLog('&6&lEsconde-Esconde &7| comandos:', 'COMMAND');
        appendLog('&f/esconde entrar [arena|sorteado] &7- entrar ou trocar de arena', 'COMMAND');
        appendLog('&f/esconde sair &7- sair da arena atual', 'COMMAND');
        appendLog('&f/esconde status [arena] &7- ver partidas', 'COMMAND');
        appendLog('&e/esconde iniciar <arena> &7| &e/esconde parar <arena>', 'COMMAND');
        appendLog('&e/esconde espera <segundos> &7- tempo de espera p/ entrar', 'COMMAND');
        appendLog('&e/esconde arena listar|criar|remover|info|set|clear <arena> [ponto|all]', 'COMMAND');
        appendLog('&e/esconde placeholder <texto> &7- testar %esconde_players_<arena>%', 'COMMAND');
        appendLog('&e/esconde reload', 'COMMAND');
        return;
      }

      const sub = args[0].toLowerCase();
      if (sub === 'entrar' || sub === 'join') {
        const explicit =
          args.length > 1 &&
          args[1].toLowerCase() !== 'sorteado' &&
          args[1].toLowerCase() !== 'random';
        const targetId = explicit
          ? args[1]
          : selectBestArena(arenasRef.current, sessionsRef.current, settingsRef.current);
        if (!targetId) {
          appendLog(formatMessage(settingsRef.current, 'no-arena'), 'COMMAND');
          return;
        }
        joinHumanToArena(targetId, true);
        return;
      }

      if (sub === 'sair' || sub === 'leave') {
        if (!leavePlayerById(humanIdRef.current)) {
          appendLog('&cVocê não está em uma arena.', 'COMMAND');
        }
        return;
      }

      if (sub === 'status') {
        if (args.length > 1) {
          const g = sessionsRef.current[args[1].toLowerCase()];
          if (!g) {
            appendLog(formatMessage(settingsRef.current, 'no-arena'), 'COMMAND');
            return;
          }
          const hiders = g.players.filter((p) => p.role === 'HIDER').length;
          const hunters = g.players.filter((p) => p.role === 'HUNTER').length;
          appendLog(
            `&6${g.arenaId} &7| Estado: &f${stateLabel(g.state)} &7| jogadores: &f${g.players.length} &7| espectadores: &f${g.spectators.length} &7| rodada: &f${hiders} escondidos / ${hunters} procuradores`,
            'COMMAND'
          );
        } else {
          for (const g of Object.values(sessionsRef.current)) {
            appendLog(
              `&6${g.arenaId} &7| &f${stateLabel(g.state)} &7| jogadores: &f${g.players.length} &7| espectadores: &f${g.spectators.length}`,
              'COMMAND'
            );
          }
        }
        return;
      }

      if (sub === 'arena' || sub === 'mapa') {
        if (args.length < 2) {
          appendLog('&e/esconde arena listar|criar|remover|info|set', 'COMMAND');
          return;
        }
        const op = args[1].toLowerCase();
        if (op === 'listar') {
          for (const a of arenasRef.current) {
            appendLog(
              `&6${a.id} &7| habilitada: &f${a.enabled} &7| pronta: &f${isArenaReady(a)}`,
              'COMMAND'
            );
          }
          return;
        }
        if (op === 'criar' && args[2]) {
          const res = createArena(args[2]);
          if (!res.ok) appendLog(`&c${res.message}`, 'COMMAND');
          return;
        }
        if (op === 'remover' && args[2]) {
          const res = removeArena(args[2]);
          if (!res.ok) appendLog(`&c${res.message}`, 'COMMAND');
          return;
        }
        if (op === 'info' && args[2]) {
          const a = arenasRef.current.find((x) => x.id.toLowerCase() === args[2].toLowerCase());
          if (!a) {
            appendLog(formatMessage(settingsRef.current, 'no-arena'), 'COMMAND');
            return;
          }
          appendLog(
            `&6Arena &f${a.id} &7| pronta: ${isArenaReady(a)} | jogadores: ${a.minPlayers}-${a.maxPlayers} | rodadas: ${a.rounds} | duração: ${a.roundSeconds}s`,
            'COMMAND'
          );
          return;
        }
        if (op === 'set' && args[2] && args[3]) {
          const a = arenasRef.current.find((x) => x.id.toLowerCase() === args[2].toLowerCase());
          const key = resolveSpawnKey(args[3]);
          if (!a) {
            appendLog(formatMessage(settingsRef.current, 'no-arena'), 'COMMAND');
            return;
          }
          if (!key) {
            appendLog('&cPonto inválido: lobby, hider, hunter, spectator, exit, pos1 ou pos2.', 'COMMAND');
            return;
          }
          updateArena({
            ...a,
            locations: {
              ...a.locations,
              [key]: { world: 'world', x: 50, y: 64, z: 30, yaw: 0, pitch: 0 },
            },
          });
          appendLog(`&aPonto &f${key} &asalvo na arena &f${a.id}&a.`, 'COMMAND');
          return;
        }
        if (op === 'clear' || op === 'limpar') {
          if (!args[2]) {
            appendLog('&cUso: /esconde arena clear <arena> [ponto|all]', 'COMMAND');
            return;
          }
          const res = clearArenaPoints(args[2], args[3]);
          if (!res.ok) appendLog(`&c${res.message}`, 'COMMAND');
          return;
        }
        appendLog('&cUso: /esconde arena listar|criar <nome>|remover <nome>|info <nome>|set <nome> <ponto>|clear <nome> [ponto|all]', 'COMMAND');
        return;
      }

      if (sub === 'placeholder' || sub === 'papi') {
        const rawText = args.slice(1).join(' ') || '&7Jogadores: &e%esconde_players_mario%';
        const resolved = resolveEscondePlaceholders(rawText, sessionsRef.current);
        appendLog(resolved, 'COMMAND');
        return;
      }

      if (sub === 'iniciar' || sub === 'start') {
        if (!args[1]) {
          appendLog('&cUso: /esconde iniciar <arena>', 'COMMAND');
          return;
        }
        const target = arenasRef.current.find((x) => x.id.toLowerCase() === args[1].toLowerCase());
        const sess = target ? sessionsRef.current[target.id] : undefined;
        if (!target || !sess || sess.players.length < target.minPlayers) {
          appendLog(formatMessage(settingsRef.current, 'no-arena'), 'COMMAND');
          return;
        }
        forceStartArena(target.id);
        return;
      }

      if (sub === 'parar' || sub === 'stop') {
        if (!args[1]) {
          appendLog('&cUso: /esconde parar <arena>', 'COMMAND');
          return;
        }
        forceStopArena(args[1].toLowerCase());
        return;
      }

      if (sub === 'espera' || sub === 'cooldown') {
        const parsed = Number(args[1]);
        if (!args[1] || !Number.isFinite(parsed) || parsed < 0) {
          appendLog(
            `&eTempo de espera atual para entrar na arena: &f${settingsRef.current.joinCooldownSeconds}s&e. Uso: &f/esconde espera <segundos>`,
            'COMMAND'
          );
          return;
        }
        const secs = Math.max(0, Math.min(300, Math.round(parsed)));
        updateJoinCooldownSeconds(secs);
        appendLog(
          `&aTempo de espera para entrar na arena definido para &f${secs}s&a.`,
          'COMMAND'
        );
        return;
      }

      if (sub === 'reload') {
        const anyActive = Object.values(sessionsRef.current).some((s) => s.state !== 'WAITING');
        if (anyActive) {
          appendLog('&cPare as partidas antes de recarregar.', 'COMMAND');
          return;
        }
        appendLog('&aConfiguração e arenas recarregadas.', 'COMMAND');
        return;
      }

      appendLog('&cSubcomando inválido. Use &f/esconde ajuda', 'COMMAND');
    },
    [
      appendLog,
      clearArenaPoints,
      createArena,
      forceStartArena,
      forceStopArena,
      joinHumanToArena,
      leavePlayerById,
      removeArena,
      updateArena,
      updateJoinCooldownSeconds,
    ]
  );

  const humanActiveSession = Object.values(sessions).find(
    (s) => s.players.some((p) => p.id === humanPlayerId) || s.spectators.some((p) => p.id === humanPlayerId)
  );

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col">
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (4 Nav Links) — Zone 3 (1 Primary CTA) */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0B1120]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1440px] px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('simulator');
            }}
            className="font-display text-lg font-bold tracking-tight text-amber-400 whitespace-nowrap shrink-0"
          >
            Esconde-Esconde
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Navegação principal">
            {(
              [
                { id: 'simulator', label: 'Simulador' },
                { id: 'arenas', label: 'Arenas' },
                { id: 'config', label: 'Itens & YAML' },
                { id: 'console', label: 'Console' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'border-amber-400 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            {humanActiveSession ? (
              <button
                type="button"
                onClick={() => leavePlayerById(humanPlayerId)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                Sair da Arena
              </button>
            ) : (
              <button
                type="button"
                disabled={joinCooldownLeft > 0}
                onClick={() => {
                  const target =
                    selectBestArena(arenas, sessions, settings) ?? selectedArenaId;
                  joinHumanToArena(target, true);
                  setActiveTab('simulator');
                }}
                className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                {joinCooldownLeft > 0 ? `Aguarde ${joinCooldownLeft}s` : 'Entrar na Partida'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-6">
        {activeTab === 'simulator' && (
          <ArenaSimulator
            arenas={arenas}
            sessions={sessions}
            selectedArenaId={selectedArenaId}
            onSelectArena={setSelectedArenaId}
            humanPlayerId={humanPlayerId}
            items={items}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            onJoinHuman={(id) => joinHumanToArena(id, true)}
            onLeaveHuman={() => leavePlayerById(humanPlayerId)}
            onJoinSpectator={(id) => joinHumanToArena(id, false)}
            onAddBot={addBotToArena}
            onRemoveBot={removeBotFromArena}
            onForceStart={forceStartArena}
            onForceStop={forceStopArena}
            onHumanMove={handleHumanMove}
            onHumanAction={handleHumanAction}
            onHumanTranslocate={handleHumanTranslocate}
            onHumanFirework={handleHumanFirework}
            onSpectatorNextMap={handleSpectatorNextMap}
            onControlPlayer={handleControlPlayer}
            onOpenMapsTab={() => setActiveTab('arenas')}
            joinCooldownLeft={joinCooldownLeft}
          />
        )}

        {activeTab === 'arenas' && (
          <ArenaManagerView
            arenas={arenas}
            sessions={sessions}
            selectedArenaId={selectedArenaId}
            onSelectArena={setSelectedArenaId}
            onCreateArena={createArena}
            onRemoveArena={removeArena}
            onUpdateArena={updateArena}
            onClearAllPoints={(id) => clearArenaPoints(id)}
            onOpenSimulator={(id) => {
              setSelectedArenaId(id);
              setActiveTab('simulator');
            }}
            joinCooldownSeconds={settings.joinCooldownSeconds}
            onUpdateJoinCooldown={updateJoinCooldownSeconds}
          />
        )}

        {activeTab === 'config' && (
          <ItemsConfigView
            arenas={arenas}
            sessions={sessions}
            settings={settings}
            items={items}
            onUpdateSettings={setSettings}
            onUpdateItem={(updated) =>
              setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
            }
          />
        )}

        {activeTab === 'console' && (
          <CommandConsoleView
            logs={logs}
            onExecuteCommand={executeCommand}
            onClearLogs={() => setLogs([])}
          />
        )}
      </main>
    </div>
  );
}

export default App;
