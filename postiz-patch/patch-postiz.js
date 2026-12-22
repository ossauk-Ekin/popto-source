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
// 5. The TikTok posting screen asks TikTok for the creator's current settings each time it opens (22 December 2026),
//    as the Content Sharing Guidelines require before an audit:
//    - shows the creator's nickname; stops direct posts when TikTok says the creator can't post now
//    - only the audiences TikTok allows for that creator; switched-off interactions are greyed out
//    - no Duet / Stitch for photos; video length checked against the creator's limit
//    - "Disclose Video Content" needs at least one choice before the post can be saved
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

// Runs inside the TikTok settings component (R = React, I = channel, V = post content, W = watch, S = setValue).
const creatorHook = `((R,I,V,W,S)=>{
let legacy=I?.identifier==="tiktok",id=I?.id,[info,setInfo]=R.useState(null),[dur,setDur]=R.useState(null),[again,setAgain]=R.useState(0);
R.useEffect(()=>{if(!legacy||!id)return;let on=!0;setInfo(null);
fetch("/api/integrations/function",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"maxVideoLength",id})}).then(r=>r.json()).then(d=>{on&&setInfo(d&&d.privacyOptions?d:{failed:!0,cantPost:d&&d.cantPost})}).catch(()=>{on&&setInfo({failed:!0})});
return()=>{on=!1}},[id,legacy,again]);
let path=V?.[0]?.image?.[0]?.path||"",video=path.indexOf("mp4")>-1;
R.useEffect(()=>{setDur(null);if(!video)return;let v=document.createElement("video");v.preload="metadata";v.onloadedmetadata=()=>setDur(v.duration);v.src=path;return()=>{v.onloadedmetadata=null;v.removeAttribute("src")}},[path,video]);
let direct=W("content_posting_method")!=="UPLOAD",max=info?.maxDurationSeconds,loading=legacy&&!info,msg="";
if(legacy&&direct&&info){
if(info.cantPost==="spam_risk_too_many_posts")msg="This TikTok account has reached its posting limit for now. Please try again later.";
else if(info.cantPost)msg="TikTok says this account can't post right now. Please try again later.";
else if(info.failed)msg="We couldn't load this account's TikTok settings, so direct posting is paused. Try again, or reconnect the channel.";
else if(video&&dur&&max&&dur>max)msg="This video is "+Math.ceil(dur)+" seconds long. TikTok allows this account at most "+max+" seconds.";}
let ok=legacy&&info?.privacyOptions||null,level=W("privacy_level"),off={comment:!!info?.commentDisabled,duet:!!info?.duetDisabled,stitch:!!info?.stitchDisabled},offTip="Turned off in this account's TikTok settings.";
R.useEffect(()=>{if(legacy&&direct&&info&&level&&(msg||!ok||ok.indexOf(level)<0))S("privacy_level","",{shouldValidate:!0,shouldDirty:!0})},[legacy,direct,info,level,msg]);
let photo=!!path&&!video,c=W("comment"),d=W("duet"),s=W("stitch");
R.useEffect(()=>{off.comment&&c&&S("comment",!1);(off.duet||photo)&&d&&S("duet",!1);(off.stitch||photo)&&s&&S("stitch",!1)},[off.comment,off.duet,off.stitch,photo,c,d,s]);
let need=direct&&W("disclose")&&!W("brand_organic_toggle")&&!W("brand_content_toggle"),tip="You need to indicate if your content promotes yourself, a third party, or both.";
let why=msg||(need?tip:"");
R.useEffect(()=>{if(!why)return;let B=[...document.querySelectorAll("button")].filter(e=>e.classList.contains("btnSub")||e.querySelector(".post-now")),mine=B.filter(e=>!e.disabled);B.forEach(e=>{e.title=why});mine.forEach(e=>{e.disabled=!0});return()=>{B.forEach(e=>{e.title===why&&e.removeAttribute("title")});mine.forEach(e=>{e.disabled=!1})}});
return{legacy,loading,info,ok,off,offTip,msg,need,tip,photo,wait:legacy&&direct&&(loading||!!msg),retry:()=>setAgain(n=>n+1)}})`;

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

  const [, watchVar, regVar] = one('settings', `\\{watch:(${ID}),register:(${ID})\\}=\\(0,${ID}\\.${ID}\\)\\(\\),\\{value:${ID},integration:${ID}\\}=\\(0,${ID}\\.${ID}\\)\\(\\),${ID}=\\(0,${ID}\\.${ID}\\)\\(\\),${ID}=${ID}\\?\\.identifier==="tiktok-business"`);
  const [, reactVar] = one('react', `\\?\\.identifier==="tiktok-business",${ID}=\\(0,(${ID})\\.useMemo\\)`);
  const [, vif] = one('ValidateIf', `\\(0,(${ID})\\.ValidateIf\\)\\(${ID}=>${ID}\\.title\\)`);
  const [, isin] = one('IsIn', `\\(0,(${ID})\\.IsIn\\)\\(\\["PUBLIC_TO_EVERYONE"`);
  if (watchVar !== watch) throw new Error(`${file}: two watch names`);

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

    // 5. creator info
    ['creator hook', /(\{watch:[\w$]+,register:[\w$]+)(\}=)(\(0,[\w$]+\.[\w$]+\)\(\)),(\{value:([\w$]+),integration:([\w$]+)\}=\(0,[\w$]+\.[\w$]+\)\(\)),(?=[\w$]+=\(0,[\w$]+\.[\w$]+\)\(\),[\w$]+=\6\?\.identifier==="tiktok-business")/,
      (_, a, b, c, d, val, int) => `${a},setValue:popSet${b}${c},${d},popTT=${creatorHook}(${reactVar},${int},${val},${watchVar},popSet),`],
    ['creator name', /(return\(0,[\w$]+\.jsxs\)\("div",\{className:"flex flex-col",children:\[)([\w$]+&&\(0,[\w$]+\.jsxs\)\("div",\{className:"bg-tableBorder p-\[10px\] mb-\[18px\] rounded-\[10px\] flex gap-\[10px\] items-start text-\[13px\] text-balance")/,
      (_, a, b) => `${a}popTT.legacy&&(0,${jsx}.jsxs)("div",{className:"flex flex-col gap-[8px] mb-[18px] text-[14px]",children:[` +
        `popTT.loading?(0,${jsx}.jsx)("div",{children:"Loading your TikTok account settings..."}):popTT.info?.nickname?(0,${jsx}.jsxs)("div",{className:"flex items-center gap-[10px]",children:[` +
        `popTT.info.avatar&&(0,${jsx}.jsx)("img",{src:popTT.info.avatar,alt:"",width:32,height:32,style:{borderRadius:"50%"}}),` +
        `(0,${jsx}.jsxs)("div",{children:["Posting to TikTok as ",(0,${jsx}.jsx)("strong",{children:popTT.info.nickname}),popTT.info.username?" (@"+popTT.info.username+")":""]})]}):null,` +
        `popTT.msg&&(0,${jsx}.jsxs)("div",{role:"alert",className:"text-red-600",children:[popTT.msg," ",popTT.info?.failed&&(0,${jsx}.jsx)("button",{type:"button",className:"underline",onClick:popTT.retry,children:"Try again"})]})]}),${b}`],
    ['allowed audiences', /(\("label_who_can_see_this_video","Who can see this video\?"\),disabled:)([\w$]+)(,.{0,140}?)([\w$]+)\.map\(([\w$]+)=>\(0,([\w$]+)\.jsx\)\("option",\{disabled:([^,]+),value:\5\.value/,
      (_, a, w, b, list, e, j, dis) => `${a}${w}||popTT.wait${b}${list}.filter(${e}=>!popTT.ok||popTT.ok.includes(${e}.value)).map(${e}=>(0,${j}.jsx)("option",{disabled:${dis},title:${dis}?"Branded content visibility cannot be set to private.":void 0,value:${e}.value`],
    ['no video features title for photos', /(\(0,[\w$]+\.jsx\)\("div",\{className:"text-\[14px\] mb-\[10px\]",)(children:[\w$]+\("tiktok_video_features","Video features"\))/,
      (_, a, b) => `${a}style:{display:popTT.photo?"none":void 0},${b}`],
    ['no duet or stitch for photos', /(\(0,[\w$]+\.jsxs\)\("div",\{className:"flex gap-\[40px\]",)(children:\[\(0,[\w$]+\.jsx\)\([\w$]+\.f,\{variant:"hollow",label:[\w$]+\("label_duet","Allow Duet"\),disabled:)([\w$]+)(,)/,
      (_, a, b, w, c) => `${a}style:{display:popTT.photo?"none":void 0},${b}${w}||popTT.off.duet,popOff:popTT.off.duet&&popTT.offTip${c}`],
    ['stitch follows the creator', /(label:[\w$]+\("label_stitch","Allow Stitch"\),variant:"hollow",disabled:)([\w$]+)/, '$1$2||popTT.off.stitch,popOff:popTT.off.stitch&&popTT.offTip'],
    ['comments follow the creator', /(label:[\w$]+\("label_comments","Allow Comments"\),variant:"hollow",disabled:)([\w$]+)/, '$1$2||popTT.off.comment,popOff:popTT.off.comment&&popTT.offTip'],
    ['branded is off when private', /(label:[\w$]+\("label_branded_content","Branded content"\),disabled:[\w$]+\|\|"SELF_ONLY"===[\w$]+\("privacy_level"\))/,
      (_, a) => `${a},popOff:"SELF_ONLY"===${watchVar}("privacy_level")&&"Branded content visibility cannot be set to private."`],
    // Postiz's checkbox ignores "disabled". popOff greys it out, stops clicks and explains why on hover.
    ['checkbox can be off', /(className:"flex gap-\[10px\]",)(children:\[\(0,[\w$]+\.jsx\)\("div",\{ref:[\w$]+,\.\.\.[\w$]+\?\{\}:[\w$]+\.register\(([\w$]+)\.name\),onClick:)([\w$]+),/,
      (_, a, b, props, click) => `${a}title:${props}.popOff||void 0,"aria-disabled":${props}.popOff?!0:void 0,style:${props}.popOff?{opacity:.4}:void 0,${b}${props}.popOff?void 0:${click},style:${props}.popOff?{cursor:"not-allowed"}:void 0,`],
    ['say why it is stopped', /(\(0,[\w$]+\.jsxs\)\("div",\{className:\(0,[\w$]+\.[\w$]+\)\(![\w$]+&&"invisible h-0 overflow-hidden","mt-\[20px\]"\),children:\[)/,
      (_, a) => `popTT.need&&(0,${jsx}.jsx)("div",{role:"alert",className:"text-red-600 text-[14px]",children:popTT.tip}),${a}`],
    ['branded is never private', /(children:\[)([\w$]+\("you_are_promoting_another_brand")/,
      (_, a, b) => `${a}"SELF_ONLY"===${watchVar}("privacy_level")&&(0,${jsx}.jsxs)("span",{children:["Branded content visibility cannot be set to private.",(0,${jsx}.jsx)("br",{})]}),${b}`],
    ['disclosure needs a choice', /("video_made_with_ai",void 0\),\(0,[\w$]+\._\)\(\[)(\(0,[\w$]+\.IsBoolean\)\(\),\(0,[\w$]+\.JSONSchema\)\(\{description:"Applied only when content_posting_method=DIRECT_POST\. Ignored by TikTok on UPLOAD\."\}\),\(0,[\w$]+\._\)\("design:type",Boolean\)\],[\w$]+\.prototype,"brand_organic_toggle")/,
      (_, a, b) => `${a}(0,${vif}.ValidateIf)(e=>"UPLOAD"!==e.content_posting_method&&!0===e.disclose&&!e.brand_content_toggle),(0,${isin}.IsIn)([!0]),${b}`],
  ]);
}

// Browsers keep /_next/static files for a year, so a changed file needs a new name or people keep the old screen.
// The old name stays too, for pages that are already open.
const crypto = require('crypto');
for (const file of screens.filter((f) => f.includes(`${path.sep}static${path.sep}`))) {
  const old = path.basename(file);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
  const name = old.replace(/\.js$/, `-popto-${hash}.js`);
  fs.copyFileSync(file, path.join(path.dirname(file), name));
  let hits = 0;
  const rename = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'cache') rename(p); continue; }
      if (!/\.(js|json|html|rsc|txt|body|meta)$/.test(e.name)) continue;
      const s = fs.readFileSync(p, 'utf8');
      if (!s.includes(old)) continue;
      fs.writeFileSync(p, s.split(old).join(name));
      hits++;
    }
  };
  rename(next);
  if (!hits) throw new Error(`nothing in the frontend refers to ${old}`);
  console.log('renamed', old, '->', name, 'in', hits, 'files');
}

for (const app of ['backend', 'orchestrator']) {
  const lib = path.join(APP, 'apps', app, 'dist/libraries/nestjs-libraries/src');
  edit(path.join(lib, 'dtos/posts/providers-settings/tiktok.dto.js'), [
    ['audience only for direct posts', /(\(0, class_validator_1\.IsIn\)\(\[\s*'PUBLIC_TO_EVERYONE')/,
      (_, a) => `(0, class_validator_1.ValidateIf)((p) => p.content_posting_method !== 'UPLOAD'),\n    ${a}`],
    ['disclosure needs a choice', /(\(0, class_validator_1\.IsBoolean\)\(\),(?:(?!__decorate)[\s\S])*?TikTokDto\.prototype, "brand_organic_toggle")/,
      (_, a) => `(0, class_validator_1.ValidateIf)((p) => p.content_posting_method !== 'UPLOAD' && p.disclose === true && !p.brand_content_toggle),\n    (0, class_validator_1.IsIn)([true]),\n    ${a}`],
  ]);
  edit(path.join(lib, 'integrations/social/tiktok.provider.js'), [
    // The page may only call functions marked for the dashboard.
    ['page may ask for creator info', /(\nTiktokProvider\.TIKTOK_CHUNK_SIZE = [^\n]+\n)/,
      (_, a) => `${a}(0, require("../dashboard.function.decorator").DashboardFunction)()(TiktokProvider.prototype, "maxVideoLength", undefined);\n`],
    ['creator info', /const \{ data: \{ max_video_post_duration_sec \}, \} = (await \(await fetch\('https:\/\/open\.tiktokapis\.com\/v2\/post\/publish\/creator_info\/query\/', \{[\s\S]*?\}\)\)\.json\(\));\s*return \{\s*maxDurationSeconds: max_video_post_duration_sec,\s*\};/,
      (_, call) => `const answer = ${call};
        const info = answer.data || {};
        const code = answer.error?.code || 'ok';
        if (code === 'access_token_invalid') {
            throw new social_abstract_1.RefreshToken('tiktok', JSON.stringify(answer), {});
        }
        return {
            maxDurationSeconds: info.max_video_post_duration_sec,
            nickname: info.creator_nickname,
            username: info.creator_username,
            avatar: info.creator_avatar_url,
            privacyOptions: info.privacy_level_options,
            commentDisabled: !!info.comment_disabled,
            duetDisabled: !!info.duet_disabled,
            stitchDisabled: !!info.stitch_disabled,
            cantPost: code === 'ok' ? '' : code,
        };`],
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
