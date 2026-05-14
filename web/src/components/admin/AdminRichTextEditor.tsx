import { useEffect, useRef, useState, type ReactNode } from "react";
import { Node } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Video,
} from "lucide-react";
import colors from "@/constants/colors";
import "./AdminRichTextEditor.css";

/** Default HTML for new product descriptions: empty 2×2 table (editable cells). */
export const DEFAULT_PRODUCT_DESCRIPTION_HTML =
  "<table><tbody><tr><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></tbody></table>";

const HIGHLIGHT_PRESETS = [
  { color: "#fef08a", title: "Highlight yellow" },
  { color: "#bbf7d0", title: "Highlight green" },
  { color: "#fecdd3", title: "Highlight pink" },
] as const;

const YouTubeEmbed = Node.create({
  name: "youtubeEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: "" },
      title: { default: "YouTube video" },
    };
  },
  parseHTML() {
    return [{ tag: 'iframe[src*="youtube.com/embed/"], iframe[src*="youtube-nocookie.com/embed/"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      { class: "rte-youtube-embed" },
      [
        "iframe",
        {
          ...HTMLAttributes,
          loading: "lazy",
          allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
          referrerpolicy: "strict-origin-when-cross-origin",
          allowfullscreen: "true",
        },
      ],
    ];
  },
});

