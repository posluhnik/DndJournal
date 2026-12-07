# Custom dice skins in D&D Journal

A skin bundles a dice texture, a theme config, and an optional stylesheet. Use the texture for face colors, numbers, and patterns. Use `skin.css` for effects on the rendered dice or the background of the tray.

## Create the texture and theme

1. Make a folder such as `ember` under `dnd_journal/public/dice-box/themes/`. Use a short lowercase folder name with no spaces.
2. Open `default/diffuse-light.png` from the same themes directory in Krita or another image editor. The 1024 × 1024 image has the number layout for all the dice. Add a background and a pattern on layers beneath the numbers. Keep the numbers in their original positions and export an opaque `ember.png` into your skin folder.
3. Add `theme.config.json` beside your texture. Set `systemName` to the folder name. The example uses the built-in dice models, so `meshFile` can be omitted. It also reuses the built-in normal map for surface detail and specular map for reflected highlights.

```json
{
  "name": "Ember",
  "systemName": "ember",
  "diceAvailable": ["d4", "d6", "d8", "d10", "d12", "d20"],
  "material": {
    "type": "standard",
    "diffuseTexture": "ember.png",
    "bumpTexture": "../default/normal.png",
    "bumpLevel": 0.5,
    "specularTexture": "../default/specular.jpg",
    "glowFromDiffuse": true
  },
  "stylesheet": "skin.css"
}
```

Set `glowFromDiffuse` to `true` for cyan light from the brighter parts of the texture, including bright numbers. Set it to `false` or omit it for a regular lit surface. To see an existing textured theme, open [Stained Dice](../dnd_journal/public/dice-box/themes/myskin/theme.config.json).

For a solid-color skin with automatic number contrast, copy the [default theme](../dnd_journal/public/dice-box/themes/default/theme.config.json) and its referenced files into your folder. Keep `material.type` set to `"color"`, change `name` and `systemName`, and choose your hex color when you register the skin.

## Add optional CSS

Create `skin.css` in your skin folder beside `theme.config.json` and include the top-level `"stylesheet": "skin.css"` entry shown above. The app loads that stylesheet into the dice tray when you roll with that skin. Omit the `stylesheet` entry for a texture-only skin.

```text
dnd_journal/public/dice-box/themes/ember/
  theme.config.json
  ember.png
  skin.css
```

Use `.dice-box-canvas` to add a filter to the rendered dice and `#dice-tray` to style the tray behind them.

```css
/* Add a faint warm halo around the rendered dice. */
.dice-box-canvas {
  filter: drop-shadow(0 0 4px rgb(255 100 35 / 45%));
}

/* Add a subtle tint behind the roll. */
#dice-tray {
  background: radial-gradient(ellipse at center, rgb(255 100 35 / 8%), transparent 70%);
}
```

Canvas filters apply to everything rendered on the canvas. For patterns, individual numbers, or glow that follows the lit marks on each face, edit the texture and material settings. Use a transparent or low-opacity tray background to keep the journal readable during a roll.

## Register and test the skin

Add an entry to `diceSkins` in [diceSkins.ts](../dnd_journal/src/features/dice/diceSkins.ts). Match `id` to your folder name. The `label` is the name shown in the Skin picker. The `color` sets the picker swatch and tints skins that use `material.type: "color"`.

```ts
{ id: "ember", label: "Ember", color: "#a84020" },
```

Run `npm run tauri dev` from `dnd_journal`. Open **Dice roller**, choose **Ember** under **Skin**, enable **3D animation**, and roll several die types. Switch to another skin and roll again to check that the CSS follows your selection.

To share the skin with another player, include the folder and the `diceSkins.ts` entry in a new app build. Keep filename spelling and case identical to the names in `theme.config.json` so the same skin can load on Linux.
