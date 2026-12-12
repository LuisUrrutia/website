import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runGitCliff } from "git-cliff";
import { beforeAll, expect, test } from "vitest";

let repository: string;

beforeAll(() => {
	repository = mkdtempSync(join(tmpdir(), "website-release-"));
	function git(...args: string[]) {
		execFileSync("git", args, {
			cwd: repository,
			env: {
				PATH: process.env.PATH,
				GIT_CONFIG_NOSYSTEM: "1",
				GIT_CONFIG_GLOBAL: "/dev/null",
			},
		});
	}

	git("init", "--quiet", "--initial-branch=fixture");
	git(
		"-c",
		"user.name=Test",
		"-c",
		"user.email=test@example.com",
		"commit",
		"--quiet",
		"--allow-empty",
		"-m",
		"feat: initial site",
	);
	git("tag", "v2.14.5");

	return () => rmSync(repository, { recursive: true, force: true });
});

async function cliff(...args: string[]) {
	const { stdout } = await runGitCliff(
		["--no-exec", "--repository", repository, "--unreleased", ...args],
		{ stdio: "pipe" },
	);
	return stdout;
}

test.each([
	["chore(deps): update tooling", "v2.14.5"],
	["docs: clarify setup", "v2.14.5"],
	["fix(blog): restore links", "v2.14.6"],
	["perf: reduce image size", "v2.14.6"],
	["revert: undo navigation change", "v2.14.6"],
	["feat: add a section", "v2.15.0"],
	["refactor!: remove legacy URLs", "v3.0.0"],
	["chore: migrate assets\n\nBREAKING CHANGE: remove old paths", "v3.0.0"],
])("%s produces %s", async (message, expected) => {
	const tag = await cliff("--bumped-version", "--with-commit", message);

	expect(tag).toBe(expected);
});

test("rerunning on a published commit keeps the existing tag", async () => {
	expect(await cliff("--bumped-version")).toBe("v2.14.5");
});

test("release notes group public changes and omit maintenance", async () => {
	const notes = await cliff(
		"--tag",
		"v2.15.0",
		"--with-commit",
		"feat: add a section",
		"--with-commit",
		"fix(blog): restore links",
		"--with-commit",
		"chore: update tooling",
	);

	expect(notes).toContain("### Features");
	expect(notes).toContain("Add a section");
	expect(notes).toContain("### Bug fixes");
	expect(notes).toContain("**blog** Restore links");
	expect(notes).not.toContain("tooling");
	expect(notes).not.toContain("initial site");
});
