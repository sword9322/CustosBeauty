# Regra Zero

Antes de escreveres qualquer código, lê este documento na íntegra. Não avances por fases sem teres percebido o modelo de dados e o comportamento do importador — é a parte mais crítica desta aplicação, porque vai substituir um processo manual que já tem 6 anos de histórico e o utilizador final não é técnico.

Se algo neste documento for ambíguo, pergunta antes de assumir. Não inventes categorias, fórmulas ou campos que não estejam aqui descritos.

---

## 1. Contexto e Objetivo

A Cosmo Beauty é uma empresa de distribuição de produtos (área farmacêutica/cosmética). Atualmente, a gestão de custos é feita manualmente numa folha Excel ("Mapa de Gestão — Centro de Custos Mensais"), alimentada todos os dias pelo proprietário sempre que ocorre uma despesa. É um processo lento, propenso a erros, sem análise histórica acessível e sem qualquer proteção de acesso.

**Objetivo:** construir uma web application profissional, protegida por password, que substitua esta folha de Excel como ferramenta principal de gestão de custos, com:

1. Importação imediata dos dados históricos existentes (2021–2026), para que a aplicação arranque já com o histórico completo.
2. Um formulário rápido e intuitivo para lançar custos diários (substituindo a edição manual de células Excel).
3. Um dashboard central, visualmente cuidado, com KPIs e comparações ano a ano.
4. Analítica sobre a evolução de custos, margens e desvios face ao planeado.

O utilizador final é o proprietário da empresa — **não é uma pessoa técnica**. A aplicação tem de ser extremamente intuitiva, com tooltips/textos de ajuda em português, para que possa começar a usá-la sozinho já no dia seguinte à entrega, sem formação.

---

## 2. Estrutura do Excel Atual (já analisada — usar como base do importador)

O ficheiro fornecido (`Mapa_Gestão_COSMOBEAUTY_Centro_Custos_Mensais.xlsx`) tem uma folha por ano (2021 a 2026). Dentro de cada folha, a estrutura observada é:

- **Bloco residual no topo** (aprox. linhas 1–28): dados de um ano anterior, tratar como resíduo de template — ignorar no import, ou opcionalmente detetar e migrar se tiver dados reais não duplicados.
- **Bloco principal do ano** (a partir de uma linha em branco após o bloco residual): identificado por uma linha de cabeçalho cuja primeira célula é o ano (ex: `2025`) seguida de `Janeiro, Fevereiro, ..., Dezembro, TT`.
- **Linhas de categorias de custo**: uma por linha, coluna A = nome da categoria (texto livre, ex: "Salarios Equipa Vendas HE NE CP AG CL PS", "Comissões S/Vendas", "Combustivel deduz IVA a 50% Frota", "Renda Armazém D"), colunas B–M = valores mensais (podem ter células vazias), coluna N = total anual (`TT`).
- **Linha `Total`**: soma de todas as categorias, por mês.
- **Linhas de métricas de negócio, após o `Total`**, nesta ordem aproximada:
  - `Mrg Bruta` (Margem Bruta mensal)
  - `Diferença` (Margem Bruta − Total de Custos)
  - `Vendas Net [ano]` (vendas líquidas mensais)
  - `Plano [ano]` (orçamento/plano de vendas mensal)
  - Uma linha com o ano anterior, para comparação direta (vendas do ano N-1 mês a mês)
  - `% Sobre Custo Expedição Total`
  - `% sobre Juros e faturação`
  - `versus Plano` (desvio absoluto vs. plano)
  - `versus AA %` (variação % vs. ano anterior)
  - `versus Plano %`
  - `versus AA` (variação absoluta vs. ano anterior) — presente nalguns anos
  - `Mrg depois de Impostos net net`

**Ponto crítico:** a lista de categorias **não é fixa** — varia de ano para ano (o proprietário adiciona, remove ou renomeia linhas). O importador e o modelo de dados têm de tratar as categorias como uma lista dinâmica e não como um enum fixo no código.

---

