# Plano da próxima atualização (v0.2)

Duas frentes:

- **A.** Deixar o jogo realmente bom no celular.
- **B.** Implementar o que ficou de fora da leva de dezembro.

Cada etapa vira um PR próprio, com testes, e é integrada antes de começar a seguinte (mesmo fluxo das fases anteriores).

## A. Celular primeiro

### Diagnóstico (teste em tela de 390×844)

- **O painel de ordens ocupa ~40% da tela.** Com mais ações (pioneiro, rota, fortificar, vender a rivais) ele cresce e esconde o mapa. O selo de fim de turno muda de lugar conforme o número de botões.
- **Os atalhos de teclado não ajudam no celular,** e várias ações só são rápidas no teclado (próxima unidade, aguardar, ferramentas).
- **Mover exige tocar no tile exato.** Não há prévia do caminho nem confirmação antes de uma viagem longa; um toque errado manda a unidade embora.
- **Telas longas** (colônia, Europa, editor de rota) dependem de muita rolagem, e os botões pequenos (bens de 14 px no editor de rota) ficam abaixo do tamanho mínimo de toque (44 px).
- **O bilhete do piloto cobre o topo do mapa** até ser dispensado.
- **Não há gestos:** pressionar e segurar, arrastar a unidade até o destino e voltar com o gesto do sistema não existem.

### Etapas

1. **Painel compacto e menu de ações** (PR A1) ✅
   - Painel recolhido por padrão: nome, movimento e as 2–3 ações mais prováveis, mais o botão "⋯ Mais".
   - "Mais" abre uma folha de ações vinda de baixo (bottom sheet), com ícones grandes, agrupada em Mover / Trabalhar / Comerciar / Militar.
   - Selo de fim de turno fixo no canto inferior direito, sempre no mesmo lugar, com o contador de unidades paradas.
   - Critério: o mapa ocupa pelo menos 70% da altura com uma unidade selecionada.
2. **Mover com segurança** (PR A2) ✅
   - O primeiro toque no destino mostra o caminho pontilhado e quantos turnos leva; o segundo toque confirma.
   - Arrastar a partir da unidade até o destino também move.
   - Botão "Desfazer movimento", válido para o último passo e só se nada foi revelado ou atacado.
3. **Toque longo e informações** (PR A3) ✅
   - Segurar sobre um tile mostra um cartão com terreno, produção, dono, unidades e aldeia.
   - Segurar sobre uma unidade abre a folha de ações dela.
4. **Telas em abas no celular** (PR A4) ✅
   - Colônia: abas Terras / Oficinas / Armazém / Obras.
   - Europa: abas Mercado / Docas / Navios.
   - Editor de rota: um passo por parada e botões de bem de 44 px.
5. **Polimento de toque** (PR A5) ✅
   - Todos os alvos com pelo menos 44 px.
   - Bilhete do piloto recolhível num ícone.
   - Vibração leve (onde o aparelho permitir) ao confirmar ações.
   - Modo retrato e paisagem.
   - Teste em iPhone SE (tela pequena) e tablet.

## B. Recursos que ficaram de fora

| # | Recurso | O que entra | Depende de |
| --- | --- | --- | --- |
| B1 ✅ | **Nomes de navio por campanha** | Knörr em Vinland, navios da época na Oceania (brigue, escuna); texto e sprite próprios | — |
| B2 ✅ | **Combate naval** | Navios atacam navios inimigos em guerra; o vencedor danifica ou afunda e captura a carga; navio danificado volta ao porto para reparo | — |
| B3 ✅ | **Corsários** | Navio sem bandeira (comprado na Europa) que ataca o comércio rival sem declarar guerra; se for descoberto, a tensão sobe | B2 |
| B4 ✅ | **Tratados de fronteira** | Acordo com um rival: zona proibida para fundar colônias (raio em torno das colônias de cada um); quebrar o tratado vira motivo de guerra | — |
| B5 ✅ | **Troca e venda de colônias** | Propor a um rival trocar ou vender uma colônia (com as unidades que estão nela); a IA avalia pelo tamanho e pela distância | B4 |
| B6 ✅ | **Alianças com povos nativos** | Aliança com uma aldeia amiga: guerreiros nativos ajudam na defesa e atacam o rival em guerra comigo; a aldeia pede presentes periódicos | — |
| B7 ✅ | **Equilíbrio do fim de jogo** (ver `docs/EQUILIBRIO.md`) | Ajuste da força do Rei, do custo dos personagens e do ano final, a partir das partidas de teste do Lucio e de simulações IA contra IA | testes do Lucio |
| B8 | **Campanha da África** | Somente depois de decidir o tom do tema da escravidão; proposta no GDD | decisão do Lucio |

## Ordem sugerida

1. **A1 → A2 → A3.** O celular é a plataforma principal e hoje é o maior atrito.
2. **B1 e B2.** São rápidos e destravam os corsários.
3. **B3, B4, B5 e B6.** Diplomacia e guerra mais ricas.
4. **A4 e A5.** O polimento das telas, já com todos os recursos novos no lugar.
5. **B7.** Com dados de partidas reais.
6. **B8.** Quando o tema estiver decidido.

## Como o Lucio ajuda nos testes

- Jogar no celular e anotar os momentos de "toquei e não aconteceu o que eu queria". São esses os pontos que guiam A2 e A3.
- Ao fim de cada partida, informar: o ano, quantas colônias, se declarou independência e como terminou. Isso alimenta o B7.
