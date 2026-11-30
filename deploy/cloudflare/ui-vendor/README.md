# Worker-served browser assets

The Worker serves these assets after the existing owner access check. They require no CDN requests from the browser.

| Asset | Upstream release | File in release |
| --- | --- | --- |
| Markdown parser | [markdown-it 15.0.3](https://www.npmjs.com/package/markdown-it/v/15.0.3) | `dist/browser/markdown-it.umd.min.js` |
| Math renderer | [KaTeX 0.19.1](https://www.npmjs.com/package/katex/v/0.19.1) | `dist/katex.min.js` |
| Persian font | [Vazirmatn 33.003](https://github.com/rastikerdar/vazirmatn/tree/v33.003) | `misc/Non-Latin/fonts/webfonts/Vazirmatn-NL[wght].woff2` |

`assets.json` contains the two distributed JavaScript files without source-map references and the base64-encoded font. The adjacent files retain their licenses. KaTeX emits MathML, which the browser renders without KaTeX fonts or a separate stylesheet.
