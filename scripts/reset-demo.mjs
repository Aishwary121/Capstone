import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import 'dotenv/config';
if(process.env.DATABASE_URL||process.env.MONGODB_URI)throw Error('Reset only supports the local demo. External databases are never reset by this command.');
const workspace=fs.realpathSync(process.cwd());
const data=path.resolve(workspace,'server/data');
const expected=path.join(workspace,'server','data');
if(data!==expected||!data.startsWith(workspace+path.sep))throw Error('Unsafe data directory.');
const port=Number(process.env.PORT||4100);
const running=await new Promise(resolve=>{const socket=net.connect({port,host:'127.0.0.1'});socket.on('connect',()=>{socket.destroy();resolve(true);});socket.on('error',()=>resolve(false));});
if(running)throw Error('Stop the API server before resetting demo data.');
if(fs.existsSync(data)){
 const backup=path.resolve(workspace,'server/backups','demo-'+new Date().toISOString().replaceAll(':','-'));
 if(!backup.startsWith(path.join(workspace,'server','backups')+path.sep))throw Error('Unsafe backup directory.');
 fs.mkdirSync(path.dirname(backup),{recursive:true});fs.renameSync(data,backup);console.log('Previous database, chain and secrets preserved at:',backup);
}
fs.mkdirSync(data,{recursive:true});fs.writeFileSync(path.join(data,'.gitkeep'),'');
console.log('Ready. Run npm run dev to create fresh sample records with current trip dates.');
