# LACUNA · The Living Erratum

لاکونا یک مترویدونیای دوبعدی دربارهٔ نام‌هایی است که بایگانیِ غرق‌شده سعی کرده از یاد ببرد. این نسخه اولین اتاق قابل بازی را در «آستانهٔ غرق‌شده» می‌سازد. شخصیت‌های این صحنه بازمانده، ورا و موریس هستند.

## اجرای وب

Use Node.js 22.12+ or 24.

```sh
npm ci
npm run dev
```

`npm run build` checks TypeScript and writes the production web build to `dist/`. Serve the directory over HTTP. The build uses relative paths so it also works under a repository subpath.

| Action | Keyboard | Touch | Standard gamepad |
| --- | --- | --- | --- |
| Move | ← / → or A / D | Left / right | Left stick or D-pad |
| Jump | Z, ↑ or Space | Up | South face button |
| Interact | E or Enter | Diamond | West face button |

## How the room is assembled

All visible environment pieces and character poses are original raster art in `public/art/`. The Phaser scene in `src/main.ts` positions them individually on a 1120 × 630 camera, across a 3240 px room. The same runtime serves touch and desktop input.

| Artwork | Horizontal scroll factor | Role |
| --- | ---: | --- |
| `far.webp`, `far-foundry.webp`, `far-archive.webp` | 0.11–0.15 | Painted backdrops for the cistern, foundry, and archive |
| `archive.webp` | 0.74 | Middle arches |
| `gate.webp` | 1.00 | Archive gate landmark |
| `floor.webp`, `books.webp`, and props | 1.00 | Playable surfaces and set dressing |
| `ribs.webp` | 1.14–1.21 | Close ceiling and foreground occlusion |

The camera follows the player horizontally with a short velocity-based lead. Background plates blend as the camera moves between the three districts, while the encounter art and collision stay anchored in world coordinates. Small pools of local light leave the edges of the room dark.

Collision uses rectangular bodies placed on the upper lips of the visible surfaces. The smaller shelves can be jumped through from below. Character art uses five independent poses, with a separate player body to keep the feet and traversal consistent. Touch controls support holding a direction and jumping at the same time.

The first pass covers traversal, dialogue, a revealed inscription, and a bell interaction. The planned combat, chapter progression, and packaged native builds are future milestones.
