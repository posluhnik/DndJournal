import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import { normalizePath } from "vite";

const require = createRequire(import.meta.url);
const virtualPrefix = "\0journal-dice-box:";

export function diceBoxGlow() {
	const entry = normalizePath(require.resolve("@3d-dice/dice-box"));
	const sources = new Map();
	// DiceBox 1.1.4 ships the on-screen renderer sources in its source maps.
	// Loading them here gives the dice and the glow layer the same Babylon scene.
	for (const name of ["world.onscreen.js", "Dice.js", "dice-box.es.js"]) {
		const map = JSON.parse(readFileSync(join(dirname(entry), `${name}.map`), "utf8"));
		for (const [index, path] of map.sources.entries()) {
			if (path.startsWith("../src/")) sources.set(path.slice(3), map.sourcesContent[index]);
		}
	}

	const themeLoader = "src/components/ThemeLoader.js";
	const materialReady = "diceMaterial.allowShaderHotSwapping = false";
	const loaderSource = sources.get(themeLoader);
	if (!loaderSource?.includes(materialReady)) {
		throw new Error("DiceBox's standard material loader changed. Check the dice glow integration.");
	}
	sources.set(themeLoader, `import { addDiceGlow } from "/src/features/dice/stainGlow.js";\n` +
		loaderSource.replace(materialReady, `
    if (matParams.glowFromDiffuse && diceMaterial.diffuseTexture) {
      await addDiceGlow(diceMaterial, \`\${options.basePath}/\${matParams.diffuseTexture}\`)
        .catch(error => console.warn("Dice glow unavailable", error));
    }
    ${materialReady}`));

	return {
		name: "journal-dice-box-glow",
		enforce: "pre",
		resolveId(id, importer) {
			const importerPath = importer?.split("?")[0];
			if (id === "./world.onscreen.js" && importerPath === entry) {
				return virtualPrefix + "src/components/world.onscreen.js";
			}
			if (!importerPath?.startsWith(virtualPrefix)) return;
			if (!id.startsWith(".")) return this.resolve(id, entry, { skipSelf: true });

			const path = posix.join(posix.dirname(importerPath.slice(virtualPrefix.length)), id);
			const source = [path, `${path}.js`, `${path}/index.js`].find(candidate => sources.has(candidate));
			if (source) return virtualPrefix + source;
		},
		load(id) {
			if (id.startsWith(virtualPrefix)) return sources.get(id.slice(virtualPrefix.length));
		},
	};
}
