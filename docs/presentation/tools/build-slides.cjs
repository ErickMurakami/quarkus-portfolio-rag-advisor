// Generates src/main/resources/templates/slides.html (Qute + reveal.js) from the same notes as the PPTX.
// Run:  node docs/presentation/tools/build-slides.cjs
const fs = require('fs');
const path = require('path');
const notes = require('./notes.cjs');
const OUT = path.resolve(__dirname, '../../../src/main/resources/templates/slides.html');

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const noteOf = i => {
  const n = notes[i];
  const text = `${n.say}\n\nTransição: ${n.next}\n\nTempo: ${n.time}`;
  if (/[{}]/.test(text)) throw new Error('Qute-significant brace in notes of slide ' + (i + 1));
  return `          <aside class="notes">\n${esc(text).split('\n').map(l => '            ' + l.trim()).join('\n')}\n          </aside>`;
};
const code = (lang, text) => `<pre><code class="language-${lang}">{|${esc(text)}|}</code></pre>`;
const slides = [];
const add = html => slides.push(html);

add(`<section class="cover">
          <div class="kicker">Java Noroeste · 14/12/2026</div>
          <h1>Vector <em>Search</em> com Quarkus</h1>
          <p class="title-sub"><strong>Busca semântica com embeddings, PostgreSQL e pgvector em Java</strong></p>
          <div class="byline"><span>Erick Murakami</span><span class="dot">/</span><span class="where">Java Backend Developer · Genesys Software</span></div>
{{N0}}
        </section>`);

add(`<section>
          <div class="kicker">O problema</div>
          <h2>Como encontrar o que procuramos quando o documento <em>não tem as palavras</em> da pesquisa?</h2>
          <div class="duo">
            <div class="col"><h3>Pergunta</h3><ul><li>“Como o sistema isola os dados de clientes diferentes?”</li></ul></div>
            <div class="col"><h3>Trecho encontrado · README público (inglês)</h3><ul><li><code>## Shared schema vs. schema-per-tenant</code></li><li>similaridade cosseno 0,715 (resultado real)</li></ul></div>
          </div>
          <p class="sub">A pergunta não contém “tenant” e está em outro idioma. Busca exata e Full-Text continuam essenciais para IDs, códigos e termos precisos.</p>
{{N1}}
        </section>`);

add(`<section>
          <div class="kicker">Comparação</div>
          <h2>Estratégias de <em>busca</em></h2>
          <div class="cards four">
            <div class="card"><span class="n">EXATA · = / LIKE</span><h3>Valores literais</h3><p>Bom para IDs, códigos e filtros. Não entende sinônimos nem paráfrases.</p></div>
            <div class="card"><span class="n">FULL-TEXT · TSVECTOR</span><h3>Termos e ranking</h3><p>Bom para siglas, nomes e termos específicos. Depende das palavras usadas.</p></div>
            <div class="card"><span class="n">VETORIAL · EMBEDDINGS</span><h3>Similaridade de significado</h3><p>Bom para perguntas em linguagem natural. Pode trazer algo parecido mas inútil.</p></div>
            <div class="card"><span class="n">HÍBRIDA</span><h3>Lexical + vetorial</h3><p>Quando termos exatos e significado importam. Mais complexa; este projeto não implementa.</p></div>
          </div>
          <p class="sub">Nenhuma é universalmente melhor: depende da pergunta.</p>
{{N2}}
        </section>`);

add(`<section>
          <div class="kicker">Conceito</div>
          <h2>O que é um <em>embedding</em>?</h2>
          <div class="flow">
            <div class="box">Texto<small>“Shared schema vs. schema-per-tenant…”</small></div><div class="arrow">→</div>
            <div class="box">Modelo de embedding<small>gemini-embedding-001</small></div><div class="arrow">→</div>
            <div class="box">Vetor<small>float[1024]</small></div>
          </div>
          <ul class="big-list">
            <li>Cada dimensão é uma característica aprendida pelo modelo, não uma categoria legível.</li>
            <li>Documentos e perguntas usam o mesmo modelo e a mesma dimensionalidade.</li>
            <li>No projeto: 1024 dimensões e a coluna <code>VECTOR(1024)</code>.</li>
          </ul>
{{N3}}
        </section>`);

