# Lições do Short das fogueiras (nov/2026)

## Render / three.js
- **`renderer.autoClear = false` durante o acúmulo do motion blur** (`post.js`, `frame()`). Sem isso cada subquadro
  limpava o buffer e todo plano em travelling saía ~3× mais escuro. Sintoma: planos com câmera parada OK, com movimento escuros.
- Shader de contorno (normal-push) usa `normal`, não `objectNormal` (não existe no escopo do ShaderMaterial).
- Render no **Google Chrome** (`channel: 'chrome'`): o Chromium do Playwright não tem H.264 no WebCodecs.
  Flags em `serve.mjs → CHROME_ARGS` (`--use-angle=gl`, `--ignore-gpu-blocklist`, sem throttling de fundo).
- O alvo da sombra do sol segue o `look` da câmera encaixado no texel do shadow map, senão a sombra treme.
- Subquadros do blur: o central por último, porque é ele que fica no depth buffer para o DOF.
- Preview com `BLUR=1` é ~5× mais rápido; usar blur só para checar travellings.

## Luz e cor
- Sol baixo não entra em desfiladeiro: criar look próprio (`canyon`: elev 52, `canyonNight`: elev 62, hemi 3.2).
- Rocha vermelha + grade quente = tudo laranja. O grade em `post.js` puxa vermelho para dourado nas altas e
  dessatura nas sombras; texturas de rocha/chão menos vermelhas.
- Noite precisa de hemi ~1.9 e sol-lua 1.5 para os personagens lerem no celular.
- Luz de fogueira: `PointLight` intensidade `k*11`, distância 13; mais que isso estoura os cartões 2D.
- `colorcheck.py` dá sombra a* alto em paleta noturna violeta — é esperado, não "corrigir" às cegas.

## Voz
- Kokoro engole a palavra logo depois de aspas: tirar `"` do texto falado (legendas continuam usando script.txt).
- Final de linha com cara de "fim de frase": gerar com uma continuação falsa (`, and then`) e cortar após a última palavra real (`synth_cont`).
- Velocidade > 1.35 achata o tom do `am_fenrir`.
- Whisper às vezes escreve números ("10 000"); `align.py` distribui os tempos dentro do trecho trocado.
- Erros que já vêm do Kokoro limpo ("shoot"→"shooed") só se resolvem regerando a linha (`fix_lines.py`), não na mixagem.

## Áudio final
- Medir loudness em **estéreo** (mono dá ~3 LU a menos que o YouTube vai medir).
- Limitador com antecipação (`limit()` em gen_voice.py), teto -2.6 dB, para sobrar margem depois do AAC.
- WAV mono float no ffmpeg: usar `-guess_layout_max 0` / `aformat=channel_layouts=mono`.

## Shell (zsh, locale pt-BR)
- `seq` e `printf` com decimais: prefixar `LC_ALL=C` (o locale imprime vírgula).
- Em zsh, `$P:l` vira modificador de minúsculas — escrever `${P}`.
