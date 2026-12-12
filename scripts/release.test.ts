import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeEach, expect, test } from "vitest";

let repository: string;

function run(command: string, ...args: string[]) {
	return execFileSync(command, args, {
		cwd: repository,
		encoding: "utf8",
		env: {
			PATH: process.env.PATH,
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_CONFIG_GLOBAL: "/dev/null",
		},
		stdio: "pipe",
	}).trim();
}

function cliff(...args: string[]) {
	return run(
		"bun",
		resolve("scripts/release-notes.ts"),
		"--config",
		resolve("cliff.toml"),
		...args,
	);
}

beforeEach(() => {
	repository = mkdtempSync(join(tmpdir(), "website-release-"));
	run("git", "init", "--quiet", "--initial-branch=fixture");
	run("git", "config", "user.name", "Test");
	run("git", "config", "user.email", "test@example.com");
	writeFileSync(join(repository, "index.html"), "Initial site");
	run("git", "add", "index.html");
	run("git", "commit", "-m", "feat: initial site");
	run("git", "tag", "v2.14.5");

	return () => rmSync(repository, { recursive: true, force: true });
});

test("reverting a published commit releases a patch", () => {
	run("git", "revert", "--no-edit", "HEAD");

	expect(cliff("--bumped-version")).toBe("v2.14.6");
	expect(cliff("--bump")).toContain("### Reverts");
});

test("an unreleased feature and its revert cancel each other", () => {
	writeFileSync(join(repository, "index.html"), "New feature");
	run("git", "commit", "-am", "feat: add a section");

	run("git", "revert", "--no-edit", "HEAD");

	expect(cliff("--bumped-version")).toBe("v2.14.5");
	run("git", "commit", "--allow-empty", "-m", "fix: restore links");
	expect(cliff("--bumped-version")).toBe("v2.14.6");
	const notes = cliff("--bump");
	expect(notes).toContain("Restore links");
	expect(notes).not.toContain("section");
	expect(notes).not.toContain("Reverts");
});

test("reapplying a published revert releases a patch", () => {
	run("git", "revert", "--no-edit", "HEAD");
	run("git", "tag", "v2.14.6");

	run("git", "revert", "--no-edit", "HEAD");

	expect(cliff("--bumped-version")).toBe("v2.14.7");
	expect(cliff("--bump")).toContain("initial site");
});

test("reapplying an unreleased feature restores its minor release", () => {
	writeFileSync(join(repository, "index.html"), "New feature");
	run("git", "commit", "-am", "feat: add a section");
	run("git", "revert", "--no-edit", "HEAD");

	run("git", "revert", "--no-edit", "HEAD");

	expect(cliff("--bumped-version")).toBe("v2.15.0");
	const notes = cliff("--bump");
	expect(notes).toContain("Add a section");
	expect(notes).not.toContain("Reverts");
	expect(notes).not.toContain("Reapplied changes");
});

test.each([
	["chore(deps): update tooling", "v2.14.5"],
	["docs: clarify setup", "v2.14.5"],
	["fix(blog): restore links", "v2.14.6"],
	["perf: reduce image size", "v2.14.6"],
	["revert: undo navigation change", "v2.14.6"],
	["feat: add a section", "v2.15.0"],
	["refactor!: remove legacy URLs", "v3.0.0"],
	["chore: migrate assets\n\nBREAKING CHANGE: remove old paths", "v3.0.0"],
])("%s produces %s", (message, expected) => {
	const tag = cliff("--bumped-version", "--with-commit", message);

	expect(tag).toBe(expected);
});

test("rerunning on a published commit keeps the existing tag", () => {
	expect(cliff("--bumped-version")).toBe("v2.14.5");
});

test("release notes group public changes and omit maintenance", () => {
	const notes = cliff(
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
