// Strummy email v2 helpers — drop-in bodies for lib/email/templates/base-template.ts

// Tokens: page #f3f2f2 · surface #fdfcfa · ink #201f1d · secondary #4f4b45 · muted #85806f

// hairline #e2dfda · row rule #eceae4 · accent #b68235 · accent-deep (text-safe) #8a5f24

// urgent #a03d31 · header colophon #1a1712 · gold-on-dark #c99a52

const SERIF = "Georgia, 'Times New Roman', Times, serif";

const MONO = "'Courier New', Courier, monospace";

const TONES = {
  "default": {
    "rule": "#b68235",
    "btn": "#8a5f24",
    "btnDark": "#c99a52"
  },
  "celebration": {
    "rule": "#b68235",
    "btn": "#8a5f24",
    "btnDark": "#c99a52"
  },
  "urgent": {
    "rule": "#a03d31",
    "btn": "#a03d31",
    "btnDark": "#d98a7e"
  }
};

function createCardSection(content) {
  return `<div class="card" style="margin: 0 0 24px 0; border: 1px solid #e2dfda; border-radius: 4px; padding: 16px 20px; background-color: transparent;">${content}</div>`;
}

function createDetailRow(label, value) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; border-bottom: 1px solid #eceae4;" class="row-rule"><tr>
<td style="padding: 11px 0; font-family: ${SERIF}; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #85806f; width: 40%; vertical-align: top;" class="text-muted">${label}</td>
<td style="padding: 11px 0; font-family: ${SERIF}; font-size: 15px; line-height: 1.45; color: #201f1d; text-align: right;" class="text-primary">${value}</td>
</tr></table>`;
}

function createStatusBadge(text, color) {
  color = color || 'default';
  const m = {
    success: { bg: '#e7efe4', text: '#3d6b40' },
    warning: { bg: '#f7ecd8', text: '#8a5f24' },
    info:    { bg: '#e4e9ef', text: '#44586e' },
    urgent:  { bg: '#f6e4e1', text: '#a03d31' },
    default: { bg: '#ecebe7', text: '#6d675e' },
  };
  const c = m[color] || m.default;
  return `<span class="badge-${color}" style="display: inline-block; padding: 4px 12px; border-radius: 3px; font-family: ${SERIF}; font-size: 11px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; background-color: ${c.bg}; color: ${c.text}; white-space: nowrap;">${text}</span>`;
}

function createDivider() {
  return `<hr class="hairline" style="border: none; border-top: 1px solid #e2dfda; margin: 28px 0;">`;
}

function createGreeting(name) {
  return `<p class="text-secondary" style="color: #4f4b45; margin: 0 0 20px 0; line-height: 1.65; font-size: 16px; font-family: ${SERIF};">Dear ${name},</p>`;
}

function createSectionHeading(heading) {
  return `<h2 class="text-primary" style="color: #201f1d; margin: 0 0 18px 0; font-size: 25px; font-weight: 400; line-height: 1.25; font-family: ${SERIF}; letter-spacing: 0.01em;">${heading}</h2>`;
}

function createSubsectionHeading(heading) {
  return `<h3 class="text-primary" style="color: #201f1d; font-size: 17px; font-weight: 600; margin: 0 0 12px 0; font-family: ${SERIF};">${heading}</h3>`;
}

function createParagraph(text) {
  return `<p class="text-secondary" style="color: #4f4b45; margin: 0 0 16px 0; line-height: 1.65; font-size: 15px; font-family: ${SERIF};">${text}</p>`;
}

function createKicker(text, tone) {
  const c = tone === 'urgent' ? '#a03d31' : '#8a5f24';
  const cls = tone === 'urgent' ? 'kicker-urgent' : 'kicker';
  return `<p class="${cls}" style="margin: 0 0 10px 0; font-family: ${SERIF}; font-size: 12px; font-weight: 600; letter-spacing: 0.22em; text-transform: uppercase; color: ${c};">${text}</p>`;
}

function createStatRow(left, right) { // {label, value}
  const cell = (s, pad) => `<td style="width: 50%; padding-${pad}: 5px; vertical-align: top;">
<div class="card" style="border: 1px solid #e2dfda; border-radius: 4px; padding: 18px 8px; text-align: center;">
<div class="text-primary" style="font-family: ${SERIF}; font-size: 34px; font-weight: 400; color: #201f1d; font-variant-numeric: tabular-nums; line-height: 1;">${s.value}</div>
<div class="text-muted" style="font-family: ${SERIF}; font-size: 10px; letter-spacing: 0.16em; color: #85806f; text-transform: uppercase; margin-top: 9px;">${s.label}</div>
</div></td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; margin-bottom: 10px;"><tr>${cell(left,'right')}${cell(right,'left')}</tr></table>`;
}

function createListBox(title, count, items, tone) { // tone: success | urgent | warning
  const tc = { success: '#3d6b40', urgent: '#a03d31', warning: '#8a5f24' }[tone] || '#6d675e';
  const lis = items.map(i => `<tr><td style="padding: 9px 0; border-top: 1px solid #eceae4;" class="row-rule">
<div class="text-primary" style="font-family: ${SERIF}; font-size: 14px; color: #201f1d;">${i.text}</div>
${i.subtext ? `<div class="text-muted" style="font-family: ${SERIF}; font-size: 12px; color: #85806f; margin-top: 2px; font-style: italic;">${i.subtext}</div>` : ''}
</td></tr>`).join('');
  return `<div class="card" style="border: 1px solid #e2dfda; border-radius: 4px; padding: 14px 20px 8px; margin-bottom: 16px;">
<p style="margin: 0 0 10px 0; font-family: ${SERIF}; font-size: 11px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: ${tc};">${title} &nbsp;&middot;&nbsp; ${count}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">${lis}</table>
</div>`;
}

