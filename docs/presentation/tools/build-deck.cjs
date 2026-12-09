// Builds vector-search-quarkus.pptx and speaker-notes.md.
// Dev-only tooling, separate from the application:  cd docs/presentation/tools && npm install && npm run build
const path = require('path');
const fs = require('fs');
const PptxGenJS = require('pptxgenjs');
const notes = require('./notes.cjs');
const captured = require('../../../src/main/resources/slides/captured-retrieval.json');

const OUT = path.resolve(__dirname, '..');
const C = { bg: '0B1220', panel: '131C2E', line: '2A3A56', text: 'F1F5F9', muted: 'A8B5C9', blue: '60A5FA', blue2: '2563EB', teal: '2DD4BF', amber: 'FBBF24', purple: 'A78BFA', red: 'F87171' };
const F = 'Calibri', M = 'Consolas';
const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
pptx.title = 'Vector Search com Quarkus';
pptx.author = 'Erick Murakami';

let n = 0;
function slide(title, kicker, size = 32) {
  const s = pptx.addSlide();
  s.background = { color: C.bg };
  const i = n++;
  if (title) {
    if (kicker) s.addText(kicker.toUpperCase(), { x: 0.6, y: 0.3, w: 9, h: 0.3, fontFace: M, fontSize: 12, color: C.blue, charSpacing: 2 });
    s.addText(title, { x: 0.6, y: 0.55, w: 12.1, h: size < 32 ? 1.1 : 0.8, fontFace: F, fontSize: size, bold: true, color: C.text, margin: 0, valign: 'top' });
    s.addText('Vector Search com Quarkus · Java Noroeste', { x: 0.6, y: 7.05, w: 8, h: 0.3, fontFace: F, fontSize: 11, color: C.muted });
    s.addText(String(i + 1), { x: 12.2, y: 7.05, w: 0.5, h: 0.3, fontFace: F, fontSize: 11, color: C.muted, align: 'right' });
  }
  const nt = notes[i];
  s.addNotes(`OBJETIVO: ${nt.objective}\nMENSAGEM-CHAVE: ${nt.key}\nTEMPO: ${nt.time}\n\n${nt.say}\n\nTRANSIÇÃO: ${nt.next}`);
  return s;
}
const card = (s, x, y, w, h, opts = {}) => s.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: opts.fill || C.panel }, line: { color: opts.line || C.line, width: 1 } });
const txt = (s, t, x, y, w, h, o = {}) => s.addText(t, { x, y, w, h, fontFace: F, fontSize: 18, color: C.text, valign: 'top', margin: 0, ...o });
const code = (s, t, x, y, w, h, size = 14) => { card(s, x, y, w, h, { fill: '0A0F1A' }); s.addText(t, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: h - 0.24, fontFace: M, fontSize: size, color: 'D6E2F5', valign: 'top', margin: 0 }); };

// 1 — Opening
{
  const s = slide();
  s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 2.2, w: 0.08, h: 1.9, fill: { color: C.blue }, line: { color: C.blue } });
  txt(s, 'Vector Search com Quarkus', 0.95, 2.1, 11.5, 1.2, { fontSize: 54, bold: true });
  txt(s, 'Busca semântica com embeddings, PostgreSQL e pgvector em Java', 0.95, 3.35, 11.5, 0.6, { fontSize: 24, color: C.muted });
  txt(s, 'Erick Murakami', 0.95, 5.1, 8, 0.5, { fontSize: 26, bold: true });
  txt(s, 'Java Backend Developer · Genesys Software', 0.95, 5.6, 8, 0.4, { fontSize: 18, color: C.muted });
  txt(s, 'Java Noroeste · 14/12/2026', 0.95, 6.1, 8, 0.4, { fontSize: 18, color: C.blue });
}

