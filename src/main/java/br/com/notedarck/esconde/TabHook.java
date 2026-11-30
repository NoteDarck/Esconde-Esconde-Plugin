package br.com.notedarck.esconde;

import org.bukkit.entity.Player;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.function.Function;

/**
 * Registra os placeholders do minigame direto na API do TAB (NEZNAMY), sem depender do
 * PlaceholderAPI. Assim o TAB resolve %esconde_role%, %esconde_tagprefix%, etc. por conta própria.
 *
 * <p>A API do TAB não está publicada no Maven Central, então o acesso é feito por reflexão.</p>
 */
final class TabHook {
    private static final int REFRESH_MS = 500;
    private final EscondeEscondePlugin plugin;

    TabHook(EscondeEscondePlugin plugin) { this.plugin = plugin; }

    /** Registra os placeholders no TAB. Devolve true se ao menos o gerenciador foi encontrado. */
    boolean register() {
        try {
            Class<?> apiClass = Class.forName("me.neznamy.tab.api.TabAPI");
            Object api = apiClass.getMethod("getInstance").invoke(null);
            if (api == null) return false;
            Object manager = apiClass.getMethod("getPlaceholderManager").invoke(api);
            if (manager == null) return false;

            Method register = findRegisterMethod(manager);
            if (register == null) {
                plugin.getLogger().warning("TAB: método registerPlayerPlaceholder não encontrado; placeholders não registrados.");
                return false;
            }

            registerPlayer(register, manager, "%esconde_role%",
                    p -> plugin.roleName(p.getUniqueId()));
            registerPlayer(register, manager, "%esconde_tagprefix%",
                    p -> plugin.tagPrefix(p.getUniqueId()));
            registerPlayer(register, manager, "%esconde_hide_nametag%",
                    p -> plugin.hideNametag(p.getUniqueId()) ? "true" : "false");
            registerPlayer(register, manager, "%esconde_points%",
                    p -> String.valueOf(plugin.points().points(p.getUniqueId())));
            registerPlayer(register, manager, "%esconde_wins%",
                    p -> String.valueOf(plugin.points().wins(p.getUniqueId())));
            return true;
        } catch (ClassNotFoundException e) {
            return false; // TAB não instalado
        } catch (Throwable t) {
            plugin.getLogger().warning("Falha ao registrar placeholders no TAB: " + t);
            return false;
        }
    }

    private Method findRegisterMethod(Object manager) {
        for (Method method : manager.getClass().getMethods()) {
            if (method.getName().equals("registerPlayerPlaceholder") && method.getParameterCount() == 3) {
                return method;
            }
        }
        return null;
    }

    private void registerPlayer(Method register, Object manager, String identifier, Function<Player, String> value) {
        try {
            Class<?> type = register.getParameterTypes()[2];
            Object handler = Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (proxy, method, args) -> switch (method.getName()) {
                case "apply" -> (args != null && args.length == 1 && args[0] instanceof Player player) ? value.apply(player) : null;
                case "toString" -> identifier;
                case "hashCode" -> System.identityHashCode(proxy);
                case "equals" -> proxy == args[0];
                default -> null;
            });
            register.invoke(manager, identifier, REFRESH_MS, handler);
        } catch (Throwable t) {
            plugin.getLogger().warning("TAB: falha ao registrar " + identifier + ": " + t);
        }
    }
}
