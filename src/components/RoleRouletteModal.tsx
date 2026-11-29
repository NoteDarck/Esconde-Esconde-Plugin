import React from 'react';
import { PlayerRole, RouletteState } from '../engine/types';
import { MinecraftItemIcon } from './MinecraftIcons';

interface RoleRouletteModalProps {
  roulette: RouletteState;
  humanRole: PlayerRole | null;
}

export const RoleRouletteModal: React.FC<RoleRouletteModalProps> = ({ roulette, humanRole }) => {
  if (!roulette.active) return null;

  const isRevealed = roulette.phase === 'REVEALED';
  const showHunter = isRevealed ? humanRole === 'HUNTER' : roulette.centerIsHunter;

  const centerTitle = isRevealed
    ? humanRole === 'HUNTER'
      ? 'PEGADOR ESCOLHIDO'
      : 'ESCONDEDOR ESCOLHIDO'
    : roulette.centerIsHunter
      ? 'PEGADOR'
      : 'ESCONDEDOR';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Roleta de funções"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#1E2433] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700/80 pb-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Roleta de funções</h3>
            <p className="text-xs text-slate-400">
              {isRevealed
                ? 'Sua função foi definida para a partida'
                : 'Inventário bloqueado durante o sorteio da rodada 1'}
            </p>
          </div>
          <span className="font-mono text-xs text-amber-400 tabular-nums">
            {isRevealed ? 'Revelado' : `${Math.min(100, Math.round((roulette.ticksElapsed / roulette.totalTicks) * 100))}%`}
          </span>
        </div>

        {/* 9x3 Minecraft Chest Grid (27 slots) */}
        <div className="grid grid-cols-9 gap-1.5 rounded-lg bg-[#0F131D] p-2.5 border border-slate-800">
          {Array.from({ length: 27 }, (_, slot) => {
            if (slot === 11) {
              return (
                <div
                  key={slot}
                  className="aspect-square rounded border border-emerald-500/40 bg-emerald-950/50 flex flex-col items-center justify-center p-1"
                  title="ESCONDEDOR"
                >
                  <MinecraftItemIcon material="GREEN_WOOL" className="w-6 h-6" />
                </div>
              );
            }
            if (slot === 15) {
              return (
                <div
                  key={slot}
                  className="aspect-square rounded border border-red-500/40 bg-red-950/50 flex flex-col items-center justify-center p-1"
                  title="PEGADOR"
                >
                  <MinecraftItemIcon material="RED_WOOL" className="w-6 h-6" />
                </div>
              );
            }
            if (slot === 13) {
              return (
                <div
                  key={slot}
                  className={`aspect-square rounded border-2 flex flex-col items-center justify-center p-1 transition-transform duration-150 ${
                    showHunter
                      ? 'border-red-400 bg-red-900/50 scale-105'
                      : 'border-emerald-400 bg-emerald-900/50 scale-105'
                  }`}
                  title={centerTitle}
                >
                  <MinecraftItemIcon
                    material={showHunter ? 'RED_WOOL' : 'GREEN_WOOL'}
                    className="w-7 h-7"
                  />
                </div>
              );
            }
            return (
              <div
                key={slot}
                className="aspect-square rounded border border-slate-800/80 bg-slate-900/60"
              />
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between text-sm">
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="text-emerald-400">Slot 11: ESCONDEDOR</span>
            <span className="text-red-400">Slot 15: PEGADOR</span>
          </div>
          <span
            className={`font-semibold tracking-wide ${
              showHunter ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {centerTitle}
          </span>
        </div>
      </div>
    </div>
  );
};
