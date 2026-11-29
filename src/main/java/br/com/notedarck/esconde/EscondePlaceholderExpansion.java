package br.com.notedarck.esconde;

import me.clip.placeholderapi.expansion.PlaceholderExpansion;
import org.bukkit.OfflinePlayer;

import java.util.Locale;

/** Expõe placeholders do minigame via PlaceholderAPI. */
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
        return null;
    }
}
