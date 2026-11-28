# NABAN — نَبْعَن

A simple eight-digit notation for outdoor plant care. The website includes a learning guide, decoder, encoder, tree care guides and a printable A4 guide in English, Arabic and French.

- [NABAN 1.0.0 documentation](https://burawi.github.io/naban/docs/1.0.0/)
- [NABAN specification in Markdown](SPECIFICATION.md)
- [NABAN care profiles](data/plants.json)
- [Tree care notes and references](data/species.json)
- [Contribution guide](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

## Run locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`. Python only serves the files during development. The site needs no build step or application server. With a service worker-capable browser, the interface, catalogue and reference files are available offline after the first successful load and cache installation.

Run `npm test` with Node.js 22 or later. The test suite uses the built-in Node test runner and requires no dependencies.

## Reuse the notation

```js
import { validateCode, decodeCode, encodeCode, getSeasonalWatering, decodeSeason, getCurrentSeason } from './js/naban.js';

const code = '44247174';
validateCode(code);               // true
const attributes = decodeCode(code);
encodeCode(attributes);           // '44247174'
getSeasonalWatering(code[0]);     // { spring: 20, summer: 40, autumn: 20, winter: 10 }
decodeSeason('7');                // ['autumn', 'winter']
getCurrentSeason(new Date(2026, 2, 1), 'north'); // 'spring'
```

`decodeCode` returns summer `water` in litres per plant per week, `sunlight` with `minHours` and `maxHours` (`null` for open-ended), `minimumTemperature` and `maximumTemperature` in Celsius, and season arrays under `planting`, `flowering`, `harvest` and `dormancy`. Pass the same structure to `encodeCode`. Season array order is immaterial. `decodeSeason` and `getSeasonalWatering` accept a number or a single ASCII digit string. Invalid calls to the conversion functions throw. `getCurrentSeason` uses the local month of a JavaScript `Date`. The optional hemisphere defaults to `north` and also accepts `south`.

The site uses separate static pages at `learn/`, `read/`, `make/`, `trees/` and `guide/`. A decoder URL uses `read/?code=44247174`. Existing homepage links with a `code` query are redirected to the reader. Relative URLs keep the site functional under a repository subpath.

The directory in `data/species.json` stores localized names, a stable guide URL slug, a catalogue group, growing notes, a horticultural source and photo credits for each species. The catalogue stores the photos locally for offline use. Each photo retains its listed license. The catalogue matches those records to `data/plants.json` by scientific name. Every guide currently has a provisional eight-digit profile. The original four illustrate the standard. The additional profiles include the growing scenario, the basis for the watering estimate and supporting references.

## GitHub Pages

The repository is intended for `burawi/naban`. For an authorized release, set the Pages source to **GitHub Actions** in the repository settings and manually run **Deploy NABAN to GitHub Pages**. The workflow tests the notation, stages the static files and deploys the Pages artifact. Verify the URL from the deployment job. [GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Licenses

MIT for software. CC BY 4.0 for the specification and original catalogue content, attributed to NABAN contributors. See [LICENSE](LICENSE).
