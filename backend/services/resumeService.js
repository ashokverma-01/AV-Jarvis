const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const AuditLog = require('../models/AuditLog');

const DESKTOP_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders';

// With OneDrive the Desktop on screen is not the Desktop folder in the user's home, so Windows is asked
function getDesktopFolder() {
  const fallback = path.join(process.env.USERPROFILE || '', 'Desktop');
  return new Promise((resolve) => {
    execFile('reg.exe', ['query', DESKTOP_KEY, '/v', 'Desktop'], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
      const value = !error && stdout.match(/REG_(?:EXPAND_)?SZ\s+(.+)/)?.[1].trim();
      const folder = value && value.replace(/%([^%]+)%/g, (whole, name) => process.env[name] || whole);
      resolve(folder && fs.existsSync(folder) ? folder : fallback);
    });
  });
}

// Dark enough for white text on the band, with a light tint for the skill labels
const COLORS = {
  blue: ['1F4E79', 'DCE9F5'],
  green: ['1E6B45', 'DDF1E6'],
  red: ['9B2226', 'F8E0E0'],
  purple: ['5B2A86', 'EBE0F5'],
  orange: ['A84300', 'FCE7D8'],
  teal: ['0B6066', 'DAF0F1'],
  pink: ['A61E5C', 'FADFEA'],
  black: ['262626', 'E8E8E8'],
};

const text = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
const list = (value) => (Array.isArray(value) ? value : []);
const texts = (value) => list(value).map(text).filter(Boolean);

// The AI can make up a degree or a job. So a file is only made when the reply AV just answered showed him these facts
function findUnconfirmed(details, shownText) {
  const plain = (value) => text(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const shown = plain(shownText);
  const facts = [
    details.name,
    details.phone,
    details.email,
    ...texts(details.skills),
    ...list(details.education).flatMap((study) => [study?.degree, study?.institute, study?.year, study?.result]),
    ...list(details.experience).flatMap((job) => [job?.role, job?.company]),
    ...list(details.projects).map((project) => project?.name),
  ];
  return facts.map(text).filter((fact) => fact && !shown.includes(plain(fact)));
}

// Years, numbers, colleges and companies must come from AV's own messages, not only from Taniya's list
function findNeverTold(details, toldText) {
  const told = String(toldText).toLowerCase();
  const toldDigits = told.replace(/\D/g, '');
  const studies = list(details.education);
  const jobs = list(details.experience);
  const phone = text(details.phone).replace(/\D/g, '').slice(-10);
  const missing = phone && !toldDigits.includes(phone) ? [text(details.phone)] : [];
  [...studies.map((study) => study?.year), ...jobs.map((job) => job?.dates)].map(text).forEach((value) => {
    missing.push(...(value.match(/\d{4}/g) || []).filter((year) => !told.includes(year)));
  });
  // Names said in Hindi letters cannot be compared with the English ones
  if (!/[\u0900-\u097F]/.test(told)) {
    [...studies.map((study) => study?.institute), ...jobs.map((job) => job?.company)].map(text).forEach((name) => {
      const words = name.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || [];
      if (words.length && !words.some((word) => told.includes(word))) missing.push(name);
    });
  }
  return [...new Set(missing)];
}

function buildDocument(details) {
  const {
    Document, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, TabStopType,
    Table, TableRow, TableCell, WidthType, ShadingType,
  } = require('docx');
  const [main, tint] = COLORS[text(details.color).toLowerCase()] || COLORS.blue;
  const WIDTH = 9866;
  const line = (value, options = {}) => new Paragraph({ spacing: { after: 60 }, ...options, children: [new TextRun(value)] });
  const bullet = (value) => line(value, { bullet: { level: 0 } });
  const heading = (value) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: main, space: 2 } },
      children: [new TextRun(value)],
    });
  // Bold on the left, dates at the right edge
  const entry = (left, right) =>
    new Paragraph({
      spacing: { before: 80, after: 40 },
      keepNext: true,
      tabStops: [{ type: TabStopType.RIGHT, position: WIDTH }],
      children: [new TextRun({ text: left, bold: true }), ...(right ? [new TextRun(`\t${right}`)] : [])],
    });
  const join = (...parts) => parts.map(text).filter(Boolean).join(', ');
  const section = (title, content) => (content.length ? [heading(title), ...content] : []);

  const contact = [details.phone, details.email, details.city, ...texts(details.links)].map(text).filter(Boolean);
  const centered = { alignment: AlignmentType.CENTER, spacing: { after: 60 } };
  const white = (value, size) => new Paragraph({ ...centered, children: [new TextRun({ text: value, color: 'FFFFFF', size })] });
  const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const band = new Table({
    width: { size: WIDTH, type: WidthType.DXA },
    columnWidths: [WIDTH],
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: WIDTH, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: main },
            margins: { top: 200, bottom: 160, left: 200, right: 200 },
            children: [
              new Paragraph({ ...centered, heading: HeadingLevel.TITLE, children: [new TextRun(text(details.name))] }),
              ...(text(details.jobTitle) ? [white(text(details.jobTitle), 26)] : []),
              white(contact.join('  |  '), 20),
            ],
          }),
        ],
      }),
    ],
  });
  const skillLabels = new Paragraph({
    spacing: { after: 60, line: 340 },
    children: texts(details.skills).flatMap((skill, index) => [
      ...(index ? [new TextRun('  ')] : []),
      new TextRun({ text: `\u00A0${skill.replace(/ /g, '\u00A0')}\u00A0`, color: main, bold: true, shading: { type: ShadingType.CLEAR, color: 'auto', fill: tint } }),
    ]),
  });
  const children = [
    band,
    ...section('Summary', text(details.summary) ? [line(text(details.summary))] : []),
    ...section('Skills', texts(details.skills).length ? [skillLabels] : []),
    ...section(
      'Experience',
      list(details.experience).flatMap((job) => {
        const title = join(job?.role, job?.company);
        return title ? [entry(title, text(job.dates)), ...texts(job.points).map(bullet)] : [];
      })
    ),
    ...section(
      'Projects',
      list(details.projects).flatMap((project) =>
        text(project?.name)
          ? [entry(text(project.name)), ...(text(project.description) ? [line(text(project.description))] : [])]
          : []
      )
    ),
    ...section(
      'Education',
      list(details.education).flatMap((study) => {
        const title = join(study?.degree, study?.institute);
        return title
          ? [entry(title, text(study.year)), ...(text(study.result) ? [line(text(study.result))] : [])]
          : [];
      })
    ),
    ...section('Languages', texts(details.languages).length ? [line(texts(details.languages).join(', '))] : []),
  ];

  const headingFont = { font: 'Calibri', color: main, bold: true };
  return new Document({
    creator: text(details.name),
    title: `${text(details.name)} - Resume`,
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 22 } },
        title: { run: { ...headingFont, color: 'FFFFFF', size: 44 }, paragraph: { spacing: { after: 40 } } },
        heading1: { run: { ...headingFont, size: 26 }, paragraph: { spacing: { before: 220, after: 80 } } },
      },
    },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1020, bottom: 1020, left: 1020, right: 1020 } } },
        children,
      },
    ],
  });
}

