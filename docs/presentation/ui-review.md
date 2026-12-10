# Revisão final de UI/UX e validação técnica

Data: 09/12/2026 · Ambiente: Linux, Temurin 25 (build com `release=21`), Quarkus 3.40.1.2, Postgres `pgvector/pgvector:pg17`, Chromium (Playwright) para renderização.

## Telas inspecionadas (renderizadas, não só código)
Perfil, Explorador de evidências, Análise do portfólio e Configuração, em 1440×900, 1366×768, 1024×600 e 390×844 (mobile), nos temas claro e escuro e em PT-BR e EN: 64 combinações, com verificação automática de overflow horizontal, elementos além da viewport, sobreposição do rodapé e erros de console. Screenshots visualizados manualmente: perfil (1440 escuro, 390 claro/EN), explorador (1440 com resultados), advisor (1440, 1024 claro/EN, foco do textarea) e configuração (1440).

## Defeitos confirmados e corrigidos (commit `fix(ui): polish final meetup presentation screens`)
| # | Defeito | Correção |
|---|---|---|
| 1 | Explorador mostrava "Os parâmetros mudaram. Busque novamente…" e o Advisor "Desenvolvedor alterado" ao digitar o primeiro ID, sem nenhum resultado a invalidar (estado enganoso). | A mensagem de invalidação só aparece se havia resultado; caso contrário, o estado ocioso. Teste JS novo. |
| 2 | ID de desenvolvedor inexistente retornava **500** com stack trace nos logs; a UI mostrava mensagem genérica de falha do servidor. | `findById` lança `NotFoundException` (mesma mensagem) → 404 → a UI mostra "não encontrado". Teste ajustado. |
| 3 | `PortfolioAdvisorService`: repositórios achados **só** pela tool de evidências ficavam com `repo = null` em `sources` (aliases calculados só sobre os chunks iniciais), e não podiam ser citados em `relatedRepos`. | Aliases calculados sobre a evidência combinada (os iniciais vêm primeiro, aliases já enviados ao modelo não mudam). Teste de regressão novo. |
| 4 | `GET /favicon.ico` → 404 gerava erro no console. | `<link rel="icon" href="data:,">`. |

Nenhum redesign. CSS não foi alterado.

## Verificado e sem defeito
- Sem overflow horizontal, sem rodapé sobreposto, nas 64 combinações; a página fica dentro da viewport no desktop e rola naturalmente no mobile.
- Textarea do Advisor: borda completa e anel de foco sem corte (normal e foco; hover não inspecionado visualmente).
- Resultados do explorador preservados ao trocar de aba; trocar o ID os invalida; pergunta preservada.
- Cartões do perfil compactos, Ferramentas mais largo, logos com fallback de texto, borda nos dois temas.
- Configuração: importar PDF sem arquivo e salvar sem usuário GitHub são rejeitados antes de qualquer requisição; **nenhuma requisição não-GET** foi emitida nesses fluxos (nada é persistido ao importar). O texto da tela diz que repositórios privados nunca são solicitados nesse fluxo.
- Similaridade rotulada "Similaridade cosseno 0.743"; a UI diz que não é percentual de certeza.
- Ordem de Tab previsível (skip link → marca → ID → Atualizar → idioma → tema → abas).

## Observações (não alteradas, decisão de design ou risco baixo)
- "Comparar os dois modos" empilha FOCUSED e OVERVIEW numa coluna (`.application .comparison { grid-template-columns: 1fr }`, decisão do commit `4539e06`). Para a demo, rodar um modo por vez é mais legível.
- A coluna esquerda rola internamente; em 1440×900 o botão "Buscar evidências" aparece cortado até rolar, e em 1024×600 o cartão de privacidade do Advisor ocupa boa parte da altura.
- Contraste não foi medido numericamente; só inspeção visual. Leitor de tela não testado.
- Erro do Advisor por rate limit do provedor aparece como falha genérica (HTTP 500 do backend).

