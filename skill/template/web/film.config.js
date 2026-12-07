// film.config.js · what index.html loads for this project (edit this file, never index.html)
//
//   title          browser tab title (cosmetic)
//   data           extra data scripts loaded right after data.js, before engine.js
//                  (e.g. ['posts.js', 'dotmap.js']: a series by day for a chart scene + a world dot map)
//   components     UI components in components/ (file name without .js). Each defines UI_<Name>(host, opts).
//                  See components/README.md for native sizes, opts and cue times.
//   films          scene files, in load order. clips.config.js must come before film_clips.js; then your film_<x>.js.
//                  (The proven shot helpers in shotkit.js (uiShot, inUI, scrim, slam, camS, pulseRing, typeOn, ...)
//                  are core: index.html always loads them after kit.js, so they are not listed here.)
//                  Every film_<x>.js wraps its code in  if (!FILM || FILM === '<x>') { ... }  so that
//                  render.py --film <x> builds only that file (plus captions) for fast iteration.
//   captionFilter  optional: which TL.lines get the global caption pill (default: every line except clips,
//                  because clip scenes draw their own quote karaoke).
//   client         the client's name + real logo, used by components that show "your CRM" (UI_FlowGraph):
//                  { name: 'Acme', logo: 'assets/img/acme.svg', aspect: <logo width / height> }.
//                  Put the official SVG in web/assets/img/. Empty logo = the name as text (never a broken image).
//
// film_example.js runs only on the demo timeline written by new_project.py (TL.demo) or with ?film=example,
// so it can stay listed while real scenes are built; remove it once the film is final.
window.FILM_CONFIG = {
  title: 'film',
  client: { name: '', logo: '', aspect: 2.5 },
  data: [],
  components: [
    'chat', 'flowgraph', 'pricing', 'results',
  ],
  films: [
    'clips.config.js', 'film_clips.js',
    'film_example.js',
  ],
};
