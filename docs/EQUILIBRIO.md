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

## Próximo passo

Comparar com as partidas reais do Lucio (ano, colônias, se declarou e como terminou) e, se a independência ainda sair tarde para quem joga de verdade, baixar de novo os sinos por rebelde ou o custo dos personagens (`fatherCost`).
