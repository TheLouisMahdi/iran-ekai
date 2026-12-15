export const style = `
@font-face {
  font-family: Vazirmatn;
  src: url("/ui/vazirmatn.woff2") format("woff2");
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
}
:root {
  color-scheme: light;
  --graphite: #334852;
  --dark: #273A45;
  --surface: #405B68;
  --blue: #087ABB;
  --accent: #149DE2;
  --background: #EEF2F5;
  --card: #FFFFFF;
  --ink: #10212D;
  --muted: #60717D;
  --link: #086da5;
  --blue-tint: #e6f3fc;
  --line: #e3ebf1;
  --field: #c3d2dd;
  --shadow: 0 1px 2px #273a4509, 0 7px 23px #273a450b;
  --round: 1rem;
  font: 100%/1.65 system-ui, "Segoe UI", sans-serif;
}
:root:lang(fa) { font-family: Vazirmatn, system-ui, sans-serif; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; background: var(--background); color: var(--ink); }
a { color: var(--link); text-underline-offset: .2em; }
a:hover { text-decoration-thickness: 2px; }
button, input, textarea, select { font: inherit; color: inherit; }
button, summary { cursor: pointer; }
button { border: 1px solid var(--line); border-radius: .7rem; background: #f3f7fa; padding: .45rem .8rem; min-height: 2.5rem; font-weight: 650; }
button:hover, summary:hover { background: var(--blue-tint); }
button:disabled { opacity: .6; cursor: wait; }
:focus-visible { outline: 2px solid var(--blue); outline-offset: 3px; }
h1, h2, h3, p { margin: 0; }
h1 { font-size: clamp(1.3rem, 2vw, 1.9rem); line-height: 1.35; font-weight: 790; }
h2 { font-size: 1.05rem; line-height: 1.45; font-weight: 740; }
h3 { font-size: .95rem; }
svg { display: block; width: 1em; height: 1em; flex: none; }
.sr-only, .skip:not(:focus) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.skip:focus { position: fixed; z-index: 10; inset: .6rem auto auto .6rem; padding: .6rem 1rem; background: var(--card); border-radius: .5rem; }
.site-header { background: linear-gradient(105deg, var(--dark), var(--graphite)); color: white; }
.header-inner { width: min(100%, 100rem); margin-inline: auto; padding-inline: clamp(.75rem, 3vw, 2.5rem); display: grid; grid-template-columns: 1fr auto 1fr; gap: .75rem; align-items: center; min-height: 4.3rem; }
.brand { color: white; text-decoration: none; justify-self: start; font-family: system-ui, sans-serif; font-size: clamp(1.3rem, 2.3vw, 1.9rem); line-height: 1; font-weight: 800; letter-spacing: -.045em; }
.brand:focus-visible, .site-nav a:focus-visible, .language:focus-visible { outline-color: #bde9ff; }
.site-nav { display: flex; gap: .3rem; align-self: stretch; }
.site-nav a { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: .45rem; padding: .7rem .85rem; color: #e4edf3; text-decoration: none; font-weight: 630; border-radius: .6rem .6rem 0 0; white-space: nowrap; }
.site-nav a:hover, .site-nav [aria-current] { color: white; background: #ffffff0c; }
.site-nav [aria-current]::after { content: ""; position: absolute; bottom: 0; inset-inline: .5rem; height: .2rem; border-radius: .2rem .2rem 0 0; background: var(--accent); }
.language { text-decoration: none; justify-self: end; color: white; background: #ffffff12; border: 1px solid #ffffff36; border-radius: 2rem; padding: .28rem .7rem; font-size: .79rem; }
.language:lang(fa) { font-family: Vazirmatn, system-ui, sans-serif; }
.language:hover { background: #ffffff26; }
.app { width: min(100%, 100rem); margin-inline: auto; padding: clamp(.85rem, 2.4vw, 2rem) clamp(.75rem, 3vw, 2.5rem) 2rem; }
.page-heading { display: flex; align-items: center; margin-block-end: 1.05rem; }
.dashboard-layout, .assistant-layout, .owner-grid { display: grid; gap: 1.1rem; align-items: start; }
.dashboard-layout { grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr); }
.assistant-layout { grid-template-columns: minmax(0, 1.16fr) minmax(0, 1fr); }
.owner-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.data-stack, .quote-workspace { min-width: 0; display: grid; gap: 1rem; }
.panel { min-width: 0; background: var(--card); border-radius: var(--round); box-shadow: var(--shadow); }
.data-panel { padding: 1.15rem; }
.data-panel > * + * { margin-block-start: .75rem; }
.data-panel p, .market-meta, .source-links { font-size: .85rem; color: var(--muted); }
.data-panel section { border-block-start: 1px solid var(--line); padding-block-start: .8rem; }
.data-panel section > * + * { margin-block-start: .45rem; }
.panel-heading, .panel-heading h2 { display: flex; align-items: center; gap: .6rem; }
.panel-heading { justify-content: space-between; }
.panel-heading h2 { min-width: 0; }
.tile, .icon-button, .send-button, .avatar { display: inline-grid; place-items: center; flex: none; }
.tile { width: 2.75rem; height: 2.75rem; border-radius: .8rem; font-size: 1.27rem; background: var(--blue-tint); color: var(--link); }
.tile.small { width: 2rem; height: 2rem; font-size: 1.02rem; border-radius: .6rem; }
.tile.blue, .send-button { background: linear-gradient(150deg, var(--blue), var(--link)); color: white; }
.icon-button { width: 2.5rem; height: 2.5rem; padding: 0; border-radius: .7rem; background: #f2f6f9; color: var(--surface); font-size: 1.2rem; }
.quote-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .65rem; }
.quote-card { min-width: 0; border-radius: .9rem; padding: clamp(.65rem, 1.15vw, 1rem); background: var(--card); box-shadow: var(--shadow); }
.quote-label { display: flex; align-items: center; gap: .45rem; font-size: .79rem; line-height: 1.45; }
.quote-label .tile { width: 2.25rem; height: 2.25rem; border-radius: .68rem; font-size: 1.1rem; }
.quote-price { display: flex; flex-wrap: wrap; align-items: baseline; gap: .15rem .4rem; margin-block: .45rem .18rem; font-size: clamp(1rem, 1.5vw, 1.42rem); font-weight: 780; font-variant-numeric: tabular-nums; line-height: 1.35; }
.quote-price span, .quote-foot { color: var(--muted); font-weight: 500; font-size: .72rem; }
.quote-foot { display: flex; flex-wrap: wrap; align-items: center; gap: .2rem .35rem; }
.quote-foot time, .quote-table time { white-space: nowrap; }
.quote-foot .freshness { margin-inline-start: auto; }
.freshness { display: inline-block; color: var(--graphite); background: #edf3f8; padding: .12rem .43rem; border-radius: 2rem; white-space: nowrap; font-size: .72rem; font-weight: 650; }
.market-panel { padding: .8rem; }
.market-panel > .panel-heading { background: linear-gradient(105deg, var(--graphite), var(--surface)); color: white; border-radius: .7rem; padding: .5rem .65rem; }
.market-panel .tile, .market-panel .icon-button { background: #ffffff19; color: white; border: 0; }
.market-panel .icon-button:hover { background: #ffffff30; }
.market-panel .icon-button:focus-visible { outline-color: #bde9ff; }
.market-tools { display: flex; flex-wrap: wrap; gap: .35rem; margin-block: .7rem; }
.market-tools button, .examples button { background: #eff5f9; border-color: transparent; min-height: 2.2rem; font-size: .8rem; }
.market-tools button[aria-pressed="true"] { color: white; background: var(--link); }
.food-panel { border-block-start: 1px solid var(--line); margin-block-start: .8rem; padding: .8rem .2rem .2rem; }
.food-panel p, .food-heading label { font-size: .81rem; color: var(--muted); margin-block: .55rem; }
.food-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.food-heading select { font: inherit; font-weight: 680; background: var(--card); color: var(--link); padding: .3rem; border: 1px solid var(--line); border-radius: .45rem; }
.food-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.8rem), 1fr)); gap: .4rem; margin-block: .75rem; }
.food-stats div { background: #eff5f9; padding: .65rem; border-radius: .6rem; }
.food-stats div:first-child { background: #e3f5f1; color: #095b51; }
.food-stats dt { font-size: .75rem; }
.food-stats dd { margin: 0; font-size: .98rem; font-weight: 750; }
.food-panel th span { color: #087267; font-size: .6rem; }
.food-panel td { white-space: nowrap; }
.food-panel details, .food-panel footer { margin-block-start: .5rem; }
.sector aside { background: #e7f7f3; padding: .8rem; margin-block: .75rem; border-radius: .65rem; font-size: .85rem; color: #14504b; }
.sector th small { display: block; color: var(--muted); }
.sector th { min-width: 4.5rem; }
.sector td { padding-inline: .5rem; }
.sector .table-price { color: var(--link); }
.sector h3 { margin-block: .2rem; }
.market-meta:empty { display: none; }
.market-tools button:not([aria-pressed="true"]):hover, .examples button:hover { background: var(--blue-tint); }
.market-values { max-width: 100%; min-width: 0; overflow-x: auto; border: 1px solid var(--line); border-radius: .7rem; }
table { width: 100%; border-collapse: collapse; font-size: .84rem; text-align: start; font-variant-numeric: tabular-nums; }
.quote-table { min-width: 32rem; }
th, td { padding: .48rem .68rem; text-align: start; border-block-end: 1px solid var(--line); }
thead th { background: #f1f5f8; color: var(--graphite); font-size: .77rem; font-weight: 680; }
tbody th, .table-price { font-weight: 690; }
tbody tr:last-child > * { border-block-end: 0; }
tbody tr:hover { background: #f8fbfd; }
.source-links { display: flex; flex-wrap: wrap; gap: .35rem .8rem; }
.source-meta { color: var(--muted); }
.refresh-status:not(:empty) { font-size: .8rem; margin: .4rem; color: var(--muted); }
summary { border-radius: .4rem; font-size: .86rem; font-weight: 680; padding: .4rem .2rem; }
details > .market-values, details > footer, details > .chart-data { margin-block-start: .4rem; }
.market-meta { margin-block-start: .5rem; }
.market-meta ul { margin-block: .15rem; padding-inline-start: 1.2rem; }
.history-chart { margin-inline: 0; margin-block-end: 0; padding: .6rem .5rem .25rem; border-radius: .7rem; background: #f4f8fb; }
.chart-meta { display: flex; justify-content: space-between; gap: .5rem; color: var(--muted); padding-inline: .3rem; font-size: .75rem; }
.history-chart svg { width: 100%; height: auto; }
.history-chart text { fill: var(--muted); font-size: 18px; }
.chart-gridline { stroke: #c9d8e2; stroke-dasharray: 4 4; }
.chart-fill { fill: var(--blue); opacity: .09; }
.chart-line { fill: none; stroke: var(--blue); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.chart-point { fill: var(--blue); }
.chat-panel { display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; position: sticky; top: 1rem; min-height: 30rem; height: min(53rem, calc(100dvh - 7rem)); }
.chat-heading { display: flex; align-items: center; gap: .65rem; padding: 1rem 1rem .65rem; }
.chat-heading h1 { font-size: clamp(1.12rem, 1.9vw, 1.5rem); }
.chat-settings { margin-inline-start: auto; position: relative; z-index: 1; }
.chat-settings summary { list-style: none; }
.chat-settings summary::-webkit-details-marker { display: none; }
.settings-body { position: absolute; inset-block-start: calc(100% + .4rem); inset-inline-end: 0; width: min(21rem, calc(100vw - 3.5rem)); background: var(--card); box-shadow: 0 10px 36px #273a452b; border: 1px solid var(--line); border-radius: .8rem; padding: .85rem; font-size: .85rem; }
.settings-body label { display: flex; align-items: start; gap: .4rem; font-weight: 680; }
.settings-body input { accent-color: var(--blue); margin-block-start: .4rem; }
.settings-body p { margin: .3rem 0 .7rem; color: var(--muted); }
.settings-body button { margin-block-start: .7rem; }
.examples { padding: .1rem 1rem .75rem; display: flex; flex-wrap: wrap; gap: .35rem; border-block-end: 1px solid var(--line); }
.chat-scroll { min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: .8rem 1rem; scrollbar-color: #b8cad6 transparent; }
#transcript { list-style: none; display: grid; gap: 1.15rem; padding: 0; margin: 0; }
.message { min-width: 0; display: flex; align-items: start; gap: .55rem; }
.message.user-message { flex-direction: row-reverse; }
.avatar { width: 1.8rem; height: 1.8rem; border-radius: 50%; background: var(--blue-tint); color: var(--link); }
.user-message .avatar { color: white; background: var(--surface); }
.bubble { min-width: 0; max-width: calc(100% - 2.35rem); padding: .65rem .75rem; background: #f4f8fb; border-radius: .85rem; overflow-wrap: anywhere; }
.user-message .bubble { background: var(--blue-tint); max-width: min(86%, calc(100% - 2.35rem)); }
.bubble header { font-weight: 750; font-size: .79rem; color: var(--graphite); margin-block-end: .2rem; }
.user-text { white-space: pre-wrap; }
.prose { font-size: .94rem; }
.prose > * + * { margin-block-start: .58rem; }
.prose h2, .prose h3, .prose h4, .prose h5, .prose h6 { margin-block: .8em .3em; line-height: 1.4; }
.prose ul, .prose ol { padding-inline-start: 1.35rem; margin-block-end: .55rem; }
.prose blockquote { margin-inline: 0; border-inline-start: 3px solid #b5d3e7; padding-inline-start: .65rem; }
.prose .market-values { background: var(--card); }
.prose td, .prose th { min-width: 6rem; }
.prose pre, .math-display { max-width: 100%; overflow: auto; background: #eaf1f7; padding: .45rem .6rem; border-radius: .4rem; }
.prose pre { direction: ltr; text-align: left; }
.prose :not(pre) > code { background: #eaf1f7; border-radius: .25rem; padding-inline: .2rem; unicode-bidi: isolate; }
.math-inline, .math-display { direction: ltr; unicode-bidi: isolate; }
.math-display { display: block; text-align: center; }
.math-inline .katex { display: inline-block; }
.citations { border-block-start: 1px solid #d9e5ee; margin-block-start: .65rem; padding-block-start: .45rem; font-size: .78rem; }
.citations summary { color: var(--graphite); }
.citations ol { padding-inline-start: 1.2rem; margin: .15rem 0 0; }
.citations li + li { margin-block-start: .22rem; }
.citations a { display: inline; }
.citations a svg { display: inline-block; vertical-align: -.1em; margin-inline-end: .25rem; }
.citations bdi { color: var(--muted); }
#chat-form { border-block-start: 1px solid var(--line); padding: .65rem .85rem .85rem; }
#chat-status:not(:empty) { font-size: .79rem; color: var(--graphite); margin-block-end: .45rem; }
.composer { display: flex; align-items: end; gap: .55rem; }
textarea, input:not([type="checkbox"]), select { border: 1px solid var(--field); border-radius: .65rem; padding: .48rem .65rem; background: white; }
.composer textarea { flex: 1; min-width: 0; min-height: 3.2rem; max-height: 9rem; padding: .55rem .7rem; resize: vertical; font-size: .92rem; }
.composer textarea::placeholder { color: var(--muted); }
html[dir="rtl"] .composer textarea:placeholder-shown { direction: rtl; text-align: right; }
.evidence-note { margin-block-start: .45rem; font-size: .78rem; color: var(--muted); }
.send-button { border: 0; border-radius: .72rem; width: 2.9rem; height: 2.9rem; padding: 0; font-size: 1.17rem; }
.send-button:hover, button[type="submit"]:hover { background: #075a89; }
:dir(rtl) .send-button svg { scale: -1 1; }
.subnav { display: flex; flex-wrap: wrap; gap: .4rem; margin-block-end: 1rem; }
.subnav a { border-radius: .55rem; text-decoration: none; background: #e1eaf1; color: var(--dark); padding: .33rem .65rem; font-size: .84rem; font-weight: 650; }
.subnav a:hover { background: var(--blue-tint); }
.profile-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: .65rem; margin-block-end: .7rem; }
.owner-grid form { font-size: .86rem; }
.owner-grid form label > :is(input, select) { display: block; width: 100%; margin-block-start: .25rem; }
.owner-grid #scenario-form input { max-width: 14rem; margin-block-end: .4rem; }
.owner-grid button[type="submit"], #run-research { background: var(--link); color: white; border: 0; }
.owner-grid article { scroll-margin-block-start: 1rem; }
.owner-grid p, .owner-grid li, .report-body { overflow-wrap: anywhere; }
.report-body { white-space: pre-wrap; }
@media (max-width: 69rem) {
  .quote-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 61rem) {
  .dashboard-layout, .assistant-layout { grid-template-columns: minmax(0, 1fr); }
  .quote-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .chat-panel { position: static; height: min(48rem, calc(100dvh - 6rem)); }
}
@media (max-width: 43rem) {
  .header-inner { grid-template-columns: 1fr auto; gap: .15rem .55rem; padding-block-start: .7rem; }
  .site-nav { grid-column: 1 / -1; grid-row: 2; justify-content: stretch; }
  .site-nav a { flex: 1; min-width: 0; font-size: .81rem; padding: .55rem .3rem; gap: .3rem; }
  .language { grid-column: 2; grid-row: 1; }
  .quote-grid, .owner-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .owner-grid { grid-template-columns: minmax(0, 1fr); }
  .chat-panel { height: min(44rem, calc(100dvh - 7rem)); min-height: 27rem; }
  .chat-heading, .chat-scroll { padding-inline: .7rem; }
  .examples { padding-inline: .7rem; }
  .data-panel { padding: .85rem; }
}
@media (max-width: 23rem) {
  .examples button { font-size: .74rem; min-height: 2rem; padding-inline: .42rem; }
  .quote-label .tile { width: 1.8rem; height: 1.8rem; font-size: 1rem; }
}
`;
