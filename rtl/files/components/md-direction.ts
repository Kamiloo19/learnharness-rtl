import type { Element, ElementContent, Root } from "hast";
import { hasRtl, proseDirection, splitBidi, type TextDirection } from "@/components/text-direction";

/**
 * Right-to-left Markdown. Each top-level block gets its own `dir`, so lists,
 * quotes and tables mirror as a whole and an English paragraph inside a Persian
 * answer still reads left to right. Formulas and code-like terms inside a
 * right-to-left block become `span[dir=ltr]` isolates.
 *
 * Runs after sanitize (the attributes survive) and before rehype-katex, so
 * inline math is still a `code` element. Left-to-right blocks are untouched.
 */
const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "table", "td", "th"]);
/** Nested block whose own text reads against its container: it keeps the
 *  container's side (markers and columns stay aligned) but its own order. */
export const PLAIN_CLASS = "lh-bidi-plain";

function prose(node: Element): string {
	let text = "";
	for (const child of node.children) {
		if (child.type === "text") text += child.value;
		else if (child.type === "element" && child.tagName !== "code" && child.tagName !== "pre") {
			text += prose(child) + (BLOCKS.has(child.tagName) || child.tagName === "br" ? " " : "");
		}
	}
	return text;
}

function isolate(children: ElementContent[]): ElementContent[] {
	return children.flatMap((child): ElementContent[] => {
		if (child.type !== "text") return [child];
		const parts = splitBidi(child.value);
		if (parts.length === 1 && !parts[0]!.isolate) return [child];
		return parts.map(part => part.isolate
			? { type: "element", tagName: "span", properties: { dir: "ltr" }, children: [{ type: "text", value: part.text }] }
			: { type: "text", value: part.text });
	});
}

function addClass(node: Element, name: string) {
	const current = node.properties.className;
	node.properties.className = [...(Array.isArray(current) ? current : current ? [String(current)] : []), name];
}

function walk(node: Root | Element, inherited: TextDirection, nested: boolean) {
	for (const child of node.children) {
		if (child.type !== "element" || child.tagName === "pre" || child.tagName === "code") continue;
		let direction = inherited;
		const block = BLOCKS.has(child.tagName);
		if (block) {
			const text = prose(child);
			const own = proseDirection(text);
			if (!nested) {
				direction = own ?? inherited;
				if (direction !== inherited || direction === "rtl") child.properties.dir = direction;
			} else if (inherited === "rtl" ? text.trim() !== "" && !hasRtl(text) : own === "rtl") {
				// A list marker is laid out inside its item's text, so isolate the
				// text rather than the item, or "3. useState" becomes "useState3.".
				if (child.tagName !== "li") addClass(child, PLAIN_CLASS);
				else if (!child.children.some(item => item.type === "element" && BLOCKS.has(item.tagName))) {
					child.children = [{ type: "element", tagName: "span", properties: { dir: inherited === "rtl" ? "ltr" : "rtl" }, children: child.children as ElementContent[] }];
				}
			}
		}
		walk(child, direction, nested || block);
		if (direction === "rtl") child.children = isolate(child.children as ElementContent[]);
	}
}

/** The rehype plugin. `base` is the direction of the whole message. */
export function rehypeTextDirection({ base = "ltr" }: { base?: TextDirection } = {}) {
	return (tree: Root) => walk(tree, base, false);
}
