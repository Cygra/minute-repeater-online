# Minute Repeater Online · 三问腕表

[Open the simulator](https://cygra.github.io/minute-repeater-online/) in a WebGL 2 browser. The movement starts at the device’s local time.

![The assembled Three.js movement and its controls](docs/movement.jpg)

## Try it

- Drag to orbit. Scroll or pinch to zoom. Shift-drag to pan. Use the eye to look through the case and hands, or move the explosion slider to separate the layers.
- Drag the crown up or down to set the hands. Click the digital readout to set an exact time, including seconds.
- Pull the left slide fully down and release it. A partial stroke returns silently. The gold button performs the same winding stroke.
- At **03:32**, listen for three low strikes, two high–low pairs and two high strikes. At **12:59** the movement makes 32 impacts. Try the change to **01:00**.
- Enable 0.1× speed to inspect the drop and return strokes. During playback you can pause, resume or stop. The gongs keep their original pitch.
- Enable the teaching mode and pick a part in the model or the list. Cyan marks the selected assembly, gold marks linked parts.
- Select a snail or rack and choose **定格读时** to wind the repeater and pause with all three feelers seated. A white circle marks the contact point. Switch between snails while paused, then choose **继续报时** to hear the reading. The feelers lift clear of the snails at rest.

## Mechanism

[Richard Watkins, *The Repeater*, chapter 3](https://imakewatches.com/assets/pdfs/Repeater.pdf#page=37) informed the traditional four-arm minute snail and independent racks. The separate striking train, interlock and sequential coupling draw on [chapter 5](https://imakewatches.com/assets/pdfs/Repeater.pdf#page=61) and [IWC’s description of its minute repeater](https://www.iwc.com/ww-en/complications/minute-repeater). This model retains the traditional one-hour revolution of the minute snail.

- [Gear train](src/lib/repeater/train.ts) generates involute profiles. Mating gears share a module and mesh at their pitch circles. The 84/14 and 120/12 stages turn the fourth wheel once per minute. The 16/48 and 12/48 stages give the hour hand its 12:1 reduction.
- [Hour indexing](src/lib/repeater/indexing.ts) uses a round pin on the minute sleeve. Its contact with the star flank advances the hour snail until the jumper crosses the tooth tip. The final snap to the next valley is idealized. In exploded view the shafts extend to show which layers share an axis.
- [Snails and feelers](src/lib/repeater/snails.ts) share a geometric definition with the rendered parts. The step boundaries follow the arc of each pivoted feeler. Intersecting the tip path with the stepped contour determines the rack stop.
- [Movement](src/lib/repeater/mechanism.ts) releases the going train four times a second. Full travel of the slide latches the current cam positions. The separate spring drives the governed return stroke. Each tooth passing a pallet releases a hammer. Only a hammer impact starts a sound. The readout previews contact depths and supplies no instructions to the hammers.
- [Web Audio](src/lib/repeater/audio.ts) layers individual strikes from the existing recordings with damped resonances. A quarter uses two independent impacts. Browsers without AAC decoding use the synthesized modes alone.

This is an educational kinematic model. Dimensions and spacing are chosen for visibility. Ideal constraints represent the escapement, clutches, detents and spring preload. A latched reading prevents a mixed chime across a time boundary. The simulation omits manufacturing tolerances, detailed tooth forces, elastic contact and the full historical surprise-piece linkage.

## Development

Use Node.js 20 and npm.

```sh
npm ci
npm run dev
```

Open [the local page](http://localhost:3000/minute-repeater-online). Run `npm test` to check all 720 minute positions, boundary cases, the winding interlock, altered cam depths, gear phase and sampled tooth clearances. `npm run build` exports the site to `out/`. The existing Pages workflow publishes pushes to `master`.

## Credits

The original recordings were extracted from [Sound of a Patek Philippe Minute Repeater Watch](https://youtu.be/MZmZO--aotI?si=fQUJeSPrFS9O8Hc1). See also [Repeater (horology)](https://en.wikipedia.org/wiki/Repeater_(horology)) and [how to tell the time from a minute repeater](https://youtu.be/roRceZjwnS8?si=2lNcZ4pG8o1onJWf).

<details>
<summary>Original audio player</summary>

<img width="1440" height="778" alt="Previous clock interface" src="https://github.com/user-attachments/assets/3e799ddf-f146-40c1-94b4-fa040f02d2c9" />

</details>
