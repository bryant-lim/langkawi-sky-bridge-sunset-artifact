# Langkawi Sky Bridge: sunset and sunrise

Stand on Malaysia's Langkawi Sky Bridge and watch the sun go down, or come up, over a sea of drifting fog. It is a live 3D scene that runs in your browser, on a computer or a phone.

![The Langkawi Sky Bridge hanging from its pylon above the fog at sunrise](preview.jpg)

## What you can do

- **Choose your spot:** the south end, mid-span, the north end or the air. Drag to look around, scroll or pinch to zoom, and walk along the deck.
- **See it as it is now:** the page opens at the real time in Langkawi, day or night, with the current weather over the bridge. The day's sunrise and sunset times are shown at the top.
- **Run the light:** move from golden hour to blue hour at sunset, or from first light to morning at sunrise.
- **Pick any date:** the sun rises and sets at its calculated time and bearing for that day.
- **Find the sights:** the Sights panel turns you towards the cable car, a circling eagle, the harbour, the islands and the mountains, with their real distance and direction.
- **Ride the cable car:** board at Oriental Village and travel the whole line to the top station, over both towers and through the middle station, with a guide pointing out the waterfall, the harbour and the bridge. Look around freely, open a glass floor, switch to the real 3 metres a second, or ride back down. The wind, wheels and rope are heard from inside the cabin.
- **Set the mood:** thicken or thin the fog, and turn on the music or nature sounds. The music is original, generated live by the page, and on by default. Most browsers hold sound back until your first tap or click.
- **Read it in your language:** English, Bahasa Melayu or 简体中文. The page starts in your browser's language and remembers your choice.
- **Tune the picture:** the Quality panel trades sharpness against smooth motion, or leaves it to Auto.

## What is real

The mountains and islands come from satellite elevation data, the curve of the deck follows its mapped position, and the pylon is its published 81.5 m. The cable car line, its two towers, Telaga Harbour and its lighthouse, and the airport runway stand at their mapped positions. The trees, rock faces, sea, clouds, fog and stars are simulated, and the gap beneath the bridge was shaped by hand from photographs. At night the moon is where it really is, always drawn as a full disc, and the scene is brighter than it would look to the eye.

Each place in the Sights panel was checked by tracing the line of sight over the elevation data from the deck. The upper cable car span is in clear view. The lower line, the base station, the Seven Wells waterfall and Kuah are hidden behind ridges, so the page doesn't claim them. Station buildings, cabins and the lighthouse are simplified shapes.

On the ride, the rope line, stations, towers, village outlines, roads, car parks and the Seven Wells waterfall are at their mapped positions. Building heights and colours, the cabin interior, the glass floor and all the sounds are made for the scene. The default speed is about three times the real one, so the trip takes about five minutes instead of 13. In Sunset and Sunrise the light is timed to meet you at the top.

The birds are species found on the island, at life size: brahminy kites, white-bellied sea eagles, oriental pied hornbills and swiftlets. Their flight is simulated, and they roost after dark.

The live weather comes from [Open-Meteo](https://open-meteo.com/): cloud, rain, wind, haze and humidity set the sky and fog. It is a weather model's estimate for the area, not a reading from the bridge. If it cannot be reached, the page uses a calm, fair sky.

**If you host this yourself:** each visitor's browser asks Open-Meteo directly. Its free service is for non-commercial use with a daily limit, so check its [terms](https://open-meteo.com/en/terms) first if your site is commercial.

## Run it

There is nothing to build. Serve the folder and open it in a browser with WebGL 2:

```sh
python3 -m http.server 8000
```

Then go to <http://localhost:8000>. You need an internet connection, because three.js, the font and the live weather load from the web.

The **Save photo** button appears only when the page runs as a Claude artifact.

## Licence

The code is under the [MIT licence](LICENSE). The map and elevation data keep their own terms, listed in [DATA.md](DATA.md).
