export type TemplateId = "band" | "plain" | "compact";
export type FontId = "sans" | "serif" | "mono" | "inter" | "lato" | "opensans" | "roboto" | "merriweather" | "lora";
/** Every kind of text that can take its own font. */
export type FontRole = "name" | "occupation" | "contact" | "heading" | "itemTitle" | "subtitle" | "date" | "body";
export type HeadingLine = "full" | "title" | "side";
export type ContactKey = "email" | "phone" | "location";
export type TextAlign = "left" | "center" | "right" | "justify";

export type Link = { id: string; label: string; url: string; icon?: string };

/** One entry: a project, job, degree, award or certificate. */
export type Item = {
  id: string;
  title: string;
  subtitle: string;
  /** Optional second subtitle (e.g. project details, tech stack, or secondary affiliation) */
  subtitle2?: string;
  /** Shown at the right edge: dates, place or both. */
  date: string;
  /** Makes the title a clickable link. */
  link: string;
  bullets: string;
  /** Alignment of bullet points for this entry (overrides section setting). */
  align?: TextAlign;
  /** Override section setting: true = same line as title, false = new line under title. */
  subtitleInline?: boolean;
};

export type SkillGroup = { id: string; label: string; items: string };

/** icon: undefined picks one from the title, "none" shows no icon, otherwise an id from ICONS. */
type Base = {
  id: string;
  title: string;
  visible: boolean;
  icon?: string;
  /** The line under this section's heading: undefined follows the design setting. */
  rule?: "show" | "hide";
  /** Space between this section's heading and its content, in pt: undefined follows the design setting. */
  headingGap?: number;
  /** Alignment of text in this section: undefined follows the design setting. */
  textAlign?: TextAlign;
};

export type TextSection = Base & { type: "text"; body: string };
export type SkillsSection = Base & { type: "skills"; groups: SkillGroup[]; /** Space between skill groups, in pt. Missing means 4. */ groupGap?: number };
export type EntriesSection = Base & {
  type: "entries";
  /** true: "Title, Subtitle" on one line. false: the subtitle sits on its own line below. */
  subtitleInline: boolean;
  /** Between title and subtitle when inline. Empty means no symbol. Missing (older saves) means ",". */
  separator?: string;
  items: Item[];
};
/** Forces everything after it onto a new page. */
export type PageBreakSection = Base & { type: "pagebreak" };
export type Section = TextSection | SkillsSection | EntriesSection | PageBreakSection;
export type SectionType = Section["type"];

export type Style = {
  template: TemplateId;
  accent: string;
  /** Section heading text color (defaults to template preset). */
  sectionTitleColor?: string;
  /** Separator / rule line under section headings (defaults to accent). */
  ruleColor?: string;
  /** Entry titles and skill group labels color (defaults to dark / accent). */
  itemTitleColor?: string;
  font: FontId;
  /** Text alignment (legacy or fallback). */
  textAlign?: TextAlign;
  /** Body size in pt. */
  base: number;
  /** Space between sections in pt. */
  gap: number;
  band: boolean;
  bandColor: string;
  sectionIcons: boolean;
  /** Draws the line (or filled bar) under section headings. Sections can override it. */
  headingRule: boolean;
  /** Space between a section heading and its content, in pt. Sections can override it. */
  headingGap: number;
  /** Where the heading line runs: under the whole row, only under the title, or beside the title at mid-height. Missing means "full". */
  headingLine?: HeadingLine;
  /** Thickness of the heading line in px. Missing means the template's own (2.5 for caps headings, 1 for the rest). */
  headingLineWidth?: number;
  /** Alignment of section headings. Missing means "left". */
  headingAlign?: "left" | "center" | "right";
  /** Line height of body text and bullets, as a multiple of font size. Missing means 1.35. */
  lineHeight?: number;
  /** Space between bullet points in pt. Missing means 1. */
  bulletGap?: number;
  /** Page margins in mm. */
  margins: { top: number; right: number; bottom: number; left: number };
  /** Fonts per kind of text. Anything missing uses `font`. */
  roleFonts: Partial<Record<FontRole, FontId>>;
  /** Size in pt per kind of text. Anything missing uses its default size (a multiple of `base`). */
  roleSizes?: Partial<Record<FontRole, number>>;
  /** Color per kind of text. Anything missing uses its default. Headings and entry titles use sectionTitleColor / itemTitleColor. */
  roleColors?: Partial<Record<FontRole, string>>;
};

export type HeaderOptions = {
  occupationNewLine: boolean;
  contactOrder: ContactKey[];
  icons: boolean;
  /** Alignment of the whole header block. */
  align: "left" | "center" | "right";
};

export type Resume = {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  links: Link[];
  header: HeaderOptions;
  sections: Section[];
  style: Style;
};
