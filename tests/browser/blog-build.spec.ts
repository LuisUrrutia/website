import { execFileSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";

function createSite(root: string) {
	for (const path of [
		"astro.config.mjs",
		"tsconfig.json",
		"package.json",
		"src",
		"public",
	]) {
		cpSync(path, join(root, path), {
			recursive: true,
			filter: (source) => resolve(source) !== resolve("src/content/blog"),
		});
	}

	for (const [locale, count] of [
		["en", 11],
		["es", 21],
	] as const) {
		const directory = join(root, "src/content/blog", locale);
		mkdirSync(directory, { recursive: true });
		for (let n = 1; n <= count; n++) {
			writeFileSync(
				join(directory, `post-${n}.mdx`),
				`---
title: Post ${n}
description: Pagination fixture
date: 2026-01-${String(n).padStart(2, "0")}
category: Test
lang: ${locale}
---

Post ${n}
`,
			);
		}
	}
}

function build(root: string) {
	execFileSync(
		process.execPath,
		[resolve("node_modules/.bin/astro"), "build"],
		{
			cwd: root,
			stdio: "pipe",
		},
	);
}

test.use({ javaScriptEnabled: false });

test("localized pagination survives incremental builds and middleware edits", async ({
	page,
}) => {
	test.setTimeout(120_000);
	const root = mkdtempSync(".astro/blog-build-");
	const output = (path: string) => join(root, "dist", path, "index.html");
	const html = (path: string) => readFileSync(output(path), "utf8");

	try {
		createSite(root);
		build(root);

		for (const base of ["/blog/", "/es/blog/"]) {
			await page.setContent(html(base));
			const nav = page.locator("main nav");
			await expect(nav.locator("a[aria-label]")).toHaveAttribute(
				"href",
				base + "page/2/",
			);
			await expect(nav.getByText("2", { exact: true })).toHaveAttribute(
				"href",
				base + "page/2/",
			);
			await page.setContent(html(base + "page/2/"));
			await expect(nav.locator('[aria-current="page"]')).toHaveText("2");
			await expect(nav.locator("a[aria-label]").first()).toHaveAttribute(
				"href",
				base,
			);
			await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
				"href",
				"https://urrutia.me" + base + "page/2/",
			);
			expect(existsSync(output(base + "2/"))).toBe(false);
			expect(existsSync(output(base + "page/1/"))).toBe(false);
		}
		await expect(page.locator('link[hreflang="en"]')).toHaveAttribute(
			"href",
			"https://urrutia.me/blog/page/2/",
		);
		await expect(page.locator("main nav a[aria-label]").last()).toHaveAttribute(
			"href",
			"/es/blog/page/3/",
		);
		await page.setContent(html("/es/blog/page/3/"));
		await expect(page.locator('link[hreflang="en"]')).toHaveCount(0);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			"https://urrutia.me/es/blog/page/3/",
		);
		expect(existsSync(output("/blog/page/3/"))).toBe(false);

		const middleware = join(root, "src/middleware.ts");
		writeFileSync(
			middleware,
			readFileSync(middleware, "utf8").replace(
				"context.locals.t = t;",
				'context.locals.t = (key, params) => key === "blog.heading" ? "Updated blog heading" : t(key, params);',
			),
		);
		build(root);

		for (const path of ["/blog/", "/es/blog/page/3/", "/blog/post-1/"]) {
			expect(html(path), path).toContain("Updated blog heading");
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
