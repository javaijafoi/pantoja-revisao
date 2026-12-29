# Changelog — Revisão Ciências 8º Ano (Pantoja)

Todas as melhorias e atualizações desta aplicação são registradas neste mesmo arquivo em ordem cronológica reversa.

---

## [2026-12-29 (Atualização 40)] — Eliminação de rascunhos fantasma e preservação do cronômetro entre modais no Simulado, foco ao limpar questão e reembaralhamento completo de provas no Glossário

### Melhorias implementadas
1. **Integridade de rascunhos/cronômetro sem botões fantasma e foco preservado ao limpar questão no Simulado (`app.js`)**
   - Criado o helper `hasExamDraftMarkings()` e integrado a `persistExamDraftTimer()`, `updateExamTimerBadge()` e `updateExamNavAndProgress()`: sair de uma prova sem respostas, sinalizações (`🚩`) ou eliminações (`✂️`) não grava mais segundos residuais em `appState.examDraftTimers` (evitando botões fantasma **`📝 Continuar Prova (0/N • ⏱️ 00:02)`** no Painel), e **`🧹 Limpar marcações`** (`#btn-clear-exam-draft`) permanece corretamente desabilitado após limpar o rascunho em vez de reativar após 1 segundo de relógio.
   - Atualizado o handler de **`↺ Limpar`** (`.btn-clear-question`) para mover o foco ao primeiro rádio da questão quando o botão ocultado estava focado, mantendo a navegação por teclado contínua.

2. **Transição segura do Simulado para treinos V/F via modais e virada de dia (`app.js`)**
   - Extraído o helper `persistAndCloseActiveExam()` e aplicado em `showView()`, `openFlashcards()`, `openMixedVfErrorDrill()` e `openCustomVfPractice()`, garantindo que o cronômetro do Simulado em andamento seja salvo sob o `draftKey` original **antes** de sobrescrever `activeSubjectKey` ao iniciar um treino V/F pelo **🔍 Glossário** ou **📖 Guia de Revisão**, evitando chaves órfãs (`mixed:<examId>`) e encerrando `activeExamObj` e observadores com segurança.
   - Reordenada a chamada a `resetTransientStudyState()` antes de `dialogReport.close()` em **`⏭️ Virar o Dia`** (`#btn-advance-day`) para evitar qualquer retomada residual no evento `close` do modal.

3. **Reembaralhamento completo de questões e alternativas no Auto-teste de `📝 Provas já feitas` no Glossário (`app.js`)**
   - Extraído o helper `collectAttemptedExamMetadata()` e adicionada a ordenação por sessão `glossaryAutoTestExamOrder` na aba **📝 Provas já feitas** (`renderGlossaryResults()`), limpa em `resetTransientStudyState()`, `openGlossaryWithFilter()` e **`🧹 Limpar filtros`**.
   - Atualizado **`🔀 Reembaralhar`** (`#btn-glossary-reshuffle`) e seu tooltip em `updateGlossaryRevealAllBtn()` para sortear tanto a ordem das questões quanto a das alternativas (`A`–`D`) no escopo da frente ativa, preservando a ordem das demais matérias quando filtrado por frente.

---

## [2026-12-25 (Atualização 39)] — Limpeza fiel ao sair de treinos/rascunhos, fluxo contínuo `A`–`D` + `Enter` no Simulado e favoritar erros por recorte no Gabarito

### Melhorias implementadas
1. **Limpeza completa de estado ao retornar ao Painel e prevenção de rascunho fantasma após limpar marcações (`app.js`)**
   - Extraído o helper `clearVfSessionState()` e aplicado tanto em **`← Voltar ao Início`** (`#btn-back-from-vf`) quanto em **`← Voltar ao Painel`** na conclusão do V/F (`#btn-done-back-dash`), além de limpar `activeResultReviewContext = null` no botão **`← Voltar ao Painel Principal`** dentro de `#result-cta-container`, eliminando estado transitório residual ao concluir sessões.
   - Adicionada a flag `examDraftClearedClean` no fluxo de **`🧹 Limpar marcações`** (`#btn-clear-exam-draft`) e em `persistExamDraftTimer()`, impedindo que sair da prova logo após zerar o rascunho grave segundos residuais em `appState.examDraftTimers` e recrie no Painel um botão fantasma **`📝 Continuar Prova (0/N • ⏱️ 00:02)`** (desarmando a flag assim que houver nova resposta, marcação `🚩` ou risco `✂️`).

2. **Fluxo contínuo por teclado (`A`–`D` / `1`–`4` → `Enter`) no Simulado (`app.js`)**
   - Atualizado o atalho **`A`–`D`** / **`1`–`4`** em `#view-exam` para focar o rádio marcado (`radio.focus({ preventScroll: true })`), evitando que o foco permaneça no `body` ou em outro botão da barra e permitindo avançar imediatamente com **`Enter`** questão a questão até **`✅ Entregar Prova e Ver Nota`**.
   - Atualizado o handler de **`Enter`** nos rádios do **Simulado** para tomar como base o índice real do rádio focado (`q_<idx>`), desfocar o rádio anterior ao avançar e manter a navegação precisa mesmo após rolagem rápida no modo **`📄 Ver todas`**.

3. **Favoritar erros do Gabarito por recorte ativo e atualização em lote (`app.js`)**
   - Atualizadas `updateStarWrongQuestionsBtn()` e a ação **`⭐ Favoritar N erro(s)`** (`#btn-star-wrong-questions`) para atuar sobre as questões erradas visíveis no filtro ativo (`.review-q-card.is-wrong:not([hidden])`), integrando `updateStarWrongQuestionsBtn()` a `applyResultReviewFilter()` para refletir filtros por frente, busca, **`⚠️ Pendentes`**, **`🚩 Marcadas`** e **`⭐ Favoritas`**.
   - Otimizada a marcação em lote em `#btn-star-wrong-questions` com `syncVisibleStarButtons(..., { skipCounts: true })` e persistência única via `saveState()`, evitando múltiplas gravações e reavaliações redundantes no DOM.

---

## [2026-12-25 (Atualização 38)] — Integridade na virada manual de dia, sincronia por clique/Enter no Simulado e foco/títulos nos treinos V/F

### Melhorias implementadas
1. **Integridade da virada manual de dia e limpeza de estado ao voltar ao Painel (`app.js`)**
   - Corrigido o fluxo de **`⏭️ Virar o Dia`** (`#btn-advance-day`) para fechar `#dialog-report` caso esteja aberto e chamar `resetTransientStudyState()` antes de `advanceToNextDay(false)` e `showView('view-dashboard')`, evitando que `showView()` acione `persistExamDraftTimer()` com `activeExamObj` ainda ativo e grave de volta o cronômetro antigo em `appState.examDraftTimers` após a virada do dia.
   - Atualizado **`🌅 Iniciar Dia N Agora`** (`#btn-dashboard-next-day`) para chamar `resetTransientStudyState()` antes de `advanceToNextDay()`, removendo estados transitórios residuais (`activeResultReviewContext`, `vfSession`, `glossaryAutoTestAnswers`, etc.) com segurança pós-inicialização.
   - Atualizados `#btn-back-from-vf`, `#btn-back-from-exam` e `#btn-back-from-result` para limpar `activeSubjectKey`, `activeExamObj`, `activeResultReviewContext` e `vfSession` ao retornar ao Painel Principal (mantendo `showView('view-dashboard')` antes da limpeza no Simulado para preservar o cronômetro do rascunho).

2. **Sincronia de clique e navegação por `Enter` no Simulado (`app.js`)**
   - Adicionada sincronização de `setCurrentExamPill()` no listener `click` de `#exam-questions-container` ao clicar em qualquer `.question-card` no modo **`📄 Ver todas`**, garantindo que os atalhos de teclado (`A`–`D`, `1`–`4`, `Shift`+`A`–`D`, `R`, `F`, `C`) atuem sempre sobre a questão selecionada pela aluna.
   - Estendido o atalho **`Enter`** nos rádios do **Simulado** (`#view-exam`) para funcionar também no modo **`📄 Ver todas`** (em paridade com **`🎯 1 por vez`**), avançando para a próxima questão, buscando pendências em aberto via `findNextUnansweredExamIndex()` na última questão e rolando/focando **`✅ Entregar Prova e Ver Nota`** (`#btn-submit-exam`) quando todas estiverem respondidas.

3. **Continuidade de foco na conclusão do V/F e títulos contextuais nos treinos personalizados (`app.js`)**
   - Atualizada `renderCurrentFlashcard()` para focar automaticamente o botão de ação principal do cartão de conclusão (`#btn-go-to-exam-now`, `#btn-new-mixed-vf-challenge`, `#btn-go-to-errors-now`, `#btn-go-to-session-errors-now` ou `#btn-done-back-dash`) ao finalizar a fila de V/F sem modais abertos, evitando perda de foco após ocultar `#btn-next-card`.
   - Passados `customKind` e `customHeading` contextuais nas chamadas de `openCustomVfPractice()` em **`📖 Treinar V/F do Guia`** (`#btn-practice-guide-vf`), **`🎯 Treinar erros do Auto-teste`** (`#btn-glossary-practice-quiz-errors`) e **`🎯 Reforço da Sessão V/F`** (`#btn-go-to-session-errors-now`), corrigindo o cabeçalho final que exibia genericamente `"🔍 Treino pelo Glossário concluído!"`.

---

## [2026-12-16 (Atualização 37)] — Integridade de tema/estado transitório, sincronia de foco/Enter no Simulado e Gabarito, e Auto-teste do Glossário por recorte

### Melhorias implementadas
1. **Integridade de tema, limpeza completa de estado transitório e origem nos treinos do Guia (`app.js`)**
   - Corrigido o fluxo de **`🗑️ Zerar Todo o Progresso`** (`#btn-reset-all`) para chamar `applyTheme(appState.theme || 'light')` após limpar o `localStorage`, evitando que o tema escuro permaneça aplicado no DOM quando o estado retorna ao padrão claro.
   - Aprimorada `resetTransientStudyState()` para limpar também `activeSubjectKey`, `activeResultReviewContext`, `vfSession` e confirmações pendentes do Simulado (`resetSubmitExamConfirm()`, `resetClearDraftConfirm()`, `resetReshufflePracticeConfirm()`), evitando referências residuais ao importar Save JSON, restaurar backup, zerar progresso ou na virada automática de dia.
   - Atualizado **`🧠 Treinar Provas do Guia`** (`#btn-practice-guide-exams`) para incluir o prefixo da frente (`"${subj.title} • ${examTitle}"`) em `_sourceExamTitle` nas questões pendentes levadas ao modo misto, mantendo a matéria visível no cabeçalho das questões e no Gabarito Comentado.

2. **Sincronia de foco/atalhos no Gabarito Comentado e navegação inteligente por `Enter` no Simulado (`app.js`)**
   - Adicionados listeners `focusin` e `click` em `#result-review-container` para sincronizar `setCurrentResultPill()` com a questão com que a aluna interagiu, garantindo que os atalhos **`E`**, **`F`**, **`D`** e **`G`** atuem sempre sobre o cartão correto no **Gabarito Comentado**.
   - Aprimorado o atalho **`Enter`** nos rádios do **Simulado** (`#view-exam`) em **`🎯 1 por vez`**: ao chegar na última questão, busca a próxima pendência em aberto via `findNextUnansweredExamIndex()` e, quando todas estiverem respondidas, rola e foca **`✅ Entregar Prova e Ver Nota`** (`#btn-submit-exam`) com toast orientativo.
   - Atualizada `showView()` para limpar confirmações pendentes (`resetSubmitExamConfirm()`, `resetClearDraftConfirm()`, `resetReshufflePracticeConfirm()`) ao sair de `#view-exam`.

3. **Auto-teste do Glossário respeitando o recorte por frente e ações rápidas em `⏳ Sem resposta` (`app.js`, `style.css`)**
   - Criados os helpers `getGlossarySubjectCardIdSet()` e `isGlossaryAnswerInScope()` para escopar **`🔀 Reembaralhar`** (`#btn-glossary-reshuffle`), **`🔄 Zerar Auto-teste`** (`resetGlossaryAutoTestState()`) e `updateGlossaryRevealAllBtn()` à frente selecionada em `glossarySubjectFilter` quando filtrada, preservando marcações e ordem das demais matérias.
   - Adicionado estado vazio contextual (`.glossary-empty-box`) em `#glossary-results-list` quando **`⏳ Sem resposta`** oculta todos os itens já respondidos do recorte atual, exibindo o placar e os botões diretos **`👁️ Ver todos os respondidos`** (`#btn-glossary-show-answered`) e **`🔄 Zerar Auto-teste`** (`#btn-glossary-empty-reset-quiz`).

---

## [2026-12-15 (Atualização 36)] — Importação fiel de Save JSON, treino interativo direto no Guia de Revisão e Auto-avanço/Foco inteligente no Simulado

### Melhorias implementadas
1. **Importação fiel e validação estrutural de Save JSON e Backup (`app.js`)**
   - Criado o helper compartilhado `isValidSavedStateObject()` e aplicado em `importSaveFromText()`, `getStoredPreActionBackup()` e `#btn-restore-backup`, garantindo que `subjects` seja um objeto válido com ao menos uma frente (`quimica`, `biologia` ou `fisica`) antes de sobrescrever o estado local.
   - Removida a chamada automática a `checkDailyRollover()` dentro de `importSaveFromText()`, evitando que a importação de um Save JSON de dia anterior já concluído avance o dia automaticamente e descarte o histórico/progresso recém-importado (sincronizando apenas `appState.currentDay` para a data atual quando anterior a hoje e informando no toast quando o dia importado já está concluído).

