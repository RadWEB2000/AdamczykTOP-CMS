import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import nginx from "highlight.js/lib/languages/nginx";
import apache from "highlight.js/lib/languages/apache";
import php from "highlight.js/lib/languages/php";
import python from "highlight.js/lib/languages/python";
import scss from "highlight.js/lib/languages/scss";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

const grammars = {
  bash,
  css,
  diff,
  javascript,
  json,
  markdown,
  nginx,
  apache,
  php,
  python,
  scss,
  sql,
  typescript,
  xml,
  yaml,
};
for (const [name, grammar] of Object.entries(grammars))
  hljs.registerLanguage(name, grammar);

/** Shiki name used by Astro, label, editor grammar when its name differs. */
export const codeLanguages: [string, string, string?][] = [
  ["", "Zwykły tekst"],
  ["html", "HTML", "xml"],
  ["css", "CSS"],
  ["scss", "SCSS"],
  ["js", "JavaScript", "javascript"],
  ["ts", "TypeScript", "typescript"],
  ["jsx", "JSX (React)", "javascript"],
  ["tsx", "TSX (React)", "typescript"],
  ["astro", "Astro", "xml"],
  ["json", "JSON"],
  ["php", "PHP"],
  ["python", "Python"],
  ["sql", "SQL"],
  ["bash", "Bash / terminal"],
  ["xml", "XML"],
  ["yaml", "YAML"],
  ["markdown", "Markdown"],
  ["apache", "Apache (.htaccess)"],
  ["nginx", "Nginx"],
  ["diff", "Diff"],
];
const aliases: Record<string, string> = {
  javascript: "js",
  typescript: "ts",
  py: "python",
  sh: "bash",
  shell: "bash",
  yml: "yaml",
  md: "markdown",
  text: "",
  txt: "",
  plaintext: "",
};
export function codeLanguage(params: string) {
  const name = params.trim().split(/\s+/)[0].toLowerCase();
  return aliases[name] ?? name;
}
export function codeLabel(params: string) {
  const name = codeLanguage(params);
  return codeLanguages.find(([id]) => id === name)?.[1] || name;
}

export function highlight(code: string, params: string) {
  const name = codeLanguage(params);
  const entry = codeLanguages.find(([id]) => id === name);
  const grammar = entry?.[2] || name;
  return name && hljs.getLanguage(grammar)
    ? hljs.highlight(code, { language: grammar, ignoreIllegals: true }).value
    : null;
}

export type CodeRange = { from: number; to: number; class: string };
export function codeRanges(code: string, params: string) {
  const html = highlight(code, params);
  const ranges: CodeRange[] = [];
  if (html === null) return ranges;
  const template = document.createElement("template");
  template.innerHTML = html;
  let offset = 0;
  (function walk(parent: Node) {
    for (const child of parent.childNodes) {
      const from = offset;
      if (child instanceof Text) offset += child.data.length;
      else walk(child);
      if (child instanceof Element && offset > from)
        ranges.push({ from, to: offset, class: child.className });
    }
  })(template.content);
  return ranges;
}
