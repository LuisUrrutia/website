function loadThemeImages(container: HTMLElement): void {
	container
		.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')
		.forEach((image) => {
			// The inactive theme variant stays lazy until a theme change displays it.
			if (getComputedStyle(image).display !== "none") image.loading = "eager";
		});
}

/** Fetch a container's lazy images on user intent, or once the page has loaded. */
export function warmDeferredImages(container: HTMLElement): void {
	const intent = new AbortController();
	const warm = (): void => {
		intent.abort();
		loadThemeImages(container);
	};

	for (const type of ["pointerenter", "focusin"]) {
		container.addEventListener(type, warm, { signal: intent.signal });
	}

	if (document.readyState === "complete") warm();
	else window.addEventListener("load", warm, { signal: intent.signal });
}
