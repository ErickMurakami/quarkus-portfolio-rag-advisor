# Notas do apresentador — Vector Search com Quarkus

Java Noroeste · 14/12/2026 · Erick Murakami

Versão principal: ~22 minutos de fala (soma dos tempos abaixo) + demo opcional de ~5 minutos (ver `demo-checklist.md`).

**Deck web:** `http://127.0.0.1:8000/slides` (Qute + reveal.js; teclas: `N` notas, `T` tema, `S` visão do apresentador, `F` tela cheia). Ele tem 15 telas: o slide 8 aqui corresponde a duas telas (diagrama e código). O PPTX é o backup.

**Versão curta (~15 min):** resuma os slides 3, 7 e 12 em uma frase cada, pule a segunda metade do slide 6 e use apenas os dados capturados no slide 10, sem demo.

## Slide 1 — Abertura (0:30)

**Objetivo de aprendizagem:** Situar a plateia: o tema é busca vetorial, não um produto.

**Mensagem-chave:** Hoje a gente fala de Vector Search. O projeto é só o exemplo real.

**Explicação sugerida:**

Boa noite, pessoal. Eu sou o Erick, desenvolvedor backend Java na Genesys. Hoje eu quero falar de uma técnica: busca vetorial, ou Vector Search, e de como dá pra implementar isso com Quarkus e PostgreSQL.

Eu construí um projeto pra estudar isso, mas ele não é o assunto — ele é o laboratório. A ideia é vocês saírem daqui sabendo como começar a fazer isso nos projetos de vocês.

**Transição:** Vou começar com um problema que todo mundo já teve: procurar algo e não achar.

## Slide 2 — O problema da busca (1:30)

**Objetivo de aprendizagem:** Mostrar uma situação em que busca por palavras não basta.

**Mensagem-chave:** Às vezes o documento tem a resposta, mas não tem as palavras da pergunta.

**Explicação sugerida:**

Pensa numa pergunta: "como o sistema isola os dados de clientes diferentes?". Essa frase não tem a palavra "tenant". E o documento que responde isso, no meu caso um README, está em inglês e se chama "Shared schema vs. schema-per-tenant".

Uma busca por palavras exatas não ia achar isso. Uma busca vetorial achou: esse trecho ficou entre os mais próximos, com similaridade cosseno de 0,715. Esse resultado é real, veio do projeto, e é público.

Mas atenção: eu não estou dizendo que busca exata morreu. Se eu quero o pedido 48213 ou uma mensagem de erro específica, busca exata ou full-text é melhor. São ferramentas com pontos fortes diferentes.

**Transição:** Vamos comparar essas estratégias de forma justa.

## Slide 3 — Estratégias de busca (1:30)

**Objetivo de aprendizagem:** Comparar exata, full-text, vetorial e híbrida sem hierarquizar.

**Mensagem-chave:** Cada estratégia resolve um tipo de pergunta. Híbrida combina duas.

**Explicação sugerida:**

Exata: igualdade, LIKE. Perfeita pra IDs, códigos, filtros. Não entende sinônimo.

Full-text: o PostgreSQL já tem, com tsvector. Quebra o texto em termos, faz stemming, rankeia. Ótimo pra termos específicos, siglas, nomes. Ainda depende das palavras usadas.

Vetorial: compara significado, via embeddings. Boa pra pergunta em linguagem natural e paráfrase. O custo: precisa de um modelo de embeddings, e pode trazer algo "parecido" que não ajuda.

Híbrida: junta lexical e vetorial, geralmente fundindo os dois rankings. É a que muita gente acaba usando em produção. O meu projeto NÃO implementa híbrida, só vetorial. Falo disso de novo nos trade-offs.

**Transição:** Antes de comparar vetores, a pergunta é: o que é um vetor de um texto?

## Slide 4 — O que é um embedding (1:30)

**Objetivo de aprendizagem:** Entender texto → modelo → vetor numérico.

