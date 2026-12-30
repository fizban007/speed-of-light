# Physics

Conventions: velocities are in units of c, events are `(x, y, z, ct)` in metres, and the *world frame* is the rest frame of the town. Only kinematics uses the slow c. Photon energies keep their real values, so colours and blackbody spectra are the familiar ones.

This is standard special relativity. For the papers and programs that did it first, see [related work](related-work.md).

## Geometry

For each vertex, the shader:

1. finds the world-frame event at which its worldline crosses the camera's past light cone (closed form for uniform motion);
2. boosts that event into the player's frame and projects it.

Length contraction, aberration, Terrell rotation, the stretching of approaching objects and retarded positions all follow from these two steps. The "measured" view replaces step 1 with the event at the player's own time zero, which leaves pure length contraction.

The player's image depends only on their instantaneous velocity, so nothing extra is needed while they accelerate.

## Light

`I_ν/ν³` is invariant, so a blackbody at `T` seen with Doppler factor `D` is a blackbody at `D·T`. All light sources are blackbodies. Light that reaches a surface with shift `D₁`, scatters with reflectance `R`, and is seen with shift `D₂` has

    I_obs(λ) = w · R(λ D₂) · B(λ, D₁ D₂ T)

where `w` is the dilution (solid angle of the source over π, times the cosine of incidence). In the surface's rest frame the source is aberrated and its solid angle is smaller by `D₁²`.

The integral of this against the CIE colour matching functions is tabulated once over `(ln D₂, ln D₁D₂T, material)`. Reflectances are defined from the far UV to the thermal IR, because Doppler shifts bring those bands into view.

Every lamp is isotropic in its own rest frame. The headlight effect of a moving lamp comes out of the transformation; it is not put in by hand. Light travel time from lamp to surface is included, so flashes spread as light echoes.

**Texture.** An RGB photograph cannot be Doppler shifted. Each photoscan is therefore split into relief, a brightness factor, and a mask that blends two of the game's reflectance spectra, such as brick and mortar.

**Gloss.** Highlights use a microfacet (GGX) model in the surface's rest frame. Mirror reflections follow the ray on into the world frame; because `I_ν/ν³` is conserved along it, the reflected light is that of the surroundings with the two shifts multiplied. This is what makes the windows of a moving tram reflect a blue- or redshifted street.

**Haze** is at rest in the world. Its optical depth is invariant, and it scatters the light of the sky near the horizon.

The Doppler and beaming switches factor the observed radiance into a shift of the spectrum and a bolometric `D⁴`. With both on, the result is exact.

## Player

One second at the keyboard is one second of proper time. Thrust is a boost in the player's current rest frame, composed exactly, so perpendicular thrust produces a Thomas–Wigner rotation: a player who does not turn still sees their heading drift relative to the town.

## Approximations

- **Skylight** reaching each point of the town is baked at startup and accounts for everything in the way. On trams, its colour shift is taken in the direction of the surface normal, not integrated over the sky.
- **Bounced light** is a constant share of sunlight coming up from the ground.
- **Reflections** show the sky and a simplified street, not the actual houses, trees or trams.
- **Rooms behind windows** are traced in the building's or tram's rest frame, ignoring the light travel time across the room.
- **Lamps** cast no shadows. Only the three nearest in each row are summed, and contributions too faint to see are dropped.
- **Triangles** are straight on screen between exactly placed vertices, which shows in close-ups at high speed.
- **The view without relativity** changes geometry and colour, but lamplight still travels at c.
- Trams do not collide with the player.

## Not done yet

- **Scattering in a volume** beyond the static haze: thick fog, or a moving plasma. The transfer equation in invariant form (`I_ν/ν³`, `ν α_ν`, `j_ν/ν²`) fits the same lookup table. Thomson scattering by hot or fast electrons would add Comptonisation.
- **Accelerated and rotating objects**: a wheel or carousel needs an iterative solution for the emission time.
- **A lamp carried by the player**: its light left at an earlier position and velocity, so this needs the player's worldline history.
