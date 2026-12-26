// Prepare a static deployment. Keep sources, environment files and tests outside the upload root.
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises'
const target='.tmp/tripsplit'
await mkdir(target,{recursive:true})
await cp('dist',target,{recursive:true})
await cp('vercel.json',target+'/vercel.json')
const {readdir}=await import('node:fs/promises')
const allowed=(await readdir('dist/assets')).map(x=>'!assets/'+x)
await writeFile(target+'/.vercelignore',['assets/*',...allowed].join('\n')+'\n')
const html=await readFile(target+'/index.html','utf8')
if(!html.includes('/assets/'))throw Error('Build the app before staging')
