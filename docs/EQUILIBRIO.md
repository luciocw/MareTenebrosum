# Equilíbrio do fim de jogo (B7)

Ajustes feitos a partir de simulações **IA contra IA**: o jogador também é jogado pela IA, com duas ajudas que um jogador de verdade faria sozinho:

- um colono no paço (sinos) a cada 3 colonos da colônia;
- ao declarar a independência, paliçada e 1 soldado fortificado em cada colônia.

A IA declara a independência ao chegar a 50% de rebeldes. Ela joga pior que uma pessoa, então os números abaixo são um piso: quem joga com atenção chega antes e defende melhor.

## Como rodar

```sh
npm run simulate --workspace @mare/engine -- 8 all 50 1
#                                            │  │   │  └ soldados por colônia ao declarar
#                                            │  │   └ % de rebeldes para declarar
#                                            │  └ campanha (americas, vinland, oceania ou all)
#                                            └ partidas por campanha
```

Com `SIM_TABLE=1` o script mostra a tabela partida a partida.

## O que as simulações mostraram (antes)

| Campanha | Turnos | Chegaram a 50% de rebeldes | Colônias das rivais |
| --- | --- | --- | --- |
| Américas | 309 | 2 de 4 | até 91 |
| Vinland | 251 | 1 de 4 | até 85 |
| Oceania | 131 | 0 de 4 | até 27 |

- A rebeldia subia devagar demais: em metade das partidas a independência nem chegava a ser possível.
- A Oceania (1770–1900, um turno por ano) era curta demais: 4 a 7 colônias e 1 ou 2 personagens no fim.
- As rivais se espalhavam sem limite e tomavam o mapa.

## O que mudou

| Ajuste | Antes | Depois |
| --- | --- | --- |
| Sinos por rebelde (`BELLS_PER_REBEL`) | 200 | 150 |
| Turnos por ano na Oceania | 1 | 2 (duas estações por ano: 260 turnos) |
| Colônias por rival (`AI_MAX_COLONIES`) | sem limite | 10; depois disso os colonos reforçam as que existem |
| Soldados da IA fortificados | saíam para atacar | ficam de guarda |
| Força do Rei (`royalForceSize`) | 6 + 2 por colônia + 1 a cada 15 anos | 8 + 2 por colônia + 1 a cada 12 anos |

## Resultado (8 partidas por campanha)

| Campanha | Chegaram a 50% | Ano mediano dos 50% | Personagens (média) | Guerras: vitórias / derrotas / sem desfecho |
| --- | --- | --- | --- | --- |
| Américas | 6 de 8 | 1719 | 7 | 2 / 2 / 2 |
| Vinland | 7 de 8 | 1199 | 5 | 3 / 1 / 3 |
| Oceania | 6 de 8 | 1881 | 5 | 3 / 0 / 3 |

"Sem desfecho" é a guerra que chega ao ano final sem vencedor: a partida termina por tempo e vale a pontuação.

## Batalhas de colônia (T6)

Com as batalhas táticas, o Rei passou a vencer quase sempre: os regulares atiravam de longe e quase não perdiam ninguém. Nas Américas, com 1 soldado por colônia, o resultado foi 0 vitórias, 6 derrotas e 1 sem desfecho.

| Ajuste | Antes | Depois |
| --- | --- | --- |
| Defesa de corpo a corpo (milícia, guerreiros) | ficava parada no posto | avança contra atacantes a até 3 casas e sai pelo próprio portão |
| Colonos depois da declaração | de reserva | com 50% ou mais de rebeldia, lutam desde o início (levante) |
| Dano que passa pela paliçada | 50% | 35%; o canhão ignora a paliçada |
| Bônus de dano dos regulares do Rei | +25% | nenhum, porque o regular já é tropa melhor |
| Defesa automática | sem habilidades | dá a salva quando metade dos atiradores tem alvo e chama a milícia quando está em desvantagem |

Batalhas isoladas (`npm run battles -w @mare/engine`, 100 seeds):

| Cenário | O ataque vence |
| --- | --- |
| 3 contra 2 sem paliçada | 50% |
| 6 contra 2 com paliçada | 53% |
| 3 soldados + 1 canhão contra 2 com paliçada | 27% |
| 3 soldados + 2 canhões contra 2 com paliçada | 96% |
| Rei: 6 regulares contra 3 | 6% |

Guerra de independência (8 partidas):

| Campanha | Soldados por colônia | Vitórias / derrotas / sem desfecho |
| --- | --- | --- |
| Américas | 1 | 0 / 4 / 3 |
| Américas | 2 | 2 / 2 / 3 |
| Vinland | 1 | 0 / 4 / 1 |
| Oceania | 1 | 0 / 2 / 1 |

Com batalhas, o número de soldados pesa mais: quem prepara 2 ou mais por colônia tem uma guerra equilibrada. Para tomar uma colônia com paliçada, é preciso trazer artilharia. A Oceania chegando pouco a 50% de rebeldes já acontecia antes das batalhas.

## Próximo passo