// 2 — Problem
{
  const s = slide('Como encontrar o que procuramos quando o documento não tem as palavras da pesquisa?', 'O problema', 28);
  card(s, 0.6, 2.0, 5.9, 2.3); txt(s, 'PERGUNTA', 0.85, 2.15, 5, 0.3, { fontFace: M, fontSize: 12, color: C.blue });
  txt(s, '“Como o sistema isola os dados de clientes diferentes?”', 0.85, 2.55, 5.4, 1.4, { fontSize: 24, italic: true });
  card(s, 6.85, 2.0, 5.9, 2.3); txt(s, 'TRECHO ENCONTRADO · README público (em inglês)', 7.1, 2.15, 5.5, 0.3, { fontFace: M, fontSize: 12, color: C.blue });
  txt(s, '## Shared schema vs. schema-per-tenant', 7.1, 2.65, 5.4, 0.6, { fontFace: M, fontSize: 18 });
  txt(s, 'similaridade cosseno 0,715 (resultado real do projeto)', 7.1, 3.5, 5.4, 0.5, { fontSize: 16, color: C.muted });
  s.addText('→', { x: 6.45, y: 2.8, w: 0.45, h: 0.5, fontSize: 26, color: C.blue, fontFace: F, align: 'center', margin: 0 });
  txt(s, 'A pergunta não contém “tenant” e está em outro idioma.', 0.6, 4.55, 12, 0.5, { fontSize: 22, color: C.text });
  card(s, 0.6, 5.35, 12.15, 1.35);
  txt(s, [{ text: 'Busca exata e Full-Text continuam essenciais', options: { bold: true, breakLine: true } }, { text: 'IDs, códigos, mensagens de erro e termos técnicos precisos pedem correspondência literal. O problema aqui é outro.', options: {} }], 0.85, 5.5, 11.6, 1.1, { fontSize: 18 });
}

// 3 — Strategies
{
  const s = slide('Estratégias de busca', 'Comparação');
  const head = t => ({ text: t, options: { bold: true, color: C.blue, fill: { color: C.panel }, fontSize: 16 } });
  const cell = (t, o = {}) => ({ text: t, options: { color: C.text, fontSize: 16, ...o } });
  const rows = [
    [head('Estratégia'), head('Como funciona'), head('Bom para'), head('Limitação')],
    [cell('Exata', { bold: true }), cell('Igualdade, LIKE'), cell('IDs, códigos, filtros'), cell('Não entende sinônimos nem paráfrases')],
    [cell('Full-Text', { bold: true }), cell('Termos, stemming, ranking (tsvector)'), cell('Siglas, nomes, termos específicos'), cell('Depende das palavras usadas')],
    [cell('Vetorial', { bold: true }), cell('Similaridade entre embeddings'), cell('Perguntas em linguagem natural, paráfrases'), cell('Pode trazer algo “parecido” mas inútil; exige modelo de embeddings')],
    [cell('Híbrida', { bold: true }), cell('Combina lexical + vetorial'), cell('Quando termos exatos e significado importam'), cell('Mais complexa. Este projeto não implementa')],
  ];
  s.addTable(rows, { x: 0.6, y: 1.6, w: 12.15, colW: [1.8, 3.2, 3.5, 3.65], border: { type: 'solid', color: C.line, pt: 1 }, fontFace: F, valign: 'middle', rowH: [0.5, 0.95, 0.95, 1.1, 1.1], fill: { color: C.bg }, margin: [0.05, 0.12, 0.05, 0.12] });
  txt(s, 'Nenhuma é universalmente melhor: depende da pergunta.', 0.6, 6.45, 12, 0.4, { fontSize: 18, color: C.muted });
}

