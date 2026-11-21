# Story maps moved onto the site (21 November 2026)

Agreed by Gabriela Chavez Hernandez, Braden Lipman and Professor Kazanjian (via Andrew, 21 Nov). Andrew's instruction: keep their prose, spelling corrections only.

## What was done

- Both Knight Lab story maps are now part of the case pages: one stop at a time with Previous and Next, or "Show all stops". Without scripts every stop simply appears in order.
- The words are copied by `tools/build-storymaps.py` from the original files in `docs/storymaps/`. `--check` confirms the pages match the originals: Juan Patricio 14 stops, 1,239 words; Adam 22 stops, 1,347 words.
- **Laid out as a StoryMap** (Andrew, 21 Nov, "more story mappy"): one framed panel with the map on the left and the card on the right, arrow tabs at the edges, map pins, and the "Map overview" and "Back to beginning" buttons the originals had. On phones the map sits above the card with Previous and Next buttons.
- **The map is a real one, as in the originals** (Andrew, 21 Nov: preservation, not restyling; keep the interactive journey and the map's own look). Each page shows an OpenStreetMap street map that travels from stop to stop; the route draws itself as you go, earlier stops stay marked, and pins can be clicked to jump to a stop. The map library (Leaflet 1.9.4, BSD licence) is stored on the site in `site/vendor/leaflet/`; only the map pictures themselves come from OpenStreetMap's servers, as they did inside the Knight Lab embed. Each card keeps the original order: picture, title, text.
- If the map cannot load, the page falls back to small locator maps drawn from the same pins (coastlines: Natural Earth). With motion turned off, the map jumps instead of gliding. Without scripts, every stop appears in order.
- Zoom: Juan Patricio uses the original levels (12 and 14). Adam's original used 12 throughout; the town stops are shown at 15 so that the Common, Beacon Hill, the Town House and Long Wharf can be told apart.
- The original Knight Lab maps stay online and are linked under each map as "Original version".

## Every change to the authors' text

**Juan Patricio (15 spelling, 1 content)**
1. Stop 1 title: "Juan Patricios Journey" to "Juan Patricio's Journey".
2. Stop 1: "interacted with other," to "interacted with others,".
3. "Yucatan" to "Yucatán" in four places (stop 1 text twice, stop 1 caption, stop 3 title). The authors use the accent elsewhere.
4. "Enriquez" to "Enríquez" in four places (stops 3, 5, 11, 12), as in Kazanjian's article.
5. Stop 5: "residence of him master" to "residence of his master".
6. Stop 6 caption: two broken characters repaired ("está", "Baladrón") and the closing quotation mark matched to its opening one.
7. Stop 10: full stop added at the end of the sentence.
8. **Content correction (Andrew's instruction, 21 Nov).** Stop 8: the quotation "Ya no se puede sufrir esto" now reads "Ya esto no se puede sufrir", as in Kazanjian's article (p. 863) and on the Theory page. The English beside it is unchanged.

**Adam (8)**
- Stops 14 to 21: titles typed in lower case ("First boston town house (may 8, 1703)") given the capitals the other titles have ("First Boston Town House (May 8, 1703)").

Also, throughout: straight quotation marks became curly ones, as on the rest of the site. No word changes.

## Not changed, for the authors or Andrew to decide

1. **Three statements in the Juan Patricio map differ from Kazanjian's article (ALH 2022, 874-75, 876).** They are left exactly as Gabriela wrote them, because fixing them means rewriting her sentences. For her and Andrew:
   - Stop 2 says he was "raised in Santo Domingo" and that it is unclear whether he was born there. The article says the record calls him a native of the city (*natural de la ciudad de Santo Domingo*).
   - Stop 4 says the deputies were to "enslave" Pech to the priest's mother. The article says she was to be brought to Mérida "to work for" her.
   - Stop 11 says Juan Patricio was held in prison and "later successfully petitioned the court to be confined to his own home". In the article it is his enslaver, Enríquez de Noboa, who petitioned and was confined at home; Juan Patricio stayed in prison.
2. **Adam stops 10 and 12: picture left out.** The original picture is a plan of Bristol in England (castle, Avon, Frome). The stops are about Bristol on Narragansett Bay.
3. **Adam pins.** Stop 13 ("First Boston Town House") was pinned at Bristol, and stops 14 to 21 (same title) about six kilometres south of the Town House. They are placed at the Town House here. Stop 22 ("Boston (1708-1715)") shared the Saffin's Estates pin and is shown as Boston.
4. **Adam stops 4 to 7** say what Adam "likely" or "might have" done. They are the author's inference, clearly worded as such, and are kept as written.
5. **Adam stop 1** has a title and picture but no text in the original. Kept that way.
6. **Small wording left alone:** "Arriving to the Yucatan Peninsula", "Yucatec Mayans", "indigenous" in lower case, "Townhouse" once against "Town House" elsewhere, "1694-1699" with a hyphen.
7. **Picture credits.** Three Wikimedia photographs carried only "Wikipedia"; their licences require the photographer's name, so the credit lines now give it. Ten of Adam's pictures and four of Juan Patricio's have no recorded source (see `docs/site-notes/ASSET-CREDITS.md`). Two of Juan Patricio's look like street-view screenshots, whose reuse terms should be checked before publishing.

## Four lines of the site's own wording changed (Andrew's yes needed)

- Both figure captions: "KnightLab StoryMap developed by…" to "StoryMap developed by…".
- Adam's lead-in: "…in the team's KnightLab StoryMap." to "…in the team's StoryMap."
- Both notes under the maps: "Alternate access. If the embedded map does not load, open the StoryMap in a new tab." to "Original version. First published with KnightLab StoryMapJS: open the original StoryMap in a new tab."

## Checked

Local server, built-in browser: both pages at 1280 and 375 wide (no sideways scroll); the real map loads, travels between stops and traces the route; Previous, Next, links straight to a stop; the site's own "Enlarge image" works on the new pictures; no console errors. Checked on the earlier drawn-map version and not re-run since: arrow keys, "Show all stops", Night. Not checked: a real phone (touch on the map), a screen reader, print, motion turned off, the fallback when map pictures fail to load.
