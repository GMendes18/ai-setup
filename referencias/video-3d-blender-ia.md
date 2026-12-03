# Vídeo 3D premium com IA, sem IA de vídeo

Fonte: [artigo de @ogabezim no X](https://x.com/ogabezim/status/2128277215653552240) (02/12/2026).

O vídeo não sai de um gerador de vídeo (Seedance, Veo, Kling, Minimax, Wan).
É 3D de verdade, feito no Blender, mas sem abrir o Blender: a IA escreve o
código Python da cena e você dirige.

## Ferramentas

| Ferramenta | Papel |
|---|---|
| Claude Opus 5.5 no Claude Code | Escreve o código, anima e revisa |
| [T3 Code](https://github.com/pingdotgg/t3code) | App para conversar com o agente |
| Blender + Cycles | 3D gratuito, controlado por Python |
| [Modal](https://modal.com/docs/examples/blender_video) | GPUs na nuvem, pagas por segundo |
| [ElevenLabs Sound Effects](https://elevenlabs.io/sound-effects) | Efeitos sonoros a partir de texto |
| [Epidemic Sound](https://epidemicsound.com) | Trilha licenciada |
| [Playwright](https://playwright.dev/python) | HTML → imagem (cartões e textos) |
| [FFmpeg](https://ffmpeg.org) | Junta os quadros e o som |

Para estudar: [keep-warm](https://github.com/awesomeguy2323/keep-warm), um curta
3D feito só com código. Referência visual usada pelo autor:
[post do ChatGPT](https://x.com/ChatGPT/status/2128207254822519192).

## Fluxo em 7 passos

1. Referência
2. Teste do personagem
3. Roteiro com tempo
4. Animação em prévia
5. Render final
6. Som
7. Revisão com print

Os prompts abaixo são modelos. Troque o que está entre colchetes.

## Princípios (o que a Pixar ensina de graça)

A base são os 12 princípios da animação da Disney, levados ao 3D por John
Lasseter em 1987. O material (pelúcia, vidro, plástico) não é o segredo: o que
convence é a soma de atuação, câmera, luz e ritmo.

### 1. Atuação: primeiro o pensamento, depois o movimento

- **Olhar primeiro.** O personagem vê o objeto e só depois vira o corpo.
- **Preparação.** Encolhe antes de girar.
- **Amassa e estica.** Dá peso ao pulo e ao susto.
- **Sobra.** O corpo passa do ponto, volta e para.
- **Pausa.** Depois do impacto, quase parado: é aí que a piscada ganha força.

### 2. Composição: uma ideia por quadro

- Um único destaque.
- Silhueta reconhecível só pelo contorno.
- Contraste de cor: o personagem é a única cor forte.
- Espaço vazio no começo, para o caos depois parecer enorme.
- Três camadas: algo na frente, o personagem no meio, algo atrás.

### 3. Câmera: cada movimento tem um motivo

| Movimento | Efeito |
|---|---|
| Começar colado e recuar | Curiosidade |
| Girar devagar em volta | Profundidade |
| Aproximar aos poucos | Pressão |
| Avançar rápido | Impacto |
| Chicote | Energia (troca de cena) |
| Abrir o quadro | Revelação |

Lente de 50 mm do começo ao fim. A câmera chega perto andando, sem zoom.

### 4. Foco: diga para onde olhar

- O rosto do personagem guia o foco.
- O que está longe dele desfoca de leve; de muito perto, o desfoque aumenta (macro).
- Se tem texto para ler, diminua o desfoque.

### 5. Motion blur: o que dá velocidade

- 30 fps, obturador em 0,55.
- Calculado no render, para câmera, personagem e objetos.
- Bom para esconder trocas (ex.: o personagem vira vidro no meio do giro).
- Borrão sozinho não dá peso: precisa de movimento que acelera e freia.

### 6. Luz: desenhe a forma

- **Principal:** grande e macia, de um lado.
- **Preenchimento:** fraca, do outro lado, para a sombra não ficar preta.
- **Contorno:** por trás, separa o personagem do fundo.

### 7. Cor e ritmo: conte a história sem palavras

- Cor: fundo claro no começo, branco na virada, quase preto na logo.
- Ritmo: calma, acúmulo, caos, silêncio, impacto e respiro.
- A explosão da música cai junto com a explosão na tela.

### Prompt de direção

> Dirija esta cena como um curta de animação. Para cada plano, diga: o que o
> personagem pensa, para onde o público olha, por que a câmera se move, o que
> está em foco e qual contraste muda em relação ao plano anterior. Use
> preparação, amassa e estica, sobra e pausa. Lente de [50] mm. Profundidade de
> campo e motion blur calculados no render. Três camadas de profundidade. Luz
> principal, preenchimento e contorno. Se um movimento não tiver motivo, tire.

✅ Contraste: uma pausa antes do impacto, o vazio antes do caos.
❌ Usar tudo ao mesmo tempo. Se tudo se move, nada chama atenção.

## Passo 1: referência

Não peça "um vídeo premium". Mande um vídeo e peça uma análise.

> Baixe este vídeo: [LINK]. Veja quadro a quadro e me diga o que faz ele parecer
> caro: material, luz, câmera, movimento dos olhos, ritmo e texto. Depois me diga
> como fazer isso com o meu personagem. Ainda não crie nada.

✅ Vídeo de referência e imagem da tela que você quer.
❌ "Mais bonito", "mais premium", "nível Pixar", sem exemplo.

## Passo 2: teste do personagem

Aprove o personagem antes de animar.

> Crie [PERSONAGEM] em [MATERIAL] no Blender, por Python. Use a forma e as cores
> oficiais, que estão em [PASTA]. Ele precisa ser reconhecido só pela silhueta.
> Luz principal macia, preenchimento fraco e contorno por trás. Faça só uma
> imagem parada e compare com a referência.

Se for pelúcia:

> Gere o pelo fio por fio: fios finos, muito densos e penteados na mesma direção.

(O personagem do artigo tem 2,17 milhões de fios.)

✅ Forma simples, cor forte, silhueta clara. No pelo, fio fino e penteado.
❌ Esconder forma fraca com detalhe. Fio grosso e bagunçado vira grama.

## Passo 3: roteiro com tempo

> Escreva um roteiro de [25] segundos em tabela: tempo, o que o personagem sente,
> o que a câmera faz, o texto na tela e o som. Cada cena precisa ter uma emoção.
> Use só estes comentários reais: [LISTA]. Não mude o texto de ninguém e esconda
> os nomes.

✅ Uma emoção por cena (ex.: sono, susto, atenção, pânico, decisão, piscada).
❌ Personagem girando ou flutuando sem motivo. Comentário inventado.

## Passo 4: animação

É o passo que mais muda o resultado.

> Anime com estas regras: os olhos se movem primeiro e o corpo vem 4 quadros
> depois. Todo movimento passa um pouco do ponto, volta e acomoda, como uma
> mola. O corpo amassa e estica no pulo e no susto. O pelo atrasa em relação ao
> corpo. O rosto tem só olhos: mude abertura, tamanho e direção para mostrar
> emoção. Antes de um movimento grande, faça uma preparação no sentido
> contrário.

Para a câmera:

> Ponha os cartões dentro da cena 3D, na frente e atrás do personagem, sem
> atravessar o corpo. Use profundidade de campo e borrão de movimento calculados
> no render. A câmera nunca fica totalmente parada. Nas trocas de cena, faça um
> chicote rápido com borrão.

✅ Olho antes do corpo, mola, preparação antes do salto, borrão real.
❌ Velocidade constante, tudo se movendo junto, cartões colados por cima do vídeo pronto.

## Passo 5: render

> Mostre primeiro uma prévia em baixa qualidade, com todos os momentos lado a
> lado. Só renderize em Full HD depois de conferir. Divida os quadros entre
> várias placas no Modal. Se algo mudar, refaça só os quadros afetados.

Números do artigo:

- 750 quadros em Full HD, ~9 s por quadro
- NVIDIA L40S
- 128 a 256 amostras por pixel, com redução de ruído

✅ Prévia barata, render em paralelo, fundo transparente (trocar a cor do fundo não exige refazer o 3D).
❌ Renderizar em alta para descobrir se a cena ficou boa.

## Passo 6: logo de vidro

> Refaça esta logo em 3D, usando os números exatos do SVG: [ARQUIVO]. Casca de
> vidro grossa e transparente, com borda arredondada que distorce a luz. Miolo
> aceso com o degradê da marca. Símbolo em relevo. Fundo quase preto com um
> brilho da cor da marca atrás.

✅ Fundo escuro, borda grossa, luzes que aparecem só no reflexo.
❌ Vidro em fundo liso e claro: sem nada para refletir, parece plástico.

## Passo 7: som

> Ache na música o momento mais forte e alinhe com [QUADRO DA EXPLOSÃO]. Termine
> a trilha em uma batida, junto com o último elemento da tela. Ponha um som
> curto em cada cartão, pulo e texto. Volume final: -14 LUFS.

Prompt de efeito (em inglês):

> single soft cute bubble pop UI notification, short, clean, dry

✅ Um som para cada ação e a música cortada na batida.
❌ Trilha que some depois que o vídeo acabou. Confiar só na IA: ela mede o volume, mas quem escuta é você.

## Como dirigir a IA

Modelo de correção:

> Em [SEGUNDO], [O QUE VEJO]. Quero [RESULTADO]. Referência: [PRINT]. Não mude o resto.

Exemplo:

> Na tela dos ícones, o branco está estourado. Quero ver o relevo e a sombra. Não mude o resto.

Autorrevisão antes de entregar:

> Antes de me entregar, abra os quadros e procure: objeto atravessando outro,
> texto cortado, letras encostando, quadro vazio, tremor, branco estourado e cor
> diferente da marca. Corrija e só depois me mostre.

✅ Print com seta, um pedido por linha, dizer o que não mudar.
❌ "Não gostei", "refaz", dez ideias na mesma frase.

## Resumo

| Funciona | Não funciona |
|---|---|
| Referência antes de pedir | Pedir "premium" sem exemplo |
| Testar o personagem antes do vídeo | Animar sem intenção |
| Material real (comentários de verdade) | Misturar efeito 2D em cima de 3D |
| Emoção em cada cena | Renderizar em alta cedo demais |
| Câmera, foco e borrão dentro do 3D | Aceitar a primeira versão |
| Prévia barata antes do render | Deixar a IA decidir o gosto |
| Correção com print | |

A IA executa. O olho é seu.

## Links úteis

- Curta 3D só com código: https://github.com/awesomeguy2323/keep-warm
- T3 Code: https://github.com/pingdotgg/t3code
- Claude Code: https://code.claude.com/docs
- Blender: https://blender.org/download
- Manual do Cycles: https://docs.blender.org/manual/en/latest/render/cycles/index.html
- Fios por Python: https://docs.blender.org/api/current/bpy.types.Curves.html
- Geometry Nodes (dobra e balanço do pelo): https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/index.html
- Blender no Modal, com código pronto: https://modal.com/docs/examples/blender_video
- Preços do Modal: https://modal.com/pricing
- Efeitos sonoros: https://elevenlabs.io/sound-effects
- API de efeitos: https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert
- Pixar in a Box (curso grátis): https://pixar.com/pixar-in-a-box
- Artigo de Lasseter (1987): https://history.siggraph.org/learning/principles-of-traditional-animation-applied-to-3d-computer-animation-by-lasseter/
- Os 12 princípios: https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation
- Motion blur no Cycles: https://docs.blender.org/manual/en/latest/render/cycles/render_settings/motion_blur.html
- Câmera e foco no Blender: https://docs.blender.org/manual/en/latest/render/cameras.html
- Fonte Funnel Display: https://fonts.google.com/specimen/Funnel+Display
- Playwright: https://playwright.dev/python
- FFmpeg: https://ffmpeg.org
