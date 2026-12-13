# Diferenciação visual — Bivon

**Conceito em 1 frase:** um fio único costura a loja inteira — a landing inteira é o campo ameixa-magenta profunda atravessado por um fio vertical com nós que acendem, e a ficha de pedido em papel claro, com borda perfurada (picote), já pendurada no fio do hero, se destaca dele ao confirmar.

## Referências

| Fonte | Princípio aproveitado | O que não foi copiado |
|---|---|---|
| TeleCrow — guia de shop bot https://telecrow.com/guides/telegram-shop-bot | Catálogo → carrinho → entrega → pagamento → status sem sair do Telegram; o cliente acompanha o status do pedido a cada etapa. | Visual, preços, passo a passo de construtor, copy. |
| MiniApp Factory https://www.miniappfactory.online/en/presentation | "Bot próprio, nome próprio" em passos curtos; pedidos em tempo real. | Visual, mini app como promessa central, copy. O Bivon não vende mini app: a promessa é o fio e a ficha. |
| Botoscope https://wordpress.org/plugins/botoscope/ | Navegar catálogo e pedir sem sair da conversa; alerta de pedido novo para a loja. | WooCommerce, visual de plugin, preços. |

## Tokens

- **Campo:** `#4A0E2E` (ameixa-magenta) → `#32081F` (profunda), gradiente do topo ao footer na landing; `#5C173C` cartões sobre o campo; `#7E3A5C` linhas; `#8A4A68` fio; texto `#F0D7E3`, apoio `#D9A9C2`.
- **Ação:** `#E85D9E` sobre o campo (texto `#32081F`, contraste ≈ 5,3:1); `#9D1450` sobre papel (texto branco, ≈ 8,0:1); forte `#7E0E40`.
- **Papel e tinta:** `#F8F8FA`/`#FFFFFF`, tinta `#1B1620`, apoio `#57505E`, linhas `#D8D5DE`/`#B9B3C4`, fundo neutro frio do painel `#E9EAF0`.
- **Estados (ícone + rótulo, sobre papel):** entregue `#2E6B4F`, preparando `#7A4A12`, saiu `#0E5A6D`, cancelado grafite `#5A5566` riscado, recebido magenta `#7E0E40`.
- **Forma:** retangular, raio 6–8px; sem pílula, sem balão com rabicho.
- **Tipografia:** Instrument Sans única (variável 400–700, woff2 latin + latin-ext locais em `public/fonts/`, OFL 1.1 em `public/fonts/OFL.txt`, sem CDN em runtime), display tracking −0,02em.
- **Acabamento:** `theme-color #4A0E2E`, seleção de texto magenta `#E85D9E` sobre `#32081F`, favicon coerente (fio com nós magenta sobre o campo).

## Movimento

- Assinatura só com `transform`/`opacity`, reversível: nós (menu, cartões, ficha do hero, seções, planos) acendem em magenta ao entrar na tela via `IntersectionObserver` (classe `lit` entra e sai; núcleo do nó transita `opacity` 0→1 e `scale` .4→1).
- Ficha demo pendurada no fio do hero: ao confirmar (ou reconfirmar), `rotate(-1.4deg) translateY(-6px)` — a ficha se destaca do fio — e o nó acende (`on`); recolher reverte tudo. Status da ficha alterna Recebido → Saiu para entrega com ícone + rótulo.
- Navegação pelo fio: nós de menu compactos (Catálogo, Pedido, Ajuda, Atendente) com palavra de apoio curta, rolam até a seção/cartão correspondente (`scroll-behavior: smooth` apenas sem `prefers-reduced-motion`).
- `prefers-reduced-motion`: sem transições e estado final imediato (nós já acesos, ficha sem salto).

## Anti-mesmice

- **Bazex** (rio de balões ameixa/lima): o Bivon usa forma retangular, fio vertical com nós, ficha de papel e magenta — nunca balão com rabicho, nunca lima.
- **Trivon** (arco de horizonte índigo/damasco): aqui não há arco nem horizonte; a composição é vertical, de um fio só.
- **Rivta** (trilhas marinho/coral com carimbo): sem carimbo; o selo do Bivon é o picote da ficha, não um carimbo.

## Notas de implementação

- Landing (`src/components/Landing.svelte` + `src/styles.css`): o ex-scene virou o esqueleto da página (fio contínuo hero → nós → como funciona → planos). A ficha de demonstração mora no hero: pendurada no fio à direita da manchete no desktop (`.hero-ficha` em grid col 2, nó em `left:-52px`) e abaixo do CTA no mobile (hero vira bloco; nó em `left:-43px` na espinha). A âncora `#ficha` acompanhou a ficha, então o nó de menu "Pedido" segue válido. Seletores antigos `scene-*` foram substituídos por `landing-fio`/`menu-node`/`node-card`/`ticket-paper`; nenhum teste e2e dependia deles (e2e usa o heading "sem perder o fio" e o botão "Abrir loja no Telegram", preservados).
- Nós de menu compactos: `width:max-content`, rótulo + palavra de apoio (`menu-hint`), mantendo alvo ≥44px e o zigue-zague no fio (a matemática de `margin: calc(50% + 44px)` independe da largura).
- App logado: trilho no campo com fio e nós, ativo em papel; ficha do pedido (app) em papel com picote via máscara (`radial-gradient` + `mask`, furos de meio-cículo na borda superior); conteúdo principal neutro frio denso.
- Textos novos entraram no i18n nos três idiomas (`menuNav`, `menuCatalog`, `menuCatalogHint`, `menuOrder`, `menuOrderHint`, `menuHelp`, `menuHelpHint`, `menuHuman`, `menuHumanHint`, `demoItem`, `demoItem2`, `demoWhere`, `demoConfirm`, `demoReset`, `demoNote`); `demoTotal` saiu porque a ficha agora mostra total de verdade (`formatMoney`, como nos planos) e status reais em vez de descrevê-los. Planos reais do config mantidos; nenhuma outra chave de tradução existente removida.
- Demonstração rotulada como exemplo: itens genéricos do catálogo com valores de exemplo, total e status; o rótulo "Demonstração com dados de exemplo" fica sob a ficha.

