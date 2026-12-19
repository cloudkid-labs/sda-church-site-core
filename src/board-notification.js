/** Provider-neutral English notification for a website enquiry. */
function htmlText(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function headerName(value) {
  const name = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return name.length > 60 ? `${name.slice(0, 59)}…` : name;
}

export function boardNotificationUrl(origin, path) {
  const site = new URL(origin);
  if (site.protocol !== 'https:' || site.username || site.password || !path.startsWith('/') ||
      path.startsWith('//') || path.includes('\\')) throw new TypeError('Expected a church HTTPS origin and a site-relative path');
  const url = new URL(path, site.origin);
  if (url.origin !== site.origin) throw new TypeError('Expected a same-origin URL');
  return url.href;
}

export function renderBoardNotification(site, enquiry, options = {}) {
  const login = boardNotificationUrl(site.origin, site.loginPath ?? '/login');
  const screenshots = (site.screenshots ?? []).map(({ path, label, contentId }) => ({
    label,
    url: boardNotificationUrl(site.origin, path),
    cid: contentId && options.inlineContentIds?.includes(contentId) && /^[a-z0-9._@-]+$/i.test(contentId)
      ? contentId : null,
  }));
  const header = [
    `A new enquiry arrived from the ${site.name} website.`, '',
    `Topic: ${enquiry.topic}`,
    `Name: ${enquiry.name}`,
    `Email: ${enquiry.email || '(not provided)'}`,
    `Phone: ${enquiry.phone || '(not provided)'}`, '',
    'Message as submitted:',
    enquiry.message || '(no message provided)', '',
    'Consent given: yes',
    `Received: ${enquiry.submittedAt}`,
    ...(enquiry.recordId ? [`Consent record: ${enquiry.recordId}`] : []),
  ];
  const signature = [site.name, site.email, site.address, new URL(site.origin).hostname].filter(Boolean);
  const instruct = 'with the Google account approved for Board Mail, then open your inbox.';
  const text = [
    ...header, '', `Sign in at ${login} ${instruct}`,
    ...(screenshots.length ? ['', 'Sign-in guide:', ...screenshots.map(s => `${s.label}: ${s.url}`)] : []),
    '', ...signature,
  ].join('\n');
  const guide = screenshots.map(({ url, cid, label }) => {
    const src = cid ? `cid:${cid}` : (options.showHostedImages ? url : null);
    const image = src
      ? `<br><img src="${htmlText(src)}" alt="${htmlText(label)}" width="560" style="display:block;width:100%;max-width:560px;height:auto">`
      : '';
    return `<p><a href="${htmlText(url)}">${htmlText(label)}</a>${image}</p>`;
  }).join('\n');
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;line-height:1.5">
<p>${header.map(line => htmlText(line).replace(/\r\n?|\n/g, '<br>')).join('<br>')}</p>
<p><a href="${htmlText(login)}">Sign in to Board Mail</a> ${instruct}</p>
${guide ? `<h2>Sign-in guide</h2>\n${guide}` : ''}
<p>${signature.map(htmlText).join('<br>')}</p>
</body></html>`;
  const topic = enquiry.topic.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return { subject: `New website message: ${topic} from ${headerName(enquiry.name)}`, text, html };
}
