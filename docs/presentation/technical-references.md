# Referências técnicas

Links para documentação primária. Eles foram escolhidos por serem as fontes oficiais de cada tema; **não foram reabertos um a um na preparação deste material**, então confirme-os antes de divulgar.

## Quarkus e Java
- Quarkus guides: https://quarkus.io/guides/
- Quarkus + Flyway: https://quarkus.io/guides/flyway
- Quarkus + Qute (templates): https://quarkus.io/guides/qute
- Quarkus LangChain4j (extensão usada no projeto): https://docs.quarkiverse.io/quarkus-langchain4j/dev/index.html
- LangChain4j (`EmbeddingModel`, `TextSegment`, tools): https://docs.langchain4j.dev/

## PostgreSQL e pgvector
- pgvector (tipos `vector`, operadores `<->`, `<#>`, `<=>`, índices HNSW e IVFFlat, filtragem): https://github.com/pgvector/pgvector
- PostgreSQL Full-Text Search: https://www.postgresql.org/docs/current/textsearch.html
- Imagem usada no `compose.yml`: `pgvector/pgvector:pg17` — https://hub.docker.com/r/pgvector/pgvector

## Embeddings e similaridade
- Gemini API, embeddings (`gemini-embedding-001`, task types, `outputDimensionality`): https://ai.google.dev/gemini-api/docs/embeddings
- Similaridade de cosseno: https://en.wikipedia.org/wiki/Cosine_similarity
- HNSW (artigo original, Malkov & Yashunin): https://arxiv.org/abs/1603.09320

## RAG
- Lewis et al., *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks* (2020): https://arxiv.org/abs/2005.11401

## Mapeamento slide → fonte
| Slide | Tema | Fonte |
|---|---|---|
| 3 | Full-Text Search | PostgreSQL docs |
| 4 | Embeddings, dimensionalidade, task types | Gemini API docs |
| 6 | Cosseno, operador `<=>` | Wikipedia, pgvector README |
| 7 | `VECTOR(n)`, índices ANN, filtros | pgvector README |
| 8 | `EmbeddingModel` em Java | LangChain4j docs |
| 11 | RAG | Lewis et al. 2020 |

Todos os números do slide 10 vêm de `src/main/resources/slides/captured-retrieval.json` (captura real do projeto), não de referências externas.