2. **Treino interativo direto no `📖 Guia de Revisão` e contagem do recorte (`index.html`, `app.js`, `style.css`)**
   - Atualizada `collectStudyGuideData()` para enriquecer os cartões V/F e questões de prova pendentes com os metadados completos de frente e origem (`_subjKey`, `_subjTitle`, `_rawErrorKey`, `_practiceKey`), permitindo que acertos em treinos originados no Guia também deem baixa real nas pendências.
   - Adicionados os botões contextuais **`🎯 Treinar V/F do Guia (N)`** (`#btn-practice-guide-vf`) e **`🧠 Treinar Provas do Guia (N)`** (`#btn-practice-guide-exams`) dentro da aba **`📖 Guia de Revisão`** do modal `#dialog-report` (além da contagem dinâmica `N V/F, M Q` no rótulo do Guia), transformando qualquer recorte filtrado em prática imediata sem gastar tentativas do dia.

3. **Foco limpo e `⚡ Auto-avanço` inteligente no Simulado (`app.js`)**
   - Corrigido o botão **`🎯 1 por vez` ↔ `📄 Ver todas`** (`#btn-toggle-exam-focus`) para desfocar controles presos em cartões recém-ocultados ao ativar o modo foco e rolar suavemente a questão ativa para a tela (`scrollIntoView({ behavior: 'smooth', block: 'nearest' })`).
   - Adicionado o helper `findNextUnansweredExamIndex()` ao fluxo de **`⚡ Auto-avanço: ON`** no modo **`🎯 1 por vez`** do Simulado (`#exam-questions-container`), avançando automaticamente para a próxima questão ainda em branco (com retorno ao início se houver pendência anterior) e, ao responder a última questão em aberto, rolando/focando o botão **`✅ Entregar Prova e Ver Nota`** (`#btn-submit-exam`) com toast orientativo.

---

## [2026-12-13 (Atualização 35)] — Restauração fiel de backup de dia anterior, proteção de modais na virada de dia/V/F e estabilidade de foco no Simulado e Gabarito

### Melhorias implementadas
1. **Restauração fiel de backup de dia anterior (`app.js`)**
   - Corrigido o botão **`↩️ Restaurar backup`** (`#btn-restore-backup`) para não acionar `checkDailyRollover()` imediatamente após restaurar um backup salvo antes de uma virada automática de dia (quando `currentDay` é anterior à data atual e o dia restaurado já estava concluído), evitando que o aplicativo avance novamente o dia e descarte o backup recém-restaurado.
   - Agora a restauração mantém intactos `dayNumber`, progresso dos cartões V/F, histórico de provas, rascunhos e favoritas, sincronizando apenas `appState.currentDay` para a data atual caso o backup seja de um dia anterior e salvando com `saveState()`.

2. **Proteção de modais na virada automática de dia e durante animações do V/F (`app.js`)**
   - Atualizado o listener `visibilitychange` para fechar eventuais modais abertos (`#dialog-report` / `#dialog-glossary`) quando `checkDailyRollover()` retorna `'advanced'`, garantindo que a transição ao Painel Principal e a notificação de novo dia fiquem imediatamente visíveis.
   - Protegida `showCardFeedback()` contra modais abertos (`document.querySelector('dialog[open]')`) para não roubar foco (`btnNextCard.focus()`) nem disparar o timer de **⚡ Rápido: ON** (`vfAutoAdvanceTimer`) caso a aluna abra o Glossário ou o Relatório durante a animação de saída de um cartão V/F.

3. **Estabilidade de foco e observadores no Simulado e Gabarito Comentado (`app.js`)**
   - Adicionadas janelas de supressão (`suppressExamObserverUntil` e `suppressResultObserverUntil`) ao alternar **🎯 1 por vez** ↔ **📄 Ver todas** em `#btn-toggle-exam-focus` e `#btn-toggle-result-focus`, impedindo que o `IntersectionObserver` sobrescreva a pílula ativa (`is-current`) após a rolagem programática.
   - Atualizadas `navigateExamToIndex()` e `applyResultFocusLayout()` para cancelar timer pendente de **⚡ Auto-avanço** (`clearExamAutoAdvanceTimer()`) na navegação manual e desfocar controles de cartões recém-ocultados no modo **🎯 1 por vez**, evitando atalhos bloqueados ou presos em elementos ocultos.

---

## [2026-12-13 (Atualização 34)] — Auto-teste do Glossário resiliente a filtros, correção crítica na virada automática de dia/backup e estabilidade de navegação no V/F e Gabarito

### Melhorias implementadas
1. **Auto-teste do Glossário resiliente a `⏳ Sem resposta`/filtros e isolado por aba (`app.js`)**
   - Criado o helper `collectGlossaryAutoTestSessionSummary()` para calcular placar ao vivo e itens errados diretamente a partir de `glossaryAutoTestAnswers` para a aba ativa (`card:` em **🃏 Cartões V/F** e `exam:` em **📝 Provas já feitas**, reconstruindo a ordem embaralhada via `applyGlossaryExamOptionOrder()`).
   - Atualizadas `updateGlossaryQuizScoreLabel()`, `#btn-glossary-practice-quiz-errors` e `#btn-glossary-copy-quiz-errors` para preservar o placar e manter funcionais o treino e a cópia de erros mesmo quando **`⏳ Sem resposta`**, busca ou outros filtros ocultam os itens já respondidos do DOM.
   - Isolados **`🔄 Zerar Auto-teste`** (`resetGlossaryAutoTestState()`) e a detecção de atividade em `updateGlossaryRevealAllBtn()` à aba ativa, evitando apagar ou sinalizar progresso da outra aba.

2. **Correção crítica de inicialização na virada automática de dia, backup informativo e estados vazios no Guia (`app.js`)**
   - Corrigida a ordem de execução de `checkDailyRollover()` na inicialização (movida para depois da declaração de `lastVfUndoSnapshot` e `studyGuideExerciseOrders`), eliminando o `ReferenceError` (TDZ) quando um dia já concluído virava automaticamente ao reabrir o aplicativo no dia seguinte.
   - Aprimorada `checkDailyRollover()` (retornando `'advanced' | 'date-updated' | false`) e o listener `visibilitychange` para limpar o estado transitório, retornar ao Painel Principal atualizado e exibir notificação quando a virada automática ocorrer em segundo plano fora do Painel.
   - Criado `getStoredPreActionBackup()` para validar o JSON salvo antes de exibir **`↩️ Restaurar backup`**, incluindo no rótulo e no `title` de `updateRestoreBackupButton()` o resumo real obtido por `getSaveSummaryLabel()`, além de desabilitar copiar/baixar/imprimir e ocultar **`🔀 Reembaralhar`** em `updateReportTextarea()` quando o recorte do **📖 Guia de Revisão** estiver vazio ou sem questões de prova.

3. **Proteção de corrida na animação V/F, navegação precisa no Simulado/Gabarito e atalho `Esc` para limpar filtros (`app.js`, `index.html`)**
   - Adicionada proteção contra `.SwipeableList-item.is-removing` em **`⏭️ Pular`** (`#btn-skip-vf`) e **`🔀 Embaralhar`** (`#btn-shuffle-vf`), impedindo mutação da fila durante a animação de saída de um cartão respondido.
   - Adicionadas janelas curtas de supressão (`suppressExamObserverUntil` e `suppressResultObserverUntil`) durante rolagens programáticas (`navigateExamToIndex()`, `navigateResultToStep()`, clique nas pílulas do gabarito e salto por `Enter` na busca) para que `IntersectionObserver` não sobrescreva a pílula ativa (`is-current`), além de sincronizar `aria-pressed` em `#btn-toggle-exam-focus`.
   - Adicionado o atalho de teclado **`Esc`** no **Gabarito Comentado** (`#view-exam-result`) para limpar filtros e busca ativos com um toque (legenda atualizada em `index.html`).

---

## [2026-12-13 (Atualização 33)] — Virada de dia reversível com backup, filtro Sem resposta/atalho R no Auto-teste do Glossário e filtro Pendentes no Gabarito

### Melhorias implementadas
1. **Backup automático e confirmação segura ao virar o dia (`app.js`)**
   - Atualizada `advanceToNextDay()` para executar `savePreActionBackup(appState)` antes de reiniciar o dia e atualizar `updateRestoreBackupButton()`, garantindo que qualquer virada de dia (manual ou automática) possa ser desfeita pelo botão **`↩️ Restaurar estado anterior (backup automático)`** sem perda de rascunhos ou progresso diário.
   - Aprimorada `setupTwoStepConfirm()` para suportar rótulos dinâmicos (`dataset.defaultLabel` e função de confirmação) e aplicado o fluxo em dois cliques ao botão **`🌅 Iniciar Dia N Agora`** (`#btn-dashboard-next-day`), evitando avanços acidentais antes do envio do relatório.

2. **Resiliência do Auto-teste no Glossário, filtro `⏳ Sem resposta` e atalho `R` (`index.html`, `app.js`)**
   - Atualizada `openGlossaryWithFilter()` para limpar `glossaryAutoTestOptionOrders`, `glossaryAutoTestAnswers` e `#glossary-only-unanswered`, evitando que marcações antigas reapareçam ao reativar **`🙈 Auto-teste`** após consultas contextuais, e ajustado **`🔀 Reembaralhar`** (`#btn-glossary-reshuffle`) para limpar `glossaryHighlightedCardId` e sortear sem viés todos os cartões V/F.
   - Adicionado o filtro contextual **`⏳ Sem resposta`** (`#glossary-only-unanswered`, visível apenas com **`🙈 Auto-teste`** ativo), integrado a **`🧹 Limpar filtros`**, **`🔄 Zerar Auto-teste`** e à visibilidade de atividade em `updateGlossaryRevealAllBtn()`, além do atalho de teclado **`R`** no modal do Glossário (`#glossary-keyboard-hint`) para acionar **`🔀 Reembaralhar`**.

3. **Filtro `⚠️ Pendentes` no Gabarito Comentado do Histórico e consistência do Modo Foco (`index.html`, `app.js`)**
   - Adicionado o botão contextual **`⚠️ Pendentes (N)`** (`#btn-filter-pending`, `data-filter="pending"`, atalho **`5`**) em `#result-filter-bar` nas revisões do Histórico/Mapa das Provas (`isHistoryReview`), marcando `dataset.pending` nos cartões e integrando o filtro a `applyResultReviewFilter()`, `getActiveResultFilterSummary()`, **`🎯 Treinar visíveis`**, **`📋 Copiar visíveis`** e **`🖨️ Imprimir Gabarito`**.
   - Corrigida `applyResultFocusLayout()` para manter o rótulo **`🎯 1 por vez`** consistente quando apenas 1 questão está visível (`canFocus === false`) e removida a atualização redundante dos botões de ação visíveis em `updateToggleAllExplanationsBtn()`.

---

## [2026-12-13 (Atualização 32)] — Comentários agnósticos ao embaralhamento, Auto-teste V/F reembaralhável/resiliente no Glossário e Mapa das Provas interativo

### Melhorias implementadas
1. **Comentários 100% agnósticos à ordem das alternativas (`data-quimica.js`, `data-biologia.js`, `data-fisica.js`)**
   - Reescritas as 9 explicações de questões (`q-p1-q1`, `q-p4-q4`, `q-p5-q2`, `b-p3-q3`, `b-p4-q3`, `b-p7-q1`, `b-p7-q5`, `f-p4-q1`, `f-p4-q2`, incluindo a correção da letra divergente em `b-p4-q3`) que citavam letras fixas (`Alternativa A/B/C/D`), passando a referenciar diretamente o conteúdo da resposta para manter total coerência com alternativas embaralhadas no Simulado, Auto-teste do Glossário e Guia de Revisão.

2. **Preservação do progresso em `🙈 Ocultar todos` e `🔀 Reembaralhar` para Cartões V/F no Auto-teste do Glossário (`index.html`, `app.js`)**
   - Corrigido o comportamento do botão **`🙈 Ocultar todos`** (`#btn-glossary-toggle-reveals`), que passou a recolher apenas os blocos de explicação (`revealed: false`) sem apagar as respostas já marcadas nem zerar o placar (deixando a limpeza completa dedicada ao botão **`🔄 Zerar Auto-teste`**).
   - Habilitado o botão **`🔀 Reembaralhar`** (`#btn-glossary-reshuffle`) também na aba **🃏 Cartões V/F** com **🙈 Auto-teste** ativo, usando cache por sessão (`glossaryAutoTestCardOrder`) para sortear a ordem dos cartões sem viés sequencial e limpando automaticamente o estado em `resetTransientStudyState()`, `openGlossaryWithFilter()` e `#btn-glossary-clear-filters`.

3. **Pílula interativa da próxima prova no `📚 Mapa das 9 Provas` e rolagem suave no Modo Foco do Gabarito (`app.js`, `style.css`)**
   - Atualizado o **📚 Mapa das 9 Provas** em `renderDashboard()` para exibir o andamento de rascunhos salvos na pílula `.exam-map-pill.is-next` (ex.: `3/10`) e permitir abrir ou retomar diretamente a prova atual ao clicar na pílula quando liberada (`canTakeExam`), além de tooltips informativos quando bloqueada.
   - Adicionada rolagem suave (`scrollIntoView({ behavior: 'smooth', block: 'nearest' })`) ao ativar **🎯 1 por vez** (`#btn-toggle-result-focus`) no Gabarito Comentado, mantendo a questão selecionada visível na tela.

---

## [2026-12-13 (Atualização 31)] — Auto-teste resiliente no Glossário, Seletor de Tentativas e Modo Foco no Gabarito Comentado, e Novo Sorteio seguro em Treinos Livres

### Melhorias implementadas
1. **Auto-teste resiliente no Glossário, ordem estável das alternativas, botão `🔀 Reembaralhar` e atalho `Enter` (`index.html`, `app.js`)**
   - Criados os caches por sessão `glossaryAutoTestOptionOrders` (via `applyGlossaryExamOptionOrder()`) e `glossaryAutoTestAnswers` em `app.js`, preservando respostas marcadas, placar ao vivo, comentários revelados e ordem embaralhada das alternativas (`A`–`D`) durante buscas, alterações de filtro e marcação de favoritas com **🙈 Auto-teste** ativo.
   - Adicionado o botão contextual **🔀 Reembaralhar** (`#btn-glossary-reshuffle`) na aba **📝 Provas já feitas** com **🙈 Auto-teste** ativo, além da limpeza consistente dos caches em `resetGlossaryAutoTestState()`, `resetTransientStudyState()` e `#btn-glossary-clear-filters`.
   - Adicionado tratamento da tecla **`Enter`** em `#glossary-search-input` para rolar até o primeiro item encontrado e desfocar o campo, liberando imediatamente os atalhos de teclado (`1`, `2`, `H`).

