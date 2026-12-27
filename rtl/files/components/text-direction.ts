/**
 * Right-to-left text (Persian, Arabic, Hebrew, …), including lines that mix it
 * with English terms and formulas.
 *
 * Direction is decided by WORD COUNT, not by the first strong character
 * (`dir="auto"`): Persian teaching prose often opens with an English term
 * ("React یک کتابخانه است") and is still a Persian sentence.
 */
export type TextDirection = "ltr" | "rtl";

const RTL_SCRIPTS = String.raw`\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}`;
/** A letter, or a mark/joiner inside a right-to-left word. */
const RTL_LETTER = new RegExp(`(?=\\p{L})[${RTL_SCRIPTS}]`, "u");
const RTL_WORD = new RegExp(`(?=\\p{L})[${RTL_SCRIPTS}][${RTL_SCRIPTS}\\p{M}\\u200c\\u200d]*`, "gu");
const LTR_WORD = new RegExp(`(?=\\p{L})[^${RTL_SCRIPTS}\\P{L}][^${RTL_SCRIPTS}\\P{L}]*`, "gu");

/** Markdown source that is not prose: fences, inline code, math, link targets. */
const NOT_PROSE = /(`{3,}|~{3,})[\s\S]*?(?:\1|$)|`[^`\n]*`|\$\$[\s\S]*?(?:\$\$|$)|\$[^$\n]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\]\([^)\n]*\)|https?:\/\/\S+/g;

export function hasRtl(text: string): boolean {
	return RTL_LETTER.test(text);
}

/** The direction of a stretch of prose, or undefined when it doesn't settle one:
 *  no letters, or only a short left-to-right label. */
export function proseDirection(text: string): TextDirection | undefined {
	const rtl = text.match(RTL_WORD)?.length ?? 0;
	const ltr = text.match(LTR_WORD)?.length ?? 0;
	if (rtl > 0 && rtl * 2 >= ltr) return "rtl";
	return ltr >= 4 ? "ltr" : undefined;
}

/** "rtl" for a whole message/draft that reads right to left, else undefined, so
 *  left-to-right content renders exactly as it does without this module. */
export function rtlOrUndefined(source: string): "rtl" | undefined {
	if (!hasRtl(source)) return undefined;
	return proseDirection(source.replace(NOT_PROSE, " ")) === "rtl" ? "rtl" : undefined;
}

export type BidiPart = { text: string; isolate: boolean };

const DIGIT = String.raw`0-9\u06f0-\u06f9\u0660-\u0669`;
/** Everything between two right-to-left letters. */
const NON_RTL_RUN = new RegExp(`(?:(?!(?=\\p{L})[${RTL_SCRIPTS}])[^\\n\\u060c\\u061b\\u061f])+`, "gu");
const OPERATOR = /[=<>≤≥≠≈+*×÷^/\\|%±∓→←⇒⇔∈∑∫√_&#@]/u;
const LATIN = new RegExp(`(?=\\p{L})[^${RTL_SCRIPTS}\\P{L}]`, "u");
const CLOSER: Record<string, string> = { "(": ")", "[": "]", "{": "}", "«": "»", "“": "”", '"': '"', "'": "'" };

function matchingClose(text: string): number {
	const close = CLOSER[text[0]!];
	if (!close) return -1;
	if (close === text[0]) return text.indexOf(close, 1);
	let depth = 0;
	for (let i = 0; i < text.length; i++) {
		if (text[i] === text[0]) depth++;
		else if (text[i] === close && --depth === 0) return i;
	}
	return -1;
}

const count = (text: string, char: string) => text.split(char).length - 1;

/** Trim a run to the part that must keep its own left-to-right order. Sentence
 *  punctuation and brackets around it belong to the surrounding text. */
function core(run: string): [number, number] {
	let start = 0;
	let end = run.length;
	for (let changed = true; changed && start < end;) {
		changed = false;
		const text = run.slice(start, end);
		const lead = /^[\s\p{M}\u200c-\u200f.,:;!?…–—،؛؟)\]}»”]+/u.exec(text)?.[0].length ?? 0;
		if (lead) { start += lead; changed = true; continue; }
		// "- 5" is a dash before a number; "-5" is a negative number.
		if (/^[-−](?![\d\u06f0-\u06f9\u0660-\u0669.(\p{L}])/u.test(text)) { start += 1; changed = true; continue; }
		const tail = /(?:[\s\u200c-\u200f]|[.,:;?…–—«“([{]|(?<![\p{N})])!|(?<=\s)[-−])+$/u.exec(text)?.[0].length ?? 0;
		if (tail) { end -= tail; changed = true; continue; }
		if (CLOSER[text[0]!]) {
			const close = matchingClose(text);
			// "(React)" → React; an opener whose closer is past the run stays outside.
			if (close === text.length - 1) { start++; end--; changed = true; continue; }
			if (close < 0) { start++; changed = true; continue; }
		}
		const last = text.at(-1)!;
		const open = Object.keys(CLOSER).find(key => CLOSER[key] === last && key !== last);
		if (open && count(text, last) > count(text, open)) { end--; changed = true; }
		else if (!open && CLOSER[last] === last && count(text, last) % 2 === 1) { end--; changed = true; }
	}
	return [start, Math.max(start, end)];
}

/** Would the browser reorder this run inside right-to-left text? A plain word or
 *  number never moves; symbols at its edges and between numbers do. */
function needsIsolation(text: string): boolean {
	if (/^\s*$/.test(text) || /^\[![a-z]+\]$/i.test(text)) return false;
	if (LATIN.test(text)) return /[^\p{L}\p{M}\s]/u.test(text);
	if (!new RegExp(`[${DIGIT}]`, "u").test(text)) return false;
	// A bare range ("۱۰ - ۲۰") follows the sentence; an expression doesn't.
	return OPERATOR.test(text) || new RegExp(`^[-−][${DIGIT}]`, "u").test(text);
}

/** Split right-to-left text so every formula, code-like term or signed number in
 *  it ("C++", "f(x) = 2x + 1", "-5") can render as its own left-to-right unit.
 *  Joining the parts gives back the input exactly. */
export function splitBidi(text: string): BidiPart[] {
	const parts: BidiPart[] = [];
	let at = 0;
	for (const match of text.matchAll(NON_RTL_RUN)) {
		const [from, to] = core(match[0]);
		const start = match.index + from;
		const end = match.index + to;
		if (!needsIsolation(text.slice(start, end))) continue;
		if (start > at) parts.push({ text: text.slice(at, start), isolate: false });
		parts.push({ text: text.slice(start, end), isolate: true });
		at = end;
	}
	if (at < text.length || parts.length === 0) parts.push({ text: text.slice(at), isolate: false });
	return parts;
}