Comparar com as partidas reais do Lucio (ano, colônias, se declarou e como terminou) e, se a independência ainda sair tarde para quem joga de verdade, baixar de novo os sinos por rebelde ou o custo dos personagens (`fatherCost`).

## Fome (dez/2026)

Pergunta: as colônias novas morrem de fome cedo demais? Vale dar um turno de folga antes da primeira morte?

```sh
npm run famine --workspace @mare/engine -- 4 150 all             # IA contra IA
npm run famine --workspace @mare/engine -- 4 150 all descuidado  # jogador que põe metade dos colonos nas oficinas
```

| Campanha | Perfil | Colônias | Com fome | Mortes | Mortes em colônias jovens (até 20 turnos) | Turnos de aviso antes de cada morte |
| --- | --- | --- | --- | --- | --- | --- |
| Américas | IA | 84 | 0 | 0 | 0 | — |
| Vinland | IA | 87 | 1 | 1 | 0 | — |
| Oceania | IA | 82 | 0 | 0 | 0 | — |
| Américas | descuidado | 24 | 5 | 6 | 0 | 5, 5, 5, 5, 6, 5 |
| Vinland | descuidado | 19 | 4 | 5 | 0 | 5, 6, 5, 5, 5 |
| Oceania | descuidado | 17 | 6 | 6 | 0 | 4, 4, 5, 5, 4, 5 |

- Mesmo jogando mal, a fome é rara e chega tarde (a partir do turno 50).
- Toda morte veio depois de 4 a 6 turnos de aviso (cabeçalho da colônia, pendências do turno e confirmação ao encerrar o turno).
- Nenhuma colônia jovem perdeu colono.

**Decisão:** sem turno de folga. Os avisos já dão tempo de reagir; a folga só tiraria a consequência.
O único caso de aviso curto é encher uma colônia recém-fundada (armazém vazio) de colonos nas oficinas: aí a morte vem no fim do mesmo turno, e o aviso é a confirmação do "Fim do turno".

## Ritmo rápido (dez/2026)

Opção "Em que ritmo?" na partida nova. No rápido (`pace: "fast"`):

| Regra | Normal | Rápido |
| --- | --- | --- |
| Comida para nascer um colono | 200 | 120 (×0,6) |
| Martelos, sinos e cruzes | ×1 | ×1,5 |
| Viagem à Europa / tarefas de pioneiro | 2 turnos / 2–4 turnos | metade (mínimo 1) |
| Primeira carta de evento / intervalo / chance | turno 6 / 8 / 25% | turno 3 / 4 / 40% |
| Ouro inicial (todos, IA inclusive) | 1000 | 2000 |

IA contra IA, Américas, 4 partidas, colônias do jogador (média aproximada):

| Turno | Normal: colonos / rebeldes | Rápido: colonos / rebeldes |
| --- | --- | --- |
| 20 | 2 / 7% | 2 / 15% |
| 40 | 3 / 15% | 4 / 20% |
| 80 | 7–9 / 14% | 7–13 / 26% |

A primeira carta de evento chega no turno 4–6 (no normal, 8–20).

## Colonos parados das rivais (dez/2026)

**Problema:** depois de chegar ao teto de 10 colônias, cada rival continuava ganhando colonos (nascimentos e recrutas) sem ter onde pô-los. Eles se empilhavam numa colônia só — mais de 660 numa mesma casa — e a partida ficava lenta.

**Regra nova da IA:**

- No teto de colônias, o colono livre vai para a menor colônia que ainda tem trabalho (terra em volta primeiro, oficinas depois, se a comida aguentar).
- Cada colônia de rival cresce até 8 colonos (`AI_GROWN_COLONY_SIZE`). Antes do teto continua valendo 4, para a rival se espalhar.
- Sem vaga em nenhuma colônia, o colono vai embora e a rival para de recrutar.

Partida IA contra IA, Américas, ritmo rápido, semente 39595:

| | Antes | Depois |
| --- | --- | --- |
| Unidades no turno 200 | 1047 | 271 |
| Unidades no turno 300 | cerca de 1750 | 264 |
| Colonos de cada rival trabalhando / parados (turno 300) | 40 / 640 | 80 / 0–3 |
| Tempo para simular 300 turnos | cerca de 60 s | 7 s |

Outras sementes (Américas normal, Vinlândia e Oceania rápidas) ficam entre 236 e 278 unidades e rodam em 3 a 5 segundos.
As rivais passam a ter cerca de 80 colonos no fim do jogo, parecido com um jogador que joga bem (65 a 90 nas simulações).

## Petição da Oceania por ritmo (dez/2026)

A petição de governo próprio pedia 75% de rebeldia nos dois ritmos. Em 8 partidas simuladas no ritmo normal, só 1 chegou lá (pico típico entre 50% e 65%); no rápido, 6 de 8.

**Decisão:** 60% no ritmo normal, 75% no rápido. Continua acima dos 50% da declaração, então a petição segue sendo o caminho mais demorado.

## Aldeias novas com limite de 4 por povo (dez/2026)

Aldeias no início → no fim, média de 8 partidas no ritmo rápido: Américas 15,5 → 22,4; Vinlândia 15,5 → 16,5; Oceania 9,9 → 12,1.
