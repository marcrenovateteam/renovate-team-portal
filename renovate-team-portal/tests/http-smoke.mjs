import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const qaDir=fs.mkdtempSync(path.join(os.tmpdir(),'rt-portal-qa-'));
process.env.PORTAL_DATA_DIR=qaDir;
const {database}=await import('../lib/database.mjs');
const {hashPassword,issuePasswordLink}=await import('../lib/auth-core.mjs');
const db=database(),hash=await hashPassword('Test account password 2026');
for(const [id,name,role] of [['qa-admin','Marc','admin'],['qa-alpha','Alpha','employee'],['qa-bravo','Bravo','employee']]){db.prepare('INSERT INTO members(id,name,email,role,created_at) VALUES (?,?,?,?,?)').run(id,name,name.toLowerCase()+'@test.local',role,Date.now());db.prepare('INSERT INTO credentials VALUES (?,?,?)').run(id,name.toLowerCase(),hash);}
db.prepare('INSERT INTO entries(id,owner_id,kind,date,hours,project,status,created_at) VALUES (?,?,?,?,?,?,?,?)').run('alpha-private','qa-alpha','time','2026-09-30',7.5,'Alpha private job','submitted',Date.now());
const fileKey='receipts/qa-alpha/11111111-1111-4111-8111-111111111111';
const filePath=path.join(qaDir,'uploads',fileKey);fs.mkdirSync(path.dirname(filePath),{recursive:true});fs.writeFileSync(filePath,'private receipt fixture');fs.writeFileSync(filePath+'.type','application/pdf');
db.prepare('INSERT INTO entries(id,owner_id,kind,date,amount,file_key,file_name,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run('alpha-receipt','qa-alpha','expense','2026-09-30',10,fileKey,'test.pdf','submitted',Date.now());
const setupToken=issuePasswordLink(db,'qa-bravo');
const base='http://127.0.0.1:3101';
const production=process.argv.includes('--production');
if(production){fs.cpSync('public','.next/standalone/public',{recursive:true});fs.cpSync('.next/static','.next/standalone/.next/static',{recursive:true});}
const command=production?['.next/standalone/server.js']:['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3101'];
const child=spawn(process.execPath,command,{env:{...process.env,PORTAL_DATA_DIR:qaDir,NODE_ENV:production?'production':'development',PORT:'3101',HOSTNAME:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
child.stderr.on('data',s=>process.stderr.write(s));
const decode=v=>v.replaceAll('&quot;','"').replaceAll('&#x27;',"'").replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>');
function form(html,predicate=()=>true){const forms=[...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].map(m=>m[1]);const f=forms.find(predicate);assert.ok(f,'Expected form rendered');const body=new FormData();for(const m of f.matchAll(/<input\b[^>]*>/g)){const tag=m[0],name=tag.match(/name="([^"]+)"/),value=tag.match(/value="([^"]*)"/);if(name&&tag.includes('type="hidden"'))body.append(decode(name[1]),decode(value?.[1]||''));}return body;}
async function signIn(name){const html=await(await fetch(base+'/login')).text();const body=form(html);body.set('username',name);body.set('password','Test account password 2026');const r=await fetch(base+'/login',{method:'POST',headers:{Origin:base},body,redirect:'manual'});assert.equal(r.status,303,await r.text());const cookie=r.headers.get('set-cookie');assert.ok(cookie?.includes('HttpOnly'));assert.ok(cookie?.includes('SameSite=lax'));if(production)assert.ok(cookie.includes('Secure'));return cookie.split(';')[0];}
try{
 await new Promise((res,rej)=>{child.stdout.on('data',s=>{if(String(s).includes('Ready'))res();});child.on('exit',c=>rej(Error('Server exited '+c)));setTimeout(()=>rej(Error('Timeout starting server')),15000).unref();});
 const anonymous=await fetch(base+'/',{redirect:'manual'});assert.equal(anonymous.status,307);assert.equal(anonymous.headers.get('location'),'/login');
 assert.equal((await fetch(base+'/api/receipt?id=alpha-private')).status,403);
 const a=await signIn('alpha'),b=await signIn('bravo'),admin=await signIn('marc');
 assert.equal((await fetch(base+'/api/receipt?id=alpha-receipt',{headers:{Cookie:a}})).status,200);assert.equal((await fetch(base+'/api/receipt?id=alpha-receipt',{headers:{Cookie:b}})).status,404);assert.equal((await fetch(base+'/api/receipt?id=alpha-receipt',{headers:{Cookie:admin}})).status,200);
 const alpha=await(await fetch(base+'/?view=time',{headers:{Cookie:a}})).text();assert.ok(alpha.includes('Alpha private job'));
 const bravo=await(await fetch(base+'/?view=time',{headers:{Cookie:b}})).text();assert.ok(!bravo.includes('Alpha private job'));
 const forbiddenAdmin=await(await fetch(base+'/?view=admin',{headers:{Cookie:a}})).text();assert.ok(!forbiddenAdmin.includes('Create team member account'));assert.ok(!forbiddenAdmin.includes('bravo@test.local'));
 const adminPage=await(await fetch(base+'/?view=admin',{headers:{Cookie:admin}})).text();assert.ok(adminPage.includes('Alpha private job'));assert.ok(adminPage.includes('Create team member account'));
 assert.match(adminPage, /href="\/admin\/payroll"/);
 const payrollUrl=base+'/admin/payroll?week=2026-11-30';
 assert.equal((await fetch(payrollUrl,{redirect:'manual'})).status,307);
 assert.equal((await fetch(payrollUrl,{headers:{Cookie:a}})).status,404);
 const insertTime=db.prepare("INSERT INTO entries(id,owner_id,kind,date,hours,project,billing_type,status,reopened_for_correction,created_at) VALUES (?,?,'time',?,?,?,?,?,?,?)");
 for(const row of [
  ['before','qa-alpha','2026-11-26',9,'Earlier week','billable','archived',0],
  ['first','qa-alpha','2026-11-27',3,'Olson','billable','archived',0],
  ['last','qa-alpha','2026-12-03',2,'Shop','non-billable','approved',0],
  ['pending','qa-alpha','2026-12-03',7,'Pending job','billable','submitted',0],
  ['reopened','qa-alpha','2026-12-03',4,'Reopened job','billable','submitted',1],
  ['removed','qa-alpha','2026-12-03',8,'Deleted job','billable','deleted',0],
  ['after','qa-alpha','2026-12-04',9,'Later week','billable','archived',0],
  ['second-employee','qa-bravo','2026-12-03',1,'Separate job',null,'archived',0],
 ]) insertTime.run(...row,Date.now());
 const payroll=await fetch(payrollUrl,{headers:{Cookie:admin}});
 assert.equal(payroll.status,200);
 const payrollHtml=await payroll.text();
 assert.match(payrollHtml, /Approved hours<\/dt><dd>5\.00<\/dd>/);
 assert.match(payrollHtml, /Billable<\/dt><dd>3\.00<\/dd>/);
 assert.match(payrollHtml, /Non-billable<\/dt><dd>2\.00<\/dd>/);
 assert.match(payrollHtml, /Awaiting approval<\/dt><dd>11\.00<\/dd>/);
 assert.match(payrollHtml, /Approved daily total<\/th><td>2\.00<\/td>/);
 assert.match(payrollHtml, /<th scope="row">Olson<\/th><td>3\.00<\/td>/);
 assert.match(payrollHtml, /<th scope="row">Shop<\/th><td>2\.00<\/td>/);
 assert.match(payrollHtml, /Reopened for correction/);
 assert.match(payrollHtml, /Unclassified<\/dt><dd>1\.00<\/dd>/);
 assert.doesNotMatch(payrollHtml, /Earlier week|Later week|Deleted job/);
 const filteredPayroll=await(await fetch(payrollUrl+'&employee=qa-bravo',{headers:{Cookie:admin}})).text();
 assert.match(filteredPayroll, /Separate job/);
 assert.doesNotMatch(filteredPayroll, /Olson|Pending job/);
 console.log('PASS: Admin payroll access, Friday-to-Thursday report, employee filtering, and approved-only totals.');
 const timeUrl=base+'/?view=time';
 const entryPage=await(await fetch(timeUrl,{headers:{Cookie:a}})).text();
 const timesheet=form(entryPage,f=>f.includes('name="rows"'));
 timesheet.set('date','2026-12-04');
 timesheet.set('rows',JSON.stringify([
  {project:'Field job',taskType:'Deliveries',hours:1,billingType:'non-billable'},
  {project:'Field job',taskType:'Other',hours:2,billingType:'billable',note:'Protect the existing millwork'},
  {project:'Field job',taskType:'Shop',hours:3,billingType:'billable'},
  {project:'Field job',taskType:'Shop',hours:1,billingType:'non-billable'},
  {project:'Field job',taskType:'General Carpentry',hours:4},
 ]));
 const submitted=await fetch(timeUrl,{method:'POST',headers:{Cookie:a,Origin:base},body:timesheet});
 assert.equal(submitted.status,200);
 const fieldEntries=db.prepare("SELECT id,task_type,billing_type,note FROM entries WHERE date='2026-12-04' AND project='Field job' ORDER BY task_type,billing_type").all();
 assert.deepEqual(fieldEntries.map(r=>[r.task_type,r.billing_type,r.note]),[
  ['Deliveries','non-billable',null],
  ['General Carpentry','billable',null],
  ['Other','billable','Protect the existing millwork'],
  ['Shop','billable',null],
  ['Shop','non-billable',null],
 ]);
 const otherId=fieldEntries.find(r=>r.task_type==='Other').id;
 const savedPage=await(await fetch(timeUrl,{headers:{Cookie:a}})).text();
 assert.match(savedPage,/Other · Protect the existing millwork/);
 const shopId=fieldEntries.find(r=>r.task_type==='Shop'&&r.billing_type==='non-billable').id;
 const shopCorrection=form(savedPage,f=>f.includes(shopId)&&f.includes('name="hours"'));
 for(const [key,value] of Object.entries({date:'2026-12-04',hours:'1',project:'Field job',taskType:'Shop',billingType:'billable'}))shopCorrection.set(key,value);
 const shopEdited=await fetch(timeUrl,{method:'POST',headers:{Cookie:a,Origin:base},body:shopCorrection});
 assert.equal(shopEdited.status,200);
 assert.equal(db.prepare('SELECT billing_type FROM entries WHERE id=?').get(shopId).billing_type,'billable');
 const correction=form(savedPage,f=>f.includes(otherId)&&f.includes('name="hours"'));
 for(const [key,value] of Object.entries({date:'2026-12-04',hours:'2',project:'Field job',taskType:'Other',billingType:'non-billable',note:'Protect the finished floor'}))correction.set(key,value);
 const edited=await fetch(timeUrl,{method:'POST',headers:{Cookie:a,Origin:base},body:correction});
 assert.equal(edited.status,200);
 assert.deepEqual(db.prepare('SELECT billing_type,note FROM entries WHERE id=?').get(otherId),{billing_type:'non-billable',note:'Protect the finished floor'});
 correction.set('note',' ');
 const incomplete=await fetch(timeUrl,{method:'POST',headers:{Cookie:a,Origin:base},body:correction});
 assert.match(await incomplete.text(),/Describe the work for this Other entry/);
 const fieldPayroll=await(await fetch(base+'/admin/payroll?week=2026-12-04',{headers:{Cookie:admin}})).text();
 assert.match(fieldPayroll,/Other · Protect the finished floor/);
 console.log('PASS: work types, crew-selectable Shop billing, and Other descriptions on submission, correction, and reporting.');
 const adminUrl=base+'/?view=admin';
 const projectUpload=csv=>{
  const body=form(adminPage,f=>f.includes('name="projects"'));
  body.set('projects',new File([csv],'projects.csv',{type:'text/csv'}));
  return body;
 };
 const upload=(csv,cookie=admin)=>fetch(adminUrl,{method:'POST',headers:{Cookie:cookie,Origin:base},body:projectUpload(csv)});
 assert.match(await (await upload('Last Name\nOlson',a)).text(),/Administrator access required/);
 const imported=await upload('\uFEFFLast Name\r\n"Olson"\r\nBeckham\r\nolson');
 assert.match(await imported.text(),/Active project list updated/);
 assert.match(await (await upload('Last Name,Address\nOlson,Tulsa')).text(),/Use one CSV column/);
 const projectsPage=await(await fetch(timeUrl,{headers:{Cookie:a}})).text();
 assert.match(projectsPage,/<option value="Beckham">Beckham<\/option><option value="Olson">Olson<\/option>/);
 const projectTimesheet=form(projectsPage,f=>f.includes('name="rows"'));
 projectTimesheet.set('date','2026-12-05');
 projectTimesheet.set('rows',JSON.stringify([{project:'Olson',taskType:'Shop',hours:1,billingType:'billable'}]));
 assert.equal((await fetch(timeUrl,{method:'POST',headers:{Cookie:a,Origin:base},body:projectTimesheet})).status,200);
 const olson=db.prepare("SELECT id FROM entries WHERE date='2026-12-05' AND project='Olson'").get();
 assert.ok(olson);
 assert.match(await (await upload('Last Name\nBeckham')).text(),/Active project list updated/);
 const afterClose=await(await fetch(timeUrl,{headers:{Cookie:a}})).text();
 assert.ok((afterClose.match(/<option[^>]*>Olson \(saved project\)<\/option>/) || [])[0]?.includes('selected=""'),'Saved Olson project should remain selected in the correction form');
 const closedCorrection=form(afterClose,f=>f.includes(olson.id)&&f.includes('name="hours"'));
 for(const [key,value] of Object.entries({date:'2026-12-05',hours:'2',project:'Olson',taskType:'Shop',billingType:'billable'}))closedCorrection.set(key,value);
 const corrected=await fetch(timeUrl,{method:'POST',headers:{Cookie:a,Origin:base},body:closedCorrection});
 assert.equal(corrected.status,200);
 assert.equal(db.prepare('SELECT hours FROM entries WHERE id=?').get(olson.id).hours,2);
 console.log('PASS: Admin CSV upload, active project dropdown, and corrections on closed projects.');
 const expensesUrl=base+'/?view=expenses';
 const expensePage=await(await fetch(expensesUrl,{headers:{Cookie:a}})).text();
 assert.match(expensePage, /name="expenseCategory".*<option value="company">Company<\/option><option value="personal">Personal<\/option><option value="project">Project<\/option>/);
 const expenseForm=()=>form(expensePage,f=>f.includes('name="expenseCategory"'));
 async function submitExpense(category, project, note, extra={}){
  const body=expenseForm();
  for(const [key,value] of Object.entries({date:'2026-12-05',amount:'2.50',merchant:"Pete's",expenseCategory:category,project,note,...extra})){
   body.set(key,value);
  }
  return fetch(expensesUrl,{method:'POST',headers:{Cookie:a,Origin:base},body});
 }
 const receipt=new File(['receipt upload fixture'],'test-expense.pdf',{type:'application/pdf'});
 assert.equal((await submitExpense('project','Beckham','Purchased trim fasteners',{receipt,reimbursement:'yes'})).status,200);
 assert.equal((await submitExpense('company','Beckham','Office supplies',{companyCharge:'yes'})).status,200);
 assert.equal((await submitExpense('personal','','Personal category fixture')).status,200);
 const savedExpenses=db.prepare("SELECT expense_category, project, note FROM entries WHERE owner_id='qa-alpha' AND kind='expense' AND expense_category IS NOT NULL ORDER BY expense_category").all();
 assert.deepEqual(savedExpenses,[
  {expense_category:'company',project:null,note:'Office supplies'},
  {expense_category:'personal',project:null,note:'Personal category fixture'},
  {expense_category:'project',project:'Beckham',note:'Purchased trim fasteners'},
 ]);
 assert.equal((await submitExpense('project','Olson','Closed project fixture')).status,500);
 assert.equal((await submitExpense('project','','Missing project fixture')).status,500);
 const expenseAdmin=await(await fetch(adminUrl,{headers:{Cookie:admin}})).text();
 assert.match(expenseAdmin,/<dt>Expense category<\/dt><dd>Project<\/dd><dt>Project or account<\/dt><dd>Beckham<\/dd>/);
 assert.match(expenseAdmin,/<dt>Details<\/dt><dd>Purchased trim fasteners<\/dd>/);
 assert.match(expenseAdmin,/<dt>Reimbursement requested<\/dt><dd>Yes<\/dd>/);
 assert.match(expenseAdmin,/<dt>Company charge account<\/dt><dd>Yes · Bill needs to be entered<\/dd>/);
 assert.match(expenseAdmin,/<dt>Expense category<\/dt><dd>Not recorded<\/dd>/);
 assert.match(expenseAdmin,/View receipt \(test-expense.pdf\)/);
 const uploaded=db.prepare("SELECT id FROM entries WHERE note='Purchased trim fasteners'").get();
 const fetchedReceipt=await fetch(base+'/api/receipt?id='+uploaded.id,{headers:{Cookie:admin}});
 assert.equal(fetchedReceipt.status,200);
 assert.equal(await fetchedReceipt.text(),'receipt upload fixture');
 assert.equal((await fetch(base+'/api/receipt?id='+uploaded.id,{headers:{Cookie:b}})).status,404);
 console.log('PASS: expense categories, required active project, legacy records, Admin details and receipt access.');
 const ptoUrl=base+'/?view=pto';
 const ptoPage=await(await fetch(ptoUrl,{headers:{Cookie:a}})).text();
 async function submitPto(fields){
  const body=form(ptoPage,html=>html.includes('name="note"')&&html.includes('name="endDate"'));
  for(const [key,value] of Object.entries(fields))body.set(key,value);
  const response=await fetch(ptoUrl,{method:'POST',headers:{Cookie:a,Origin:base},body});
  assert.match(await response.text(),/Your time off request was submitted/);
 }
 await submitPto({ptoMode:'hourly',date:'2026-12-07',startTime:'09:15',endTime:'11:45',note:'Morning scheduling note'});
 await submitPto({ptoMode:'full-day',date:'2026-12-10',endDate:'2026-12-11',note:'Two-day scheduling note'});
 const ptoAdmin=await(await fetch(adminUrl,{headers:{Cookie:admin}})).text();
 assert.match(ptoAdmin,/<dt>Request type<\/dt><dd>Part of a day<\/dd><dt>Requested date<\/dt><dd>2026-12-07<\/dd>/);
 assert.match(ptoAdmin,/<dt>From<\/dt><dd>9:15 AM<\/dd><dt>To<\/dt><dd>11:45 AM<\/dd><dt>Requested hours<\/dt><dd>2\.50<\/dd>/);
 assert.match(ptoAdmin,/<dt>Employee note<\/dt><dd>Morning scheduling note<\/dd>/);
 assert.match(ptoAdmin,/<dt>Request type<\/dt><dd>Full day\(s\)<\/dd><dt>Requested dates<\/dt><dd>2026-12-10 – 2026-12-11<\/dd>/);
 assert.match(ptoAdmin,/<dt>Employee note<\/dt><dd>Two-day scheduling note<\/dd>/);
 const otherEmployeePto=await(await fetch(ptoUrl,{headers:{Cookie:b}})).text();
 assert.doesNotMatch(otherEmployeePto,/Morning scheduling note|Two-day scheduling note|2026-12-07|2026-12-10/);
 async function decidePto(mode,status,denialReason=''){
  const request=db.prepare("SELECT id FROM entries WHERE owner_id='qa-alpha' AND kind='pto' AND pto_mode=?").get(mode);
  const body=form(ptoAdmin,html=>html.includes(request.id)&&html.includes('name="status"'));
  body.set('status',status);
  body.set('denialReason',denialReason);
  const response=await fetch(adminUrl,{method:'POST',headers:{Cookie:admin,Origin:base},body});
  assert.equal(response.status,200);
  assert.deepEqual(db.prepare('SELECT status,denial_reason FROM entries WHERE id=?').get(request.id),{status,denial_reason:denialReason||null});
 }
 await decidePto('hourly','approved');
 await decidePto('full-day','declined','Crew coverage unavailable');
 const reviewedPto=await(await fetch(ptoUrl,{headers:{Cookie:a}})).text();
 assert.match(reviewedPto,/<em>Approved<\/em>/);
 assert.match(reviewedPto,/<em>Denied<\/em>/);
 assert.match(reviewedPto,/Crew coverage unavailable/);
 console.log('PASS: Admin sees full-day and hourly PTO details, and employees see approval and denial.');
 const create=form(adminPage,f=>f.includes('name="name"'));create.set('name','New hire');create.set('email','new-hire@test.local');create.set('username','newhire');
 const spoofed=await fetch(base+'/?view=admin',{method:'POST',headers:{Cookie:a,Origin:base},body:create});assert.ok((await spoofed.text()).includes('Administrator access required.'));
 const created=await fetch(base+'/?view=admin',{method:'POST',headers:{Cookie:admin,Origin:base},body:create});assert.ok((await created.text()).includes('Account created.'));
 const html=await(await fetch(base+'/set-password')).text();const setup=form(html);setup.set('token',setupToken);setup.set('password','A brand new long password');setup.set('confirm','A brand new long password');
 const set=await fetch(base+'/set-password',{method:'POST',headers:{Origin:base},body:setup});assert.ok((await set.text()).includes('Password saved.'));
 const expiredSession=await fetch(base+'/?view=time',{headers:{Cookie:b},redirect:'manual'});assert.equal(expiredSession.status,307);
 const again=await fetch(base+'/set-password',{method:'POST',headers:{Origin:base},body:setup});assert.ok((await again.text()).includes('invalid or expired'));
 db.prepare("UPDATE members SET role='disabled' WHERE id='qa-alpha'").run();assert.equal((await fetch(base+'/api/receipt?id=alpha-receipt',{headers:{Cookie:a}})).status,403);db.prepare("UPDATE members SET role='employee' WHERE id='qa-alpha'").run();
 const logoutPage=await(await fetch(base+'/',{headers:{Cookie:a}})).text();const logout=form(logoutPage,f=>f.includes('Sign out'));await fetch(base+'/',{method:'POST',headers:{Origin:base,Cookie:a},body:logout,redirect:'manual'});assert.equal((await fetch(base+'/',{headers:{Cookie:a},redirect:'manual'})).status,307);
 console.log('PASS: real HTTP sign-in, admin account creation, private timesheet and receipt isolation, admin access, one-time password setup, session revocation and logout.');
}finally{child.kill('SIGTERM');db.close();await new Promise(resolve=>child.once('exit',resolve));fs.rmSync(qaDir,{recursive:true,force:true});}
