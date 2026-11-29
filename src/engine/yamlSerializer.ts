import { ArenaDefinition, GlobalSettings, ItemDefinition, SpawnPointKey } from './types';

function locYaml(indent: string, key: string, loc?: { world: string; x: number; y: number; z: number; yaw: number; pitch: number }): string[] {
  if (!loc) return [];
  return [
    `${indent}${key}:`,
    `${indent}  world: ${loc.world}`,
    `${indent}  x: ${loc.x.toFixed(1)}`,
    `${indent}  y: ${loc.y.toFixed(1)}`,
    `${indent}  z: ${loc.z.toFixed(1)}`,
    `${indent}  yaw: ${loc.yaw.toFixed(1)}`,
    `${indent}  pitch: ${loc.pitch.toFixed(1)}`,
  ];
}

export function serializeConfigYml(arenas: ArenaDefinition[], settings: GlobalSettings): string {
  const lines: string[] = [
    '# Configuração geral; as arenas ficam neste mesmo arquivo para facilitar backup e edição.',
  ];

  if (arenas.length === 0) {
    lines.push('arenas: {}');
  } else {
    lines.push('arenas:');
    for (const a of arenas) {
      lines.push(`  ${a.id}:`);
      lines.push(`    enabled: ${a.enabled}`);
      lines.push(`    min-players: ${a.minPlayers}`);
      lines.push(`    max-players: ${a.maxPlayers}`);
      lines.push(`    hunters: ${a.hunters}`);
      lines.push(`    auto-start:`);
      lines.push(`      enabled: ${a.autoStart}`);
      lines.push(`      countdown-seconds: ${a.autoStartSeconds}`);
      lines.push(`    rounds: ${a.rounds}`);
      lines.push(`    preparation-seconds: ${a.preparationSeconds}`);
      lines.push(`    round-seconds: ${a.roundSeconds}`);
      lines.push(`    between-rounds-seconds: ${a.betweenRoundsSeconds}`);
      lines.push(`    hider-hits: ${a.hiderHits}`);
      lines.push(`    firework-interval-seconds: ${a.fireworkIntervalSeconds}`);
      lines.push(`    spectators:`);
      lines.push(`      allow-join: ${a.spectatorsAllowJoin}`);
      lines.push(`      max: ${a.spectatorsMax}`);
      lines.push(`    mechanics:`);
      lines.push(`      translocation: ${a.mechanics.translocation}`);
      lines.push(`      fireworks: ${a.mechanics.fireworks}`);
      lines.push(`      catch-by-damage: ${a.mechanics.catchByDamage}`);
      lines.push(`      disable-locator-bar: ${a.mechanics.disableLocatorBar}`);
      lines.push(`      hide-nametags: ${a.mechanics.hideNametags}`);
      lines.push(`      nametag-visibility: ${a.mechanics.nametagVisibility}`);
      const pointKeys: SpawnPointKey[] = [
        'lobby',
        'hider-spawn',
        'hunter-spawn',
        'spectator-spawn',
        'exit',
        'pos1',
        'pos2',
      ];
      for (const pk of pointKeys) {
        lines.push(...locYaml('    ', pk, a.locations[pk]));
      }
    }
  }

  lines.push('settings:');
  lines.push(`  config-version: 3`);
  lines.push(`  clear-inventory-on-join: ${settings.clearInventoryOnJoin}`);
  lines.push(`  restore-players-after-game: ${settings.restorePlayersAfterGame}`);
  lines.push(`  join-cooldown-seconds: ${settings.joinCooldownSeconds}`);
  lines.push('role-roulette:');
  lines.push(`  enabled: ${settings.roleRoulette.enabled}`);
  lines.push(`  duration-ticks: ${settings.roleRoulette.durationTicks}`);
  lines.push(`  interval-ticks: ${settings.roleRoulette.intervalTicks}`);
  lines.push(`  reveal-ticks: ${settings.roleRoulette.revealTicks}`);
  lines.push('spectator-settings:');
  lines.push(`  enabled: ${settings.spectatorSettings.enabled}`);
  lines.push(`  allow-join-during-game: ${settings.spectatorSettings.allowJoinDuringGame}`);
  lines.push(`  allow-join-during-final-round: ${settings.spectatorSettings.allowJoinDuringFinalRound}`);
  lines.push(`  allow-join-when-arena-full: ${settings.spectatorSettings.allowJoinWhenArenaFull}`);
  lines.push(`  max-spectators-per-arena: ${settings.spectatorSettings.maxSpectatorsPerArena}`);
  lines.push('messages:');
  for (const [k, v] of Object.entries(settings.messages)) {
    lines.push(`  ${k}: '${v.replace(/'/g, "''")}'`);
  }

  return lines.join('\n') + '\n';
}

export function serializeItemsYml(items: ItemDefinition[]): string {
  const lines: string[] = [
    '# Itens do Esconde-Esconde.',
    '# Ações disponíveis: [COMMAND], [CONSOLE], [MESSAGE], [LEAVE], [RETURN], [MENU]',
    'items:',
  ];

  for (const item of items) {
    lines.push(`  ${item.id}:`);
    lines.push(`    enabled: ${item.enabled}`);
    lines.push(`    material: ${item.material}`);
    lines.push(`    amount: ${item.amount}`);
    if (item.glow) lines.push(`    glow: true`);
    if (item.name) lines.push(`    name: '${item.name.replace(/'/g, "''")}'`);
    if (item.color) lines.push(`    color: '${item.color}'`);
    if (item.lore && item.lore.length > 0) {
      lines.push('    lore:');
      for (const l of item.lore) {
        lines.push(`      - '${l.replace(/'/g, "''")}'`);
      }
    }
    if (item.slot !== undefined) lines.push(`    slot: ${item.slot}`);
    if (item.allowMove !== undefined) lines.push(`    allow-move: ${item.allowMove}`);
    if (item.allowDrop !== undefined) lines.push(`    allow-drop: ${item.allowDrop}`);
    if (item.click) lines.push(`    click: ${item.click}`);
    if (item.enchantments && Object.keys(item.enchantments).length > 0) {
      lines.push('    enchantments:');
      for (const [ench, lvl] of Object.entries(item.enchantments)) {
        lines.push(`      ${ench}: ${lvl}`);
      }
    }
    if (item.actions && item.actions.length > 0) {
      lines.push('    actions:');
      for (const act of item.actions) {
        lines.push(`      - '${act.replace(/'/g, "''")}'`);
      }
    }
  }

  return lines.join('\n') + '\n';
}
