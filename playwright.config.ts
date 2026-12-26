import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'tests',timeout:45000,workers:1,use:{baseURL:process.env.SITE_URL||'http://127.0.0.1:42961',channel:process.env.CHROME_CHANNEL||'chrome',headless:true},})