**Mensagem-chave:** Embedding é um vetor de números que representa o significado do texto.

**Explicação sugerida:**

Um modelo de embedding recebe um texto e devolve uma lista de números de tamanho fixo. No projeto uso o gemini-embedding-001 do Google, configurado pra 1024 dimensões. Então cada trecho de README vira um float[1024].

Uma dúvida comum: "o que cada dimensão significa?". Resposta honesta: nada que um humano consiga ler. Não existe dimensão "é sobre banco de dados". São características aprendidas pelo modelo durante o treino. O que importa é a geometria: textos com significado parecido ficam perto.

Detalhe prático: o modelo tem modo de documento e modo de consulta. Eu indexo com RETRIEVAL_DOCUMENT e pergunto com RETRIEVAL_QUERY, mesmo modelo, mesmas 1024 dimensões. Não mostrei números reais de vetor porque eles não ensinam nada ao olho.

**Transição:** E "perto" quer dizer o quê? Vamos desenhar em duas dimensões.

## Slide 5 — Proximidade semântica (1:30)

**Objetivo de aprendizagem:** Intuição geométrica de proximidade.

**Mensagem-chave:** Significado parecido → vetores próximos. Em 1024 dimensões é a mesma ideia.

**Explicação sugerida:**

Este desenho é conceitual e está marcado assim: são duas dimensões, não vetores reais. Imagina que cada ponto é um trecho de texto. Os que falam de isolamento de dados entre clientes ficam agrupados. Os que falam de rate limit com Redis ficam em outro canto. Um texto sobre receita de bolo ficaria longe de tudo.

Quando chega uma pergunta, ela também vira ponto, a estrela. Buscar é achar os pontos mais próximos dela. Em 1024 dimensões não dá pra desenhar, mas a lógica é idêntica.

**Transição:** Falta definir "mais próximo": a métrica.

## Slide 6 — Cosseno, Top-K e limiar (2:00)

**Objetivo de aprendizagem:** Cosseno, distância, ranking, Top-K, limiar.

**Mensagem-chave:** Similaridade ordena resultados; não mede confiança nem verdade.

**Explicação sugerida:**

A métrica que eu uso é a similaridade de cosseno: o cosseno do ângulo entre dois vetores. Mesma direção, 1. Perpendiculares, 0. Ela olha a direção, não o tamanho do vetor.

No pgvector o operador <=> devolve a distância de cosseno, que é 1 menos a similaridade. Então eu calculo 1 - (embedding <=> consulta) e ordeno do maior pro menor. Isso é o ranking.

Top-K é quantos resultados eu pego: no projeto, K = 8. Limiar é um corte mínimo: os dois modos, FOCUSED e OVERVIEW, só aceitam similaridade ≥ 0,68. Esse 0,68 foi uma escolha do projeto; limiar precisa ser calibrado com perguntas reais, e depende do modelo.

E o ponto mais importante do slide: 0,74 não significa 74% de certeza. É um número pra ordenar. Um trecho muito parecido pode ser irrelevante ou até errado.

**Transição:** Onde guardar esses vetores e fazer essa conta? No PostgreSQL.

## Slide 7 — PostgreSQL + pgvector (2:00)

**Objetivo de aprendizagem:** Ver como o pgvector armazena e consulta vetores.

**Mensagem-chave:** Uma coluna VECTOR(1024), um operador <=>, e SQL normal em volta.

**Explicação sugerida:**

O pgvector é uma extensão do PostgreSQL. A migration cria a extensão e uma tabela com a coluna embedding VECTOR(1024). A consulta é SQL: calculo a similaridade com <=>, filtro com WHERE, ordeno e limito.

Repara no WHERE: dev_id e access_scope. O bom de usar o Postgres é que o filtro de metadados é SQL comum. Aqui o explorador público só enxerga escopo PUBLIC, e isso é garantido na própria consulta.

