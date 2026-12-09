# Plano: batalhas em estilo tower defense

Proposta para trocar o combate instantâneo de colônias por uma batalha curta, em que o jogador posiciona as tropas e assiste (com uma ou duas intervenções) ao confronto. Vale para **defender** e também para **atacar**.

Só as mecânicas vêm de outros jogos. Nomes, textos, sprites e sons continuam originais.

## 1. O que outros jogos ensinam

| Jogo | O que faz | O que aproveitamos |
| --- | --- | --- |
| **Bad North** | Defesa de ilhas contra invasores nórdicos, com no máximo quatro tropas; quase tudo é posicionamento, e o resto são poucas habilidades. Nasceu no celular. | É a referência mais próxima: campo pequeno, poucas unidades, decisão no posicionamento, sessões curtas. |
| **Kingdom Rush** | Torres atiram sozinhas, e o quartel solta soldados que seguram o inimigo no corpo a corpo; o jogador muda o ponto de reunião deles. | Soldados como "quartel": seguram a passagem enquanto mosquetes atiram. Ponto de reunião arrastável. |
| **Plants vs. Zombies** | Raias simples, leitura imediata no toque, última linha de defesa. | Poucas entradas e caminhos claros; a paliçada como última linha. |
| **Into the Breach** | Campo 8×8, sem sorte nos ataques, e o inimigo anuncia o que vai fazer antes. | Antes de posicionar, o jogo mostra por onde cada onda vai entrar. Simulação sem surpresa escondida. |
| **Anomaly: Warzone Earth** | "Tower defense ao contrário": o jogador comanda o comboio que avança contra as torres. | O modo de **ataque**: você escolhe a entrada e a ordem das ondas; a IA defende. |
| **Clash of Clans** | No ataque, o jogador escolhe onde soltar as tropas, e elas agem sozinhas. | Ataque simples no celular: tocar no ponto de entrada e soltar as tropas. |
| **Total War** | A resolução automática é uma fórmula à parte, e os jogadores reclamam que ela não bate com a batalha jogada. | Nossa resolução automática roda **a mesma simulação**, com posicionamento automático. O resultado é coerente. |
| Simulação determinística (RTS e jogos em rede) | Passo de tempo fixo e números inteiros; para repetir uma partida basta guardar as ordens do jogador. | O motor já usa seed. A batalha vira uma simulação em passos fixos, testável e reproduzível. |

## 2. Decisões de design (propostas)

- **Estilo "posicionar e assistir", com duas habilidades.** Seguindo a proporção do Bad North, a maior parte da decisão está no posicionamento; durante a batalha há só duas habilidades com recarga.
- **Defesa e ataque usam o mesmo campo e a mesma simulação**, com os papéis trocados.
- **Quando abre a tela de batalha:** em ataques a colônias (defendendo ou atacando) com 3 ou mais unidades no total, e em toda a guerra contra o Rei. Escaramuças em campo aberto e ataques pequenos continuam instantâneos.
- **Resolver automaticamente** está sempre disponível e usa a mesma simulação com posicionamento automático. Quem posiciona bem faz melhor que o automático, mas o automático nunca é "roubado".
- **Ajuste no menu:** "Batalhas: sempre jogar / só as grandes / sempre automático".
- **Duração:** de 45 a 90 segundos em velocidade normal, com 2× e "pular para o fim".
- **Sem sangue:** quem perde recua ou cai, e não há gore. Segue o tom do GDD (temas sensíveis).

## 3. O campo de batalha

- **Grade em pé**, de 7 colunas por 11 linhas, pensada para o celular. Deitado, o painel lateral mostra as tropas.
- **Gerada do mapa de verdade.** As casas em volta da colônia viram blocos do campo:
  - a mata atrasa o inimigo e protege o defensor;
  - a colina dá alcance;
  - a água bloqueia;
  - a estrada acelera;
  - o campo arado é terreno aberto.
- **A colônia fica embaixo, no centro.** A paliçada (ou o forte) é um muro com portão e pontos de vida.
- **Entradas anunciadas:** o inimigo entra pelo lado de onde veio no mapa. Na preparação, setas mostram cada entrada e quantos vêm por ela.
- **Caminhos:** os inimigos seguem a rota mais curta até o centro e recalculam quando alguém bloqueia a passagem.

## 4. Unidades na batalha