function toYoutubeEmbedUrl(inputRaw: string): string | null {
  const input = inputRaw.trim();
  if (!input) return null;
  const iframeSrc = input.match(/<iframe[^>]*\ssrc=["']([^"']+)["'][^>]*>/i)?.[1];
  const candidate = (iframeSrc ?? input).trim();
  try {
    const u = new URL(candidate);
    if (u.hostname.includes("youtube.com") || u.hostname.includes("youtube-nocookie.com")) {
      if (u.pathname.startsWith("/embed/")) return u.toString();
      if (u.pathname === "/watch") {
        const id = u.searchParams.get("v");
        if (!id) return null;
        return `https://www.youtube.com/embed/${id}`;
      }
      if (u.pathname.startsWith("/shorts/")) {
        const id = u.pathname.split("/")[2];
        if (!id) return null;
        return `https://www.youtube.com/embed/${id}`;
      }
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace("/", "").trim();
      if (!id) return null;
      return `https://www.youtube.com/embed/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

const extensions = (placeholder?: string) => [
  StarterKit.configure({
    codeBlock: false,
    heading: { levels: [1, 2, 3] },
  }),
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({
    types: ["heading", "paragraph"],
    alignments: ["left", "center", "right", "justify"],
  }),
  Underline,
  Subscript,
  Superscript,
  Link.configure({
    openOnClick: false,
    autolink: true,
    HTMLAttributes: {
      rel: "noopener noreferrer",
      target: "_blank",
    },
  }),
  Placeholder.configure({
    placeholder: placeholder ?? "Write something…",
  }),
  Table.configure({
    resizable: false,
    HTMLAttributes: { class: "rte-table" },
  }),
  TableRow,
  TableHeader,
  TableCell,
  Image.configure({
    allowBase64: true,
    HTMLAttributes: { class: "rte-inline-image max-w-full h-auto rounded-md" },
  }),
  YouTubeEmbed,
];

type AdminRichTextEditorProps = {
  label?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeightPx?: number;
};

function ToolbarButton({
  onClick,
  active,
  title,
  disabled,
  wide,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  title: string;
  disabled?: boolean;
  /** Wider control for short text labels (e.g. table actions). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 items-center justify-center rounded-md text-sm transition disabled:opacity-40 disabled:pointer-events-none ${wide ? "min-w-[2.85rem] px-1.5 w-auto" : "w-8"}`}
      style={{
        backgroundColor: active ? colors.primaryLight : "transparent",
        color: active ? colors.primaryDark : colors.textSecondary,
        border: `1px solid ${active ? colors.primary : colors.border}`,
      }}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="w-px h-6 self-center mx-0.5 flex-shrink-0" style={{ backgroundColor: colors.border }} aria-hidden />;
}

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function getSuggestedAltText(file?: File): string {
  if (!file?.name) return "";
  return file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

function promptImageAltText(file?: File): string | null {
  return window.prompt("Image alt text (for accessibility)", getSuggestedAltText(file));
}

export function AdminRichTextEditor({ label, value, onChange, placeholder, minHeightPx = 200 }: AdminRichTextEditorProps) {
  const [, bump] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const insertImageFromFileRef = useRef<(file: File) => void>(() => {});

  const editor = useEditor({
    extensions: extensions(placeholder),
    content: value || "",
    onUpdate: ({ editor: ed }) => onChange(ed.getHTML()),
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none focus:outline-none",
      },
      handleDrop(_view, event, _slice, moved) {
        if (moved || !event.dataTransfer?.files?.length) return false;
        const file = Array.from(event.dataTransfer.files).find(f => f.type.startsWith("image/"));
        if (!file) return false;
        event.preventDefault();
        insertImageFromFileRef.current(file);
        return true;
      },
      handlePaste(_view, event) {
        const items = event.clipboardData?.items;
        if (!items?.length) return false;
        for (const item of items) {
          if (!item.type.startsWith("image/")) continue;
          const file = item.getAsFile();
          if (!file) continue;
          event.preventDefault();
          insertImageFromFileRef.current(file);
          return true;
        }
        return false;
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    insertImageFromFileRef.current = (file: File) => {
      if (!file.type.startsWith("image/")) return;
      const alt = promptImageAltText(file);
      if (alt === null) return;
      void readImageFileAsDataUrl(file).then(src => {
        if (!src) return;
        editor.chain().focus().setImage({ src, alt: alt.trim() }).run();
      });
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const rerender = () => bump(n => n + 1);
    editor.on("selectionUpdate", rerender);
    editor.on("transaction", rerender);
    return () => {
      editor.off("selectionUpdate", rerender);
      editor.off("transaction", rerender);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const cur = editor.getHTML();
    if (cur === (value || "")) return;
    editor.commands.setContent(value || "", { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    if (!fullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const setLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes("link").href as string | undefined;
    const next = window.prompt("Link URL", prev ?? "https://");
    if (next === null) return;
    if (next === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: next }).run();
  };

  const insertYoutubeEmbed = () => {
    if (!editor) return;
    const raw = window.prompt("Paste YouTube URL or iframe code");
    if (raw === null) return;
    const src = toYoutubeEmbedUrl(raw);
    if (!src) {
      window.alert("Invalid YouTube link or iframe code.");
      return;
    }
    editor.chain().focus().insertContent({ type: "youtubeEmbed", attrs: { src, title: "YouTube video" } }).run();
  };

  const editorChrome = (
    <>
      {editor ? (
        <div className="flex-shrink-0 border-b space-y-1.5 py-2" style={{ backgroundColor: colors.gray50, borderColor: colors.border }}>
          <div className="flex flex-wrap gap-1 px-2">
            <ToolbarButton title="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
              <Bold className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
              <Italic className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
              <UnderlineIcon className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
              <Strikethrough className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Heading 1" active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
              <Heading1 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
              <Heading2 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Heading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
              <Heading3 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
              <AlignLeft className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
              <AlignCenter className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
              <AlignRight className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Justify" active={editor.isActive({ textAlign: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()}>
              <AlignJustify className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
              <List className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
              <ListOrdered className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
              <Quote className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Inline code" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}>
              <Code className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Subscript" active={editor.isActive("subscript")} onClick={() => editor.chain().focus().toggleSubscript().run()}>
              <SubscriptIcon className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Superscript" active={editor.isActive("superscript")} onClick={() => editor.chain().focus().toggleSuperscript().run()}>
              <SuperscriptIcon className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <label className="inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer border" style={{ borderColor: colors.border }} title="Text color">
              <Palette className="h-4 w-4" style={{ color: colors.textSecondary }} aria-hidden />
              <input
                type="color"
                className="sr-only"
                aria-label="Text color"
                onChange={e => {
                  const v = e.target.value;
                  if (v) editor.chain().focus().setColor(v).run();
                }}
              />
            </label>
            <ToolbarButton title="Clear text color" onClick={() => editor.chain().focus().unsetColor().run()}>
              <Eraser className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            {HIGHLIGHT_PRESETS.map(({ color, title }) => (
              <ToolbarButton
                key={color}
                title={title}
                active={editor.isActive("highlight", { color })}
                onClick={() => editor.chain().focus().toggleHighlight({ color }).run()}
              >
                <Highlighter className="h-4 w-4" style={{ color }} aria-hidden />
              </ToolbarButton>
            ))}
            <ToolbarButton title="Remove highlight" onClick={() => editor.chain().focus().unsetHighlight().run()}>
              <Highlighter className="h-4 w-4 opacity-40" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Horizontal rule" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
              <Minus className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Link" active={editor.isActive("link")} onClick={setLink}>
              <Link2 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Insert image from file" onClick={() => imageInputRef.current?.click()}>
              <ImageIcon className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-hidden
              tabIndex={-1}
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) insertImageFromFileRef.current(file);
              }}
            />
          </div>
          <div className="flex flex-wrap gap-1 px-2">
            <ToolbarButton
              title="Insert 2×2 table"
              onClick={() => {
                if (editor.can().insertTable({ rows: 2, cols: 2, withHeaderRow: false })) {
                  editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: false }).run();
                }
              }}
            >
              <Table2 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Embed YouTube" onClick={insertYoutubeEmbed}>
              <Video className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton wide title="Add row after" onClick={() => editor.chain().focus().addRowAfter().run()} disabled={!editor.can().addRowAfter()}>
              <span className="text-[10px] font-semibold">+row</span>
            </ToolbarButton>
            <ToolbarButton wide title="Delete row" onClick={() => editor.chain().focus().deleteRow().run()} disabled={!editor.can().deleteRow()}>
              <span className="text-[10px] font-semibold">−row</span>
            </ToolbarButton>
            <ToolbarButton wide title="Add column after" onClick={() => editor.chain().focus().addColumnAfter().run()} disabled={!editor.can().addColumnAfter()}>
              <span className="text-[10px] font-semibold">+col</span>
            </ToolbarButton>
            <ToolbarButton wide title="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()} disabled={!editor.can().deleteColumn()}>
              <span className="text-[10px] font-semibold">−col</span>
            </ToolbarButton>
            <ToolbarButton wide title="Merge cells" onClick={() => editor.chain().focus().mergeCells().run()} disabled={!editor.can().mergeCells()}>
              <span className="text-[10px] font-semibold">merge</span>
            </ToolbarButton>
            <ToolbarButton wide title="Split cell" onClick={() => editor.chain().focus().splitCell().run()} disabled={!editor.can().splitCell()}>
              <span className="text-[10px] font-semibold">split</span>
            </ToolbarButton>
            <ToolbarButton wide title="Toggle header row" onClick={() => editor.chain().focus().toggleHeaderRow().run()} disabled={!editor.can().toggleHeaderRow()}>
              <span className="text-[10px] font-semibold">hdr</span>
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Delete table" onClick={() => editor.chain().focus().deleteTable().run()} disabled={!editor.can().deleteTable()}>
              <Trash2 className="h-4 w-4 text-red-600" aria-hidden />
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton title="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
              <Undo2 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
              <Redo2 className="h-4 w-4" aria-hidden />
            </ToolbarButton>
            <ToolbarButton title={fullscreen ? "Exit full screen" : "Full screen"} active={fullscreen} onClick={() => setFullscreen(f => !f)}>
              {fullscreen ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
            </ToolbarButton>
          </div>
        </div>
      ) : null}
      <div
        className={
          fullscreen
            ? "flex-1 min-h-0 overflow-y-auto px-0 py-0 text-sm admin-rich-text-editor-scroll"
            : "px-0 py-0 text-sm"
        }
        style={{ color: colors.textPrimary }}
      >
        <EditorContent editor={editor} className="px-0 py-0 text-sm h-full" style={{ color: colors.textPrimary }} />
      </div>
    </>
  );

  const editorBox = (
    <div
      className={`admin-rich-text-editor rounded-lg overflow-hidden ${fullscreen ? "flex flex-col flex-1 min-h-0 h-full" : ""}`}
      style={{
        border: `1px solid ${colors.border}`,
        backgroundColor: colors.white,
        ["--rte-min-height" as string]: fullscreen ? "calc(100dvh - 11rem)" : `${minHeightPx}px`,
      }}
    >
      {editorChrome}
    </div>
  );

  return (
    <div
      className={`block text-sm space-y-1 ${fullscreen ? "fixed inset-0 z-[400] flex flex-col gap-2 p-3 sm:p-4" : ""}`}
      style={fullscreen ? { backgroundColor: colors.white } : undefined}
    >
      {label ? (
        <span className={fullscreen ? "flex-shrink-0 font-medium" : undefined} style={{ color: colors.textSecondary }}>
          {label}
        </span>
      ) : null}
      {editorBox}
    </div>
  );
}