Sobre índices: existem índices aproximados, HNSW e IVFFlat, que aceleram a busca perdendo um pouco de exatidão. Este projeto NÃO usa nenhum: só índices btree em dev_id. Com algumas centenas de chunks, a busca exata é suficiente. Com milhões, você vai querer um índice ANN, e aí os filtros interagem com o índice, vale ler a documentação.

**Transição:** Agora o pipeline completo em Quarkus.

## Slide 8 — Vector Search com Quarkus (2:00)

**Objetivo de aprendizagem:** Pipeline de ingestão e de consulta.

**Mensagem-chave:** Ingestão: chunk → embedding → persistência. Consulta: embedding → similaridade.

**Explicação sugerida:**

São dois fluxos. Ingestão: pego os READMEs do GitHub, quebro em chunks por heading do Markdown, com até 2000 caracteres e 200 de sobreposição quando a seção é longa. Gero embeddings e gravo no Postgres.

Consulta: a pergunta vira embedding com o mesmo modelo, e uma consulta SQL devolve os mais próximos.

Em Java é isso: embed da pergunta com LangChain4j, e um método de repositório que roda o SQL. Quarkus orquestra: injeção de dependência, REST, jobs de ingestão, Flyway. Não vou mostrar classes inteiras.

**Transição:** Só que "os 8 mais próximos" não é a única decisão possível.

## Slide 9 — Decisões de recuperação (1:30)

**Objetivo de aprendizagem:** Relevância local vs diversidade vs quantidade vs limiar.

**Mensagem-chave:** Escolher resultados é uma decisão de engenharia, não só ordenar.

**Explicação sugerida:**

O modo FOCUSED pega até 8 trechos, os mais próximos com similaridade ≥ 0,68. Se um repositório fala muito do assunto, ele ocupa as 8 vagas.

O OVERVIEW limita a 2 trechos por fonte, usando ROW_NUMBER particionado por source_reference, exige similaridade ≥ 0,68 e devolve até 8. Ganha diversidade, mas pode devolver poucos ou nenhum resultado.

Quatro tensões: relevância local, diversidade de fontes, quantidade de contexto e onde colocar o limiar.

**Transição:** Vamos ver isso com resultados reais.

## Slide 10 — Comparação prática (3:00)

**Objetivo de aprendizagem:** Ver FOCUSED e OVERVIEW em dados reais.

**Mensagem-chave:** Mais diversidade não é mais relevância. O limiar muda o resultado.

**Explicação sugerida:**

Pergunta: "Quarkus multitenancy". Dados capturados em 09/12/2026 (já filtrados pelo limiar atual de 0,68), só repositórios públicos, e estão no arquivo src/main/resources/slides/captured-retrieval.json.

FOCUSED: 8 trechos, todos do mesmo repositório, similaridade de 0,743 a 0,708.

OVERVIEW: só 3 trechos, de 2 repositórios: os dois primeiros são os mesmos e entra um terceiro, de 0,69. Os demais, de outros repositórios, ficaram abaixo do limiar de 0,68. Repara que esse terceiro é uma seção "Related Guides" de um README gerado. Está perto no espaço vetorial, mas é pouco útil. Esse é o exemplo do slide 6: similaridade não é relevância.

Embaixo: com "Qual é a experiência com Docker e deploy?", os dois modos devolvem só 1 trecho (0,687), porque o corte de 0,68 elimina o resto. É por isso que limiar precisa de calibração.

[DEMO: aqui é o momento de ir pro Retrieval Explorer, ver demo-checklist.md. Se falhar, usar estes dados capturados e dizer que são capturados.]

**Transição:** E onde entra a IA generativa nisso tudo?

## Slide 11 — Onde entra o RAG (1:30)

**Objetivo de aprendizagem:** Separar Vector Search de RAG.

**Mensagem-chave:** Vector Search é uma técnica de recuperação. RAG é uma arquitetura que a usa.