// 4 — Embedding
{
  const s = slide('O que é um embedding?', 'Conceito');
  const box = (x, label, sub, color) => { card(s, x, 1.9, 3.4, 1.7, { line: color }); txt(s, label, x + 0.1, 2.15, 3.2, 0.6, { fontSize: 21, bold: true, align: 'center' }); txt(s, sub, x + 0.15, 2.85, 3.1, 0.6, { fontSize: 15, color: C.muted, align: 'center' }); };
  box(0.6, 'Texto', '“Shared schema vs. schema-per-tenant…”', C.line);
  box(4.95, 'Modelo de embedding', 'gemini-embedding-001', C.blue);
  box(9.3, 'Vetor', 'float[1024]', C.blue2);
  s.addText('→', { x: 4.0, y: 2.4, w: 0.9, h: 0.6, fontSize: 36, color: C.blue, align: 'center', fontFace: F, margin: 0 });
  s.addText('→', { x: 8.35, y: 2.4, w: 0.9, h: 0.6, fontSize: 36, color: C.blue, align: 'center', fontFace: F, margin: 0 });
  for (let i = 0; i < 9; i++) s.addShape(pptx.ShapeType.rect, { x: 9.45 + i * 0.33, y: 3.95, w: 0.28, h: 0.28, fill: { color: i === 8 ? C.bg : C.blue2 }, line: { color: C.blue2 } });
  s.addText('… 1024 números', { x: 9.3, y: 4.3, w: 3.4, h: 0.3, fontFace: F, fontSize: 13, color: C.muted, margin: 0 });
  txt(s, [
    { text: 'Cada dimensão é uma característica aprendida pelo modelo, não uma categoria legível por humanos.', options: { bullet: true, breakLine: true } },
    { text: 'Documentos e perguntas usam o mesmo modelo e a mesma dimensionalidade.', options: { bullet: true, breakLine: true } },
    { text: 'No projeto: 1024 dimensões (outputDimensionality) e a coluna VECTOR(1024).', options: { bullet: true } },
  ], 0.6, 4.7, 8.4, 2.2, { fontSize: 18, paraSpaceAfter: 6 });
}

// 5 — Semantic proximity
{
  const s = slide('Proximidade semântica', 'Conceito');
  card(s, 0.6, 1.5, 7.4, 5.2);
  const pts = [
    [1.6, 2.4, C.blue, 'isolamento de dados\nentre clientes'], [2.7, 3.3, C.blue, 'schema-per-tenant'], [1.5, 3.7, C.blue, 'multitenancy'],
    [5.2, 2.2, C.teal, 'rate limit'], [6.2, 3.0, C.teal, 'Redis + Lua'],
    [4.4, 5.6, C.muted, 'receita de bolo'],
  ];
  for (const [x, y, col, label] of pts) {
    s.addShape(pptx.ShapeType.ellipse, { x, y, w: 0.28, h: 0.28, fill: { color: col }, line: { color: col } });
    s.addText(label, { x: x + 0.35, y: y - 0.12, w: 2.2, h: 0.55, fontFace: F, fontSize: 14, color: C.text, margin: 0, valign: 'middle' });
  }
  s.addShape(pptx.ShapeType.star5, { x: 3.1, y: 2.5, w: 0.4, h: 0.4, fill: { color: C.amber }, line: { color: C.amber } });
  s.addText('pergunta', { x: 3.55, y: 2.45, w: 1.4, h: 0.5, fontFace: F, fontSize: 14, bold: true, color: C.amber, margin: 0, valign: 'middle' });
  s.addText('ILUSTRAÇÃO CONCEITUAL · 2 dimensões · pontos não são vetores reais', { x: 0.8, y: 6.2, w: 7, h: 0.3, fontFace: M, fontSize: 11, color: C.muted, margin: 0 });
  txt(s, [
    { text: 'Significado próximo → vetores próximos.', options: { bullet: true, breakLine: true } },
    { text: 'Buscar = achar os pontos mais próximos da pergunta.', options: { bullet: true, breakLine: true } },
    { text: 'Em 1024 dimensões a ideia é a mesma; só não dá para desenhar.', options: { bullet: true } },
  ], 8.5, 1.7, 4.3, 4.5, { fontSize: 22, paraSpaceAfter: 14 });
}

