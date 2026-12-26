import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {VitePWA} from 'vite-plugin-pwa'
export default defineConfig({plugins:[react(),tailwindcss(),VitePWA({registerType:'autoUpdate',workbox:{globPatterns:['**/*.{css,js,html,woff2,svg,webp,png}']},manifest:{name:'TripSplit',short_name:'TripSplit',display:'standalone',theme_color:'#047857',background_color:'#f8fafc',icons:[192,512].map(size=>({src:'/'+size+'.png',sizes:size+'x'+size,type:'image/png'}))}})]})
