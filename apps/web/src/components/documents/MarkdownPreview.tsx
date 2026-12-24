import { ReactNode } from 'react';

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|!?\[[^\]]*\]\([^)]*\))/g).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={key} className="font-semibold text-[#F5F5FA]">{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={key} className="rounded bg-[#10131B] px-1 py-0.5 font-mono text-[#D7CEFF]">{part.slice(1, -1)}</code>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={key}>{part.slice(1, -1)}</em>;
    if (part.startsWith('![')) {
      const alt = part.slice(2, part.indexOf(']'));
      return <span key={key} className="text-[#9299AB]">[Image{alt ? `: ${alt}` : ' from original file'}]</span>;
    }
    if (part.startsWith('[')) return <span key={key} className="text-[#B8A8FF]">{part.slice(1, part.indexOf(']'))}</span>;
    return <span key={key}>{part}</span>;
  });
}

export function MarkdownPreview({ content, truncated = false }: { content: string; truncated?: boolean }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let codeLines: string[] = [];
  let inCode = false;
  let listItems: string[] = [];
  let listKind: 'ordered' | 'unordered' | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(<p key={`p-${blocks.length}`} className="my-3 leading-7 text-[#D5D8E2]">{renderInline(paragraph.join(' '), `p-${blocks.length}`)}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!listKind || !listItems.length) return;
    const List = listKind === 'ordered' ? 'ol' : 'ul';
    blocks.push(<List key={`list-${blocks.length}`} className={`my-3 space-y-1 pl-6 text-[#D5D8E2] ${listKind === 'ordered' ? 'list-decimal' : 'list-disc'}`}>{listItems.map((item, index) => <li key={index} className="pl-1 leading-6">{renderInline(item, `li-${blocks.length}-${index}`)}</li>)}</List>);
    listItems = [];
    listKind = null;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (line.trimStart().startsWith('```')) {
      flushParagraph();
      flushList();
      if (inCode) {
        blocks.push(<pre key={`code-${blocks.length}`} className="my-3 overflow-x-auto rounded-lg border border-[#2B3142] bg-[#10131B] p-3 font-mono text-xs leading-5 text-[#D5D8E2]"><code>{codeLines.join('\n')}</code></pre>);
        codeLines = [];
      }
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    if (heading) {
      flushParagraph(); flushList();
      const level = heading[1].length;
      const Heading = `h${Math.min(level, 4)}` as 'h1' | 'h2' | 'h3' | 'h4';
      blocks.push(<Heading key={`h-${blocks.length}`} className={`mt-5 mb-2 font-semibold text-[#F5F5FA] ${level === 1 ? 'text-xl' : level === 2 ? 'text-lg' : 'text-base'}`}>{renderInline(heading[2], `h-${blocks.length}`)}</Heading>);
      continue;
    }
    if (/^\s*<!--\s*image\s*-->\s*$/i.test(line)) {
      flushParagraph(); flushList();
      blocks.push(<div key={`image-${blocks.length}`} className="my-3 rounded-lg border border-dashed border-[#3B4359] bg-[#10131B] px-3 py-4 text-xs text-[#9299AB]">Image from the original file</div>);
      continue;
    }
    const tableSeparator = lines[lineIndex + 1]?.match(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/);
    if (line.includes('|') && tableSeparator) {
      flushParagraph(); flushList();
      const readCells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
      const headers = readCells(line);
      lineIndex += 2;
      const rows: string[][] = [];
      while (lineIndex < lines.length && lines[lineIndex].includes('|') && lines[lineIndex].trim()) {
        rows.push(readCells(lines[lineIndex]));
        lineIndex += 1;
      }
      lineIndex -= 1;
      blocks.push(<div key={`table-${blocks.length}`} className="my-3 overflow-x-auto"><table className="w-full border-collapse text-left text-xs"><thead><tr>{headers.map((cell, index) => <th key={index} className="border border-[#343B4D] bg-[#1B2030] px-2 py-1.5 font-semibold text-[#F5F5FA]">{renderInline(cell, `th-${blocks.length}-${index}`)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headers.map((_, cellIndex) => <td key={cellIndex} className="border border-[#343B4D] px-2 py-1.5 text-[#D5D8E2]">{renderInline(row[cellIndex] ?? '', `td-${blocks.length}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (unordered || ordered) {
      flushParagraph();
      const kind = unordered ? 'unordered' : 'ordered';
      if (listKind && listKind !== kind) flushList();
      listKind = kind;
      listItems.push((unordered ?? ordered)![1]);
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      flushParagraph(); flushList();
      blocks.push(<hr key={`hr-${blocks.length}`} className="my-4 border-[#343B4D]" />);
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  if (inCode && codeLines.length) blocks.push(<pre key={`code-${blocks.length}`} className="my-3 overflow-x-auto rounded-lg border border-[#2B3142] bg-[#10131B] p-3 font-mono text-xs leading-5 text-[#D5D8E2]"><code>{codeLines.join('\n')}</code></pre>);

  return <div className="overflow-hidden rounded-xl border border-[#2B3142] bg-[#141824]"><div className="max-h-[32rem] overflow-y-auto px-5 py-3 text-sm">{blocks}</div>{truncated && <p className="border-t border-[#2B3142] px-4 py-2 text-[11px] text-[#9299AB]">Showing the first part of this document.</p>}</div>;
}
