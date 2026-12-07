import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";

/** @param {import('@babylonjs/core/Materials/standardMaterial').StandardMaterial} material
 *  @param {string} diffuseUrl
 */
export async function addDiceGlow(material, diffuseUrl) {
	const image = new Image();
	image.src = diffuseUrl;
	await image.decode();

	const canvas = document.createElement("canvas");
	canvas.width = image.naturalWidth;
	canvas.height = image.naturalHeight;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) throw new Error("Could not create the dice's emissive texture.");

	context.drawImage(image, 0, 0);
	const mask = context.getImageData(0, 0, canvas.width, canvas.height);
	const pixels = mask.data;
	const minimumBrightness = 60;
	for (let index = 0; index < pixels.length; index += 4) {
		const brightness = pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722;
		const strength = Math.max(0, (brightness - minimumBrightness) / (255 - minimumBrightness));
		const opacity = pixels[index + 3] / 255;
		pixels[index] = 45 * strength * opacity;
		pixels[index + 1] = 170 * strength * opacity;
		pixels[index + 2] = 220 * strength * opacity;
		pixels[index + 3] = 255;
	}
	context.putImageData(mask, 0, 0);

	const scene = material.getScene();
	const texture = new DynamicTexture(`${material.name}-emission`, canvas, scene, true);
	texture.update(true);
	material.emissiveTexture = texture;

	const glow = scene.getGlowLayerByName("dice-glow") ?? new GlowLayer("dice-glow", scene, {
		mainTextureRatio: 0.5,
		blurKernelSize: 24,
	});
	glow.intensity = 0.8;
}
