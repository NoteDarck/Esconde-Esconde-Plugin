package br.com.notedarck.esconde;

import org.bukkit.*;
import org.bukkit.boss.*;
import org.bukkit.entity.Firework;
import org.bukkit.entity.Player;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.FireworkMeta;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.scheduler.BukkitTask;
import org.bukkit.scoreboard.*;

import java.util.*;

public final class ArenaGame {
    public enum State { WAITING, STARTING, ROLE_SELECTION, HIDING, HUNTING, ROUND_ENDING, GAME_ENDING }
    public enum Role { HIDER, HUNTER }
    private final EscondeEscondePlugin plugin;
    private ArenaDefinition arena;
    private final Set<UUID> players = new LinkedHashSet<>();
    private final Set<UUID> spectators = new LinkedHashSet<>();
    private final Map<UUID, Role> roles = new HashMap<>();
    private final Map<UUID, Role> roundRoles = new HashMap<>();
    private final Map<UUID, SavedPlayer> saved = new HashMap<>();
    private final Map<UUID, SavedPlayer> savedSpectators = new HashMap<>();
    private final Map<UUID, Integer> translocations = new HashMap<>();
    private final Set<UUID> pendingRespawns = new HashSet<>();
    private final Set<UUID> pendingHunterRespawns = new HashSet<>();
    private final Map<UUID, Integer> fireworkTimers = new HashMap<>();
    private final BossBar bossBar;
    private Scoreboard gameBoard;
    private Team huntersTeam;
    private Team hidersTeam;
    private final List<String> sidebarLines = new ArrayList<>();
    private State state = State.WAITING;
    private BukkitTask task;
    private BukkitTask roleRouletteTask;
    private int remaining, round, hiderWins, hunterWins;
    private UUID nextRoundHunter;
    private final Random random = new Random();
    ArenaGame(EscondeEscondePlugin plugin, ArenaDefinition arena) { this.plugin = plugin; this.arena = arena; bossBar = Bukkit.createBossBar("§6Esconde-Esconde", BarColor.YELLOW, BarStyle.SOLID); }
    public String id() { return arena.id(); }
    /** Atualiza a definição da arena após um /esconde reload sem descartar quem já aguarda. */
    public void refreshArena(ArenaDefinition arena) {
        this.arena = arena;
        // Reaplica a visibilidade de nametag caso o valor tenha mudado no config.yml.
        if (huntersTeam != null) { applyNametagVisibility(huntersTeam); applyNametagVisibility(hidersTeam); }
    }
    public boolean arenaReady() { return arena.ready(); }
    public State state() { return state; }
    public int players() { return players.size(); }
    public int spectators() { return spectators.size(); }
    public boolean active() { return state != State.WAITING; }
    public boolean contains(UUID id) { return players.contains(id); }
    public boolean containsSpectator(UUID id) { return spectators.contains(id); }
    public Role role(UUID id) { return roles.get(id); }
    public int round() { return round; }
    public int totalRounds() { return arena.rounds(); }
    public int remainingSeconds() { return Math.max(0, remaining); }
    public int hiderWins() { return hiderWins; }
    public int hunterWins() { return hunterWins; }
    public String stateLabel() { return stateName(); }
    public boolean arenaInside(Location location) { return arena.inside(location); }
    public int hiders() { return (int) roles.values().stream().filter(r -> r == Role.HIDER).count(); }
    public int hunters() { return (int) roles.values().stream().filter(r -> r == Role.HUNTER).count(); }
    /** Modo de visibilidade do nick configurado na arena (usado pelos placeholders do TAB). */
    public String nametagVisibility() { return arena.nametagVisibility(); }
    public boolean canJoin() { return arena.ready() && arena.enabled() && (state == State.WAITING || state == State.STARTING) && players.size() < arena.maxPlayers(); }
    public boolean canJoinSpectator() { return arena.ready() && arena.enabled() && state != State.WAITING
            && plugin.getConfig().getBoolean("spectator-settings.enabled", true) && arena.allowSpectatorJoin()
            && spectators.size() < arena.maxSpectators(); }
    public boolean join(Player p) {
        if (p == null || !canJoin() || plugin.games().membership(p.getUniqueId()) != null) return false;
        UUID id = p.getUniqueId();
        SavedPlayer snapshot = new SavedPlayer(p);
        players.add(id);
        saved.put(id, snapshot);
        try {
            if (plugin.getConfig().getBoolean("settings.clear-inventory-on-join", true)) p.getInventory().clear();
            if (!p.teleport(arena.lobby())) throw new IllegalStateException("teleporte para o lobby retornou false");
            plugin.items().give(p, "exit");
            plugin.items().give(p, "stats-book");
            plugin.msg(p, "joined", Map.of("arena", arena.id(), "players", String.valueOf(players.size())));
            if (arena.autoStart() && players.size() >= arena.minPlayers()) {
                state = State.STARTING;
                remaining = arena.autoStartSeconds();
                if (task == null) runTicker();
                announceStarting();
            }
            return true;
        } catch (RuntimeException ex) {
            plugin.getLogger().warning("Falha transacional ao inserir " + p.getName() + " na arena " + arena.id() + ": " + ex.getMessage());
            players.remove(id);
            saved.remove(id);
            snapshot.restore(p);
            return false;
        }
    }
    public boolean leave(Player p) { if (p == null || !players.remove(p.getUniqueId())) return false; bossBar.removePlayer(p); roles.remove(p.getUniqueId()); translocations.remove(p.getUniqueId()); fireworkTimers.remove(p.getUniqueId()); pendingRespawns.remove(p.getUniqueId()); pendingHunterRespawns.remove(p.getUniqueId()); restore(p); plugin.msg(p, "left", Map.of("arena", arena.id())); handleDeparture(); return true; }
    public boolean joinSpectator(Player p) {
        if (p == null || !canJoinSpectator() || plugin.games().membership(p.getUniqueId()) != null) return false;
        UUID id = p.getUniqueId();
        savedSpectators.put(id, new SavedPlayer(p));
        spectators.add(id);
        try {
            p.getInventory().clear();
            // Modo espectador real: atravessa blocos, voa livremente e acompanha jogadores (clique direito).
            p.setGameMode(GameMode.SPECTATOR);
            p.setInvisible(true);
            p.setCollidable(false);
            p.setAllowFlight(true);
            p.setFlying(true);
            p.setGlowing(false);
            if (!p.teleport(arena.spectatorSpawn())) throw new IllegalStateException("teleporte para o spawn de espectador retornou false");
            plugin.items().give(p, "spectator-next");
            plugin.items().give(p, "spectator-lobby");
            plugin.items().give(p, "stats-book");
            p.sendMessage(plugin.color("§aVocê entrou como espectador da arena §f" + arena.id() + "§a."));
            p.sendMessage(plugin.color("§7Você atravessa blocos e pode clicar em um jogador para acompanhá-lo. Para sair use §f/esconde sair§7; para trocar de mapa use §f/esconde entrar <arena>§7."));
            return true;
        } catch (RuntimeException ex) {
            spectators.remove(id);
            p.setInvisible(false); p.setCollidable(true); p.setFlying(false); p.setAllowFlight(false);
            SavedPlayer savedPlayer = savedSpectators.remove(id);
            if (savedPlayer != null) savedPlayer.restore(p);
            plugin.getLogger().warning("Falha ao inserir espectador " + p.getName() + " na arena " + arena.id() + ": " + ex.getMessage());
            return false;
        }
    }
    public boolean leaveSpectator(Player p) { if (p == null || !spectators.remove(p.getUniqueId())) return false; bossBar.removePlayer(p); restoreSpectator(p); return true; }
    /** Consequências de um jogador sair ou cair do servidor, mantendo o estado da arena consistente. */
    private void handleDeparture() {
        if (players.isEmpty()) { cleanup(); return; }
        // Ainda não começou: cancela a contagem inicial se cair abaixo do mínimo.
        if (state == State.STARTING && players.size() < arena.minPlayers()) {
            state = State.WAITING;
            if (task != null) { task.cancel(); task = null; }
            return;
        }
        // Partida em andamento continua enquanto houver pelo menos 2 jogadores; só encerra
        // quando não dá mais para jogar.
        if (active()) {
            if (players.size() < 2) {
                plugin.broadcast(plugin.message("stopped", Map.of("arena", arena.id())));
                cleanup();
                return;
            }
            // A saída pode ter zerado um time: reavalia a condição de vitória da rodada.
            if (state == State.HUNTING || state == State.HIDING) {
                if (hiders() == 0) { endRound(true); return; }
                if (hunters() == 0) { endRound(false); return; }
            }
        }
    }
    public void returnToExit(Player p) {
        Location destination = arena.exitLocation() != null ? arena.exitLocation() : arena.lobby();
        if (destination != null) p.teleport(destination);
    }
    /** true quando os dois jogadores estão na mesma partida em papéis opostos (procurador x escondedor). */
    public boolean opposingTeams(UUID attacker, UUID victim) {
        Role a = roles.get(attacker), v = roles.get(victim);
        return a != null && v != null && a != v;
    }
    public List<String> hiderNames() { return namesFor(Role.HIDER); }
    public List<String> hunterNames() { return namesFor(Role.HUNTER); }
    private List<String> namesFor(Role role) {
        List<String> out = new ArrayList<>();
        for (UUID id : players) { Player p = Bukkit.getPlayer(id); if (p != null && role(id) == role) out.add(p.getName()); }
        return out;
    }
    /** Força a função de um jogador durante a partida (comando de times), reposicionando e reequipando. */
    public boolean forceRole(Player p, Role role) {
        UUID id = p.getUniqueId();
        if (!players.contains(id)) return false;
        if (state == State.WAITING || state == State.STARTING) return false;
        if (roles.get(id) == role) return true;
        roles.put(id, role);
        if (state != State.WAITING && state != State.STARTING) roundRoles.put(id, role);
        if (role == Role.HIDER) fireworkTimers.put(id, arena.fireworkIntervalSeconds());
        else fireworkTimers.remove(id);
        prepare(p, role);
        p.teleport(role == Role.HUNTER ? arena.hunterSpawn() : arena.hiderSpawn());
        p.sendTitle(role == Role.HUNTER ? "§cPEGADOR" : "§aESCONDEDOR", "§fSua função foi alterada", 5, 35, 8);
        plugin.broadcast(plugin.message("role-changed", Map.of("player", p.getName(), "role", role == Role.HUNTER ? "procurador" : "escondedor")));
        if (state == State.HUNTING) {
            if (hiders() == 0) endRound(true);
            else if (hunters() == 0) endRound(false);
        }
        return true;
    }

