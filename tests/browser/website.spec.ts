import { expect, test } from "@playwright/test";

import { companies } from "@/data/companies";

test("first Spanish visit resolves the translated article", async ({
	browser,
	baseURL,
}) => {
	const context = await browser.newContext({ locale: "es-ES" });
	// Keep canonical production URLs on the local build under test.
	await context.route("https://urrutia.me/**", async (route) => {
		const target = new URL(route.request().url());
		await route.fulfill({
			response: await route.fetch({
				url: `${baseURL}${target.pathname}${target.search}`,
			}),
		});
	});
	const page = await context.newPage();
	await page.goto(
		`${baseURL}/blog/git-worktree-interruption-proof-workflow/?source=test`,
	);
	await expect(page).toHaveURL(
		/\/es\/blog\/git-worktree-workflow-a-prueba-de-interrupciones\/\?source=test$/,
	);
	await expect(page.locator("html")).toHaveAttribute("lang", "es");
	await expect(page.locator("h1")).not.toContainText("404");
	await context.close();
});

test("system theme survives denied storage", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "dark" });
	await page.addInitScript(() => {
		Object.defineProperty(Storage.prototype, "getItem", {
			value() {
				throw new DOMException("Storage blocked", "SecurityError");
			},
		});
	});
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
	await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "auto");
	expect(errors).toEqual([]);
});

test("first Spanish visit preserves an explicit article section", async ({
	page,
}) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "language", { get: () => "es-ES" });
	});
	await page.goto(
		"/blog/git-worktree-interruption-proof-workflow/#why-worktrees-are-suddenly-everywhere",
	);
	await expect(page).toHaveURL(
		/\/blog\/git-worktree-interruption-proof-workflow\/#why-worktrees-are-suddenly-everywhere$/,
	);
	await expect(page.locator("html")).toHaveAttribute("lang", "en");
	await expect(
		page.locator("#why-worktrees-are-suddenly-everywhere"),
	).toBeInViewport();
});

test("hero reserves its intended image height", async ({ page }) => {
	await page.goto("/");
	const photo = page.locator("#hero picture img");
	await expect(photo).toHaveCSS("height", "252px");
	const sourceHeight = await photo.evaluate(async (image: HTMLImageElement) => {
		await image.decode();
		return image.naturalHeight;
	});
	expect(sourceHeight).toBeGreaterThanOrEqual(252);
});

test("mobile hero photo is capped at 2x density", async ({ page }) => {
	await page.goto("/");
	const candidates = await page
		.locator('#hero picture source[media="(max-width: 1023px)"]')
		.evaluateAll((sources: HTMLSourceElement[]) =>
			sources.map((source) => source.srcset.match(/\d+w/g)),
		);
	expect(candidates).toEqual([
		["600w", "1200w"],
		["600w", "1200w"],
	]);
});

test("company links expose visible keyboard focus", async ({ page }) => {
	await page.goto("/");
	const company = page.getByRole("link", {
		name: "Rappi (opens in new tab)",
		exact: true,
	});
	await company.focus();
	await expect(company).toBeFocused();
	await expect(company).toBeInViewport();
	await expect(company.locator("xpath=ancestor::ul")).toHaveCSS(
		"clip-path",
		"none",
	);
});

test("company animation pauses while hovered", async ({ page }) => {
	await page.goto("/");
	const track = page.locator(".marquee-track");
	await expect(track).toHaveCSS("animation-play-state", "running");
	await page.locator(".marquee-container").hover();
	await expect(track).toHaveCSS("animation-play-state", "paused");
	await page.mouse.move(0, 0);
	await expect(track).toHaveCSS("animation-play-state", "running");
});

test("company animation stays paused until the toggle resumes it", async ({
	page,
}) => {
	await page.goto("/");
	const pause = page.getByRole("button", { name: "Pause company animation" });
	const track = page.locator(".marquee-track");
	const box = await page.locator(".marquee-container").boundingBox();
	if (!box) throw new Error("The company marquee has no layout box");

	await pause.click();
	await expect(pause).toHaveAttribute("aria-pressed", "true");
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, {
		steps: 5,
	});
	await page.mouse.up();
	await page.mouse.move(0, 0);

	await expect(track).not.toHaveClass(/is-dragging/);
	await expect(track).toHaveCSS("animation-play-state", "paused");

	await pause.click();
	await expect(pause).toHaveAttribute("aria-pressed", "false");
	await expect(track).toHaveCSS("animation-play-state", "running");
});

test("reduced motion exposes every company without animation", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator(".marquee-track")).toBeHidden();
	await expect(page.locator(".company-list")).toHaveCSS("clip-path", "none");
	await expect(page.locator(".company-list a")).toHaveCount(6);
	await expect(page.locator(".marquee-pause")).toBeHidden();
});

test("Spanish routes render without overflow", async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem("has-visited", "true"));
	for (const path of [
		"/es/",
		"/es/blog/",
		"/es/blog/git-worktree-workflow-a-prueba-de-interrupciones/",
	]) {
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		await expect(page.locator("html")).toHaveAttribute("lang", "es");
		await expect(page.locator("#main-content")).toBeVisible();
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= window.innerWidth,
			),
		).toBe(true);
	}
});

