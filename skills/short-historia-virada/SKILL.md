---
name: short-historia-virada
description: Produz do zero um YouTube Short vertical narrado (1080x1920, 30 fps, 55-75 s) no estilo "história real com virada" — personagens 2D chapados dentro de cenários 3D toon procedurais em three.js, voz Kokoro local, legendas de 1-2 palavras, trilha e efeitos sintetizados, tudo grátis e sem IA de imagem. Use quando o usuário pedir $short-historia-virada, /short-historia-virada, "fazer um short de história", "short animado com virada", "outro vídeo como o das fogueiras" ou quiser repetir esse pipeline com outra história.
---

# Short "história real com virada"

Pipeline testado no Short das fogueiras (Batalha de Maling, 64,9 s, nov/2026). O template em `template/` é
aquele projeto inteiro, funcionando: reaproveite o motor e reescreva só o que é da história.

Especificação completa de estilo (cores, câmera, legendas, beats, gotchas): `references/brief-original.md`.
**Leia antes da fase 3.** Erros que já custaram horas: `references/licoes.md`. **Leia antes da fase 4.**

## Regras fixas (não negociáveis)
- Proibido: imagem/vídeo gerados por IA, modelo 3D baixado, logo ou marca real, clonar a voz de um criador real,
  recriar personagens/arte de obra existente. Tudo é geometria em código + desenho em canvas.
- História **verdadeira e pouco conhecida**, com fonte citável. Quem parecia ridículo era o esperto.
- Título/descrição/capa **escondem o final**. Upload: "Feito para crianças: Não".
- Parar e mostrar ao usuário em dois pontos: (1) pitches, (2) roteiro + beats com segundos. Depois disso, seguir
  sozinho até o vídeo pronto, só voltando se algo bloquear.

## Tecnologias (todas grátis, locais)
| Etapa | Ferramenta | Versão testada |
|---|---|---|
| Voz | kokoro-onnx (CPU), voz `am_fenrir` em `en-us` | 0.6.1, modelos v1.0 |
| Tempo de cada palavra / gate | faster-whisper `small.en` int8 CPU | 1.2.1 |
| Análise e nível de áudio | librosa, pyloudnorm, scipy, numpy, soundfile | 0.11 / 0.2 / 1.15 / 2.2 |
| Cenários e personagens | three.js (MeshToon + shaders próprios) | 0.170.0 |
| Render | Playwright → **Google Chrome** headless com GPU; H.264 via WebCodecs + mp4-muxer na própria página | 1.48.2 / Chrome 148 / 5.1.3 |
| Música e SFX | sintetizados em `tools/sound.py` (licença própria) | — |
| Mux e master | FFmpeg, `tools/master.py` | 4.4.2 |
| Prévias | Pillow (contact sheet), checagem de cor Lab | 12 |
| Fontes | Montserrat 800 (legendas, woff2 no template); Noto Serif CJK se houver ideogramas | — |

ElevenLabs, Pixabay e Mixkit são opcionais (o briefing os cita); o pipeline padrão não precisa deles.
Rode `scripts/checar_ambiente.sh` antes de tudo. Teste rápido do motor: criar um projeto, copiar `script.exemplo.txt`→`script.txt` e
`film/data/timeline.exemplo.json`→`timeline.json`, e rodar `BLUR=1 node tools/preview.mjs /tmp/p 1.0 20.8` (deve sair o zombador das fogueiras). Máquina testada: Intel Iris Xe (i7-1255U) → ~0,12 s/quadro, ~4,5 min por minuto de vídeo.

## Fases

### 1. Pitch (PARAR e mostrar)
Se o usuário não trouxer história, propor 3. Cada uma: primeira frase, o zombador, a virada, título que esconde o
final, fonte histórica. Perguntar voz (Kokoro grátis por padrão) e GPU, se ainda não souber.

### 2. Roteiro + beats (PARAR e mostrar)
`script.txt`, uma linha por fala, formato `BEAT|texto` (ver `template/script.exemplo.txt`).
Beats: HOOK, SETUP, MOCKER, HERO, ESC, YOUSEE, PAYOFF. ~250 palavras para ~64 s. Em inglês (a voz é en-us).
Regras do briefing: gancho com a imagem absurda na 1ª frase; zombador fala em aspas; duas comparações do
cotidiano ("like a dad who…", "like a pizza place…") viram cenas próprias; a última frase é a virada, sem moral depois.
Mostrar também a lista de planos com segundo aproximado de cada beat.

