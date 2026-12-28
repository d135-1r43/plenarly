# Plenarly product film

"Fragen Sie den ganzen Saal." 53 seconds, German, 1920x1080, 30 fps. Every dot is a person. The rendered film, the recordings and the music are not in Git.

| File | What |
| --- | --- |
| `scene.html` | The film as a function of time. `D` lists the downbeats of the music, all cuts are on them |
| `record-ui.mjs` | Records the app's real screens with made-up sessions. Nothing gets into the database |
| `film.js` | When people answer, shared by both |
| `mix.sh` | Puts the music under the picture |
| `source/der-ganze-saal.wav` | The music, not in Git. Made with Suno, download it as WAV: <https://suno.com/song/47156b5d-aa5c-4456-822f-83d03b06058b> |

Needs the `prodvid` skill for Claude Code in `~/.claude/skills/prodvid`. With the app running in development, from this folder:

```bash
node record-ui.mjs   # after changes to the app's design; or only some: node record-ui.mjs poll club
node ~/.claude/skills/prodvid/scripts/render.mjs scene.html --duration 53.2 --out picture.mp4   # about 90 seconds
./mix.sh             # writes plenarly.mp4
```
