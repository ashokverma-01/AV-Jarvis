const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const AuditLog = require('../models/AuditLog');
const { COLORS, buildDocument, text, list, texts } = require('./resumeDesign');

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

const hasYear = (job) => /\d{4}/.test(text(job.dates)) && text(job.dates).length <= 40;

// Empty praise that AV never said, such as "proven track record", makes a resume look fake
const PRAISE_WORDS = /\b(highly )?(motivated|dedicated|passionate|results?[- ](driven|oriented)|dynamic|hard[- ]?working|exceptional|excellent|robust|seasoned|skilful|enthusiastic)(,| and)? /gi;
const PRAISE_CLAIMS = /proven|track record|cutting[- ]edge|strong technical/i;
function removePraise(summary, toldText) {
  const told = toldText.toLowerCase();
  return text(summary)
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !PRAISE_CLAIMS.test(sentence))
    .map((sentence) => sentence.replace(PRAISE_WORDS, (word) => (told.includes(word.trim().toLowerCase()) ? word : '')))
    .map((sentence) => sentence.charAt(0).toUpperCase() + sentence.slice(1))
    .join(' ')
    .trim();
}

// Written here and not by the AI, so that AV checks exactly what goes into the file
function buildCheckList(details) {
  const row = (label, value) => (value ? [`${label}: ${value}`] : []);
  const join = (...parts) => parts.map(text).filter(Boolean).join(', ');
  const jobs = details.experience.flatMap((job) => [
    `- ${join(job.role, job.company, job.dates)}`,
    ...texts(job.points).map((point) => `   ${point}`),
  ]);
  const projects = list(details.projects)
    .filter((project) => text(project?.name))
    .map((project) => `- ${[project.name, project.description].map(text).filter(Boolean).join(': ')}`);
  return [
    'AV sir, resume me yeh sab jayega. Ek baar dhyan se dekh lijiye:',
    '',
    ...row('Name', text(details.name)),
    ...row('Job title', text(details.jobTitle)),
    ...row('Phone', text(details.phone)),
    ...row('Email', text(details.email)),
    ...row('City', text(details.city)),
    ...row('Links', texts(details.links).join(', ')),
    ...row('Profile', details.summary),
    ...(jobs.length ? ['Experience:', ...jobs] : ['Experience: kuch nahi likha']),
    ...(projects.length ? ['Projects:', ...projects] : []),
    ...list(details.education).flatMap((study) => row('Education', join(study?.degree, study?.institute, study?.year, study?.result))),
    ...row('Skills', texts(details.skills).join(', ')),
    ...row('Languages', texts(details.languages).join(', ')),
    ...row('Colour', text(details.color) || 'blue'),
    '',
    'Sab sahi hai to haan boliye, main file bana dungi. Kuch badalna ho to bataiye.',
  ].join('\n');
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

  const jobs = list(details.experience)
    .filter((job) => text(job?.role) || text(job?.company))
    .map((job) => ({
      ...job,
      dates: text(job.dates).replace(/^(\d{4})\s*-\s*\1$/, '$1'),
      points: texts(job.points).filter((point) => !/^(worked|working|served) as\b/i.test(point)), // says nothing new
    }));
  if (!jobs.length && /^Experience:$/m.test(shownText)) {
    return {
      success: false,
      message: 'No file was made: the companies are missing. Call create_resume with the name and role of each company he told you, exactly as in the list he just confirmed.',
    };
  }
  const thinJobs = jobs
    .filter((job) => !hasYear(job) || !texts(job.points).length)
    .map((job) => text(job.company) || text(job.role));
  // The AI may skip this question by itself; he can only have refused if Taniya's last reply was about that company
  const wasAsked = thinJobs.some((name) => shownText.toLowerCase().includes(name.toLowerCase()));
  if (thinJobs.length && !(details.jobsWithoutDetails === true && wasAsked)) {
    return {
      success: false,
      message:
        'No file was made: a job with only a name looks empty. For the first of these ask from when to when he worked there and two or three things he did or built there. Only if he says he does not want to tell, set jobsWithoutDetails to true.',
      thinJobs,
    };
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
  const checked = {
    ...details,
    summary:
      removePraise(details.summary, toldText) ||
      `${text(details.jobTitle) || 'Professional'}${text(details.city) ? ` based in ${text(details.city)}` : ''} with skills in ${texts(details.skills).slice(0, 8).join(', ')}.`,
    experience: jobs.map((job) => ({ ...job, dates: hasYear(job) ? job.dates : '' })),
  };
  if (findUnconfirmed(checked, shownText).length) return { success: false, confirm: buildCheckList(checked) };

  try {
    const { Packer } = require('docx');
    const content = await Packer.toBuffer(buildDocument(checked));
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