    public void start() { if (active() || players.size() < arena.minPlayers() || !arena.ready()) return; state = State.STARTING; remaining = arena.autoStartSeconds(); announceStarting(); runTicker(); }
    public void stop() { if (state == State.WAITING) return; plugin.broadcast(plugin.message("stopped", Map.of("arena", arena.id()))); cleanup(); }
    private void announceStarting() { for (Player p : online()) { p.sendTitle("§6" + arena.id(), "§eComeçando em " + remaining + "s", 0, 25, 5); p.sendActionBar("§eA partida inicia em §f" + remaining + "s§e. Novas entradas reiniciam a contagem."); } }
    private void runTicker() { if (task != null) task.cancel(); task = Bukkit.getScheduler().runTaskTimer(plugin, () -> { updateUi(); switch (state) { case STARTING -> { if (remaining <= 0) beginRound(); else { if (remaining <= 5) announceStarting(); remaining--; } } case HIDING -> { tickFireworks(); if (remaining <= 0) releaseHunters(); else { importantTimeTitle(); remaining--; } } case HUNTING -> { tickFireworks(); if (remaining <= 0) endRound(false); else remaining--; } case ROUND_ENDING -> { if (remaining <= 0) beginRound(); else remaining--; } case GAME_ENDING -> { if (remaining <= 0) cleanup(); else remaining--; } default -> { } } }, 0L, 20L); }
    private void beginRound() {
        state = State.ROLE_SELECTION;
        round++;
        translocations.clear();
        pendingRespawns.clear();
        pendingHunterRespawns.clear();
        List<UUID> ids = new ArrayList<>(players);
        ids.removeIf(id -> Bukkit.getPlayer(id) == null);
        if (ids.size() < 2) { endRound(true); return; }

        Map<UUID, Role> previousRoles = new HashMap<>(roles);
        roles.clear();
        int count = Math.min(Math.max(1, arena.hunters()), Math.max(1, ids.size() - 1));
        UUID designatedHunter = round == 1 ? null : nextRoundHunter;
        if (designatedHunter == null || !ids.contains(designatedHunter)) {
            designatedHunter = previousRoles.entrySet().stream()
                    .filter(entry -> entry.getValue() == Role.HUNTER && ids.contains(entry.getKey()))
                    .map(Map.Entry::getKey).findFirst().orElse(null);
        }
        Collections.shuffle(ids, random);
        if (designatedHunter != null) {
            roles.put(designatedHunter, Role.HUNTER);
            ids.remove(designatedHunter);
        }
        for (UUID id : ids) {
            if (roles.size() >= count) break;
            roles.put(id, Role.HUNTER);
        }
        for (UUID id : ids) if (!roles.containsKey(id)) roles.put(id, Role.HIDER);
        nextRoundHunter = null;
        for (UUID id : ids) if (roles.get(id) == Role.HIDER) fireworkTimers.put(id, arena.fireworkIntervalSeconds());

        if (round == 1 && plugin.getConfig().getBoolean("role-roulette.enabled", true)) startRoleRoulette(new ArrayList<>(players));
        else finishRoleSelection(new ArrayList<>(players));
    }

