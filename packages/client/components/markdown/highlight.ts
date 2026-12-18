import { all } from "lowlight";
import rehypeHighlight from "rehype-highlight";
import type { MarkdownPipeline } from "./index";

export function withHighlight(pipeline: MarkdownPipeline) {
  return pipeline().use(rehypeHighlight, { languages: all });
}