function openInWord(file) {
  const child = spawn('explorer.exe', [file], { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
}

async function createResume(details = {}, { shownText = '', toldText = '', folder, open = true } = {}) {
  if (process.platform !== 'win32') {
    return { success: false, message: 'The resume file can only be made when Taniya runs on the Windows PC.' };
  }
  const missing = [];
  if (!text(details.name)) missing.push('full name');
  if (!text(details.phone) && !text(details.email)) missing.push('phone number or email');
  if (!texts(details.skills).length) missing.push('skills');
  if (!list(details.education).some((study) => text(study?.degree))) missing.push('education');
  if (missing.length) {
    return { success: false, message: `No file was made. Ask the user for: ${missing.join(', ')}.`, missing };
  }

  const neverTold = findNeverTold(details, toldText);
  if (neverTold.length) {
    return {
      success: false,
      message:
        'No file was made: the user never told you these, so do not use them, even if he says to write anything. A made-up resume can cost him the job. Ask him for the real details, or leave them out.',
      neverTold,
    };
  }
  const unconfirmed = findUnconfirmed(details, shownText);
  if (unconfirmed.length) {
    return {
      success: false,
      message:
        'No file was made: the user has not confirmed these yet. If he never told you one of them, do not use it, ask him for it. Otherwise list all the details, written exactly as you will pass them, and ask if they are correct.',
      unconfirmed,
    };
  }

  try {
    const { Packer } = require('docx');
    const content = await Packer.toBuffer(buildDocument(details));
    const target = folder || (await getDesktopFolder());
    const base = `${text(details.name).replace(/[<>:"/\\|?*.\x00-\x1f]/g, '').slice(0, 60).trim() || 'My'} Resume`;
    for (let copy = 1; copy <= 50; copy += 1) {
      const file = path.join(target, copy === 1 ? `${base}.docx` : `${base} (${copy}).docx`);
      try {
        fs.writeFileSync(file, content, { flag: 'wx' }); // never replaces an older resume
      } catch (error) {
        if (error.code === 'EEXIST') continue;
        throw error;
      }
      if (open) openInWord(file);
      await AuditLog.create({ action: 'create_resume', target: path.basename(file), status: 'success' }).catch(() => {});
      return { success: true, savedOn: 'Desktop', fileName: path.basename(file), opening: open };
    }
    throw new Error('Too many resumes with this name.');
  } catch (error) {
    await AuditLog.create({ action: 'create_resume', target: 'resume', status: 'error' }).catch(() => {});
    return { success: false, message: `The resume file could not be saved. ${error.message}` };
  }
}

const RESUME_COLORS = Object.keys(COLORS);

module.exports = { RESUME_COLORS, createResume, getDesktopFolder };