    private void startRoleRoulette(List<UUID> ids) {
        for (UUID id : ids) { Player p = Bukkit.getPlayer(id); if (p == null) continue; Inventory inv = Bukkit.createInventory(null, 27, "§8Roleta de funções"); inv.setItem(11, rouletteItem(Material.GREEN_WOOL, "§aESCONDEDOR")); inv.setItem(15, rouletteItem(Material.RED_WOOL, "§cPEGADOR")); inv.setItem(13, rouletteItem(Material.GREEN_WOOL, "§eSorteando...")); p.openInventory(inv); p.sendTitle("§6ROULETA", "§fSua função está sendo sorteada...", 0, 35, 5); }
        int interval = Math.max(1, plugin.getConfig().getInt("role-roulette.interval-ticks", 8));
        int duration = Math.max(interval, plugin.getConfig().getInt("role-roulette.duration-ticks", 100));
        roleRouletteTask = Bukkit.getScheduler().runTaskTimer(plugin, new Runnable() { int ticks; boolean red;
            @Override public void run() { ticks += interval; red = !red; for (UUID id : ids) { Player p = Bukkit.getPlayer(id); if (p == null) continue; Inventory inv = p.getOpenInventory().getTopInventory(); if (inv.getSize() == 27 && p.getOpenInventory().getTitle().equals("§8Roleta de funções")) inv.setItem(13, rouletteItem(red ? Material.RED_WOOL : Material.GREEN_WOOL, red ? "§cPEGADOR" : "§aESCONDEDOR")); } if (ticks >= duration) { roleRouletteTask.cancel(); roleRouletteTask = null; revealRoles(ids); } }
        }, 0L, interval);
    }

