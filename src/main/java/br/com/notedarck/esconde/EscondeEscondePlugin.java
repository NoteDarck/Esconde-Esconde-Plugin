package br.com.notedarck.esconde;

import org.bukkit.ChatColor;
import org.bukkit.GameRule;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.*;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.entity.EntityRegainHealthEvent;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.player.*;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class EscondeEscondePlugin extends JavaPlugin implements Listener {
    private ArenaManager arenas;
    private GameManager games;
    private ItemManager items;
    private PointsStore points;

    @Override public void onEnable() {
        saveDefaultConfig();
        items = new ItemManager(this);
        disableLocatorBars();
        arenas = new ArenaManager(this);
        games = new GameManager(this);
        points = new PointsStore(this);
        EscondeCommand c = new EscondeCommand(this);
        if (getCommand("esconde") == null) throw new IllegalStateException("Comando esconde não declarado no plugin.yml");
        getCommand("esconde").setExecutor(c);
        getCommand("esconde").setTabCompleter(c);
        getServer().getPluginManager().registerEvents(this, this);
        if (getServer().getPluginManager().getPlugin("PlaceholderAPI") != null) {
            new EscondePlaceholderExpansion(this).register();
            getLogger().info("PlaceholderAPI detectado: %esconde_players_<arena>% registrado.");
        }
        if (getServer().getPluginManager().getPlugin("TAB") != null) {
            if (new TabHook(this).register())
                getLogger().info("TAB detectado: %esconde_...% registrado direto no TAB (não precisa do PlaceholderAPI).");
        }
        getLogger().info("Esconde-Esconde " + getDescription().getVersion() + " ativado com gerenciamento transacional de sessões.");
    }

    @Override public void onDisable() {
        if (games != null) games.shutdown();
        if (points != null) points.save();
    }

    private void disableLocatorBars() { for (World world : getServer().getWorlds()) world.setGameRule(GameRule.LOCATOR_BAR, false); }
    public ArenaManager arenas() { return arenas; }
    public GameManager games() { return games; }
    public ItemManager items() { return items; }
    public PointsStore points() { return points; }

    /** Partida em que o jogador está (null se não estiver jogando). */
    public ArenaGame gameOf(UUID id) { return games == null || id == null ? null : games.gameOf(id); }

    /** Papel do jogador como texto ("escondedor"/"procurador"); vazio fora da partida. */
    public String roleName(UUID id) {
        ArenaGame.Role role = role(id);
        return role == null ? "" : (role == ArenaGame.Role.HUNTER ? "procurador" : "escondedor");
    }

    /** Prefixo do time usado pelo TAB ("[PEGADOR] "/"[ESCONDEDOR] "); vazio fora da partida. */
    public String tagPrefix(UUID id) {
        ArenaGame.Role role = role(id);
        return role == null ? "" : (role == ArenaGame.Role.HUNTER ? "§c[PEGADOR] §f" : "§a[ESCONDEDOR] §f");
    }

    /** "true" quando o nick do escondedor deve sumir nesta arena (nametag-visibility). */
    public boolean hideNametag(UUID id) {
        ArenaGame game = gameOf(id);
        if (game == null || game.role(id) != ArenaGame.Role.HIDER) return false;
        String mode = game.nametagVisibility();
        return mode.equals("never") || mode.equals("hideforotherteams") || mode.equals("hide-for-other-teams");
    }

    /** Papel do jogador na partida; null se não estiver jogando. */
    public ArenaGame.Role role(UUID id) {
        ArenaGame game = gameOf(id);
        return game == null ? null : game.role(id);
    }

    public void reloadAll() {
        reloadConfig();
        items.reload();
        disableLocatorBars();
        arenas.load();
        games.reload();
    }

    public String message(String key, Map<String, String> vars) {
        String text = getConfig().getString("messages." + key, key);
        for (Map.Entry<String, String> e : vars.entrySet()) text = text.replace("%" + e.getKey() + "%", e.getValue());
        return color(getConfig().getString("messages.prefix", "") + text);
    }
    public void msg(CommandSender s, String key, Map<String, String> vars) { s.sendMessage(message(key, vars)); }
    public void broadcast(String text) { getServer().broadcastMessage(color(text)); }
    public String color(String s) { return ChatColor.translateAlternateColorCodes('&', s); }

    public void runItemActions(Player player, String itemId) {
        ArenaGame game = games.gameOf(player.getUniqueId());
        for (String raw : items.actions(itemId)) {
            String action = raw.trim();
            String upper = action.toUpperCase();
            if (upper.equals("[LEAVE]")) {
                games.leave(player);
            } else if (upper.equals("[RETURN]")) {
                if (game != null) game.returnToExit(player);
            } else if (upper.startsWith("[COMMAND] ")) {
                dispatchPlayerCommand(player, replacePlaceholders(action.substring(10), player, game));
            } else if (upper.startsWith("[MENU] ")) {
                dispatchPlayerCommand(player, "menu " + replacePlaceholders(action.substring(7), player, game));
            } else if (upper.startsWith("[CONSOLE] ")) {
                getServer().dispatchCommand(getServer().getConsoleSender(), replacePlaceholders(action.substring(10), player, game));
            } else if (upper.startsWith("[MESSAGE] ")) {
                player.sendMessage(color(replacePlaceholders(action.substring(10), player, game)));
            }
        }
    }

    private void dispatchPlayerCommand(Player player, String command) {
        String value = command.startsWith("/") ? command.substring(1) : command;
        player.performCommand(value);
    }
    private String replacePlaceholders(String text, Player player, ArenaGame game) {
        return text.replace("%player%", player.getName()).replace("%arena%", game == null ? "" : game.id());
    }

    @EventHandler public void quit(PlayerQuitEvent e) { games.onQuit(e.getPlayer()); }
    @EventHandler public void kick(PlayerKickEvent e) { games.onQuit(e.getPlayer()); }
    @EventHandler public void damage(EntityDamageEvent e) {
        if (!(e.getEntity() instanceof Player victim)) return;
        ArenaGame g = games.gameOf(victim.getUniqueId());
        if (g == null || g.state() == ArenaGame.State.WAITING) return;
        // PvP real durante a caçada, sempre entre times opostos (procurador x escondedor). O dano
        // vanilla segue seu curso até a morte, e quem morre é tratado em death(). O escondedor pode
        // revidar para usar o bastão de repulsão; o fogo amigo e o dano de ambiente/preparação são anulados.
        if (g.state() == ArenaGame.State.HUNTING
                && e instanceof EntityDamageByEntityEvent by && by.getDamager() instanceof Player attacker
                && g.opposingTeams(attacker.getUniqueId(), victim.getUniqueId())) {
            return;
        }
        e.setCancelled(true);
    }
    @EventHandler public void regain(EntityRegainHealthEvent e) {
        if (e.getEntity() instanceof Player p) { ArenaGame g = games.gameOf(p.getUniqueId()); if (g != null && g.active()) e.setCancelled(true); }
    }
    @EventHandler public void death(PlayerDeathEvent e) {
        ArenaGame g = games.gameOf(e.getEntity().getUniqueId());
        if (g == null) return;
        ArenaGame.Role role = g.role(e.getEntity().getUniqueId());
        if (role == null) return;
        // Ninguém perde itens nem vê mensagem de morte: o escondedor morto vira procurador e o
        // procurador morto apenas reaparece no spawn de procurador.
        e.setKeepInventory(true);
        e.getDrops().clear();
        e.setDeathMessage(null);
        if (role == ArenaGame.Role.HIDER) g.onDeath(e.getEntity());
        else g.onHunterDeath(e.getEntity());
    }
    @EventHandler public void respawn(PlayerRespawnEvent e) {
        ArenaGame g = games.gameOf(e.getPlayer().getUniqueId());
        if (g != null) g.onRespawn(e.getPlayer(), e);
    }
    @EventHandler public void interact(PlayerInteractEvent e) {
        // Só a mão principal conta; evita disparo duplicado quando o item está na mão secundária.
        if (e.getHand() == EquipmentSlot.OFF_HAND) return;
        Action action = e.getAction();
        ArenaGame g = games.gameOf(e.getPlayer().getUniqueId());
        String itemId = items.id(e.getItem());
        if (itemId != null && !items.actions(itemId).isEmpty()) {
            // Respeita a chave "click" do items.yml (ANY / RIGHT / LEFT).
            if (!clickMatches(items.click(itemId), action)) return;
            e.setCancelled(true);
            runItemActions(e.getPlayer(), itemId);
            return;
        }
        if (e.getItem() == null || e.getItem().getType() != Material.ENDER_PEARL) return;
        if (action != Action.RIGHT_CLICK_AIR && action != Action.RIGHT_CLICK_BLOCK) return;
        if (g != null) { e.setCancelled(true); g.translocate(e.getPlayer()); }
    }
    private boolean clickMatches(String click, Action action) {
        boolean right = action == Action.RIGHT_CLICK_AIR || action == Action.RIGHT_CLICK_BLOCK;
        boolean left = action == Action.LEFT_CLICK_AIR || action == Action.LEFT_CLICK_BLOCK;
        return switch (click) {
            case "RIGHT", "RIGHT_CLICK" -> right;
            case "LEFT", "LEFT_CLICK" -> left;
            default -> right || left;
        };
    }
    @EventHandler public void move(PlayerMoveEvent e) {
        ArenaGame g = games.gameOf(e.getPlayer().getUniqueId()); if (g == null) return;
        if (g.state() == ArenaGame.State.HIDING && g.role(e.getPlayer().getUniqueId()) == ArenaGame.Role.HUNTER && e.getTo() != null
                && (e.getFrom().getX() != e.getTo().getX() || e.getFrom().getZ() != e.getTo().getZ())) e.setTo(e.getFrom());
        if ((g.state() == ArenaGame.State.HIDING || g.state() == ArenaGame.State.HUNTING) && g.role(e.getPlayer().getUniqueId()) == ArenaGame.Role.HIDER
                && e.getTo() != null && !g.arenaInside(e.getTo())) e.setTo(e.getFrom());
    }
    @EventHandler public void drop(PlayerDropItemEvent e) {
        String id = items.id(e.getItemDrop().getItemStack());
        if (id != null && !items.allowDrop(id) && games.gameOf(e.getPlayer().getUniqueId()) != null) e.setCancelled(true);
    }
    @EventHandler public void inventoryClick(InventoryClickEvent e) {
        if (!(e.getWhoClicked() instanceof Player p)) return;
        if (p.getOpenInventory().getTitle().equals("§8Roleta de funções")) { e.setCancelled(true); return; }
        String id = items.id(e.getCurrentItem());
        if (id != null && !items.allowMove(id) && games.gameOf(p.getUniqueId()) != null) e.setCancelled(true);
    }
    @EventHandler public void inventoryDrag(InventoryDragEvent e) {
        if (!(e.getWhoClicked() instanceof Player p)) return;
        for (var item : e.getOldCursor() == null ? List.<org.bukkit.inventory.ItemStack>of() : List.of(e.getOldCursor())) {
            String id = items.id(item);
            if (id != null && !items.allowMove(id) && games.gameOf(p.getUniqueId()) != null) { e.setCancelled(true); return; }
        }
    }
    @EventHandler public void item(PlayerInteractEvent e) {
        if (e.getItem() == null || e.getItem().getType() != Material.FIREWORK_ROCKET) return;
        if (e.getHand() == EquipmentSlot.OFF_HAND) return;
        if (e.getAction() != Action.RIGHT_CLICK_AIR && e.getAction() != Action.RIGHT_CLICK_BLOCK) return;
        ArenaGame g = games.gameOf(e.getPlayer().getUniqueId());
        if (g != null && (g.state() == ArenaGame.State.HIDING || g.state() == ArenaGame.State.HUNTING)
                && g.role(e.getPlayer().getUniqueId()) == ArenaGame.Role.HIDER) {
            // Cancela o foguete vanilla para não consumir/disparar o fogo em duplicidade.
            e.setCancelled(true);
            e.getPlayer().getWorld().spawn(e.getPlayer().getLocation(), org.bukkit.entity.Firework.class);
            g.onFireworkUsed(e.getPlayer());
        }
    }
}
