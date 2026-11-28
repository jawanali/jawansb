#!/bin/bash
# Turns the two documents in docs/ (TECHNICAL.md, MANIFESTO.md) into black-on-white PDFs next to them.
# docs/ is private: it is not part of the website. To publish later, copy the PDFs into public/docs/.
# Run it after editing either .md file:   bash scripts/docs-pdf.sh
# It uses "marked" (downloaded by npx) to turn Markdown into a page, then Google Chrome (headless) to print that page to PDF.
set -e
cd "$(dirname "$0")/../docs"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
for name in TECHNICAL MANIFESTO; do
  title=$([ "$name" = TECHNICAL ] && echo "jawansb.com: Technical Jargon" || echo "Manifesto")
  body="$(npx -y marked@12.0.2 -i "$name.md")"
  cat > "$TMP/$name.html" <<HTML
<!doctype html><html><head><meta charset="utf-8"><title>$title</title><style>
  @page{size:Letter;margin:0.9in 0.85in}
  body{font:11.5pt/1.55 Georgia,"Times New Roman",serif;color:#000;background:#fff;margin:0}
  h1{font-size:24pt;font-weight:400;margin:0 0 6pt}h2{font-size:15pt;font-weight:400;margin:22pt 0 6pt;border-bottom:0.6pt solid #000;padding-bottom:2pt;page-break-after:avoid}
  h3{font-size:12pt;margin:14pt 0 4pt;page-break-after:avoid}p,li{margin:0 0 6pt}ul,ol{padding-left:18pt}
  em{color:#333}hr{border:0;border-top:0.6pt solid #999;margin:16pt 0}a{color:#000}
  code{font-family:Menlo,monospace;font-size:9.5pt;background:#f0f0f0;padding:0 2pt}
  table{border-collapse:collapse;width:100%;font:9.5pt/1.4 Helvetica,Arial,sans-serif;margin:6pt 0 12pt;page-break-inside:auto}
  tr{page-break-inside:avoid}th,td{border:0.6pt solid #888;padding:4pt 6pt;text-align:left;vertical-align:top}th{background:#eee}
</style></head><body>$body</body></html>
HTML
  "$CHROME" --headless=new --disable-gpu --no-pdf-header-footer --print-to-pdf="$PWD/$name.pdf" "file://$TMP/$name.html" 2>/dev/null
  echo "made docs/$name.pdf"
done
rm -rf "$TMP"
