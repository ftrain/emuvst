# Stellate chunky icon pack

This redraw uses the first music-production sheet as the style reference. The pack covers all 214 catalog icons across five batches, followed by 15 pointers.

- `masters/` contains the large 128×128 transparent artwork for each icon and pointer.
- `icons/` contains the 481 transparent icon PNGs at the exact catalog sizes. The files were downsampled from the larger artwork and share a palette of up to 256 entries, including transparency.
- `pointers/` contains the 15 pointers at their specified rectangles. The manifest includes suggested hotspots measured for the new artwork.
- `sheets/` contains the five labeled batch previews and the pointer preview. The small examples are shown at 2× for inspection.
- `manifest.json` maps exact case-sensitive IDs to the master, native sizes, and files. The singer's native PNGs have separate shirt masks for track-color tinting.

The source project and its UI tests were unavailable in this workspace. The catalog IDs, image dimensions and shared palette were checked on the exported assets.