// 6 — Cosine, Top-K
{
  const s = slide('Similaridade de cosseno, Top-K e limiar', 'Conceito');
  card(s, 0.6, 1.55, 7.2, 1.7);
  txt(s, 'cos(A, B) = (A · B) / (‖A‖ ‖B‖)', 0.85, 1.8, 6.8, 0.6, { fontFace: M, fontSize: 24, color: C.blue });
  txt(s, 'distância = 1 − cos   (pgvector: operador <=>)\nsimilaridade = 1 − distância', 0.85, 2.5, 6.8, 0.7, { fontFace: M, fontSize: 16, color: C.muted });
  // angle sketch
  s.addShape(pptx.ShapeType.line, { x: 9.0, y: 3.0, w: 3.0, h: 0, line: { color: C.blue, width: 3, endArrowType: 'triangle' } });
  s.addShape(pptx.ShapeType.line, { x: 9.0, y: 1.6, w: 2.4, h: 1.4, line: { color: C.amber, width: 3, endArrowType: 'triangle' }, flipV: true });
  s.addText('ângulo pequeno → cosseno próximo de 1', { x: 8.4, y: 3.2, w: 4.4, h: 0.4, fontFace: F, fontSize: 14, color: C.muted, align: 'center', margin: 0 });
  const mini = (x, t, d) => { card(s, x, 3.75, 3.9, 1.5); txt(s, t, x + 0.2, 3.9, 3.5, 0.4, { bold: true, color: C.blue, fontSize: 20 }); txt(s, d, x + 0.2, 4.4, 3.5, 0.8, { fontSize: 16 }); };
  mini(0.6, 'Ranking', 'Ordenar por similaridade, da maior para a menor.');
  mini(4.7, 'Top-K', 'Ficar com os K primeiros. No projeto, K = 8.');
  mini(8.8, 'Limiar', 'Corte mínimo. No projeto, 0,65, só no modo OVERVIEW.');
  card(s, 0.6, 5.5, 12.15, 1.2, { line: C.amber });
  txt(s, [{ text: 'Similaridade ≠ confiança ≠ verdade. ', options: { bold: true, color: C.amber } }, { text: '0,74 não é “74% de certeza”: é um número para ordenar resultados.', options: {} }], 0.85, 5.7, 11.6, 0.9, { fontSize: 22, valign: 'middle' });
}

// 7 — pgvector
{
  const s = slide('PostgreSQL + pgvector', 'Armazenamento');
  code(s, `-- V2__document_embeddings.sql
embedding VECTOR(1024) NOT NULL

-- DocumentChunkRepository (modo FOCUSED, simplificado)
SELECT id, content, source_reference,
       1 - (embedding <=> CAST(? AS vector)) AS similarity
FROM document_chunk
WHERE dev_id = ?
  AND access_scope = 'PUBLIC'
ORDER BY similarity DESC, id
LIMIT ?`, 0.6, 1.55, 7.6, 4.3, 15);
  txt(s, [
    { text: 'Coluna VECTOR(n) guarda o embedding.', options: { bullet: true, breakLine: true } },
    { text: '<=> calcula a distância de cosseno.', options: { bullet: true, breakLine: true } },
    { text: 'ORDER BY + LIMIT = ranking e Top-K.', options: { bullet: true, breakLine: true } },
    { text: 'WHERE: filtros de metadados em SQL comum (desenvolvedor, escopo).', options: { bullet: true } },
  ], 8.6, 1.6, 4.3, 4.3, { fontSize: 19, paraSpaceAfter: 10 });
  card(s, 0.6, 6.0, 12.15, 0.85);
  txt(s, [{ text: 'Índices aproximados (HNSW, IVFFlat) são otimização opcional. ', options: { bold: true } }, { text: 'Este projeto não usa: só btree em dev_id; busca exata sobre centenas de chunks.', options: {} }], 0.85, 6.1, 11.6, 0.65, { fontSize: 17, valign: 'middle' });
}

// 8 — Pipeline
{
  const s = slide('Vector Search com Quarkus', 'Implementação');
  const flow = (y, label, steps, color) => {
    txt(s, label, 0.6, y, 2.0, 0.9, { fontSize: 18, bold: true, color, valign: 'middle' });
    steps.forEach((t, i) => {
      const x = 2.7 + i * 2.55;
      card(s, x, y, 2.15, 0.9, { line: color });
      txt(s, t, x + 0.08, y, 2.0, 0.9, { fontSize: 16, align: 'center', valign: 'middle' });
      if (i < steps.length - 1) s.addText('→', { x: x + 2.15, y, w: 0.4, h: 0.9, fontSize: 24, color, align: 'center', valign: 'middle', fontFace: F, margin: 0 });
    });
  };
  flow(1.5, 'Ingestão', ['Documentos (READMEs)', 'Chunking', 'Embeddings', 'Persistência (pgvector)'], C.blue);
  flow(2.8, 'Consulta', ['Pergunta', 'Embedding da pergunta', 'Similaridade vetorial', 'Trechos relevantes'], C.teal);
  code(s, `// Consulta (PortfolioRetrievalService)
float[] vector = model.embed(TextSegment.from(question.trim()))
                      .content().vector();      // RETRIEVAL_QUERY
return repository.searchSimilar(devId, vector, TOP_K, publicOnly, mode);

// Ingestão (RepositoryIngestionService)
List<Embedding> embeddings = model.embedAll(segments).content();  // RETRIEVAL_DOCUMENT
repository.replaceDocument(devId, sourceReference, chunks);`, 0.6, 4.1, 12.15, 1.95, 14);
  txt(s, 'Chunking: seções por heading Markdown, até 2000 caracteres, overlap de 200 quando a seção é longa.', 0.6, 6.25, 12.1, 0.5, { fontSize: 16, color: C.muted });
}

