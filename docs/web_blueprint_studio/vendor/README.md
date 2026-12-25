# Blueprint PDF reader

The studio uses the legacy browser modules and data files from [PDF.js](https://github.com/mozilla/pdf.js) version 6.5.438. The browser loads them on demand. The reader uses the local worker, character maps, fonts, image decoders and colour data. The demo and the other import formats do not fetch this directory.

Run `scripts/vendor_blueprint_pdf.sh` to reproduce `pdfjs/` from the pinned [npm distribution](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438). The script checks the SHA-512 digest before extraction. The upstream [Apache 2.0 license](pdfjs/LICENSE) and resource licenses are included alongside their respective files. PDF scripting, the viewer UI and the annotation editor are outside the integration.
