#!/bin/sh
# Reproduce the local reader from the integrity-pinned pdfjs-dist tarball.
# No package lifecycle scripts or PDF JavaScript sandbox are needed.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_blueprint_studio/vendor/pdfjs"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-pdf.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
version=6.5.438
integrity='vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA=='
if [ "$#" -eq 1 ]; then
    cp "$1" "$tmp/dist.tgz"
else
    curl -fsSL "https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-$version.tgz" -o "$tmp/dist.tgz"
fi
cd "$tmp"
test "$(openssl dgst -sha512 -binary dist.tgz | openssl base64 -A)" = "$integrity" || {
    echo "Unexpected pdfjs-dist content" >&2
    exit 1
}
tar -xzf dist.tgz
cd package
mkdir -p "$out/wasm"
cp LICENSE legacy/build/pdf.min.mjs legacy/build/pdf.worker.min.mjs "$out/"
cp -R cmaps iccs standard_fonts "$out/"
cp wasm/jbig2* wasm/openjpeg* wasm/qcms_bg.wasm wasm/LICENSE_*JBIG2 wasm/LICENSE_*OPENJPEG wasm/LICENSE_*QCMS "$out/wasm/"
echo "Installed PDF.js $version and its local resources."
