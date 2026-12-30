# Related work

What earlier work covers, and how this project differs. Checked in December 2026. The search was not exhaustive, so "not found" below means only that.

The last column says what the summary is based on: the **full** text, the source **code**, or only the **abstract**.

## Research

| Work | What it covers | Read |
| --- | --- | --- |
| Hsiung et al. (1990), [Wide-band relativistic Doppler effect visualization](https://www.ri.cmu.edu/publications/wide-band-relativistic-doppler-effect-visualization/), IEEE Visualization, 83–92 | Spectra of surfaces and lights as splines over the whole electromagnetic range, including thermal emission that a blueshift makes visible. | abstract |
| Chang, Lai and Chen (1996), [Image shading taking into account relativistic effects](https://doi.org/10.1145/234535.234537), ACM Trans. Graphics 15(4), 265–300 | Radiance of moving surfaces, light arriving from moving sources, colour, and shadows when viewer, scene and lights all move. Its searchlight formula is corrected by Weiskopf et al. (1999). | abstract |
| Betts (1998), [Fast rendering of relativistic objects](https://doi.org/10.1002/(SICI)1099-1778(199801/03)9:1%3C17::AID-VIS173%3E3.0.CO;2-J), J. Visualization and Computer Animation 9, 17–31 | Fast rendering of many independently moving objects, with a simplified lighting model. Its radiation formula is corrected by Weiskopf et al. (2000). | abstract |
| Savage and Searle (1999), [Visualising special relativity](https://fisica.net/relatividade/visualising_special_relativity_by_c_m_savage_and_a_c_searle.pdf), The Physicist, July/August | The ray tracer *Backlight*, for films with c near 5 m/s. Light is transformed from source to surface and from surface to camera, with shadows. One figure is the shadow of a tram moving at 0.9 c. | full |
| Weiskopf, Kraus and Ruder (1999), [Searchlight and Doppler effects in the visualization of special relativity](https://doi.org/10.1145/336414.336459), ACM Trans. Graphics 18(3), 278–292 | The correct transformation of radiance, for ray tracing and polygon rendering. | abstract |
| Weiskopf (2000), [Fast visualization of special relativistic effects on geometry and illumination](https://citeseerx.ist.psu.edu/document?doi=fb49c111ed180d60baa35112283c0ca769e21d80&repid=rep1&type=pdf), VisSym, 219–228 | Interactive rendering of a static scene seen by a moving camera. Proposes blackbody spectra as a basis, with the colour looked up from a table in amplitude and Doppler factor. | full |
| Weiskopf, Kraus and Ruder (2000), [Illumination and acceleration in the visualization of special relativity](https://doi.org/10.1002/1099-1778(200009)11:4%3C185::AID-VIS224%3E3.0.CO;2-2), J. Visualization and Computer Animation 11(4) | Corrects Betts (1998), and adds accelerating objects and cameras. | abstract |
| Weiskopf (2001), [Visualization of four-dimensional spacetimes](https://publikationen.uni-tuebingen.de/xmlui/handle/10900/48159), PhD thesis, Tübingen | The most complete treatment: colour, polygon rendering, ray tracing, radiosity, moving lights, shadows, shading in the surface's rest frame, a flight simulator. Its ray tracer accepts blackbody and sampled spectra; its interactive program is limited to ambient and directional light on matt surfaces. | full, relevant chapters |
| Li, Shum and Peng (2001), [An improved spacetime ray tracing system](https://doi.org/10.2312/egs.20011008), Eurographics | Objects, lights and cameras in relative motion, with reflection, transmission and delayed shadows. | abstract |
| Weiskopf (2010), [A survey of visualization methods for special relativity](https://drops.dagstuhl.de/entities/document/10.4230/DFU.SciViz.2010.289), Dagstuhl Follow-Ups 1, 289–302 | History and classification of the methods. Start here. | full |
| Müller, Grottel and Weiskopf (2010), [Special relativistic visualization by local ray tracing](https://doi.org/10.1109/TVCG.2010.196), IEEE TVCG 16(6), 1243–1250 | Interactive, pixel-accurate images of many objects moving in arbitrary directions. Avoids the straight-edge error of polygon rendering. | abstract |
| Jarabo et al. (2015), [Relativistic effects for time-resolved light transport](https://graphics.unizar.es/papers/Jarabo_Relativistic_CGF2015.pdf), Computer Graphics Forum | Light spreading through a scene, as seen by a moving and accelerating camera. | full, in part |

## Games and interactive programs

| Work | What it covers | Read |
| --- | --- | --- |
| Savage, Searle and McCalman (2007), [Real Time Relativity](https://arxiv.org/abs/physics/0701200), Am. J. Physics 75, 791 | First-person flight past clocks and buildings, for teaching. Everything but the camera is at rest, and colours are estimated from RGB. | full |
| MIT Game Lab, [A Slower Speed of Light](https://gamelab.mit.edu/games/a-slower-speed-of-light/) and [OpenRelativity](https://github.com/MITGameLab/OpenRelativity); Kortemeyer, Tan and Schirra (2013), FDG, 400–402; Sherin et al. (2016), [Visualizing relativity](https://doi.org/10.1119/1.4938057), Am. J. Physics 84, 369 | Walking where light is slow. Moving objects are placed on the past light cone vertex by vertex, as here. Colours are RGB plus one infrared and one ultraviolet value. No lighting or moving shadows. Shows writing in infrared and ultraviolet "paint". | full, code |
| [vm6502q/OpenRelativity](https://github.com/vm6502q/OpenRelativity) | A fork with acceleration, background curvature and a lit shader. Lights must be at rest in the world, and the two shifts of reflected light are approximated. | code, in part |
| [HarryGifford/special-relativity](https://github.com/HarryGifford/special-relativity) | Street scene in the browser, with switches for each effect. | readme |
| [dbrant/relativity](https://github.com/dbrant/relativity) | A park in the browser with c = 5 km/h. Gaussian reflectances under a 5800 K Sun, tabulated against Doppler factor; eye adaptation; a carousel and a Ferris wheel. Sunlight is not shifted on its way to moving objects. | code |
| [antonakesson/rustman](https://github.com/antonakesson/rustman) | Real-time ray tracer with moving lamps, shadows, mirrors and accelerated objects. Doppler shifts are applied at both ends of every path, as a shift of RGB bands. Brightness follows the camera's motion only. | code |
| [xx609/relativity-game](https://github.com/xx609/relativity-game) | A three.js village with trams. Shows contraction and clock rates; colours are a tint, and there is no aberration. | code, in part |

## Is anything here new?

**The physics is not, and nearly every effect has been shown before.** Slow light on foot, retarded positions, Doppler shift, beaming, hidden infrared and ultraviolet writing, clocks seen with light delay, moving lamps, shadows of moving vehicles, moving mirrors, and light shifted on the way to a surface as well as from it all appear in the works above.

Two things were not found elsewhere:

1. **Full spectra through both shifts, interactively.** Every light is a blackbody and every material has a continuous reflectance from the ultraviolet to the infrared. Light that is shifted by `D₁` on its way to a surface and by `D₂` on its way to the eye then depends on only `D₂`, `D₁D₂T` and the material, so for direct light one 3D table gives the colour and brightness, with no approximation beyond its sampling. This holds for moving lamps, moving surfaces and a moving player together.
   *Nearest precedents:* Weiskopf's thesis sets out the whole scheme, but the graphics hardware of the time could not apply it interactively; Weiskopf (2000) tabulates blackbodies interactively, for static scenes; rustman applies both shifts in real time, to RGB. The table follows directly from the invariance of `I_ν/ν³`, so it is a convenient combination, not a new principle.
2. **Thomas–Wigner rotation of the player's view.** Thrusting sideways turns the view relative to the town, as it would for someone steered by gyroscopes, and the effect can be switched off for comparison. The rotation itself is textbook physics. It is not mentioned in Weiskopf's thesis or in the source files read of the programs above.

Some papers were available only as abstracts, so either point may have been anticipated there.

## What others do that this project does not

- Rotating and accelerating objects: dbrant/relativity, rustman, and the vm6502q fork.
- Reflections of the actual scene, and shadows cast by lamps: rustman, Li et al., Savage and Searle.
- Light bouncing between surfaces: Weiskopf's radiosity.
- Correctly curved edges at any distance: every ray tracer, and Müller et al.

## Methods taken from the literature

- Colour matching functions: Wyman, Sloan and Shirley (2013), Simple analytic approximations to the CIE XYZ color matching functions, J. Computer Graphics Techniques 2(2).
- Steady highlights on small objects: Tokuyoshi and Kaplanyan (2019), Improved geometric specular antialiasing, I3D.
