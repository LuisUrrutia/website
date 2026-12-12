import { hash } from "node:crypto";
import type { PaginateFunction } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import {
	matchesLocale,
	getAlternateLocale,
	getLocalizedPath,
	getSlugWithoutLocale,
	type Locale,
} from "@/i18n";
import middleware from "@/middleware.ts?raw";

// Astro skips middleware when restoring a cached page.
const middlewareDigest = hash("sha256", middleware);

/** Number of blog posts to display per page */
export const POSTS_PER_PAGE = 10;

/** Blog post type from content collection */
export type BlogPost = CollectionEntry<"blog">;

/**
 * Get all published blog posts for a locale, sorted by date (newest first).
 */
export async function getBlogPosts(locale: Locale): Promise<BlogPost[]> {
	const posts = await getCollection("blog", ({ data }) =>
		matchesLocale(locale)(data),
	);
	return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

/**
 * Localized path of a post, e.g. "/es/blog/<slug>/".
 */
export function getBlogPostPath(post: Pick<BlogPost, "id">, locale: Locale) {
	return getLocalizedPath(`/blog/${getSlugWithoutLocale(post.id)}`, locale);
}

export async function getBlogPageStaticPaths(
	locale: Locale,
	paginate: PaginateFunction,
) {
	const [posts, alternatePosts] = await Promise.all([
		getBlogPosts(locale),
		getBlogPosts(getAlternateLocale(locale)),
	]);
	const base = getLocalizedPath("/blog", locale);
	const pages = paginate(posts, {
		pageSize: POSTS_PER_PAGE,
		format: (url) => (url === base ? base : url.replace(base, `${base}page/`)),
	});
	const pageUrls = pages.map(({ props }) => props.page.url.current);

	return pages.map(({ props: { page } }) => {
		const hasAlternate =
			page.currentPage === 1 || page.start < alternatePosts.length;
		const entries = page.data.map(({ id, data }) => [
			id,
			data.title,
			data.category,
			data.date,
		]);

		return {
			// format() changes links only. The rest parameter must match the published URL.
			params: { page: page.url.current.slice(base.length, -1) || undefined },
			props: { page, pageUrls, hasAlternate },
			cacheKey: JSON.stringify([
				middlewareDigest,
				pageUrls,
				hasAlternate,
				entries,
			]),
		};
	});
}

/**
 * Generate static paths for individual blog posts.
 * Finds published translated versions and returns them in props.
 */
export async function getBlogPostStaticPaths(locale: Locale) {
	const alternateLocale = getAlternateLocale(locale);
	const [posts, alternatePosts] = await Promise.all([
		getBlogPosts(locale),
		getBlogPosts(alternateLocale),
	]);

	return posts.map((post) => {
		const { translationSlug } = post.data;
		const translatedPost = translationSlug
			? alternatePosts.find((p) => p.data.translationSlug === translationSlug)
			: undefined;

		return {
			params: { slug: getSlugWithoutLocale(post.id) },
			props: { post, translatedPost },
			cacheKey:
				post.digest == null
					? undefined
					: JSON.stringify([middlewareDigest, post.digest, translatedPost?.id]),
		};
	});
}