Os números partem das forças que o jogo já usa, para a batalha conversar com o resto.

| Unidade | Papel na batalha |
| --- | --- |
| Soldado | Mosquete: alcance de 3 casas, tiro lento. Fortificado, aguenta mais; veterano, acerta mais. |
| Colono | Milícia fraca, só perto do centro (ou mais forte com o personagem da milícia). |
| Paliçada e forte | Muro com portão; os defensores atrás dele ganham proteção. |
| Guerreiros de aldeia aliada | Emboscada: aparecem na mata no meio da batalha. |
| Batedor | No ataque, é rápido e distrai; na defesa, revela a composição das ondas antes. |
| Regulares do Rei | Mais fortes e disciplinados (entram em formação). |
| Guerreiros nativos (atacando) | Rápidos, fracos e numerosos. |
| **Artilharia (unidade nova, opcional)** | Dano em área, lenta. Compra na metrópole ou construção no arsenal. |

## 5. Como joga

**Defesa**
1. No mapa aparece o alerta: "Espanha ataca Porto Seguro".
2. **Preparação:**
   - o campo mostra as entradas e as ondas;
   - você arrasta os defensores para os pontos livres;
   - os botões "Posição automática" e "Resolver automaticamente" estão sempre à mão.
3. **Batalha** de 45 a 90 segundos, com duas habilidades:
   - "Salva": todos os mosquetes atiram juntos, com recarga longa;
   - "Chamar milícia": os colonos lutam por 20 segundos e a colônia perde a produção do turno.
4. **Resultado de volta ao mapa:**
   - quem perdeu as armas vira colono;
   - se o inimigo chega ao centro com força, a colônia cai;
   - quem se destaca vira veterano.

**Ataque**
1. Você escolhe as unidades vizinhas que vão atacar a colônia.
2. **Preparação:**
   - você vê as defesas que seus batedores enxergam;
   - escolhe até 3 entradas e a ordem das ondas (tocando no ponto de entrada, como no Clash of Clans).
3. **Batalha** com duas habilidades:
   - "Carga": suas tropas correm por alguns segundos;
   - "Recuar": salva as unidades que restam e a batalha termina.
4. Se vencer, a colônia é tomada e há saque.

**IA contra IA:** a mesma simulação roda sem tela, num instante.

## 6. Como funciona por dentro

- **Motor** (`packages/engine/src/battle/`):
  - `setupBattle(state, atacantes, alvo)` monta o campo e as unidades;
  - `autoPlace(setup, lado)` faz o posicionamento automático;
  - `simulateBattle(setup, posições, ordens, seed)` devolve o resultado e os quadros para a tela;
  - `applyBattleResult(state, resultado)` leva tudo de volta ao mapa.
- **Passo fixo:** 10 passos por segundo, só números inteiros (o mesmo resultado em qualquer aparelho) e sorteio pela seed.
- **Ordens com hora marcada:** "Salva no passo 230" entra numa lista de ordens. A simulação é barata, então dá para rodar de novo do início com as ordens novas.
- **Tela** (`packages/client`, PixiJS): preparação com arrastar e soltar. A batalha é a reprodução dos quadros, com movimento suavizado entre eles.
- **Sem fugir pelo recarregar:** a batalha pendente fica salva no jogo. Fechar o app no meio e abrir de novo oferece "continuar" ou "resolver automaticamente", com o mesmo resultado garantido pela seed.
- **Desempenho:** até uns 60 combatentes a 10 passos por segundo é pouco trabalho, mesmo num celular antigo.

## 7. Etapas (um PR cada)

| # | Etapa | Entrega |
| --- | --- | --- |
| T1 | Simulação no motor | Batalha completa sem tela; a resolução automática substitui o combate atual de colônias; testes; simulações IA contra IA para manter o equilíbrio |
| T2 | Assistir | Tela que reproduz a batalha, com 2× e "pular para o fim" |
| T3 | Preparar a defesa | Entradas anunciadas, arrastar defensores, posição automática, batalha pendente salva |
| T4 | Atacar | Escolha de entradas e ordem das ondas; a IA posiciona a defesa dela |
| T5 | Habilidades e terreno | Salva, milícia, carga, recuo; mata, colina, estrada; emboscada dos aliados; artilharia (se aprovada) |
| T6 | Equilíbrio e guerra do Rei | Ajuste por simulação; a guerra de independência passa a usar batalhas; ajuste "Batalhas" no menu |

