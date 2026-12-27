/** Right-to-left text: direction choice, isolates, and the Markdown they produce. */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { parseHTML } from "linkedom";
import { MessageResponse } from "../components/ai-elements/message.tsx";
import { PathText } from "../components/file-path-chip.tsx";
import { rtlOrUndefined, splitBidi } from "../components/text-direction.ts";

const isolates = (text: string) => splitBidi(text).filter(part => part.isolate).map(part => part.text);
function render(node: React.ReactElement) {
	return parseHTML(`<div id="r">${renderToStaticMarkup(node)}</div>`).document.getElementById("r")!;
}
const md = (source: string) => render(<MessageResponse mode="static">{source}</MessageResponse>);

describe("direction", () => {
	it("counts words instead of trusting the first letter", () => {
		assert.equal(rtlOrUndefined("React یک کتابخانه است"), "rtl");
		assert.equal(rtlOrUndefined("سلام"), "rtl");
		assert.equal(rtlOrUndefined("The Persian word سلام means hello"), undefined);
		assert.equal(rtlOrUndefined("plain English"), undefined);
		assert.equal(rtlOrUndefined("۱۲۳"), undefined);
	});
	it("ignores code and math source", () => {
		assert.equal(rtlOrUndefined("این کد:\n```js\nconst a = one + two + three + four + five;\n```"), "rtl");
		assert.equal(rtlOrUndefined("مشتق $\\frac{df}{dx} = \\lim_{h \\to 0} something long here$ است"), "rtl");
	});
});

describe("isolates", () => {
	it("keeps formulas, code-like terms and signed numbers whole", () => {
		assert.deepEqual(isolates("زبان C++ خوب است"), ["C++"]);
		assert.deepEqual(isolates("اگر f(x) = 2x + 1 باشد"), ["f(x) = 2x + 1"]);
		assert.deepEqual(isolates("حاصل 5 - 3 = 2 است"), ["5 - 3 = 2"]);
		assert.deepEqual(isolates("حاصل ۵ - ۳ = ۲ است."), ["۵ - ۳ = ۲"]);
		assert.deepEqual(isolates("عدد -5 منفی است"), ["-5"]);
		assert.deepEqual(isolates("تابع (n + 1)(n - 1) را ببین"), ["(n + 1)(n - 1)"]);
	});
	it("leaves surrounding punctuation, words, numbers and ranges to the sentence", () => {
		assert.deepEqual(isolates("کتابخانهٔ (React) معروف است."), []);
		assert.deepEqual(isolates("سال ۱۴۰۴، صفحهٔ ۱۰ - ۲۰."), []);
		assert.deepEqual(isolates("پیچیدگی (O(n log n)) است"), ["O(n log n)"]);
		assert.deepEqual(isolates("آیا x > 2؟"), ["x > 2"]);
		assert.deepEqual(isolates("[!IMPORTANT]\nمتن"), []);
	});
	it("never changes the text", () => {
		for (const text of ["", "سلام", "C++", "(", "الف (ب", "a) ب (c - ", "«x = 1» و \"y\" است!", "- 5 تا", "n! ب 5!"]) {
			assert.equal(splitBidi(text).map(part => part.text).join(""), text);
		}
	});
});

describe("Markdown", () => {
	it("leaves left-to-right output without direction markup", () => {
		assert.doesNotMatch(md("# Title\n\nSome text, f(x) = 1.\n\n- a\n- b\n\n| a | b |\n|-|-|\n| 1 | 2 |").innerHTML, /dir=|lh-rtl|lh-bidi/);
	});
	it("mirrors whole blocks and keeps English paragraphs left to right", () => {
		const root = md("# React Hooks\n\nاین یک متن فارسی دربارهٔ هوک‌ها است و کامل است.\n\nThis is one full English sentence.\n\n1. اول\n2. useState\n\n| نام | مقدار |\n|-|-|\n| الف | x = 1 |");
		assert.ok(root.querySelector(".lh-prose.lh-rtl"));
		for (const tag of ["h1", "p", "ol", "table"]) assert.equal(root.querySelector(tag)!.getAttribute("dir"), "rtl", tag);
		assert.equal(root.querySelectorAll("p")[1]!.getAttribute("dir"), "ltr");
		assert.equal(root.querySelector("[data-testid=md-table]")!.getAttribute("dir"), "rtl");
		// The item stays right-to-left (its marker), only its text is isolated.
		assert.equal(root.querySelectorAll("li")[1]!.querySelector("span[dir=ltr]")!.textContent, "useState");
	});
	it("renders math and callouts inside right-to-left text", () => {
		const root = md("اگر $x^2 = 4$ باشد، جواب -2 هم هست.\n\n> [!IMPORTANT]\n> نکتهٔ مهم C++ است");
		assert.equal(root.querySelectorAll(".katex").length, 1);
		assert.equal(root.querySelector("p span[dir=ltr]")!.textContent, "-2");
		const callout = root.querySelector("[data-testid=md-callout]")!;
		assert.equal(callout.getAttribute("dir"), "rtl");
		assert.equal(callout.textContent!.trim(), "نکتهٔ مهم C++ است");
	});
	it("isolates formulas in learner text without changing it", () => {
		const root = render(<PathText text="جواب x = 5 - 3 است" />);
		assert.equal(root.querySelector("span[dir=ltr]")!.textContent, "x = 5 - 3");
		assert.equal(root.textContent, "جواب x = 5 - 3 است");
	});
});