2. **Seletor direto de tentativas e Modo Foco (`🎯 1 por vez`) no Gabarito Comentado (`index.html`, `app.js`, `style.css`)**
   - Adicionado o seletor `#result-attempt-switcher` (`.result-attempt-switcher` / `.result-attempt-pill`) em `renderExamResultView()` sempre que uma prova oficial tiver 2 ou mais tentativas registradas em `st.examHistory`, permitindo alternar em 1 clique entre tentativas anteriores (`Dia N • X/10 • ⏱️ MM:SS`) sem voltar ao Painel.
   - Adicionados o botão persistente **🎯 1 por vez** (`#btn-toggle-result-focus`, atalho **`V`** e preferência `appState.resultFocusMode`) e o paginador `#result-focus-pager` (`← Anterior` / `Próxima →`) via `applyResultFocusLayout()` e classe `.is-focus-hidden`, mantendo intactos **📋 Copiar visíveis**, **🎯 Treinar visíveis**, **📖 Abrir comentários** e **🖨️ Imprimir Gabarito** sobre todas as questões filtradas.

3. **`🎲 Novo sorteio` seguro em treinos em andamento, sanitização de histórico e resumo na importação de Save JSON (`index.html`, `app.js`)**
   - Adicionado o botão contextual **🎲 Novo sorteio** (`#btn-reshuffle-practice-exam`, protegido com confirmação em dois cliques via `setupTwoStepConfirm()`) na barra fixa do Simulado (`#view-exam`) para sessões de **Treino Livre** (`subject-practice`) e **Simulado Geral Misto** (`mixed-general-practice`), permitindo sortear novas questões mesmo quando há um rascunho parcial em andamento.
   - Adicionada filtragem defensiva de entradas inválidas em `st.examHistory` dentro de `loadState()` e criado o helper `getSaveSummaryLabel()` para exibir no toast de `importSaveFromText()` e `#btn-restore-backup` o resumo imediato do save carregado (`Dia N • X prova(s) no histórico • Y favorita(s)`).

---

## [2026-12-04 (Atualização 30)] — Fidelidade ao copiar dúvida do Histórico, consulta direta ao Glossário sem Auto-teste preso e Guia de Revisão em Modo Exercício sem viés

### Melhorias implementadas
1. **Fidelidade das alternativas embaralhadas ao copiar dúvida do `📜 Histórico de provas` (`app.js`)**
   - Atualizados os botões **💬 Copiar dúvida** (`data-action="copy-history-doubt"`) no Painel para carregar `data-history-index` e aplicar `entry.optionOrders[qIdx]` via `applyQuestionOptionOrder()` antes de chamar `buildSingleQuestionWhatsAppText()`.
   - Agora a letra (`A`–`D`) marcada pela aluna e o gabarito copiados para o WhatsApp correspondem exatamente à ordem exibida no Histórico e no Gabarito Comentado, em vez de reverter para as letras originais do banco de questões.

2. **Revelação imediata nas consultas direcionadas ao Glossário (`openGlossaryWithFilter`) (`app.js`)**
   - Incluído `#glossary-hide-answers` (**🙈 Auto-teste**) na limpeza de filtros de `openGlossaryWithFilter()`, garantindo que abrir o Glossário pelos botões contextuais **🔍 Ver tema** (feedback V/F) ou **🔍 Glossário** (Painel e Gabarito Comentado) exiba imediatamente resposta e explicação sem ficar oculto por um Auto-teste anterior.
   - Mantida a preservação da preferência **🙈 Auto-teste** quando o modal é aberto pelo botão geral **🔍 Glossário** do cabeçalho ou pelo atalho `/`.

3. **Embaralhamento real e consistente no `📖 Guia de Revisão` em `🙈 Modo exercício (sem gabarito)` (`index.html`, `app.js`)**
   - Criado o helper `applyStudyGuideExerciseOrder()` com cache por sessão (`studyGuideExerciseOrders`) integrado a `collectStudyGuideData()`, `buildStudyGuideText()` e `buildStudyGuidePrintHtml()`, eliminando o viés da letra `B` (~90% dos dados originais) nas listas de exercício do Guia de Revisão e mantendo idêntica a ordem das alternativas entre prévia, **📖 Copiar Exercícios**, **💾 Baixar Guia (.txt)** e **🖨️ Imprimir Guia**.
   - Adicionado o botão contextual **🔀 Reembaralhar** (`#btn-reshuffle-study-guide`) na barra do Guia de Revisão quando **🙈 Modo exercício (sem gabarito)** está ativo, permitindo sortear uma nova distribuição de alternativas a qualquer momento.

---

## [2026-12-04 (Atualização 29)] — Auto-teste sem viés no Glossário, baixa automática de erros V/F anteriores e fluidez no Simulado/Gabarito

### Melhorias implementadas
1. **Embaralhamento real das alternativas no Auto-teste de Provas do Glossário e preservação ao alternar `🔀 Embaralhar` (`app.js`)**
   - Atualizada `renderGlossaryResults()` na aba **📝 Provas já feitas** com **🙈 Auto-teste** ativo para aplicar `applyQuestionOptionOrder()` com ordem embaralhada em cada questão exibida, eliminando o viés da letra `B` nos dados originais (~90% das questões) e mantendo sincronizados os botões `A`–`D`, o gabarito revelado, a cópia sem spoiler (`📋 Copiar exercícios`), a impressão (`🖨️ Imprimir lista`) e as cópias de dúvida (`💬` e `💬 Copiar erros`).
   - Ajustado o listener de `#glossary-shuffle-practice` para atualizar apenas a visibilidade de `#btn-glossary-clear-filters`, evitando re-renderizar a lista e perder o placar/marcações de um Auto-teste em andamento.

2. **Baixa automática de erros V/F de dias anteriores na revisão diária e preservação de acordeões no Painel (`app.js`)**
   - Atualizada `handleFlashcardAnswer()` para marcar `st.resolvedVfErrors[currentCardId] = true` também no fluxo diário (`mode === 'daily'`) quando um cartão com erro de dia anterior (`cardErrorsToday === 0`) atinge a Caixa 2 com dois acertos seguidos, mantendo pendentes para reforço apenas os erros cometidos no dia atual.
   - Adicionado controle `openDashboardAccordions` com `data-accordion-id` estável em todos os acordeões `<details class="exam-history-details">` de `renderDashboard()` (e limpeza em `resetTransientStudyState()`), preservando abertos os blocos que a aluna estava consultando após fechar o Glossário ou retornar de uma atividade.

3. **Teclado seguro e produtivo no Simulado (`V` e `Enter`), aviso exato de marcadas (`🚩`) e busca por número no Gabarito (`index.html`, `app.js`)**
   - Interceptada a tecla **`Enter`** em rádios de `#exam-form` para impedir o envio acidental da prova e avançar para a próxima questão no modo **🎯 1 por vez**, além do novo atalho **`V`** em `#view-exam` para alternar **🎯 1 por vez** / **📄 Ver todas** (legenda atualizada em `index.html`).
   - Atualizada a confirmação de entrega no `#exam-form` quando há questões sinalizadas com **🚩 Revisar depois** para listar os números exatos (`Q2, Q5...`) no botão e no toast.
   - Indexado `Questão N` / `QN` em `card.dataset.searchText` dentro de `renderExamResultView()`, permitindo buscar diretamente pelo número da questão (ex.: `Q4`) em `#result-search-input`.

---

## [2026-11-30 (Atualização 28)] — Estabilidade do Avanço Rápido V/F, busca destacada no Gabarito, status no Histórico e cópia de erros do Auto-teste

### Melhorias implementadas
1. **Estabilidade do Avanço Rápido V/F ao abrir modais e status em tempo real no `📜 Histórico de provas` (`app.js`, `style.css`)**
   - Atualizada `pauseExamForModal()` para também executar `clearVfAutoAdvanceTimer()`, impedindo que o timer de avanço rápido (**⚡ Rápido: ON**) avance o cartão V/F em segundo plano enquanto a aluna consulta **🔍 Glossário** ou **📊 Relatório / Save**.
   - Atualizada a lista expansível de erros em **📜 Histórico de provas** dentro de `renderDashboard()` usando `collectPendingExamErrorKeySet()` para exibir em cada item o selo **⚠️ Pendente** ou **✅ Superado** (`.result-history-status-badge` + classe `.is-resolved` na borda lateral) e resumir no `<summary>` quantos erros seguem pendentes (`N pendente(s)` ou `todos superados ✅`).

2. **Busca inteligente no Gabarito Comentado com destaque (`<mark>`), abertura de comentários e atalhos (`index.html`, `app.js`, `style.css`)**
   - Criada `updateResultSearchHighlights()` integrada a `applyResultReviewFilter()` e `renderExamResultView()` para destacar em tempo real os termos digitados em `#result-search-input` dentro do enunciado, das alternativas (`.review-opt-text`) e da explicação (`.review-exp-text`), expandindo automaticamente comentários recolhidos quando a busca encontra correspondência apenas na explicação.
   - Adicionados atalhos diretos em `#result-search-input`: **`Enter`** salta e destaca a primeira questão encontrada e **`Esc`** limpa o campo de busca (ou desfoca quando vazio) para liberar os atalhos de navegação do gabarito.

3. **Cópia dos erros do Auto-teste no Glossário (`💬 Copiar erros`) e `Esc` inteligente na busca (`index.html`, `app.js`)**
   - Extraído o helper compartilhado `getGlossaryQuizWrongIndices()` e adicionado o botão contextual **💬 Copiar N erro(s)** (`#btn-glossary-copy-quiz-errors`, gerenciado por `updateGlossaryQuizScoreLabel()`) ao lado de **🎯 Treinar erros do Auto-teste**, permitindo copiar de uma vez para o WhatsApp (com a alternativa ou escolha V/F marcada pela aluna) apenas os itens errados no Auto-teste.
   - Adicionado tratamento da tecla **`Esc`** em `#glossary-search-input` para limpar a busca preenchida antes de fechar o modal `#dialog-glossary` no segundo `Esc`.

---

## [2026-11-30 (Atualização 27)] — Sincronização de Favoritas/Auto-teste, busca rápida no Gabarito Comentado e treino direto de erros no Histórico

### Melhorias implementadas
1. **Sincronização bidirecional de Favoritas (`⭐`) e botão `🔄 Zerar Auto-teste` no Glossário (`index.html`, `app.js`, `style.css`)**
   - Atualizada `syncVisibleStarButtons()` para manter as pílulas de `#result-question-nav` (classe `.is-starred`, `title` e `aria-label`) e `#exam-question-nav` (estrela `★` também durante o simulado) sincronizadas em tempo real, além de atualizar automaticamente o filtro ativo `⭐ Favoritas` no Gabarito tanto ao favoritar quanto ao desfavoritar pelo Glossário ou pelo botão individual `.btn-star-q`.
   - Adicionado o botão contextual **🔄 Zerar Auto-teste** (`#btn-glossary-reset-quiz`) na barra de ações do `#dialog-glossary` e extraído o helper `resetGlossaryAutoTestState()`, permitindo limpar as marcações, zerar o placar ao vivo e recolher todas as respostas do modo **🙈 Auto-teste** a qualquer momento sem perder a busca ou os filtros ativos.

2. **Busca rápida no Gabarito Comentado e status atual dos erros na revisão do Histórico (`index.html`, `app.js`, `style.css`)**
   - Adicionado o campo de busca `#result-search-input` (com atalho de teclado **`/`**) em `.result-review-controls` no **Gabarito Comentado**, filtrando em tempo real por enunciado, alternativas, explicação ou título de origem (sem acento via `normalizeSearchText()`) e integrando-se via `getActiveResultFilterSummary()` e `resetAllResultFilters()` aos filtros de status, Raio-X por frente, cópia visível, treino visível e impressão.
   - Adicionados selos de situação atual (`.result-history-status-badge`: **⚠️ Ainda pendente** ou **✅ Já superado**) nos erros ao abrir tentativas anteriores pelo **📜 Histórico de provas** ou **📚 Mapa das Provas** (`isHistoryReview`), mostrando na hora o que já foi vencido depois.

3. **Treino em 1 clique dos erros no Histórico (`🎯 Erros (N)`) e marcador de pendências no `📚 Mapa das Provas` (`app.js`, `style.css`)**
   - Adicionado o botão compacto **🎯 Erros (N)** (`practice-history-errors` / `openHistoryExamErrorsPractice()`) em cada prova com erros listada em **📜 Histórico de provas** no Painel, iniciando diretamente o treino livre focado apenas nas questões erradas daquela tentativa.
   - Adicionado o marcador visual `.has-error` (borda inferior em destaque + contagem de pendências no tooltip) nas pílulas de **📚 Mapa das Provas** em `renderDashboard()` sempre que a prova ainda possuir questões com erro pendente.

---

## [2026-11-30 (Atualização 26)] — Sincronização do Gabarito/Glossário, treino dos erros do Auto-teste e recorte rápido no Gabarito e Mapa V/F

### Melhorias implementadas
1. **Sincronização dos comentários no Gabarito e foco sem salto de rolagem no Glossário (`app.js`)**
   - Adicionado listener `toggle` em fase de captura em `#result-review-container` para manter o botão **📖 Abrir comentários** / **🙈 Recolher comentários** (`#btn-toggle-all-explanations`) sincronizado quando a aluna abre ou recolhe comentários individuais.
   - Corrigida a ordem de foco em `openGlossaryWithFilter()` usando `searchInput?.focus({ preventScroll: true })` antes do `scrollIntoView()`, evitando que o navegador role o modal de volta ao topo e oculte o cartão destacado com `📍 Selecionado`.

