// clips.config.js · per-clip framing for film_clips.js (real meeting recordings cut on the exact words)
//
// Each clip in TL.clips (written by the audio build) has an id, start/end/dur (film seconds), frames,
// who, role, date, and a caption line 'clip:<id>' with word tokens. Its picture is a 30 fps JPEG sequence
// at web/assets/clips/<id>/f0001.jpg ... (cut_clips.py extracts it at the recording's own size).
//
//   srcW, srcH  recording size in px (meeting recordings are often 1280 x 720). Check one frame:
//               sips -g pixelWidth -g pixelHeight web/assets/clips/<id>/f0001.jpg
//   size     per-clip size when recordings differ: { <id>: [w, h] } (overrides srcW/srcH for that clip)
//   video    ids that get the camera-on scene (framed speaker tile + quote karaoke on the right), in this order
//   voice    ids that get the camera-off scene (small avatar card + the quote as huge type)
//            A clip in TL.clips that is in neither list still gets the video scene with the whole frame as its
//            tile (console.warn names it), so a forgotten entry never leaves a blank clip window. Ids that are not
//            in TL.clips are skipped (console.warn). Neither is a JS error; both mean the config is incomplete.
//   crop     speaker tile inside the recording: [x, y, w, h] in recording px. Find it by opening one frame
//            (assets/clips/<id>/f0030.jpg) and measuring the active speaker's tile. Default: the whole frame.
//            A camera-on speaker in a gallery layout MUST get a crop: the whole Meet grid reads as wallpaper.
//   meet     meeting title shown in the badge top-right of the video panel, e.g. '<Us> × <Client> · commercials'.
//            Default: meetDefault. Use the real meeting's name; never invent one.
//   key      the words that carry the point, matched as a run of display tokens (last occurrence wins).
//            They turn accent, scale-kick and get an underline when spoken. Must equal the caption tokens exactly
//            (punctuation included), e.g. ['I', 'need', 'a', 'scorecard.']. Read them from LINES.txt.
//   avatar   ids whose tile is an avatar (camera off inside a video scene): draws a speaking ring driven by RMS.
//   platform optional logo name in web/assets/logos/ shown in the badges (the official SVG of the meeting tool you
//            recorded with, which you add yourself). Empty = no logo, text only.
//   label    prefix of the small caption above the name: '<label> · <clip.date>'.
//
// Start empty and fill one entry per clip after cut_clips.py has written the frames. A worked example for a fictional
// Acme Robotics film (2 clips, 1280 x 720 meeting recordings):
//
//   window.CLIPS_CONFIG = {
//     srcW: 1280, srcH: 720,
//     platform: '',
//     label: 'From our call',
//     meetDefault: 'Recorded call',
//     video: ['budget'],
//     voice: ['onboarding'],
//     crop: { budget: [968, 70, 302, 530], onboarding: [10, 340, 244, 320] },
//     meet: { budget: 'Acme Robotics × Example Foods · pricing', onboarding: 'Example Foods onboarding call' },
//     key: { budget: ['what', 'the', 'team', 'gets', 'back'], onboarding: ['one', 'place.'] },
//     avatar: { onboarding: 1 },
//   };
//
// (It is a comment on purpose: generic ids like 'budget' in a new film must never pick up another film's meeting
// titles or crops.)
window.CLIPS_CONFIG = {
  srcW: 1280, srcH: 720,
  size: {},
  platform: '',
  label: 'From our call',
  meetDefault: 'Recorded call',
  video: [],
  voice: [],
  crop: {},
  meet: {},
  key: {},
  avatar: {},
};