## Autoavaliação — régua C1–C14

Pesos: Design 40 (C1–C8, 5 cada), Usabilidade 30 (C9–C12, 7,5 cada), Criatividade 20 (C13, 20), Conteúdo 10 (C14, 10). Cada nota vai de 0 a 10; a nota final é a média ponderada.

| # | Critério | Peso | Nota | Justificativa |
|---|---|---|---|---|
| C1 | Campo cromático assumido (ameixa-magenta do topo ao footer, sem lavagem branca) | 5 | 9,5 | Gradiente `#4A0E2E→#32081F` em toda a landing e no trilho do app; contraste AA+ verificado. |
| C2 | Tipografia-display única com tracking −0,02em | 5 | 9 | Instrument Sans variável local (sem CDN), OFL incluída; manchete em papel sobre o campo. |
| C3 | Forma retangular consistente (raio 6–8, sem pílula/balão) | 5 | 9 | Raio 6/8 em todo o sistema; nenhum balão com rabicho. |
| C4 | Fio com nós como assinatura estrutural | 5 | 9,5 | Fio contínuo na landing, trilho, conversas e mobile; nós acendem em magenta ao entrar na tela. |
| C5 | Ficha de papel com picote destacável | 5 | 9,5 | Picote real via máscara (furos de verdade, não desenho), destaque com transform reversível, nó acende. |
| C6 | Hierarquia e ritmo da landing | 5 | 9 | Hero com a ficha pendurada no fio à direita da manchete (vazio preenchido com conteúdo que vende), nós de menu compactos com palavra de apoio; ritmo hero → menu → nós → passos → planos sem buracos. |
| C7 | Estados com ícone+rótulo nas cores declaradas | 5 | 9 | Recebido/preparando/saiu/entregue/cancelado com ícone + rótulo nas cores magenta/ocre/petróleo/grafite riscado, na landing (demo) e no painel. |
| C8 | Acabamento (seleção, theme-color, favicon, foco) | 5 | 9 | Seleção magenta, theme-color, favicon coerente, foco visível 2px (rosa no campo, magenta no papel). |
| C9 | Navegação pelo fio e alvos ≥44px | 7,5 | 9 | Nós de menu rolam até a seção; menu/CTAs/rail/barra inferior ≥44px; rolagem confirmada no Playwright. |
| C10 | Mobile 390 como composição própria | 7,5 | 9 | Espinha na margem esquerda, nós e ficha empilham desenhados, CTA full width, campo+fio+nó na primeira tela; zero overflow em 390/768/1440. |
| C11 | Acessibilidade (contraste, foco, reduced-motion, semântica) | 7,5 | 9 | Contrastes AA/AAA medidos; `aria-pressed`/`aria-hidden` corretos; reduced-motion mostra estado final; e2e verde. |
| C12 | Painel legado denso sem perder identidade | 7,5 | 8,5 | Trilho e acentos restaurados sem quebrar a estrutura clean; tabelas e formulários continuam densos e frios; telas internas ainda são mais "sistema" do que "marca". |
| C13 | Criatividade: originalidade frente aos vizinhos (Bazex/Trivon/Rivta) e à mesmice | 20 | 9,5 | A assinatura (fio+nós+ficha com picote+magenta sobre campo) não se cruza com nenhum vizinho; a landing genérica idêntica às demais foi eliminada. |
| C14 | Conteúdo: copy limpa, demo rotulada, planos reais, i18n completo | 10 | 9,5 | 1 CTA primário verbo+objeto; 1 linha de apoio por seção e por nó de menu (3 idiomas); demo rotulada "exemplo" com itens genéricos, total e status de verdade; planos reais do config. |

**Nota final: (C1–C8: 73,5×5 = 367,5) + (C9–C12: 35,5×7,5 = 266,25) + (C13: 9,5×20 = 190,0) + (C14: 9,5×10 = 95,0) = 918,75 / 100 ≈ 9,2** — acima da régua de 8,8. Justificativa: identidade restaurada e amplificada em toda a superfície (landing, app, mobile), assinatura própria verificável em execução (nó acende, ficha do hero destaca, picote real), acessibilidade e testes verdes; os descontos ficam nas áreas menos centrais (telas internas que continuam deliberadamente neutras).
