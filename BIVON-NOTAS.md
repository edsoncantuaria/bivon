# BIVON — Notas de design

Registro vivo das decisões visuais e das auditorias de design do produto. O app é o painel do lojista; a loja do cliente vive no Telegram.

## Renovação Oliva Profundo — 30/12/2026

Substitui a identidade chartreuse/tinta descrita na auditoria abaixo, que fica como histórico. Paleta em `src/styles/base.css`, ícones Iconoir em `Icon.svelte`, abas sem Cobrança (menu da conta), colchetes de volta em `StageFocus.svelte`.

## Auditoria de design — 21/12/2026

### 1. Numeração fora da navegação

Regra: nada de contador/número em navbar, sidebar ou abas; o número vive na tela do domínio.

- Antes: as abas da topbar (desktop) e a barra inferior (mobile) mostravam `{n}` de conversas não lidas e pedidos novos.
- Agora: ponto de atenção chartreuse sem número (`.attention`, 9px, anel `--ink` para destacar também sobre a aba ativa).
- O número segue vivo onde é domínio: badge de não lidas na lista de conversas (`unread-badge`), botão "Ver pedido (N)", tabela e relatório de pedidos.
- Acessibilidade: o `aria-label` da aba vira "Conversas · não lidas" / "Pedidos · pedidos novos", reaproveitando as chaves `unreadAria`/`newOrdersAria` — nenhum dígito na navegação.
- e2e: `journey.spec.ts` agora exige ponto visível E nenhum dígito dentro de `.tabs`, mais o `aria-label` exato da aba de pedidos.

### 2. Colapso responsivo das abas

- Abaixo de 1180px as abas desktop viram só ícones: o rótulo sai da visão (`.tab-label{display:none}`) e o `aria-label` completo está sempre no botão; ponto de atenção e aba ativa seguem marcados.
- Largura em que aperta (medida em navegador, pior caso com nome de usuário de 26 caracteres — chip no teto de 150px com reticências): os rótulos das abas cabem até ~1186px em pt-BR e ~1190px em espanhol (pior caso "Conversaciones"); abaixo disso o Picker de loja começa a encolher. Colapso em ≤1180px, com margem medida de ~6px.
- O Picker da topbar degrada com reticências (nowrap no valor), nunca quebra linha dentro do botão.
- 1440px mantém rótulos; ≤820px mantém a barra inferior mobile com o ponto de atenção reposicionado sobre o ícone.
- Verificado sem rolagem horizontal em 390, 768, 1024, 1180, 1366 e 1440 (e2e de fluxo completo).

### 3. Zero UI nativa — controles próprios e estados

Todos os controles são próprios, na identidade (chartreuse/tinta oliva/Chivo), com foco, hover, disabled e erro cobertos:

| Controle | Onde | Estados garantidos |
| --- | --- | --- |
| input / textarea (`.field`) | base.css | foco (oliva), hover, disabled, placeholder, `aria-invalid` com borda danger e foco avermelhado |
| textarea da reply-box | app.css | mesmos estados dos campos |
| botões (`.btn`, `.btn.danger`) | base.css | hover, active, disabled; danger escurece no hover |
| `.link-btn` | base.css | hover (tinta), disabled sem sublinhado |
| `.icon-btn` | base.css | hover, disabled |
| Picker (combobox) | base.css | aberto (`aria-expanded="true"` → borda oliva; na topbar, chartreuse), disabled; opções com foco visível e disabled |
| Switch | base.css | hover (trilha mais escura, ligada mais escura ainda), disabled; foco pelo outline global |
| Info (tooltip próprio) | base.css | hover no botão |
| LanguagePicker | base.css | `.lang-option` com foco visível; `.lang-btn` da topbar com hover chartreuse |
| Modal, toast, PhotoField (file oculto atrás de botão), abas | próprios | foco global com outline chartreuse sobre fundo escuro (`.topbar :focus-visible`) confirmado |

- Removidos os `title` nativos do user-chip e do botão sair na topbar (tooltip nativo proibido; o sair mantém `aria-label`).
- Grep confirma: nenhum `<select>`, checkbox, radio, input de data, `alert()` ou `confirm()` nativos; o `title=` do Modal é prop, não atributo. Spinners de `input[type=number]` e o botão de limpar de `input[type=search]` ficam suprimidos por prevenção.
- Na landing, os botões do `.seg` ganharam hover dedicado e o bloco escuro da prova recebe outline chartreuse no foco.

### 4. Microanimação do ponto de atenção (nova, finalidade própria)

- Referência: designspells.com, feitiço nº 244 — família "o ícone anima ao trocar de aba". Padrão traduzido para a identidade do Bivon, sem copiar código ou interface. Finalidade aqui é distinta da do Sazumi (lá, colapso de sidebar).
- O que faz: quando surge não lida ou pedido novo, o ponto entra com pop contido — `scale(0.6) → 1` + opacity, ~180ms, easing `--ease` do produto (`@keyframes attention-pop`). Só transform/opacity. Uma animação por aparição (o elemento é montado na aparição), sem pulso em loop.
- Cobertura reduced-motion: a regra global de `prefers-reduced-motion: reduce` em base.css zera a duração — confirmada.

### QA desta auditoria

- `npm run check`: 0 erros, 0 avisos · `npm test`: 33/33 · `npm run build`: ok · `npm run test:e2e`: 5/5.
