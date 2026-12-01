package br.com.notedarck.esconde;

import org.bukkit.Bukkit;
import org.bukkit.OfflinePlayer;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Player;

import java.io.File;
import java.io.IOException;
import java.util.*;

/**
 * Conta e persiste os pontos e as vitórias de cada jogador (points.yml).
 * Os valores ficam por UUID, então funcionam tanto para jogadores online quanto offline
 * e podem ser lidos por placeholders (PlaceholderAPI) em holograms, como o FancyHolograms.
 */
public final class PointsStore {
    private final EscondeEscondePlugin plugin;
    private final File file;
    private final Map<UUID, Integer> points = new HashMap<>();
    private final Map<UUID, Integer> wins = new HashMap<>();
    private final Map<UUID, Integer> hunterWins = new HashMap<>();
    private final Map<UUID, Integer> hunterLosses = new HashMap<>();
    private final Map<UUID, Integer> hiderWins = new HashMap<>();
    private final Map<UUID, Integer> hiderLosses = new HashMap<>();
    private final Map<UUID, String> names = new HashMap<>();

    PointsStore(EscondeEscondePlugin plugin) {
        this.plugin = plugin;
        this.file = new File(plugin.getDataFolder(), "points.yml");
        load();
    }

    /** Liga/desliga a contagem de pontos (config.yml -> points.enabled). */
    public boolean enabled() { return plugin.getConfig().getBoolean("points.enabled", true); }
    /** Pontos concedidos a cada jogador do time vencedor de uma rodada. */
    public int perRoundWin() { return Math.max(0, plugin.getConfig().getInt("points.per-round-win", 3)); }
    /** Bônus concedido ao time que vence a partida inteira (0 desativa). */
    public int perGameWin() { return Math.max(0, plugin.getConfig().getInt("points.per-game-win", 0)); }

    private void load() {
        points.clear(); wins.clear(); hunterWins.clear(); hunterLosses.clear(); hiderWins.clear(); hiderLosses.clear(); names.clear();
        if (!file.exists()) return;
        YamlConfiguration data = YamlConfiguration.loadConfiguration(file);
        ConfigurationSection section = data.getConfigurationSection("players");
        if (section == null) return;
        for (String key : section.getKeys(false)) {
            UUID id;
            try { id = UUID.fromString(key); } catch (IllegalArgumentException e) { continue; }
            points.put(id, Math.max(0, section.getInt(key + ".points", 0)));
            wins.put(id, Math.max(0, section.getInt(key + ".wins", 0)));
            hunterWins.put(id, Math.max(0, section.getInt(key + ".hunter-wins", 0)));
            hunterLosses.put(id, Math.max(0, section.getInt(key + ".hunter-losses", 0)));
            hiderWins.put(id, Math.max(0, section.getInt(key + ".hider-wins", 0)));
            hiderLosses.put(id, Math.max(0, section.getInt(key + ".hider-losses", 0)));
            String name = section.getString(key + ".name");
            if (name != null && !name.isBlank()) names.put(id, name);
        }
    }

    public int points(UUID id) { return id == null ? 0 : points.getOrDefault(id, 0); }
    public int wins(UUID id) { return id == null ? 0 : wins.getOrDefault(id, 0); }
    public int hunterWins(UUID id) { return id == null ? 0 : hunterWins.getOrDefault(id, 0); }
    public int hunterLosses(UUID id) { return id == null ? 0 : hunterLosses.getOrDefault(id, 0); }
    public int hiderWins(UUID id) { return id == null ? 0 : hiderWins.getOrDefault(id, 0); }
    public int hiderLosses(UUID id) { return id == null ? 0 : hiderLosses.getOrDefault(id, 0); }
    public String name(UUID id) { return id == null ? "" : names.getOrDefault(id, id.toString()); }

    /** Soma pontos a um jogador. */
    public void addPoints(Player p, int amount) {
        if (p == null || amount == 0) return;
        UUID id = p.getUniqueId();
        names.put(id, p.getName());
        points.merge(id, amount, Integer::sum);
        save();
    }

    /** Registra a vitória de rodada (e os pontos associados a ela) de um jogador. */
    public void addWin(Player p, int pointsAmount) {
        if (p == null) return;
        UUID id = p.getUniqueId();
        names.put(id, p.getName());
        wins.merge(id, 1, Integer::sum);
        if (pointsAmount > 0) points.merge(id, pointsAmount, Integer::sum);
        save();
    }

    /** Registra o resultado da rodada considerando a função exercida no início dela. */
    public void addRoleResult(Player p, ArenaGame.Role role, boolean won) {
        if (p == null || role == null) return;
        UUID id = p.getUniqueId();
        names.put(id, p.getName());
        Map<UUID, Integer> target;
        if (role == ArenaGame.Role.HUNTER) target = won ? hunterWins : hunterLosses;
        else target = won ? hiderWins : hiderLosses;
        target.merge(id, 1, Integer::sum);
        save();
    }

    /** Localiza o UUID por nome: primeiro online, depois o último nome conhecido, por fim a cache do servidor. */
    public UUID resolve(String name) {
        if (name == null) return null;
        Player online = Bukkit.getPlayerExact(name);
        if (online != null) return online.getUniqueId();
        for (Map.Entry<UUID, String> entry : names.entrySet())
            if (entry.getValue().equalsIgnoreCase(name)) return entry.getKey();
        OfflinePlayer offline = Bukkit.getOfflinePlayer(name);
        return offline == null ? null : offline.getUniqueId();
    }

    /** Ranking por pontos (jogadores com zero pontos ficam de fora). */
    public List<UUID> top(int limit) {
        return points.entrySet().stream()
                .filter(e -> e.getValue() > 0)
                .sorted((a, b) -> Integer.compare(b.getValue(), a.getValue()))
                .limit(Math.max(0, limit))
                .map(Map.Entry::getKey)
                .toList();
    }

    public synchronized void save() {
        YamlConfiguration out = new YamlConfiguration();
        Set<UUID> all = new HashSet<>(points.keySet());
        all.addAll(wins.keySet());
        all.addAll(hunterWins.keySet());
        all.addAll(hunterLosses.keySet());
        all.addAll(hiderWins.keySet());
        all.addAll(hiderLosses.keySet());
        for (UUID id : all) {
            out.set("players." + id + ".name", names.getOrDefault(id, id.toString()));
            out.set("players." + id + ".points", points.getOrDefault(id, 0));
            out.set("players." + id + ".wins", wins.getOrDefault(id, 0));
            out.set("players." + id + ".hunter-wins", hunterWins.getOrDefault(id, 0));
            out.set("players." + id + ".hunter-losses", hunterLosses.getOrDefault(id, 0));
            out.set("players." + id + ".hider-wins", hiderWins.getOrDefault(id, 0));
            out.set("players." + id + ".hider-losses", hiderLosses.getOrDefault(id, 0));
        }
        try {
            if (!plugin.getDataFolder().exists() && !plugin.getDataFolder().mkdirs())
                plugin.getLogger().warning("Não foi possível criar a pasta do plugin para salvar points.yml.");
            out.save(file);
        } catch (IOException e) {
            plugin.getLogger().warning("Falha ao salvar points.yml: " + e.getMessage());
        }
    }
}