for (const [locale, prefix] of [
	["en", ""],
	["es", "/es"],
]) {
	test(`the ${locale} feed and blog link to each other`, async ({
		page,
		request,
	}) => {
		const blog = `${prefix}/blog/`;
		const feed = `${prefix}/rss.xml`;
		await page.addInitScript(() => localStorage.setItem("has-visited", "true"));

		await page.goto(blog);
		const response = await request.get(feed);

		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			`https://urrutia.me${blog}`,
		);
		await expect(
			page.locator('link[type="application/rss+xml"]').first(),
		).toHaveAttribute("href", feed);
		expect(response.ok()).toBe(true);
		const channel = await page.evaluate(
			(xml) => {
				const doc = new DOMParser().parseFromString(xml, "application/xml");
				return {
					language: doc.querySelector("channel > language")?.textContent,
					link: doc.querySelector("channel > link")?.textContent,
					self: doc
						.querySelector('channel > [rel="self"]')
						?.getAttribute("href"),
				};
			},
			await response.text(),
		);
		expect(channel).toEqual({
			language: locale,
			link: `https://urrutia.me${blog}`,
			self: `https://urrutia.me${feed}`,
		});
	});
}

test("article links and screenshots work on the built page", async ({
	page,
}) => {
	await page.goto("/blog/git-worktree-interruption-proof-workflow/");
	const link = page.getByRole("link", {
		name: "Worktrunk (opens in new tab)",
		exact: true,
	});
	await expect(link).toHaveCSS("text-decoration-line", "underline");
	await expect(link).toHaveAttribute("target", "_blank");
	await expect(link).toHaveAttribute("rel", "noopener noreferrer");
	await expect(link).toHaveAttribute(
		"referrerpolicy",
		"strict-origin-when-cross-origin",
	);
	const screenshot = page.getByAltText(
		"Split terminal showing two branches open simultaneously in separate directories",
	);
	await screenshot.scrollIntoViewIfNeeded();
	await expect(screenshot).toHaveAttribute("srcset", /640w/);
	await expect(screenshot).toHaveAttribute("sizes", /100vw/);
	const disclosure = page.locator("details").first();
	await disclosure.locator("summary").click();
	await expect(disclosure).toHaveAttribute("open", "");
});

for (const colorScheme of ["light", "dark"] as const) {
	test(`home downloads only ${colorScheme} logos and warms hidden tech icons`, async ({
		page,
	}) => {
		const requested = new Set<string>();
		page.on("request", (request) =>
			requested.add(new URL(request.url()).pathname),
		);
		// Tech icons are named after their own color, company logos after the theme.
		const inactiveTechIcons = [
			`/tech/aws-${colorScheme}.svg`,
			`/tech/astro-${colorScheme}.svg`,
		];
		const activeLogos = companies
			.map(({ logo, logoDark }) => (colorScheme === "light" ? logo : logoDark))
			.sort();
		const requestedLogos = (): string[] =>
			[...requested].filter((path) => path.startsWith("/companies/")).sort();
		await page.emulateMedia({ colorScheme });

		await page.goto("/");

		await expect.poll(() => requested.has("/tech/figma.svg")).toBe(true);
		await expect.poll(requestedLogos).toEqual(activeLogos);
		await expect(page.locator(".stack-item").last()).toBeHidden();
		await page.waitForLoadState("networkidle");
		expect(requestedLogos()).toEqual(activeLogos);
		expect(inactiveTechIcons.filter((path) => requested.has(path))).toEqual([]);
		expect([...requested].filter((path) => path.endsWith(".js"))).toEqual([]);
	});
}

test("changing the theme warms the newly active hidden tech icons", async ({
	page,
}) => {
	await page.emulateMedia({ colorScheme: "light" });
	await page.goto("/");
	const darkIcon = page.waitForRequest("**/tech/aws-light.svg");

	await page.emulateMedia({ colorScheme: "dark" });

	await darkIcon;
	await expect(page.locator(".stack-item").last()).toBeHidden();
});

test("reduced motion skips the hidden company logos", async ({ page }) => {
	const requested: string[] = [];
	page.on("request", (request) => requested.push(request.url()));
	await page.emulateMedia({ reducedMotion: "reduce" });

	await page.goto("/");
	await expect
		.poll(() => requested.some((url) => url.endsWith("/tech/figma.svg")))
		.toBe(true);
	await page.waitForLoadState("networkidle");

	expect(requested.filter((url) => url.includes("/companies/"))).toEqual([]);
});

for (const intent of ["pointer", "keyboard"] as const) {
	test(`${intent} intent warms hidden tech icons before page load`, async ({
		page,
	}) => {
		let releaseHero = (): void => undefined;
		const heroHeld = new Promise<void>((resolve) => {
			releaseHero = resolve;
		});
		await page.route("**/_astro/me-*", async (route) => {
			await heroHeld;
			await route.continue();
		});
		const requested: string[] = [];
		page.on("request", (request) => requested.push(request.url()));
		const hasHiddenIcon = (): boolean =>
			requested.some((url) => url.endsWith("/tech/figma.svg"));
		await page.goto("/", { waitUntil: "domcontentloaded" });
		const heading = page.locator("#stack-heading");
		await heading.scrollIntoViewIfNeeded();
		expect(hasHiddenIcon()).toBe(false);

		if (intent === "pointer") await heading.hover();
		else await page.locator(".stack-filter").first().focus();

		await expect.poll(hasHiddenIcon).toBe(true);
		expect(await page.evaluate(() => document.readyState)).toBe("interactive");
		releaseHero();
	});
}
