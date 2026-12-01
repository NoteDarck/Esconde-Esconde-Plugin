package br.com.notedarck.esconde;

import org.bukkit.Location;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.FileConfiguration;
import java.util.*;

public final class ArenaManager {
    private final EscondeEscondePlugin plugin;
    private final Map<String, ArenaDefinition> arenas = new LinkedHashMap<>();
    ArenaManager(EscondeEscondePlugin plugin) { this.plugin = plugin; load(); }
    /** Lê a configuração atual do plugin a cada chamada; sem isso o /esconde reload leria dados antigos. */
    private FileConfiguration config() { return plugin.getConfig(); }
    public void load() {
        migrateDefaults();
        arenas.clear(); ConfigurationSection section = config().getConfigurationSection("arenas");
        if ((section == null || section.getKeys(false).isEmpty()) && config().isConfigurationSection("arena")) migrateLegacy();
        FileConfiguration config = config();
        section = config.getConfigurationSection("arenas");
        if (section != null) for (String id : section.getKeys(false)) arenas.put(id.toLowerCase(Locale.ROOT), new ArenaDefinition(id, config));
    }
    private void migrateDefaults() {
        FileConfiguration config = config();
        int version = config.getInt("settings.config-version", 1);
        if (version < 2) {
            ConfigurationSection section = config.getConfigurationSection("arenas");
            if (section != null) for (String id : section.getKeys(false)) {
                String base = "arenas." + id;
                config.set(base + ".mechanics.translocation", false);
                config.set(base + ".mechanics.fireworks", false);
                config.set(base + ".mechanics.disable-locator-bar", true);
                config.set(base + ".mechanics.hide-nametags", true);
            }
            version = 2;
        }
        if (version < 3) {
            // Releases antigas criavam uma arena principal vazia. Remova apenas esse preset sem pontos.
            if (isEmptyArena("principal")) config.set("arenas.principal", null);
            config.set("settings.config-version", 3);
            plugin.saveConfig();
        }
        if (version < 4) {
            // 1.4.0: timer de fogos por arena e modo de visibilidade do nametag (never / hideForOtherTeams / always).
            ConfigurationSection section = config.getConfigurationSection("arenas");
            if (section != null) for (String id : section.getKeys(false)) {
                String base = "arenas." + id;
                if (!config.contains(base + ".firework-interval-seconds")) config.set(base + ".firework-interval-seconds", 90);
                if (!config.contains(base + ".mechanics.nametag-visibility"))
                    config.set(base + ".mechanics.nametag-visibility", config.getBoolean(base + ".mechanics.hide-nametags", true) ? "never" : "always");
            }
            config.set("settings.config-version", 4);
            plugin.saveConfig();
        }
        if (version < 5) {
            // 1.4.1: expõe o tempo de espera (auto-start) de cada arena para ficar visível e editável no config.yml.
            ConfigurationSection section = config.getConfigurationSection("arenas");
            if (section != null) for (String id : section.getKeys(false)) {
                String base = "arenas." + id;
                if (!config.contains(base + ".auto-start.enabled")) config.set(base + ".auto-start.enabled", true);
                if (!config.contains(base + ".auto-start.countdown-seconds")) config.set(base + ".auto-start.countdown-seconds", 20);
            }
            config.set("settings.config-version", 5);
            plugin.saveConfig();
        }
        if (version < 6) {
            // 1.4.9: pontuação por jogador (points.yml), exposta por placeholders.
            if (!config.contains("points.enabled")) config.set("points.enabled", true);
            if (!config.contains("points.per-round-win")) config.set("points.per-round-win", 3);
            if (!config.contains("points.per-game-win")) config.set("points.per-game-win", 0);
            config.set("settings.config-version", 6);
            plugin.saveConfig();
        }
        if (version < 7) {
            // 1.4.13: respawn seguro do procurador e regeneração opcional após a morte.
            if (!config.contains("combat.hunter-respawn.regeneration.enabled")) config.set("combat.hunter-respawn.regeneration.enabled", true);
            if (!config.contains("combat.hunter-respawn.regeneration.duration-seconds")) config.set("combat.hunter-respawn.regeneration.duration-seconds", 4);
            if (!config.contains("combat.hunter-respawn.regeneration.amplifier")) config.set("combat.hunter-respawn.regeneration.amplifier", 1);
            config.set("settings.config-version", 7);
            plugin.saveConfig();
        }
    }
    private boolean isEmptyArena(String id) {
        FileConfiguration config = config();
        String base = "arenas." + id + ".";
        if (!config.isConfigurationSection("arenas." + id)) return false;
        return config.get(base + "lobby") == null && config.get(base + "hider-spawn") == null
                && config.get(base + "hunter-spawn") == null && config.get(base + "spectator-spawn") == null
                && config.get(base + "pos1") == null && config.get(base + "pos2") == null;
    }
    private void migrateLegacy() { FileConfiguration config = config(); config.set("arenas.principal.enabled", true); copy("arena.min-players", "arenas.principal.min-players", 2); copy("arena.max-players", "arenas.principal.max-players", 16); copy("arena.min-hunters", "arenas.principal.hunters", 1); copy("arena.hide-time-seconds", "arenas.principal.preparation-seconds", 30); copy("arena.game-time-seconds", "arenas.principal.round-seconds", 600); copy("arena.end-time-seconds", "arenas.principal.between-rounds-seconds", 8); copyLocation("lobby", "lobby"); copyLocation("hider-spawn", "hider-spawn"); copyLocation("hunter-spawn", "hunter-spawn"); copyLocation("spectator-spawn", "spectator-spawn"); config.set("arenas.principal.rounds", 3); config.set("arenas.principal.mechanics.translocation", false); config.set("arenas.principal.mechanics.fireworks", false); config.set("arenas.principal.mechanics.disable-locator-bar", true); config.set("arenas.principal.mechanics.hide-nametags", true); config.set("arenas.principal.exit", null); plugin.saveConfig(); }
    private void copy(String from, String to, Object fallback) { config().set(to, config().get(from, fallback)); }
    private void copyLocation(String old, String modern) { FileConfiguration config = config(); String source = "arena." + old; String dest = "arenas.principal." + modern; for (String key : List.of("world","x","y","z","yaw","pitch")) if (config.contains(source+"."+key)) config.set(dest+"."+key, config.get(source+"."+key)); }
    public Collection<ArenaDefinition> all() { return Collections.unmodifiableCollection(arenas.values()); }
    public ArenaDefinition get(String id) { return id == null ? null : arenas.get(id.toLowerCase(Locale.ROOT)); }
    public boolean create(String id) { if (id == null || id.isBlank() || arenas.containsKey(id.toLowerCase(Locale.ROOT))) return false; FileConfiguration config = config(); String key = id.toLowerCase(Locale.ROOT); config.set("arenas."+key+".enabled", true); config.set("arenas."+key+".min-players", 2); config.set("arenas."+key+".max-players", 16); config.set("arenas."+key+".hunters", 1); config.set("arenas."+key+".rounds", 3); config.set("arenas."+key+".auto-start.enabled", true); config.set("arenas."+key+".auto-start.countdown-seconds", 20); config.set("arenas."+key+".preparation-seconds", 30); config.set("arenas."+key+".round-seconds", 600); config.set("arenas."+key+".between-rounds-seconds", 8); config.set("arenas."+key+".firework-interval-seconds", 90); config.set("arenas."+key+".mechanics.translocation", false); config.set("arenas."+key+".mechanics.fireworks", false); config.set("arenas."+key+".mechanics.disable-locator-bar", true); config.set("arenas."+key+".mechanics.hide-nametags", true); config.set("arenas."+key+".mechanics.nametag-visibility", "never"); config.set("arenas."+key+".exit", null); plugin.saveConfig(); load(); return true; }
    public boolean remove(String id) { ArenaDefinition a = get(id); if (a == null || plugin.games().isActive(a.id())) return false; config().set("arenas."+a.id(), null); plugin.saveConfig(); load(); return true; }
}
