# Air Juggler 👾

A webcam gesture-controlled juggling game built with JavaScript and TensorFlow.js. Your hands are the paddles.

**Play:** https://subhashreeray01.github.io/air-juggler/ (works after GitHub Pages is enabled)

## Features
- Two-hand tracking, with a mouse/touch fallback
- Combo multiplier (up to x5), gold, heart and bomb balls
- Three difficulties, speed that rises as you play, up to 5 balls
- Sound effects, particle trails, pause and saved best score

## Rules
| Ball | Hit it | Let it fall |
|---|---|---|
| Normal | +1 | lose a life |
| Gold ★ | +3 | lose a life |
| Heart ♥ | +1 and a life | nothing |
| Bomb 💣 | lose a life | nothing |

Points are multiplied by your combo.

## Run locally
```bash
python -m http.server 8000
```
Open http://localhost:8000. Internet is needed to load TensorFlow.js and the hand model.

## How it works
`getUserMedia` supplies the video, the MediaPipe Hands model (TensorFlow.js runtime) finds your palms, and a canvas game loop handles physics and drawing. Video is processed in your browser; the game does not upload it.

## Files
- `index.html`: page layout
- `style.css`: styling
- `game.js`: tracking and game logic

## License
MIT
