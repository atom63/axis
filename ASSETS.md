# Assets and their terms

The code in this repository is under the [PolyForm Noncommercial License 1.0.0](./LICENSE). That licence does not cover the assets below.
What you export from the studio is yours to use, the sample photos, objects, drawings and materials in it included. The files themselves may not be
passed on as a collection or sold.

| What | Where | Terms |
| --- | --- | --- |
| Typefaces | `public/fonts/` | Each under its own open licence, most the SIL Open Font License 1.1. The files are cut to fewer characters, some with merged outlines and a new name. The licence is in a `*-LICENSE*.txt` or `*-OFL.txt` file beside the fonts (`PickedHan-LICENSES.txt` lists the Chinese display faces; `MoreSans` and `MoreSerif` are cut from Inter Tight and Newsreader; `PunctSans` and `PunctSerif` are cut from the Noto files); `ARPHICPL.txt` covers the Arphic faces. |
| Sample photos | `public/samples/` | Made with an image generation model. The cut-outs in `public/samples/cutouts/` are the transparency of those pictures, set by `scripts/samples/place_samples.py`. |
| Small objects | `public/objects/` | Photos made the same way, the paper pieces cut out by `scripts/samples/cut_objects.py`. |
| Drawings | `public/drawings/` | Made with an image generation model; the first were cut out of a white ground. |
| Material plates | `public/materials/` | Rendered or computed by the scripts in `scripts/materials/`. |
| Poster library | `public/library/` | Posters by ATOM63, all rights reserved. You may open them in the studio and change them for yourself; to publish or sell one, or a version close to it, ask first. The pictures in them were made with image generation models or drawn by scripts. |
| Example pages | `public/pages/` | Pictures of pages made with this studio. |
| The Atom63 name, logo and marks | `public/favicons/`, `public/og.png`, wherever they appear | Not licensed for use in other products. |

Code taken from other projects, and its licences, is in [THIRD_PARTY.txt](./THIRD_PARTY.txt). Packages from npm keep the licences they ship with.