## 3. Modelo de Dados Proposto

```
empresa (config única — nome, moeda, ano fiscal, etc.)

categorias_custo
  - id
  - nome                  (texto livre, editável)
  - ativa                 (boolean — permite "desativar" sem apagar histórico)
  - ordem_exibicao        (para manter a ordem que o utilizador está habituado a ver)
  - criada_em

lancamentos_custo
  - id
  - categoria_id (FK)
  - data                  (data exata do lançamento, não só mês/ano — permite granularidade diária real)
  - valor
  - descricao (opcional, texto livre — ex: nota sobre a despesa)
  - criado_por
  - criado_em
  - atualizado_em

vendas_mensais
  - id
  - ano
  - mes
  - valor_vendas_net
  - valor_plano (orçamento definido)
  - criado_em / atualizado_em

metricas_manuais (opcional — para métricas que não são calculadas automaticamente,
                   caso o utilizador precise de inserir um valor manual tipo "Mrg depois de Impostos")
  - id
  - ano, mes
  - nome_metrica
  - valor

utilizadores
  - id
  - email ou username
  - password_hash
  - papel (admin / visualizador — mesmo que só exista 1 utilizador no início, deixar preparado)
  - ultimo_login
```

**Cálculos derivados (não guardar em tabela, calcular em runtime ou view):**
- Total de custos do mês = soma de `lancamentos_custo` por mês
- Margem Bruta = já vem de `vendas_mensais` ou é calculada se houver dados de custo de produto (a confirmar com o utilizador se este valor é inserido manualmente ou calculado — no Excel parece ser inserido manualmente, portanto tratar `Mrg Bruta` como campo editável, não fórmula)
- Diferença = Margem Bruta − Total de Custos
- % vs Plano, % vs Ano Anterior = calculados diretamente a partir de `vendas_mensais` e do total de custos do ano anterior

---

## 4. Funcionalidades Core

### 4.1 Autenticação
- Login com password (bcrypt/argon2 para o hash — nunca texto simples).
- Sessão persistente (cookie seguro, HttpOnly, Secure, SameSite=Strict).
- Sem registo público — utilizador(es) criado(s) manualmente/seed inicial.
- Rate limiting no endpoint de login (proteção contra brute-force).
- HTTPS obrigatório em produção.

### 4.2 Importação do Excel Existente (prioridade máxima — release 1)
- Upload de ficheiro `.xlsx`.
- Parser que:
  1. Percorre todas as folhas do workbook.
  2. Em cada folha, ignora o bloco residual do topo e localiza o bloco principal pelo cabeçalho (ano numérico seguido de nomes de meses).
  3. Extrai cada linha de categoria até encontrar a linha `Total`.
  4. Cria automaticamente as categorias que ainda não existem em `categorias_custo`.
  5. Cria um `lancamento_custo` por (categoria, mês, ano) com o valor da célula — como não há dia exato no Excel, usar o dia 1 do mês como data de referência, e marcar esses registos como `origem = "importado"` para distinguir de lançamentos diários futuros.
  6. Extrai `Vendas Net`, `Plano` e `Mrg Bruta` para popular `vendas_mensais`.
  7. Apresenta um **ecrã de pré-visualização** antes de confirmar a importação: quantas categorias novas foram detetadas, quantos lançamentos serão criados, por ano — com opção de cancelar.
- Depois de confirmado, o dashboard deve mostrar imediatamente o histórico completo 2021–2026.
- Importação deve ser idempotente ou pelo menos avisar se já existem dados para aquele período, para evitar duplicação em reimportações.

### 4.3 Lançamento de Custos (uso diário)
- Formulário simples: categoria (dropdown com pesquisa, ou opção de criar nova categoria inline), valor, data (default = hoje), descrição opcional.
- Depois de gravar, feedback visual imediato (ex: toast de confirmação) e opção de "lançar outro".
- Vista de lançamentos recentes, editável e apagável (com confirmação).
- Atalho para categorias mais usadas no topo da lista.

