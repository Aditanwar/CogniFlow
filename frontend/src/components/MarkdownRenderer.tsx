import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface MarkdownRendererProps {
  content: string;
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  if (!content) return null;

  // Split content by code blocks: ```lang ... ```
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="prose max-w-none text-gray-200">
      {parts.map((part, index) => {
        if (part.startsWith("```")) {
          // Extract language and code
          const match = part.match(/```(\w*)\n([\s\S]*?)```/);
          const lang = match ? match[1] : "code";
          const code = match ? match[2] : part.slice(3, -3);

          return <CodeBlock key={index} code={code.trim()} language={lang} />;
        } else {
          // Render inline markdown elements
          return <InlineMarkdown key={index} text={part} />;
        }
      })}
    </div>
  );
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-block my-3 rounded-lg overflow-hidden border border-[#22222a] bg-[#0c0d12]">
      <div className="flex justify-between items-center px-4 py-2 bg-[#14151f] border-b border-[#22222a] text-xs text-gray-400">
        <span className="font-mono uppercase">{language || "code"}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
        >
          {copied ? (
            <>
              <Check size={13} className="text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto font-mono text-sm leading-relaxed text-[#a9b2c3] whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function InlineMarkdown({ text }: { text: string }) {
  // Split into lines to parse paragraphs, headers, and lists
  const lines = text.split("\n");
  const parsedElements: React.ReactNode[] = [];
  let listBuffer: React.ReactNode[] = [];
  let inList = false;

  const flushList = (key: number) => {
    if (listBuffer.length > 0) {
      parsedElements.push(
        <ul key={`list-${key}`} className="list-disc ml-5 my-2 space-y-1">
          {...listBuffer}
        </ul>
      );
      listBuffer = [];
      inList = false;
    }
  };

  const parseInlineStyles = (txt: string): React.ReactNode[] => {
    // Basic bold **text** and inline code `code` parser
    const regex = /(\*\*.*?\*\*|`.*?`)/g;
    const segments = txt.split(regex);
    
    return segments.map((seg, idx) => {
      if (seg.startsWith("**") && seg.endsWith("**")) {
        return <strong key={idx} className="font-semibold text-white">{seg.slice(2, -2)}</strong>;
      }
      if (seg.startsWith("`") && seg.endsWith("`")) {
        return <code key={idx} className="inline-code">{seg.slice(1, -1)}</code>;
      }
      return seg;
    });
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    // 1. Headers
    if (trimmed.startsWith("### ")) {
      flushList(index);
      parsedElements.push(
        <h3 key={index} className="text-lg font-bold text-white mt-4 mb-2">
          {parseInlineStyles(trimmed.slice(4))}
        </h3>
      );
    } else if (trimmed.startsWith("## ")) {
      flushList(index);
      parsedElements.push(
        <h2 key={index} className="text-xl font-bold text-white mt-5 mb-2 border-b border-[#1f202e] pb-1">
          {parseInlineStyles(trimmed.slice(3))}
        </h2>
      );
    } else if (trimmed.startsWith("# ")) {
      flushList(index);
      parsedElements.push(
        <h1 key={index} className="text-2xl font-extrabold text-white mt-6 mb-3">
          {parseInlineStyles(trimmed.slice(2))}
        </h1>
      );
    }
    // 2. Unordered List Items
    else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      inList = true;
      listBuffer.push(
        <li key={`li-${index}`} className="text-gray-300">
          {parseInlineStyles(trimmed.slice(2))}
        </li>
      );
    }
    // 3. Horizontal Rule
    else if (trimmed === "---") {
      flushList(index);
      parsedElements.push(<hr key={index} className="my-4 border-[#22222a]" />);
    }
    // 4. Empty Line
    else if (trimmed === "") {
      flushList(index);
    }
    // 5. Paragraph text
    else {
      flushList(index);
      parsedElements.push(
        <p key={index} className="text-[#d1d5db] my-1.5 leading-relaxed">
          {parseInlineStyles(line)}
        </p>
      );
    }
  });

  // Flush any remaining list elements at end of lines
  flushList(lines.length);

  return <>{parsedElements}</>;
}
