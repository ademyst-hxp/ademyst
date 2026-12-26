import MarkdownIt from "markdown-it";

export function smoothMarkdownSlice(
	text: string,
	maxLength: number,
	suffix = "...",
): string {
	if (text.length <= maxLength) return text;

	const limit = Math.max(0, maxLength - suffix.length);
	const md = new MarkdownIt();

	let cut = limit;

	const isSafe = (position: number) => {
		const source = text.slice(0, position);
		const tokens = md.parse(source, {});

		for (const token of tokens) {
			// Ne jamais couper dans un bloc de code.
			if (token.type === "fence" || token.type === "code_block") {
				if (token.map && token.map[1] >= source.split("\n").length) {
					return false;
				}
			}

			if (token.type !== "inline" || !token.children) continue;

			let depth = 0;

			for (const child of token.children) {
				if (child.nesting === 1) depth++;
				if (child.nesting === -1) depth--;

				if (depth < 0) return false;
			}

			if (depth !== 0) return false;
		}

		// Évite également de couper au milieu d'une ligne.
		return true;
	};

	while (cut > 0 && !isSafe(cut)) {
		cut--;
	}

	const whitespace = text.lastIndexOf(" ", cut);

	if (whitespace > cut * 0.7) {
		cut = whitespace;
	}

	return text.slice(0, cut).trimEnd() + suffix;
}

export function flattenMarkdown(text: string): string {
	const md = new MarkdownIt({
		html: false,
		linkify: true,
		breaks: true,
	});

	const tokens = md.parse(text, {});
	const result: string[] = [];

	const extract = (items: typeof tokens) => {
		for (const token of items) {
			if (token.type === "inline" && token.children) {
				extract(token.children);
			} else if (token.type === "text") {
				result.push(token.content);
			} else if (
				token.type === "code_inline" ||
				token.type === "code_block" ||
				token.type === "fence"
			) {
				result.push(token.content);
			} else if (
				token.type === "softbreak" ||
				token.type === "hardbreak"
			) {
				result.push(" ");
			}
		}
	};

	extract(tokens);

	return result.join("").replace(/\s+/g, " ").trim();
}
