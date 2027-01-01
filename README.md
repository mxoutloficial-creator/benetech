# Controle Operacional de OS • BENETECH

Aplicação web progressiva (PWA) para gestão e acompanhamento diário de Ordens de Serviço (OS) da **BENETECH**, com autenticação administrativa via Supabase, suporte offline com sincronização automática, painel gráfico interativo, avisos operacionais programados e exportação diária para **CSV** e **WhatsApp**.

---

## Visão Geral

O sistema centraliza o registro de entrega e o acompanhamento do status de OS em tempo real, permitindo que a gestão acompanhe pendências por responsável ou equipe, gere fechamentos diários precisos e mantenha o histórico organizado por dia local (sem desvios de fuso horário UTC).

---

## Funcionalidades

### Autenticação e Controle de Acesso
* Login integrado ao **Supabase Auth** com domínio padrão `@benetech.com` quando informado apenas o nome de usuário.
* Cache local de sessão para permitir acesso mesmo em situações de perda de conexão.
* Operações de leitura, cadastro, atualização de status, exclusão e exportação restritas ao perfil administrativo (`admin`).

### Gestão de Ordens de Serviço (OS)
* Cadastro rápido contendo número da OS, responsável/equipe (com preenchimento assistido por sugestões), tipo (`Rotina`, `Preventiva`, `Corretiva`, `Urgente`) e descrição opcional.
* Visualização responsiva: **tabela** no desktop e **cards** no mobile, agrupados por dia local (`Hoje`, `Ontem` e datas no formato `DD/MM/AAAA`).
* Alteração direta de status entre `Entregue`, `Aguardando`, `Pendente` e `Concluída`.
* Exclusão de registros com confirmação prévia.
* Barra de filtros combináveis: busca textual (número, equipe, descrição e observação), filtro por status, seletor de data específica (`#filter-date`) e atalhos rápidos (`Todas`, `Hoje`, `Ontem`, `Em aberto`).

### Regras Operacionais e Avisos Programados
* **Status inicial automático:** em dias de semana, OS registradas a partir das 9h iniciam como `Aguardando`; antes das 9h ou em fins de semana, iniciam como `Entregue`.
* **Liberação de conclusão:** a opção `Concluída` fica bloqueada antes das 14h em dias úteis, liberando automaticamente a partir desse horário.
* **Agendador automático:** reavalia a interface às 9h e às 14h em dias úteis e dispara avisos às **15h** (no próprio app e via notificação do navegador, quando autorizada) listando pendências em aberto e parabenizando equipes sem pendências.

### Dashboard e Indicadores (Chart.js)
* Painel alternável exibindo KPIs de totais, `Aguardando`, `Concluídas` e `Pendentes`.
* Gráfico de rosca com a distribuição por status e taxa percentual de OS entregues/concluídas.
* Gráfico de barras comparando o volume de OS em aberto versus entregues/concluídas por responsável ou equipe.

### Resumo para WhatsApp e Exportação CSV por Dia
* **Recorte diário preciso:** tanto o resumo quanto o CSV operam exclusivamente sobre o dia alvo local, priorizando a data escolhida em `#filter-date`, `Ontem` (quando ativo no filtro rápido) ou a data atual.
* **Resumo WhatsApp:** copia para a área de transferência uma mensagem formatada com o total do dia, quantidade de `Concluídas`, `Entregues` e `Em aberto`, lista de quem ainda possui pendências (incluindo observações de execução) e equipes que finalizaram tudo.
* **Exportação CSV:** gera planilha no formato `controle_os_AAAA-MM-DD.csv` codificada em UTF-8 com BOM, separador por ponto e vírgula (`;`) e escape adequado de aspas e quebras de linha.
* **Seleção flexível de data no CSV:** quando o dia selecionado não possui OS — ou ao acionar **Shift + Clique** no botão de exportação — um modal é aberto permitindo escolher qualquer outra data (com atalhos para dias recentes que possuem registros), sem travar o filtro da tela nos próximos cliques.

### Funcionamento Offline, Realtime e PWA
* Armazenamento em cache local das OS para consulta sem internet.
* Fila offline que registra operações de criação, atualização de status, observação e exclusão, compacta ações repetidas na mesma OS e sincroniza automaticamente ao restabelecer a conexão.
* Indicador visual de status de rede (`Online`, `Offline` ou `Sincronizando`) no cabeçalho.
* Atualização em tempo real via **Supabase Realtime** (`postgres_changes` na tabela `ordens_servico`).
* Service Worker (`benetech-os-v3`) com estratégia *network-first* para o shell da aplicação e cache dos ativos estáticos.

---

## Estrutura de Arquivos

* `index.html`: estrutura da tela de carregamento, login, KPIs, formulário de cadastro, filtros, tabela/cards e importação das bibliotecas.
* `css/style.css`: estilos complementares, barra de progresso, animações de entrada e personalização de rolagem.
* `manifest.json`: metadados, nome, cores e ícones do PWA.
* `sw.js`: ciclo de vida e políticas de cache do Service Worker.
* `js/storage.js`: configuração do cliente Supabase, mapeamento de dados, cache local, fila offline e `StorageService`.
* `js/auth.js`: fluxo de autenticação, persistência de sessão local e `AuthService`.
* `js/app.js`: lógica de interface, regras de horário, gráficos, notificações, assinatura Realtime e exportações CSV/WhatsApp.
* `assets/OIP.webp`: identidade visual da BENETECH.