### 4.4 Dashboard Central
- Vista mensal e anual.
- Cards de KPI no topo: Total de Custos do mês, Vendas Net, Margem Bruta, Diferença, % vs Plano, % vs Ano Anterior.
- Gráfico de evolução de custos totais ao longo dos meses (linha ou barras).
- Gráfico de distribuição de custos por categoria (barras horizontais ou treemap) — essencial para uma empresa de distribuição perceber onde está o peso: tipicamente logística/transporte, salários e comissões de vendas, combustível/frota, rendas de armazém.
- Comparação lado a lado: mês atual vs. mesmo mês do ano anterior vs. plano.
- Filtro por intervalo de datas e por categoria.

### 4.5 Analítica e Comparações Históricas
- Comparação ano a ano (2021–2026) por categoria e por total.
- Evolução da % de custos de expedição sobre o total (métrica que já existe no Excel — manter).
- Alertas visuais simples quando uma categoria tem um desvio anómalo face à média histórica (ex: mais de X% acima da média dos últimos 12 meses) — nice-to-have, não bloqueante para o release 1.

### 4.6 Gestão de Categorias
- CRUD de categorias de custo (criar, renomear, desativar — nunca apagar categorias com histórico associado, apenas desativar).
- Reordenação manual (drag-and-drop) para manter a ordem a que o utilizador está habituado.

### 4.7 Exportação (nice-to-have, não bloqueante)
- Exportar para Excel/CSV um período selecionado, para continuidade com o contabilista/TOC.

### 4.8 Onboarding e Ajuda
- Tooltips contextuais nos campos principais (ex: "Vendas Net" → explicação curta do que significa).
- Um pequeno guia de primeiros passos ao primeiro login (ex: "1. Confirma os dados importados → 2. Lança o teu primeiro custo → 3. Explora o dashboard").
- Textos de ajuda sempre em português europeu, tom simples e direto, sem jargão técnico.

---

## 5. Stack Técnica Sugerida

- **Frontend:** React + Tailwind CSS (UI limpa, profissional, sem parecer um template genérico — cores neutras com um acento de marca, tipografia legível, espaçamento generoso).
- **Backend:** Node.js + Express, ou alternativa que o autor da app prefira, desde que suporte upload de ficheiros e parsing de Excel de forma robusta (ex: biblioteca `xlsx`/`exceljs` no Node).
- **Base de dados:** PostgreSQL ou SQLite (SQLite é suficiente para uma única empresa/utilizador com este volume de dados, e simplifica o deployment).
- **Autenticação:** sessão baseada em cookie + hash de password (bcrypt).
- **Deployment:** aplicação self-hosted num único servidor/VM, atrás de HTTPS (Let's Encrypt), acessível via subdomínio dedicado (ex: `custos.cosmobeauty.pt`) — não expor a ferramenta de gestão de custos publicamente no site institucional.

---

## 6. Prioridades de Entrega (para o proprietário poder usar já amanhã)

**Fase 1 (crítica, para entrega imediata):**
1. Autenticação com password.
2. Importação do Excel existente com pré-visualização.
3. Dashboard básico com totais e histórico visível.
4. Formulário de lançamento de custo diário.

**Fase 2:**
5. Gráficos de analítica e comparações YoY/Plano.
6. Gestão de categorias (CRUD completo).
7. Tooltips e onboarding.

**Fase 3 (opcional):**
8. Exportação para Excel.
9. Alertas de desvio anómalo.
10. Suporte multi-utilizador com papéis.

---

## 7. Regras Não-Negociáveis

- Nunca perder ou sobrescrever dados históricos durante a importação sem confirmação explícita do utilizador.
- Nunca guardar passwords em texto simples.
- A UI tem de ser usável por alguém sem experiência técnica — testar mentalmente cada ecrã com essa perspetiva.
- Todos os textos visíveis ao utilizador em português europeu (não português do Brasil, não inglês).
- Documentar o processo de instalação/arranque da aplicação num README simples, incluindo como fazer backup da base de dados.
