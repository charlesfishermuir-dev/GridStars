# Player portraits (card art)

Each folder here is one **set** of portraits. Which set the app uses, and whether portraits show at all,
is set in `src/portraits.json` (no code changes needed):

    { "enabled": true, "set": "placeholder" }

- `placeholder/`: temporary AI placeholder art (Dec 22 2026) for Everest Muir, Brooks Muir, Maddox Muir,
  Abby Schiller and Noah Schiller.
- To switch to hand-drawn art: make a folder such as `hand-drawn/`, put the images in it, and change `"set"` to `"hand-drawn"`.
- To turn portraits off everywhere: set `"enabled": false`. (Each device can also turn them off in Settings.)

File names: the Player's name in lower case with dashes, for example `everest-muir.jpg`. `.jpg`, `.png` and `.webp` all work.
Keep them small: about 192 × 192 pixels and under 40 KB. They're bundled into the app for offline play.
A Player without a portrait in the chosen set (or with portraits off) shows their position (QB, WR…) in a team-color circle.