function createCtaButton(text, url, tone) {
  const t = TONES[tone || 'default'];
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 32px auto 4px;"><tr>
<td class="btn" style="border: 1px solid ${t.btn}; border-radius: 4px; text-align: center;">
<a href="${url}" style="display: block; padding: 13px 38px; font-family: ${SERIF}; font-size: 13px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: ${t.btn}; text-decoration: none;" class="btn-a">${text}</a>
</td></tr></table>`;
}

function generateBaseEmailHtml(o) {
  const t = TONES[o.tone || 'default'];
  const year = 2026;
  const unsubscribeLink = baseUrl + '/dashboard/settings';
  return `<!DOCTYPE html>
<html lang="en" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${o.subject}</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style> * { font-family: Georgia, 'Times New Roman', serif !important; } </style>
<![endif]-->
<style>
@media (prefers-color-scheme: dark) {
  body, .email-bg { background-color: #100e0a !important; }
  .email-container { background-color: #17140f !important; border-color: #322d26 !important; }
  .email-footer { background-color: #14110d !important; border-color: #322d26 !important; }
  .text-primary { color: #ece8e0 !important; }
  .text-secondary { color: #c9c3b8 !important; }
  .text-muted { color: #8f887b !important; }
  .card { border-color: #322d26 !important; }
  .row-rule { border-color: #2a251f !important; }
  .hairline { border-color: #322d26 !important; }
  .kicker { color: #c99a52 !important; }
  .kicker-urgent { color: #d98a7e !important; }
  .btn { border-color: ${t.btnDark} !important; }
  .btn-a { color: ${t.btnDark} !important; }
  .badge-success { background-color: #22301f !important; color: #9dc79a !important; }
  .badge-warning { background-color: #33260f !important; color: #d9ab63 !important; }
  .badge-info { background-color: #1e2733 !important; color: #9db4cc !important; }
  .badge-urgent { background-color: #331713 !important; color: #d98a7e !important; }
  .badge-default { background-color: #26231e !important; color: #a19a8d !important; }
  .footer-link { color: #c99a52 !important; }
}
@media only screen and (max-width: 620px) {
  .email-outer { padding: 16px 8px !important; }
  .email-content { padding: 28px 20px !important; }
  .email-header { padding: 26px 20px !important; }
  .email-footer { padding: 22px 20px !important; }
}
</style>
</head>
<body class="email-bg" style="margin: 0; padding: 0; background-color: #f3f2f2; -webkit-font-smoothing: antialiased;">
${o.preheader ? `<div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">${o.preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-bg" style="background-color: #f3f2f2;"><tr>
<td align="center" class="email-outer" style="padding: 40px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="email-container" style="width: 600px; max-width: 600px; background-color: #fdfcfa; border: 1px solid #dedbd6; border-radius: 4px; border-collapse: separate; overflow: hidden;">
<!-- Tone rule -->
<tr><td style="height: 3px; line-height: 3px; font-size: 3px; background-color: ${t.rule};">&nbsp;</td></tr>
<!-- Header : colophon -->
<tr><td class="email-header" style="background-color: #1a1712; padding: 30px 24px 28px; text-align: center;">
<h1 style="color: #c99a52; margin: 0; font-size: 27px; font-weight: 400; letter-spacing: 0.04em; font-family: ${SERIF}; font-style: italic;">Strummy</h1>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin: 12px auto 0;"><tr>
<td style="width: 34px; border-top: 1px solid #4a4130; height: 1px; line-height: 1px; font-size: 1px;">&nbsp;</td>
<td style="padding: 0 10px; font-family: ${SERIF}; font-size: 10px; letter-spacing: 0.24em; text-transform: uppercase; color: #9a927f; line-height: 1;">Guitar Student Management</td>
<td style="width: 34px; border-top: 1px solid #4a4130; height: 1px; line-height: 1px; font-size: 1px;">&nbsp;</td>
</tr></table>
</td></tr>
<!-- Content -->
<tr><td class="email-content" style="padding: 36px 32px 32px;">
${o.bodyContent}
${o.ctaButton ? createCtaButton(o.ctaButton.text, o.ctaButton.url, o.tone) : ''}
</td></tr>
<!-- Footer -->
<tr><td class="email-footer" style="background-color: #f5f3f0; padding: 24px; text-align: center; border-top: 1px solid #e2dfda;">
${o.footerNote ? `<p class="text-secondary" style="margin: 0 0 14px 0; font-size: 14px; color: #4f4b45; font-family: ${SERIF}; font-style: italic;">${o.footerNote}</p>` : ''}
<p style="margin: 0 0 14px 0; font-size: 12px; font-family: ${SERIF}; letter-spacing: 0.14em; text-transform: uppercase;">
<a href="${baseUrl}/dashboard" class="footer-link" style="color: #8a5f24; text-decoration: none;">View Dashboard</a>
<span class="text-muted" style="color: #c5c0b6; letter-spacing: 0; margin: 0 10px;">&middot;</span>
<a href="${unsubscribeLink}" class="text-muted" style="color: #85806f; text-decoration: none;">Notification Settings</a>
</p>
<p class="text-muted" style="margin: 0 0 6px 0; font-size: 12px; color: #85806f; font-family: ${SERIF};">You're receiving this email because you have an account with Strummy.</p>
<p class="text-muted" style="margin: 0; font-size: 12px; color: #85806f; font-family: ${SERIF};">&copy; ${year} Strummy &middot; All rights reserved</p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}