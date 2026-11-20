/**
 * Fails when the product's former name appears where it should not. The names
 * and the few places allowed to keep them (dated notes, and links that wait
 * for the repository renames) live in tools/former-names.json, each with its
 * reason. That file is the list itself, so it is the one file not scanned.
 * Every file's text is checked in any casing, and so is every file and
 * folder name. An allowed text that no longer appears is a finding too, so
 * the list cannot outlive what it allows.
 *
 * Usage:
 *   node tools/audit-former-names.js [dir]     # defaults to the repo root
 *
 * The allow list applies only to the repo root. Any other directory, dist/
 * above all, is held to no exceptions; tools/package.js runs it on the
 * package it builds. Exit 0 = clean. Exit 1 = findings. Exit 2 = usage error.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LIST = "tools/former-names.json";
const SKIPPED_DIRS = new Set([".git", "node_modules", ".test_output", "test-results", "coverage"]);

const config = JSON.parse(readFileSync(join(REPO_ROOT, LIST), "utf-8"));

export const FORMER_NAMES = config.names;
export const REPO_ALLOW = config.allow;

/**
 * @description Lists every file under a directory, skipping dependency, VCS
 * and test output directories.
 *
 * @param {string} dir - The directory to walk.
 * @return {string[]} - File paths.
 */
function listFiles(dir)
{
	return readdirSync(dir).flatMap(name =>
	{
		const path = join(dir, name);
		if (!statSync(path).isDirectory()) return [path];

		return SKIPPED_DIRS.has(name) ? [] : listFiles(path);
	});
}

/**
 * @description Finds the former names outside the allowed texts.
 *
 * @param {string} root - The directory to scan.
 * @param {Object} [options] - names (defaults to the list's) and allow
 * (entries of { files, text }, defaults to none).
 * @return {Object} - files (how many were scanned) and findings, each
 * { file, line, text } for a name in a file's text, { file, path: true } for
 * a name in a file or folder name, or { file, stale } for an allowed text the
 * file no longer has.
 */
export function findFormerNames(root, { names = FORMER_NAMES, allow = [] } = {})
{
	const pattern = new RegExp(names.join("|"), "giu");
	const files = listFiles(root).map(file => relative(root, file).split(sep).join("/"))
		.filter(file => file !== LIST).sort();
	const findings = [];
	for (const file of files)
	{
		if (file.search(pattern) !== -1) findings.push({ file, path: true });

		const text = readFileSync(join(root, file), "latin1");
		const allowed = [];
		for (const entry of allow.filter(item => item.files.includes(file)))
		{
			for (let at = text.indexOf(entry.text); at !== -1; at = text.indexOf(entry.text, at + 1))
			{
				allowed.push([at, at + entry.text.length]);
			}
		}
		for (const match of text.matchAll(pattern))
		{
			const start = match.index;
			const end = start + match[0].length;
			if (allowed.some(([from, to]) => from <= start && end <= to)) continue;

			const lineStart = text.lastIndexOf("\n", start) + 1;
			const lineEnd = text.indexOf("\n", start);
			findings.push({
				file,
				line: text.slice(0, start).split("\n").length,
				text: text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd).trim().slice(0, 160)
			});
		}
	}
	for (const entry of allow)
	{
		for (const file of entry.files)
		{
			const path = join(root, file);
			if (!existsSync(path) || !readFileSync(path, "latin1").includes(entry.text)) findings.push({ file, stale: entry.text });
		}
	}

	return { files: files.length, findings };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
{
	const target = process.argv[2] ?? REPO_ROOT;
	if (!existsSync(target) || !statSync(target).isDirectory())
	{
		console.error(`error: not a directory: ${target}`);
		process.exit(2);
	}
	const allow = resolve(target) === REPO_ROOT ? REPO_ALLOW : [];
	const { files, findings } = findFormerNames(target, { allow });
	for (const finding of findings)
	{
		if (finding.path) console.error(`  XX ${finding.file}: former name in the file or folder name`);
		else if (finding.stale) console.error(`  XX ${finding.file}: allowed text no longer present, remove it from ${LIST}: ${finding.stale}`);
		else console.error(`  XX ${finding.file}:${finding.line}: ${finding.text}`);
	}
	console.info(findings.length ? `FORMER NAMES FOUND: ${findings.length} in ${target}` : `FORMER NAMES CLEAN: ${files} files in ${target}`);
	process.exit(findings.length ? 1 : 0);
}
