#!/usr/bin/env bash
# Builds the web app and assembles a self-contained preview folder (no service
# worker, local CanvasKit, loading screen with a clear error if the host blocks
# WebAssembly). Usage: tool/package_preview.sh <output-dir>
set -euo pipefail
OUT="${1:?output dir}"
cd "$(dirname "$0")/.."
flutter build web --release --no-web-resources-cdn
rm -rf "$OUT" && mkdir -p "$OUT"
cd build/web
# Engine + app code, then every asset except ones the preview host can't
# serve and the app never loads on web (.bin manifest, shaders, NOTICES).
files=(main.dart.js canvaskit/canvaskit.{js,wasm} canvaskit/chromium/canvaskit.{js,wasm}
       canvaskit/webparagraph/canvaskit.{js,wasm})
while IFS= read -r f; do files+=("$f"); done < <(find assets -type f ! -name '*.bin' ! -name '*.frag' ! -name NOTICES | sort)
for f in "${files[@]}"; do
  mkdir -p "$OUT/$(dirname "$f")" && cp "$f" "$OUT/$f"
done
python3 - "$OUT" <<'PY'
import sys
out = sys.argv[1]
boot = open('flutter_bootstrap.js').read()
loader = boot[:boot.rindex('_flutter.loader.load(')].rstrip()
tpl = open('../../tool/preview/index.template.html').read()
open(out + '/index.html', 'w').write(tpl.replace('/*__FLUTTER_LOADER__*/', loader))
PY
echo "Preview ready in $OUT"
