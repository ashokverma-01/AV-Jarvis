// The look of the resume: a coloured column on the left, the story on the right, on one A4 page when it fits
const COLORS = {
  blue: ['1B3A5C', 'A9C8E8', '2B6CB0'],
  green: ['17452F', 'A8DCC0', '1E7A4D'],
  red: ['6B1A1E', 'F2B8BA', 'A3282D'],
  purple: ['3B1F5B', 'D2B8EE', '6B35A0'],
  orange: ['7A3100', 'FFCFA8', 'B84A00'],
  teal: ['0A4347', 'A3DCDF', '0B7278'],
  pink: ['6E143D', 'F6B9D3', 'B0205F'],
  black: ['1F1F1F', 'C9C9C9', '444444'],
};
const PAGE = { width: 11906, height: 16838 };
const SIDE = 3750;
const MAIN = PAGE.width - SIDE;
const GREY = '5A6472';
const BODY = '2B2F36';

// Skills AV names are only sorted here, never added to
const SKILL_GROUPS = [
  ['Frontend', /^(html5?|css3?|sass|scss|javascript|js|typescript|react(\.?js)?|next(\.?js)?|vue(\.?js)?|angular(\.?js)?|jquery|bootstrap|tailwind( ?css)?|redux)$/i],
  ['Backend', /^(node(\.?js)?|express(\.?js)?|nest(\.?js)?|python|django|flask|fastapi|java|spring( boot)?|php|laravel|c#|\.net|go|golang|ruby|rails|rest ?apis?|apis?|graphql)$/i],
  ['Database', /^(sql|mysql|postgres(ql)?|mongo ?db|mongo|firebase|redis|sqlite|oracle|ms ?sql|sql server)$/i],
];

const text = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
const list = (value) => (Array.isArray(value) ? value : []);
const texts = (value) => list(value).map(text).filter(Boolean);

// Voice typing often gives "node" or "mongo db"
const SPELLING = { node: 'Node.js', nodejs: 'Node.js', 'node js': 'Node.js', mongodb: 'MongoDB', 'mongo db': 'MongoDB', html: 'HTML', css: 'CSS', javascript: 'JavaScript', typescript: 'TypeScript', sql: 'SQL', mysql: 'MySQL', react: 'React', express: 'Express', python: 'Python' };
const spell = (skill) => SPELLING[skill.toLowerCase()] || skill;

function groupSkills(skills) {
  const groups = SKILL_GROUPS.map(([title, pattern]) => [title, skills.filter((skill) => pattern.test(skill))]);
  const sorted = groups.flatMap(([, found]) => found);
  if (groups.filter(([, found]) => found.length).length < 2) return [['', skills]];
  return [...groups, ['Other', skills.filter((skill) => !sorted.includes(skill))]].filter(([, found]) => found.length);
}

function buildDocument(details) {
  const {
    Document, Paragraph, TextRun, HeadingLevel, BorderStyle, TabStopType, HeightRule, LineRuleType,
    Table, TableRow, TableCell, WidthType, ShadingType, TableLayoutType,
  } = require('docx');
  const [dark, light, accent] = COLORS[text(details.color).toLowerCase()] || COLORS.blue;
  const RIGHT_EDGE = MAIN - 560 - 620;

  const para = (runs, options = {}) =>
    new Paragraph({ spacing: { after: 80 }, ...options, children: [].concat(runs).map((run) => new TextRun(run)) });

  // Left column
  const sideHeading = (value) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: light, space: 4 } },
      children: [new TextRun(value.toUpperCase())],
    });
  const sideLabel = (value) => para({ text: value, color: light, size: 18, bold: true }, { spacing: { before: 60, after: 10 }, keepNext: true });
  const sideText = (value) => para({ text: value, color: 'FFFFFF', size: 21 }, { spacing: { after: 60 } });
  const sideBlock = (title, content) => (content.length ? [sideHeading(title), ...content] : []);

  const contact = [
    ['Phone', text(details.phone)],
    ['Email', text(details.email)],
    ['Location', text(details.city)],
    ...texts(details.links).map((link, index) => [index ? '' : 'Links', link]),
  ].filter(([, value]) => value);
  const skills = [...new Set(texts(details.skills).map(spell))];
  const languages = texts(details.languages);
  const side = [
    ...sideBlock('Contact', contact.flatMap(([label, value]) => [...(label ? [sideLabel(label)] : []), sideText(value)])),
    ...sideBlock(
      'Skills',
      groupSkills(skills).flatMap(([title, found]) => [
        ...(title ? [sideLabel(title)] : []),
        // A long list is written in lines, so that it still fits on the page
        ...(skills.length > 14 ? [sideText(found.join(', '))] : found.map(sideText)),
      ])
    ),
    ...sideBlock('Languages', languages.map(sideText)),
  ];

  // Right column
  const heading = (value) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: accent, space: 3 } },
      children: [new TextRun(value.toUpperCase())],
    });
  const block = (title, content) => (content.length ? [heading(title), ...content] : []);
  const entry = (title, right) =>
    new Paragraph({
      spacing: { before: 140, after: 20 },
      keepNext: true,
      tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_EDGE }],
      children: [
        new TextRun({ text: title, bold: true, size: 24, color: BODY }),
        ...(right ? [new TextRun({ text: `\t${right}`, size: 20, color: GREY })] : []),
      ],
    });
  const under = (value) => para({ text: value, color: accent, bold: true, size: 21 }, { spacing: { after: 60 } });
  const bullet = (value) => para(value, { bullet: { level: 0 }, spacing: { after: 50 }, indent: { left: 300, hanging: 220 } });

  const main = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(text(details.name))] }),
    ...(text(details.jobTitle) ? [para({ text: text(details.jobTitle), color: accent, size: 28 }, { spacing: { after: 120 } })] : []),
    ...block('Profile', text(details.summary) ? [para(text(details.summary))] : []),
    ...block(
      'Experience',
      list(details.experience).flatMap((job) => {
        const [role, company, dates] = [job?.role, job?.company, job?.dates].map(text);
        if (!role && !company) return [];
        return [
          entry(role || company, dates),
          ...(role && company ? [under(company)] : []),
          ...texts(job.points).map(bullet),
        ];
      })
    ),
    ...block(
      'Projects',
      list(details.projects).flatMap((project) =>
        text(project?.name)
          ? [entry(text(project.name)), ...(text(project.description) ? [para(text(project.description))] : [])]
          : []
      )
    ),
    ...block(
      'Education',
      list(details.education).flatMap((study) => {
        const [degree, institute, year, result] = [study?.degree, study?.institute, study?.year, study?.result].map(text);
        if (!degree && !institute) return [];
        return [
          entry(degree || institute, year),
          ...(degree && institute ? [under(institute)] : []),
          ...(result ? [para(result)] : []),
        ];
      })
    ),
  ];

  const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const noBorders = { top: none, bottom: none, left: none, right: none };
  const cell = (width, margins, children, fill) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      margins,
      borders: noBorders,
      ...(fill ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill } } : {}),
      children: children.length ? children : [new Paragraph('')],
    });

  return new Document({
    creator: text(details.name),
    title: `${text(details.name)} - Resume`,
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 22, color: BODY }, paragraph: { spacing: { line: 264 } } },
        title: { run: { font: 'Calibri', size: 60, bold: true, color: dark }, paragraph: { spacing: { after: 20, line: 240 } } },
        heading1: { run: { font: 'Calibri', size: 24, bold: true, color: dark }, paragraph: { spacing: { before: 320, after: 120 } } },
        heading2: { run: { font: 'Calibri', size: 23, bold: true, color: 'FFFFFF' }, paragraph: { spacing: { before: 320, after: 120 } } },
      },
    },
    sections: [
      {
        properties: { page: { size: PAGE, margin: { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 } } },
        children: [
          new Table({
            width: { size: PAGE.width, type: WidthType.DXA },
            columnWidths: [SIDE, MAIN],
            layout: TableLayoutType.FIXED,
            borders: { ...noBorders, insideHorizontal: none, insideVertical: none },
            rows: [
              new TableRow({
                // Word adds the cell margins (640 + 400) to this height
                height: { value: PAGE.height - 1100, rule: HeightRule.ATLEAST },
                children: [
                  cell(SIDE, { top: 440, bottom: 400, left: 440, right: 360 }, side, dark),
                  cell(MAIN, { top: 640, bottom: 400, left: 560, right: 620 }, main),
                ],
              }),
            ],
          }),
          // Word needs a paragraph after a table; hidden, so that it cannot start an empty page
          new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, run: { size: 2, vanish: true } }),
        ],
      },
    ],
  });
}

module.exports = { COLORS, buildDocument, text, list, texts };
