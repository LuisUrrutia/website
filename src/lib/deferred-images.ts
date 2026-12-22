function loadThemeImages(container: HTMLElement): void {
	if (getComputedStyle(container).display === "none") return;

	container
		.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')
		.forEach((image) => {
			if (getComputedStyle(image).display !== "none") image.loading = "eager";
		});
}

/**
 * Fetch a container's lazy images for the active theme on user intent, or once
 * the page has loaded. Theme changes then fetch the newly active variants.
 */
export function warmDeferredImages(container: HTMLElement): void {
	const pending = new AbortController();
	const warm = (): void => {
		pending.abort();
		loadThemeImages(container);
		new MutationObserver(() => loadThemeImages(container)).observe(
			document.documentElement,
			{ attributeFilter: ["data-theme"] },
		);
	};

	for (const type of ["pointerenter", "focusin"]) {
		container.addEventListener(type, warm, { signal: pending.signal });
	}

	if (document.readyState === "complete") warm();
	else window.addEventListener("load", warm, { signal: pending.signal });
}