**Explicação sugerida:**

RAG: Retrieval, Augmentation, Generation. Primeiro recupero trechos, depois monto um prompt com eles, depois o modelo gera a resposta. A busca vetorial é só o R.

No meu projeto o Advisor faz isso: top-8 trechos, prompt, modelo de chat via LangChain4j, e o backend monta a lista de fontes, não o modelo.

O ponto: Vector Search funciona sem LLM nenhum. O Retrieval Explorer que vamos ver é só busca. Tem usos assim: busca de documentação, "quem já resolveu isso", deduplicação.

[Se perguntarem de Tool Calling: o Advisor tem uma ferramenta de busca extra, implementada e testada com mocks. Na validação real com Groq vi o modelo pedir a ferramenta uma vez, mas a requisição seguinte bateu no limite de tokens por minuto do plano gratuito. Não vou apresentar como validado de ponta a ponta.]

**Transição:** Vamos fechar com o que dá errado na prática.

## Slide 12 — Trade-offs de engenharia (2:00)

**Objetivo de aprendizagem:** Lições práticas.

**Mensagem-chave:** Sem avaliação, você não sabe se a busca está boa.

**Explicação sugerida:**

Chunk: 2000 caracteres com 200 de overlap foi escolha empírica; chunk grande dilui, pequeno perde contexto.

Modelo: qualidade, idiomas, dimensões, custo e cota. Mudou o modelo, reindexa tudo.

Limiar: precisa de perguntas reais pra calibrar.

Custo e latência: uma chamada ao provedor de embeddings por consulta, mais a geração no RAG.

Atualização: o projeto substitui o documento inteiro na reingestão.

Acesso e privados: filtro no SQL, mas o texto vai pro provedor de embeddings. Alias de repositório privado não garante confidencialidade.

Híbrida quando termos exatos importam. E README não é código: evidência só de README é fraca.

E uma limitação minha: eu não medi precisão nem recall. Não tenho benchmark e não vou inventar um.

**Transição:** Resumindo.

## Slide 13 — Principais aprendizados (1:00)

**Objetivo de aprendizagem:** Fixar seis ideias.

**Mensagem-chave:** Seis frases para levar.

**Explicação sugerida:**

Leio as seis devagar. Busca vetorial recupera por similaridade semântica aprendida. Qualidade do embedding e do chunking mudam o resultado. Postgres com pgvector é uma implementação prática. Quarkus orquestra ingestão e consulta. Similaridade não garante relevância nem correção. E boa recuperação exige decisões de engenharia e avaliação.

**Transição:** Obrigado, e vamos às perguntas.

## Slide 14 — Encerramento (0:30)

**Objetivo de aprendizagem:** Agradecer e abrir perguntas.

**Mensagem-chave:** Código e material no GitHub.

**Explicação sugerida:**

Obrigado, pessoal. O código está no GitHub, no link do slide. Fiquem à vontade pra perguntar, inclusive sobre o que não funcionou.

**Transição:** —

### Notas técnicas para perguntas

Perguntas prováveis:
- Por que não HNSW? Poucas centenas de chunks; busca exata é suficiente e mais previsível. Com volume maior, HNSW (ou IVFFlat) valeria testar medindo recall.
- Por que cosseno? É a métrica usual para embeddings de texto e o operador <=> do pgvector a suporta. Há também <-> (L2) e <#> (produto interno negativo).
- Por que 1024 dimensões? O gemini-embedding-001 permite reduzir a dimensionalidade de saída; foi a escolha do projeto. Não medi o impacto na qualidade.
- Dá pra usar sem Gemini? Sim, qualquer EmbeddingModel do LangChain4j, desde que a dimensão da coluna seja a mesma; trocar o modelo exige reindexar.
- E segurança? A API só responde em modo dev e localhost; não é autenticação nem isolamento multiusuário.

