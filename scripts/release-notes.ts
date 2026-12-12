import { execFileSync } from "node:child_process";
import { runGitCliff } from "git-cliff";

function git(...args: string[]) {
	return execFileSync("git", args, { encoding: "utf8" });
}

// A revert only needs a release if its target has already shipped.
const tags = git("tag", "--merged", "HEAD")
	.split("\n")
	.filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
const log = git(
	"log",
	"--topo-order",
	"-z",
	"--format=%H %B",
	"HEAD",
	...tags.map((tag) => `^refs/tags/${tag}`),
);
const commits = new Map<string, string>();
for (const [, id, message] of log.matchAll(/([a-f0-9]{40}) ([^\0]*)\0/g)) {
	commits.set(id, message);
}
const skipped = new Set<string>();

// Visit newest first so reverting a revert restores the original change.
for (const [id, message] of commits) {
	if (skipped.has(id)) continue;

	const target = message.match(
		/^(?:Revert "|Reapply "|revert[(:])[^\n]*\n\nThis reverts commit ([a-f0-9]{40})[.,]/,
	)?.[1];
	if (target && commits.has(target)) {
		skipped.add(id);
		skipped.add(target);
	}
}

await runGitCliff([
	"--no-exec",
	"--unreleased",
	...Array.from(skipped).flatMap((id) => ["--skip-commit", id]),
	...process.argv.slice(2),
]);