2. **Treino imediato dos erros do Auto-teste no Glossário (`index.html`, `app.js`)**
   - Adicionado o botão contextual **🎯 Treinar N erro(s) do Auto-teste** (`#btn-glossary-practice-quiz-errors`) em `#dialog-glossary` e atualizado `updateGlossaryQuizScoreLabel()` para contabilizar acertos e erros em tempo real no modo **🙈 Auto-teste** (tanto em **🃏 Cartões V/F** quanto em **📝 Provas já feitas**), limpando o estado ao re-renderizar ou ocultar respostas.
   - Ao clicar no botão, a aluna inicia diretamente uma sessão focada (`openCustomVfPractice` ou `openCustomExamPractice`, respeitando **🔀 Embaralhar**) apenas com os itens errados naquele Auto-teste, sem gastar tentativas nem alterar o progresso diário.

3. **Treino de questões visíveis no Gabarito Comentado e filtro de pendentes no Mapa V/F (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **🎯 Treinar visíveis (N)** (`#btn-practice-visible-result`) em `.result-review-controls` e extraído o helper `enrichQuestionForPractice()` (reutilizado por `renderExamResultView()`), permitindo praticar em modo treino livre exatamente as questões exibidas pelos filtros ativos do Gabarito (por exemplo: *⭐ Favoritas*, *🚩 Marcadas* ou recorte por frente no simulado misto).
   - Adicionado o botão **⚠️ Só pendentes (N)** (`toggle-vf-map-filter` / `.vf-map-filter-btn`) no cabeçalho de **🃏 Mapa dos 30 Cards V/F** no Painel, atenuando visualmente (`.vf-map-pill.is-dimmed`) os cards já dominados sem erro em tempo real e sem recolher o acordeão.

---

## [2026-11-30 (Atualização 25)] — Auto-teste V/F com placar e cópia sem spoiler no Glossário, limpeza de rascunhos de erros e ações rápidas no Histórico

### Melhorias implementadas
1. **Auto-teste completo (`🃏 Cartões V/F` + `📝 Provas já feitas`), placar ao vivo e cópia sem spoiler no Glossário (`app.js`, `style.css`)**
   - Corrigida `lastGlossaryExportText` em `renderGlossaryResults()` para respeitar **🙈 Auto-teste**: ao copiar a lista com Auto-teste ativo, respostas e explicações não vazam mais (`( ) V  ( ) F` nos cartões V/F e `[ ] A)`–`[ ] D)` nas provas), e `#btn-copy-glossary` alterna para **📋 Copiar exercícios** com toast contextual.
   - Adicionados botões interativos **👈 FALSO** e **VERDADEIRO 👉** (`.glossary-vf-options` / `.glossary-vf-opt`) nos cartões de **🃏 Cartões V/F** quando **🙈 Auto-teste** está ativo, destacando acerto/erro e abrindo `.glossary-reveal-details` automaticamente.
   - Adicionada `updateGlossaryQuizScoreLabel()` para exibir o placar ao vivo em `#glossary-count-label` (`• Auto-teste: X/Y acerto(s)`) e limpá-lo ao clicar em **🙈 Ocultar todos**.

2. **Sincronização do Mapa dos 30 Cards no Painel e limpeza de rascunhos órfãos em Treinos de Erros (`app.js`)**
   - Estendida `syncVisibleStarButtons()` para atualizar também os botões de favoritos do Painel e as pílulas `.vf-map-pill` em **🃏 Mapa dos 30 Cards V/F** (badge `★` e `title`) imediatamente ao favoritar ou desfavoritar dentro de **🎯 Pontos de atenção V/F** ou do Glossário.
   - Criadas `pruneDraftEntriesByValidKeys()` e `pruneResolvedErrorDrillDrafts()` (chamadas após `gradeAndShowExamResult()`, `gradeAndShowErrorDrillResult()` e `gradeAndShowPracticeResult()`), removendo chaves de questões já resolvidas e cronômetros residuais de `error-drill` e `mixed-error-drill`.

3. **Ações rápidas nos erros do Histórico de Provas e proteção de botões vazios no Gabarito (`app.js`, `style.css`)**
   - Adicionados botões compactos **🔍 Glossário**, **☆ Favoritar / ⭐ Favorita** e **💬 Copiar dúvida** (`.history-wrong-actions`) em cada questão errada listada em **📜 Histórico de provas** no Painel, com sincronização em tempo real dos favoritos e preservação da alternativa marcada pela aluna na cópia para o WhatsApp.
   - Atualizada `applyResultReviewFilter()` para desabilitar **📋 Copiar visíveis** (`#btn-copy-visible-result`) e **🖨️ Imprimir Gabarito** (`#btn-print-exam-result`) quando a combinação de filtros resultar em 0 questões visíveis.

---

## [2026-11-30 (Atualização 24)] — Estabilidade V/F e Gabarito, Auto-teste interativo em Provas no Glossário e Guia de Revisão por Frente

### Melhorias implementadas
1. **Estabilidade na fila V/F, observador do Gabarito e marcadores no mapa de navegação (`app.js`, `style.css`)**
   - Bloqueado e desabilitado o botão **🔀 Embaralhar** (`#btn-shuffle-vf`) enquanto `#vf-feedback-box` estiver visível (em `showCardFeedback()` e no handler de clique com `clearVfAutoAdvanceTimer()`), evitando embaralhar a fila durante a leitura da explicação ou conflitar com **⚡ Rápido: ON**.
   - Ajustada a ordem em `renderExamResultView()` para chamar `showView('view-exam-result')` antes de `applyResultReviewFilter('all')`, garantindo que `setupResultVisibilityObserver()` inicialize sobre os cartões já visíveis no DOM.
   - Adicionados marcadores visuais de questões **🚩 Marcadas na prova** (`.is-flagged`) e **⭐ Favoritadas** (`.is-starred` com badge `★`) nas pílulas de `#result-question-nav`, mantidos sincronizados em tempo real via `syncVisibleStarButtons()`, `#btn-star-wrong-questions` e cliques individuais.

2. **Auto-teste interativo com alternativas (`A`–`D`) em `📝 Provas já feitas` no Glossário (`app.js`, `style.css`)**
   - Atualizada `renderGlossaryResults()` para exibir as 4 alternativas (`A`–`D`) como botões clicáveis (`.glossary-quiz-options` / `.glossary-quiz-opt`) quando **🙈 Auto-teste** está ativo na aba **📝 Provas já feitas**.
   - Ao escolher uma alternativa, o botão selecionado recebe destaque imediato (`.is-chosen-correct` ou `.is-chosen-wrong` + `.is-revealed-correct` na opção correta) e o bloco de gabarito e comentário (`.glossary-reveal-details`) abre automaticamente com `#btn-glossary-toggle-reveals` sincronizado (limpando as marcações temporárias ao clicar em **🙈 Ocultar todos**).

3. **Filtro por frente no `📖 Guia de Revisão` (`index.html`, `app.js`, `style.css`)**
   - Adicionada a barra de filtro por frente (`#report-guide-subject-bar`: **Todas**, **Química**, **Biologia**, **Física**) na aba **📖 Guia de Revisão** do modal `#dialog-report`.
   - Integrada a seleção de frente (`studyGuideSubject`) a `collectStudyGuideData()`, `getStudyGuideScopeMeta()`, `buildStudyGuideText()`, `buildStudyGuidePrintHtml()`, pré-visualização em `updateReportTextarea()`, cópia, download `.txt` (com sufixo da frente no nome do arquivo) e impressão/PDF.

---

## [2026-11-30 (Atualização 23)] — Integração Painel/V/F ↔ Glossário, Auto-teste em lote com atalhos e clareza no Gabarito/Simulado

### Melhorias implementadas
1. **Integração direta ao Glossário no Painel/Feedback V/F e blindagem de cronômetro (`app.js`)**
   - Atualizado o botão **🔍 Ver tema** (`#btn-vf-open-glossary`) no feedback dos flashcards V/F para passar `highlightCardId: card.id` a `openGlossaryWithFilter()`, destacando com `📍 Selecionado` e rolando até o cartão recém-respondido.
   - Adicionado o botão **🔍 Glossário** dentro dos acordeões **🎯 Pontos de atenção V/F** (`inspect-vf-card`) e **🧠 Pendências de Prova** (`inspect-exam-question`) no Painel (`renderDashboard()`), permitindo abrir o cartão V/F destacado ou buscar o tema da questão pendente diretamente no `#dialog-glossary`.
   - Zerado `examPausedByDialog = false` antes de fechar `#dialog-glossary` em `#btn-glossary-practice-vf` e `#btn-glossary-practice-exams`, impedindo que `resumeExamAfterModal()` reative o cronômetro de um simulado anterior ao iniciar um treino personalizado pelo Glossário.

2. **Auto-teste em lote (`👁️ Revelar todos`) e atalhos de teclado no Glossário (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão dinâmico **👁️ Revelar todos** / **🙈 Ocultar todos** (`#btn-glossary-toggle-reveals` + `updateGlossaryRevealAllBtn()`) na barra de ações do `#dialog-glossary` quando **🙈 Auto-teste** está ativo, mantendo-se sincronizado mesmo ao abrir ou recolher cartões individuais (listener `toggle` em captura em `#glossary-results-list`).
   - Adicionados atalhos de teclado dentro do `#dialog-glossary` (com legenda `.glossary-keyboard-hint`): **`/`** foca e seleciona a busca; fora de campos de texto, **`1`** seleciona *Cartões V/F*, **`2`** seleciona *Provas já feitas* e **`H`** alterna *🙈 Auto-teste*.

3. **Destaque de superação no Gabarito, status `🚩 Marcada` no Simulado `1 por vez` e rótulo contextual no Guia (`app.js`, `style.css`)**
   - Adicionado o resumo de superação `#result-overcame-summary` (`.result-overcame-summary`) no topo do **Gabarito Comentado** (`renderExamResultView()`) celebrando quantas pendências anteriores foram vencidas na tentativa atual (`🎯 Você superou X pendência(s) nesta tentativa!`).
   - Extraído o helper `updateExamFocusPositionLabel()` compartilhado entre `applyExamFocusLayout()` e `updateExamNavAndProgress()`, passando a exibir **`• 🚩 Marcada`** no paginador `#exam-focus-pos` do modo **🎯 1 por vez** sempre que a questão em foco estiver sinalizada para revisão.
   - Atualizado dinamicamente o rótulo de `#btn-copy-study-guide` em `updateReportTextarea()` (e seu toast de confirmação) para diferenciar **📖 Copiar Exercícios (sem gabarito)** quando **🙈 Modo exercício** estiver ativo de **📖 Copiar Guia (sem JSON)**.

---

## [2026-11-30 (Atualização 22)] — Estabilidade de estado, barra/atalho no Avanço Rápido V/F e revisão de questões marcadas no Gabarito

### Melhorias implementadas
1. **Estabilidade ao importar/restaurar/zerar save e destaque direto do card no Glossário (`app.js`, `style.css`)**
   - Criada a função `resetTransientStudyState()` e aplicada antes de retornar ao painel em `importSaveFromText()`, `resetRestoreBackupConfirm` e `resetAllConfirm`, impedindo que `showView()` grave o cronômetro de uma prova anterior sobre o estado recém-carregado/zerado ou tente retomar a prova antiga ao fechar o modal.
   - Atualizada `openGlossaryWithFilter()` para receber `highlightCardId` ao inspecionar uma pílula do **🃏 Mapa dos 30 Cards V/F**, priorizando e destacando o cartão clicado em `renderGlossaryResults()` com `.is-target-card`, selo `📍 Selecionado` e rolagem automática até o item dentro de `#glossary-results-list`.

2. **Barra visual + atalho `A` para o Avanço Rápido V/F e atalho `/` para o Glossário (`index.html`, `app.js`, `style.css`)**
   - Adicionada a barra de contagem regressiva `#vf-autoadvance-bar` (`.vf-autoadvance-fill.is-running`, 950ms) no topo de `#vf-feedback-box` quando **⚡ Rápido: ON** dispara após um acerto, sendo ocultada imediatamente por `clearVfAutoAdvanceTimer()` se a aluna interagir com qualquer ação.
   - Adicionado o atalho de teclado **`A`** em `#view-flashcards` (tanto na pergunta quanto no feedback) para alternar `⚡ Rápido: OFF / ON` sem usar o mouse, além do atalho **`/`** no Painel (`#view-dashboard`) para abrir o **🔍 Glossário** instantaneamente.

3. **Preservação e filtro de questões marcadas (`🚩 Marcada na prova`) no Gabarito Comentado (`index.html`, `app.js`, `style.css`)**
   - Criada `collectActiveExamFlaggedStarKeys()` para capturar, antes de `clearExamDraftState()`, quais questões estavam sinalizadas com `🚩 Revisar depois` ao entregar simulados oficiais, treinos de erros ou treinos livres (persistindo `flaggedQuestionKeys` também em `st.examHistory`).
   - Adicionados o selo **🚩 Marcada na prova** (`.result-flagged-badge`) nos cartões do **Gabarito Comentado** (`renderExamResultView()` e `openHistoryExamResult()`) e o filtro dinâmico **🚩 Marcadas (N)** (`#btn-filter-flagged`, atalho **`4`**), integrado ao Raio-X por frente, cópia das visíveis e impressão.

---

## [2026-11-30 (Atualização 21)] — Estabilidade ao trocar de prova, Avanço Rápido V/F e Mapa dos 30 Cards no Painel

### Melhorias implementadas
1. **Estabilidade do cronômetro ao trocar de prova, rastreabilidade no Glossário impresso e atalho `G` no Gabarito (`index.html`, `app.js`)**
   - Atualizada `renderExamView()` para persistir o tempo decorrido (`persistExamDraftTimer()`), parar o cronômetro anterior e cancelar `examAutoAdvanceTimer` / estados residuais de modal sempre que um novo simulado ou treino for iniciado diretamente a partir de uma prova em andamento (como via Glossário).
   - Atualizada `buildGlossaryPrintHtml()` para usar `formatGuideExamPrefix()`, preservando a numeração original (`• QN`) nas questões de prova impressas pelo Glossário, e atualizada `buildExamErrorsWhatsAppText()` para incluir `💡 Comentário` em cada questão copiada em lote via **💬 Copiar N erro(s) p/ dúvida**.
   - Adicionado o atalho de teclado **`G`** no **Gabarito Comentado** (`#view-exam-result`) para abrir o Glossário na questão em foco (`.btn-glossary-from-q`), com legenda atualizada em `.result-keyboard-hint`.

2. **⚡ Avanço Rápido Opcional nos Flashcards V/F (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão persistente **⚡ Rápido: OFF / ON** (`#btn-vf-fast-advance` / `appState.vfAutoAdvance`, normalizado em `loadState()` e sincronizado em restaurações/resets) no cabeçalho de `#view-flashcards`.
   - Quando ativado, avança automaticamente para o próximo cartão (~950ms) apenas nos **acertos**, mantendo a pausa obrigatória com explicação aberta nos **erros** e cancelando o avanço imediatamente via `clearVfAutoAdvanceTimer()` se a aluna interagir com `↩️ Desfazer`, `💡 Ver Explicação`, `🔍 Ver tema`, `☆ Favoritar`, `💬 Copiar dúvida` ou mudar de tela.

3. **🃏 Mapa dos 30 Cards V/F por Caixa Leitner no Painel (`app.js`, `style.css`)**
   - Adicionado em cada matéria do Dashboard (`renderDashboard()`) o acordeão recolhível **🃏 Mapa dos 30 Cards V/F** com contagem por nível (`C0`, `C1`, `✅`) e grade responsiva `.vf-map-grid` de pílulas `1`–`30` coloridas por caixa (`.is-box-0`, `.is-box-1`, `.is-box-2`), destaque de erro pendente (`.has-error`) e estrela (`★`).
   - Adicionada a ação `inspect-vf-card` para abrir diretamente o cartão clicado no `#dialog-glossary` já filtrado pela frente e pelo tópico correspondente.

---

## [2026-11-30 (Atualização 20)] — Rastreabilidade no Guia/WhatsApp, atalho direto ao Glossário e produtividade no Simulado/Gabarito

### Melhorias implementadas
1. **Rastreabilidade de questões no Guia de Revisão, cópias de dúvida completas e limpeza pós-impressão (`app.js`)**
   - Adicionado o helper `formatGuideExamPrefix()` para preservar a numeração original (`• QN`) das questões de prova em `buildStudyGuideText()` e `buildStudyGuidePrintHtml()` (tanto nas seções por frente quanto em *Outras Favoritas*), mantendo a referência exata ao copiar, baixar `.txt` ou imprimir/salvar em PDF.
   - Atualizada `buildSingleQuestionWhatsAppText()` para incluir sempre `💡 Comentário` (inclusive quando a aluna acerta uma questão e usa `💬 Copiar dúvida`), padronizando com `buildSingleVfCardWhatsAppText()`.
   - Adicionada limpeza automática de `#print-study-guide-area` no evento `afterprint` para evitar acúmulo residual no DOM após imprimir ou cancelar impressão.

2. **Acesso direto ao Glossário a partir do Feedback V/F e do Gabarito Comentado (`index.html`, `app.js`)**
   - Implementados `openGlossaryWithFilter()`, `extractTopicSearchQuery()` e `extractQuestionGlossaryQuery()` para abrir o `#dialog-glossary` já filtrado pela frente da questão/cartão e com palavra-chave científica relevante (com fallback automático para manter a frente filtrada caso o termo não retorne resultados).
   - Adicionado o botão **🔍 Ver tema** (`#btn-vf-open-glossary`, atalho **`G`**) no `#vf-feedback-box` (com legenda atualizada em `#vf-keyboard-hint`) e o botão compacto **🔍 Glossário** (`.btn-glossary-from-q`) no cabeçalho de cada questão de `.review-q-card` em `renderExamResultView()`.

3. **Atalhos de riscar/navegar no Simulado e barra de filtro/atalhos ativos no Gabarito Comentado (`index.html`, `app.js`, `style.css`)**
   - Adicionados atalhos de teclado no **Simulado** (`#view-exam`): **`Shift+A`–`D`** / **`Shift+1`–`4`** para riscar ou restaurar alternativas descartadas (`.btn-eliminate-opt`) e **`M`** para saltar entre questões marcadas para revisar (`🚩`), com legenda atualizada em `.exam-keyboard-hint`.
   - Adicionado o indicador dinâmico `#result-filter-status` em `applyResultReviewFilter()` (exibindo o filtro combinado ativo, contagem visível e botão rápido **🔄 Mostrar todas**), além de novos atalhos na questão em foco do **Gabarito Comentado** (`#view-exam-result`): **`E`** (abrir/recolher comentário), **`F`** (favoritar/desfavoritar) e **`D`** (copiar dúvida).

---

## [2026-11-30 (Atualização 19)] — Fidelidade de tempo/referências, Guia de Revisão em Modo Exercício e Gabarito navegável

### Melhorias implementadas
1. **Fidelidade de estado no Desfazer V/F, Refazer Treinos e referência original de questões (`app.js`)**
   - Preservado `vfSessionStats.startedAt` no snapshot e na restauração do botão **↩️ Desfazer** (`#btn-undo-vf` em `handleFlashcardAnswer()`), garantindo que a duração da sessão (`⏱️ MM:SS`) não desapareça no resumo final após desfazer um cartão.
   - Generalizada a preservação de `appState.examDraftOrders` no botão **🔁 Refazer este treino** de `renderExamResultView()` para todos os treinos baseados em `_practiceKey` (incluindo *⭐ Questões Favoritas* e *Treino pelo Glossário*).
   - Propagado `_sourceNumber` em `collectCompletedExamPoolBySubject()`, `collectStarredQuestions()`, `renderGlossaryResults()` e `wrongQuestionsForPractice`, além de criado o helper `formatQuestionSourceSuffix()` para exibir a numeração original (`orig. QN`) no Gabarito Comentado, impressão e cópias de dúvida para o WhatsApp.

2. **🙈 Modo Exercício (sem gabarito) no Guia de Revisão para estudo ativo e impressão (`index.html`, `app.js`, `style.css`)**
   - Adicionado o toggle **🙈 Modo exercício (sem gabarito)** (`#report-guide-hide-answers`) em `#report-guide-scope-bar` dentro do modal `#dialog-report`.
   - Atualizadas `buildStudyGuideText()` e `buildStudyGuidePrintHtml()` (além de `updateReportTextarea()` e `#btn-download-study-guide`) para ocultar gabaritos e explicações quando o modo exercício estiver ativo, gerando cartões V/F com `( ) V  ( ) F` e alternativas com `[ ]` / `☐` prontos para resolver antes de conferir.

3. **Navegação ativa no Gabarito Comentado e favoritar erros em lote (`index.html`, `app.js`, `style.css`)**
   - Adicionado destaque da questão em foco (`.is-current` com `aria-current="location"`) nas pílulas de `#result-question-nav` via `setCurrentResultPill()` e `setupResultVisibilityObserver()` (com desconexão automática em `showView()`), além de novos atalhos de teclado no Gabarito Comentado: `[` / `←` e `]` / `→` para navegar entre as questões visíveis (`navigateResultToStep()`) e `P` para imprimir o gabarito.
   - Adicionado o botão dinâmico **⭐ Favoritar N erro(s)** (`#btn-star-wrong-questions` + `updateStarWrongQuestionsBtn()`) no cabeçalho do Gabarito Comentado para marcar de uma vez todas as questões erradas ainda não favoritadas da tentativa.

---

## [2026-11-29 (Atualização 18)] — Treino Livre por frente, backup automático de segurança, tempo/cópia no V/F e atalhos no Gabarito

### Melhorias implementadas
1. **Estado vazio no Gabarito, preservação de rascunho em Favoritas e backup automático anti-reset (`index.html`, `app.js`, `style.css`)**
   - Adicionado o aviso `#result-filter-empty` com o botão **🔄 Limpar filtros do gabarito** (`#btn-clear-result-filters`) em `applyResultReviewFilter()`, exibido quando a combinação de filtro por frente (Raio-X) e status (*Apenas Erros* / *⭐ Favoritas*) retorna 0 questões.
   - Atualizada `openCustomExamPractice()` com suporte a `preserveDraft` e atualizada `openStarredExamPractice()` + `renderGlobalDaySummary()` para preservar o progresso parcial em `mixed:starred-questions-practice` (enquanto o conjunto de favoritas não mudar), exibindo **📝 Continuar Favoritas (X/Y)** na barra mista, além de sincronizar `#btn-star-vf` via `syncVisibleStarButtons()`.
   - Adicionado backup automático em `localStorage` (`BACKUP_STORAGE_KEY` via `savePreActionBackup()`) antes de **🗑️ Zerar Todo o Progresso** ou importar um save JSON, liberando o botão de confirmação em dois cliques **↩️ Restaurar estado anterior (backup automático)** (`#btn-restore-backup`) no `#dialog-report`.

2. **🎲 Treino Livre por Frente (Sem Spoiler) nos cards de Química, Biologia e Física (`app.js`)**
   - Implementada `openSubjectCompletedPractice(subjKey, forceFresh)` e integrada aos cards de cada matéria em `renderDashboard()` sempre que houver ao menos 1 prova concluída na frente, sorteando até 10 questões apenas das provas já feitas naquela matéria (priorizando erros pendentes e evitando spoiler das provas futuras).
   - Suporte completo a retomada de rascunho (`📝 Continuar Treino Livre (X/Y)`), cronômetro, eliminação de alternativas (`✂️`), embaralhamento persistido de opções, baixa automática em `resolvedExamErrors` / `practiceWrongErrors` e botão **🎲 Sortear novo Treino Livre** no resultado (sem comparação falsa com histórico via `_skipComparison`).

3. **Duração e cópia de erros na conclusão V/F + atalhos de teclado no Gabarito Comentado (`index.html`, `app.js`, `style.css`)**
   - Adicionado o campo `startedAt` em `createEmptyVfSessionStats()` para exibir o tempo total da sessão (`⏱️ MM:SS`) no resumo final dos flashcards V/F em `renderCurrentFlashcard()`, além do botão **💬 Copiar N erro(s) p/ dúvida** (`#btn-copy-vf-session-errors`) para enviar ao WhatsApp todos os cartões errados na sessão recém-terminada.
   - Adicionados atalhos de teclado no **Gabarito Comentado** (`#view-exam-result`): `1` = *Todas*, `2` = *Apenas Erros*, `3` = *⭐ Favoritas* e `C` = *Abrir/Recolher comentários*, acompanhados da legenda `.result-keyboard-hint`.

---

## [2026-11-29 (Atualização 17)] — Precisão na cópia de dúvidas, Glossário embaralhado/imprimível e Desafio Misto V/F

### Melhorias implementadas
1. **Correções de precisão na cópia de dúvidas, filtros do Gabarito e Pontos de Atenção V/F completos (`app.js`, `style.css`)**
   - Atualizada `getPendingExamErrorQuestions()` para preservar `_sourceNumber` e `_sourceExamId`, e ajustada `buildSingleQuestionWhatsAppText()` junto ao listener `copy-exam-doubt` do Painel para exibir o número real da questão (em vez de sempre `Q1`) e evitar repetir o título da prova.
   - Movida `applyResultReviewFilter('all')` em `renderExamResultView()` para depois da montagem de `#result-subject-breakdown` e dos cartões `.review-q-card`, além de marcar as pílulas fora do filtro ativo em `#result-question-nav` com `.is-filtered-out`.
   - Removido o corte fixo de 5 itens em `🎯 Pontos de atenção V/F` dentro de `renderDashboard()`, exibindo todos os cartões com erro acumulado na lista rolável (com pendências priorizadas no topo).

2. **Glossário com treino embaralhado e impressão limpa + cópia das questões visíveis no Gabarito (`index.html`, `app.js`)**
   - Adicionado o controle **🔀 Embaralhar** (`#glossary-shuffle-practice`, integrado ao `#btn-glossary-clear-filters`) para variar a ordem ao iniciar **🎯 Treinar estes cards** ou **🧠 Treinar estas questões** pelo `#dialog-glossary`.
   - Adicionado o botão **🖨️ Imprimir lista** (`#btn-print-glossary` + `buildGlossaryPrintHtml()`) no Glossário para imprimir ou salvar em PDF os cartões V/F ou questões filtradas (respeitando **🙈 Auto-teste** para gerar folha de exercícios sem gabarito e retomando o cronômetro no `afterprint` se aberto durante uma prova).
   - Adicionado o botão **📋 Copiar visíveis** (`#btn-copy-visible-result` + `buildVisibleResultReviewText()`) no **Gabarito Comentado** para copiar de uma vez apenas as questões exibidas pelo filtro ativo (como erros de uma frente ou ⭐ Favoritas).

3. **🃏 Desafio Misto V/F (15 cards das 3 frentes) na barra de revisão mista (`app.js`)**
   - Implementados `openMixedVfChallenge()` e o botão **🃏 Desafio Misto V/F (15)** em `renderGlobalDaySummary()`, sorteando até 15 cartões equilibrados entre Química, Biologia e Física (priorizando erros pendentes e cartões ainda não dominados, com progresso diário preservado e baixa real em `resolvedVfErrors` ao dominar na Caixa 2).
   - Atualizada a tela de conclusão de `isCustomMode` em `renderCurrentFlashcard()` para exibir cabeçalho específico e o botão **🃏 Sortear novo Desafio Misto V/F** ao concluir o desafio.

---

## [2026-11-29 (Atualização 16)] — Baixa real de erros em provas, filtro clicável por frente no Raio-X e ações rápidas no V/F e Glossário

### Melhorias implementadas
1. **Baixa real de erros em provas oficiais, sincronização do cronômetro ao voltar e impressão com Raio-X (`app.js`, `style.css`)**
   - Atualizada `gradeAndShowExamResult()` para marcar `st.resolvedExamErrors[qKey] = true` quando a aluna acerta uma questão em prova oficial, dando baixa efetiva de pendências herdadas de tentativas anteriores no Painel, no Guia de Revisão e no Glossário.
   - Corrigida a ordem no listener de `#btn-back-from-exam` (`showView('view-dashboard')` antes de `renderDashboard()`), garantindo que `persistExamDraftTimer()` salve o tempo decorrido antes de atualizar os botões de rascunho no Painel.
   - Adicionado o resumo de **Raio-X por frente** (`.print-guide-breakdown`) e o filtro de frente ativo no cabeçalho gerado por `buildExamResultPrintHtml()` ao imprimir ou salvar o Gabarito Comentado em PDF.

2. **Filtro interativo por frente no Raio-X do Gabarito Misto e atalho `N` no Simulado (`index.html`, `app.js`, `style.css`)**
   - Transformados os chips de `#result-subject-breakdown` em botões clicáveis (`activeResultSubjectFilter` em `applyResultReviewFilter()`) para filtrar questões de **Química**, **Biologia** ou **Física** em conjunto com os filtros *Todas*, *Apenas Erros* e *⭐ Favoritas* (com suporte na impressão e limpeza automática ao saltar via `#result-question-nav`).
   - Adicionado o atalho de teclado **`N`** no Simulado (`#view-exam`) para saltar diretamente para a próxima questão em branco (`#exam-jump-unanswered`), com legenda atualizada em `.exam-keyboard-hint`.

3. **Cópia rápida de dúvida (`💬`) no Glossário e favoritar (`☆ / ⭐` e `B`) direto no card V/F (`app.js`, `style.css`)**
   - Adicionado o botão compacto **💬** (`.btn-copy-glossary-item`) em cada cartão V/F e questão de prova listada em `renderGlossaryResults()`, copiando a dúvida formatada para o WhatsApp em 1 clique via `buildSingleVfCardWhatsAppText()` / `buildSingleQuestionWhatsAppText()`.
   - Adicionado o botão **☆ / ⭐** (`.btn-star-vf-card`) no cabeçalho da face frontal do cartão V/F em `renderCurrentFlashcard()` (com suporte ao atalho **`B`** também antes de responder), sincronizado em tempo real via `syncVisibleStarButtons()` (que também re-aplica o filtro `⭐ Favoritas` no Gabarito quando um item é desfavoritado).

---

## [2026-11-29 (Atualização 15)] — Raio-X por frente no gabarito misto, Guia de Revisão sem duplicação e ações diretas no Painel

### Melhorias implementadas
1. **Raio-X por frente no Gabarito Misto, impressão do Gabarito Comentado e correção do cronômetro (`index.html`, `app.js`, `style.css`)**
   - Adicionado `collectResultSubjectStats()` para exibir o bloco `#result-subject-breakdown` no topo do **Gabarito Comentado** (`renderExamResultView()`) com a pontuação e o percentual de acertos por matéria (`Química`, `Biologia`, `Física`) sempre que o simulado ou treino envolver 2 ou mais frentes.
   - Adicionado o botão **🖨️ Imprimir Gabarito** (`#btn-print-exam-result` + `buildExamResultPrintHtml()`) no cabeçalho do Gabarito Comentado, gerando impressão limpa das questões visíveis (respeitando o filtro ativo *Todas*, *Apenas Erros* ou *⭐ Favoritas*).
   - Corrigida a retomada prematura do cronômetro ao clicar em **🖨️ Imprimir Guia** (`#btn-print-study-guide`): adicionado `examPausedForPrint` com retomada apenas no evento `afterprint` quando o modal houver pausado uma prova em andamento.

2. **Guia de Revisão sem duplicação de itens e filtro de escopo (`index.html`, `app.js`, `style.css`)**
   - Extraído o helper compartilhado `collectStudyGuideData(scope)` consumido por `buildStudyGuideText()` e `buildStudyGuidePrintHtml()`, evitando que cartões V/F ou questões de prova que sejam simultaneamente erro pendente e **⭐ Favorita** sejam repetidos duas vezes (marcando-os com `⭐` na própria frente e listando no bloco final apenas as favoritas adicionais).
   - Adicionada a barra de escopo `#report-guide-scope-bar` na aba **📖 Guia de Revisão** do modal `#dialog-report` (**Tudo (Erros + ⭐)**, **⚠️ Só Erros** e **⭐ Só Favoritas**), aplicada em tempo real na pré-visualização, na cópia sem JSON (`#btn-copy-study-guide`), no download `.txt` (`#btn-download-study-guide`) e na impressão (`#btn-print-study-guide`).

3. **Ações rápidas nos acordões do Painel e proteção contra reinício acidental dos 30 V/F (`app.js`, `style.css`)**
   - Adicionados botões diretos de **☆ Favoritar / ⭐ Favorita** e **💬 Copiar dúvida** (`.attention-card-actions`) dentro dos itens expansíveis de **🎯 Pontos de atenção V/F** e **🧠 Pendências de Prova** em `renderDashboard()` (com suporte a `includeUserChoice` em `buildSingleVfCardWhatsAppText()` e atualização imediata da barra mista via `renderGlobalDaySummary()`), além de remover o corte fixo de 6 pendências de prova.
   - Adicionada confirmação em dois cliques (janela de 4 segundos, `data-needs-confirm="true"`) no botão **🔄 Revisar 30 V/F Novamente** quando os 30 cartões da frente já estiverem dominados (`vfDone === true`), evitando reiniciar o deck por toque acidental.

---

## [2026-11-29 (Atualização 14)] — Dúvida nos Flashcards V/F, evolução no Gabarito, Guia de Revisão imprimível e correções de estado

### Melhorias implementadas
1. **Estabilidade de estado e navegação nos simulados e treinos V/F (`app.js`)**
   - Preservados `_origOptions` e `_origCorrect` em `applyQuestionOptionOrder()` (e restaurados em rascunhos legados dentro de `renderExamView()`), eliminando o duplo embaralhamento das alternativas ao clicar em **🔁 Refazer este treino**.
   - Preservada a posição da questão atual (`examCurrentIndex`) ao alternar do Modo Foco (`🎯 1 por vez`) de volta para `📄 Ver todas` em `#btn-toggle-exam-focus`, rolando para a questão em foco antes de reativar o `IntersectionObserver`.
   - Atualizada `handleFlashcardAnswer()` para também dar baixa em `resolvedVfErrors` quando cartões com erros acumulados são dominados até a Caixa 2 em sessões de `openCustomVfPractice()` (Glossário e ⭐ Favoritas V/F), além de diferenciar `(revisão extra)` e `🔄 Continuar Revisão Extra` no Dashboard em `renderDashboard()`.

2. **Cópia de dúvida nos Flashcards V/F e comparativo de evolução no Gabarito (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **💬 Copiar dúvida** (`#btn-copy-vf-doubt` + `buildSingleVfCardWhatsAppText()`) no feedback dos flashcards V/F para enviar afirmação, resposta marcada, gabarito e explicação formatados para o WhatsApp, junto aos atalhos de teclado **`D`** (copiar dúvida) e **`B`** (favoritar `☆ / ⭐`) com legenda atualizada em `#vf-keyboard-hint`.
   - Adicionados `getExamScoreComparisonNote()` e `collectPendingExamErrorKeySet()` para exibir no **Gabarito Comentado** (`renderExamResultView()`) o comparativo com tentativas anteriores da mesma prova (`🏆 Novo recorde`, `📈 Evolução` etc.) e o selo **🎯 Erro superado!** nas questões acertadas que estavam pendentes por erro anterior.

3. **Visualização, download (`.txt`) e impressão limpa do Guia de Revisão (`index.html`, `app.js`, `style.css`)**
   - Adicionadas as abas `#report-preview-tabs` (**📊 Relatório + Save (WhatsApp)** / **📖 Guia de Revisão (Erros + ⭐)**) no modal `#dialog-report` para visualizar o guia limpo diretamente na tela antes de copiar (mantendo `#btn-copy-report` sempre copiando o relatório completo com JSON).
   - Adicionados os botões **💾 Baixar Guia (.txt)** (`#btn-download-study-guide`) e **🖨️ Imprimir Guia** (`#btn-print-study-guide` + `buildStudyGuidePrintHtml()` + `#print-study-guide-area` com regras `@media print`) para gerar um caderno de estudos limpo pronto para imprimir ou salvar em PDF.

---

## [2026-11-27 (Atualização 13)] — Embaralhamento real das alternativas, favorita durante o simulado e Guia de Revisão limpo

### Melhorias implementadas
1. **Embaralhamento real e persistido das alternativas (`A`–`D`) nos simulados e treinos (`app.js`)**
   - Eliminado o viés posicional das questões (onde cerca de 90% dos gabaritos originais estavam na letra `B`), embaralhando as opções via `applyQuestionOptionOrder()` e persistindo a ordem em `appState.examDraftOptionOrders` (normalizado em `loadState()` e limpo em `clearExamDraftState(draftKey, true)` / `advanceToNextDay()`).
   - Salvo `optionOrders` em cada registro de `st.examHistory` dentro de `gradeAndShowExamResult()`, garantindo reprodução fiel das letras e alternativas no **Gabarito Comentado** (`openHistoryExamResult()`), no resumo de erros de **📜 Histórico de provas** (`renderDashboard()`), na eliminação de alternativas (`✂️`), no **🧹 Limpar marcações** e na cópia de dúvidas (`💬 Copiar dúvida`), com retrocompatibilidade total para históricos e rascunhos legados.

2. **Favoritar questões direto durante o Simulado (`☆ / ⭐`) e sincronização de erros no Glossário (`index.html`, `app.js`)**
   - Adicionado o botão **☆ / ⭐** (`.btn-star-exam-q`) no cabeçalho de cada questão em `renderExamView()` (com suporte ao atalho de teclado **`F`** e legenda `.exam-keyboard-hint` atualizada), compartilhando a chave unificada `getExamQuestionStarKey()` e sincronizando em tempo real via `syncVisibleStarButtons()` com o Gabarito, Glossário, Painel e Relatório.
   - Atualizada a aba **📝 Provas já feitas** de `renderGlossaryResults()` para considerar também `st.practiceWrongErrors`, exibindo corretamente questões erradas em treinos livres como `⚠️ Erro pendente` nos filtros *Só com erros* e *Erro pendente*.

3. **Guia de Revisão limpo (sem JSON) no Relatório e média geral por frente no Painel (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **📖 Copiar Guia de Revisão (Erros + ⭐, sem JSON)** (`#btn-copy-study-guide` / `buildStudyGuideText()`) no modal `#dialog-report`, gerando um caderno de estudos organizado com erros V/F pendentes, questões de prova pendentes e itens favoritados (com gabarito e macetes, sem o bloco técnico de save).
   - Adicionada a linha **Média geral na frente** (`📈 X,X/10`) no `.step-box` de cada matéria em `renderDashboard()` sempre que houver provas realizadas na respectiva frente.

---

## [2026-11-27 (Atualização 12)] — Atalhos de Favoritas no painel, reforço imediato da sessão V/F e precisão no simulado

### Melhorias implementadas
1. **Favoritas (⭐) acessíveis direto no Painel, filtro no Gabarito e sincronização com o Glossário (`index.html`, `app.js`)**
   - Adicionados na barra **🌐 Revisão mista (3 frentes)** do Dashboard (`#global-day-summary`) os atalhos diretos **⭐ Favoritas V/F (N)** (`openStarredVfPractice()`) e **⭐ Questões Favoritas (N)** (`openStarredExamPractice()`), permitindo treinar em 1 clique os itens favoritados sem precisar abrir o modal do Glossário.
   - Adicionado o filtro **⭐ Favoritas (N)** (`#btn-filter-starred`) no cabeçalho do **Gabarito Comentado** (`#view-exam-result`), com atualização automática do contador via `updateResultStarredFilterCount()` e sincronização bidirecional dos botões `☆ / ⭐` via `syncVisibleStarButtons()`.
   - Adicionado o botão **🧹 Limpar filtros** (`#btn-glossary-clear-filters`) no `#dialog-glossary` (exibido quando há busca, filtro por frente ou opções marcadas) e atualização do Dashboard ao fechar o Glossário.

2. **Reforço imediato dos erros da sessão V/F e preservação de erros novos do Treino Livre (`app.js`)**
   - Adicionado o botão **🎯 Reforçar N erro(s) desta sessão** (`#btn-go-to-session-errors-now`) na tela de conclusão dos Flashcards V/F sempre que houver erros na sessão recém-terminada, abrindo `openCustomVfPractice()` apenas com aqueles cartões (preservando o progresso diário).
   - Adicionado `st.practiceWrongErrors` (normalizado em `loadState()` com retrocompatibilidade) para registrar questões erradas durante sessões de **Treino Livre** (`🔁 Refazer`, `🎲 Simulado Geral Misto` ou `🔍 Treino pelo Glossário`), integrando-as a `getPendingExamErrorQuestions()` e dando baixa automática ao acertar posteriormente.

3. **Foco sincronizado no Simulado, atalho `C` para limpar resposta e ritmo por questão no resultado (`index.html`, `app.js`)**
   - Adicionado listener `focusin` em `#exam-questions-container` para manter `examCurrentIndex` e a pílula ativa sincronizados ao navegar com `Tab` no modo *"📄 Ver todas"*, além do atalho **`C`** para limpar a resposta da questão atual (`↺ Limpar`) e atualização da legenda `.exam-keyboard-hint`.
   - Adicionado o ritmo médio por questão (`~Xs/Q` ou `~Xm YYs/Q`) junto ao tempo total no resumo do **Gabarito Comentado** (`renderExamResultView()`).

---

## [2026-11-27 (Atualização 11)] — Glossário com Auto-Teste e treino de provas, sistema de Favoritas (⭐) e treino dos erros da prova

### Melhorias implementadas
1. **Glossário Interativo: Modo Auto-Teste, filtro de pendências em provas e treino direto de questões (`index.html`, `app.js`, `style.css`)**
   - Adicionado o toggle **🙈 Auto-teste** (`#glossary-hide-answers`) no `#dialog-glossary` para ocultar o gabarito e o comentário de cartões V/F e questões de prova atrás de um `<details>` (*Revelar resposta / gabarito*), permitindo revisar sem spoiler antes de conferir.
   - Habilitado o checkbox `#glossary-only-pending` também na aba **📝 Provas já feitas** (alternando o rótulo para *Erro pendente*), facilitando encontrar apenas questões erradas ainda não resolvidas.
   - Adicionado o botão **🧠 Treinar estas questões (N)** (`#btn-glossary-practice-exams`) na aba **📝 Provas já feitas**, abrindo `openCustomExamPractice()` em modo treino livre com as questões filtradas (com baixa automática nas pendências ao acertar).

2. **Sistema de Favoritas / Dúvidas (⭐) integrado aos Flashcards, Gabarito, Glossário e Relatório (`index.html`, `app.js`, `style.css`)**
   - Adicionado o estado persistente `appState.starredItems` (`{ cards, questions }`, normalizado em `loadState()`) com botões **☆ / ⭐** no feedback dos Flashcards V/F (`#btn-star-vf`), no cabeçalho de cada questão do **Gabarito Comentado** (`.btn-star-q`) e nos cartões do **Glossário** (`.btn-star-glossary`).
   - Adicionado o filtro **⭐ Favoritas** (`#glossary-only-starred`) no `#dialog-glossary` para listar e treinar rapidamente apenas os cartões V/F ou questões favoritadas.
   - Incluído automaticamente o resumo de **⭐ Favoritas / Dúvidas** no relatório de WhatsApp gerado por `generateReportAndSaveText()`.

3. **Treino focado nos erros da prova no Gabarito, indicador de rascunho no Histórico e correção na cópia de dúvida (`app.js`)**
   - Adicionado no **Gabarito Comentado** (`#view-exam-result`) o botão **🎯 Treinar só os N erros desta prova** (`openSpecificExamErrorsPractice()`) quando houver acertos e erros na prova, permitindo refazer de imediato apenas as questões erradas daquela tentativa (com baixa nas pendências).
   - Atualizado `getExamDraftStatus()` para considerar também questões marcadas com `🚩` ou alternativas riscadas (`✂️`), e atualizado `renderDashboard()` e `renderExamResultView()` para indicar `📝 Continuar` quando houver rascunho em andamento ao refazer provas do **📜 Histórico de provas**.
   - Corrigido `buildSingleQuestionWhatsAppText()` para não prefixar `❌ Marquei:` ao clicar em **💬 Copiar dúvida** em uma questão que a aluna acertou (exibindo `✅ Marquei e acertei: ... (fiquei com dúvida)`).

---

## [2026-11-27 (Atualização 10)] — Riscar alternativas no simulado, treino pelo Glossário com streak V/F e mapa do gabarito

### Melhorias implementadas
1. **Eliminação de alternativas no Simulado ("Riscar opção") e correção de rascunho (`app.js`, `style.css`)**
   - Adicionado o botão **✂️ / ↩️** (`.btn-eliminate-opt`) ao lado de cada alternativa (`A`–`D`) durante provas e treinos no `#view-exam`, aplicando destaque riscado (`.option-row.is-eliminated`) para descartar distratores sem afetar a seleção do rádio.
   - Persistidas as eliminações por rascunho em `appState.examDraftEliminated` (normalizado em `loadState()`, limpo via `clearExamDraftState()` ao concluir, limpar marcações ou virar o dia, e desfeito automaticamente ao marcar a alternativa).
   - Corrigido `#btn-clear-exam-draft` para preservar `appState.examDraftOrders` ao limpar marcações de uma sessão em andamento (evitando dessincronia no **Simulado Geral Misto**).

2. **Flashcards V/F com sequência de acertos (🔥 Streak) e treino direto pelo Glossário (`index.html`, `app.js`, `style.css`)**
   - Adicionado o indicador **🔥 X seguidos** (`#vf-streak-badge`) no topo dos flashcards V/F durante sequências de 2 ou mais acertos, integrado ao **↩️ Desfazer** (`#btn-undo-vf`), além do recorde da sessão no resumo final de conclusão.
   - Adicionado o botão **🎯 Treinar estes cards (N)** (`#btn-glossary-practice-vf`) no modal `#dialog-glossary` (quando a fonte é **🃏 Cartões V/F**), iniciando `openCustomVfPractice()` em sessão isolada apenas com os cartões filtrados na busca e preservando o progresso diário.

3. **Mapa navegável no Gabarito Comentado e cópia universal com fallback (`index.html`, `app.js`, `style.css`)**
   - Adicionada a barra de pílulas coloridas `#result-question-nav` (`.is-result-correct` / `.is-result-wrong`) no topo do **Gabarito Comentado** (`#view-exam-result`) para visualizar acertos/erros de relance e saltar diretamente para qualquer questão (restaurando o filtro `Todas` automaticamente ao clicar em questão oculta pelo filtro `Apenas Erros`).
   - Extraído o helper compartilhado `copyTextToClipboard()` com fallback via `<textarea>` + `document.execCommand('copy')` para todos os botões de cópia do app (`Relatório + Save`, `Copiar erro(s) p/ dúvida`, `Copiar dúvida` individual e `Copiar lista` do Glossário).

---

## [2026-11-27 (Atualização 9)] — Pular/resumo nos flashcards V/F, pendências de prova no painel e Simulado Geral Misto

### Melhorias implementadas
1. **Flashcards V/F com botão "Pular", precisão da sessão e resumo final detalhado (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **⏭️ Pular** (`#btn-skip-vf`, atalho `S`) no topo da revisão V/F para enviar o cartão atual ao final da fila sem contabilizar erro (desabilitado quando houver apenas 1 cartão restante ou enquanto o feedback estiver aberto).
   - Adicionado o rastreamento de desempenho da sessão (`vfSessionStats`) integrado ao **↩️ Desfazer** (`#btn-undo-vf`), exibindo precisão percentual, total de acertos/erros e os tópicos que precisaram de reforço no cartão final de conclusão.

2. **Painel de Pendências de Prova, rascunhos em treinos de erro e cópia individual de dúvida (`app.js`, `style.css`)**
   - Adicionado o acordeão recolhível **🧠 Pendências de Prova (N)** em cada card do Dashboard (com enunciado, gabarito e comentário das questões erradas ainda não resolvidas, mantendo zero spoiler).
   - Exibida a retomada de rascunhos (`📝 Continuar ...`) também nos botões **🧠 Treinar Erros de Prova** (por frente e na barra mista global) e corrigido `updateExamTimerBadge()` para habilitar **🧹 Limpar marcações** assim que o cronômetro sair de `00:00`.
   - Adicionado o botão **💬 Copiar dúvida** (`.btn-copy-single-q` / `buildSingleQuestionWhatsAppText()`) em cada questão do **Gabarito Comentado** para enviar uma única dúvida formatada para o WhatsApp.

3. **Simulado Geral Misto (Sem Spoiler) e indicadores de média/metas no painel e relatório (`app.js`)**
   - Implementados `collectCompletedExamPoolBySubject()` e `openMixedCompletedPractice()` (botão **🎲 Simulado Geral Misto**), sorteando até 12 questões equilibradas entre Química, Biologia e Física apenas de provas já concluídas (zero spoiler), priorizando erros antigos e dando baixa real nas pendências em modo treino livre (com persistência de ordem/rascunho em `appState.examDraftOrders`).
   - Adicionado `getEditalExamStats()` para exibir no `#global-day-summary` o total de provas com meta `≥ 8/10` e a média geral (`📈 X,X/10`), além de incluir a média geral na linha de síntese do edital em `generateReportAndSaveText()`.

---

## [2026-11-27 (Atualização 8)] — Retomada inteligente no simulado, feedback V/F contextualizado e diagnóstico do edital

### Melhorias implementadas
1. **Simulado mais fluido: retomada na próxima questão em branco, auto-avanço no Modo Foco e pausa em modais (`index.html`, `app.js`, `style.css`)**
   - Atualizada `renderExamView()` para posicionar automaticamente `examCurrentIndex` na primeira questão ainda não respondida ao retomar um rascunho em andamento (rolando até ela na lista completa ou exibindo-a direto no Modo Foco), evitando cliques repetidos ao continuar provas pausadas.
   - Adicionado o toggle persistente **⚡ Auto-avanço: ON/OFF** (`#btn-toggle-exam-autoadvance` / `appState.examAutoAdvance`) no Modo Foco (`🎯 1 por vez`), avançando automaticamente após marcar uma alternativa, além de habilitar **🧹 Limpar marcações** também quando há apenas tempo decorrido salvo.
   - Adicionada pausa automática do cronômetro ao abrir **🔍 Glossário** ou **📊 Relatório / Save** durante uma prova (`pauseExamForModal()` / `resumeExamAfterModal()`), retomando automaticamente ao fechar a janela caso não estivesse pausado manualmente.

2. **Flashcards V/F com tópico no feedback, correções de estado e gabarito conectado aos erros (`index.html`, `app.js`, `style.css`)**
   - Exibida a tag do tópico/frente (`#vf-feedback-topic`) dentro do card de feedback `#vf-feedback-box` para contextualizar imediatamente o erro ou macete ao assunto estudado.
   - Corrigidos dois bugs sutis no fluxo V/F: limpeza consistente de `lastVfUndoSnapshot` ao avançar via teclado (`Enter`/`Espaço`) e proteção em `handleFlashcardAnswer()` caso o usuário volte ao painel durante a animação de saída do cartão.
   - Adicionados o botão **📖 Abrir / Recolher comentários** (`#btn-toggle-all-explanations`) no cabeçalho do **Gabarito Comentado** e o atalho direto **🧠 Treinar Erros de Prova (N)** na tela de resultado quando houver pendências na frente.

3. **Mapa das 9 Provas com metas batidas, resumo do edital no WhatsApp e blindagem do save (`app.js`)**
   - Atualizado o título do **📚 Mapa das 9 Provas** no Dashboard para indicar também quantas provas já atingiram a meta `≥ 8/10` (`X/9 feitas • Y c/ meta ✅`).
   - Enriquecido `generateReportAndSaveText()` com uma linha de síntese global do edital (provas únicas concluídas, aprovadas com meta `≥ 8/10` e totais de erros V/F e de prova pendentes).
   - Endurecida `loadState()` para validar `dayNumber` (inteiro `>= 1`), `theme` (`'light'` | `'dark'`), `examAutoAdvance` (booleano) e `NaN` em `bestScoreToday`.

---

## [2026-11-27 (Atualização 7)] — Auto-explicação nos erros V/F, rascunho no painel e revisão mista das 3 frentes

### Melhorias implementadas
1. **Explicação automática ao errar V/F e botão "Refazer esta prova" no Gabarito do Histórico (`app.js`)**
   - Atualizada `showCardFeedback()` para expandir automaticamente o bloco `#vf-explanation-content` sempre que a resposta for incorreta (mantendo-o recolhido nos acertos), garantindo leitura imediata do macete sem clique extra, e removido o listener morto `#btn-retry-errors-now`.
   - Adicionado o botão **🔁 Refazer esta prova (treino livre)** diretamente na tela de gabarito ao abrir uma prova pelo histórico ou pelo **📚 Mapa das 9 Provas** (`isHistoryReview`), conectando a revisão de notas passadas ao treino livre sem gastar tentativas diárias.

2. **Indicador de rascunho em andamento no Painel e limpeza individual de resposta (`app.js`, `style.css`)**
   - Atualizado `renderDashboard()` para detectar rascunhos e cronômetros salvos (`examDrafts` e `examDraftTimers`) na próxima prova disponível e exibir **📝 Continuar Prova X (Y/10 • ⏱️ MM:SS)** no botão principal da frente.
   - Adicionado o botão **↺ Limpar** (`.btn-clear-question`) no cabeçalho de cada questão respondida no simulado, permitindo desmarcar uma única alternativa (atualizando rascunho, barra de progresso, pílulas e Modo Foco) sem apagar o restante da prova.

3. **Revisão Mista Geral (Sem Spoiler) entre Química, Biologia e Física (`app.js`, `style.css`)**
   - Adicionado `getTotalPendingErrorsSummary()` e os atalhos **🎯 Erros V/F (N)** e **🧠 Erros de Prova (N)** no resumo global do painel (`#global-day-summary`) sempre que houver pendências em aberto.
   - Implementados `openMixedVfErrorDrill()` e `openMixedExamErrorDrill()`, permitindo treinar em sessão única e intercalada os erros pendentes das 3 frentes (com rótulo da matéria em cada item, suporte completo a Desfazer, Embaralhar, Modo Foco, Cronômetro e baixa real em `resolvedVfErrors` / `resolvedExamErrors` na frente correta de origem).

---

## [2026-11-27 (Atualização 6)] — Resolução real nos erros V/F, mapa das 9 provas e cronômetro/foco persistentes

### Melhorias implementadas
1. **Resolução real no Treino de Erros V/F e atalho para Desfazer (`index.html`, `app.js`, `style.css`)**
   - Adicionado `resolvedVfErrors` por frente no estado salvo (`loadState()` com retrocompatibilidade total): ao dominar um cartão até a Caixa 2 no modo **🎯 Treinar Erros V/F**, ele sai da fila de pendências (e retorna automaticamente se houver novo erro no futuro).
   - Atualizados o botão **🎯 Treinar Erros V/F**, os **Pontos de atenção V/F** e o **Glossário** para diferenciar erros ainda pendentes (`⚠️`) de erros já revisados (`✅ Revisado`), preservando **↩️ Desfazer** e adicionando os atalhos `U`/`Z` na tela de feedback V/F.

2. **Mapa das 9 Provas por frente e progresso do edital no Dashboard (`app.js`, `style.css`)**
   - Adicionado em cada card do painel o resumo recolhível **📚 Mapa das 9 Provas** (`P1` a `P9`) com a melhor nota obtida em cada prova já realizada (clique direto para abrir o gabarito comentado) e bloqueio visual (`🔒` / `Próx.`) para provas ainda não feitas, mantendo zero spoiler.
   - Adicionado ao `#global-day-summary` o total de provas únicas concluídas no edital (`X/27 provas do edital`).

3. **Persistência do Modo Foco, pausa/retomada do cronômetro de rascunho e header responsivo (`index.html`, `app.js`, `style.css`)**
   - Persistida a preferência `appState.examFocusMode` (`🎯 1 por vez / 📄 Ver todas`) entre sessões e exibido o status da questão atual (`✅ Respondida` / `⏳ Em branco`) no paginador `#exam-focus-pos`.
   - Persistido o tempo decorrido dos rascunhos em `appState.examDraftTimers` (preservado ao voltar ao painel ou recarregar via `pagehide`, e zerado ao entregar ou limpar marcações), adicionado o botão **⏸️ / ▶️** (`#btn-toggle-exam-timer`, atalho `P`) e pausa automática ao ocultar a aba (`visibilitychange`).
   - Ajustado o rótulo do cabeçalho para **🔍 Glossário** e adicionada quebra responsiva em `.app-header nav` para telas estreitas.

---

## [2026-11-27 (Atualização 5)] — Modo foco no simulado, desfazer/embaralhar V/F, refazer prova e glossário unificado

### Melhorias implementadas
1. **Simulado Inteligente: Modo Foco (1 questão por vez), Cronômetro, Atalhos e Correções (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **🎯 1 por vez / 📄 Ver todas** (`#btn-toggle-exam-focus`) e o paginador `#exam-focus-pager` para alternar entre lista completa e foco em uma questão por vez.
   - Adicionado o cronômetro informativo `#exam-timer-badge` (`⏱️ MM:SS`) durante a prova/treino, gravando `durationSeconds` no histórico (`examHistory`), exibindo o tempo no resultado, no histórico do painel e no relatório do WhatsApp.
   - Adicionados atalhos de teclado no simulado (`A`–`D` ou `1`–`4` para marcar alternativa, `R` para marcar `🚩 Revisar depois`, `[`/`]` ou `←`/`→` para navegar).
   - Corrigidos 3 pontos de confiabilidade: bloqueio global de atalhos V/F quando qualquer `<dialog open>` estiver aberto (incluindo `#dialog-glossary`), exibição do título da prova de origem (`_sourceExamTitle`) também no gabarito do treino de erros, e chaveamento estável dos rascunhos/marcadores de `error-drill` por ID da questão.

2. **Flashcards V/F com "Desfazer" e "Embaralhar", Refazer Prova pelo Histórico e Cópia de Erros (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **↩️ Desfazer** (`#btn-undo-vf`) no feedback do flashcard para reverter toques/swipes acidentais antes de avançar, restaurando caixas, fila e contadores de erro.
   - Adicionado o botão **🔀 Embaralhar** (`#btn-shuffle-vf`) no topo dos flashcards V/F para reordenar aleatoriamente os cartões ainda pendentes na fila.
   - Adicionado o botão **🔁 Refazer** (`openHistoryExamPractice`) em cada item de **📜 Histórico de provas** para praticar provas anteriores em modo treino livre (sem gastar as 3 tentativas diárias) e o botão **💬 Copiar erro(s) p/ dúvida** (`buildExamErrorsWhatsAppText`) no gabarito para enviar dúvidas formatadas no WhatsApp.

3. **Glossário Unificado (V/F + Provas já Feitas), Destaque de Busca e Exportação (`index.html`, `app.js`, `style.css`)**
   - Expandido `#dialog-glossary` com alternância de fonte (**🃏 Cartões V/F** / **📝 Provas já feitas** sem spoiler de provas não realizadas), filtro **Falta dominar** (`#glossary-only-pending`), destaque visual seguro (`<mark>`) com `highlightSearchMatch()` e botão **📋 Copiar lista** (`#btn-copy-glossary`) com toast próprio `#glossary-feedback-toast` visível dentro do modal.

---

## [2026-11-27 (Atualização 4)] — Navegação inteligente no simulado, treino de erros de prova e glossário V/F

### Melhorias implementadas
1. **Navegação rápida no Simulado e proteção contra entrega com revisões pendentes (`index.html`, `app.js`, `style.css`)**
   - Transformado o contador `#exam-flagged-status` em botão clicável (`🚩 X para revisar ↻`) e adicionado o atalho **⏭️ Próxima em branco** (`#exam-jump-unanswered`) na barra fixa `.exam-sticky-bar`, permitindo saltar ciclicamente entre questões marcadas ou não respondidas.
   - Adicionada confirmação em dois cliques no envio do formulário (`#exam-form` / `#btn-submit-exam`) sempre que ainda houver questões marcadas com `🚩 Revisar depois`, além de `aria-current="location"` na pílula ativa do navegador e grade adaptativa de pílulas para treinos curtos.

2. **Gabarito Comentado completo (A/B/C/D) e Modo "🧠 Treinar Erros de Prova" (`app.js`, `style.css`)**
   - Atualizado `renderExamResultView()` para listar todas as 4 alternativas (`A`, `B`, `C`, `D`) de cada questão, destacando visualmente a resposta correta e a marcada pela aluna.
   - Adicionado o modo focado **🧠 Treinar Erros de Prova** (`openExamErrorDrill()` + `getPendingExamErrorQuestions()`), que reúne as questões erradas do `examHistory` ainda não resolvidas (`st.resolvedExamErrors`) para praticar no `#view-exam` sem consumir as 3 tentativas diárias e reintroduz automaticamente qualquer questão errada novamente em prova oficial.

3. **Glossário / Busca Rápida de Conceitos V/F, Toast Global e ajustes no Relatório (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **🔍 Glossário V/F** no cabeçalho abrindo o modal `#dialog-glossary`, com busca instantânea sem acento (`normalizeSearchText`), filtro por frente e toggle *"Só com erros"* para consultar rapidamente os 90 cartões V/F e suas explicações.
   - Adicionado `#global-toast` para exibir notificações fora do modal de relatório (como ao iniciar o próximo dia pelo banner principal), além de exibir `(+ N outro(s))` no relatório de WhatsApp quando houver mais de 6 cartões com erro no dia.

---

## [2026-11-27 (Atualização 3)] — Treino focado de erros V/F, gabarito pelo histórico e marcador de revisão no simulado

### Melhorias implementadas
1. **Proteção do desbloqueio diário e Modo "Treinar Erros V/F" (`index.html`, `app.js`)**
   - Corrigido o bug em que clicar em *"🔄 Revisar 30 V/F Novamente"* após concluir os 30 cartões re-bloqueava o botão de prova no painel; agora `st.vfCompletedToday` permanece ativo no dia após atingir 30/30.
   - Adicionado o modo focado **🎯 Treinar Erros V/F** (`openFlashcards(subjKey, 'errors')` + `getVfRuntime()`), permitindo treinar apenas os cartões com erros acumulados em sessão isolada sem zerar as caixas já dominadas, mantendo a contabilização de novos erros e exibindo o indicador `#vf-mode-label` no topo.

2. **Reabertura do Gabarito Comentado pelo Histórico e registro da alternativa marcada (`app.js`, `style.css`)**
   - Passado a gravar `userAnswers` em cada registro de `st.examHistory` dentro de `gradeAndShowExamResult()` (mantendo compatibilidade com históricos antigos sem esse campo).
   - Exibida `"Sua resposta: X)"` nos detalhes de erro do painel e adicionado o botão **🔍 Gabarito** (`openHistoryExamResult` + `renderExamResultView`) para reabrir a tela completa de gabarito comentado com filtro *Todas / Apenas Erros*, além de remover o corte de 6 itens com lista rolável em `.exam-history-list`.

3. **Marcador "🚩 Revisar depois" no Simulado e ajustes de timers/acessibilidade (`index.html`, `app.js`, `style.css`)**
   - Adicionado o botão **🏳️ Revisar depois / 🚩 Marcada p/ revisar** em cada questão do simulado, sincronizado com as pílulas do navegador fixo (`.exam-nav-pill.is-flagged`), contador `#exam-flagged-status` e persistência em `appState.examDraftFlags`.
   - Corrigido o gerenciamento de timers em `setupTwoStepConfirm()` (retornando função de reset usada ao abrir prova ou fechar o modal) e em `showToast()` (cancelando timeout anterior), protegido `showCardFeedback()` contra foco após sair dos flashcards, normalizado `Number(savedChoice)` nos rascunhos e trocado `hidden` por `.visually-hidden` no `#input-import-file` para navegação por teclado.

---

## [2026-11-27 (Atualização 2)] — Painel global do dia, navegador fixo no simulado e revisão rápida de erros

### Melhorias implementadas
1. **Painel geral do dia e revisão rápida de erros no Dashboard (`index.html`, `app.js`, `style.css`)**
   - Adicionado o resumo `#global-day-summary` dentro do banner principal com barra de progresso unificada das 3 frentes, total de flashcards V/F dominados (`X/90`) e provas realizadas no dia.
   - Transformados os itens de **Pontos de atenção V/F** em acordeões expansíveis que mostram a afirmação, o gabarito e o macete/explicação diretamente no painel.
   - Adicionada a resolução automática (`findExamQuestion`) das questões erradas no **Histórico de provas**, permitindo revisar enunciado, alternativa correta e comentário sem precisar refazer a prova.

2. **Barra fixa de navegação do Simulado e limpeza segura de rascunho (`index.html`, `app.js`, `style.css`)**
   - Agrupados `#exam-progress-bar`, `#exam-sticky-status` e `#exam-question-nav` em `.exam-sticky-bar` (`position: sticky`) para acompanhar o progresso e saltar entre questões durante toda a rolagem.
   - Adicionado `IntersectionObserver` (`setupExamVisibilityObserver`) para destacar a questão atualmente visível (`.exam-nav-pill.is-current`).
   - Adicionado o botão **Limpar marcações** (`#btn-clear-exam-draft`) com confirmação em dois cliques via `setupTwoStepConfirm()` para reiniciar um rascunho de simulado com segurança.

3. **Acessibilidade por teclado nos Flashcards V/F, indicadores de fila e normalização de saves (`index.html`, `app.js`, `style.css`)**
   - Corrigido o atalho de teclado na tela de feedback dos flashcards para que `Enter`/`Espaço` respeitem outros botões focados (como `#btn-toggle-explanation`) em vez de pular o card.
   - Adicionados o indicador `#vf-queue-badge` (quantidade restante na fila) e badges de contexto no cartão (`⚠️ Reforço` para cards com erros acumulados e `⚡ Fast-track` para cards de revisão rápida).
   - Endurecido `loadState()` (limitação de `cardBoxes` entre `0` e `2` e índices não negativos), atualizado `importSaveFromText()` para executar `checkDailyRollover()` e persistir o save normalizado, e alinhado o botão de upload `.file-upload-btn` no modal.

---

## [2026-11-27] — Proteção contra perda de dados, navegador de questões e pontos de atenção

### Melhorias implementadas
1. **Confirmação em dois cliques para ações críticas e blindagem de saves (`app.js`, `style.css`)**
   - Adicionado `setupTwoStepConfirm()` para exigir confirmação em dois cliques (janela de 4 segundos) em **Zerar Todo o Progresso** (`#btn-reset-all`) e em **Virar o Dia** (`#btn-advance-day`) quando o dia ainda estiver incompleto, evitando perda acidental de progresso.
   - Endurecido `loadState()` para normalizar saves legados ou parciais (garantindo objetos e arrays padrão como `examHistory`, `cardErrorsTotal` e contadores) e limpo o campo de arquivo (`#input-import-file`) e texto após importação bem-sucedida.

2. **Mapa navegável de questões e barra de progresso no Simulado (`index.html`, `app.js`, `style.css`)**
   - Adicionados `<progress id="exam-progress-bar">` e o painel `#exam-question-nav` (botões `1` a `10`) no topo do simulado (`#view-exam`), permitindo acompanhar o avanço visualmente, saltar direto para qualquer questão e identificar facilmente questões respondidas ou em branco (`.is-answered`, `.is-missing`).

3. **Pontos de atenção V/F, detalhes de erros no Histórico e Favicon SVG (`index.html`, `app.js`, `style.css`, `favicon.svg`)**
   - Adicionada a seção recolhível **Pontos de atenção V/F** em cada card do Dashboard listando os 5 tópicos com mais erros acumulados (`st.cardErrorsTotal`), além de exibir os números das questões erradas dentro de **Histórico de provas**.
   - Criado `favicon.svg` e vinculado via `<link rel="icon">` em `index.html` para exibir o ícone da aplicação na aba e eliminar erros 404 de ícone nos navegadores.

---

## [2026-11-26] — Melhorias de usabilidade, resiliência e revisão de erros

### Melhorias implementadas
1. **Rascunho automático da prova e validação visual de pendências (`app.js`, `style.css`)**
   - Salva automaticamente no `localStorage` (`appState.examDrafts`) cada resposta marcada durante o simulado, restaurando o progresso caso a página seja recarregada ou a aluna volte ao painel antes de concluir.
   - Ao tentar entregar uma prova incompleta, destaca os cards das questões em branco (`.question-card.is-missing`), exibe exatamente quais números faltam e rola suavemente até a primeira questão pendente.
   - Limpa o rascunho automaticamente ao entregar a prova ou virar o dia (`advanceToNextDay`).

2. **Filtro de erros no Gabarito Comentado e Histórico de Provas no Painel (`index.html`, `app.js`, `style.css`)**
   - Adicionada barra de filtros (`Todas` / `Apenas Erros`) na tela de resultado do simulado (`view-exam-result`) para permitir revisão focada nas questões erradas.
   - Adicionado resumo recolhível (`📜 Histórico de provas`) nos cards de cada frente no Dashboard exibindo notas anteriores de `st.examHistory` e total de erros acumulados nos flashcards V/F.

3. **Atalhos de teclado nos Flashcards, escapamento seguro de HTML e virada de dia ao retomar aba (`index.html`, `app.js`, `style.css`)**
   - Adicionados atalhos de teclado na tela de flashcards V/F (`←`/`F` = Falso, `→`/`V` = Verdadeiro, `E` = Ver/Ocultar Explicação, `Enter`/`Espaço` = Próximo Card) com dica visual para desktop.
   - Implementado `escapeHtml()` nas renderizações dinâmicas via `innerHTML` para evitar que símbolos matemáticos/químicos (`<`, `>`) afetem a marcação HTML.
   - Adicionado listener `visibilitychange` para executar `checkDailyRollover()` automaticamente ao retornar para uma aba deixada aberta de um dia para o outro.
