# Design Constitution · Plataforma Samuel Simão

Este documento codifica permanentemente os padrões de engenharia de design, composição espacial, ritmo de scroll, movimento, performance CSS, tipografia, ergonomia mobile e resiliência de dados da plataforma, unificando **Emil Kowalski Design Engineering** (`/.agents/skills/emil-design/`), **Scroll-Craft** (`/.agents/skills/scroll-craft/`) e **Frontend Design Architecture**.

---

## 1. Sistema Tipográfico & Superfícies de Navegador

- **Emparelhamento 2+1:**
  - **Display (`font-display`):** `Outfit` (`500–800`) para títulos `h1–h3`, números de destaque e marcas de secção.
  - **Prosa & UI (`font-sans`):** `Plus Jakarta Sans` (`400–700`) para corpo de texto, controlos e navegação.
  - **Monospace (`font-mono`):** `JetBrains Mono` exclusivamente para código, versões, índices numéricos e rótulos tabulares.
- **Métricas óticas por escala:**
  - `h1`: `letter-spacing: -0.03em; line-height: 1.04; text-wrap: balance;`
  - `h2`: `letter-spacing: -0.02em; line-height: 1.12; text-wrap: balance;`
  - `body`: `line-height: 1.58;` e blocos editoriais com medida máxima de `62ch–65ch` (`text-wrap: pretty`).
- **Superfícies do navegador:** `::selection`, `caret-color`, `accent-color`, `scrollbar-color` e `text-underline-offset: 0.22em` alinhados ao sistema cromático.

---

## 2. Arquitetura Espacial, Scroll-Craft & Anti-Slop

- **Profundidade multi-plano no Hero (`hero-depth`):** A secção hero separa fundo atmosférico (`HeroBubblesBackground`), plano médio fotográfico (`portrait` com enquadramento arquitetónico e paralaxe subtil por `translate3d`) e plano frontal interativo (cartão vivo de destaque com borda de luz superior `.edge-light`), mantendo o título principal a 1x e legível desde o primeiro pixel (`opacity: 1`).
- **Grelha Bento Assimétrica (Proibição de tríades repetitivas):** Nunca clonar grelhas uniformes 3×3 de ícone+título+texto como estrutura da página inicial. Alternar proporções (`col-span-7` / `col-span-5` / `col-span-4` / `col-span-6`) com ritmo visual claro.
- **Movimento Assinatura (`ScrollTraceRail`):** Barra de progresso de precisão (`scaleX` no topo) + seletor flutuante de capítulos ligado à posição de scroll (`Visão`, `Ecossistema`, `Obras`, `Acesso`).
- **Contrato de Barra Superior (`Navbar`):** Cabeçalho em 3 zonas com no máximo 5 links primários em linha única (`Início`, `Apps`, `Projetos`, `Produtos`, `Blog`) + menu `Explorar`, pesquisa e ação de conta.
- **Proibições explícitas:** Sem texto gradiente decorativo (`.text-gradient` em marcas/títulos), sem bordas espessas à esquerda (`border-l-2`/`border-l-4` em timelines ou cards), sem emojis como ícones de UI, sem estatísticas inventadas e sem travessões decorativos (`—`) quando ponto ou ponto médio (`·`) serve melhor.
- **Elevação única & Edge-Light:** Cartões não se aninham nem empilham múltiplas sombras; usam bordas de `1px` e realce superior subtil (`inset 0 1px 0`).

---

## 3. Personalidade e Curvas de Movimento (`Emil Kowalski`)

- **Personalidade:** Nítido, direto e responsivo (**150–250ms** para UI, **200–300ms** para drawers/modals).
- **Curva padrão (`--ease-out`):** `cubic-bezier(0.23, 1, 0.32, 1)`. **Nunca** usar `ease-in` para interações de UI.
- **Curva de transição de estado (`--ease-in-out`):** `cubic-bezier(0.77, 0, 0.175, 1)`.
- **Curva de Drawers / Sheets (`--ease-drawer`):** `cubic-bezier(0.32, 0.72, 0, 1)` (`300ms` abertura, `200ms` fecho).
- **Feedback táctil instantâneo (`:active`):** `active:scale-[0.97]` (`120ms`).
- **Proibição de `scale(0)`:** Entradas a partir de `scale(0.95)` + `opacity: 0` ancoradas em `transform-origin`.
- **Portão de Subtração (`remove-animations`):** Atalhos (`⌘K` / `Ctrl+K`) abrem instantaneamente (`0ms`); grelhas abaixo da dobra renderizam imediatamente visíveis sem `whileInView` bloqueante.

---

## 4. Performance CSS, Acessibilidade & Zero-Pill

- **Proibido `transition-all`:** Listar exclusivamente propriedades de compositor (`transform`, `opacity`, `color`, `background-color`, `border-color`, `box-shadow`).
- **Hover estrito:** `@media (hover: hover) and (pointer: fine)` + `hoverOnlyWhenSupported: true`.
- **Três sinais de acessibilidade:** `prefers-reduced-motion: reduce`, `prefers-reduced-transparency: reduce`, `prefers-contrast: more`.
- **Disciplina Zero-Pill:** Metadados estáticos em formato editorial limpo (`·`), sem pílulas acumuladas; filtros interativos (`SegmentedControl`) e alertas críticos (`failed`) mantêm destaque funcional.
- **Números Tabulares (`tabular-nums`):** Preços, datas, contadores KPI e tabelas usam `tabular-nums`.

---

## 5. Mobile-Native Baseline & Resiliência de Dados (`break-ui`)

- **Viewport & Altura Real:** `viewport-fit=cover, interactive-widget=resizes-content`, `min-h-[100dvh]`, dual `theme-color`.
- **Toque Nativo:** `touch-action: manipulation`, alvos `>= 44px`, `16px` mínimo em inputs para `(pointer: coarse)`, `overscroll-behavior: contain` em drawers, `user-select: none` apenas em controlos.
- **Strings inquebráveis:** `min-w-0`, `shrink-0` e `[overflow-wrap:anywhere]` em emails/URLs; `object-cover` em avatares; um único `<Sonner />` na raiz com `richColors`.
