import React, { useState } from 'react';
import { Plus, Trash2, MapPin, Play, Eraser } from 'lucide-react';
import {
  ArenaDefinition,
  ArenaSession,
  NametagVisibilityMode,
  SpawnPointKey,
} from '../engine/types';
import {
  isArenaReady,
  missingPoints,
  parseMinecraftText,
  resolveEscondePlaceholders,
  stateLabel,
} from '../engine/pluginLogic';

interface ArenaManagerViewProps {
  arenas: ArenaDefinition[];
  sessions: Record<string, ArenaSession>;
  selectedArenaId: string;
  onSelectArena: (id: string) => void;
  onCreateArena: (id: string) => { ok: boolean; message: string };
  onRemoveArena: (id: string) => { ok: boolean; message: string };
  onUpdateArena: (arena: ArenaDefinition) => void;
  onClearAllPoints: (arenaId: string) => { ok: boolean; message: string };
  onOpenSimulator: (arenaId: string) => void;
  joinCooldownSeconds: number;
  onUpdateJoinCooldown: (seconds: number) => void;
}

const POINT_KEYS: { key: SpawnPointKey; label: string; required: boolean }[] = [
  { key: 'lobby', label: 'Lobby', required: true },
  { key: 'hider-spawn', label: 'Hider Spawn', required: true },
  { key: 'hunter-spawn', label: 'Hunter Spawn', required: true },
  { key: 'spectator-spawn', label: 'Spectator Spawn', required: true },
  { key: 'exit', label: 'Exit (Opcional)', required: false },
  { key: 'pos1', label: 'Pos1 (Região)', required: false },
  { key: 'pos2', label: 'Pos2 (Região)', required: false },
];

