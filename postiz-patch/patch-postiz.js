// Popto's changes to Postiz v2.26.0 (AGPL-3.0), applied to the built files when the image is built.
// Every replacement must match exactly once per file, otherwise the build stops.
//
// 1. TikTok posting screen, to follow TikTok's Content Sharing Guidelines:
//    - "Who can see this video?" has no default; comments are off by default
//    - the Music Usage Confirmation line is always shown for direct posts
//    - branded content cannot be combined with "Self only"
//    - the promotional label text follows the option that is ticked
//    - the upload notice no longer mentions a "#Postiz" caption
// 2. privacy_level is only required for direct posts, not for uploads to the TikTok inbox.
// 3. YouTube asks only for the permissions the app uses.
// 4. Video drafts for the TikTok inbox are fetched by TikTok from our server (PULL_FROM_URL).
//    With FILE_UPLOAD they stayed in PROCESSING_UPLOAD and never reached the inbox (15 December 2026).
const fs = require('fs');
const path = require('path');
const APP = process.argv[2] || '/app';

function edit(file, steps) {
  let s = fs.readFileSync(file, 'utf8');
  for (const [name, re, to] of steps) {
    const n = (s.match(new RegExp(re.source, 'g')) || []).length;
    if (n !== 1) throw new Error(`${file}: "${name}" matched ${n} times, expected 1`);
    s = s.replace(re, to);
  }
  fs.writeFileSync(file, s);
  console.log('patched', file);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

const ID = '[\\w$]+';
const MUSIC = 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en';
const BRAND = 'https://www.tiktok.com/legal/page/global/bc-policy/en';

const next = path.join(APP, 'apps/frontend/.next');
const screens = [...walk(path.join(next, 'static')), ...walk(path.join(next, 'server'))].filter((f) =>
  fs.readFileSync(f, 'utf8').includes('("privacy_level",{value:"PUBLIC_TO_EVERYONE"}')
);
if (!screens.some((f) => f.includes('/static/')) || !screens.some((f) => f.includes('/server/')))
  throw new Error('TikTok screen not found in the built frontend');

for (const file of screens) {
  const src = fs.readFileSync(file, 'utf8');
  const one = (name, re) => {
    const m = [...src.matchAll(new RegExp(re, 'g'))];
    if (m.length !== 1) throw new Error(`${file}: variable "${name}" matched ${m.length} times`);
    return m[0];
  };
  const [, brandVar, watch] = one('brand', `(${ID})=(${ID})\\("brand_content_toggle"\\)`);
  const [, jsx] = one('jsx', `\\(0,(${ID})\\.jsxs\\)\\(${ID}\\.f,\\{label:${ID}\\("label_who_can_see_this_video"`);
  const link = (href, text) =>
    `(0,${jsx}.jsx)("a",{target:"_blank",className:"text-[#B69DEC] hover:underline",href:"${href}",children:"${text}"})`;
  const consent =
    `,(0,${jsx}.jsxs)("div",{className:"my-[10px] text-[14px] text-balance",children:[` +
    `"By posting, you agree to TikTok's ",` +
    `${brandVar}?(0,${jsx}.jsxs)(${jsx}.Fragment,{children:[${link(BRAND, 'Branded Content Policy')}," and "]}):null,` +
    `${link(MUSIC, 'Music Usage Confirmation')},". After you publish, it may take a few minutes for the post to appear on your TikTok profile."]})`;

  edit(file, [
    ['no default audience', /\("privacy_level",\{value:"PUBLIC_TO_EVERYONE"\}/, '("privacy_level",{value:""}'],
    ['upload notice', /The content will default to "#Postiz" and you can edit it inside the TikTok app before publishing\./,
      'Add your caption inside the TikTok app, and publish it there within 24 hours.'],
    ['typo', /After posting you fill find a notification inside your Inbox about your post \(not content studio\)/,
      "After posting, you'll find a notification about your post in your TikTok inbox (not in TikTok Studio)"],
    ['comments off', /(label:[\w$]+\("label_comments","Allow Comments"\),variant:"hollow",disabled:[\w$]+,\.\.\.[\w$]+\("comment",\{value:)!0\}/, '$1!1}'],
    ['branded needs an audience', /(label:[\w$]+\("label_branded_content","Branded content"\),disabled:)([\w$]+)/,
      (_, a, b) => `${a}${b}||"SELF_ONLY"===${watch}("privacy_level")`],
    ['self only vs branded', /(\("label_who_can_see_this_video".{0,260}?\.map\(([\w$]+)=>\(0,[\w$]+\.jsx\)\("option",\{)(value:\2\.value)/,
      (_, a, v, c) => `${a}disabled:!!${brandVar}&&"SELF_ONLY"===${v}.value,${c}`],
    ['label text', /[\w$]+\("your_video_will_be_labeled_promotional",'Your video will be labeled "Promotional Content"\.'\)/,
      () => `${brandVar}?'Your photo/video will be labeled as "Paid partnership".':'Your photo/video will be labeled as "Promotional content".'`],
    ['old consent line', /\([\w$]+\|\|[\w$]+\)&&(\(0,[\w$]+\.jsxs\)\("div",\{className:"my-\[10px\] text-\[14px\] text-balance",children:\[[\w$]+\("by_posting_you_agree_to_tiktoks")/,
      (_, a) => `!1&&${a}`],
    ['consent line', /(\("branded_content_policy","Branded Content Policy"\)\}\):void 0\]\.filter\(([\w$]+)=>\2\)\]\}\)\]\}\))(\]\}\)\]\}\)\},comments:!1)/,
      (_, a, v, b) => a + consent + b],
    ['audience only for direct posts', /(\(0,([\w$]+)\.ValidateIf\)\([\w$]+=>[\w$]+\.title\).{0,420}?"title",void 0\),\(0,[\w$]+\._\)\(\[)(\(0,[\w$]+\.IsIn\)\(\["PUBLIC_TO_EVERYONE")/,
      (_, a, v, b) => `${a}(0,${v}.ValidateIf)(e=>"UPLOAD"!==e.content_posting_method),${b}`],
  ]);
}