// 9 — Retrieval decisions
{
  const s = slide('Selecionar resultados é mais que pegar os vizinhos mais próximos', 'Decisões de recuperação');
  const col = (x, name, color, lines) => {
    card(s, x, 1.65, 5.95, 3.55, { line: color });
    txt(s, name, x + 0.25, 1.8, 5.4, 0.5, { fontFace: M, fontSize: 24, bold: true, color });
    txt(s, lines.map((l, i) => ({ text: l, options: { bullet: true, breakLine: i < lines.length - 1 } })), x + 0.25, 2.45, 5.5, 2.7, { fontSize: 18, paraSpaceAfter: 8 });
  };
  col(0.6, 'FOCUSED', C.blue, ['Top 8 por similaridade', 'Sem limiar mínimo', 'Um repositório pode ocupar todas as vagas', 'Sempre devolve até 8']);
  col(6.8, 'OVERVIEW', C.teal, ['Até 8, no máximo 2 por fonte (ROW_NUMBER por source_reference)', 'Similaridade ≥ 0,65', 'Mais diversidade de fontes', 'Pode devolver poucos ou nenhum']);
  const chips = ['Relevância local', 'Diversidade de fontes', 'Quantidade de contexto', 'Limiar'];
  chips.forEach((c, i) => { const x = 0.6 + i * 3.07; card(s, x, 5.55, 2.9, 0.8); txt(s, c, x, 5.55, 2.9, 0.8, { fontSize: 18, align: 'center', valign: 'middle', bold: true }); });
  txt(s, 'Quatro tensões que você decide', 0.6, 6.45, 12, 0.4, { fontSize: 15, color: C.muted });
}

// 10 — Practical comparison
{
  const s = slide('Comparação prática: “Quarkus multitenancy”', 'Resultados reais');
  const q = captured.queries['Quarkus multitenancy'];
  const colorOf = { 'quarkus-schema-per-tenant': C.blue, 'quarkus-portfolio-rag-advisor': C.teal, 'dynamo-fitness-core': C.amber, 'Econolyze': C.purple };
  const draw = (x, label, rows) => {
    const repos = new Set(rows.map(r => r.repo)).size;
    txt(s, `${label} · ${rows.length} trechos · ${repos} repositório${repos > 1 ? 's' : ''}`, x, 1.5, 6, 0.4, { fontFace: M, fontSize: 16, bold: true, color: C.blue });
    rows.forEach((r, i) => {
      const y = 2.0 + i * 0.5;
      const w = 1.2 + (r.similarity - 0.6) / 0.15 * 2.2;
      s.addShape(pptx.ShapeType.rect, { x, y, w, h: 0.38, fill: { color: colorOf[r.repo] || C.muted }, line: { color: C.bg } });
      s.addText(r.similarity.toFixed(3).replace('.', ','), { x: x + 0.08, y, w: 1, h: 0.38, fontFace: M, fontSize: 14, bold: true, color: '0B1220', valign: 'middle', margin: 0 });
    });
  };
  draw(0.6, 'FOCUSED', q.FOCUSED);
  draw(6.9, 'OVERVIEW', q.OVERVIEW);
  const legend = Object.entries(colorOf);
  legend.forEach(([name, col], i) => { s.addShape(pptx.ShapeType.rect, { x: 0.6 + i * 3.05, y: 6.1, w: 0.22, h: 0.22, fill: { color: col }, line: { color: col } }); txt(s, name, 0.9 + i * 3.05, 6.03, 2.7, 0.35, { fontSize: 13, color: C.muted, valign: 'middle' }); });
  const d = captured.queries['Qual é a experiência com Docker e deploy?'];
  txt(s, `Limiar na prática: “Qual é a experiência com Docker e deploy?” → FOCUSED ${d.FOCUSED.length} trechos (${(Math.round(d.FOCUSED.at(-1).similarity * 1000) / 1000).toFixed(3).replace('.', ',')}–${d.FOCUSED[0].similarity.toFixed(3).replace('.', ',')}); OVERVIEW ${d.OVERVIEW.length} trecho.`, 0.6, 6.45, 12.1, 0.35, { fontSize: 14, color: C.text });
  s.addText('Captura real de 09/12/2026 · só repositórios públicos · barras = similaridade cosseno', { x: 0.6, y: 6.75, w: 10, h: 0.25, fontFace: F, fontSize: 11, color: C.muted, margin: 0 });
}

