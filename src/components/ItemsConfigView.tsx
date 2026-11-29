import React, { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { ArenaDefinition, ArenaSession, GlobalSettings, ItemDefinition } from '../engine/types';
import { serializeConfigYml, serializeItemsYml } from '../engine/yamlSerializer';
import {
  parseMinecraftText,
  resolveEscondePlaceholders,
  stripMinecraftCodes,
} from '../engine/pluginLogic';
import { MinecraftItemIcon } from './MinecraftIcons';

interface ItemsConfigViewProps {
  arenas: ArenaDefinition[];
  sessions: Record<string, ArenaSession>;
  settings: GlobalSettings;
  items: ItemDefinition[];
  onUpdateSettings: (next: GlobalSettings) => void;
  onUpdateItem: (item: ItemDefinition) => void;
}

export const ItemsConfigView: React.FC<ItemsConfigViewProps> = ({
  arenas,
  sessions,
  settings,
  items,
  onUpdateSettings,
  onUpdateItem,
}) => {
  const [selectedItemId, setSelectedItemId] = useState<string>(items[0]?.id ?? 'exit');
  const [yamlTab, setYamlTab] = useState<'config' | 'items'>('config');
  const [copied, setCopied] = useState(false);

  const selectedItem = items.find((i) => i.id === selectedItemId) ?? items[0];
  const configYamlText = serializeConfigYml(arenas, settings);
  const itemsYamlText = serializeItemsYml(items);
  const activeYaml = yamlTab === 'config' ? configYamlText : itemsYamlText;

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeYaml);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([activeYaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = yamlTab === 'config' ? 'config.yml' : 'items.yml';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 6 cols: Item Editor + Global Roulette/Spectator Settings */}
      <div className="lg:col-span-6 space-y-5">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Itens do Plugin (items.yml)
            </h2>
            <select
              value={selectedItem?.id ?? ''}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} ({item.material})
                </option>
              ))}
            </select>
          </div>

          {selectedItem && (
            <div className="space-y-4 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center shrink-0">
                  <MinecraftItemIcon
                    material={selectedItem.material}
                    color={selectedItem.color}
                    className="w-7 h-7"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {stripMinecraftCodes(selectedItem.name)}
                  </div>
                  <div className="text-xs font-mono text-slate-400">
                    {selectedItem.material} · slot {selectedItem.slot ?? 'auto'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedItem.enabled}
                    onChange={(e) =>
                      onUpdateItem({ ...selectedItem, enabled: e.target.checked })
                    }
                    className="rounded border-slate-600 bg-slate-950 text-amber-500"
                  />
                  Ativo
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11px] text-slate-400 mb-1">Nome (&amp; cores)</span>
                  <input
                    type="text"
                    value={selectedItem.name}
                    onChange={(e) => onUpdateItem({ ...selectedItem, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] text-slate-400 mb-1">Quantidade</span>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={selectedItem.amount}
                    onChange={(e) =>
                      onUpdateItem({
                        ...selectedItem,
                        amount: Math.max(1, Number(e.target.value)),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-mono text-slate-100 tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedItem.allowMove ?? true}
                    onChange={(e) =>
                      onUpdateItem({ ...selectedItem, allowMove: e.target.checked })
                    }
                    className="rounded border-slate-600 bg-slate-950 text-amber-500"
                  />
                  allow-move
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedItem.allowDrop ?? true}
                    onChange={(e) =>
                      onUpdateItem({ ...selectedItem, allowDrop: e.target.checked })
                    }
                    className="rounded border-slate-600 bg-slate-950 text-amber-500"
                  />
                  allow-drop
                </label>
              </div>

              {selectedItem.lore && selectedItem.lore.length > 0 && (
                <div>
                  <span className="block text-[11px] text-slate-400 mb-1">
                    Lore (com placeholders resolvidos)
                  </span>
                  <div className="space-y-1 font-mono text-xs bg-slate-900 rounded-lg border border-slate-800 p-2.5">
                    {selectedItem.lore.map((line, idx) => {
                      const resolved = parseMinecraftText(
                        resolveEscondePlaceholders(line, sessions)
                      );
                      return (
                        <div key={idx} className="min-h-[16px]">
                          {resolved.map((seg, si) => (
                            <span
                              key={si}
                              style={{ color: seg.color, fontWeight: seg.bold ? 700 : 400 }}
                            >
                              {seg.text}
                            </span>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedItem.actions && selectedItem.actions.length > 0 && (
                <div>
                  <span className="block text-[11px] text-slate-400 mb-1">
                    Ações configuradas
                  </span>
                  <div className="space-y-1 font-mono text-xs text-amber-300 bg-slate-900 rounded-lg border border-slate-800 p-2.5">
                    {selectedItem.actions.map((act, idx) => (
                      <div key={idx}>{act}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Role Roulette & Spectator Settings */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Roleta e Espectadores (config.yml)
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="col-span-2 sm:col-span-1 flex items-center gap-2 text-xs text-slate-200 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.roleRoulette.enabled}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    roleRoulette: { ...settings.roleRoulette, enabled: e.target.checked },
                  })
                }
                className="rounded border-slate-600 bg-slate-950 text-amber-500"
              />
              Roleta ativa
            </label>
            <label className="block">
              <span className="block text-[11px] text-slate-400 mb-1">Duração (ticks)</span>
              <input
                type="number"
                min={20}
                max={400}
                value={settings.roleRoulette.durationTicks}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    roleRoulette: {
                      ...settings.roleRoulette,
                      durationTicks: Math.max(20, Number(e.target.value)),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-slate-400 mb-1">Intervalo (ticks)</span>
              <input
                type="number"
                min={2}
                max={40}
                value={settings.roleRoulette.intervalTicks}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    roleRoulette: {
                      ...settings.roleRoulette,
                      intervalTicks: Math.max(2, Number(e.target.value)),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-slate-400 mb-1">Revelação (ticks)</span>
              <input
                type="number"
                min={10}
                max={100}
                value={settings.roleRoulette.revealTicks}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    roleRoulette: {
                      ...settings.roleRoulette,
                      revealTicks: Math.max(10, Number(e.target.value)),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 tabular-nums"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <label className="block">
              <span className="block text-[11px] text-slate-400 mb-1">
                Espera p/ entrar na arena (s)
              </span>
              <input
                type="number"
                min={0}
                max={300}
                value={settings.joinCooldownSeconds}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    joinCooldownSeconds: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 tabular-nums"
              />
            </label>
            <p className="text-[11px] text-slate-400 pt-4">
              Define quantos segundos o jogador precisa aguardar após sair antes de entrar novamente (0 = sem espera).
            </p>
          </div>

          <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.spectatorSettings.enabled}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    spectatorSettings: {
                      ...settings.spectatorSettings,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="rounded border-slate-600 bg-slate-950 text-amber-500"
              />
              Espectadores habilitados
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.spectatorSettings.allowJoinDuringGame}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    spectatorSettings: {
                      ...settings.spectatorSettings,
                      allowJoinDuringGame: e.target.checked,
                    },
                  })
                }
                className="rounded border-slate-600 bg-slate-950 text-amber-500"
              />
              Entrar durante partida
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.spectatorSettings.allowJoinDuringFinalRound}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    spectatorSettings: {
                      ...settings.spectatorSettings,
                      allowJoinDuringFinalRound: e.target.checked,
                    },
                  })
                }
                className="rounded border-slate-600 bg-slate-950 text-amber-500"
              />
              Entrar na rodada final
            </label>
          </div>
        </div>
      </div>

      {/* Right 6 cols: Live YAML Exporter */}
      <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#111827] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 bg-[#0D1322]">
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setYamlTab('config')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                yamlTab === 'config'
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              config.yml
            </button>
            <button
              type="button"
              onClick={() => setYamlTab('items')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                yamlTab === 'items'
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              items.yml
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar .yml
            </button>
          </div>
        </div>

        <pre className="flex-1 p-4 text-xs font-mono text-slate-300 overflow-auto max-h-[600px] leading-relaxed">
          {activeYaml}
        </pre>
      </div>
    </div>
  );
};
