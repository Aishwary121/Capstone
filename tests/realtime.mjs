import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
const executablePath=fs.existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined;
const browser=await chromium.launch({headless:true,executablePath});
const baseURL=process.env.UI_URL||'http://localhost:5173';
async function session(email){const context=await browser.newContext({baseURL,viewport:{width:1440,height:1000}});expect((await context.request.post('/api/auth/login',{data:{email,password:'Capstone@123'}})).status()).toBe(200);const page=await context.newPage();await page.goto('/app');await page.locator('.page-heading h1').waitFor();return {context,page};}
try{
 const tourist=await session('tourist@demo.in'),police=await session('police@demo.in');
 // Establish the websocket before creating an incident in another browser context.
 await expect(police.page.getByText('Connected',{exact:true})).toBeVisible();
 await tourist.page.getByRole('button',{name:'Emergency SOS',exact:true}).click();
 await tourist.page.getByRole('button',{name:'Start SOS countdown'}).click();
 await expect(tourist.page.getByText('Alert received by the system')).toBeVisible({timeout:20000});
 await expect(police.page.getByText('Aarav Sharma',{exact:true})).toBeVisible({timeout:10000});
 await tourist.page.getByRole('link',{name:'View incident status'}).click();
 await police.page.goto('/app/alerts');
 const row=police.page.locator('tr').filter({hasText:'Aarav Sharma'}).filter({hasText:'Panic'}).first();
 await row.getByRole('button',{name:'View incident'}).click();
 await police.page.getByLabel('Response status').selectOption('IN_PROGRESS');
 await police.page.getByLabel('Responding officer').selectOption({label:'Inspector Meera Singh'});
 await police.page.getByLabel('Response note').fill('Contacted the tourist. Assistance is being coordinated.');
 await police.page.getByRole('button',{name:'Save response update'}).click();
 await expect(tourist.page.locator('tr').filter({hasText:'Panic'}).first().getByText('In Progress',{exact:true})).toBeVisible({timeout:10000});
 await police.page.getByLabel('Response status').selectOption('RESOLVED');
 await police.page.getByLabel('Response note').fill('Tourist confirmed safe. Browser demonstration completed.');
 await police.page.getByRole('button',{name:'Save response update'}).click();
 await expect(tourist.page.locator('tr').filter({hasText:'Panic'}).first().getByText('Resolved',{exact:true})).toBeVisible({timeout:10000});
 console.log('Realtime browser workflow passed: SOS countdown -> police live queue -> officer acknowledgement -> tourist status -> resolution.');
}finally{await browser.close();}
