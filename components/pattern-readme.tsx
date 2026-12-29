import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./pattern-workspace.module.css";

export default function PatternReadme({ markdown }: { markdown: string }) {
  return (
    <article className={`prose ${styles.readme}`}>
      <Markdown remarkPlugins={[remarkGfm]} skipHtml>
        {markdown}
      </Markdown>
    </article>
  );
}
