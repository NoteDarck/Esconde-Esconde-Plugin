import React, { useEffect, useRef, useState } from 'react';
import { Terminal, Trash2 } from 'lucide-react';
import { ConsoleLogEntry } from '../engine/types';
import { parseMinecraftText } from '../engine/pluginLogic';

interface CommandConsoleViewProps {
  logs: ConsoleLogEntry[];
  onExecuteCommand: (raw: string) => void;
  onClearLogs: () => void;
}

const QUICK_COMMANDS = [
  '/esconde ajuda',
  '/esconde status',
  '/esconde arena listar',
  '/esconde entrar sorteado',
  '/esconde sair',
  '/esconde arena criar mario',
  '/esconde arena clear escola',
  '/esconde placeholder &7Jogadores: &e%esconde_players_escola%',
  '/esconde iniciar escola',
  '/esconde parar escola',
  '/esconde reload',
];

export const CommandConsoleView: React.FC<CommandConsoleViewProps> = ({
  logs,
  onExecuteCommand,
  onClearLogs,
}) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onExecuteCommand(trimmed);
    setInput('');
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0D1322] px-5 py-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-amber-400" />
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Console de Comandos (/esconde)
          </h2>
        </div>

        <button
          type="button"
          onClick={onClearLogs}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Limpar
        </button>
      </div>

      {/* Quick Commands */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 bg-slate-950/60 px-5 py-2.5">
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => onExecuteCommand(cmd)}
            className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 transition-colors whitespace-nowrap"
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Scrollable Chat/Log Output */}
      <div
        ref={scrollRef}
        className="h-[440px] overflow-y-auto bg-[#070B14] p-4 font-mono text-xs space-y-1.5"
      >
        {logs.length === 0 ? (
          <div className="text-slate-500">Nenhuma mensagem registrada. Execute /esconde ajuda para iniciar.</div>
        ) : (
          logs.map((entry) => {
            const segments = parseMinecraftText(entry.text);
            return (
              <div key={entry.id} className="leading-relaxed flex items-baseline gap-2.5">
                <span className="text-slate-600 shrink-0 tabular-nums">{entry.timestamp}</span>
                <span className="break-words">
                  {segments.map((seg, idx) => (
                    <span
                      key={idx}
                      style={{
                        color: seg.color,
                        fontWeight: seg.bold ? 700 : 400,
                      }}
                    >
                      {seg.text}
                    </span>
                  ))}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Command Input Bar */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-800 bg-[#0D1322] p-3">
        <span className="font-mono text-xs text-amber-400 pl-2">&gt;</span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Digite um comando (ex: /esconde entrar escola ou /esconde status)"
          className="flex-1 bg-transparent font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none py-1.5"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          Executar
        </button>
      </form>
    </div>
  );
};