export const ArenaManagerView: React.FC<ArenaManagerViewProps> = ({
  arenas,
  sessions,
  selectedArenaId,
  onSelectArena,
  onCreateArena,
  onRemoveArena,
  onUpdateArena,
  onClearAllPoints,
  onOpenSimulator,
  joinCooldownSeconds,
  onUpdateJoinCooldown,
}) => {
  const [newArenaName, setNewArenaName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const arena = arenas.find((a) => a.id === selectedArenaId) ?? arenas[0];
  const activeSession = arena ? sessions[arena.id] : undefined;
  const isLocked = activeSession ? activeSession.state !== 'WAITING' : false;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateArena(newArenaName.trim());
    setFeedback(res.message);
    if (res.ok) setNewArenaName('');
  };

  const handleRemove = (id: string) => {
    const res = onRemoveArena(id);
    setFeedback(res.message);
  };

  const updateField = <K extends keyof ArenaDefinition>(field: K, value: ArenaDefinition[K]) => {
    if (!arena) return;
    onUpdateArena({ ...arena, [field]: value });
  };

  const updateMechanic = <K extends keyof ArenaDefinition['mechanics']>(
    key: K,
    val: ArenaDefinition['mechanics'][K]
  ) => {
    if (!arena) return;
    onUpdateArena({
      ...arena,
      mechanics: { ...arena.mechanics, [key]: val },
    });
  };

  const setDefaultPoint = (key: SpawnPointKey) => {
    if (!arena) return;
    const defaults: Record<SpawnPointKey, { x: number; y: number; z: number }> = {
      lobby: { x: 50, y: 64, z: 30 },
      'hider-spawn': { x: 84, y: 64, z: 30 },
      'hunter-spawn': { x: 14, y: 64, z: 30 },
      'spectator-spawn': { x: 50, y: 74, z: 30 },
      exit: { x: 0, y: 65, z: 0 },
      pos1: { x: 4, y: 60, z: 4 },
      pos2: { x: 96, y: 80, z: 56 },
    };
    const base = defaults[key];
    onUpdateArena({
      ...arena,
      locations: {
        ...arena.locations,
        [key]: { world: 'world', ...base, yaw: 0, pitch: 0 },
      },
    });
  };

  const updateCoord = (key: SpawnPointKey, axis: 'x' | 'y' | 'z', val: number) => {
    if (!arena) return;
    const existing = arena.locations[key] ?? { world: 'world', x: 50, y: 64, z: 30, yaw: 0, pitch: 0 };
    onUpdateArena({
      ...arena,
      locations: {
        ...arena.locations,
        [key]: { ...existing, [axis]: Number.isFinite(val) ? val : 0 },
      },
    });
  };

  const clearPoint = (key: SpawnPointKey) => {
    if (!arena) return;
    const next = { ...arena.locations };
    delete next[key];
    onUpdateArena({ ...arena, locations: next });
  };

  const placeholderRaw = `&7Jogadores: &e%esconde_players_${arena?.id ?? 'mario'}%`;
  const placeholderResolved = arena
    ? parseMinecraftText(resolveEscondePlaceholders(placeholderRaw, sessions))
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 4 cols: Arena List & Create Form */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <h2 className="font-display text-base font-semibold text-slate-100 mb-3">
            Arenas Cadastradas
          </h2>

          <form onSubmit={handleCreate} className="flex gap-2 mb-4">
            <input
              type="text"
              value={newArenaName}
              onChange={(e) => setNewArenaName(e.target.value)}
              placeholder="Nome da nova arena (ex: mario)"
              className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newArenaName.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar
            </button>
          </form>

          {feedback && (
            <div className="mb-3 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200">
              {feedback}
            </div>
          )}

          <div className="divide-y divide-slate-800/80">
            {arenas.map((a) => {
              const ready = isArenaReady(a);
              const sess = sessions[a.id];
              const isSelected = arena?.id === a.id;
              return (
                <div
                  key={a.id}
                  onClick={() => onSelectArena(a.id)}
                  className={`flex items-center justify-between py-3 px-2.5 cursor-pointer rounded-lg transition-colors ${
                    isSelected ? 'bg-slate-800/80' : 'hover:bg-slate-900/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-100 truncate">{a.id}</span>
                      <span
                        className={`text-xs font-medium ${
                          ready ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {ready ? 'Pronta' : 'Incompleta'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                      {sess ? stateLabel(sess.state) : 'Aguardando'} · {sess?.players.length ?? 0}/
                      {a.maxPlayers} jogadores
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(a.id);
                    }}
                    disabled={sess?.state !== 'WAITING'}
                    title={
                      sess?.state !== 'WAITING'
                        ? 'Pare a partida antes de remover'
                        : 'Remover arena'
                    }
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-30 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right 8 cols: Arena Inspector & Spawn Points */}
      <div className="lg:col-span-8">
        {!arena ? (
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
            Selecione ou crie uma arena para editar.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-100">
                  Arena {arena.id}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isArenaReady(arena)
                    ? 'Todos os pontos obrigatórios configurados (pronta: true)'
                    : `Pontos faltando: ${missingPoints(arena).join(', ')}`}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={arena.enabled}
                    disabled={isLocked}
                    onChange={(e) => updateField('enabled', e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
                  />
                  Habilitada
                </label>

                <button
                  type="button"
                  onClick={() => onOpenSimulator(arena.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Abrir no Simulador
                </button>
              </div>
            </div>

            {/* PlaceholderAPI live preview */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2.5">
              <div className="text-xs text-slate-400 font-mono">
                Placeholder: <span className="text-slate-200">{placeholderRaw}</span>
              </div>
              <div className="text-xs font-mono">
                {placeholderResolved.map((seg, i) => (
                  <span key={i} style={{ color: seg.color, fontWeight: seg.bold ? 700 : 400 }}>
                    {seg.text}
                  </span>
                ))}
              </div>
            </div>

            {/* Numeric Rules Grid */}
            <div>
              <h3 className="text-xs font-semibold text-slate-300 mb-3">
                Regras da Partida
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {[
                  { label: 'Mín. Jogadores', field: 'minPlayers' as const, min: 2, max: 32 },
                  { label: 'Máx. Jogadores', field: 'maxPlayers' as const, min: 2, max: 64 },
                  { label: 'Procuradores (R1)', field: 'hunters' as const, min: 1, max: 8 },
                  { label: 'Golpes p/ Captura', field: 'hiderHits' as const, min: 1, max: 20 },
                  { label: 'Rodadas', field: 'rounds' as const, min: 1, max: 10 },
                  { label: 'Preparação (s)', field: 'preparationSeconds' as const, min: 5, max: 120 },
                  { label: 'Duração Rodada (s)', field: 'roundSeconds' as const, min: 15, max: 900 },
                  { label: 'Espera na fila (s)', field: 'autoStartSeconds' as const, min: 3, max: 60 },
                  { label: 'Timer Fogos (s)', field: 'fireworkIntervalSeconds' as const, min: 15, max: 300 },
                ].map((item) => (
                  <label key={item.field} className="block">
                    <span className="block text-[11px] text-slate-400 mb-1">{item.label}</span>
                    <input
                      type="number"
                      min={item.min}
                      max={item.max}
                      value={arena[item.field]}
                      onChange={(e) => updateField(item.field, Math.max(item.min, Number(e.target.value)))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-sm text-slate-100 tabular-nums focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                ))}
                <label className="block">
                  <span className="block text-[11px] text-slate-400 mb-1">
                    Espera p/ entrar (s)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={joinCooldownSeconds}
                    onChange={(e) =>
                      onUpdateJoinCooldown(
                        Math.max(0, Math.min(300, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-sm text-slate-100 tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Mechanics Toggles & Team Visibility */}
            <div>
              <h3 className="text-xs font-semibold text-slate-300 mb-3">
                Mecânicas e Time /team (sem_nick)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {[
                  {
                    key: 'translocation' as const,
                    label: 'Translocação (Ender Pearl)',
                    desc: '1 teleporte aleatório entre pos1 e pos2',
                  },
                  {
                    key: 'fireworks' as const,
                    label: 'Fogos + Glowing (01:30)',
                    desc: 'Timer de 1:30; sem fogos ativa Glowing',
                  },
                  {
                    key: 'catchByDamage' as const,
                    label: 'Captura por 1 Golpe',
                    desc: 'Ignora hider-hits e captura no 1º toque',
                  },
                  {
                    key: 'hideNametags' as const,
                    label: 'Ocultar Nicks (sem_nick)',
                    desc: 'Usa /team add sem_nick e /team join',
                  },
                  {
                    key: 'disableLocatorBar' as const,
                    label: 'Desligar Locator Bar',
                    desc: 'Define GameRule LOCATOR_BAR = false',
                  },
                ].map((m) => (
                  <label
                    key={m.key}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-slate-900/60 p-3 cursor-pointer hover:border-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={arena.mechanics[m.key]}
                      onChange={(e) => updateMechanic(m.key, e.target.checked)}
                      className="mt-0.5 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500"
                    />
                    <div>
                      <div className="text-xs font-medium text-slate-100">{m.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                    </div>
                  </label>
                ))}

                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-100 mb-1">
                      nametagVisibility (sem_nick)
                    </span>
                    <select
                      value={arena.mechanics.nametagVisibility}
                      disabled={!arena.mechanics.hideNametags}
                      onChange={(e) =>
                        updateMechanic('nametagVisibility', e.target.value as NametagVisibilityMode)
                      }
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 disabled:opacity-40 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="never">never (ninguém vê)</option>
                      <option value="hideForOtherTeams">hideForOtherTeams (só aliados)</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>

            {/* Spawn Points Table */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-semibold text-slate-300">
                  Pontos da Arena (/esconde arena set {arena.id} &lt;ponto&gt;)
                </h3>
                <button
                  type="button"
                  disabled={isLocked || Object.keys(arena.locations).length === 0}
                  onClick={() => {
                    const res = onClearAllPoints(arena.id);
                    setFeedback(res.message);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-35 transition-colors"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Limpar todos os sets
                </button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Ponto</th>
                      <th className="py-2.5 px-3 font-medium">X</th>
                      <th className="py-2.5 px-3 font-medium">Y</th>
                      <th className="py-2.5 px-3 font-medium">Z</th>
                      <th className="py-2.5 px-3 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 font-mono tabular-nums">
                    {POINT_KEYS.map(({ key, label, required }) => {
                      const loc = arena.locations[key];
                      return (
                        <tr key={key} className="hover:bg-slate-900/40">
                          <td className="py-2 px-3 font-sans">
                            <span className="font-medium text-slate-200">{label}</span>
                            {required && !loc && (
                              <span className="ml-2 text-[11px] text-amber-400">Obrigatório</span>
                            )}
                          </td>
                          {loc ? (
                            <>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  value={loc.x}
                                  onChange={(e) => updateCoord(key, 'x', Number(e.target.value))}
                                  className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  value={loc.y}
                                  onChange={(e) => updateCoord(key, 'y', Number(e.target.value))}
                                  className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  value={loc.z}
                                  onChange={(e) => updateCoord(key, 'z', Number(e.target.value))}
                                  className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-3 text-right font-sans">
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => clearPoint(key)}
                                  className="text-xs text-slate-400 hover:text-red-400 disabled:opacity-35 transition-colors"
                                >
                                  Limpar
                                </button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td colSpan={3} className="py-2 px-3 text-slate-500 font-sans">
                                Não definido
                              </td>
                              <td className="py-2 px-3 text-right font-sans">
                                <button
                                  type="button"
                                  onClick={() => setDefaultPoint(key)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                                >
                                  <MapPin className="w-3 h-3" />
                                  Definir
                                </button>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