add(`<section class="figure plot">
          <div class="kicker">Conceito</div>
          <h2>Proximidade <em>semântica</em></h2>
          <div class="sidebyside">
            <figure>
              <svg viewBox="0 0 640 400" role="img" aria-label="Ilustração conceitual em duas dimensões: pontos de significado parecido ficam agrupados e a pergunta fica perto do grupo de isolamento de dados">
                <rect x="1" y="1" width="638" height="398" rx="10" fill="none" stroke="var(--line)" stroke-width="2"/>
                <g fill="#60a5fa"><circle cx="110" cy="110" r="10"/><circle cx="210" cy="190" r="10"/><circle cx="90" cy="220" r="10"/></g>
                <g fill="#2dd4bf"><circle cx="440" cy="90" r="10"/><circle cx="540" cy="160" r="10"/></g>
                <circle cx="330" cy="330" r="10" fill="#94a3b8"/>
                <text x="252" y="162" font-size="40" fill="#fbbf24" text-anchor="middle">★</text>
                <g fill="var(--ink)" font-size="19" font-family="sans-serif">
                  <text x="126" y="106">isolamento de dados</text><text x="224" y="196">schema-per-tenant</text><text x="106" y="252">multitenancy</text>
                  <text x="388" y="124">rate limit</text><text x="500" y="190">Redis + Lua</text><text x="346" y="336">receita de bolo</text>
                  <text x="292" y="156" fill="#fbbf24" font-weight="700">pergunta</text>
                </g>
              </svg>
              <figcaption class="cap">ILUSTRAÇÃO CONCEITUAL · 2 dimensões · não são vetores reais</figcaption>
            </figure>
            <ul>
              <li>Significado próximo → vetores próximos.</li>
              <li>Buscar = achar os pontos mais próximos da pergunta.</li>
              <li>Em 1024 dimensões a ideia é a mesma.</li>
            </ul>
          </div>
{{N4}}
        </section>`);

add(`<section>
          <div class="kicker">Conceito</div>
          <h2>Cosseno, <em>Top-K</em> e limiar</h2>
          <div class="formula">cos(A, B) = (A · B) / (‖A‖ ‖B‖)</div>
          <div class="formula-sub">distância = 1 − cos &nbsp;(pgvector: operador <code>&lt;=&gt;</code>)<br>similaridade = 1 − distância</div>
          <div class="cards">
            <div class="card"><span class="n">RANKING</span><p>Ordenar por similaridade, da maior para a menor.</p></div>
            <div class="card"><span class="n">TOP-K</span><p>Ficar com os K primeiros. No projeto, K = 8.</p></div>
            <div class="card"><span class="n">LIMIAR</span><p>Corte mínimo. No projeto, 0,65, só no modo OVERVIEW.</p></div>
          </div>
          <div class="warn-box"><strong>Similaridade ≠ confiança ≠ verdade.</strong> 0,74 não é “74% de certeza”: é um número para ordenar.</div>
{{N5}}
        </section>`);

add(`<section class="code small">
          <div class="kicker">PostgreSQL + pgvector</div>
          <span class="filename">V2__document_embeddings.sql · DocumentChunkRepository.java (trechos do modo FOCUSED)</span>
          ${code('sql', `embedding VECTOR(1024) NOT NULL

1 - (embedding <=> CAST(? AS vector))
    AS similarity
FROM document_chunk
WHERE dev_id = ?
AND access_scope = 'PUBLIC'
ORDER BY similarity DESC, id
LIMIT ?`)}
          <p class="sub"><code>&lt;=&gt;</code> = distância de cosseno. Índices aproximados (HNSW, IVFFlat) são otimização opcional; este projeto <strong>não usa</strong>, só btree em <code>dev_id</code>.</p>
{{N6}}
        </section>`);

add(`<section>
          <div class="kicker">Implementação</div>
          <h2>Vector Search com <em>Quarkus</em></h2>
          <p class="flow-label">Ingestão</p>
          <div class="flow tight"><div class="box">Documentos (READMEs)</div><div class="arrow">→</div><div class="box">Chunking</div><div class="arrow">→</div><div class="box">Embeddings</div><div class="arrow">→</div><div class="box">Persistência (pgvector)</div></div>
          <p class="flow-label">Consulta</p>
          <div class="flow tight"><div class="box">Pergunta</div><div class="arrow">→</div><div class="box">Embedding da pergunta</div><div class="arrow">→</div><div class="box">Similaridade vetorial</div><div class="arrow">→</div><div class="box">Trechos relevantes</div></div>
          <p class="sub">Chunking: seções por heading Markdown, até 2000 caracteres, overlap de 200 quando a seção é longa.</p>
{{N7}}
        </section>`);

