import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { join } from 'node:path'

// The same production bundle powers Pages, the offline HTML file, and WebView2.
const page = await readFile('dist/index.html','utf8')
const assets = await readdir('dist/assets')
if (assets.filter(n=>n.endsWith('.js')).length!==1 || assets.filter(n=>n.endsWith('.css')).length!==1) {
  throw new Error('Expected one application module and one stylesheet')
}
const contents = ext=>readFile(join('dist/assets',assets.find(n=>n.endsWith(ext))),'utf8')
const js = (await contents('.js')).replaceAll(/<\/script/gi,'<\\/script')
const css = await contents('.css')
const favicon = 'data:image/svg+xml;base64,'+(await readFile('dist/clock.svg')).toString('base64')
const standalone = page
  .replace(/<script[^>]*src="[^"]+\.js"[^>]*><\/script>/,()=>'<script type="module">'+js+'</script>')
  .replace(/<link[^>]+href="[^"]+\.css"[^>]*>/,()=>'<style>'+css+'</style>')
  .replace('./clock.svg',favicon)
if (!standalone.includes('<style>') || !standalone.includes('<script type="module">') || standalone.includes('./assets/')) {
  throw new Error('Unexpected asset reference in standalone package')
}
const notices=[]
for(const name of ['react','react-dom','scheduler','lucide-react']) {
  const license=await readFile(join('node_modules', name,'LICENSE'),'utf8')
  notices.push(name+'\n\n'+license.trim())
}
const allNotices=notices.join('\n\n---\n\n')
await mkdir('release',{recursive:true})
await writeFile('dist/THIRD-PARTY-NOTICES.txt',allNotices)
await writeFile('dist/.nojekyll','')
await writeFile('release/FocusTimer.html',standalone.replace('</body>',()=>'<template id="third-party-notices">'+allNotices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>'))
console.log('Offline bundle ready: release/FocusTimer.html')
