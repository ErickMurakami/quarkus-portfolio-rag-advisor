// Speaker notes (pt-BR). Single source for the PPTX notes and speaker-notes.md.
module.exports = [
  {
    title: 'Abertura', time: '0:30',
    objective: 'Situar a plateia: o tema é busca vetorial, não um produto.',
    key: 'Hoje a gente fala de Vector Search. O projeto é só o exemplo real.',
    say: `Boa noite, pessoal. Eu sou o Erick, desenvolvedor backend Java na Genesys. Hoje eu quero falar de uma técnica: busca vetorial, ou Vector Search, e de como dá pra implementar isso com Quarkus e PostgreSQL.
Eu construí um projeto pra estudar isso, mas ele não é o assunto — ele é o laboratório. A ideia é vocês saírem daqui sabendo como começar a fazer isso nos projetos de vocês.`,
    next: 'Vou começar com um problema que todo mundo já teve: procurar algo e não achar.',
  },
  {
    title: 'O problema da busca', time: '1:30',
    objective: 'Mostrar uma situação em que busca por palavras não basta.',
    key: 'Às vezes o documento tem a resposta, mas não tem as palavras da pergunta.',
    say: `Pensa numa pergunta: "como o sistema isola os dados de clientes diferentes?". Essa frase não tem a palavra "tenant". E o documento que responde isso, no meu caso um README, está em inglês e se chama "Shared schema vs. schema-per-tenant".
Uma busca por palavras exatas não ia achar isso. Uma busca vetorial achou: esse trecho ficou entre os mais próximos, com similaridade cosseno de 0,715. Esse resultado é real, veio do projeto, e é público.
Mas atenção: eu não estou dizendo que busca exata morreu. Se eu quero o pedido 48213 ou uma mensagem de erro específica, busca exata ou full-text é melhor. São ferramentas com pontos fortes diferentes.`,
    next: 'Vamos comparar essas estratégias de forma justa.',
  },
  {
    title: 'Estratégias de busca', time: '1:30',
    objective: 'Comparar exata, full-text, vetorial e híbrida sem hierarquizar.',
    key: 'Cada estratégia resolve um tipo de pergunta. Híbrida combina duas.',
    say: `Exata: igualdade, LIKE. Perfeita pra IDs, códigos, filtros. Não entende sinônimo.
Full-text: o PostgreSQL já tem, com tsvector. Quebra o texto em termos, faz stemming, rankeia. Ótimo pra termos específicos, siglas, nomes. Ainda depende das palavras usadas.
Vetorial: compara significado, via embeddings. Boa pra pergunta em linguagem natural e paráfrase. O custo: precisa de um modelo de embeddings, e pode trazer algo "parecido" que não ajuda.
Híbrida: junta lexical e vetorial, geralmente fundindo os dois rankings. É a que muita gente acaba usando em produção. O meu projeto NÃO implementa híbrida, só vetorial. Falo disso de novo nos trade-offs.`,
    next: 'Antes de comparar vetores, a pergunta é: o que é um vetor de um texto?',
  },
  {
    title: 'O que é um embedding', time: '1:30',
    objective: 'Entender texto → modelo → vetor numérico.',
    key: 'Embedding é um vetor de números que representa o significado do texto.',
    say: `Um modelo de embedding recebe um texto e devolve uma lista de números de tamanho fixo. No projeto uso o gemini-embedding-001 do Google, configurado pra 1024 dimensões. Então cada trecho de README vira um float[1024].
Uma dúvida comum: "o que cada dimensão significa?". Resposta honesta: nada que um humano consiga ler. Não existe dimensão "é sobre banco de dados". São características aprendidas pelo modelo durante o treino. O que importa é a geometria: textos com significado parecido ficam perto.
Detalhe prático: o modelo tem modo de documento e modo de consulta. Eu indexo com RETRIEVAL_DOCUMENT e pergunto com RETRIEVAL_QUERY, mesmo modelo, mesmas 1024 dimensões. Não mostrei números reais de vetor porque eles não ensinam nada ao olho.`,
    next: 'E "perto" quer dizer o quê? Vamos desenhar em duas dimensões.',
  },
  {
    title: 'Proximidade semântica', time: '1:30',
    objective: 'Intuição geométrica de proximidade.',
    key: 'Significado parecido → vetores próximos. Em 1024 dimensões é a mesma ideia.',
    say: `Este desenho é conceitual e está marcado assim: são duas dimensões, não vetores reais. Imagina que cada ponto é um trecho de texto. Os que falam de isolamento de dados entre clientes ficam agrupados. Os que falam de rate limit com Redis ficam em outro canto. Um texto sobre receita de bolo ficaria longe de tudo.
Quando chega uma pergunta, ela também vira ponto, a estrela. Buscar é achar os pontos mais próximos dela. Em 1024 dimensões não dá pra desenhar, mas a lógica é idêntica.`,
    next: 'Falta definir "mais próximo": a métrica.',
  },
  {
    title: 'Cosseno, Top-K e limiar', time: '2:00',
    objective: 'Cosseno, distância, ranking, Top-K, limiar.',
    key: 'Similaridade ordena resultados; não mede confiança nem verdade.',
    say: `A métrica que eu uso é a similaridade de cosseno: o cosseno do ângulo entre dois vetores. Mesma direção, 1. Perpendiculares, 0. Ela olha a direção, não o tamanho do vetor.
No pgvector o operador <=> devolve a distância de cosseno, que é 1 menos a similaridade. Então eu calculo 1 - (embedding <=> consulta) e ordeno do maior pro menor. Isso é o ranking.
Top-K é quantos resultados eu pego: no projeto, K = 8. Limiar é um corte mínimo: os dois modos, FOCUSED e OVERVIEW, só aceitam similaridade ≥ 0,68. Esse 0,68 foi uma escolha do projeto; limiar precisa ser calibrado com perguntas reais, e depende do modelo.
E o ponto mais importante do slide: 0,74 não significa 74% de certeza. É um número pra ordenar. Um trecho muito parecido pode ser irrelevante ou até errado.`,
    next: 'Onde guardar esses vetores e fazer essa conta? No PostgreSQL.',
  },
  {
    title: 'PostgreSQL + pgvector', time: '2:00',
    objective: 'Ver como o pgvector armazena e consulta vetores.',
    key: 'Uma coluna VECTOR(1024), um operador <=>, e SQL normal em volta.',
    say: `O pgvector é uma extensão do PostgreSQL. A migration cria a extensão e uma tabela com a coluna embedding VECTOR(1024). A consulta é SQL: calculo a similaridade com <=>, filtro com WHERE, ordeno e limito.
Repara no WHERE: dev_id e access_scope. O bom de usar o Postgres é que o filtro de metadados é SQL comum. Aqui o explorador público só enxerga escopo PUBLIC, e isso é garantido na própria consulta.
Sobre índices: existem índices aproximados, HNSW e IVFFlat, que aceleram a busca perdendo um pouco de exatidão. Este projeto NÃO usa nenhum: só índices btree em dev_id. Com algumas centenas de chunks, a busca exata é suficiente. Com milhões, você vai querer um índice ANN, e aí os filtros interagem com o índice, vale ler a documentação.`,
    next: 'Agora o pipeline completo em Quarkus.',
  },
  {
    title: 'Vector Search com Quarkus', time: '2:00',
    objective: 'Pipeline de ingestão e de consulta.',
    key: 'Ingestão: chunk → embedding → persistência. Consulta: embedding → similaridade.',
    say: `São dois fluxos. Ingestão: pego os READMEs do GitHub, quebro em chunks por heading do Markdown, com até 2000 caracteres e 200 de sobreposição quando a seção é longa. Gero embeddings e gravo no Postgres.
Consulta: a pergunta vira embedding com o mesmo modelo, e uma consulta SQL devolve os mais próximos.
Em Java é isso: embed da pergunta com LangChain4j, e um método de repositório que roda o SQL. Quarkus orquestra: injeção de dependência, REST, jobs de ingestão, Flyway. Não vou mostrar classes inteiras.`,
    next: 'Só que "os 8 mais próximos" não é a única decisão possível.',
  },
  {
    title: 'Decisões de recuperação', time: '1:30',
    objective: 'Relevância local vs diversidade vs quantidade vs limiar.',
    key: 'Escolher resultados é uma decisão de engenharia, não só ordenar.',
    say: `O modo FOCUSED pega até 8 trechos, os mais próximos com similaridade ≥ 0,68. Se um repositório fala muito do assunto, ele ocupa as 8 vagas.
O OVERVIEW limita a 2 trechos por fonte, usando ROW_NUMBER particionado por source_reference, exige similaridade ≥ 0,68 e devolve até 8. Ganha diversidade, mas pode devolver poucos ou nenhum resultado.
Quatro tensões: relevância local, diversidade de fontes, quantidade de contexto e onde colocar o limiar.`,
    next: 'Vamos ver isso com resultados reais.',
  },
  {
    title: 'Comparação prática', time: '3:00',
    objective: 'Ver FOCUSED e OVERVIEW em dados reais.',
    key: 'Mais diversidade não é mais relevância. O limiar muda o resultado.',
    say: `Pergunta: "Quarkus multitenancy". Dados capturados em 09/12/2026 (já filtrados pelo limiar atual de 0,68), só repositórios públicos, e estão no arquivo src/main/resources/slides/captured-retrieval.json.
FOCUSED: 8 trechos, todos do mesmo repositório, similaridade de 0,743 a 0,708.
OVERVIEW: só 3 trechos, de 2 repositórios: os dois primeiros são os mesmos e entra um terceiro, de 0,69. Os demais, de outros repositórios, ficaram abaixo do limiar de 0,68. Repara que esse terceiro é uma seção "Related Guides" de um README gerado. Está perto no espaço vetorial, mas é pouco útil. Esse é o exemplo do slide 6: similaridade não é relevância.
Embaixo: com "Qual é a experiência com Docker e deploy?", os dois modos devolvem só 1 trecho (0,687), porque o corte de 0,68 elimina o resto. É por isso que limiar precisa de calibração.
[DEMO: aqui é o momento de ir pro Retrieval Explorer, ver demo-checklist.md. Se falhar, usar estes dados capturados e dizer que são capturados.]`,
    next: 'E onde entra a IA generativa nisso tudo?',
  },
  {
    title: 'Onde entra o RAG', time: '1:30',
    objective: 'Separar Vector Search de RAG.',
    key: 'Vector Search é uma técnica de recuperação. RAG é uma arquitetura que a usa.',
    say: `RAG: Retrieval, Augmentation, Generation. Primeiro recupero trechos, depois monto um prompt com eles, depois o modelo gera a resposta. A busca vetorial é só o R.
No meu projeto o Advisor faz isso: top-8 trechos, prompt, modelo de chat via LangChain4j, e o backend monta a lista de fontes, não o modelo.
O ponto: Vector Search funciona sem LLM nenhum. O Retrieval Explorer que vamos ver é só busca. Tem usos assim: busca de documentação, "quem já resolveu isso", deduplicação.
[Se perguntarem de Tool Calling: o Advisor tem uma ferramenta de busca extra, implementada e testada com mocks. Na validação real com Groq vi o modelo pedir a ferramenta uma vez, mas a requisição seguinte bateu no limite de tokens por minuto do plano gratuito. Não vou apresentar como validado de ponta a ponta.]`,
    next: 'Vamos fechar com o que dá errado na prática.',
  },
  {
    title: 'Trade-offs de engenharia', time: '2:00',
    objective: 'Lições práticas.',
    key: 'Sem avaliação, você não sabe se a busca está boa.',
    say: `Chunk: 2000 caracteres com 200 de overlap foi escolha empírica; chunk grande dilui, pequeno perde contexto.
Modelo: qualidade, idiomas, dimensões, custo e cota. Mudou o modelo, reindexa tudo.
Limiar: precisa de perguntas reais pra calibrar.
Custo e latência: uma chamada ao provedor de embeddings por consulta, mais a geração no RAG.
Atualização: o projeto substitui o documento inteiro na reingestão.
Acesso e privados: filtro no SQL, mas o texto vai pro provedor de embeddings. Alias de repositório privado não garante confidencialidade.
Híbrida quando termos exatos importam. E README não é código: evidência só de README é fraca.
E uma limitação minha: eu não medi precisão nem recall. Não tenho benchmark e não vou inventar um.`,
    next: 'Resumindo.',
  },
  {
    title: 'Principais aprendizados', time: '1:00',
    objective: 'Fixar seis ideias.',
    key: 'Seis frases para levar.',
    say: `Leio as seis devagar. Busca vetorial recupera por similaridade semântica aprendida. Qualidade do embedding e do chunking mudam o resultado. Postgres com pgvector é uma implementação prática. Quarkus orquestra ingestão e consulta. Similaridade não garante relevância nem correção. E boa recuperação exige decisões de engenharia e avaliação.`,
    next: 'Obrigado, e vamos às perguntas.',
  },
  {
    title: 'Encerramento', time: '0:30',
    objective: 'Agradecer e abrir perguntas.',
    key: 'Código e material no GitHub.',
    say: `Obrigado, pessoal. O código está no GitHub, no link do slide. Fiquem à vontade pra perguntar, inclusive sobre o que não funcionou.`,
    next: '—',
    deeper: `Perguntas prováveis:
- Por que não HNSW? Poucas centenas de chunks; busca exata é suficiente e mais previsível. Com volume maior, HNSW (ou IVFFlat) valeria testar medindo recall.
- Por que cosseno? É a métrica usual para embeddings de texto e o operador <=> do pgvector a suporta. Há também <-> (L2) e <#> (produto interno negativo).
- Por que 1024 dimensões? O gemini-embedding-001 permite reduzir a dimensionalidade de saída; foi a escolha do projeto. Não medi o impacto na qualidade.
- Dá pra usar sem Gemini? Sim, qualquer EmbeddingModel do LangChain4j, desde que a dimensão da coluna seja a mesma; trocar o modelo exige reindexar.
- E segurança? A API só responde em modo dev e localhost; não é autenticação nem isolamento multiusuário.`,
  },
];
