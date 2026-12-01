package br.com.notedarck.esconde;

import org.bukkit.Bukkit;
import org.bukkit.command.*;
import org.bukkit.entity.Player;

import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

public final class EscondeCommand implements CommandExecutor, TabCompleter {
    private final EscondeEscondePlugin plugin;
    EscondeCommand(EscondeEscondePlugin plugin) { this.plugin = plugin; }

    @Override public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (args.length == 0 || args[0].equalsIgnoreCase("help") || args[0].equalsIgnoreCase("ajuda")) {
            help(sender); return true;
        }
        String sub = args[0].toLowerCase(Locale.ROOT);
        if (sub.equals("entrar") || sub.equals("join")) return enter(sender, args);
        if (sub.equals("sair") || sub.equals("leave")) {
            Player player = player(sender);
            if (player != null && !plugin.games().leave(player)) sender.sendMessage("§cVocê não está em uma arena.");
            return true;
        }
        if (sub.equals("status")) {
            if (args.length > 1) {
                ArenaGame game = plugin.games().game(args[1]);
                if (game == null) { plugin.msg(sender, "no-arena", Map.of()); return true; }
                sender.sendMessage("§6" + game.id() + " §7| Estado: §f" + game.state() + " §7| jogadores: §f" + game.players()
                        + " §7| espectadores: §f" + game.spectators() + " §7| rodada: §f" + game.hiders() + " escondidos / " + game.hunters() + " procuradores");
            } else for (ArenaGame game : plugin.games().all())
                sender.sendMessage("§6" + game.id() + " §7| §f" + game.state() + " §7| jogadores: §f" + game.players() + " §7| espectadores: §f" + game.spectators());
            return true;
        }
        if (sub.equals("versao") || sub.equals("versão") || sub.equals("version") || sub.equals("ver")) {
            sender.sendMessage("§6§lEsconde-Esconde §fv" + plugin.getDescription().getVersion());
            sender.sendMessage("§7Autor: §f" + String.join(", ", plugin.getDescription().getAuthors()) + " §8| §7API: §f" + plugin.getDescription().getAPIVersion());
            sender.sendMessage("§7GitHub: §fhttps://github.com/NoteDarck/Esconde-Esconde-Plugin");
            return true;
        }
        if (sub.equals("estatisticas") || sub.equals("estatística") || sub.equals("estatísticas") || sub.equals("stats")) {
            Player target = player(sender);
            if (target != null) plugin.openStatisticsBook(target);
            return true;
        }
        if (sub.equals("arena") || sub.equals("mapa")) return arenaCommand(sender, args);
        if (sub.equals("time") || sub.equals("times") || sub.equals("team") || sub.equals("equipes")) return teamCommand(sender, args);
        if (!sender.hasPermission("esconde.admin")) { plugin.msg(sender, "no-permission", Map.of()); return true; }
        if (sub.equals("iniciar") || sub.equals("start")) {
            if (!sender.hasPermission("esconde.admin.start")) { plugin.msg(sender, "no-permission", Map.of()); return true; }
            if (args.length < 2) { sender.sendMessage("§cUso: /esconde iniciar <arena>"); return true; }
            ArenaGame game = plugin.games().game(args[1]);
            if (game == null || game.players() < gDef(game).minPlayers()) { plugin.msg(sender, "no-arena", Map.of()); return true; }
            plugin.games().start(args[1]); return true;
        }
        if (sub.equals("parar") || sub.equals("stop")) {
            if (!sender.hasPermission("esconde.admin.stop")) { plugin.msg(sender, "no-permission", Map.of()); return true; }
            if (args.length < 2) { sender.sendMessage("§cUso: /esconde parar <arena>"); return true; }
            plugin.games().stop(args[1]); return true;
        }
        if (sub.equals("reload")) {
            if (plugin.games().anyActive()) { sender.sendMessage("§cPare as partidas antes de recarregar."); return true; }
            plugin.reloadAll(); sender.sendMessage("§aConfiguração e arenas recarregadas."); return true;
        }
        return help(sender);
    }

    private boolean enter(CommandSender sender, String[] args) {
        Player player = player(sender);
        if (player == null) return true;
        if (!player.hasPermission("esconde.join")) { plugin.msg(sender, "no-permission", Map.of()); return true; }
        boolean explicit = args.length > 1 && !args[1].equalsIgnoreCase("sorteado") && !args[1].equalsIgnoreCase("random");
        String id = explicit ? args[1] : bestArena();
        if (id == null) {
            if (explicit) plugin.msg(sender, "no-arena", Map.of());
            else sender.sendMessage(plugin.color(plugin.getConfig().getString("messages.prefix", "")
                    + plugin.getConfig().getString("messages.no-joinable-arena",
                    "&eTodas as arenas estão em partida. Use &f/esconde entrar <arena> &epara assistir como espectador.")));
            return true;
        }
        ArenaDefinition definition = plugin.arenas().get(id);
        if (definition == null) { plugin.msg(sender, "no-arena", Map.of()); return true; }
        if (!definition.ready()) {
            plugin.msg(sender, "arena-not-ready", Map.of("arena", definition.id(), "missing", String.join(", ", definition.missingPoints())));
            return true;
        }

        // Vira espectador quando a arena foi escolhida com nome ou quando não há mais vaga de jogador
        // (é o caso do item "Próximo mapa", que usa /esconde entrar sorteado).
        ArenaGame chosen = plugin.games().game(id);
        boolean allowSpectator = explicit || (chosen != null && !chosen.canJoin());
        GameManager.EntryResult result = plugin.games().enterOrSwitch(player, id, allowSpectator);
        switch (result) {
            case JOINED -> plugin.msg(sender, "joined", Map.of("arena", definition.id(), "players", String.valueOf(plugin.games().game(id).players())));
            case SPECTATOR -> sender.sendMessage("§aVocê entrou como espectador da arena §f" + definition.id() + "§a.");
            case SAME_ARENA -> sender.sendMessage("§eVocê já está na arena §f" + definition.id() + "§e.");
            case BUSY -> sender.sendMessage("§eNão foi possível trocar para §f" + definition.id() + "§e: arena cheia, limite de espectadores atingido ou outra entrada está em andamento.");
            case INVALID -> plugin.msg(sender, "no-arena", Map.of());
        }
        return true;
    }

    private boolean arenaCommand(CommandSender sender, String[] args) {
        if (!sender.hasPermission("esconde.admin.maps")) { plugin.msg(sender, "no-permission", Map.of()); return true; }
        if (args.length < 2) { sender.sendMessage("§e/esconde arena listar|criar|remover|info|set|clear"); return true; }
        String op = args[1].toLowerCase(Locale.ROOT);
        if (op.equals("listar")) {
            for (ArenaDefinition definition : plugin.arenas().all()) sender.sendMessage("§6" + definition.id() + " §7| habilitada: " + definition.enabled() + " §7| pronta: " + definition.ready());
            return true;
        }
        if (op.equals("criar") && args.length >= 3) {
            if (plugin.arenas().create(args[2])) { plugin.games().syncArenas(); plugin.msg(sender, "created", Map.of("arena", args[2])); }
            else sender.sendMessage("§cEssa arena já existe ou o nome é inválido.");
            return true;
        }
        if (op.equals("remover") && args.length >= 3) {
            if (plugin.arenas().remove(args[2])) { plugin.games().syncArenas(); plugin.msg(sender, "removed", Map.of("arena", args[2])); }
            else sender.sendMessage("§cNão é possível remover: arena inexistente ou em funcionamento.");
            return true;
        }
        if (op.equals("info") && args.length >= 3) {
            ArenaDefinition definition = plugin.arenas().get(args[2]);
            if (definition == null) { plugin.msg(sender, "no-arena", Map.of()); return true; }
            sender.sendMessage("§6Arena §f" + definition.id() + " §7| pronta: " + definition.ready() + " | jogadores: " + definition.minPlayers() + "-" + definition.maxPlayers() + " | rodadas: " + definition.rounds() + " | duração: " + definition.roundSeconds() + "s");
            return true;
        }
        if (op.equals("set") && args.length >= 4) {
            Player player = player(sender); ArenaDefinition definition = plugin.arenas().get(args[2]);
            if (player == null || definition == null) { plugin.msg(sender, "no-arena", Map.of()); return true; }
            String key = pointKey(args[3].toLowerCase(Locale.ROOT));
            if (key == null) { sender.sendMessage("§cPonto inválido: lobby, hider, hunter, spectator, exit, pos1 ou pos2."); return true; }
            definition.setLocation(key, player.getLocation()); plugin.saveConfig(); sender.sendMessage("§aPonto salvo na arena §f" + definition.id() + "§a."); return true;
        }
        if (op.equals("clear") && args.length >= 3) {
            ArenaDefinition definition = plugin.arenas().get(args[2]);
            if (definition == null) { plugin.msg(sender, "no-arena", Map.of()); return true; }
            String target = args.length >= 4 ? args[3].toLowerCase(Locale.ROOT) : "all";
            if (target.equals("all") || target.equals("tudo")) {
                for (String point : new String[]{"lobby", "hider-spawn", "hunter-spawn", "spectator-spawn", "exit", "pos1", "pos2"})
                    definition.clearLocation(point);
                plugin.saveConfig();
                sender.sendMessage("§aTodos os pontos da arena §f" + definition.id() + "§a foram removidos.");
                return true;
            }
            String key = pointKey(target);
            if (key == null) { sender.sendMessage("§cPonto inválido: lobby, hider, hunter, spectator, exit, pos1, pos2 ou all."); return true; }
            definition.clearLocation(key);
            plugin.saveConfig();
            sender.sendMessage("§aPonto §f" + key + " §alimpo na arena §f" + definition.id() + "§a.");
            return true;
        }
        sender.sendMessage("§cUso: /esconde arena listar|criar <nome>|remover <nome>|info <nome>|set <nome> <ponto>|clear <nome> [ponto|all]");
        return true;
    }

    /** Gerencia os times: listar quem está em cada função e forçar a função de um jogador (admin). */
    private boolean teamCommand(CommandSender sender, String[] args) {
        if (args.length < 2 || args[1].equalsIgnoreCase("listar") || args[1].equalsIgnoreCase("lista")) {
            ArenaGame game = args.length >= 3 ? plugin.games().game(args[2]) : null;
            if (game == null && sender instanceof Player p) game = plugin.games().gameOf(p.getUniqueId());
            if (game == null) { sender.sendMessage("§cInforme a arena: /esconde time listar <arena>"); return true; }
            sender.sendMessage("§6Times da arena §f" + game.id() + "§6:");
            sender.sendMessage("§cProcuradores §7(" + game.hunters() + "): §f" + joinNames(game.hunterNames()));
            sender.sendMessage("§aEscondedores §7(" + game.hiders() + "): §f" + joinNames(game.hiderNames()));
            return true;
        }
        if (!sender.hasPermission("esconde.admin")) { plugin.msg(sender, "no-permission", Map.of()); return true; }
        if (args[1].equalsIgnoreCase("definir") || args[1].equalsIgnoreCase("set")) {
            if (args.length < 4) { sender.sendMessage("§cUso: /esconde time definir <jogador> <escondedor|procurador> [arena]"); return true; }
            Player target = Bukkit.getPlayerExact(args[2]);
            if (target == null) { sender.sendMessage("§cJogador não encontrado: " + args[2]); return true; }
            ArenaGame.Role role = parseRole(args[3]);
            if (role == null) { sender.sendMessage("§cFunção inválida: use escondedor ou procurador."); return true; }
            ArenaGame game = args.length >= 5 ? plugin.games().game(args[4]) : plugin.games().gameOf(target.getUniqueId());
            if (game == null || !game.contains(target.getUniqueId())) { sender.sendMessage("§cO jogador não está em nenhuma partida."); return true; }
            if (!game.forceRole(target, role)) { sender.sendMessage("§cNão foi possível alterar a função agora (a partida ainda está aguardando)."); return true; }
            sender.sendMessage("§aFunção de §f" + target.getName() + "§a alterada para §f" + (role == ArenaGame.Role.HUNTER ? "procurador" : "escondedor") + "§a.");
            return true;
        }
        sender.sendMessage("§e/esconde time listar [arena] §7| §e/esconde time definir <jogador> <escondedor|procurador> [arena]");
        return true;
    }
    private String joinNames(List<String> names) { return names.isEmpty() ? "§7nenhum" : String.join(", ", names); }
    private ArenaGame.Role parseRole(String value) {
        String v = value.toLowerCase(Locale.ROOT);
        if (v.startsWith("proc") || v.equals("hunter") || v.equals("pegador")) return ArenaGame.Role.HUNTER;
        if (v.startsWith("esc") || v.equals("hider")) return ArenaGame.Role.HIDER;
        return null;
    }

    /** Converte o nome amigável do ponto para a chave usada no config; null quando inválido. */
    private String pointKey(String input) {
        return switch (input) {
            case "lobby" -> "lobby";
            case "hider", "escondedor", "escondidos" -> "hider-spawn";
            case "hunter", "procurador", "procuradores" -> "hunter-spawn";
            case "spectator", "espectador" -> "spectator-spawn";
            case "exit", "saida", "spawn" -> "exit";
            case "pos1" -> "pos1";
            case "pos2" -> "pos2";
            default -> null;
        };
    }

    private ArenaDefinition gDef(ArenaGame game) { return plugin.arenas().get(game.id()); }
    private String bestArena() {
        // Prioriza arenas com vaga para jogador; se todas estiverem em partida, cai para as que
        // aceitam espectador (usado pelo item "Próximo mapa" do espectador).
        List<ArenaDefinition> choices = plugin.arenas().all().stream()
                .filter(d -> d.enabled() && d.ready() && plugin.games().game(d.id()) != null && plugin.games().game(d.id()).canJoin()).toList();
        if (choices.isEmpty()) choices = plugin.arenas().all().stream()
                .filter(d -> d.enabled() && d.ready() && plugin.games().game(d.id()) != null && plugin.games().game(d.id()).canJoinSpectator()).toList();
        if (choices.isEmpty()) return null;
        List<ArenaDefinition> occupied = choices.stream().filter(d -> plugin.games().game(d.id()).players() > 0).toList();
        if (!occupied.isEmpty()) choices = occupied;
        int selectedCount = choices.stream().mapToInt(d -> plugin.games().game(d.id()).players()).max().orElse(0);
        List<ArenaDefinition> preferred = choices.stream().filter(d -> plugin.games().game(d.id()).players() == selectedCount).toList();
        return preferred.get(ThreadLocalRandom.current().nextInt(preferred.size())).id();
    }

    private Player player(CommandSender sender) { if (sender instanceof Player player) return player; sender.sendMessage("§cEste comando precisa ser executado por um jogador."); return null; }
    private boolean help(CommandSender sender) {
        sender.sendMessage("§6§lEsconde-Esconde §7| comandos:");
        sender.sendMessage("§f/esconde entrar [arena|sorteado] §7- entrar ou trocar de arena");
        sender.sendMessage("§f/esconde sair §7- sair da arena atual");
        sender.sendMessage("§f/esconde status [arena] §7- ver partidas");
        sender.sendMessage("§f/esconde estatisticas §7- abrir o livro de estatísticas da arena");
        sender.sendMessage("§f/esconde time listar [arena] §7- ver os times da arena");
        sender.sendMessage("§f/esconde versao §7- versão do plugin e link do GitHub");
        sender.sendMessage("§f/esconde ajuda §7- mostrar esta ajuda");
        if (sender.hasPermission("esconde.admin")) { sender.sendMessage("§e/esconde iniciar <arena> §7| §e/esconde parar <arena>"); sender.sendMessage("§e/esconde time definir <jogador> <escondedor|procurador> [arena]"); sender.sendMessage("§e/esconde arena listar|criar|remover|info|set <arena> <ponto>|clear <arena> [ponto|all]"); sender.sendMessage("§e/esconde reload"); }
        return true;
    }

    @Override public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        List<String> subs = List.of("entrar", "sorteado", "sair", "status", "estatisticas", "stats", "time", "versao", "ajuda", "arena", "iniciar", "parar", "reload");
        if (args.length == 1) return subs.stream().filter(x -> x.startsWith(args[0].toLowerCase())).toList();
        if (args[0].equalsIgnoreCase("time") || args[0].equalsIgnoreCase("team") || args[0].equalsIgnoreCase("times") || args[0].equalsIgnoreCase("equipes")) {
            if (args.length == 2) return List.of("listar", "definir");
            if (args.length == 3 && args[1].equalsIgnoreCase("definir")) return Bukkit.getOnlinePlayers().stream().map(Player::getName).toList();
            if (args.length == 4 && args[1].equalsIgnoreCase("definir")) return List.of("escondedor", "procurador");
            if (args.length == 3 && args[1].equalsIgnoreCase("listar")) return plugin.arenas().all().stream().map(ArenaDefinition::id).toList();
            if (args.length == 5 && args[1].equalsIgnoreCase("definir")) return plugin.arenas().all().stream().map(ArenaDefinition::id).toList();
        }
        if (args[0].equalsIgnoreCase("arena")) {
            if (args.length == 2) return List.of("listar", "criar", "remover", "info", "set", "clear");
            if (args.length == 3 && List.of("remover", "info", "set", "clear").contains(args[1].toLowerCase())) return plugin.arenas().all().stream().map(ArenaDefinition::id).toList();
            if (args.length == 4 && args[1].equalsIgnoreCase("set")) return List.of("lobby", "hider", "hunter", "spectator", "exit", "pos1", "pos2");
            if (args.length == 4 && args[1].equalsIgnoreCase("clear")) return List.of("lobby", "hider", "hunter", "spectator", "exit", "pos1", "pos2", "all");
        }
        if (args.length == 2 && (args[0].equalsIgnoreCase("entrar") || args[0].equalsIgnoreCase("iniciar") || args[0].equalsIgnoreCase("parar") || args[0].equalsIgnoreCase("status"))) return plugin.arenas().all().stream().map(ArenaDefinition::id).toList();
        return List.of();
    }
}
