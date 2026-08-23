import { describe, expect, it } from "vitest";
import { unified } from "unified";
import rehypeHighlight from "rehype-highlight";

describe("Markdown syntax highlighting baseline", () => {
  it("highlights a typed code block with the retained Highlight.js pipeline", async () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "pre",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "code",
              properties: { className: ["language-typescript"] },
              children: [{ type: "text", value: "const answer: number = 42;" }],
            },
          ],
        },
      ],
    };

    const highlighted = await unified().use(rehypeHighlight, { detect: false }).run(tree as never);
    const code = (highlighted as typeof tree).children[0].children[0];

    expect(code.properties.className).toEqual(expect.arrayContaining(["hljs", "language-typescript"]));
    expect(code.children.some((node) => node.type === "element")).toBe(true);
  });
});