add(`<section class="code small">
          <div class="kicker">Implementação</div>
          <span class="filename">PortfolioRetrievalService.java · RepositoryIngestionService.java</span>
          ${code('java', `float[] vector = model.embed(TextSegment.from(question.trim())).content().vector();

return repository.searchSimilar(devId, vector, TOP_K, publicOnly, mode);

List<Embedding> embeddings = model.embedAll(segments).content();

repository.replaceDocument(devId, readme.sourceReference(), chunks);`)}
          <p class="sub">Consulta: <code>RETRIEVAL_QUERY</code>. Ingestão: <code>RETRIEVAL_DOCUMENT</code>. Mesmo modelo, 1024 dimensões.</p>
{{N7b}}
        </section>`);

add(`<section>
          <div class="kicker">Decisões de recuperação</div>
          <h2>Mais que pegar os vizinhos <em>mais próximos</em></h2>
          <div class="duo">
            <div class="col"><h3>FOCUSED</h3><ul><li>Top 8 por similaridade</li><li>Sem limiar mínimo</li><li>Um repositório pode ocupar todas as vagas</li></ul></div>
            <div class="col"><h3>OVERVIEW</h3><ul><li>Até 8, no máximo 2 por fonte</li><li>Similaridade ≥ 0,65</li><li>Mais diversidade; pode devolver poucos ou nenhum</li></ul></div>
          </div>
          <div class="chips"><span>Relevância local</span><span>Diversidade de fontes</span><span>Quantidade de contexto</span><span>Limiar</span></div>
{{N8}}
        </section>`);

add(`<section>
          <div class="kicker">Resultados reais · pergunta: “Quarkus multitenancy”</div>
          <h2>Comparação <em>prática</em></h2>
          <div class="bars">
            <div><h3>FOCUSED · {focused.size} trechos · {focusedRepos} repositório(s)</h3>
              {#for b in focused}<div class="row tone-{b.tone}" style="width: {b.width}%" title="{b.repo}">{b.label}</div>{/for}</div>
            <div><h3>OVERVIEW · {overview.size} trechos · {overviewRepos} repositórios</h3>
              {#for b in overview}<div class="row tone-{b.tone}" style="width: {b.width}%" title="{b.repo}">{b.label}</div>{/for}</div>
          </div>
          <div class="legend">{#for l in legend}<span><i class="tone-{l.tone}"></i>{l.repo}</span>{/for}</div>
          <p class="small-note">Limiar: “Qual é a experiência com Docker e deploy?” → FOCUSED {dockerFocusedCount} trechos ({dockerFocusedMin}–{dockerFocusedMax}); OVERVIEW {dockerOverviewCount} trecho. Captura real de {capturedAt}, só públicos; barras = similaridade cosseno.</p>
{{N9}}
        </section>`);

add(`<section>
          <div class="kicker">Arquitetura</div>
          <h2>Onde entra o <em>RAG</em></h2>
          <div class="flow"><div class="box">Retrieval<small>busca vetorial</small></div><div class="arrow">→</div><div class="box">Augmentation<small>trechos entram no prompt</small></div><div class="arrow">→</div><div class="box">Generation<small>o modelo gera a resposta</small></div></div>
          <div class="key-box"><strong>Vector Search é uma técnica de recuperação.</strong> RAG é uma arquitetura que pode usar essa recuperação para dar contexto a um modelo generativo.</div>
          <p class="small-note">Exemplo: Portfolio RAG Advisor — pergunta → top-8 trechos → prompt → modelo de chat (LangChain4j) → resposta; as fontes são montadas pelo backend. O Retrieval Explorer é Vector Search sem modelo generativo.</p>
{{N10}}
        </section>`);

add(`<section>
          <div class="kicker">Demonstração ao vivo</div>
          <h2>Hora de ver <em>funcionando</em></h2>
          <div class="duo">
            <div class="col"><h3>Roteiro (Retrieval Explorer)</h3><ul>
              <li>Perfil já ingerido: sem ingestão ao vivo</li>
              <li><code>Quarkus multitenancy</code> em FOCUSED, depois OVERVIEW</li>
              <li>Pergunta semântica sobre isolar dados de clientes</li>
              <li>Opcional: Advisor como exemplo de RAG</li>
            </ul></div>
            <div class="col"><h3>Se algo falhar</h3><ul>
              <li>Provedor fora do ar? Voltar ao slide de resultados e dizer que são <strong>capturados</strong></li>
              <li>Nunca apresentar captura como execução ao vivo</li>
            </ul></div>
          </div>
          <p class="demo-cta"><a class="demo-link" href="{demoUrl}" target="_blank" rel="noopener">Abrir a aplicação ↗</a><span>abre em outra aba; use “← Slides” (canto superior) para voltar aqui</span></p>
{{NDEMO}}
        </section>`);