    private ItemStack rouletteItem(Material material, String name) { ItemStack item = new ItemStack(material); ItemMeta meta = item.getItemMeta(); if (meta != null) { meta.setDisplayName(name); item.setItemMeta(meta); } return item; }

    private void revealRoles(List<UUID> ids) {
        for (UUID id : ids) {
            Player p = Bukkit.getPlayer(id);
            if (p == null || !players.contains(id)) continue;
            Inventory inv = p.getOpenInventory().getTopInventory();
            if (inv.getSize() == 27 && p.getOpenInventory().getTitle().equals("§8Roleta de funções")) {
                Role role = roles.get(id);
                inv.setItem(13, rouletteItem(role == Role.HUNTER ? Material.RED_WOOL : Material.GREEN_WOOL,
                        role == Role.HUNTER ? "§cPEGADOR ESCOLHIDO" : "§aESCONDEDOR ESCOLHIDO"));
                p.sendTitle(role == Role.HUNTER ? "§cPEGADOR ESCOLHIDO" : "§aESCONDEDOR ESCOLHIDO", "§fSua função foi definida", 0, 30, 5);
            }
        }
        long revealTicks = Math.max(0, plugin.getConfig().getLong("role-roulette.reveal-ticks", 30));
        Bukkit.getScheduler().runTaskLater(plugin, () -> finishRoleSelection(ids), revealTicks);
    }

