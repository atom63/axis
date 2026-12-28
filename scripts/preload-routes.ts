import type { OutputBundle, OutputChunk } from 'rolldown'
import type { Plugin } from 'vite'

/** The page each address opens, as `src/pages/routes.tsx` picks it, by its module in `src/pages/`. */
const PAGES = ['HomePage', 'IndexPage', 'LibraryPage', 'LibraryCanvasPage', 'LayoutPage'] as const
const LOCALES = ['zh', 'en'] as const
const WORDS = LOCALES.flatMap((locale) => [`messages/${locale}`, `tools/${locale}`] as const)

/** The script and style files a chunk needs before it runs. */
function filesOf(bundle: OutputBundle, module: string) {
  const entry = Object.values(bundle).find((item): item is OutputChunk => item.type === 'chunk' && !!item.facadeModuleId?.endsWith(module))
  if (!entry) throw new Error(`${module} has no chunk of its own: the addresses in scripts/preload-routes.ts are out of date`)
  const files = new Set<string>()
  const add = (file: string) => {
    if (files.has(file)) return
    files.add(file)
    const chunk = bundle[file]
    if (chunk?.type === 'chunk') chunk.imports.forEach(add)
  }
  add(entry.fileName)
  return files
}

/**
 * Asks for a page's scripts from the first line of the document, all at once: the app would learn of them one round
 * trip after another, from its entry, then its router, then the page. Which page it is stands in the hash, which only
 * the browser knows, so a small script in the head picks. A wrong pick costs a download, never the page.
 */
export function preloadRoutes(): Plugin {
  return {
    name: 'preload-routes',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle, chunk }) {
        if (!bundle || !chunk) return html
        const known = new Set([chunk.fileName, ...chunk.imports])
        const files: string[] = []
        const listOf = (module: string) =>
          [...filesOf(bundle as OutputBundle, module)].filter((file) => !known.has(file)).map((file) => (files.includes(file) ? files.indexOf(file) : files.push(file) - 1))
        const pages = Object.fromEntries(PAGES.map((page) => [page, listOf(`/src/pages/${page}.tsx`)]))
        const phone = listOf('/src/layout-editor/PhoneEditor.tsx')
        const words = Object.fromEntries(WORDS.map((name) => [name, listOf(`/src/i18n/${name}.ts`)]))
        const byLocale = Object.fromEntries(LOCALES.map((locale) => [locale, [...words[`messages/${locale}`], ...words[`tools/${locale}`]]]))
        const script = `(function(){
var files=${JSON.stringify(files)},pages=${JSON.stringify(pages)},words=${JSON.stringify(byLocale)},phone=${JSON.stringify(phone)};
var path=location.hash.slice(1).split('?')[0],wide=!matchMedia('(max-width: 767px)').matches,said;
if(path.indexOf('/tools')===0)return;
try{said=localStorage.getItem('axis-studio:locale')}catch(e){}
said=new URLSearchParams(location.search).get('lang')||said||(navigator.languages||[]).find(function(l){return /^(zh|en)/i.test(l)})||'en';
var page=path==='/library/canvas'?'LibraryCanvasPage':path==='/layout'?'LayoutPage':wide?'HomePage':path===''||path==='/'||path==='/library'||path==='index'?'LibraryPage':'IndexPage';
new Set(pages[page].concat(page==='LayoutPage'&&!wide?phone:[],words[/^zh/i.test(said)?'zh':'en'])).forEach(function(at){
var link=document.createElement('link');link.rel='modulepreload';link.crossOrigin='';link.href='/'+files[at];document.head.appendChild(link)})})()`
        return { html, tags: [{ tag: 'script', children: script, injectTo: 'head' }] }
      },
    },
  }
}
