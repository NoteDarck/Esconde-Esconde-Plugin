# Esconde-Esconde

Minigame de Esconde-Esconde para **Paper 26.2**, inspirado no formato clássico do TazerCraft: um ou mais procuradores são sorteados, os escondedores ganham tempo para encontrar um esconderijo, e cada captura transforma o jogador em procurador.

A versão 1.4.14 corrige o respawn do procurador após morte no PvP: ele volta ao `hunter-spawn` configurado na arena, mantém a função e pode receber regeneração temporária configurável. O livro de estatísticas agora também mostra vitórias e derrotas separadas como procurador e como escondedor.

A versão 1.4.12 adiciona o livro de estatísticas da arena atual. O comando `/esconde estatisticas` (também disponível como `/esconde estatística`, `/esconde estatísticas` e `/esconde stats`) abre um livro com o estado da partida, rodada, tempo, jogadores, equipes, pontuação e vitórias pessoais. O item configurável `stats-book` é entregue somente a jogadores e espectadores dentro de uma arena.

A versão 1.4.11 mantém a integração estável com o TAB usando o PlaceholderAPI para resolver os placeholders de nick, prefixo e equipe. O hook direto por reflexão introduzido na 1.4.10 foi removido porque podia conflitar com o próprio TAB e fazer o nick desaparecer ou deixar de atualizar.

A versão 1.4.9 adiciona **pontuação por jogador**: quem vence a rodada ganha pontos, salvos em `points.yml` por UUID e disponíveis para **holograms (FancyHolograms)** e para o **TAB** via placeholders (`%esconde_points%`, `%esconde_points_<jogador>%`, `%esconde_wins%`, `%esconde_top_1_name%`/`%esconde_top_1_points%`). Também expõe `%esconde_tagprefix%` e `%esconde_hide_nametag%` para o TAB cuidar dos prefixos `[PEGADOR]`/`[ESCONDEDOR]` e de esconder o nick, sem o plugin brigar pelo scoreboard.

A versão 1.4.8 volta o combate ao **PvP real**: durante a caçada o dano entre times opostos é liberado de verdade e o escondedor só é capturado quando a **vida chega a zero** (não existe mais a mecânica de "golpes"/`hider-hits`). Um procurador morto em combate reaparece no spawn de procurador mantendo a função. As **desconexões** deixam de derrubar a partida: com **dois ou mais jogadores** restantes o jogo continua e a condição de vitória é reavaliada (a partida só é encerrada quando sobra menos de dois). Também adiciona o comando de **times** `/esconde time listar|definir` para ver e alterar as equipes durante a partida.

