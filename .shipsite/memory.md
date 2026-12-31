# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-26 · 收信邮箱建为 support@tenthsong.com（hi@ 只是举例，不是指定地址） — owner's words: "用这个邮箱做收信：support@tenthsong.com" — examples, not rules: hi@tenthsong.com — why: 在 Cloudflare Email Routing 创建收信地址时使用该地址 (from dijiang:turn_b76d122ba5444451af5c)

## Never do
_(none yet)_

## Product decisions
- 2026-12-26 · Backlink/outreach work for tenthsong.com is delegated to the owner's Grok bot: on-site pages never gain external links for SEO (only pre-existing reference links stay). — why: Owner, 2026-12-26: "你推给grok bot发外链" — link building is off-site work; repairs must not add outbound links to pages. (from run_fe2efcd3-d9b)
- 2026-12-25 · tenthsong.com zone exists in owner's Cloudflare (id 97b1e4a832530fbf3c5414b67d4c0208, pending, Free plan). Owner must set nameservers at Dynadot: noor.ns.cloudflare.com, otto.ns.cloudflare.com. No DNS/Workers route/custo — why: Created 2026-12-25 because no tenthsong.com zone existed; avoids duplicate zone creation and premature domain binding by later runs. (from run_6e8dc719-b07)
- 2026-12-25 · 域名核查更新（2026-12-25）：TenthSong.com 与 SongTick.com 在 whois.com 查询均显示已被他人注册（跳转 Sedo 出价页），与当日早些时候「可注册」的结论相反；PulseGuess.com 尚未核。最终站名与域名以注册商下单页实时查询为准，关键词继续放 Title 和 H1。 — why: 避免后续运行沿用已失效的「.com 可注册」结论；品牌域是站名的决策前提。 (from dijiang:turn_17870f449408451b9c33)

## Open issues
- 2026-12-30 · 首页首屏草稿已写入（品红乐队条 + 白色播放卡，含 ready/playing/answered 三态），但 render_draft 因站长浏览器当日配额用尽未能实际渲染（owner_browser_unavailable:daily_allowance_spent）；下一设计/构建回合应先补画或以浏览器实测该首屏。 — why: self_check_draft 通过但从未过真实渲染测量；文字遮挡、手机 390 首屏工具可见性等只有渲染才能证实。 (from run_f174f763-2ef-design)
- 2026-12-26 · Google sign-in lives in backend/google-auth.mjs (start/callback/session/logout/me/config), on only when GOOGLE_CLIENT_ID+GOOGLE_CLIENT_SECRET are set; identity comes from https://openidconnect.googleapis.com/v1/userinfo  — why: The backend floor blocks www.googleapis.com and names openidconnect.googleapis.com/v1/userinfo as the only approved Google login host; a JWKS-signature check at www.googleapis.com failed run_build_check (2026-12-26). (from run_06c818ee-139)
- 2026-12-26 · Google sign-in is implemented in backend/google-auth.mjs (start/callback/session/logout/me/config), active only when GOOGLE_CLIENT_ID+GOOGLE_CLIENT_SECRET are bound; it claims /api/auth/* before the platform kit and answ — why: Owner's client (322050820715-…) was saved and is already on both Workers, but the released kit needs the broker pair (absent); verified on the dev Worker: start 302→accounts.google.com with site callback, bad/replayed state 400, me 401 signedIn:false, logout o (from run_06c818ee-139)

## Lessons
- 2026-12-25 · 本站设计方向定为「Blink sliver 玩家乐队条」：品红 #D6336C 全宽乐队条 + 白色播放卡，暖白底 #F7F4EF，Unbounded + Atkinson Hyperlegible；契约与草稿已按此对齐，后续构建不得改色改字。 — why: check_design 通过且草稿已按该系统自查修复；避免构建阶段另起炉灶。 (from run_8f6f1600-fff-design)
