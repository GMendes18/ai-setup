#!/usr/bin/env bash
# Cria um projeto novo a partir do template.  Uso: novo_projeto.sh ~/short-<nome>
set -e
DEST="${1:?uso: novo_projeto.sh pasta_destino}"
SK="$(cd "$(dirname "$0")/.." && pwd)"
[ -e "$DEST" ] && { echo "já existe: $DEST"; exit 1; }
cp -r "$SK/template" "$DEST"
mkdir -p "$DEST/models" "$DEST/voice" "$DEST/out/audio"
# modelos Kokoro (~350 MB): reaproveita se já existirem em outro projeto
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  SRC=$(ls ~/short-*/models/$f 2>/dev/null | head -1 || true)
  if [ -n "$SRC" ]; then ln -s "$SRC" "$DEST/models/$f"; echo "modelo $f -> $SRC"
  else curl -L -o "$DEST/models/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"; fi
done
(cd "$DEST/film" && npm ci --silent)
echo "pronto: $DEST  (roteiro vai em $DEST/script.txt, formato BEAT|texto)"