for (const app of ['backend', 'orchestrator']) {
  const lib = path.join(APP, 'apps', app, 'dist/libraries/nestjs-libraries/src');
  edit(path.join(lib, 'dtos/posts/providers-settings/tiktok.dto.js'), [
    ['audience only for direct posts', /(\(0, class_validator_1\.IsIn\)\(\[\s*'PUBLIC_TO_EVERYONE')/,
      (_, a) => `(0, class_validator_1.ValidateIf)((p) => p.content_posting_method !== 'UPLOAD'),\n    ${a}`],
  ]);
  edit(path.join(lib, 'integrations/social/tiktok.provider.js'), [
    ['pull inbox drafts', /(\n\s*)(const \{ chunkSize, totalChunkCount \} = this\.tiktokChunkPlan\(videoSize \|\| 0\);)/,
      (_, nl, b) => `${nl}if (this.contentPostingMethod(firstPost) === 'UPLOAD') {` +
        `${nl}    return { source_info: { source: 'PULL_FROM_URL', video_url: firstPost.media[0].path } };` +
        `${nl}}${nl}${b}`],
  ]);
  edit(path.join(lib, 'integrations/social/youtube.provider.js'), [
    ['youtube', /\s*'https:\/\/www\.googleapis\.com\/auth\/youtube',/, ''],
    ['force-ssl', /\s*'https:\/\/www\.googleapis\.com\/auth\/youtube\.force-ssl',/, ''],
    ['partner', /\s*'https:\/\/www\.googleapis\.com\/auth\/youtubepartner',/, ''],
  ]);
}
console.log('done:', screens.length, 'screen files');