### 3. Projeto + voz
```bash
~/.claude/skills/short-historia-virada/scripts/novo_projeto.sh ~/short-<nome>
cd ~/short-<nome>   # escrever script.txt aprovado
python3 tools/voice_test.py            # opcional: compara vozes/velocidades nos 12 s iniciais
python3 tools/gen_voice.py am_fenrir   # uma chamada por linha; velocidade por beat em line_speed()
python3 tools/gate.py                  # whisper sem prompt: palavras faltando, sussurro, ar morto
python3 tools/fix_lines.py 3 7         # regera só as linhas reprovadas (testa pontuação × velocidade)
python3 tools/align.py                 # -> film/data/timeline.json (palavras com s/e, linhas com t0/t1)
```
Gate da voz: 0 palavras faltando, nenhuma "sussurrada", -16 LUFS. Ouvir as linhas do zombador e da virada.

### 4. Filme (`film/`)
Motor genérico (normalmente não mexer): `util timeline looks mat post captions camera main rig` e `tools/*`.
Específico da história (reescrever usando o das fogueiras como modelo):
- `world.js` — UM mundo conectado com todos os lugares; caixas, cilindros, lathe, extrusões, ~2000 tufos instanciados perto da lente; texturas desenhadas em canvas em `mat.js`.
- `cast.js` — figurinos (`LOOKS`) e cavalos/criaturas; `rig.js` desenha qualquer personagem a partir de uma pose.
- `story.js` — `buildStory()` devolve `{frame(t), camAt(t), events, debug}`. Planos (`holds`) com câmera, look de luz (`lookAt`), poses chaveadas (`keyed`) e eventos de som `ev(t, nome)`. **Todo tempo vem da fala**: `TL(linha,'palavra')`, `L(linha)`, `LE(linha)` — nunca segundos fixos.
- `looks.js` — acrescentar presets por cenário se preciso (chave quente × sombra fria).

Loop de verificação (sempre olhar as imagens, não só os números):
```bash
cd film
BLUR=1 node tools/preview.mjs /tmp/p holds        # 1º e último quadro de cada plano
python3 tools/sheet.py /tmp/p /tmp/sheet.png 6 300  # contact sheet; abrir com Read
python3 tools/colorcheck.py /tmp/p                # brilho/saturação/sombra em Lab
node tools/preview.mjs /tmp/q 12.4 20.8           # quadros exatos, com motion blur
```

### 5. Render
```bash
cd film && node tools/render.mjs ../out/video_raw.mp4 10 2>&1 | tee ../out/render.log
node tools/events.mjs ../out/events.json
python3 tools/glitch.py ../out/video_raw.mp4 ../out/events.json   # saltos fora de corte, flicker, quadro preto
```
Saltos grandes só são aceitos dentro de whip-pans, e só depois de olhar os quadros.

### 6. Som
Adaptar `tools/sound.py`: mapeia cada `events.json` → efeito, ambiente por cenário, seções da trilha presas às
linhas com `word(linha,'palavra')`. Ducking da música sob a voz. Níveis-alvo: voz -16, sfx ~-26, música ~-29, amb ~-32 LUFS.
```bash
python3 tools/sound.py      # -> out/audio/{voice,music,amb,sfx,mix}.wav
python3 tools/master.py <nome>   # -> master.wav -14 LUFS estéreo, <nome>_master.mp4 e <nome>_upload.mp4
```
Gate final: transcrever o `mix.wav` com whisper e comparar ao roteiro (WER < 2%); -14 LUFS e pico ≤ -1 dBTP
medidos **no MP4 depois do AAC**.

### 7. Entrega
`out/upload.txt` (modelo em `references/upload.exemplo.txt`): 2 títulos que escondem o final, descrição com a
fonte histórica e "Voz Kokoro TTS, música e efeitos sintetizados, sem imagens de IA", hashtags, tags,
"Feito para crianças: Não", categoria Educação. Duas capas (quadro do gancho e quadro do zombador) via preview.mjs.
Relatar ao usuário: duração, tempo de render, WER, LUFS/pico, e o que ficou fora da meta e por quê.
