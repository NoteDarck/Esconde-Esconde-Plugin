package br.com.notedarck.esconde;

import me.clip.placeholderapi.expansion.PlaceholderExpansion;
import org.bukkit.OfflinePlayer;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Expõe placeholders do minigame via PlaceholderAPI (TAB, FancyHolograms, placares etc.). */
public final class EscondePlaceholderExpansion extends PlaceholderExpansion {
    private final EscondeEscondePlugin plugin;

    public EscondePlaceholderExpansion(EscondeEscondePlugin plugin) { this.plugin = plugin; }

    @Override public String getIdentifier() { return "esconde"; }
    @Override public String getAuthor() { return "NoteDarck"; }
    @Override public String getVersion() { return plugin.getDescription().getVersion(); }
    @Override public boolean persist() { return true; }

    @Override
    public String onRequest(OfflinePlayer player, String params) {
        if (params == null) return null;
        String lower = params.toLowerCase(Locale.ROOT);

        if (lower.equals("players_all") || lower.equals("players_total")) {
            int total = 0;
            for (ArenaGame game : plugin.games().all()) total += game.players();
            return String.valueOf(total);
        }
        if (lower.startsWith("players_")) {
            // %esconde_players_<arena>% -> jogadores ativos na arena informada.
            String arenaId = params.substring("players_".length());
            ArenaGame game = plugin.games().game(arenaId);
            return game == null ? "0" : String.valueOf(game.players());
        }
        if (lower.startsWith("state_")) {
            String arenaId = params.substring("state_".length());
            ArenaGame game = plugin.games().game(arenaId);
            return game == null ? "" : game.state().name();
        }

        UUID uuid = player == null ? null : player.getUniqueId();

        // Função atual do jogador: usada pelo TAB (prefixo [PEGADOR]/[ESCONDEDOR]) e por holograms.
        if (lower.equals("role")) return plugin.roleName(uuid);
        if (lower.equals("tagprefix") || lower.equals("team_prefix")) return plugin.tagPrefix(uuid);
        if (lower.equals("hide_nametag")) return plugin.hideNametag(uuid) ? "true" : "false";

        PointsStore store = plugin.points();
        if (store != null) {
            if (lower.equals("points")) return String.valueOf(store.points(uuid));
            if (lower.startsWith("points_")) {
                UUID id = store.resolve(params.substring("points_".length()));
                return String.valueOf(store.points(id));
            }
            if (lower.equals("wins")) return String.valueOf(store.wins(uuid));
            if (lower.startsWith("wins_")) {
                UUID id = store.resolve(params.substring("wins_".length()));
                return String.valueOf(store.wins(id));
            }
            // %esconde_top_<n>_name% e %esconde_top_<n>_points% -> ranking por pontos.
            if (lower.startsWith("top_")) {
                String[] parts = lower.split("_");
                if (parts.length >= 3) {
                    try {
                        int rank = Integer.parseInt(parts[1]);
                        List<UUID> top = store.top(rank);
                        if (rank < 1 || top.size() < rank) return "";
                        UUID id = top.get(rank - 1);
                        if (parts[2].equals("name")) return store.name(id);
                        if (parts[2].equals("points")) return String.valueOf(store.points(id));
                    } catch (NumberFormatException ignored) { }
                }
                return "";
            }
        }
        return null;
    }
}
