---
name: estudio-conteudo-ia
description: >-
  Monta um estudio de animacao com IA no OpenBot para um novo perfil, canal ou
  produto: entrevista em blocos, sugere ferramentas gratuitas e gera o
  PROMPT_INSTALACAO.md (ficha do projeto + instalador) para colar no bot
  builder, que cria os agentes Coordenacao, Arte, Producao, Revisao e
  Publicacao, a biblia, o SQLite e a rotina. Use quando o usuario pedir
  $estudio-conteudo-ia, /estudio-conteudo-ia, "novo canal de animacao", "fabrica
  de videos com IA", "perfil de animacao automatico" ou "instalar bots de
  conteudo no OpenBot".
---

# Estúdio de conteúdo com IA (OpenBot)

Transforma uma ideia de perfil, canal ou produto num documento de instalação
para o bot builder do OpenBot. O método vem da aula "Animação com IA": quatro
agentes, uma bíblia, uma esteira, pilotos antes do automático e travas de
autorização.

Você **não cria os agentes**. Quem faz isso é o bot builder do OpenBot, ao
ler o documento. O seu trabalho é a entrevista e o documento.

## Arquivos

- `references/instalador-base.md`: o corpo genérico do instalador. Não
  edite por projeto.
- `references/ficha-modelo.md`: a ficha que você preenche com as respostas.
- `references/ferramentas.md`: as alternativas gratuitas, os preços de
  referência e o dimensionamento. Antes de citar preço, confira se não está
  velho (mais de 3 meses → pesquise de novo).

## Passo 1: contexto antes de perguntar

Descubra sozinho, sem perguntar:

- A máquina: chip, RAM e disco livre (`sysctl`, `df -h ~`).
- O que já está instalado: `node`, `ffmpeg`, `python3`, `docker`/OrbStack,
  `brew`.
- Se o OpenBot existe (`/Applications/OpenBot.app`, `~/OpenBot/`) e quais
  agentes têm skills de construir bots (`bot-architect`, `agent-designer`).
- Material que o usuário mandou (transcrição, PDF, links). Leia tudo.

## Passo 2: entrevista em blocos

Use a ferramenta de perguntas (AskUserQuestion no Claude Code), com **até 4
perguntas por bloco**. Cada pergunta tem uma opção recomendada primeiro,
marcada "(Recomendado)", e uma descrição com a troca envolvida. Se o usuário
responder com uma dúvida ("qual você recomenda?", "isso é caro?"), responda
com dados e uma recomendação firme antes de seguir. Não repita perguntas já
respondidas, nem nesta conversa nem em projetos anteriores da mesma pessoa.

**Bloco A, estratégia:** objetivo do perfil (download de app, venda direta,
material gratuito para captar lead, audiência) · fontes (sites oficiais,
repositório próprio, misto) · voz · publicação.

**Bloco B, nicho e alcance:** nicho · o que o fecho pede · volume inicial
(recomende de 3 a 6 vídeos por dia para contas novas) · redes.

**Bloco C, criativo:** o que vende (kit, curso, consultoria, produto existente)
· estilo (papel recortado 2D é o recomendado: mais barato e gasta menos tokens)
· formatos (V veredito, L lista, H história, S série em episódios) · elenco.

**Bloco D, operação:** a oferta já existe? · pasta (recomende
`~/OpenBot/Shared/<Projeto>`, para todos os agentes enxergarem) · nomes dos
agentes · nível de aprovação humana (recomende rascunho no agendador e
liberação humana).

Se o usuário não souber o objetivo, sugira o caminho: primeiro o perfil prova
os temas, depois vem o produto, construído com o mesmo repositório de fontes.
Nome, preço e link da oferta, os canais do repositório e os @ das contas ficam
como `[PENDENTE]` na ficha. O instalador pergunta isso no OpenBot.

## Passo 3: gerar o documento

1. Copie `references/ficha-modelo.md` e preencha cada `{{campo}}` com as
   respostas. Campo sem resposta → `[PENDENTE: o que perguntar e sugestão]`.
2. Derive os limites da máquina: disco do projeto ≈ 60% do disco livre, 1
   render simultâneo com 16 GB e 2 com 32 GB ou mais, e teto por episódio (em
   dinheiro: zero se todas as ferramentas forem gratuitas; em tempo de
   máquina: comece com 45 min).
3. Escreva em `<pasta do projeto>/PROMPT_INSTALACAO.md` a ficha preenchida,
   seguida de `---` e do conteúdo integral de `references/instalador-base.md`:

   ```bash
   cat ficha-preenchida.md <(printf '\n---\n\n') references/instalador-base.md > "<pasta>/PROMPT_INSTALACAO.md"
   ```

4. Confira: nenhum `{{` sobrando, e a ficha sem contradições com o instalador
   (ex.: publicação manual na ficha → a seção 9 não se aplica, e diga isso na
   ficha).

## Passo 4: entregar

Diga ao usuário, em poucas linhas:

- onde está o arquivo;
- como usar: abrir o bot builder no OpenBot, anexar o arquivo (ou colar o
  conteúdo) e enviar; responder às pendências; conferir
  `relatorios/RELATORIO-INSTALACAO.md`; pedir 3 pilotos; só depois ativar a
  rotina e a publicação (autorizações separadas);
- as pendências humanas que só ele resolve (apps de desenvolvedor das redes,
  chaves no cofre, voz de referência com direito de uso).

## Regras

- Nunca peça nem escreva chaves de API no documento. Só o nome da credencial.
- Não recrie personagens, marcas ou formatos de terceiros. Referências de
  vídeo servem de inspiração de estrutura, nunca para cópia.
- Não clone voz de pessoa real sem consentimento.
- Escreva em português do Brasil.