## Validação técnica
| Verificação | Resultado |
|---|---|
| `./mvnw clean verify` (antes e depois das correções) | BUILD OK, exit 0. **83 testes JUnit**, 0 falhas. Inclui `DocumentChunkRepositoryTest` (6 testes) contra `pgvector/pgvector:pg17` via Testcontainers (Podman): executaram, não foram *skipped* — SQL real de ranking, corte do OVERVIEW, escopo público. |
| `node --test --experimental-test-isolation=none src/test/js/app.test.cjs` | 28/28 |
| Testes de integração com provedores (`GeminiEmbeddingIT`) | **Não executados** (Failsafe desligado por padrão). |
| Gemini ao vivo | Validado indiretamente: a aplicação rodando gerou embeddings de consulta reais (várias buscas, resultados reproduzíveis entre execuções). |
| Groq ao vivo (Advisor) | 1 resposta 200 com análise e fontes (modelo `openai/gpt-oss-20b`). |
| **Tool Calling com Groq** | Implementado e testado com mocks (`PortfolioEvidenceToolsTest`, 5 testes: limites, erros). Ao vivo: em 1 de 4 execuções o modelo respondeu `finish_reason: tool_calls` (a tool foi **solicitada**), mas a chamada seguinte falhou por limite de tokens/min do Groq (8000), retornando 500; nas outras execuções o modelo não chamou a tool. **Não há uma execução completa com tool call validada.** A API não expõe metadados de execução da tool, então a UI não foi alterada. |
| Isolamento por developer e limite de 2 chamadas da tool | Verificados só por testes unitários (a tool é `@RequestScoped`, `begin(devId)` / `clear()`; a busca da tool é pública). |
| Ingestão pública e importação de PDF ao vivo | **Não executadas** (escreveriam no banco e chamariam GitHub/Groq). Cobertas por testes (`PublicIngestionTest`, `SetupResourceTest`, `ResumeImportServiceTest`, testes JS). |
| `browser-qa.cjs` (Firefox/BiDi) | Não executado; usei Playwright/Chromium. |
| CI (`.github/workflows/ci.yml`) | Não executado; usa Java 21 e `mvn verify`. |

## Fatos verificados no código (usados na apresentação)
- Embeddings: Gemini `gemini-embedding-001`, 1024 dimensões; documentos `RETRIEVAL_DOCUMENT`, consultas `RETRIEVAL_QUERY` (`EmbeddingConfiguration`).
- Coluna `embedding VECTOR(1024)`; operador `<=>` (cosseno); similaridade = `1 - distância`.
- Top-K = 8. Limiar `similarity >= 0.68` nos dois modos. OVERVIEW: `ROW_NUMBER() OVER (PARTITION BY source_reference)` ≤ 2.
- Chunking: seções por heading Markdown, 2000 caracteres, overlap 200.
- **Sem índice vetorial** (HNSW/IVFFlat): só btree em `dev_id` e `(dev_id, access_scope)`.
- Escopo: explorador sempre público; Advisor inicial inclui privados; a tool de evidências é pública.
- MCP não existe no projeto. Pesquisa híbrida não existe.
- Configuração: `AI_CHAT_MODEL` (não `AI_MODEL`) e `AI_BASE_URL` com fallback diferente do Groq; `.env.example` diverge.

## Não verificado
Desempenho, precisão/recall e custo (nenhum benchmark foi feito ou afirmado); ingestão ao vivo; PDF ao vivo; contraste numérico; leitor de tela; Safari/Firefox; PPTX aberto no PowerPoint (renderizado apenas via LibreOffice; fontes Calibri/Consolas dependem do sistema).

## Apresentação
- **Deck web (principal):** `GET /slides`, uma página Qute (`templates/slides.html`) com reveal.js 5.1.0 embutido em `META-INF/resources/deck/` (funciona offline) e a mecânica do deck do Quarkus Club Book Club (`deck.css`/`deck.js`: notas com `N`, tema com `T`, visão do apresentador com `S`). Adaptações: paleta azul/escura do projeto, sem os logotipos do Quarkus Club (a sessão não é do clube), tema escuro por padrão. 15 telas (o slide 8 do roteiro tem duas telas). O slide de resultados é renderizado pelo Qute a partir de `src/main/resources/slides/captured-retrieval.json` (captura real, só repositórios públicos). Os trechos de código são cópias literais do código-fonte, e `SlidesResourceTest` falha se alguma linha de código do slide não existir nos arquivos reais. As notas vêm de `docs/presentation/tools/notes.cjs`, a mesma fonte do PPTX; `node docs/presentation/tools/build-slides.cjs` regenera o template.
- **PPTX (backup):** `vector-search-quarkus.pptx` (14 slides 16:9, notas embutidas), gerado por `docs/presentation/tools/build-deck.cjs` (dependência `pptxgenjs` isolada em `tools/package.json`).
- Verificação visual do deck web feita no Chromium a 1280×720 (15 telas, sem erros de console, painel de notas abre com `N`). PowerPoint real e Safari/Firefox não testados.
- Só versão em português (o deck do Book Club é bilíngue; esta palestra é em PT-BR). QR code não gerado. Arte/logotipo oficial do evento não usados.
