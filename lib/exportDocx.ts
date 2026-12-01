import { AlignmentType, BorderStyle, Document, ExternalHyperlink, LeaderType, PageBreak, Packer, Paragraph, ShadingType, TabStopType, TextRun } from "docx";
import type { ParagraphChild } from "docx";
import type { Resume, Section, TextAlign } from "./types";
import { FONTS, fontFor, sizeFor, variantOf } from "./fonts";
import type { FontRole } from "./types";
import { parseLineRuns, parseRich } from "./richtext";
import { TEMPLATES, bulletLines, colorFor, headerItems, headingGapOf, headingLineOf, headingLinePx, resolveColors, showHeadingRule, titleSeparator } from "./templates";

const hex = (c: string) => c.replace("#", "").toUpperCase();
const TWIPS_PER_MM = 1440 / 25.4;

const toDocxAlign = (align?: TextAlign) => {
  switch (align) {
    case "center":
      return AlignmentType.CENTER;
    case "right":
      return AlignmentType.RIGHT;
    case "justify":
      return AlignmentType.JUSTIFIED;
    case "left":
    default:
      return AlignmentType.LEFT;
  }
};

/** Word keeps one simple column for every template so applicant systems read it cleanly. */
export async function createDocxBlob(r: Resume): Promise<Blob> {
  const { style: st } = r;
  const t = TEMPLATES[st.template];
  const colors = resolveColors(st);
  const ruleColor = hex(colors.ruleColor);
  const sectionTitleColor = hex(colors.sectionTitleColor);
  const itemTitleColor = hex(colors.itemTitleColor);
  const fill = st.band ? hex(st.bandColor) : undefined;
  const shading = fill ? { type: ShadingType.CLEAR, fill, color: "auto" } : undefined;
  /** A run in the font chosen for its kind of text; bold and italics follow the role unless overridden. */
  const run = (text: string, role: FontRole, o: { bold?: boolean; italics?: boolean; underline?: boolean; underlineColor?: string; size?: number; color?: string } = {}) => {
    const variant = variantOf(role);
    return new TextRun({
      text,
      font: FONTS[fontFor(st, role)].docx,
      size: o.size ?? Math.round(sizeFor(st, role) * 2),
      bold: o.bold ?? variant === "bold",
      italics: o.italics ?? variant === "italic",
      underline: o.underline ? (o.underlineColor ? { color: o.underlineColor } : {}) : undefined,
      color: o.color ?? hex(colorFor(st, role)),
    });
  };

  const runsToDocx = (text: string, role: FontRole, baseOpts: { size?: number; color?: string } = {}): ParagraphChild[] => {
    const parsed = parseLineRuns(text);
    return parsed.map((r) => {
      if (r.text === "\n") return new TextRun({ break: 1 });
      const isBold = r.bold ?? (variantOf(role) === "bold");
      const isItalic = r.italic ?? (variantOf(role) === "italic");
      const t = run(r.text, role, {
        bold: isBold,
        italics: isItalic,
        underline: r.underline,
        size: baseOpts.size,
        color: baseOpts.color,
      });
      return r.href ? new ExternalHyperlink({ link: r.href, children: [t] }) : t;
    });
  };

  /**
   * Word has no line that stops at the title, so "title" underlines the text; "side" is a tab leader (left-aligned headings only).
   * Everything else falls back to the full-width border.
   */
  const heading = (text: string, rule: boolean, below: number) => {
    const kind = rule ? headingLineOf(st) : "none";
    const halign = st.headingAlign ?? "left";
    const shown = t.heading === "caps" || t.heading === "bar" ? text.toUpperCase() : text;
    const bar = t.heading === "bar";
    const side = kind === "side" && halign === "left" && !bar;
    const title = kind === "title" && !bar;
    const full = rule && !side && !title;
    return new Paragraph({
      alignment: toDocxAlign(halign),
      spacing: { before: Math.round(st.gap * 20), after: Math.round(below * 20) },
      keepNext: true,
      border: full && !bar ? { bottom: { style: BorderStyle.SINGLE, size: Math.max(2, Math.min(96, Math.round((headingLinePx(st) / 1.333) * 8))), color: ruleColor, space: 1 } } : undefined,
      shading: rule && bar ? { type: ShadingType.CLEAR, fill: ruleColor, color: "auto" } : undefined,
      tabStops: side ? [{ type: TabStopType.RIGHT, position: 10300, leader: LeaderType.UNDERSCORE }] : undefined,
      children: [
        run(shown, "heading", { color: sectionTitleColor, underline: title, underlineColor: ruleColor }),
        ...(side ? [new TextRun({ text: "\t" })] : []),
      ],
    });
  };

  const body: Paragraph[] = [];
  const alignment = toDocxAlign(r.header.align);

  const nameRun = run(r.name, "name");
  const occRun = (text: string) => run(text, "occupation");
  if (r.header.occupationNewLine) {
    body.push(new Paragraph({ shading, alignment, spacing: { before: 0, after: 0 }, children: [nameRun] }));
    if (r.title) body.push(new Paragraph({ shading, alignment, spacing: { before: 0, after: 0 }, children: [occRun(r.title)] }));
  } else {
    body.push(new Paragraph({ shading, alignment, spacing: { before: 0, after: 0 }, children: r.title ? [nameRun, occRun(`  ${r.title}`)] : [nameRun] }));
  }

  const contact: ParagraphChild[] = [];
  headerItems(r).forEach((it, i) => {
    if (i > 0) contact.push(run("   |   ", "contact", { color: "999999" }));
    contact.push(it.url ? new ExternalHyperlink({ link: it.url, children: [run(it.label, "contact")] }) : run(it.label, "contact"));
  });
  body.push(new Paragraph({ shading, alignment, spacing: { before: 60, after: 120 }, children: contact }));

  /** Word's "auto" line is 240 per single line (about 1.2 x font size). */
  const lineSp = () => (st.lineHeight === undefined ? undefined : { line: Math.round((st.lineHeight / 1.2) * 240) });
  const bulletSp = () => ({ ...lineSp(), before: Math.round((st.bulletGap ?? 0) * 20) });

  const section = (sec: Section) => {
    if (!sec.visible) return;
    if (sec.type === "pagebreak") {
      body.push(new Paragraph({ spacing: { before: 0, after: 0 }, children: [new PageBreak()] }));
      return;
    }
    const align = toDocxAlign(sec.textAlign ?? st.textAlign ?? "left");
    if (sec.type === "text") {
      const blocks = parseRich(sec.body);
      if (!blocks.length) return;
      body.push(heading(sec.title, showHeadingRule(st, sec), headingGapOf(st, sec)));
      for (const blk of blocks) {
        const children: ParagraphChild[] = blk.runs.map((r) => {
          if (r.text === "\n") return new TextRun({ break: 1 });
          const t = run(r.text, "body", { bold: r.bold || undefined, italics: r.italic || undefined, underline: r.underline });
          return r.href ? new ExternalHyperlink({ link: r.href, children: [t] }) : t;
        });
        body.push(new Paragraph({ alignment: align, spacing: bulletSp(), bullet: blk.bullet ? { level: 0 } : undefined, children }));
      }
      return;
    }
    if (sec.type === "skills") {
      const groups = sec.groups.filter((g) => g.items.trim());
      if (!groups.length) return;
      body.push(heading(sec.title, showHeadingRule(st, sec), headingGapOf(st, sec)));
      for (const g of groups) {
        const lbl = g.label.trim();
        const labelText = lbl ? (lbl.endsWith(":") ? `${lbl} ` : `${lbl}: `) : "";
        const cleanItems = g.items.replace(/\s*[\r\n]+\s*/g, " ").trim();
        const children: ParagraphChild[] = [];
        if (labelText) children.push(run(labelText, "itemTitle", { color: itemTitleColor }));
        const runs = parseLineRuns(cleanItems);
        for (const r of runs) {
          if (r.text === "\n") {
            children.push(new TextRun({ break: 1 }));
          } else {
            const t = run(r.text, "body", { bold: r.bold || undefined, italics: r.italic || undefined, underline: r.underline });
            children.push(r.href ? new ExternalHyperlink({ link: r.href, children: [t] }) : t);
          }
        }
        body.push(new Paragraph({ alignment: align, spacing: { ...lineSp(), after: sec.groupGap === undefined ? 60 : Math.round(sec.groupGap * 20) }, children }));
      }
      return;
    }
    if (!sec.items.length) return;
    body.push(heading(sec.title, showHeadingRule(st, sec), headingGapOf(st, sec)));
    for (const it of sec.items) {
      const itemAlign = toDocxAlign(it.align ?? sec.textAlign ?? "left");
      const isInline = it.subtitleInline !== undefined ? it.subtitleInline : sec.subtitleInline;
      const hasSub1 = !!it.subtitle;
      const hasSub2 = !!it.subtitle2;
      const hasAnySub = hasSub1 || hasSub2;
      const inline = isInline && hasAnySub;
      const sep = sec.separator;
      const titleChildren = runsToDocx(it.title, "itemTitle", { color: itemTitleColor });
      if (inline && titleSeparator(sep)) {
        titleChildren.push(run(titleSeparator(sep), "itemTitle", { color: itemTitleColor }));
      }
      const left: ParagraphChild[] = [
        ...(it.link
          ? [new ExternalHyperlink({ link: it.link, children: titleChildren })]
          : titleChildren),
      ];
      if (isInline && hasSub1) {
        left.push(run(" ", "subtitle"));
        left.push(...runsToDocx(it.subtitle, "subtitle"));
      }
      if (isInline && hasSub1 && hasSub2) left.push(run(titleSeparator(sep), "subtitle"));
      if (isInline && it.subtitle2) {
        left.push(run(" ", "subtitle"));
        left.push(...runsToDocx(it.subtitle2, "subtitle"));
      }
      if (it.date) left.push(run(`\t${it.date}`, "date"));
      body.push(
        new Paragraph({
          spacing: { before: 100 },
          keepNext: true,
          tabStops: [{ type: TabStopType.RIGHT, position: 10300 }],
          children: left,
        }),
      );
      if (!isInline && hasSub1) body.push(new Paragraph({ alignment: itemAlign, spacing: lineSp(), children: runsToDocx(it.subtitle, "subtitle") }));
      if (!isInline && it.subtitle2) body.push(new Paragraph({ alignment: itemAlign, spacing: lineSp(), children: runsToDocx(it.subtitle2, "subtitle") }));
      for (const b of bulletLines(it.bullets)) {
        const runs = parseLineRuns(b);
        const children: ParagraphChild[] = runs.map((r) => {
          if (r.text === "\n") return new TextRun({ break: 1 });
          const t = run(r.text, "body", { bold: r.bold || undefined, italics: r.italic || undefined, underline: r.underline });
          return r.href ? new ExternalHyperlink({ link: r.href, children: [t] }) : t;
        });
        body.push(new Paragraph({ alignment: itemAlign, spacing: bulletSp(), bullet: { level: 0 }, children }));
      }
    }
  };
  r.sections.forEach(section);

  const doc = new Document({
    creator: r.name,
    title: `${r.name} Resume`,
    sections: [{ properties: { page: { margin: { top: Math.round(st.margins.top * TWIPS_PER_MM), bottom: Math.round(st.margins.bottom * TWIPS_PER_MM), left: Math.round(st.margins.left * TWIPS_PER_MM), right: Math.round(st.margins.right * TWIPS_PER_MM) } } }, children: body }],
  });
  return Packer.toBlob(doc);
}
