# Checklist da demo — Vector Search com Quarkus

Objetivo: provar **Vector Search funcionando** (Retrieval Explorer). O Advisor é opcional.

## Aviso de privacidade (leia primeiro)
- O Retrieval Explorer consulta **só** `access_scope = 'PUBLIC'` (verificado no SQL).
- O **Advisor usa também chunks PRIVATE** do desenvolvedor, com alias "Private Repository N". Os aliases **não impedem** que texto privado apareça na resposta gerada (README, seção Privacy).
- O banco local do autor (dev ID 1) tem chunks privados. **Não demonstre o Advisor com esse ID em tela projetada.** Use um perfil só com repositórios públicos, ou pule o Advisor.
- Não abra `.env`, o terminal com variáveis, nem os logs do Quarkus em tela.

## Slides (deck web)
- [ ] Abrir `http://127.0.0.1:8000/slides` (mesma aplicação, sem internet: reveal.js está embutido). `N` mostra as notas na própria janela, `S` abre a visão do apresentador em outra janela, `T` alterna o tema. O slide 10 vem de `captured-retrieval.json` (captura, não execução ao vivo).
- [ ] No slide "Hora de ver funcionando" (logo após "Onde entra o RAG"), o botão **Abrir a aplicação** abre o app em outra aba com o desenvolvedor selecionado (`slides.demo-developer-id`, padrão 1); o botão **← Slides** do app volta para esse slide.
- [ ] Backup: `vector-search-quarkus.pptx`.

## Antes (véspera)
- [ ] `java -version` → JDK 21+ (a build usa `maven.compiler.release=21`; testado aqui com Temurin 25).
- [ ] `./mvnw clean verify` verde (o teste de pgvector usa Testcontainers: precisa de Docker/Podman; sem ele os testes são *skipped*).
- [ ] `.env` com `GEMINI_API_KEY`, `GITHUB_TOKEN`, `AI_API_KEY`, e `AI_BASE_URL=https://api.groq.com/openai/v1/`. O fallback de `AI_BASE_URL` em `application.properties` é diferente. O modelo vem de `AI_CHAT_MODEL` (o `.env.example` fala em `AI_MODEL`, que a aplicação não lê; o default é o mesmo `openai/gpt-oss-20b`).
- [ ] Postgres: `docker compose up -d postgres` (ou `podman compose`) e `pg_isready` ok.
- [ ] Desenvolvedor já ingerido (não ingerir ao vivo): `select count(*), access_scope from document_chunk where dev_id = 1 group by 2;`
- [ ] Subir: `set -a; . ./.env; set +a; ./mvnw quarkus:dev -Dquarkus.http.host=127.0.0.1` (a API só responde em modo dev e em localhost).
- [ ] Verificar a API: `curl -s -X POST 'http://127.0.0.1:8000/api/v1/developers/1/retrieval?mode=FOCUSED' -H 'Content-Type: application/json' -d '{"question":"Quarkus multitenancy"}'`

## Valores esperados (captura de 09/12/2026, já com o limiar 0,68 nos dois modos; ver `src/main/resources/slides/captured-retrieval.json`)
| Pergunta | FOCUSED | OVERVIEW |
|---|---|---|
| Quarkus multitenancy | 8 trechos, 1 repositório, 0,743 → 0,708 | 3 trechos, 2 repositórios, 0,743 → 0,693 |
| Como o sistema isola os dados de clientes diferentes? | 5 trechos, 0,718 → 0,685 | 2 trechos |
| Qual é a experiência com Docker e deploy? | 1 trecho, 0,687 | 1 trecho |

Se você reingerir, os números mudam: recapture e atualize o slide 10.

## Navegador
- [ ] Resolução 1440×900 ou 1366×768, zoom 100% (Ctrl+0); tema escuro, idioma PT.
- [ ] Abrir `http://127.0.0.1:8000/`, ID `1`, **Atualizar**. Aba Perfil carregada.
- [ ] Limpar abas/favoritos/notificações; modo apresentação do SO ligado.

## Roteiro (≈5 min)
1. Perfil: "os READMEs públicos já foram processados" (não rodar ingestão).
2. Explorador de evidências → pergunta: `Quarkus multitenancy` → **Buscar evidências** (FOCUSED).
3. Mostrar chunks e a "Similaridade cosseno"; lembrar que não é probabilidade.
4. Trocar para OVERVIEW → buscar de novo; comparar repositórios distintos e o corte 0,68 (vale para os dois modos). (**Comparar os dois modos** empilha os dois resultados em uma coluna; para a plateia, rodar um por vez é mais legível.)
5. Pergunta semântica: `Como o sistema isola os dados de clientes diferentes?`
6. Opcional: Advisor (veja o aviso de privacidade).

## Provedores
- [ ] Gemini (embeddings) responde: a busca acima funciona. Sem ele **nada** busca (a pergunta precisa de embedding).
- [ ] Groq só para o Advisor. Atenção: no plano usado nos testes, o limite era 8000 tokens/min para `openai/gpt-oss-20b`, e o Advisor com Tool Calling já falhou com 500 por rate limit. Não dependa dele.

## Plano B (transparente)
Se o Gemini ou a rede falhar: dizer "o provedor está indisponível, vou mostrar resultados **capturados**" e usar o slide 10, `src/main/resources/slides/captured-retrieval.json` e as capturas em `screenshots/` (`retrieval-focused-multitenancy.png`, `retrieval-overview-multitenancy.png`, geradas em 09/12/2026 na aplicação real). Nunca apresentar captura como execução ao vivo.
Se o Groq falhar: pular o Advisor; a demo continua válida (é só Vector Search).

## Privacidade (conferir antes de projetar)
- [ ] Nenhuma chave/token na tela. [ ] Nenhum repositório privado visível (o explorador não os mostra; conferir mesmo assim). [ ] Terminal/logs fora da tela.