A versão 1.4.7 adiciona compatibilidade com **TAB** e **RealScoreboard**: as chaves `compatibility.use-plugin-sidebar` e `compatibility.use-plugin-teams` permitem ceder a sidebar (para o RealScoreboard) e as equipes/nametags (para o TAB), sem o plugin brigar pelo scoreboard do jogador. Veja o guia em [Compatibilidade com TAB e RealScoreboard](#compatibilidade-com-tab-e-realscoreboard).

A versão 1.4.6 corrige uma rodada de bugs da auditoria: fogo amigo entre jogadores e o dano vanilla que derrubava o escondedor em um único toque (ignorando a mecânica de vida/golpes), o foguete duplicado ao usar o item de fogos, o item "Próximo mapa" do espectador quando todas as arenas estão em partida, o slot padrão dos itens (`slot: -1`) e a leitura da chave `click` dos itens. Também remove código e configuração mortos.

A versão 1.4.5 corrige o **espectador**: ele agora entra no modo `SPECTATOR` de verdade (atravessa blocos, voa livremente e acompanha um jogador ao clicar nele) e, ao sair — pelo comando, pelo item ou por queda do servidor — tem **todo** o estado de espectador desfeito (invisibilidade, voo, colisão e brilho), sem ficar preso invisível depois da partida.

A versão 1.4.4 corrige a entrada de um terceiro jogador durante a contagem inicial (antes ele era recusado como "arena cheia" e nem conseguia assistir) e adiciona na barra de ação do **escondedor** um contador com o tempo restante até ele ficar visível (`glowing`) por não usar fogos de artifício.

A versão 1.4.3 passa a controlar o nick **por arena** (`mechanics.nametag-visibility`): em mapas grandes dá para deixar o nick visível (`always`), em mapas pequenos dá para escondê-lo só do procurador (`hideforotherteams`) ou de todos (`never`). Também corrige as equipes do TAB, que agora persistem com as cores e o prefixo dos times.

A versão 1.4.2 corrige a BossBar (ela deixa de ficar presa na tela quando o jogador sai ou cai da arena), ajusta o `/esconde entrar` (sem nome de arena ele **nunca** entra como espectador — só troca para outra arena que não esteja rodando; espectador apenas com `/esconde entrar <arena>` explícito numa arena em partida) e trata a queda do jogador do servidor com a mesma lógica de saída (encerrando a partida quando o número de jogadores cai abaixo do mínimo).

A versão 1.4.1 corrigiu o `/esconde reload` (passou a reler de fato o `config.yml` e o `items.yml`, inclusive durante a sala de espera), expôs o tempo de espera para a partida iniciar em cada arena (`auto-start.countdown-seconds`) com reinício automático da contagem a cada jogador que entra, e adicionou o comando `/esconde versao`.

## Requisitos

- Paper 26.2.
- Java 25 ou superior.
- PlaceholderAPI é necessário para que o TAB resolva os placeholders `%esconde_...%` de nick e equipe. Instale o PlaceholderAPI antes do Esconde-Esconde e mantenha `%esconde_tagprefix%`/`%esconde_hide_nametag%` no `tab/groups.yml` e `tab/config.yml`.

## Instalação

Copie `release/Esconde-Esconde-1.4.14-paper-26.2-release.jar` para `plugins/` e inicie o servidor. A configuração fica em `plugins/Esconde-Esconde/config.yml`.

## Cadastrando uma arena

Nenhuma arena é criada automaticamente. Para criar uma arena, use o nome que quiser:

```text
/esconde arena criar escola
/esconde arena set escola lobby
/esconde arena set escola hider
/esconde arena set escola hunter
/esconde arena set escola spectator
/esconde arena set escola exit
/esconde arena set escola pos1
/esconde arena set escola pos2
```

Os quatro pontos obrigatórios são `lobby`, `hider`, `hunter` e `spectator`. O ponto `exit` é opcional e define para onde o jogador volta ao clicar no item de saída. Sem os quatro, a arena não fica pronta e ninguém consegue entrar.

`pos1` e `pos2` são opcionais quando a translocação está desligada. Eles delimitam a região usada para impedir que escondedores saiam do mapa e para sortear o destino da translocação. O mundo precisa estar carregado antes de configurar os pontos.

Confira uma arena com:

```text
/esconde arena listar
/esconde arena info escola
```

As arenas são persistidas no arquivo `config.yml`, podem ser editadas individualmente e funcionam simultaneamente sem misturar jogadores, timers ou placares.

### Início automático

Por padrão, a arena inicia sozinha quando atinge `min-players`. O countdown padrão é de 20 segundos e fica visível no `config.yml`, em cada arena. **Toda vez que um jogador entra durante a contagem, o tempo é reiniciado**; assim uma entrada de última hora nunca inicia a partida no meio. Se alguém sair e a arena ficar abaixo do mínimo, a contagem é cancelada.

```yaml
arenas:
  escola:
    auto-start:
      enabled: true
      countdown-seconds: 20 # tempo de espera em segundos; reinicia a cada jogador que entra
```

Ajuste `countdown-seconds` para o valor que preferir e rode `/esconde reload` para aplicar sem reiniciar o servidor. O comando `/esconde iniciar <arena>` continua disponível para administradores, usando a mesma contagem configurada.

## Fluxo da partida

1. Os jogadores entram em uma arena em estado `WAITING`.
2. O administrador inicia a contagem `STARTING`.
3. Confira se a arena está pronta com `/esconde arena listar` e se aparece `pronta: true`.
4. No primeiro round acontece o `ROLE_SELECTION`: a roleta visual sorteia os procuradores e mostra a função escolhida antes do teleporte.
5. Os escondedores recebem 30 segundos de preparação e os procuradores ficam cegos e presos ao spawn.
6. Em `HUNTING`, os procuradores são liberados e têm dez minutos para encontrar os escondedores.
7. Vale o **PvP real**: só há dano entre times opostos (procurador x escondedor) e o escondedor é **capturado quando a vida chega a zero**. Ao morrer, ele vira procurador; um procurador morto reaparece no spawn de procurador mantendo a função. A regeneração é bloqueada durante a partida para manter a vida consistente.
8. A partida tem três rodadas por padrão. O placar de rodadas é mostrado na scoreboard.
9. Nos rounds seguintes não há novo sorteio: o primeiro escondedor capturado no round anterior é o procurador do próximo round. Se ninguém for capturado, o procurador anterior é mantido.
10. Os escondedores vencem uma rodada se pelo menos um sobreviver ao tempo; os procuradores vencem se capturarem todos.
11. Ao fim das rodadas, todos são restaurados ao inventário, gamemode e localização originais.

## Mecânicas inspiradas no TazerCraft

- Identificação visual: procuradores usam armadura de couro vermelha e escondedores usam armadura verde.
- No TAB, os jogadores aparecem com suas equipes: `[PEGADOR]` em vermelho ou `[ESCONDEDOR]` em verde.
- Procuradores recebem uma vara de blaze com Repulsão II.
- Escondedores recebem um stick com Repulsão X.
- A barra moderna de localização (`locator_bar`) é desligada nos mundos do servidor, e a bússola não é mais entregue. O brilho dos jogadores também é removido.
- Os nicknames acima dos jogadores ficam ocultos durante a partida usando uma equipe de scoreboard.
- Translocação e fogos de artifício ficam desativados por padrão.
- Capturas exibem mensagem e atualizam contadores em tempo real.
- BossBar mostra arena, fase e tempo restante.
- ActionBar mostra tempo e quantidade de jogadores por time; para o escondedor, também mostra quanto falta para ele ficar visível (`glowing`) por não usar fogos.
- Títulos avisam sorteio, início, 30/10 segundos restantes, liberação e resultados.

## Compatibilidade com TAB e RealScoreboard

O Minecraft só permite que **um** plugin controle a *sidebar* (a lista de linhas na lateral) e **um** controle as *scoreboard teams* (usadas para o prefixo e para esconder o nick acima da cabeça) por jogador por vez. Se o Esconde-Esconde e outro plugin (como **TAB** ou **RealScoreboard**) mexerem nos dois ao mesmo tempo, o último a atualizar ganha e o resultado fica oscilando.

A versão 1.4.7 expõe duas chaves para você decidir quem cuida de cada parte:

```yaml
compatibility:
  # true  = o plugin mostra a própria sidebar (rodada, tempo, placar).
  # false = o plugin não mexe na sidebar; use quando o RealScoreboard/TAB cuidar dela.
  use-plugin-sidebar: true
  # true  = o plugin cria as equipes próprias (prefixo [PEGADOR]/[ESCONDEDOR] e esconder o nick).
  # false = o plugin não cria equipes; use quando o TAB (scoreboard-teams) cuidar dos nametags.
  use-plugin-teams: true
```

Depois de alterar, rode `/esconde reload` (ou reinicie o servidor).

### Cenário 1 — sidebar com o RealScoreboard

Se você usa o **RealScoreboard** para a sidebar e quer que ele continue controlando a lateral durante a partida, deixe o plugin cuidar apenas das equipes (nametags/prefixo) e entregue a sidebar ao RealScoreboard:

```yaml
compatibility:
  use-plugin-sidebar: false # RealScoreboard cuida da sidebar
  use-plugin-teams: true    # o plugin ainda cuida das equipes/nametags
```

O RealScoreboard não gerencia teams por padrão, então normalmente **não** há conflito de nametags; ele só precisa das permissões/recarregamento próprios (`/rsb reload`, permissão `realscoreboard.admin`).

### Cenário 2 — equipes/nametags com o TAB

Se você usa o **TAB (NEZNAMY)** com `scoreboard-teams` habilitado, ele passa a controlar os prefixos e os nametags. Então desligue as equipes do Esconde-Esconde para não brigar pelo mesmo time:

```yaml
compatibility:
  use-plugin-sidebar: false # ou true, se preferir a sidebar do plugin
  use-plugin-teams: false   # TAB cuida dos nametags/prefixos
```

E no `config.yml` do TAB:

```yaml
scoreboard-teams:
  enabled: true
```

Para reproduzir o efeito do plugin (`[PEGADOR]` em vermelho e `[ESCONDEDOR]` em verde, e esconder o nick quando a arena pedir), o TAB consome os placeholders registrados pelo Esconde-Esconde no PlaceholderAPI:

```yaml
scoreboard-teams:
  enabled: true
  enable-collision: true
  # o nick do escondedor some quando a arena pede (nametag-visibility: never / hideforotherteams)
  invisible-nametags: "%esconde_hide_nametag%=true"
  # para VER OS TIMES: agrupa escondedores juntos e procuradores juntos no tablist
  sorting-types:
    - "PLACEHOLDER_A_TO_Z:%esconde_role%"
    - "GROUPS:owner,admin,mod,helper,builder,vip,default"
    - "PLACEHOLDER_A_TO_Z:%player%"
```

E no `groups.yml` do TAB, aplique o prefixo do minigame (fica vazio fora da partida):

```yaml
_DEFAULT_:
  tabprefix: "%esconde_tagprefix%"
  tagprefix: "%esconde_tagprefix%"
```

- `%esconde_tagprefix%` → `[PEGADOR] ` (vermelho) / `[ESCONDEDOR] ` (verde) / vazio fora da partida.
- `%esconde_hide_nametag%` → `true` quando o nick do escondedor deve sumir nesta arena.

Os arquivos prontos estão em [`tab/config.yml`](tab/config.yml) e [`tab/groups.yml`](tab/groups.yml). Copie o conteúdo para os arquivos do TAB.

> O TAB não distingue o nick *por time*, então com `invisible-nametags` o escondedor some para **todos** (e não só para o procurador), como pede o modo `hideforotherteams` do plugin.

Se você preferir que **o plugin** controle os prefixos e o TAB apenas o tablist/sidebar, então mantenha `use-plugin-teams: true` e desligue `scoreboard-teams` no TAB.

### Cenário 3 — TAB cuidando de tudo

Se o TAB já gerencia tanto a sidebar quanto as equipes, desligue as duas chaves do plugin e ele **não tocará** no scoreboard do jogador (ele não chama `setScoreboard`):

```yaml
compatibility:
  use-plugin-sidebar: false
  use-plugin-teams: false
```

Nesse modo restam apenas BossBar e ActionBar (rodada, tempo, contadores), que não conflitam com o scoreboard.

### Resumo

| Chave | `true` (padrão) | `false` |
|---|---|---|
| `compatibility.use-plugin-sidebar` | O plugin mostra a sidebar (rodada/tempo/placar). | A sidebar fica com o RealScoreboard/TAB. |
| `compatibility.use-plugin-teams` | O plugin cria as equipes (prefixo/cor e esconder nick). | As equipes ficam com o TAB (`scoreboard-teams`). |

> Regra de ouro: **uma parte, um dono.** Se as duas chaves ficarem `false`, o plugin não mexe no scoreboard do jogador e não haverá conflito com nenhum outro plugin.

## Pontuação por jogador (holograms e ranking)

Cada rodada vencida dá pontos ao time vencedor; os valores ficam salvos em `plugins/Esconde-Esconde/points.yml`, por **UUID** (funciona com o jogador offline). A contagem é configurada no `config.yml`:

```yaml
points:
  enabled: true
  # Pontos dados a cada jogador do time que venceu a rodada.
  per-round-win: 3
  # Bônus extra para o time que venceu a partida inteira (0 desativa).
  per-game-win: 0
```

As vitórias e derrotas por função também ficam salvas no mesmo `points.yml`. Elas são registradas por rodada usando a função que o jogador tinha no início da rodada, mesmo que um escondedor capturado vire procurador antes do fim. Para configurar a regeneração após a morte de um procurador:

```yaml
combat:
  hunter-respawn:
    regeneration:
      enabled: true
      duration-seconds: 4
      amplifier: 1
```

### Placeholders (PlaceholderAPI)

| Placeholder | Devolve |
|---|---|
| `%esconde_points%` | Pontos do próprio jogador. |
| `%esconde_points_<jogador>%` | Pontos de um jogador específico (por nome). |
| `%esconde_wins%` | Vitórias de rodada do próprio jogador. |
| `%esconde_wins_<jogador>%` | Vitórias de rodada de um jogador específico. |
| `%esconde_top_<n>_name%` | Nome do jogador na posição `n` do ranking por pontos. |
| `%esconde_top_<n>_points%` | Pontos do jogador na posição `n` do ranking. |

### FancyHolograms

No **FancyHolograms**, crie um holograma de texto e use os placeholders normalmente (ligue a atualização de placeholders do holograma):

```text
&d&lRANKING
&7&m                   
&#9d4edd1º &f%esconde_top_1_name% &7- &d%esconde_top_1_points% pts
&#9d4edd2º &f%esconde_top_2_name% &7- &d%esconde_top_2_points% pts
&#9d4edd3º &f%esconde_top_3_name% &7- &d%esconde_top_3_points% pts
```

Ou, para mostrar a pontuação de um jogador específico (útil em hologramas de perfil):

```text
&7Pontos de &fFulano&7: &d%esconde_points_Fulano%
&7Vitórias: &d%esconde_wins_Fulano%
```

O FancyHolograms atualiza os placeholders conforme o intervalo de refresh do PlaceholderAPI. Se o valor não mudar na hora, force a atualização do holograma (`/fancyholograms reload`) após alterar pontos.

## Comandos

| Comando | Descrição | Permissão | Exemplo |
|---|---|---|---|
| `/esconde entrar [arena]` | Entra na fila da arena. Sem nome usa a primeira arena habilitada. | `esconde.join` | `/esconde entrar escola` |
| `/esconde sair` | Sai da arena atual. | `esconde.join` | `/esconde sair` |
| `/esconde status [arena]` | Lista partidas ou mostra o estado de uma arena. | `esconde.player` | `/esconde status escola` |
| `/esconde estatisticas` | Abre o livro com as estatísticas da arena atual; exige estar em uma arena. | `esconde.player` | `/esconde estatisticas` |
| `/esconde time listar [arena]` | Mostra os times (procuradores e escondedores) da partida. | `esconde.player` | `/esconde time listar escola` |
| `/esconde time definir <jogador> <escondedor\|procurador> [arena]` | Força a função de um jogador durante a partida. | `esconde.admin` | `/esconde time definir Steve escondedor` |
| `/esconde versao` | Mostra a versão do plugin e o link do GitHub. | `esconde.player` | `/esconde versao` |
| `/esconde ajuda` | Mostra a ajuda dentro do jogo. | `esconde.player` | `/esconde ajuda` |
| `/esconde arena listar` | Lista todas as arenas e se estão prontas. | `esconde.admin.maps` | `/esconde arena listar` |
| `/esconde arena criar <nome>` | Cria uma arena persistente. | `esconde.admin.maps` | `/esconde arena criar hospital` |
| `/esconde arena remover <nome>` | Remove uma arena que não esteja em partida. | `esconde.admin.maps` | `/esconde arena remover hospital` |
| `/esconde arena info <nome>` | Exibe limites, rodadas e duração. | `esconde.admin.maps` | `/esconde arena info escola` |
| `/esconde arena set <nome> <ponto>` | Salva `lobby`, `hider`, `hunter`, `spectator`, `pos1` ou `pos2`. | `esconde.admin.maps` | `/esconde arena set escola pos1` |
| `/esconde iniciar <arena>` | Inicia a partida. | `esconde.admin.start` | `/esconde iniciar escola` |
| `/esconde parar <arena>` | Encerra e restaura a partida. | `esconde.admin.stop` | `/esconde parar escola` |
| `/esconde reload` | Recarrega as arenas e configurações. | `esconde.admin` | `/esconde reload` |

## Configuração por arena

```yaml
arenas:
  escola:
    enabled: true
    min-players: 2
    max-players: 16
    hunters: 1
    rounds: 3
    preparation-seconds: 30
    round-seconds: 600
    between-rounds-seconds: 8
    mechanics:
      translocation: false
      fireworks: false
      disable-locator-bar: true
      # Visibilidade do nick nesta arena (mapas grandes x pequenos):
      #   always            -> nick sempre visível (mapas grandes)
      #   hideforotherteams -> esconde o nick do escondedor do procurador (mapas pequenos)
      #   never             -> esconde o nick de todos
      nametag-visibility: never
```

`hunters` define a quantidade de procuradores sorteados no primeiro round. `rounds` e `round-seconds` controlam a duração da partida. `enabled: false` impede novas entradas na arena. A captura é sempre por **PvP real** (vida a zero) e as habilidades opcionais (`translocation`, `fireworks`) permanecem desligadas por padrão.

### Visibilidade do nick por arena

Cada arena decide como o nick aparece no jogo, o que permite usar o mesmo plugin em mapas grandes e pequenos:

- `always` — o nick fica sempre visível. Ideal para **mapas grandes**, onde o procurador precisa localizar os escondedores.
- `hideforotherteams` — o nick do **escondedor** some para o **procurador** (e o procurador continua visível). Ideal para **mapas pequenos**, onde esconder o nick é essencial.
- `never` — o nick some para todos.

A troca é feita pelo scoreboard interno do plugin, então **não** depende mais do time global `ocultar`. Basta ajustar o valor na arena e rodar `/esconde reload`; se a arena estiver apenas aguardando jogadores, a nova visibilidade é aplicada sem expulsá-los.

A roleta é configurada globalmente no mesmo `config.yml`:

```yaml
role-roulette:
  enabled: true
  duration-ticks: 100 # duração da animação; 100 ticks = 5 segundos
  interval-ticks: 8  # troca da lã central; 8 ticks = 0,4 segundo
  reveal-ticks: 30   # tempo mostrando a função escolhida; 30 ticks = 1,5 segundo
```

Ela é executada somente no primeiro round de cada partida. Para deixar a animação mais lenta, aumente `duration-ticks` e/ou `interval-ticks`.

## PvP, seleção de arenas e itens após a partida

Durante a fase de caça, o PvP real fica liberado entre os jogadores da arena. O escondedor só é capturado quando sua vida chega a zero; depois do respawn, ele é transformado em procurador e enviado ao `hunter-spawn`. Um procurador que morrer em combate reaparece no `hunter-spawn` mantendo a função. Dano durante a preparação, entre jogadores do **mesmo** time (fogo amigo) ou fora de um confronto válido continua bloqueado.

### Quedas e desconexões

Quando um jogador sai ou cai do servidor, ele é **removido** da partida (mesma lógica de `/esconde sair`) e o jogo segue o padrão de minigame: não há "cancelar partida" por queda. A condição de vitória é reavaliada na hora, então:

- Se ainda houver **dois ou mais** jogadores, a partida **continua** normalmente.
- Se a partida em caça ficar **sem escondedores**, os procuradores vencem a rodada; se ficar **sem procuradores**, os escondedores vencem.
- A partida só é encerrada quando sobra **menos de dois** jogadores (ou ninguém), restaurando quem permaneceu.

### Times pela linha de comando

Além do sorteio e das cores automáticas, dá para ver e ajustar as equipes em jogo:

```text
/esconde time listar [arena]                                  # ver procuradores e escondedores
/esconde time definir <jogador> <escondedor|procurador> [arena] # forçar a função (admin)
```

Ao forçar uma função, o jogador é reposicionado no spawn correspondente, recebe o equipamento do time e as equipes do TAB/sidebar são atualizadas. `listar` é público; `definir` exige `esconde.admin`.

`/esconde entrar` agora escolhe automaticamente uma arena habilitada, pronta e que ainda tenha vaga. A preferência é pela arena que já tem mais jogadores; em caso de empate, uma delas é sorteada. Sem nome de arena o jogador **nunca** entra como espectador: se todas as arenas estiverem em partida, ele é orientado a informar o nome. Também é possível usar explicitamente:

```text
/esconde entrar sorteado
```

Ao terminar a partida, o plugin entrega os itens configurados `random-join` (lã) e `exit` (barreira). A lã executa `esconde entrar sorteado` e leva o jogador para outra partida disponível. A barreira executa as ações configuradas no `items.yml`, normalmente `[COMMAND] spawn`, para sair para o lobby do servidor.

## Configuração dos itens (`items.yml`)

Todos os itens usados pelo minigame ficam em `plugins/Esconde-Esconde/items.yml`. O arquivo é criado automaticamente na primeira inicialização. Ele permite alterar material, quantidade, nome, lore, slot, encantamentos, cor da armadura, movimentação e descarte.

Exemplo do item de saída:

```yaml
items:
  exit:
    enabled: true
    material: BARRIER
    amount: 1
    name: '&cSair do Esconde-Esconde'
    slot: 8
    allow-move: false
    allow-drop: false
    actions:
      - '[LEAVE]'
      - '[COMMAND] spawn'
```

Ações disponíveis:

- `[COMMAND] spawn`: executa `spawn` como o jogador que clicou, como nos menus do DeluxeHub.
- `[CONSOLE] essentials:spawn %player%`: executa o comando pelo console.
- `[MESSAGE] &aVocê saiu!`: envia uma mensagem ao jogador.
- `[LEAVE]`: remove o jogador da fila ou partida e restaura seu inventário.
- `[RETURN]`: teleporta para o ponto `exit` da arena ou, se não existir, para o `lobby`.

Os placeholders `%player%` e `%arena%` podem ser usados nas ações. Para alterar outros itens, edite `hunter-weapon`, `hider-weapon`, `hider-teleport`, `hider-firework`, `spectator-next`, `spectator-lobby`, além das peças de armadura. Depois de editar, use `/esconde reload`.

O item `stats-book` é um `WRITTEN_BOOK` entregue automaticamente ao entrar como jogador ou espectador e novamente quando a rodada é preparada. Ele executa `/esconde estatisticas` ao clicar e não fica disponível fora da arena. O nome, slot, lore e demais opções podem ser alterados no `items.yml`.

`allow-move: false` impede mover o item pelo inventário durante a arena; `allow-drop: false` impede jogá-lo no chão. Para desativar qualquer item, use `enabled: false`. Itens de combate sem `actions` preservam o comportamento especial do plugin, como a pérola de translocação e os fogos.

## Item para sair e ponto de retorno

Ao entrar na fila, o jogador recebe um item de barreira no slot 8. Ao clicar nele, ele sai da arena e é enviado ao ponto `exit` configurado. Para definir esse ponto, fique no local desejado e use:

```text
/esconde arena set mario exit
```

Se `exit` não for configurado, o jogador volta para o `lobby` da própria arena. O item pode ser alterado em `settings.exit-item` ou desativado com `enabled: false`.

## Integração com NPCs e menus

O comando que deve ser executado pelo jogador é:

```text
/esconde entrar principal
```

Para deixar o jogador entrar na primeira arena habilitada, também pode usar `/esconde entrar` sem o nome da arena. O jogador precisa ter a permissão `esconde.join`, que já é pública por padrão.

### FancyMenu

O FancyMenu é um mod de menus no cliente. Em um botão, adicione uma Action Script com a ação **Send Chat Message/Command** (`sendmessage`) e use este valor:

```text
/esconde entrar principal
```

O FancyMenu enviará o comando como o jogador. Não use `/esconde iniciar`, pois esse comando é administrativo e serve para forçar o início da partida.

### NPC com FancyNpcs

O FancyMenu não cria NPCs. Se o NPC do seu lobby for do plugin FancyNpcs, crie a ação de clique direito executando o comando como jogador:

```text
/npc action Esconde RIGHT_CLICK add player_command esconde entrar principal
```

Troque `Esconde` pelo nome real do NPC. A documentação do FancyNpcs usa a ação `player_command` para executar um comando no jogador que clicou.

Se preferir executar sem depender da permissão do jogador, não use `player_command_as_op` neste caso; dê ao grupo padrão a permissão `esconde.join`:

```text
/lp group default permission set esconde.join true
```

### DeluxeHub

No DeluxeHub, o comando pode ser colocado nas ações de um item de entrada ou em uma ação de menu. O formato oficial para executar como jogador é `[COMMAND]`:

```yaml
actions:
  - "[COMMAND] esconde entrar principal"
```

Para um item no `plugins/DeluxeHub/config.yml`, um exemplo é:

```yaml
custom_join_items:
  enabled: true
  items:
    esconde:
      material: NETHER_STAR
      amount: 1
      slot: 4
      display_name: "&aEsconde-Esconde"
      lore:
        - "&7Clique para entrar na partida"
      actions:
        - "[COMMAND] esconde entrar principal"
```

Se você quiser abrir um menu próprio do DeluxeHub, use a ação `[MENU]`; dentro desse menu, o botão que entra na partida deve usar `[COMMAND] esconde entrar principal`. O DeluxeHub também possui `[CONSOLE]`, mas não use `[CONSOLE] esconde entrar`, porque o comando precisa ser executado pelo jogador.

Essas integrações apenas colocam o jogador na fila. A partida começa automaticamente quando a arena atinge `min-players` e termina a contagem configurada.

## LuckPerms

O plugin já declara as permissões no `plugin.yml`. Para liberar participação para todos e administração para um grupo `staff`:

```text
/lp group default permission set esconde.player true
/lp group default permission set esconde.join true
/lp group staff permission set esconde.admin true
```

`esconde.admin` herda automaticamente `esconde.admin.maps`, `esconde.admin.start` e `esconde.admin.stop`. Se preferir separar as permissões administrativas:

```text
/lp group staff permission set esconde.admin.maps true
/lp group staff permission set esconde.admin.start true
/lp group staff permission set esconde.admin.stop true
```

Para remover uma permissão:

```text
/lp group default permission unset esconde.join
```

## Solução de problemas

- **Arena não aparece como pronta:** configure os quatro pontos obrigatórios: `lobby`, `hider`, `hunter` e `spectator`.
- **Translocação não funciona (quando você a habilitou):** configure `pos1` e `pos2`, habilite `mechanics.translocation` e verifique se a região está no mesmo mundo dos spawns.
- **Jogador não consegue entrar:** confirme se ele não está em outra arena e se a partida ainda está em `WAITING`. Ao usar `/esconde entrar mario`, o plugin informa quais pontos faltam; configure `lobby`, `hider`, `hunter` e `spectator` e confira `pronta: true`.
- **O plugin não carrega:** Paper 26.2 requer Java 25 ou superior; confira com `java -version`.
- **Configuração antiga:** a primeira inicialização migra a arena antiga para `arenas.principal` automaticamente.

## Limitações conhecidas

A translocação usa uma posição aleatória dentro do retângulo definido por `pos1` e `pos2`; ela não faz análise avançada de blocos para garantir que todo destino tenha dois blocos livres. Para mapas complexos, configure uma região ampla e segura.

O item `maps` usa `FILLED_MAP` e executa `[MENU] mapasEsc`. A ação `[MENU] nome` é convertida pelo plugin em `menu nome` executado pelo jogador; ajuste o comando se o seu plugin de menus usar outra sintaxe. A lã não é mais entregue ao jogador após a partida, evitando que um comando de entrada seja executado enquanto ele ainda está associado a uma arena.

A visibilidade dos nicknames é controlada pelo scoreboard interno do plugin, com duas equipes (`esconde_hunters` e `esconde_hiders`) que também definem o **prefixo e a cor de cada time no TAB** (`[PEGADOR]` em vermelho e `[ESCONDEDOR]` em verde). O modo usado em cada arena é o `mechanics.nametag-visibility` descrito acima. O antigo time global `ocultar` não é mais necessário; ao sair da arena, o jogador é devolvido ao scoreboard anterior.


## Integridade de sessões e espectadores (1.3.3+)

A entrada normal é validada pelo `GameManager`, que mantém um índice único por UUID e uma reserva curta durante a operação. O jogador é associado à arena somente depois que o snapshot do estado foi salvo e o teleporte para o lobby foi confirmado. Se alguma etapa falhar, a reserva é liberada e o snapshot é restaurado. A seleção automática prioriza arenas prontas que já tenham jogadores aguardando e escolhe a mais ocupada entre as opções válidas.

Quando `/esconde entrar <arena>` é executado durante uma partida, a entrada é feita como espectador, desde que `spectator-settings.allow-join-during-game` esteja habilitado, a arena permita espectadores e o limite não tenha sido atingido. Espectadores ficam em uma coleção separada, não contam em `max-players`, não recebem função de escondedor/procurador, entram no modo `SPECTATOR` e são restaurados ao sair:

```yaml
spectator-settings:
  enabled: true
  allow-join-during-game: true
  allow-join-during-final-round: true
  allow-join-when-arena-full: true
  max-spectators-per-arena: 20
```

É possível limitar uma arena individualmente com:

```yaml
arenas:
  escola:
    spectators:
      allow-join: true
      max: 10
```

A saída `/esconde sair` usa o mesmo fluxo para participantes e espectadores. `PlayerQuitEvent`, `PlayerKickEvent` e a desativação do plugin removem a associação global; o desligamento cancela os timers, remove BossBars e restaura jogadores que ainda estão online. O `/esconde reload` é aplicado mesmo quando há jogadores apenas aguardando: a definição de cada arena é atualizada sem expulsá-los. Ele só é recusado quando há uma partida em andamento, para evitar perda de snapshots.

## Auditoria e limitações conhecidas

A auditoria confirmou que o projeto já possui arenas independentes, persistência no `config.yml`, migração do schema legado, itens identificados por `PersistentDataContainer` e atualização por arena. Foram corrigidos o risco de associação após a mutação da arena, a seleção que concentrava jogadores na arena mais cheia, a ausência de tratamento para kick/desligamento e a possibilidade de reload apagar o índice de sessões.

A entrada de espectadores agora entrega os itens `spectator-next` (bússola, entra na próxima arena sorteada) e `spectator-lobby` (cama, sai e volta ao lobby), ambos configuráveis em `items.yml`. A partir da 1.4.5 o espectador entra no modo `SPECTATOR` real, o que garante atravessar blocos, voar livremente e acompanhar jogadores pelo clique. Como o modo `SPECTATOR` ignora cliques de itens em alguns clientes (e o Bedrock/Geyser tem suporte limitado ao "seguir" jogador), o caminho **confiável** de controle do espectador é por comando: `/esconde sair` e `/esconde entrar <arena>`. Ainda não existe a GUI própria de seleção de jogadores nem scoreboard separado de espectador. Também não há persistência em disco de snapshots durante uma queda abrupta do servidor; após uma queda, o estado de um jogador desconectado não pode ser recuperado pelo plugin.

## Release 1.4.14

O release compilado está em `release/Esconde-Esconde-1.4.14-paper-26.2-release.jar`.

### Respawn e estatísticas por função

- O procurador morto durante o PvP reaparece no `hunter-spawn` configurado, com teleporte de segurança após o respawn vanilla.
- Adicionada regeneração temporária configurável para o procurador após o respawn.
- O livro agora exibe vitórias e derrotas separadas como procurador e como escondedor.
- Os resultados são registrados por rodada usando a função exercida no início da rodada.

## Release 1.4.12

O release compilado está em `release/Esconde-Esconde-1.4.12-paper-26.2-release.jar`.

### Livro de estatísticas

- Adicionado `/esconde estatisticas`, com aliases `/esconde estatística`, `/esconde estatísticas` e `/esconde stats`.
- O livro mostra arena, estado, rodada, tempo restante, jogadores, espectadores, procuradores, escondedores, função do jogador, pontos e vitórias.
- Adicionado o item configurável `stats-book` em `items.yml`, entregue somente durante a permanência em uma arena e restaurado após a preparação da rodada.
- Fora de uma arena, o comando informa que o jogador precisa entrar em uma arena.

## Release 1.4.11

O release compilado está em `release/Esconde-Esconde-1.4.11-paper-26.2-release.jar`.

SHA-256 do arquivo:

```text
fc430398fdd56fef8dd7dbe0029c77544e0f5eb21e99a78386b3aa84db12e38c
```


### Correção da 1.4.11

- **Nick e prefixo restaurados:** removido o hook direto por reflexão da API do TAB, que podia conflitar com o processamento normal dos placeholders. A integração volta a usar o mesmo caminho da 1.4.9, que estava funcionando.
- **Compatibilidade preservada:** o TAB continua usando `%esconde_tagprefix%` e `%esconde_hide_nametag%` através do PlaceholderAPI.

## Release 1.4.9

O release compilado está em `release/Esconde-Esconde-1.4.9-paper-26.2-release.jar`.

### Novidades da 1.4.9

- **Pontuação por jogador:** quem vence a rodada ganha pontos (e uma vitória), persistidos por UUID em `points.yml`. Configurável em `points.per-round-win` e `points.per-game-win`.
- **Placeholders para holograms (FancyHolograms):** `%esconde_points%`, `%esconde_points_<jogador>%`, `%esconde_wins%`, `%esconde_wins_<jogador>%` e o ranking `%esconde_top_<n>_name%`/`%esconde_top_<n>_points%`. Veja [Pontuação por jogador](#pontuação-por-jogador-holograms-e-ranking).
- **Integração com o TAB:** o plugin passa a expor `%esconde_tagprefix%` (`[PEGADOR]`/`[ESCONDEDOR]`) e `%esconde_hide_nametag%`, para o TAB cuidar dos prefixos e de esconder o nick sem brigar pelo scoreboard. Modelos em [`tab/config.yml`](tab/config.yml) e [`tab/groups.yml`](tab/groups.yml).
- **Migração automática:** o `config.yml` ganha a seção `points` ao atualizar (config-version 6).

## Release 1.4.8

O release compilado está em `release/Esconde-Esconde-1.4.8-paper-26.2-release.jar`.

### Novidades da 1.4.8

- **PvP real de volta:** durante a caçada o dano entre times opostos (procurador x escondedor) é liberado de verdade e o escondedor só é capturado quando a **vida chega a zero**. A mecânica de "golpes" (`hider-hits`) e `mechanics.catch-by-damage` foram removidas.
- **Procurador abatido continua procurador:** se um procurador morrer em combate, ele reaparece no `hunter-spawn` mantendo a função, em vez de trocar de time.
- **Fogo amigo e dano inválido seguem bloqueados:** dano durante a preparação ou entre jogadores do mesmo time continua cancelado.
- **Quedas não derrubam mais a partida:** quem sai ou cai é removido e o jogo continua com **dois ou mais** jogadores, reavaliando a vitória na hora (sem escondedores → procuradores vencem; sem procuradores → escondedores vencem). A partida só encerra com menos de dois jogadores.
- **Comando de times:** `/esconde time listar [arena]` mostra os times e `/esconde time definir <jogador> <escondedor|procurador> [arena]` força a função durante a partida (reposiciona e reequipa o jogador).

## Release 1.4.7

O release compilado está em `release/Esconde-Esconde-1.4.7-paper-26.2-release.jar`.

### Novidades da 1.4.7

- **Compatibilidade com TAB e RealScoreboard:** novas chaves `compatibility.use-plugin-sidebar` e `compatibility.use-plugin-teams` permitem ceder a sidebar (para o RealScoreboard/TAB) e as equipes/nametags (para o TAB), evitando que dois plugins disputem o mesmo scoreboard. Veja o guia em [Compatibilidade com TAB e RealScoreboard](#compatibilidade-com-tab-e-realscoreboard).
- **Scoreboard só quando o plugin é dono de algo:** com as duas chaves em `false`, o plugin deixa de criar o scoreboard e de chamar `setScoreboard`, mantendo apenas BossBar e ActionBar — zero conflito com outros plugins.
- **Ceder não quebra a partida:** mesmo sem sidebar/equipes próprias, a lógica de captura, golpes, bossbar e actionbar continua idêntica.

## Release 1.4.6

O release compilado está em `release/Esconde-Esconde-1.4.6-paper-26.2-release.jar`.

### Correções da 1.4.6

- **Combate entre os times:** durante a caçada só o procurador pode acertar o escondedor, e o golpe agora alimenta a mecânica de golpes do plugin (vida visual) em vez do dano vanilla, que derrubava o escondedor com um único toque. Antes, qualquer jogador podia ferir qualquer outro (fogo amigo) e a mecânica de golpes nunca era aplicada.
- **Foguete duplicado:** usar o item de fogos não dispara mais o foguete vanilla em paralelo, o que consumia dois fogos e criava dois efeitos.
- **"Próximo mapa" do espectador:** quando todas as arenas estão em partida, o item passa a levar o espectador para a próxima arena que aceita espectador, em vez de falhar com "nenhuma arena disponível".
- **Slots de item:** a chave `slot` ausente (ou `-1`) agora respeita o encaixe automático no inventário, em vez de forçar o item no primeiro slot.
- **Clique dos itens:** o `interact` passa a respeitar a chave `click` do `items.yml` (`ANY`/`RIGHT`/`LEFT`), ignora a mão secundária e evita disparos duplicados.
- **Limpeza:** removidos o time global legado de nametag no scoreboard principal, o método não usado de locator bar por arena e duas chaves de espectador sem efeito no `config.yml`.

## Release 1.4.5

O release compilado está em `release/Esconde-Esconde-1.4.5-paper-26.2-release.jar`.

### Correções da 1.4.5

- **Espectador preso invisível após sair:** ao sair da partida (comando, item ou queda), o plugin agora desfaz *todo* o estado de espectador — `invisible`, `collidable`, `flying`, `allowFlight`, `glowing`, cegueira e scoreboard — antes de devolver o jogador. Antes, o estado de invisibilidade/voo podia sobrar e o jogador continuava invisível fora da arena.
- **Espectador atravessa blocos e acompanha jogadores:** o espectador passa a usar o modo `SPECTATOR` real, então atravessa blocos, voa livremente e acompanha um jogador ao clicar nele. Antes era usado `ADVENTURE` + invisibilidade, que não atravessa blocos nem permite seguir jogadores.
- **Saída garantida como espectador:** `GameManager.leave` passou a localizar a arena pela própria coleção de jogadores/espectadores quando o índice de sessão já foi removido (por exemplo, numa queda do servidor), evitando que o jogador fique preso no estado de espectador.

## Release 1.4.4

O release compilado está em `release/Esconde-Esconde-1.4.4-paper-26.2-release.jar`.

### Correções e novidades da 1.4.4

- **Entrada durante a contagem inicial:** o terceiro jogador (e os seguintes) agora entra normalmente enquanto ainda há vaga, mesmo que a arena esteja em `STARTING`. Antes, a arena era tratada como "em partida" durante a contagem, o jogador era enviado para o modo espectador e recusado com a mensagem de arena cheia, sem conseguir nem assistir.
- **Espectador durante a contagem:** com o ajuste acima, também é possível entrar como espectador pelo comando explícito `/esconde entrar <arena>` quando a arena já está em contagem e lotada.
- **Timer de glow do escondedor:** a barra de ação do escondedor passa a mostrar quanto tempo falta (`Glow em XXs`) até ele ficar visível por não usar fogos de artifício. O contador reinicia quando ele usa um fogo.

## Release 1.4.3

O release compilado está em `release/Esconde-Esconde-1.4.3-paper-26.2-release.jar`.

### Correções e novidades da 1.4.3

- **Nick controlado por arena:** cada arena agora usa `mechanics.nametag-visibility` (`always`, `hideforotherteams` ou `never`). Assim é possível deixar o nick visível em mapas grandes e escondê-lo do procurador em mapas pequenos, sem depender de time global.
- **Esconder do procurador:** com `hideforotherteams`, o nick do escondedor some para o procurador enquanto o procurador permanece visível.
- **Equipes no TAB corrigidas:** o scoreboard e as equipes (`esconde_hunters` / `esconde_hiders`) passam a ser criados **uma única vez** por partida, em vez de recriados a cada tick. Com isso os times aparecem no TAB com o prefixo e as cores corretas (`[PEGADOR]` vermelho, `[ESCONDEDOR]` verde), e as entradas dos jogadores são sincronizadas conforme os papéis mudam.

## Release 1.4.2

O release compilado está em `release/Esconde-Esconde-1.4.2-paper-26.2-release.jar`.

### Correções e novidades da 1.4.2

- **BossBar corrigida:** ao sair (`/esconde sair`, item de saída) ou cair do servidor, o jogador é removido da BossBar imediatamente, então a barra não fica mais parada na tela. O `cleanup()` também limpa todas as BossBars ao encerrar a partida.
- **`/esconde entrar` sem nome nunca vira espectador:** a seleção automática considera apenas arenas que aceitam entrada como jogador. Se todas estiverem em partida, o jogador recebe uma mensagem orientando a usar `/esconde entrar <arena>` para assistir. O modo espectador só é ativado quando a arena é escolhida explicitamente **e** está rodando.
- **Queda do jogador tratada como saída:** `PlayerQuitEvent`/`PlayerKickEvent` agora usam a mesma lógica de saída (`handleDeparture`). Se o número de jogadores cair abaixo de `min-players` durante uma partida, ela é encerrada e os que ficaram são restaurados; antes, sair durante a fase de esconderijo podia deixar a partida travada.

## Release 1.4.1

O release compilado está em `release/Esconde-Esconde-1.4.1-paper-26.2-release.jar`. O SHA-256 do arquivo é:

```text
2fee5620044364274e0266e0f3da602d3511ef328b8f3e9adc6004d5fce99c4f
```

### Novidades da 1.4.1

- Corrigido o `/esconde reload`: as arenas do `config.yml` e os itens do `items.yml` agora são relidos de fato. O `ArenaManager` deixou de cachear o `FileConfiguration` e passa a ler a configuração atual a cada operação.
- O reload passa a valer mesmo com jogadores na sala de espera: a definição da arena é atualizada sem removê-los. Continua bloqueado apenas durante uma partida em andamento.
- O tempo de espera para a partida iniciar (`auto-start.countdown-seconds`) agora aparece no `config.yml` de cada arena, com padrão de 20 segundos, e é reiniciado sempre que um jogador entra.
- Novo comando `/esconde versao` (aliases `version`, `ver`, `versão`) que exibe a versão do plugin, o autor, a API e o link do GitHub.

## Release 1.4.0

O release compilado está em `release/Esconde-Esconde-1.4.0-paper-26.2-release.jar`. O SHA-256 do arquivo é:

```text
322b27c4b2fa2aac1db11aea4e1250e3c9a1fd826908e1fad474c3a3030c1d35
```

### Novidades da 1.4.0

- Timer de fogos de artifício por arena (`firework-interval-seconds`, padrão 90s). Se o escondedor não usar fogos no intervalo, ele recebe `glowing` e fica visível até usar um fogo.
- Modo de visibilidade do nametag por arena (`mechanics.nametag-visibility`): `never`, `hideForOtherTeams` ou `always`.
- Itens de espectador `spectator-next` e `spectator-lobby`.
- Placeholder `%esconde_players_<arena>%` (e `%esconde_players_all%`) via PlaceholderAPI.
- Comando `/esconde arena clear <arena> [ponto|all]` para remover pontos configurados da arena.

## Verificação desta revisão

`git diff --check` foi executado sem erros. O projeto foi compilado com sucesso usando Maven 3.9.11, JDK 25.0.5.1 e Paper API 26.2:

```text
mvn -DskipTests package
```

O build foi executado com `-DskipTests`, pois o repositório original não possui testes automatizados. Os cenários de concorrência e ciclo de vida ainda precisam ser validados em um servidor Paper de teste com jogadores simulados ou um harness Bukkit/Paper.

## Troca de mapa pelo DeluxeHub

O comando `/esconde entrar <arena>` agora permite trocar diretamente de arena. Se o jogador já estiver em outro mapa, a sessão atual é encerrada de forma segura, o estado original é restaurado e o jogador é encaminhado para a arena solicitada. Se a arena solicitada já estiver em andamento, ele entra como espectador conforme as configurações e os limites definidos.

Para arenas que ficam no mesmo servidor Paper, use somente a ação local do DeluxeHub. Não coloque `[PROXY] esconde-esconde` depois do comando, pois essa ação tenta trocar o servidor do proxy e pode interromper o fluxo antes que a arena local seja processada:

```yaml
actions:
  - '[CLOSE]'
  - '[COMMAND] esconde entrar mario'
  - '[MESSAGE] &aEntrando no mapa Mario...'
```

Use `[PROXY]` apenas quando `mario`, `dory` e os demais destinos forem servidores separados no BungeeCord ou Velocity. Nesse caso, o plugin Esconde-Esconde precisa estar instalado e configurado no servidor de destino; o comando local não pode entrar em uma arena que existe em outro servidor.


## Roleta de funções e seleção de arenas

Antes de cada rodada, os jogadores veem uma roleta visual em uma tela de inventário. A lã verde representa `ESCONDEDOR` e a lã vermelha representa `PEGADOR`; a lã central alterna durante alguns instantes antes de revelar a função sorteada. A interface é bloqueada durante o sorteio e fecha automaticamente antes do jogador ser teleportado para o spawn da sua função.

O comando `/esconde entrar` agora prioriza arenas habilitadas, prontas e que já tenham jogadores aguardando. Entre essas arenas, escolhe a que tem mais jogadores, mantendo as configurações existentes de mínimo, máximo, auto-start, pontos e regras da arena. Se não houver nenhuma arena aguardando com jogadores, ele usa uma arena vazia válida; se só houver partidas em andamento, segue as regras de entrada como espectador.

## Fogos de artifício infinitos

O item `hider-firework` agora funciona como um item reutilizável. O plugin cancela o consumo vanilla e dispara o efeito manualmente, portanto o escondedor pode usar o mesmo foguete repetidamente enquanto a mecânica de fogos estiver habilitada na arena.

```yaml
hider-firework:
  enabled: true
  material: FIREWORK_ROCKET
  amount: 1
  slot: 2
```

O uso ainda reinicia o contador configurado em `firework-interval-seconds` e remove o efeito `GLOWING` quando aplicável.