O tamanho total fica parecido com seis PRs da série B (combate naval, corsários e afins).

## 8. Riscos e como evitar

| Risco | Como evitar |
| --- | --- |
| Batalhas demais na guerra contra o Rei cansam | Só batalhas grandes abrem a tela; o resto se resolve sozinho, e o menu permite "sempre automático" |
| Resolução automática diferente da batalha jogada (o problema do Total War) | É a mesma simulação, com posicionamento automático |
| Tela pequena demais para ler a batalha | Campo pequeno, no máximo uns 12 por lado, entradas e intenções mostradas antes (lição do Into the Breach) |
| Resultados diferentes em aparelhos diferentes | Só números inteiros na simulação e sorteio pela seed |
| Muito desenho novo | Reaproveitar os sprites das unidades; acrescentar só fumaça de mosquete, flechas e muros |
| Tom em batalhas com povos nativos | Sem sangue; ataques do jogador a aldeias continuam instantâneos (sugestão), e as aldeias atacando colônias usam a batalha |

## 9. Decisões do Lucio (9/12/2026)

1. **Habilidades durante a batalha:** **sim**, "posicionar e assistir, com duas habilidades" (Salva e Chamar milícia na defesa; Carga e Recuar no ataque).
2. **Ataques do jogador a aldeias:** continuam **instantâneos**.
3. **Artilharia:** **entra** como unidade nova (etapa T5).
4. **Ajuste "Batalhas":** começa em **"só as grandes"**.

## 10. Como seguir com o Claude Code

Comece pela etapa T1. Leia antes `CLAUDE.md`, este arquivo e as seções de combate do `docs/GDD.md`. Mantenha o fluxo das versões anteriores: uma branch por etapa (`feat/t1-simulacao-de-batalha`, …), testes no motor, PR para `main`.

## 11. Andamento

### T1 — Simulação no motor (feito)

- Código em `packages/engine/src/battle/`: `setupBattle`, `autoPlace`, `simulateBattle`, `applyBattleResult` e `autoResolve`.
- **Quando vira batalha:** ataque a colônia com 3 ou mais unidades no total, contando os atacantes e quem está de pé na colônia (soldados, batedores e colonos sem trabalho). Os soldados vizinhos à colônia que ainda têm movimento entram junto no ataque. Ataques menores continuam com o sorteio instantâneo de antes.
- **Quem defende:** soldados (mosquete), batedores (a cavalo, corpo a corpo) e colonos de pé (milícia). Os colonos que trabalham ficam de reserva; se a colônia não tiver ninguém armado, até 4 deles defendem como milícia.
- **O que pesa:** fortificado aguenta 50% a mais; atrás da paliçada, o defensor leva metade do dano; na vila sem paliçada, 3/4. Rebeldia, aldeia aliada, nação guerreira e regulares do Rei entram como dano extra.
- **Resultado:** quem cai perde as armas (ou os cavalos) e vira colono; a milícia só recua. Quem derruba 2 inimigos sem cair vira **veterano** (+10% de acerto; save v28). Se o ataque vence, a colônia muda de dono.
- **Equilíbrio inicial** (`npm run battles -w @mare/engine`), em % de vitórias do ataque: 3 contra 2 em campo aberto, 75%; com paliçada, 25%; 6 contra 2 com paliçada, 100%. As batalhas duram de 30 a 70 segundos.

### T2 — Assistir (feito)

- Ao atacar uma colônia com uma batalha, abre a tela de batalha (`packages/client/src/ui/battle/`). Ela roda de novo a mesma simulação, com quadros, e desenha num canvas 2D com os sprites do mapa.
- O movimento é suavizado entre os quadros. Os tiros aparecem como riscos com fumaça, o corpo a corpo como um clarão, e quem cai fica deitado e apagado (sem sangue).
- Controles: pausar, 2× e "pular para o fim". No fim aparecem vitória ou derrota, quantos perderam as armas de cada lado e os veteranos novos.
- Usamos canvas 2D em vez de PixiJS: o campo é pequeno (7×11), e assim fica mais simples de manter.

### T3 — Preparar a defesa (feito)