// 11 — RAG
{
  const s = slide('Onde entra o RAG', 'Arquitetura');
  ['Retrieval', 'Augmentation', 'Generation'].forEach((t, i) => {
    const x = 0.6 + i * 4.2;
    card(s, x, 1.65, 3.7, 1.15, { line: i === 0 ? C.blue : C.line, fill: i === 0 ? '12284A' : C.panel });
    txt(s, t, x, 1.8, 3.7, 0.5, { fontSize: 26, bold: true, align: 'center' });
    txt(s, ['busca vetorial', 'trechos entram no prompt', 'o modelo gera a resposta'][i], x, 2.35, 3.7, 0.35, { fontSize: 15, color: C.muted, align: 'center' });
      if (i < 2) s.addText('→', { x: x + 3.7, y: 1.65, w: 0.5, h: 1.15, fontSize: 28, color: C.blue, align: 'center', valign: 'middle', fontFace: F, margin: 0 });
  });
  s.addText([{ text: 'Vector Search é uma técnica de recuperação.', options: { bold: true, breakLine: true } }, { text: 'RAG é uma arquitetura que pode usar essa recuperação para dar contexto a um modelo generativo.', options: {} }], { x: 0.6, y: 3.45, w: 12.15, h: 1.3, fontFace: F, fontSize: 24, color: C.text, margin: 0, valign: 'top' });
  card(s, 0.6, 5.0, 12.15, 1.7);
  txt(s, 'Exemplo: Portfolio RAG Advisor', 0.85, 5.12, 11, 0.4, { fontSize: 16, bold: true, color: C.blue });
  txt(s, 'Pergunta → top-8 trechos → prompt → modelo de chat (LangChain4j) → resposta. As fontes são montadas pelo backend, não pelo modelo.', 0.85, 5.55, 11.6, 0.6, { fontSize: 18 });
  txt(s, 'E o Retrieval Explorer é Vector Search sem nenhum modelo generativo.', 0.85, 6.2, 11.6, 0.4, { fontSize: 16, color: C.muted });
}

// 12 — Trade-offs
{
  const s = slide('Trade-offs de engenharia', 'Lições');
  const items = [
    ['Chunking', '2000 caracteres / overlap 200 foi escolha empírica'],
    ['Modelo de embedding', 'qualidade, idioma, custo; trocar exige reindexar'],
    ['Limiar', 'calibrar com perguntas reais'],
    ['Latência e custo', '1 chamada ao provedor por consulta (+ geração no RAG)'],
    ['Atualização', 'reingestão substitui o documento inteiro'],
    ['Acesso', 'filtro por escopo no SQL; não é autenticação'],
    ['Dados privados', 'o texto vai ao provedor de embeddings; alias não garante sigilo'],
    ['Híbrida', 'preferível quando termos exatos importam'],
    ['Só README', 'evidência fraca: README não é código'],
    ['Avaliação', 'não medi precisão/recall; sem benchmark'],
  ];
  items.forEach(([k, v], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.6 + col * 6.15, y = 1.55 + row * 1.04;
    card(s, x, y, 6.0, 0.92);
    txt(s, k, x + 0.2, y + 0.07, 5.6, 0.32, { fontSize: 16, bold: true, color: C.blue });
    txt(s, v, x + 0.2, y + 0.4, 5.6, 0.48, { fontSize: 14, color: C.text });
  });
}