    private void finishRoleSelection(List<UUID> ids) { roundRoles.clear(); for (UUID id : ids) { Player p = Bukkit.getPlayer(id); if (p == null || !players.contains(id)) continue; if (p.getOpenInventory().getTitle().equals("§8Roleta de funções")) p.closeInventory(); Role role = roles.get(id); if (role == null) continue; roundRoles.put(id, role); prepare(p, role); p.teleport(role == Role.HUNTER ? arena.hunterSpawn() : arena.hiderSpawn()); p.sendTitle(role == Role.HUNTER ? "§cPEGADOR" : "§aESCONDEDOR", role == Role.HUNTER ? "§fAguarde a liberação" : "§fVocê tem tempo para se esconder", 5, 35, 8); } state = State.HIDING; remaining = arena.preparationSeconds(); plugin.broadcast("§eArena §f"+arena.id()+" §e| Rodada §f"+round+"§e/§f"+arena.rounds()+" §einiciada."); }
    private void releaseHunters() { state = State.HUNTING; remaining = arena.roundSeconds(); for (Player p: online()) { p.removePotionEffect(PotionEffectType.BLINDNESS); if (role(p.getUniqueId()) == Role.HUNTER) p.sendTitle("§cPROCURADORES LIBERADOS", "§fEncontrem os escondedores!", 5, 35, 8); else p.sendTitle("§aCORRA!", "§fOs procuradores foram liberados", 5, 25, 5); } plugin.broadcast(plugin.message("released", Map.of())); }
    private void importantTimeTitle() { if (remaining == 30 || remaining == 10) for (Player p: online()) p.sendTitle("§e"+remaining+" segundos", "§fContinue escondido", 0, 25, 5); }
    private void tickFireworks() {
        if (!arena.fireworks()) return;
        int interval = arena.fireworkIntervalSeconds();
        for (UUID id : new ArrayList<>(fireworkTimers.keySet())) {
            Player p = Bukkit.getPlayer(id);
            if (p == null || role(id) != Role.HIDER) { fireworkTimers.remove(id); continue; }
            int left = fireworkTimers.getOrDefault(id, interval) - 1;
            if (left <= 0) {
                p.setGlowing(true);
                p.sendActionBar("§cVocê não usou fogos em " + format(interval) + " e ficou visível!");
                plugin.broadcast("§e" + p.getName() + " §cnão usou fogos de artifício e ficou visível (&eGLOWING&c)!");
                left = interval;
            }
            fireworkTimers.put(id, left);
        }
    }
    /** Reinicia o contador de fogos e remove o brilho quando o escondedor usa um fogo de artifício. */
    public void onFireworkUsed(Player p) {
        if (p == null || role(p.getUniqueId()) != Role.HIDER) return;
        fireworkTimers.put(p.getUniqueId(), arena.fireworkIntervalSeconds());
        removeConfiguredItem(p, "hider-firework");
        if (p.isGlowing()) { p.setGlowing(false); p.sendActionBar("§aVocê usou fogos e ficou invisível novamente."); }
    }
    /** Marca o procurador morto em combate para reaparecer no spawn de procurador, mantendo a função. */
    public void onHunterDeath(Player hunter) {
        if (state != State.HUNTING && state != State.HIDING) return;
        if (role(hunter.getUniqueId()) != Role.HUNTER) return;
        pendingHunterRespawns.add(hunter.getUniqueId());
    }
    public void onDeath(Player hider) {
        if (state != State.HUNTING || role(hider.getUniqueId()) != Role.HIDER) return;
        if (nextRoundHunter == null) nextRoundHunter = hider.getUniqueId();
        fireworkTimers.remove(hider.getUniqueId()); roles.put(hider.getUniqueId(), Role.HUNTER); pendingRespawns.add(hider.getUniqueId());
    }
    public void onRespawn(Player player, org.bukkit.event.player.PlayerRespawnEvent event) {
        UUID id = player.getUniqueId();
        // Procurador morto em combate: reaparece no spawn de procurador sem mudar de função.
        if (pendingHunterRespawns.remove(id)) {
            if (arena.hunterSpawn() != null) event.setRespawnLocation(arena.hunterSpawn().clone());
            Bukkit.getScheduler().runTask(plugin, () -> {
                if (!players.contains(id)) return;
                prepare(player, Role.HUNTER); returnToHunter(player); applyHunterRespawnRegeneration(player);
            });
            return;
        }
        if (!pendingRespawns.remove(id)) return;
        if (arena.hunterSpawn() != null) event.setRespawnLocation(arena.hunterSpawn().clone());
        Bukkit.getScheduler().runTask(plugin, () -> {
            if (!players.contains(id)) return;
            prepare(player, Role.HUNTER); returnToHunter(player); applyHunterRespawnRegeneration(player); firework(player, Color.RED);
            plugin.broadcast(plugin.message("caught", Map.of("player", player.getName())));
            if (hiders() == 0) endRound(true);
        });
    }
    private void returnToHunter(Player p) { if (arena.hunterSpawn() != null) { p.setFallDistance(0); p.teleport(arena.hunterSpawn().clone()); } }
    private void endRound(boolean huntersWon) { if (state == State.ROUND_ENDING || state == State.GAME_ENDING || state == State.WAITING) return; if (huntersWon) hunterWins++; else hiderWins++; awardRoleResults(huntersWon); awardRoundPoints(huntersWon); state = round >= arena.rounds() ? State.GAME_ENDING : State.ROUND_ENDING; remaining = round >= arena.rounds() ? 8 : arena.betweenRoundsSeconds(); plugin.broadcast(plugin.message(huntersWon ? "hunters-win" : "hiders-win", Map.of("round", String.valueOf(round)))); for (Player p: online()) p.sendTitle(huntersWon ? "§cPROCURADORES VENCERAM" : "§aESCONDEDORES VENCERAM", "§fPlacar " + hunterWins + " x " + hiderWins, 5, 45, 8); if (state == State.ROUND_ENDING) plugin.broadcast(plugin.message("next-round", Map.of("time", String.valueOf(remaining)))); else { boolean hidersWon = hiderWins >= hunterWins; plugin.broadcast(plugin.message(hidersWon ? "game-win-hiders" : "game-win-hunters", Map.of())); } }
    private void awardRoleResults(boolean huntersWon) {
        PointsStore store = plugin.points();
        if (store == null) return;
        for (Map.Entry<UUID, Role> entry : new HashMap<>(roundRoles).entrySet()) {
            Player p = Bukkit.getPlayer(entry.getKey());
            if (p != null) store.addRoleResult(p, entry.getValue(), huntersWon == (entry.getValue() == Role.HUNTER));
        }
    }
    /** Concede pontos (e conta a vitória) aos jogadores do time que venceu a rodada; na última rodada aplica o bônus de partida. */
    private void awardRoundPoints(boolean huntersWon) {
        PointsStore store = plugin.points();
        if (store == null || !store.enabled()) return;
        Role winner = huntersWon ? Role.HUNTER : Role.HIDER;
        int perRound = store.perRoundWin();
        boolean finalRound = round >= arena.rounds();
        boolean hidersWonGame = hiderWins >= hunterWins;
        int gameBonus = finalRound ? store.perGameWin() : 0;
        boolean gameWinner = finalRound && ((hidersWonGame && winner == Role.HIDER) || (!hidersWonGame && winner == Role.HUNTER));
        for (UUID id : new ArrayList<>(players)) {
            Player p = Bukkit.getPlayer(id);
            if (p == null || role(id) != winner) continue;
            store.addWin(p, perRound);
            if (gameWinner && gameBonus > 0) store.addPoints(p, gameBonus);
        }
    }
    private void prepare(Player p, Role role) {
        p.getInventory().clear(); p.setGameMode(GameMode.ADVENTURE); p.setHealth(p.getMaxHealth()); p.setFoodLevel(20); p.setFireTicks(0);
        for (PotionEffect e : p.getActivePotionEffects()) p.removePotionEffect(e.getType()); p.setGlowing(false);
        if (role == Role.HUNTER) {
            setArmor(p, "hunter");
            plugin.items().give(p, "hunter-weapon");
            p.addPotionEffect(new PotionEffect(PotionEffectType.BLINDNESS, 20 * arena.preparationSeconds(), 1, false, false));
        } else {
            setArmor(p, "hider");
            plugin.items().give(p, "hider-weapon");
            if (arena.translocation()) plugin.items().give(p, "hider-teleport");
            if (arena.fireworks()) plugin.items().give(p, "hider-firework");
        }
        plugin.items().give(p, "stats-book");
    }
    private void applyHunterRespawnRegeneration(Player p) {
        if (!plugin.getConfig().getBoolean("combat.hunter-respawn.regeneration.enabled", true)) return;
        int duration = Math.max(1, plugin.getConfig().getInt("combat.hunter-respawn.regeneration.duration-seconds", 4));
        int amplifier = Math.max(0, plugin.getConfig().getInt("combat.hunter-respawn.regeneration.amplifier", 1));
        p.addPotionEffect(new PotionEffect(PotionEffectType.REGENERATION, duration * 20, amplifier, false, false));
    }
    private void setArmor(Player p, String team) {
        p.getInventory().setHelmet(plugin.items().create(team + "-helmet"));
        p.getInventory().setChestplate(plugin.items().create(team + "-chestplate"));
        p.getInventory().setLeggings(plugin.items().create(team + "-leggings"));
        p.getInventory().setBoots(plugin.items().create(team + "-boots"));
    }

