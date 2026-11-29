import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  UserPlus,
  UserMinus,
  Eye,
  Volume2,
  VolumeX,
  Crosshair,
  Sparkles,
  LogOut,
  Users,
} from 'lucide-react';
import {
  ArenaDefinition,
  ArenaSession,
  ItemDefinition,
  SimPlayer,
} from '../engine/types';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  formatTime,
  isArenaReady,
  stateLabel,
} from '../engine/pluginLogic';
import { MinecraftItemIcon } from './MinecraftIcons';
import { RoleRouletteModal } from './RoleRouletteModal';

interface ArenaSimulatorProps {
  arenas: ArenaDefinition[];
  sessions: Record<string, ArenaSession>;
  selectedArenaId: string;
  onSelectArena: (id: string) => void;
  humanPlayerId: string;
  items: ItemDefinition[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onJoinHuman: (arenaId: string) => void;
  onLeaveHuman: () => void;
  onJoinSpectator: (arenaId: string) => void;
  onAddBot: (arenaId: string) => void;
  onRemoveBot: (arenaId: string) => void;
  onForceStart: (arenaId: string) => void;
  onForceStop: (arenaId: string) => void;
  onHumanMove: (dx: number, dz: number) => void;
  onHumanAction: () => void;
  onHumanTranslocate: () => void;
  onHumanFirework: () => void;
  onSpectatorNextMap: () => void;
  onControlPlayer: (playerId: string) => void;
  onOpenMapsTab: () => void;
  joinCooldownLeft: number;
}

export const ArenaSimulator: React.FC<ArenaSimulatorProps> = ({
  arenas,
  sessions,
  selectedArenaId,
  onSelectArena,
  humanPlayerId,
  items,
  soundEnabled,
  onToggleSound,
  onJoinHuman,
  onLeaveHuman,
  onJoinSpectator,
  onAddBot,
  onRemoveBot,
  onForceStart,
  onForceStop,
  onHumanMove,
  onHumanAction,
  onHumanTranslocate,
  onHumanFirework,
  onSpectatorNextMap,
  onControlPlayer,
  onOpenMapsTab,
  joinCooldownLeft,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysPressed = useRef<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());

  const arena = arenas.find((a) => a.id === selectedArenaId) ?? arenas[0];
  const session = arena ? sessions[arena.id] : undefined;

  const humanInThisArena = session?.players.find((p) => p.id === humanPlayerId);
  const humanSpecInThisArena = session?.spectators.find((p) => p.id === humanPlayerId);
  const humanInAnyArena = Object.values(sessions).find(
    (s) => s.players.some((p) => p.id === humanPlayerId) || s.spectators.some((p) => p.id === humanPlayerId)
  );

  // Smooth keyboard movement loop at 30fps when human is active in this arena
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        e.preventDefault();
        keysPressed.current.add(key);
      } else if (key === ' ') {
        e.preventDefault();
        onHumanAction();
      } else if (key === 'e') {
        onHumanTranslocate();
      } else if (key === 'f') {
        onHumanFirework();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [onHumanAction, onHumanTranslocate, onHumanFirework]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (!humanInThisArena) return;
      const keys = keysPressed.current;
      let dx = 0;
      let dz = 0;
      if (keys.has('w') || keys.has('arrowup')) dz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dz += 1;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (dx !== 0 || dz !== 0) {
        const len = Math.hypot(dx, dz);
        onHumanMove(dx / len, dz / len);
      }
    }, 33);
    return () => window.clearInterval(timer);
  }, [humanInThisArena, onHumanMove]);

  // Render 2D arena canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !arena || !session) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const sx = w / ARENA_WIDTH;
    const sz = h / ARENA_HEIGHT;

    // Background floor grid
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= ARENA_WIDTH; gx += 4) {
      ctx.beginPath();
      ctx.moveTo(gx * sx, 0);
      ctx.lineTo(gx * sx, h);
      ctx.stroke();
    }
    for (let gz = 0; gz <= ARENA_HEIGHT; gz += 4) {
      ctx.beginPath();
      ctx.moveTo(0, gz * sz);
      ctx.lineTo(w, gz * sz);
      ctx.stroke();
    }

    // Pos1 - Pos2 play bounds
    const p1 = arena.locations.pos1;
    const p2 = arena.locations.pos2;
    if (p1 && p2) {
      const bx = Math.min(p1.x, p2.x) * sx;
      const bz = Math.min(p1.z, p2.z) * sz;
      const bw = Math.abs(p2.x - p1.x) * sx;
      const bh = Math.abs(p2.z - p1.z) * sz;
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, bz, bw, bh);
      ctx.restore();
    }

    // Spawn point markers
    const drawSpawn = (
      loc: { x: number; z: number } | undefined,
      color: string,
      label: string
    ) => {
      if (!loc) return;
      const cx = loc.x * sx;
      const cy = loc.z * sz;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = `${color}22`;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, cy - 16);
      ctx.restore();
    };

    drawSpawn(arena.locations.lobby, '#F59E0B', 'LOBBY');
    drawSpawn(arena.locations['hunter-spawn'], '#EF4444', 'HUNTER');
    drawSpawn(arena.locations['hider-spawn'], '#10B981', 'HIDER');

    // Obstacles
    for (const ob of arena.obstacles) {
      const ox = ob.x * sx;
      const oz = ob.z * sz;
      const ow = ob.w * sx;
      const oh = ob.h * sz;

      ctx.fillStyle =
        ob.kind === 'wall'
          ? '#334155'
          : ob.kind === 'pillar'
            ? '#475569'
            : ob.kind === 'cover'
              ? '#1E293B'
              : '#293548';
      ctx.fillRect(ox, oz, ow, oh);
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox, oz, ow, oh);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.6)';
      ctx.font = '500 9px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ob.label, ox + ow / 2, oz + oh / 2 + 3);
    }

    // Particles
    for (const pt of session.particles) {
      const age = (now - pt.createdAt) / 700;
      if (age > 1) continue;
      const px = pt.x * sx;
      const pz = pt.z * sz;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age);
      ctx.beginPath();
      ctx.arc(px, pz, pt.radius + age * 18, 0, Math.PI * 2);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Players
    const allEntities: SimPlayer[] = [...session.players];
    for (const p of allEntities) {
      const px = p.x * sx;
      const pz = p.z * sz;
      const isHuman = p.id === humanPlayerId;
      const isHunter = p.role === 'HUNTER';
      const isHider = p.role === 'HIDER';

      const bodyColor = isHunter ? '#EF4444' : isHider ? '#10B981' : '#94A3B8';
      const ringColor = p.glowing ? '#FDE047' : isHuman ? '#FACC15' : '#0F172A';

      // Glowing aura for Hiders who missed the 1:30 firework timer
      if (p.glowing && session.state === 'HUNTING') {
        const pulse = 0.5 + 0.5 * Math.sin(now / 150);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, pz, 16 + pulse * 5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(253, 224, 71, 0.18)';
        ctx.fill();
        ctx.restore();
      }

      // Attack / knockback reach ring for human player
      if (isHuman && session.state === 'HUNTING' && p.role) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, pz, 5.2 * sx, 0, Math.PI * 2);
        ctx.strokeStyle = isHunter ? 'rgba(239, 68, 68, 0.25)' : 'rgba(16, 185, 129, 0.25)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      }

      // Blindness aura on hunters during HIDING
      if (p.blinded && session.state === 'HIDING') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, pz, 18, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Player square (Minecraft head/armor silhouette)
      const size = isHuman ? 15 : 13;
      ctx.save();
      ctx.fillStyle = bodyColor;
      ctx.fillRect(px - size / 2, pz - size / 2, size, size);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = p.glowing || isHuman ? 2.5 : 1.5;
      ctx.strokeRect(px - size / 2, pz - size / 2, size, size);

      // Facing indicator
      const fx = px + Math.cos(p.facingAngle) * (size * 0.75);
      const fz = pz + Math.sin(p.facingAngle) * (size * 0.75);
      ctx.beginPath();
      ctx.arc(fx, fz, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.restore();

      // Nametag visibility respecting /team sem_nick (never vs hideForOtherTeams)
      const activePhase = session.state === 'HIDING' || session.state === 'HUNTING';
      const sameTeam = Boolean(humanInThisArena?.role && humanInThisArena.role === p.role);
      const hiddenByTeam =
        arena.mechanics.hideNametags &&
        activePhase &&
        !isHuman &&
        !humanSpecInThisArena &&
        (arena.mechanics.nametagVisibility === 'never' || !sameTeam);

      if (!hiddenByTeam || p.glowing) {
        ctx.fillStyle = p.glowing ? '#FDE047' : isHuman ? '#FDE047' : '#E2E8F0';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        const tag = p.glowing
          ? `${p.name} [GLOWING]`
          : isHuman
            ? `${p.name} (Você)`
            : p.name;
        ctx.fillText(tag, px, pz - 12);
      }

      // Hearts bar for hiders during HUNTING
      if (isHider && session.state === 'HUNTING') {
        const barW = 24;
        const ratio = Math.max(0, p.hitsRemaining / Math.max(1, p.maxHits));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(px - barW / 2, pz + 11, barW, 4);
        ctx.fillStyle = ratio > 0.4 ? '#10B981' : '#F59E0B';
        ctx.fillRect(px - barW / 2, pz + 11, barW * ratio, 4);
      }
    }

    // Spectator overlay notice if human is blinded hunter
    if (humanInThisArena?.blinded && session.state === 'HIDING') {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.68)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#FCA5A5';
      ctx.font = '700 16px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CEGUEIRA ATIVA — Aguarde a liberação dos procuradores', w / 2, h / 2);
      ctx.restore();
    }
  }, [arena, session, humanPlayerId, humanInThisArena, humanSpecInThisArena, now]);

  if (!arena || !session) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center">
        <p className="text-slate-300">Nenhuma arena configurada. Crie uma arena em Arenas.</p>
      </div>
    );
  }

  const ready = isArenaReady(arena);
  const hidersCount = session.players.filter((p) => p.role === 'HIDER').length;
  const huntersCount = session.players.filter((p) => p.role === 'HUNTER').length;

  const bossProgress =
    session.state === 'HIDING'
      ? (session.remainingSeconds / Math.max(1, arena.preparationSeconds)) * 100
      : session.state === 'HUNTING'
        ? (session.remainingSeconds / Math.max(1, arena.roundSeconds)) * 100
        : session.state === 'STARTING'
          ? (session.remainingSeconds / Math.max(1, arena.autoStartSeconds)) * 100
          : 100;

  const activeBanner =
    session.titleBanner && session.titleBanner.expiresAt > now ? session.titleBanner : null;

  // Build hotbar items based on role & state (including Spectator Next Map + Return to Lobby)
  const getHotbarItems = (): { item: ItemDefinition; keyHint?: string; onClick: () => void; badge?: string }[] => {
    const exitItem = items.find((i) => i.id === 'exit');
    const mapsItem = items.find((i) => i.id === 'maps');
    const specNextItem = items.find((i) => i.id === 'spectator-next');
    const specLobbyItem = items.find((i) => i.id === 'spectator-lobby');
    const hunterWeapon = items.find((i) => i.id === 'hunter-weapon');
    const hiderWeapon = items.find((i) => i.id === 'hider-weapon');
    const hiderTp = items.find((i) => i.id === 'hider-teleport');
    const hiderFw = items.find((i) => i.id === 'hider-firework');

    const result: { item: ItemDefinition; keyHint?: string; onClick: () => void; badge?: string }[] = [];

    if (!humanInThisArena && !humanSpecInThisArena) {
      if (mapsItem?.enabled) {
        result.push({ item: mapsItem, onClick: onOpenMapsTab });
      }
      return result;
    }

    if (humanSpecInThisArena) {
      if (specNextItem?.enabled) {
        result.push({ item: specNextItem, onClick: onSpectatorNextMap });
      }
      if (specLobbyItem?.enabled) {
        result.push({ item: specLobbyItem, onClick: onLeaveHuman });
      } else if (exitItem?.enabled) {
        result.push({ item: exitItem, onClick: onLeaveHuman });
      }
      return result;
    }

    if (session.state === 'WAITING' || session.state === 'STARTING') {
      if (exitItem?.enabled) {
        result.push({ item: exitItem, onClick: onLeaveHuman });
      }
      return result;
    }

    if (humanInThisArena?.role === 'HUNTER') {
      if (hunterWeapon?.enabled) {
        result.push({ item: hunterWeapon, keyHint: 'SPACE', onClick: onHumanAction });
      }
    } else if (humanInThisArena?.role === 'HIDER') {
      if (hiderWeapon?.enabled) {
        result.push({ item: hiderWeapon, keyHint: 'SPACE', onClick: onHumanAction });
      }
      if (hiderTp?.enabled && arena.mechanics.translocation && humanInThisArena.translocationsUsed < 1) {
        result.push({ item: hiderTp, keyHint: 'E', onClick: onHumanTranslocate, badge: '1' });
      }
      if (hiderFw?.enabled && arena.mechanics.fireworks && humanInThisArena.fireworksRemaining > 0) {
        result.push({
          item: hiderFw,
          keyHint: 'F',
          onClick: onHumanFirework,
          badge: String(humanInThisArena.fireworksRemaining),
        });
      }
    }

    if (exitItem?.enabled) {
      result.push({ item: exitItem, onClick: onLeaveHuman });
    }
    return result;
  };

  const hotbar = getHotbarItems();

  return (
    <div className="space-y-5">
      {/* Arena selector & match controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="sim-arena-select" className="text-xs font-medium text-slate-400">
            Arena
          </label>
          <select
            id="sim-arena-select"
            value={arena.id}
            onChange={(e) => onSelectArena(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {arenas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id} ({sessions[a.id]?.players.length ?? 0}/{a.maxPlayers})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs text-slate-400 pl-2">
            <span className={ready ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
              {ready ? 'Pronta' : 'Incompleta'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Jogadores: {session.players.length}/{arena.maxPlayers}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{arena.hiderHits} golpes</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!humanInThisArena && !humanSpecInThisArena ? (
            <>
              {(session.state === 'WAITING' || session.state === 'STARTING') ? (
                <button
                  onClick={() => onJoinHuman(arena.id)}
                  disabled={!ready || session.players.length >= arena.maxPlayers || joinCooldownLeft > 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 tabular-nums"
                >
                  <Users className="w-3.5 h-3.5" />
                  {joinCooldownLeft > 0 ? `Aguarde ${joinCooldownLeft}s` : 'Entrar na Arena'}
                </button>
              ) : (
                <button
                  onClick={() => onJoinSpectator(arena.id)}
                  disabled={!ready}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-600 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Espectar
                </button>
              )}
            </>
          ) : (
            <button
              onClick={onLeaveHuman}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair ({humanInAnyArena?.arenaId})
            </button>
          )}

          <button
            onClick={() => onAddBot(arena.id)}
            disabled={session.players.length >= arena.maxPlayers || (session.state !== 'WAITING' && session.state !== 'STARTING')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            + Bot
          </button>

          <button
            onClick={() => onRemoveBot(arena.id)}
            disabled={!session.players.some((p) => !p.isHuman)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <UserMinus className="w-3.5 h-3.5" />
            - Bot
          </button>

          {session.state === 'WAITING' ? (
            <button
              onClick={() => onForceStart(arena.id)}
              disabled={!ready || session.players.length < arena.minPlayers}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Iniciar
            </button>
          ) : (
            <button
              onClick={() => onForceStop(arena.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5" />
              Parar
            </button>
          )}

          <button
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Playfield + Sidebar Scoreboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 9 cols: BossBar + 2D Canvas + ActionBar/Hotbar */}
        <div className="lg:col-span-9 flex flex-col rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
          {/* BossBar */}
          <div className="px-5 py-3 border-b border-slate-800 bg-[#0D1322]">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-amber-400">
                {arena.id} <span className="text-slate-500">|</span>{' '}
                <span className="text-slate-100">{stateLabel(session.state)}</span>
                {humanSpecInThisArena && (
                  <span className="ml-2 text-sky-400 font-normal">(Modo Espectador)</span>
                )}
              </span>
              <div className="flex items-center gap-4 font-mono tabular-nums">
                {humanInThisArena?.role === 'HIDER' &&
                  session.state === 'HUNTING' &&
                  arena.mechanics.fireworks && (
                    <span
                      className={
                        humanInThisArena.glowing
                          ? 'text-yellow-300 font-semibold'
                          : humanInThisArena.fireworkTimerSeconds <= 20
                            ? 'text-amber-400 font-semibold'
                            : 'text-slate-300'
                      }
                    >
                      {humanInThisArena.glowing
                        ? 'GLOWING ATIVO · Use Fogos [F]'
                        : `Fogos: ${formatTime(humanInThisArena.fireworkTimerSeconds)}`}
                    </span>
                  )}
                <span className="text-amber-300">{formatTime(session.remainingSeconds)}</span>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  session.state === 'HUNTING'
                    ? 'bg-red-500'
                    : session.state === 'HIDING'
                      ? 'bg-emerald-500'
                      : 'bg-amber-400'
                }`}
                style={{ width: `${Math.max(4, Math.min(100, bossProgress))}%` }}
              />
            </div>
          </div>

          {/* Interactive 2D Arena Viewport */}
          <div className="relative bg-[#0B1120] p-3 flex-1 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={860}
              height={516}
              onClick={() => {
                if (humanInThisArena && session.state === 'HUNTING') {
                  onHumanAction();
                }
              }}
              className="w-full h-auto max-h-[520px] rounded-lg border border-slate-800 cursor-crosshair"
            />

            {/* Minecraft Title Banner Overlay */}
            {activeBanner && (
              <div className="pointer-events-none absolute inset-x-0 top-10 flex flex-col items-center text-center px-4">
                <div className="rounded-lg bg-slate-950/85 border border-slate-700/70 px-6 py-3 shadow-xl">
                  <div className="text-xl font-bold tracking-tight text-amber-300">
                    {activeBanner.title}
                  </div>
                  <div className="text-xs text-slate-200 mt-0.5">{activeBanner.subtitle}</div>
                </div>
              </div>
            )}
          </div>

          {/* ActionBar + Minecraft Hotbar */}
          <div className="border-t border-slate-800 bg-[#0D1322] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs font-mono text-slate-300 tabular-nums">
              {session.actionBar ||
                `${formatTime(session.remainingSeconds)} | Escondidos: ${hidersCount} | Procuradores: ${huntersCount}`}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hotbar.map(({ item, keyHint, onClick, badge }) => (
                <button
                  key={item.id}
                  onClick={onClick}
                  title={item.name.replace(/[&§][0-9a-f]/gi, '')}
                  className="relative flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-amber-500/60 hover:bg-slate-800 transition-colors"
                >
                  <MinecraftItemIcon material={item.material} color={item.color} className="w-4 h-4" />
                  <span className="truncate max-w-[140px]">
                    {item.name.replace(/[&§][0-9a-f]/gi, '')}
                  </span>
                  {keyHint && (
                    <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-amber-300 border border-slate-700">
                      {keyHint}
                    </kbd>
                  )}
                  {badge && (
                    <span className="font-mono text-[10px] font-semibold text-emerald-400">
                      x{badge}
                    </span>
                  )}
                </button>
              ))}
              {humanInThisArena && session.state === 'HUNTING' && (
                <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-400 pl-2">
                  <span>WASD mover</span>
                  <span aria-hidden="true">·</span>
                  <span>Espaço atacar</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 3 cols: Sidebar Scoreboard & Roster */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Minecraft Sidebar Scoreboard */}
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
            <div className="border-b border-slate-800 pb-2.5 mb-3 text-center">
              <h3 className="font-display text-sm font-bold tracking-wide text-amber-400">
                {arena.id.toUpperCase()}
              </h3>
            </div>
            <dl className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Estado</dt>
                <dd className="text-slate-100 font-medium">{stateLabel(session.state)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Rodada</dt>
                <dd className="text-amber-300">
                  {session.round}/{arena.rounds}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Tempo</dt>
                <dd className="text-amber-300">{formatTime(session.remainingSeconds)}</dd>
              </div>
              {humanInThisArena?.role === 'HIDER' &&
                session.state === 'HUNTING' &&
                arena.mechanics.fireworks && (
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-400">Timer Fogos</dt>
                    <dd
                      className={
                        humanInThisArena.glowing ? 'text-yellow-300 font-semibold' : 'text-amber-300'
                      }
                    >
                      {humanInThisArena.glowing
                        ? 'GLOWING'
                        : formatTime(humanInThisArena.fireworkTimerSeconds)}
                    </dd>
                  </div>
                )}
              <div className="flex items-center justify-between">
                <dt className="text-red-400">Procuradores</dt>
                <dd className="text-slate-100">{huntersCount}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-emerald-400">Escondidos</dt>
                <dd className="text-slate-100">{hidersCount}</dd>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <dt className="text-slate-400">Placar (P x E)</dt>
                <dd className="text-slate-100 font-semibold">
                  {session.hunterWins} x {session.hiderWins}
                </dd>
              </div>
            </dl>
          </div>

          {/* Players & Spectators Roster */}
          <div className="flex-1 rounded-xl border border-slate-800 bg-[#111827] p-4 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold text-slate-300">
                Jogadores ({session.players.length}/{arena.maxPlayers})
              </h4>
              {session.spectators.length > 0 && (
                <span className="font-mono text-[11px] text-slate-400">
                  {session.spectators.length} espect.
                </span>
              )}
            </div>

            {session.players.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <p className="text-xs text-slate-400 mb-3">
                  Nenhum jogador na fila desta arena.
                </p>
                <button
                  onClick={() => onJoinHuman(arena.id)}
                  disabled={!ready || joinCooldownLeft > 0}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors tabular-nums"
                >
                  {joinCooldownLeft > 0 ? `Aguarde ${joinCooldownLeft}s` : 'Entrar + Adicionar Bots'}
                </button>
              </div>
            ) : (
              <ul className="space-y-1.5 overflow-y-auto max-h-[290px]">
                {session.players.map((p) => {
                  const isHuman = p.id === humanPlayerId;
                  return (
                    <li
                      key={p.id}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs border ${
                        p.glowing
                          ? 'border-yellow-400/50 bg-yellow-500/10'
                          : isHuman
                            ? 'border-amber-500/40 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-900/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              p.role === 'HUNTER'
                                ? 'text-red-400'
                                : p.role === 'HIDER'
                                  ? 'text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {p.role === 'HUNTER'
                              ? '[PEGADOR]'
                              : p.role === 'HIDER'
                                ? '[ESCONDEDOR]'
                                : '[FILA]'}
                          </span>
                          <span className="truncate font-medium text-slate-100">{p.name}</span>
                        </div>
                        {p.role === 'HIDER' && session.state === 'HUNTING' && (
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                            {p.hitsRemaining}/{p.maxHits} golpes
                            {arena.mechanics.fireworks && (
                              <span className={p.glowing ? 'text-yellow-300 ml-2' : 'ml-2'}>
                                {p.glowing ? '· GLOWING' : `· ${formatTime(p.fireworkTimerSeconds)}`}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {!isHuman && (
                        <button
                          onClick={() => onControlPlayer(p.id)}
                          title="Controlar este jogador"
                          className="ml-2 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 border border-slate-700 transition-colors shrink-0"
                        >
                          Controlar
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Quick mobile/mouse action buttons when human is active */}
            {humanInThisArena && session.state === 'HUNTING' && (
              <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-2 gap-2">
                <button
                  onClick={onHumanAction}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 px-3 py-2 text-xs font-semibold text-white transition-colors"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {humanInThisArena.role === 'HUNTER' ? 'Golpear' : 'Repulsão'}
                </button>
                {humanInThisArena.role === 'HIDER' && arena.mechanics.translocation && (
                  <button
                    onClick={onHumanTranslocate}
                    disabled={humanInThisArena.translocationsUsed >= 1}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-purple-600/80 hover:bg-purple-500 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Translocar
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Role Roulette Modal (27-slot Wool GUI on Round 1) */}
      {session.roulette?.active && (
        <RoleRouletteModal
          roulette={session.roulette}
          humanRole={humanInThisArena?.role ?? null}
        />
      )}
    </div>
  );
};
