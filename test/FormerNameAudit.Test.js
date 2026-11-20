/**
 * @description Tools/audit-former-names.js: the repository carries the
 * product's former name only where tools/former-names.json allows it, and the
 * audit finds the name planted anywhere else, in any casing, in text or in a
 * file name. This file never spells the name itself: it comes from the list.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FORMER_NAMES, REPO_ALLOW, findFormerNames } from "../tools/audit-former-names.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NAME = FORMER_NAMES[0];
const CAPITALIZED = NAME[0].toUpperCase() + NAME.slice(1);

/**
 * @description Writes a file, creating its directory.
 *
 * @param {string} path - The file path.
 * @param {string} text - The contents.
 */
function plant(path, text)
{
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
}

describe("former name audit", () =>
{
	let dir;

	beforeEach(() =>
	{
		dir = mkdtempSync(join(tmpdir(), "harold-former-names-"));
	});

	afterEach(() =>
	{
		rmSync(dir, { recursive: true,
																force: true });
	});

	it("finds the former name nowhere in the repository outside its allowed texts", () =>
	{
		const { files, findings } = findFormerNames(REPO_ROOT, { allow: REPO_ALLOW });

		expect(files).toBeGreaterThan(100);
		expect(findings).toEqual([]);
	});

	it("finds the name in a file's text in any casing, with its line", () =>
	{
		plant(join(dir, "src", "NAME.js"), `const id = "${NAME}-test";`);
		plant(join(dir, "docs", "title.md"), `# Notes\n\nAbout ${CAPITALIZED}.\n`);
		plant(join(dir, "upper.js"), `process.env.${NAME.toUpperCase()}_CHANNEL;`);

		const { findings } = findFormerNames(dir);

		expect(findings).toEqual([
			{ file: "docs/title.md",
					line: 3,
					text: `About ${CAPITALIZED}.` },
			{ file: "src/NAME.js",
					line: 1,
					text: `const id = "${NAME}-test";` },
			{ file: "upper.js",
					line: 1,
					text: `process.env.${NAME.toUpperCase()}_CHANNEL;` }
		]);
	});

	it("finds the name in a file or folder name whose text is clean", () =>
	{
		plant(join(dir, "docs", NAME, "plan.md"), "Clean text.");
		plant(join(dir, `${CAPITALIZED}.txt`), "Clean text.");

		const { findings } = findFormerNames(dir);

		expect(findings).toEqual([
			{ file: `${CAPITALIZED}.txt`,
					path: true },
			{ file: `docs/${NAME}/plan.md`,
					path: true }
		]);
	});

	it("allows an allowed text only in the files its entry names", () =>
	{
		const text = `Everything is now ${CAPITALIZED}.`;
		plant(join(dir, "FORK.md"), text);
		plant(join(dir, "README.md"), text);

		const { findings } = findFormerNames(dir, { allow: [{ files: ["FORK.md"],
																																																								text }] });

		expect(findings).toEqual([{ file: "README.md",
																														line: 1,
																														text }]);
	});

	it("allows the allowed text itself, not the rest of its line", () =>
	{
		const text = `Everything is now ${CAPITALIZED}.`;
		plant(join(dir, "FORK.md"), `${text} ${CAPITALIZED} again.`);

		const { findings } = findFormerNames(dir, { allow: [{ files: ["FORK.md"],
																																																								text }] });

		expect(findings).toEqual([{ file: "FORK.md",
																														line: 1,
																														text: `${text} ${CAPITALIZED} again.` }]);
	});

	it("reports an allowed text its file no longer has", () =>
	{
		const text = `Everything is now ${CAPITALIZED}.`;
		plant(join(dir, "FORK.md"), "Everything is now Harold.");

		const { findings } = findFormerNames(dir, { allow: [{ files: ["FORK.md", "gone.md"],
																																																								text }] });

		expect(findings).toEqual([
			{ file: "FORK.md",
					stale: text },
			{ file: "gone.md",
					stale: text }
		]);
	});

	it("allows nothing without an allow list, as the package check runs it", () =>
	{
		plant(join(dir, "FORK.md"), `Everything is now ${CAPITALIZED}.`);

		expect(findFormerNames(dir).findings).toHaveLength(1);
	});

	it("skips dependency, VCS and test output folders", () =>
	{
		for (const skipped of ["node_modules", ".git", ".test_output", "test-results", "coverage"])
		{
			plant(join(dir, skipped, "file.js"), CAPITALIZED);
		}

		expect(findFormerNames(dir)).toEqual({ files: 0,
																																									findings: [] });
	});
});