- Quando a IA (ou o Rei, ou o outro jogador no modo de dois) ataca uma colônia de um jogador humano com uma batalha, ela fica **marcada** (`pendingBattles` no save, v29). Os atacantes gastam o turno e esperam.
- No começo da vez do defensor abre a **preparação**:
  - entradas anunciadas (quantos vêm por cada uma, e quantos chegam depois);
  - com um batedor na colônia, também a composição do inimigo;
  - arrastar os defensores (ou tocar num e depois numa casa), com as casas permitidas em destaque; a milícia só fica na vila;
  - botões "Posição automática", "Resolver automaticamente" e "Lutar!".
- Fechar o app no meio não muda nada: a batalha volta ao abrir. Se o jogador encerrar o turno sem resolver, ela se resolve sozinha com a defesa automática (a mesma seed, o mesmo resultado).

### T4 — Atacar (feito)

- Tocar numa colônia inimiga com um soldado, quando o ataque vira batalha, abre o **planejamento**:
  - escolher quais soldados vizinhos vão;
  - para cada um, a entrada (esquerda, centro ou direita) e a onda (1ª, 2ª ou 3ª, com 8 s entre elas);
  - com um batedor a até 2 casas da colônia, aparecem as posições da defesa; sem ele, a vila fica coberta.
- "Atacar!" usa o plano; "Resolver automaticamente" usa entradas automáticas e mostra direto o resultado; "Cancelar" não gasta o turno.
- A IA posiciona a defesa dela sozinha (`autoPlace`). Contra outro jogador humano (modo de dois), o plano fica guardado na batalha marcada e o defensor posiciona na vez dele.
- Motor: `assaultPreview` e `launchAssault` (`battle/assault.ts`), e `colonyAssault` em `combat.ts`, com o resultado no formato do ataque comum.

### T5a — Habilidades e terreno (feito)

- **Terreno do mapa** entra no campo:
  - mata e pântano deixam mais lento e dão cobertura a quem defende;
  - colina e montanha dão +1 de alcance;
  - estrada deixa mais rápido.
- **Ordens ao vivo**, com tempo de recarga visível no botão:
  - defesa: "Salva" (+15 de pontaria; recarga de 30 s) e "Chamar milícia" (uma vez, 20 s de reforço; a colônia perde a produção do turno);
  - ataque: "Carga" (5 s com o dobro da velocidade; recarga de 25 s) e "Recuar" (encerra a batalha como derrota, sem mais perdas).
  - A mesma validação (`abilityStatus` e `acceptedOrders`) serve à interface e à simulação.
- **Emboscada aliada**: com aldeia aliada por perto, 2 guerreiros entram pelo flanco depois de 20 s. Eles têm sprite próprio.
- **Batalha ao vivo sem trapaça**: a posição fica gravada na batalha marcada. Ao recarregar no meio, a tela oferece "Continuar" ou "Resolver automaticamente", e o resultado é o mesmo para as mesmas ordens.
- Save v30: `Colony.mustered`, `Combatant.delay`, e `defense` e `resolver` em `PendingBattle`.

### T5b — Artilharia (feito)

- Nova unidade **artilharia**:
  - move 1 casa;
  - é comprada na Europa por 1800;
  - ou é construída numa colônia com arsenal, por 192 martelos e 40 ferramentas.
- **Na batalha**: alcance 4, dano alto e estilhaços. É lenta e recarrega devagar. Entra tanto no ataque quanto na defesa.
- **Quando é derrubada, se perde**: não há colono para voltar.
- **Fora da batalha**: ataca com força 3 e defende com força 1. Canhão vencido é destruído, e a colônia não cai só por isso.

### T6 — Equilíbrio e guerra do Rei (feito)

- Ajustes por simulação, detalhados em `docs/EQUILIBRIO.md`:
  - investida da defesa de corpo a corpo;
  - levante dos colonos com 50% de rebeldia;
  - a paliçada deixa passar 35% do dano, e o canhão a ignora;
  - os regulares do Rei não têm mais bônus extra de dano.
- O computador comanda as ordens do lado que ninguém joga: a salva e a milícia da defesa. As ordens ficam gravadas, e a reprodução é idêntica.
- A guerra de independência usa as batalhas, através do ataque comum.
- Novo ajuste no menu: "Batalhas: sempre jogar / só as grandes / sempre automático". O padrão é "só as grandes", que são batalhas com 6 ou mais unidades em campo.
