# Langkawi Sky Bridge: sunset and sunrise

Stand on Malaysia's Langkawi Sky Bridge and watch the sun go down, or come up, over a sea of drifting fog. It is a live 3D scene that runs in your browser, on a computer or a phone.

![The Langkawi Sky Bridge hanging from its pylon above the fog at sunrise](preview.jpg)

## What you can do

- **Choose your spot:** the south end, mid-span, the north end or the air. Drag to look around, scroll or pinch to zoom, and walk along the deck.
- **Run the light:** move from golden hour to blue hour at sunset, or from first light to morning at sunrise.
- **Pick any date:** the sun rises and sets at its calculated time and bearing for that day.
- **Set the mood:** thicken or thin the fog, and turn on the music or nature sounds. The music is original and generated live by the page.
- **Read it in your language:** English, Bahasa Melayu or 简体中文. The page starts in your browser's language and remembers your choice.
- **Tune the picture:** the Quality panel trades sharpness against smooth motion, or leaves it to Auto.

## What is real

The mountains and islands come from satellite elevation data, the curve of the deck follows its mapped position, and the pylon is its published 81.5 m. The trees, rock faces, sea, clouds, fog and stars are simulated, and the gap beneath the bridge was shaped by hand from photographs.

## Run it

There is nothing to build. Serve the folder and open it in a browser with WebGL 2:

```sh
python3 -m http.server 8000
```

Then go to <http://localhost:8000>. You need an internet connection, because three.js and the font load from the web.

The **Save photo** button appears only when the page runs as a Claude artifact.

## Licence

The code is under the [MIT licence](LICENSE). The map and elevation data keep their own terms, listed in [DATA.md](DATA.md).
