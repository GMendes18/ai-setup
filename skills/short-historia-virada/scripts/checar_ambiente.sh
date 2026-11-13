#!/usr/bin/env bash
# Confere o que o pipeline precisa. Não instala nada; só mostra o que falta e o comando.
ok() { printf '  \033[32mOK\033[0m   %s\n' "$1"; }
no() { printf '  \033[31mFALTA\033[0m %s  ->  %s\n' "$1" "$2"; MISSING=1; }
MISSING=0
echo "Ferramentas:"
command -v node >/dev/null && ok "node $(node -v)" || no node "instalar Node 20+"
command -v ffmpeg >/dev/null && ok "$(ffmpeg -version | head -1 | cut -d' ' -f1-3)" || no ffmpeg "sudo apt install ffmpeg"
command -v google-chrome >/dev/null && ok "$(google-chrome --version)" || no "Google Chrome" "precisa do Chrome real (H.264 no WebCodecs); o Chromium do Playwright não codifica H.264"
command -v python3 >/dev/null && ok "$(python3 --version)" || no python3 "instalar Python 3.10+"
echo "Python:"
for p in kokoro_onnx faster_whisper librosa pyloudnorm soundfile scipy numpy PIL; do
  python3 -c "import $p" 2>/dev/null && ok "$p" || no "$p" "pip install kokoro-onnx faster-whisper librosa pyloudnorm soundfile scipy numpy pillow"
done
echo "Fontes:"
fc-list | grep -qi "Noto Serif CJK" && ok "Noto Serif CJK" || no "Noto Serif CJK (só se a história tiver ideogramas)" "sudo apt install fonts-noto-cjk"
echo "GPU (WebGL no Chrome headless):"
lspci 2>/dev/null | grep -iE "vga|3d" | sed 's/^/  /'
exit $MISSING