add(`<section>
          <div class="kicker">Lições</div>
          <h2>Trade-offs de <em>engenharia</em></h2>
          <div class="duo">
            <div class="col"><ul>
              <li><strong>Chunking:</strong> 2000/200 foi escolha empírica</li>
              <li><strong>Modelo:</strong> qualidade, idioma, custo; trocar exige reindexar</li>
              <li><strong>Limiar:</strong> calibrar com perguntas reais</li>
              <li><strong>Latência e custo:</strong> 1 chamada ao provedor por consulta</li>
              <li><strong>Atualização:</strong> reingestão substitui o documento</li>
            </ul></div>
            <div class="col"><ul>
              <li><strong>Acesso:</strong> filtro por escopo no SQL; não é autenticação</li>
              <li><strong>Privados:</strong> o texto vai ao provedor; alias não garante sigilo</li>
              <li><strong>Híbrida:</strong> quando termos exatos importam</li>
              <li><strong>Só README:</strong> README não é código</li>
              <li><strong>Avaliação:</strong> sem benchmark de precisão/recall</li>
            </ul></div>
          </div>
{{N11}}
        </section>`);

add(`<section class="checkpoint">
          <div class="kicker">Principais aprendizados</div>
          <h2>Seis ideias <em>para levar</em></h2>
          <ul>
            <li>Vector Search recupera por similaridade semântica aprendida</li>
            <li>Qualidade do embedding e do chunking influencia o resultado</li>
            <li>PostgreSQL + pgvector permite uma implementação prática</li>
            <li>Quarkus orquestra ingestão e recuperação</li>
            <li>Similaridade não garante relevância nem correção</li>
            <li>Boa recuperação exige decisões de engenharia e avaliação</li>
          </ul>
{{N12}}
        </section>`);

add(`<section class="answer">
          <div class="kicker">Obrigado!</div>
          <h1>Perguntas?</h1>
          <p class="sub">Código: <code>github.com/ErickMurakami/quarkus-portfolio-rag-advisor</code></p>
          <div class="byline"><span>Erick Murakami</span><span class="dot">/</span><span class="where">Java Backend Developer · Genesys Software · Java Noroeste · 14/12/2026</span></div>
{{N13}}
        </section>`);

let body = slides.join('\n\n        ');
const idx = { N0: 0, N1: 1, N2: 2, N3: 3, N4: 4, N5: 5, N6: 6, N7: 7, N7b: 7, N8: 8, N9: 9, N10: 10, N11: 11, N12: 12, N13: 13 };
const demoNote = `          <aside class="notes">
            Demo ao vivo (ver demo-checklist.md). Clique em "Abrir a aplicação": ela abre em outra aba, com o desenvolvedor já selecionado. Faça FOCUSED e depois OVERVIEW com "Quarkus multitenancy", e a pergunta sobre isolar dados de clientes. Ao terminar, o botão "← Slides" volta para esta tela; aperte seta para a direita. Se o Gemini estiver fora, diga que vai mostrar resultados capturados e volte ao slide de resultados. Tempo: ~5:00 (opcional).
          </aside>`;
body = body.replace(/\{\{(N\w+)\}\}/g, (_, k) => k === 'N7b' ? '' : k === 'NDEMO' ? demoNote : noteOf(idx[k]));

const html = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Vector Search com Quarkus · Java Noroeste</title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="/deck/vendor/reset.css" />
    <link rel="stylesheet" href="/deck/vendor/reveal.css" />
    <link rel="stylesheet" href="/deck/deck.css" />
    <script>
      try { if (localStorage.getItem("vs-theme") !== "light") document.documentElement.setAttribute("data-theme", "dark"); }
      catch (e) { document.documentElement.setAttribute("data-theme", "dark"); }
    </script>
  </head>
  <body>
    <div class="reveal">
      <div class="slides">

        ${body}

      </div>
    </div>
    <div class="deck-footer"><span id="stepIndicator" class="step-indicator"></span></div>
    <script src="/deck/vendor/reveal.js"></script>
    <script src="/deck/vendor/notes.js"></script>
    <script src="/deck/vendor/highlight.js"></script>
    <script src="/deck/deck.js"></script>
    <script>initDeck();</script>
  </body>
</html>
`;
fs.writeFileSync(OUT, html);
console.log('wrote', OUT, slides.length, 'sections');
