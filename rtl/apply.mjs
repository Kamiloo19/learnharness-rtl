/**
 * Adds right-to-left text support to a LearnHarness checkout.
 *   node apply.mjs <checkout> [report file]
 *
 * Each edit is found by its own short piece of code, not by line numbers, so
 * unrelated changes in the original project don't break it. A missing REQUIRED
 * edit stops the build. A missing optional one is skipped and reported: that
 * one spot stays left-to-right and everything else works.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [, , root, report] = process.argv;
if (!root) throw new Error("Usage: node apply.mjs <checkout> [report file]");

const DIR = 'import { rtlOrUndefined } from "@/components/text-direction";';
const BIDI = 'import { BidiText } from "@/components/file-path-chip";';
const required = true;

/** imports: lines added before the first import.
 *  edits: [what it covers, text to find (exactly once), replacement, required?] */
const FILES = {
	"components/ai-elements/message.tsx": {
		imports: ['import { rehypeTextDirection } from "@/components/md-direction";', DIR],
		edits: [
			["message blocks", /^( *)rehypeGluePunctuation,\r?\n(\] as NonNullable<StreamdownProps\["rehypePlugins"\]>;)/m, (_, pad, end) => `${pad}rehypeGluePunctuation,
${pad}rehypeTextDirection,
${end}

/** The same list for a message that reads right to left as a whole. */
export const streamdownRtlRehypePlugins = [
  ...streamdownRehypePlugins.slice(0, -1),
  [rehypeTextDirection, { base: "rtl" }],
] as NonNullable<StreamdownProps["rehypePlugins"]>;`, required],
			["message direction", /(\? transformMathDelimiters\(children\)\s*: children;)/, (_, found) => `${found}
    const rtl = typeof content === "string" && rtlOrUndefined(content) === "rtl";`, required],
			["message class", /("lh-prose size-full [^"]*",)/, (_, found) => `${found}
          rtl && "lh-rtl",`, required],
			["message plugins", "rehypePlugins={streamdownRehypePlugins}", "rehypePlugins={rtl ? streamdownRtlRehypePlugins : streamdownRehypePlugins}", required],
		],
	},
	"components/file-path-chip.tsx": {
		imports: ['import { rtlOrUndefined, splitBidi } from "@/components/text-direction";'],
		edits: [
			["learner text", /export function PathText\(\{ text \}: \{ text: string \}\) \{/, found => `export function BidiText({ text }: { text: string }) {
	if (rtlOrUndefined(text) !== "rtl") return <>{text}</>;
	return <>{splitBidi(text).map((piece, i) => piece.isolate ? <span key={i} dir="ltr">{piece.text}</span> : piece.text)}</>;
}

${found}`, required],
			["formulas in learner text", ": part.text}", ": <BidiText text={part.text} />}"],
		],
	},
	"components/path-input.tsx": {
		imports: [DIR],
		edits: [["writing box", /\{\.\.\.props\}(\s*)ref=\{rootRef\}/, (_, gap) => `dir={rtlOrUndefined(value)}${gap}{...props}${gap}ref={rootRef}`, required]],
	},
	"components/chat.tsx": {
		imports: [DIR, BIDI],
		edits: [
			["your messages", /<div (className="lh-prose whitespace-pre-wrap [^"]*" data-transcript-entry-text="">\s*<PathText text=\{learnerText\} \/>)/, (_, rest) => `<div dir={rtlOrUndefined(learnerText)} ${rest}`, required],
			["session title", /(data-plugin-chrome-title)(\s*className="[^"]*"\s*>\s*)\{titleText\}/, (_, name, rest) => `${name} dir={rtlOrUndefined(titleText)}${rest}<BidiText text={titleText} />`],
			["session title editor", 'aria-label="Session title"', 'aria-label="Session title" dir={rtlOrUndefined(titleDraft)}'],
		],
	},
	"components/ai-elements/reasoning.tsx": {
		imports: [DIR, 'import { streamdownRtlRehypePlugins } from "./message";'],
		edits: [["model thinking", /<Streamdown components=\{mdComponents\} plugins=\{streamdownPlugins\} rehypePlugins=\{streamdownRehypePlugins\}/,
			() => '<Streamdown className={rtlOrUndefined(children) ? "lh-rtl" : undefined} components={mdComponents} plugins={streamdownPlugins} rehypePlugins={rtlOrUndefined(children) ? streamdownRtlRehypePlugins : streamdownRehypePlugins}']],
	},
	"components/md-blocks.tsx": {
		edits: [
			["key-idea boxes", 'data-testid="md-callout"', 'data-testid="md-callout" dir={rest.dir}'],
			["tables", 'data-testid="md-table">', 'data-testid="md-table" dir={rest.dir}>'],
		],
	},
	"components/answered-card.tsx": {
		imports: [DIR],
		edits: [
			["typed option", "<span>“<PathText text={answer.other} />”</span>", "<span dir={rtlOrUndefined(answer.other)}>“<PathText text={answer.other} />”</span>"],
			["typed answer", /<div (className="[^"]*">“<PathText text=\{answer\.text\} \/>”)/, (_, rest) => `<div dir={rtlOrUndefined(answer.text)} ${rest}`],
		],
	},
	"components/thinking-block.tsx": {
		imports: [DIR],
		edits: [
			["recorded answer", /<div (className="lh-prose [^"]*"><PathText text=\{text\} \/>)/, (_, rest) => `<div dir={rtlOrUndefined(text)} ${rest}`],
			["your thinking", /<span (className="lh-prose [^"]*"><PathText text=\{text\} \/>)/, (_, rest) => `<span dir={rtlOrUndefined(text)} ${rest}`],
		],
	},
	"components/side-thread.tsx": {
		imports: [DIR],
		edits: [["side conversation", /<p (className="[^"]*">\{message\.text\}<\/p>)/, (_, rest) => `<p dir={rtlOrUndefined(message.text)} ${rest}`]],
	},
	"components/citation-chip.tsx": {
		imports: [DIR],
		edits: [
			["quotes", /<blockquote (className="[^"]*">\{citation\.text\})/, (_, rest) => `<blockquote dir={rtlOrUndefined(citation.text)} ${rest}`],
			["quote comments", /<p (className="[^"]*">\{citation\.comment\}<\/p>)/, (_, rest) => `<p dir={rtlOrUndefined(citation.comment)} ${rest}`],
		],
	},
	"components/citation-comment-editor.tsx": {
		imports: [DIR],
		edits: [["quote comment editor", /<textarea(\s+)ref=\{areaRef\}/, (_, gap) => `<textarea${gap}dir={rtlOrUndefined(draft)}${gap}ref={areaRef}`]],
	},
	"components/ui/textarea.tsx": {
		imports: [DIR],
		edits: [["text areas", 'data-slot="textarea"', 'data-slot="textarea" dir={typeof props.value === "string" ? rtlOrUndefined(props.value) : undefined}']],
	},
	"components/sidebar.tsx": {
		imports: [DIR, BIDI],
		edits: [
			["sidebar titles", /<span (className=\{cn\("block truncate", sidebarNameFont\(compact\)\)\}>)\{chat\.title\}/, (_, rest) => `<span dir={rtlOrUndefined(chat.title)} ${rest}<BidiText text={chat.title} />`],
			["sidebar rename", 'data-testid="session-rename-input"', 'data-testid="session-rename-input" dir={rtlOrUndefined(draft)}'],
		],
	},
};

const skipped = [];
const missing = [];
const occurrences = (source, find) => typeof find === "string"
	? source.split(find).length - 1
	: [...source.matchAll(new RegExp(find.source, find.flags.replace("g", "") + "g"))].length;

for (const [name, { imports = [], edits }] of Object.entries(FILES)) {
	const file = path.join(root, name);
	let source = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
	let changed = false;
	for (const [label, find, replacement, must] of edits) {
		const found = occurrences(source, find);
		if (found !== 1) {
			(must ? missing : skipped).push(`${label} (${name}: found ${found} times)`);
			continue;
		}
		// A function, so "$" in the replacement stays literal.
		source = source.replace(find, typeof replacement === "string" ? () => replacement : replacement);
		changed = true;
	}
	if (!changed) continue;
	const first = /^import /m.exec(source);
	if (!first) throw new Error(`No imports in ${name}`);
	const lines = imports.map(line => `${line}\n`).join("");
	fs.writeFileSync(file, source.slice(0, first.index) + lines + source.slice(first.index));
}

if (missing.length) {
	console.error(`::error::The original code changed in a place the right-to-left support needs: ${missing.join("; ")}`);
	process.exit(1);
}
fs.cpSync(path.join(here, "files"), root, { recursive: true });
fs.appendFileSync(path.join(root, "app/globals.css"), `\n${fs.readFileSync(path.join(here, "rtl.css"), "utf8")}`);
for (const item of skipped) console.log(`::warning::Skipped, stays left-to-right: ${item}`);
console.log(`Right-to-left support added (${skipped.length} optional edits skipped).`);
if (report) fs.writeFileSync(report, skipped.map(item => `- ${item}\n`).join(""));
