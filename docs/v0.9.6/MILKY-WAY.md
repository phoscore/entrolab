# B2 · The Milky Way

The Cosmic Explorer links the local 3D Solar System, Stellar Neighborhood and the Milky Way. Each has its own camera, data and reference frame. The observed sky map keeps its separate angular projection.

## Explore the Milky Way

- Use the **Milky Way** tab or **To the Milky Way** from Stellar Neighborhood. On mobile, both spatial directions from the neighborhood are in the fullscreen **Navigation** drawer as well.
- Use Orbit for rotation and distance, or Free flight for look and translation. With the canvas focused, the wheel moves along the view axis in flight and zooms in orbit. Pinch does the equivalent on touch. The flight drawer offers speed and six directions.
- Select a cluster in the object list or on the map. **Go to object** moves the camera, **Camera back** restores its previous position, and **Home** shows the galaxy overview. **Map and perspective** contains the top, side and oblique views, the Sun shortcut and data layers. Galaxy map distances can be displayed in kpc, pc or light-years.
- **Back to the previous 3D view** follows the current spatial path. For example, Solar → Stellar → Milky Way can return through both saved scenes. A deliberate forward action into a previously visited scene starts a new path and frames the Sun. Direct tab selection resets the path. Solar modes with their own time span keep the B1 behavior of resuming that mode rather than changing the model date.
- Cross-scale arrivals are direct cuts. No scroll or pinch triggers a scale change. The same fullscreen surface remains open across the three principal scenes. Closing it during a pending load aborts the transition; the original camera remains active if a destination fails. The B1 retry policy uses a fresh module URL for failed top-level imports and permits page reload for cached failures in dependencies.

In the regular heliocentric 3D view, symbolic body radii are at most 20% smaller in narrow canvases and reach their previous size at 670 CSS pixels. Minimum symbol and hit radii, physical radii, ephemerides and other solar render modes retain their existing calculation.

## Geometry and data contract

The internal unit is kpc. The origin is at the adopted radio position of Sagittarius A*, ICRS J2000.0 (266.4168370833°, −29.0078105556°). The right-handed axes use an Astropy-style rotation with roll 0°. +X points approximately from the Sun through the centre, +Y toward the direction of Galactic rotation at the Sun, and +Z toward the Galactic north. This is a Galactic-centre Cartesian frame. It has a translation and a tilt relative to the heliocentric frame and uses Sgr A* rather than the IAU angular origin.

The Sgr A* distance uses 8.178 kpc (GRAVITY, 2019, 0.013 kpc statistical and 0.022 kpc systematic). The adopted solar height is +0.0208 kpc (Bennett & Bovy, 2019, reported 0.0003 kpc measurement error, with dependence on the local population and midplane model). The point for the Sun is `(-sqrt(8.178² − 0.0208²), 0, +0.0208)`. The transform converts RA and declination to an ICRS unit vector, scales it by heliocentric distance, rotates to the Sgr A* basis, subtracts the solar baseline on X and tilts about Y by `asin(0.0208 / 8.178)`. There is no velocity or epoch propagation. Gaia cluster member directions use J2016.0; the fixed frame origin uses the published J2000.0 reference direction. Direction components and the azimuth readout are galactocentric. The shown azimuth increases from the Sun-facing axis toward +Y.

The nine fixtures in `cosmic-explorer/milky-way/astropy-reference.json` were generated with Astropy 8.0.3 both for the axes and representative real objects. The greatest Euclidean difference of the JavaScript transform in these fixtures is under 3 × 10⁻¹⁵ kpc before public catalogue rounding. This is a numerical verification. It does not reduce astronomical errors. As an additional angular check, 138 unambiguous canonical names matched Vasiliev & Baumgardt's published catalogue centres from [CDS table A1](https://doi.org/10.26093/cds/vizier.75055978). Their small-angle separation from the derived directions was at most 1.54 arcmin. The catalogue coordinates are approximate cluster centres.

### What the viewer draws

| Layer | Content | Limits |
| --- | --- | --- |
| Observation-based | 144 globular clusters from combined published heliocentric distances and mean directions of qualified Gaia EDR3 members. Sun and Sgr A* are two separate navigation anchors. | Sparse, spatially nonuniform sample. Clusters trace neither arm geometry nor stellar number density. Displayed markers have symbolic sizes. |
| Model | Six bounded logarithmic arm segments from the numerical fit parameters of Reid et al. (2019). A two-sided Galactic bar axis has half-length 5 kpc and inclination 29°. The thin-disc guides show radii at multiples of 2.6 kpc and example height sections at ±0.3 kpc. | Segments stop at their tabulated azimuth ranges. The Reid parameters retain the study's fit based on 8.15 kpc, with a different baseline from the display frame at 8.178 kpc. No complete arm extrapolations, bar density field or hard disc edge are implied. |
| Illustration | Optional soft diffuse glow around the centre. | A presentation layer with no objects, magnitudes, or density estimates. The glow can be turned off. |

B2 omits the bar's width and vertical density profile, a separate peanut bulge, warp, dust map, uncalibrated field-star background, temporal dynamics and a full maser catalogue. No existing Gaia/DESI sky-layer directions are promoted to 3D. The Reid/VizieR table was inspected, but the upstream rights link was inaccessible and the published pre-2021 AAS article retains copyright. The pilot uses independently redrawn geometry based on reported numerical parameters and an independently licensed object catalogue. [B2 source credits](../../dist/explorer/data/milky-way-2021.1/CREDITS.md) · [AAS rights policy](https://journals.aas.org/article-charges-and-copyright/) · [CDS terms](https://cds.unistra.fr/legals/)

