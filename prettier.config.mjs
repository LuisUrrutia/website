import * as prettierPluginOxc from "@prettier/plugin-oxc";

/**
 * @see https://prettier.io/docs/configuration
 * @type {import("prettier").Config}
 */
const config = {
	astroCompressHTML: "html",
	tailwindStylesheet: "./src/styles/global.css",
	plugins: [
		prettierPluginOxc,
		"prettier-plugin-astro",
		"prettier-plugin-packagejson",
		"prettier-plugin-tailwindcss",
	],
	overrides: [
		{
			files: "*.astro",
			options: {
				parser: "astro",
			},
		},
	],
};

export default config;