    private void firework(Player p, Color color){if(!arena.fireworks()||p.getWorld()==null)return;Firework f=p.getWorld().spawn(p.getLocation(),Firework.class);FireworkMeta m=f.getFireworkMeta();m.addEffect(FireworkEffect.builder().withColor(color).with(FireworkEffect.Type.BALL_LARGE).flicker(true).trail(true).build());m.setPower(0);f.setFireworkMeta(m);}
    public boolean translocate(Player p){ if(state != State.HIDING && state != State.HUNTING || role(p.getUniqueId()) != Role.HIDER || !arena.translocation() || translocations.getOrDefault(p.getUniqueId(),0) >= 1) return false; Location a=arena.pos1(),b=arena.pos2(); if(a==null||b==null) return false; double x=Math.min(a.getX(),b.getX())+1+random.nextDouble()*Math.max(1,Math.abs(a.getX()-b.getX())-2); double z=Math.min(a.getZ(),b.getZ())+1+random.nextDouble()*Math.max(1,Math.abs(a.getZ()-b.getZ())-2); Location target=new Location(a.getWorld(),x,a.getY()+1,z,p.getLocation().getYaw(),p.getLocation().getPitch()); p.teleport(target); translocations.put(p.getUniqueId(),1); removeConfiguredItem(p, "hider-teleport"); p.sendTitle("§dTRANSLOCAÇÃO","§fVocê mudou de esconderijo",2,25,5); firework(p,Color.FUCHSIA); return true; }
    private void updateUi(){ double progress=remaining<=0?0:Math.min(1.0,remaining/(double)Math.max(1, state==State.HIDING?arena.preparationSeconds():arena.roundSeconds())); bossBar.setProgress(progress); bossBar.setTitle("§6"+arena.id()+" §8| §f"+stateName()+" §8| §e"+format(remaining)); ensureBoard(); updateBoard();
        for(Player p:online()){if(!bossBar.getPlayers().contains(p))bossBar.addPlayer(p);
            StringBuilder bar = new StringBuilder("§e"+format(remaining)+" §8| §aEscondidos: §f"+hiders()+" §8| §cProcuradores: §f"+hunters());
            // Timer de glow na tela do escondedor: mostra quanto tempo falta para ele ficar visível por não usar fogos.
            if (arena.fireworks() && role(p.getUniqueId()) == Role.HIDER && (state == State.HIDING || state == State.HUNTING)) {
                int left = fireworkTimers.getOrDefault(p.getUniqueId(), arena.fireworkIntervalSeconds());
                bar.append(" §8| §dGlow em §f").append(Math.max(0, left)).append("s");
            }
            p.sendActionBar(bar.toString());
            // Só assume o scoreboard do jogador quando o plugin realmente gerencia um; senão deixa TAB/RealScoreboard no controle.
            if(gameBoard!=null && p.getScoreboard()!=gameBoard)p.setScoreboard(gameBoard);}}
    /** Atualiza equipes e sidebar do scoreboard próprio; cada parte só é aplicada se a config de compatibilidade permitir. */
    private void updateBoard() {
        if (gameBoard == null) return;
        if (teamsEnabled()) {
            Set<String> wanted = new HashSet<>();
            for (UUID id : players) { Player target = Bukkit.getPlayer(id); if (target != null) wanted.add(target.getName()); }
            for (Team team : new Team[]{huntersTeam, hidersTeam})
                for (String entry : new ArrayList<>(team.getEntries()))
                    if (!wanted.contains(entry)) team.removeEntry(entry);
            for (UUID id : players) {
                Player target = Bukkit.getPlayer(id);
                if (target == null) continue;
                boolean isHunter = role(id) == Role.HUNTER;
                Team roleTeam = isHunter ? huntersTeam : hidersTeam;
                Team otherTeam = isHunter ? hidersTeam : huntersTeam;
                if (otherTeam.hasEntry(target.getName())) otherTeam.removeEntry(target.getName());
                if (!roleTeam.hasEntry(target.getName())) roleTeam.addEntry(target.getName());
            }
        }
        if (!sidebarEnabled()) return;
        Objective o = gameBoard.getObjective("esconde");
        if (o == null) { o = gameBoard.registerNewObjective("esconde","dummy","§6§l"+arena.id().toUpperCase()); o.setDisplaySlot(DisplaySlot.SIDEBAR); }
        for (String line : sidebarLines) gameBoard.resetScores(line);
        sidebarLines.clear();
        int n=8;
        addLine(o,"§7----------------",n--);
        addLine(o,"§fRodada: §e"+round+"/"+arena.rounds(),n--);
        addLine(o,"§fTempo: §e"+format(remaining),n--);
        addLine(o,"§cProcuradores: §f"+hunters(),n--);
        addLine(o,"§aEscondidos: §f"+hiders(),n--);
        addLine(o,"§7Placar: §f"+hunterWins+" x "+hiderWins,n--);
        addLine(o,"§7----------------§r",n--);
    }
    /** true = o plugin presta a própria sidebar; false = deixa para RealScoreboard/TAB. */
    private boolean sidebarEnabled() { return plugin.getConfig().getBoolean("compatibility.use-plugin-sidebar", true); }
    /** true = o plugin cria as equipes (prefixo/nick); false = deixa para o TAB (scoreboard-teams). */
    private boolean teamsEnabled() { return plugin.getConfig().getBoolean("compatibility.use-plugin-teams", true); }
    /** Cria o scoreboard próprio e as equipes uma única vez; não cria nada se o plugin não gerencia nem equipes nem sidebar. */
    private void ensureBoard() {
        boolean sidebar = sidebarEnabled();
        boolean teams = teamsEnabled();
        if (!sidebar && !teams) return; // Deixa o scoreboard do jogador 100% com TAB/RealScoreboard.
        ScoreboardManager sm = Bukkit.getScoreboardManager();
        if (sm == null) return;
        if (gameBoard == null) {
            gameBoard = sm.getNewScoreboard();
            if (teams) {
                huntersTeam = gameBoard.registerNewTeam("esconde_hunters");
                hidersTeam = gameBoard.registerNewTeam("esconde_hiders");
                huntersTeam.setPrefix("§c[PEGADOR] §f");
                hidersTeam.setPrefix("§a[ESCONDEDOR] §f");
                huntersTeam.setColor(ChatColor.RED);
                hidersTeam.setColor(ChatColor.GREEN);
            }
        }
        if (teams) { applyNametagVisibility(huntersTeam); applyNametagVisibility(hidersTeam); }
    }
    /** Aplica a visibilidade de nametag configurada na arena; "hideforotherteams" esconde o nick do escondedor apenas do procurador. */
    private void applyNametagVisibility(Team team) {
        if (team == null) return;
        boolean hunterTeam = team == huntersTeam;
        Team.OptionStatus status;
        NameTagVisibility legacy;
        switch (arena.nametagVisibility()) {
            case "always" -> { status = Team.OptionStatus.ALWAYS; legacy = NameTagVisibility.ALWAYS; }
            case "hideforotherteams", "hide-for-other-teams" -> {
                status = hunterTeam ? Team.OptionStatus.ALWAYS : Team.OptionStatus.FOR_OTHER_TEAMS;
                legacy = hunterTeam ? NameTagVisibility.ALWAYS : NameTagVisibility.HIDE_FOR_OTHER_TEAMS;
            }
            default -> { status = Team.OptionStatus.NEVER; legacy = NameTagVisibility.NEVER; }
        }
        team.setOption(Team.Option.NAME_TAG_VISIBILITY, status);
        team.setNameTagVisibility(legacy);
    }
    private void addLine(Objective o, String line, int score) { sidebarLines.add(line); o.getScore(line).setScore(score); }
    private String stateName(){return switch(state){case WAITING->"Aguardando";case STARTING->"Iniciando";case ROLE_SELECTION->"Sorteio";case HIDING->"Escondendo";case HUNTING->"Procurando";case ROUND_ENDING->"Próxima rodada";case GAME_ENDING->"Finalizando";};}
    private String format(int s){return String.format("%02d:%02d",Math.max(0,s)/60,Math.max(0,s)%60);}
    private void removeConfiguredItem(Player p, String id) {
        for (int slot = 0; slot < p.getInventory().getSize(); slot++) {
            ItemStack stack = p.getInventory().getItem(slot);
            if (plugin.items().matches(stack, id)) {
                if (stack.getAmount() <= 1) p.getInventory().setItem(slot, null);
                else stack.setAmount(stack.getAmount() - 1);
                return;
            }
        }
    }
    private List<Player> online(){List<Player> out=new ArrayList<>();for(UUID id:players){Player p=Bukkit.getPlayer(id);if(p!=null)out.add(p);}return out;}
    private List<Player> onlineSpectators(){List<Player> out=new ArrayList<>();for(UUID id:spectators){Player p=Bukkit.getPlayer(id);if(p!=null)out.add(p);}return out;}
    public void onQuit(Player p){
        UUID id = p.getUniqueId();
        bossBar.removePlayer(p);
        if (spectators.remove(id)) { savedSpectators.remove(id); return; }
        if (!players.remove(id)) return;
        plugin.broadcast(plugin.message("player-left", Map.of("player", p.getName(), "arena", arena.id())));
        roles.remove(id); roundRoles.remove(id); translocations.remove(id); fireworkTimers.remove(id); pendingRespawns.remove(id); pendingHunterRespawns.remove(id); saved.remove(id);
        handleDeparture();
    }
    private void restore(Player p){if(p==null)return;SavedPlayer s=saved.remove(p.getUniqueId());p.setGlowing(false);p.removePotionEffect(PotionEffectType.BLINDNESS);if(s!=null&&plugin.getConfig().getBoolean("settings.restore-players-after-game",true))s.restore(p);else{p.getInventory().clear();p.setGameMode(GameMode.SURVIVAL);ScoreboardManager sm=Bukkit.getScoreboardManager();if(sm!=null)p.setScoreboard(sm.getMainScoreboard());}returnToExit(p); plugin.items().give(p, "maps"); plugin.items().give(p, "exit");}
    private void restoreSpectator(Player p){if(p==null)return;
        // Desfaz todo o estado de espectador (invisibilidade, voo, colisão e brilho) antes de devolver o jogador.
        p.setInvisible(false);p.setCollidable(true);p.setFlying(false);p.setAllowFlight(false);p.setGlowing(false);
        p.removePotionEffect(PotionEffectType.BLINDNESS);
        SavedPlayer s=savedSpectators.remove(p.getUniqueId());
        if(s!=null)s.restore(p);
        else{
            p.getInventory().clear();p.setGameMode(GameMode.SURVIVAL);
            ScoreboardManager sm=Bukkit.getScoreboardManager();
            if(sm!=null)p.setScoreboard(sm.getMainScoreboard());
        }
        returnToExit(p);}
    private void cleanup(){if(task!=null){task.cancel();task=null;}if(roleRouletteTask!=null){roleRouletteTask.cancel();roleRouletteTask=null;}for(UUID id:new ArrayList<>(players))plugin.games().clearMembership(id);for(UUID id:new ArrayList<>(spectators))plugin.games().clearMembership(id);for(Player p:online()){bossBar.removePlayer(p);restore(p);}for(Player p:onlineSpectators())restoreSpectator(p);players.clear();spectators.clear();savedSpectators.clear();roles.clear();roundRoles.clear();translocations.clear();fireworkTimers.clear();pendingRespawns.clear();pendingHunterRespawns.clear();nextRoundHunter=null;state=State.WAITING;round=0;hiderWins=0;hunterWins=0;remaining=0;bossBar.removeAll();if(gameBoard!=null){for(Team team:new Team[]{huntersTeam,hidersTeam})if(team!=null)for(String entry:new ArrayList<>(team.getEntries()))team.removeEntry(entry);gameBoard=null;huntersTeam=null;hidersTeam=null;sidebarLines.clear();}}
    public void shutdown(){cleanup();bossBar.removeAll();}
    private static final class SavedPlayer{final Location location;final ItemStack[] contents,armor;final GameMode mode;final Scoreboard scoreboard;final int food,level;final float exp;SavedPlayer(Player p){location=p.getLocation();contents=p.getInventory().getContents().clone();armor=p.getInventory().getArmorContents().clone();mode=p.getGameMode();scoreboard=p.getScoreboard();food=p.getFoodLevel();level=p.getLevel();exp=p.getExp();}void restore(Player p){p.getInventory().setContents(contents);p.getInventory().setArmorContents(armor);p.setGameMode(mode);p.setScoreboard(scoreboard == null ? Bukkit.getScoreboardManager().getMainScoreboard() : scoreboard);p.setFoodLevel(food);p.setLevel(level);p.setExp(exp);p.teleport(location);p.setFireTicks(0);}}
}
