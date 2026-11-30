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

        // Função atual do jogador: usada pelo TAB (prefixo [PEGADOR]/[ESCONDEDOR]) e por holograms.
        ArenaGame.Role role = roleOf(player);
        if (lower.equals("role")) {
            return role == null ? "" : (role == ArenaGame.Role.HUNTER ? "procurador" : "escondedor");
        }
        if (lower.equals("tagprefix") || lower.equals("team_prefix")) {
            if (role == null) return "";
            return role == ArenaGame.Role.HUNTER ? "§c[PEGADOR] §f" : "§a[ESCONDEDOR] §f";
        }
        if (lower.equals("hide_nametag")) {
            // "true" quando o nick do escondedor deve sumir (nametag-visibility = never / hideforotherteams).
            if (player == null || role != ArenaGame.Role.HIDER) return "false";
            ArenaGame game = plugin.games().gameOf(player.getUniqueId());
            if (game == null) return "false";
            String mode = game.nametagVisibility();
            return (mode.equals("never") || mode.equals("hideforotherteams") || mode.equals("hide-for-other-teams")) ? "true" : "false";
        }

        PointsStore store = plugin.points();
        if (store != null) {
            if (lower.equals("points")) return String.valueOf(store.points(player == null ? null : player.getUniqueId()));
            if (lower.startsWith("points_")) {
                UUID id = store.resolve(params.substring("points_".length()));
                return String.valueOf(store.points(id));
            }
            if (lower.equals("wins")) return String.valueOf(store.wins(player == null ? null : player.getUniqueId()));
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

    /** Papel do jogador na partida em que está (null se não estiver jogando). */
    private ArenaGame.Role roleOf(OfflinePlayer player) {
        if (player == null) return null;
        ArenaGame game = plugin.games().gameOf(player.getUniqueId());
        return game == null ? null : game.role(player.getUniqueId());
    }
}