### Reproducing the release

The source capture identifies both pinned archives by SHA-256. Download [version 2 of the membership archive](https://zenodo.org/records/4891252/files/clusters.zip?download=1) and the [arXiv v2 source archive](https://arxiv.org/src/2105.09526v2) into temporary storage. The reduction reads member probability ≥ 0.9, the accepted astrometry flag and the central six-arcminute aperture. It requires ten members and averages ICRS unit vectors. The distance parser reads the published combined means and bounds; a repeated identical Pal 6 row is counted once. It excludes debated classifications, nonunique joins, inadequate member counts, distances over 40 kpc and asymmetric error bars above 20% of the mean. Every excluded name and reason is saved in the capture.

```sh
python cosmic-explorer/milky-way/derive.py members.zip paper.tar.gz > /tmp/milky-way-capture.json
diff -u cosmic-explorer/milky-way/capture.json /tmp/milky-way-capture.json
node scripts/build-milky-way.mjs --check
```

The browser checks the manifest and the small versioned position package before parsing, with SHA-256 pins, 4 KiB and 64 KiB bounds, cancellation, strict counts and record validation. Direct entry can show the deterministic structure and anchors if observations fail. Cross-scale entry waits for verified catalogue data so that a failed destination leaves the user's current view usable.

## Rendering and scale-up

Canvas 2D with the existing camera-relative perspective and near-plane segment clipping accommodates this pilot. The only rendered observational candidates are the bounded package and the two anchors. Offscreen markers are discarded before drawing. The renderer limits labels to ten on desktop and four on narrow screens, avoids marker overlaps when positioning labels, and schedules no frame while inactive or idle. No new network requests are made for pan, orbit, focus or illustration toggles. A separate larger catalogue needs indexed chunks and a measured overview-to-individual LOD transition before tests can establish a renderer requirement.

The target for B2 is one catalogue request after the manifest, a payload below 64 KiB, and no idle draw after controlled inputs. Draw-p95 targets are 20 ms at 1440 × 900 and 35 ms at 390 × 640 with 4× Chromium CPU throttling. The observed response targets remain 50 and 120 ms. These are engineering budgets on controlled profiles, with a comparative +10% draw-p95 reference carried forward from B1. `scripts/measure-milky-way.mjs` measures alternating Main/B2 runs with matched geometry in the two existing pilots and separate Milky Way runs. Rendering timings exclude actual display latency.

For B3, first identify a licensed distance catalogue and define where local galaxy distances give way to cosmological distance measures. Introduce spatial partitioning only when measured payload, draw or request budgets require it. Keep object identities stable across releases and give independent audit priority to coordinate boundaries, coverage bias and the visual distinction between evidence and model.

## Browser captures

The rendered charts use observational markers, fitted arm curves, the thin-disc guides and the schematic bar axis. These are native Chromium captures.

| Desktop | Mobile |
| --- | --- |
| [Top view, 1440 px, EN](qa/milky-way-top-1440-en.webp) | [Top view, 390 px, DE](qa/milky-way-top-390-de.webp) |
| [Side view, 1440 px, EN](qa/milky-way-side-1440-en.webp) | [Side view, 640 px landscape, DE](qa/milky-way-side-640-de.webp) |

## Paired performance evidence

Linux Debian 13, AMD EPYC 9V74, Node 24.22.3 and Chromium Headless Shell 151.0.7922.34. The desktop viewport uses DPR 1 and the mobile viewport DPR 2 with 4× Chromium CPU throttling. Each row has four alternating Main/B2 pairs with 16 warmup and 48 measured arrow inputs per run, matched initial camera pose, canvas dimensions and backing stores. The raw series preserve each observed draw and input-to-observed-draw sample. [Full series](qa/milky-way-performance.json)

| Profile | Scene | Camera | Median of Draw-p95, Main → B2 (ms) | Change |
| --- | --- | --- | --- | --- |
| Desktop | Solar | Orbit | 2.85 → 2.90 | +1.8% |
| Desktop | Solar | Free flight | 2.70 → 2.30 | −14.8% |
| Desktop | Stellar | Orbit | 11.60 → 8.90 | −23.3% |
| Desktop | Stellar | Free flight | 8.35 → 10.70 | +28.1% |
| Mobile | Solar | Orbit | 13.60 → 14.25 | +4.8% |
| Mobile | Solar | Free flight | 11.75 → 12.40 | +5.5% |
| Mobile | Stellar | Orbit | 27.15 → 29.15 | +7.4% |
| Mobile | Stellar | Free flight | 27.35 → 31.25 | +14.3% |

B2's Milky Way passed the controlled frame budgets with worst round Draw-p95 values of 3.10 ms desktop and 5.10 ms mobile. Worst observed-response p95 was 29.9 ms desktop and 35.6 ms mobile. The package measures 19,213 bytes. The browser downloaded it once per activation sequence, remained idle after input and reduced the canvas backing store to four bytes when leaving the scene. The displayed catalogue is kept for return visits.

The focused stellar free-flight repeat used four more pairs per profile. Desktop moved from 8.05 to 6.75 ms in the repeat, so the first desktop excess did not recur. Throttled mobile moved from 30.00 to 34.50 ms (+15.0%), above the +10% reference in both series. The last run's maximum mobile input-to-observed-draw p95 was 96.0 ms, below the 120 ms target. The pairwise draw times vary materially and the comparison has yet to isolate a code-level cause. The mobile free-flight result remains an audit item. Browser emulation and these controlled samples leave physical phone, Safari, GPU/heap retention over long sessions and novice usability unverified. [Focused repeat](qa/milky-way-performance-followup.json)
