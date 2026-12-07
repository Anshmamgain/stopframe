# Sound effects

The 8 sounds here (dot, tick, whoosh, riser, hit, shimmer, keys, door) are synthesized with ffmpeg from sine waves and noise, so they carry this repo's MIT license and nothing else. They are clean starter sounds with the lengths and roles the audio build expects.

For a premium film, replace them with richer sounds made for your film, for example with the ElevenLabs sound-generation API (`POST /v1/sound-generation`, 0.5 s or longer), as `reference/04-music-and-voice.md` describes. Keep the same file names, or update the sound cues in `audio/build.py`.

To rebuild these exact files: `tools/make_sfx.sh`.