// 13 — Takeaways
{
  const s = slide('Principais aprendizados', 'Resumo');
  const t = [
    'Vector Search recupera por similaridade semântica aprendida.',
    'Qualidade do embedding e do chunking influencia o resultado.',
    'PostgreSQL + pgvector permite uma implementação prática.',
    'Quarkus orquestra ingestão e recuperação.',
    'Similaridade não garante relevância nem correção.',
    'Boa recuperação exige decisões de engenharia e avaliação.',
  ];
  t.forEach((line, i) => {
    const y = 1.5 + i * 0.88;
    s.addText(String(i + 1), { x: 0.6, y, w: 0.65, h: 0.65, shape: pptx.ShapeType.ellipse, fill: { color: C.blue2 }, fontFace: F, fontSize: 22, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', margin: 0 });
    txt(s, line, 1.5, y, 11.2, 0.65, { fontSize: 24, valign: 'middle' });
  });
}

// 14 — Closing
{
  const s = slide();
  txt(s, 'Obrigado!', 0.95, 1.6, 11, 1.2, { fontSize: 60, bold: true });
  txt(s, 'Perguntas?', 0.95, 2.8, 11, 0.6, { fontSize: 28, color: C.muted });
  card(s, 0.95, 4.0, 7.4, 1.4);
  txt(s, 'Código do projeto', 1.2, 4.12, 6.9, 0.35, { fontSize: 14, color: C.blue, fontFace: M });
  txt(s, 'github.com/ErickMurakami/quarkus-portfolio-rag-advisor', 1.2, 4.55, 6.9, 0.5, { fontSize: 20, fontFace: M });
  txt(s, 'Erick Murakami · Java Backend Developer · Genesys Software', 0.95, 6.1, 11, 0.4, { fontSize: 18, color: C.muted });
  txt(s, 'Java Noroeste · 14/12/2026', 0.95, 6.5, 11, 0.4, { fontSize: 16, color: C.blue });
  // QR code (optional): drop docs/presentation/qr.png next to this script's output to include it.
  const qr = path.join(OUT, 'qr.png');
  if (fs.existsSync(qr)) s.addImage({ path: qr, x: 9.3, y: 3.7, w: 2.2, h: 2.2 });
}

// speaker-notes.md
let md = `# Notas do apresentador — Vector Search com Quarkus\n\nJava Noroeste · 14/12/2026 · Erick Murakami\n\nVersão principal: ~22 minutos de fala (soma dos tempos abaixo) + demo opcional de ~5 minutos (ver \`demo-checklist.md\`).\n\n**Deck web:** \`http://127.0.0.1:8000/slides\` (Qute + reveal.js; teclas: \`N\` notas, \`T\` tema, \`S\` visão do apresentador, \`F\` tela cheia). Ele tem 15 telas: o slide 8 aqui corresponde a duas telas (diagrama e código). O PPTX é o backup.\n\n**Versão curta (~15 min):** resuma os slides 3, 7 e 12 em uma frase cada, pule a segunda metade do slide 6 e use apenas os dados capturados no slide 10, sem demo.\n\n`;
notes.forEach((nt, i) => {
  md += `## Slide ${i + 1} — ${nt.title} (${nt.time})\n\n**Objetivo de aprendizagem:** ${nt.objective}\n\n**Mensagem-chave:** ${nt.key}\n\n**Explicação sugerida:**\n\n${nt.say.split('\n').map(l => l.trim()).join('\n\n')}\n\n**Transição:** ${nt.next}\n\n`;
  if (nt.deeper) md += `### Notas técnicas para perguntas\n\n${nt.deeper}\n\n`;
});
fs.writeFileSync(path.join(OUT, 'speaker-notes.md'), md);
pptx.writeFile({ fileName: path.join(OUT, 'vector-search-quarkus.pptx') }).then(f => console.log('wrote', f));
