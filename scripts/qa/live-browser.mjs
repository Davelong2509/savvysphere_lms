import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { generateKeyPairSync, sign } from "node:crypto";
import { spawn } from "node:child_process";
import { Client } from "pg";
import { chromium } from "@playwright/test";
import { localDatabaseUrl } from "./database.mjs";

const gateway = "http://127.0.0.1:36439";
const rest = "http://127.0.0.1:36438";
const app = "http://127.0.0.1:36440";
const database = localDatabaseUrl();
const postgrestPath = process.env.LMS_QA_POSTGREST_BINARY;
assert(postgrestPath,"Set LMS_QA_POSTGREST_BINARY to the path to a local PostgREST binary");
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format:"jwk" }), kid:"academy-local-qa", alg:"RS256", use:"sig" };
const id = (n)=>"00000000-0000-4600-8000-"+String(n).padStart(12,"0");
const issue = (n,aal="aal1",role="authenticated")=>{
  const now=Math.floor(Date.now()/1000);
  const claims={iss:gateway+"/auth/v1",aud:"authenticated",role,sub:id(n),session_id:id(100+n),
    iat:now,exp:now+900,aal,email:"browser-fixture@example.invalid",is_anonymous:false};
  const message=[{ alg:"RS256",typ:"JWT",kid:jwk.kid },claims].map(item=>Buffer.from(JSON.stringify(item)).toString("base64url")).join(".");
  const jwt=message+"."+sign("RSA-SHA256",Buffer.from(message),privateKey).toString("base64url");
  const session="base64-"+Buffer.from(JSON.stringify({access_token:jwt,refresh_token:"fixture-only",expires_at:claims.exp,
    token_type:"bearer",user:{id:claims.sub,email:claims.email,aud:claims.aud,role}})).toString("base64url");
  return {jwt,session};
};
const server=createServer(async (request,response)=>{
  try {
    if (request.url==="/auth/v1/.well-known/jwks.json") {
      response.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify({keys:[jwk]}));
      return;
    }
    if (!request.url?.startsWith("/rest/v1/")) {
      response.writeHead(404).end();return;
    }
    const chunks=[];
    for await (const part of request) chunks.push(part);
    const headers=new Headers(request.headers);
    for(const name of ["host","connection","content-length","transfer-encoding"]) headers.delete(name);
    const result=await fetch(rest+"/"+request.url.slice("/rest/v1/".length),
      { method:request.method,headers,body:chunks.length?Buffer.concat(chunks):undefined });
    const output=Object.fromEntries(result.headers);
    delete output["content-encoding"];delete output["transfer-encoding"];
    response.writeHead(result.status,output).end(Buffer.from(await result.arrayBuffer()));
  } catch { response.writeHead(502).end(); }
});
const pause=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
async function ready(url) {
  for (let index=0;index<80;index++) {
    try { if((await fetch(url)).ok) return; } catch { /* Service is starting. */ }
    await pause(150);
  }
  throw Error("A local QA service did not start");
}
async function arrange() {
  const db=new Client({connectionString:database});
  await db.connect();
  try {
    assert.equal((await db.query("select current_setting('lms.enable_development_seed',true) is null and exists (select 1 from public.profiles where display_name='Local cohort learner A') as fixture")).rows[0].fixture,true);
    for (const n of [1,2,3,4,5,6,7]) await db.query("insert into auth.sessions(id,user_id) values($1,$2) on conflict do nothing",[id(100+n),id(n)]);
    await db.query("insert into public.programme_instructors(programme_id,instructor_id) values($1,$2) on conflict do nothing",[id(10),id(3)]);
    await db.query("update public.cohort_lesson_releases set rule='immediate',releases_at=null where cohort_id=$1",[id(51)]);
    await db.query(`insert into public.checkout_orders(order_id,programme_id,programme_title,course_title,cohort_id,learner_name,
      registered_email,subtotal_minor,manual_approval,policy_version,expires_at,checkout_state)
      values($1,$2,'Development Data Programme','Development Data Governance',$3,'Local pending buyer',
        'lms-fixture-6@example.invalid',25000,true,'qa',now()+interval '1 hour','paid') on conflict do nothing`,[id(60),id(10),id(51)]);
    await db.query("insert into public.cohort_schedule_items(id,cohort_id,title,starts_at,ends_at,status,join_url) values($1,$2,'QA workshop',now()+interval '5 minutes',now()+interval '1 hour','published','https://zoom.us/j/123456789') on conflict(id) do nothing",[id(912),id(51)]);
  } finally {await db.end();}
}
async function open(browser,n,aal,width=1280) {
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.addCookies([{name:"sb-127-auth-token",value:issue(n,aal).session,url:app}]);
  return context;
}
async function visit(page,path) {
  const response=await page.goto(app+path);
  assert(response?.ok(),path+" did not render successfully");
  await page.getByRole("main").getByRole("heading",{level:1}).first().waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,path+" overflows viewport");
}
async function capture(page,name) {
  const directory=process.env.LMS_QA_SCREENSHOTS;
  if(!directory)return;
  await mkdir(directory,{recursive:true});
  await page.screenshot({path:directory+"/"+name+".png",animations:"disabled"});
}
async function main() {
  await arrange();
  await new Promise(resolve=>server.listen(36439,"127.0.0.1",resolve));
  const postgrest=spawn(postgrestPath,[],{stdio:"inherit",env:{...process.env,
    PGRST_DB_URI:database,PGRST_DB_SCHEMAS:"public",PGRST_DB_ANON_ROLE:"anon",PGRST_JWT_SECRET:JSON.stringify({keys:[jwk]}),
    PGRST_DB_CHANNEL_ENABLED:"false",PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:"36438",
  }});
  const website=spawn(process.execPath,["./node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","36440"],
    {stdio:"inherit",env:{...process.env,LMS_DEPLOYMENT_TIER:"development",LMS_PREVIEW_MODE:"false",
      NEXT_PUBLIC_SUPABASE_URL:gateway,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:issue(1,"aal1","anon").jwt,APP_URL:app,
      SUPABASE_SECRET_KEY:issue(1,"aal2","service_role").jwt,STRIPE_MODE:"",STRIPE_SECRET_KEY:"",RESEND_API_KEY:"",
      BUNNY_STREAM_PROTECTED:"false",ZOOM_ACCOUNT_ID:"",LMS_RATE_LIMIT_SECRET:""}});

  let browser;
  try {
    await ready(app+"/api/health");
    await ready(rest+"/");
    browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]} : {});
    const learner=await open(browser,4,"aal1",390);
    const learnerPage=await learner.newPage();
    for (const route of ["/student","/student/courses","/student/calendar","/student/resources","/student/live","/student?view=assignments","/student?view=assessments","/student?view=certificates","/student?view=announcements","/settings","/settings/privacy","/notifications"]) await visit(learnerPage,route);
    assert.equal((await learner.request.get(app+`/api/zoom/join/${id(912)}`,{maxRedirects:0})).status(),303);
    await visit(learnerPage,"/student/courses?enrolment="+id(71));
    await learnerPage.getByRole("heading",{name:"Curriculum",exact:true}).waitFor();
    await capture(learnerPage,"live-mobile-programme");
    await visit(learnerPage,"/student/calendar");
    await learnerPage.getByRole("button",{name:"Week",exact:true}).click();
    await learnerPage.getByRole("heading",{name:"Seven-day schedule"}).waitFor();
    await capture(learnerPage,"live-mobile-calendar");
    await learnerPage.getByRole("button",{name:"Upcoming",exact:true}).click();
    await learnerPage.getByRole("heading",{name:"Upcoming activities"}).waitFor();
    const other=await open(browser,5,"aal1");
    assert.equal((await other.request.get(app+`/api/zoom/join/${id(912)}`,{maxRedirects:0})).status(),404);
    const pending=await open(browser,6,"aal1");
    assert.equal((await pending.request.get(app+`/api/lessons/${id(41)}`)).status(),404);
    const ownExport=await learner.request.get(app+"/api/account/export");
    assert.equal(ownExport.status(),200);
    assert.equal((await ownExport.json()).profile.display_name,"Local cohort learner A");
    await visit(learnerPage,"/settings/privacy");
    await learnerPage.getByRole("button",{name:"Request a full copy"}).click();
    await learnerPage.getByText("Your request is recorded for the Academy to review.").waitFor();
    console.log("PASS: mobile learner surfaces, cohort join, pending access denial, own export and privacy request");

    const lesson=`/learn/${id(41)}?enrolment=${id(71)}`;
    await visit(learnerPage,lesson);
    await learnerPage.getByRole("button",{name:"Start assessment"}).click();
    await learnerPage.getByLabel("The business owner").check();
    await learnerPage.getByRole("button",{name:"Submit assessment"}).click();
    await learnerPage.getByText(/Latest score 100%/).waitFor();
    await learnerPage.getByLabel("Your response").fill("Accountability matrix with a data owner and steward.");
    await learnerPage.getByRole("button",{name:"Submit assignment"}).click();
    await learnerPage.getByText("Submission received.",{exact:true}).waitFor();

    const instructor=await open(browser,3,"aal1",768);
    const instructorPage=await instructor.newPage();
    await visit(instructorPage,"/instructor?cohort="+id(51)+"&view=grading");
    await instructorPage.getByText(/Ownership exercise · Local cohort learner A · Submitted/).click();
    await capture(instructorPage,"live-tablet-grading");
    await instructorPage.getByLabel("Score (%)").fill("87.5");
    await instructorPage.getByLabel("Feedback for learner").fill("Clear ownership and escalation path.");
    await instructorPage.getByRole("button",{name:"Publish grade and feedback"}).click();
    await instructorPage.getByText("Grade and feedback published.").waitFor();
    assert.equal((await instructor.request.get(app+"/api/reports/revenue")).status(),403);
    for(const route of [lesson,`/learn/${id(42)}?enrolment=${id(71)}`]) {
      await visit(learnerPage,route);
      await learnerPage.getByRole("button",{name:"Mark lesson complete"}).click();
      await learnerPage.getByText("Lesson completed.",{exact:true}).waitFor();
    }
    console.log("PASS: cohort quiz, assignment, instructor grading, export denial and earned lesson completion");

    const selfPaced=await open(browser,7,"aal1",768);
    const selfPage=await selfPaced.newPage();
    await visit(selfPage,"/student?enrolment="+id(74));
    await selfPage.getByText("Self-paced",{exact:true}).first().waitFor();
    await capture(selfPage,"live-tablet-self-paced");
    await visit(selfPage,`/learn/${id(41)}?enrolment=${id(74)}`);
    await selfPage.getByRole("button",{name:"Start assessment"}).click();
    await selfPage.getByLabel("The business owner").check();
    await selfPage.getByRole("button",{name:"Submit assessment"}).click();
    await selfPage.getByText(/Latest score 100%/).waitFor();
    console.log("PASS: self-paced dashboard, lesson entitlement and assessment on tablet");

    const admin=await open(browser,2,"aal2");
    const adminPage=await admin.newPage();
    for (const route of ["/admin","/admin?section=programmes","/admin?section=students","/admin?section=instructors",
      "/admin?section=enrolments","/admin?section=payments","/admin?section=cohorts","/admin?section=performance",
      "/admin?section=assessments","/admin?section=assignments","/admin?section=videos","/admin?section=resources",
      "/admin?section=certificates","/admin?section=accounts","/admin/communications","/admin/payments","/curriculum"]) await visit(adminPage,route);
    assert.equal((await admin.request.get(app+"/api/reports/revenue")).status(),200);
    await visit(adminPage,"/admin");
    await capture(adminPage,"live-desktop-admin");
    await visit(adminPage,"/curriculum");
    await capture(adminPage,"live-desktop-curriculum");
    const reference = (await (await admin.request.get(rest+`/orders?id=eq.${id(60)}&select=reference`,{
      headers:{Authorization:`Bearer ${issue(2,"aal2").jwt}`},
    })).json())[0].reference;
    await visit(adminPage,"/admin/payments?reference="+reference);
    await adminPage.getByText("Approve enrolment",{exact:true}).click();
    await adminPage.getByRole("button",{name:"Approve enrolment only"}).click();
    await adminPage.getByText(/Enrolment approved/).waitFor();
    const manualPanel=adminPage.locator("details").filter({has:adminPage.getByText("Onboarding for personal email",{exact:true})});
    await manualPanel.waitFor();
    if (await manualPanel.getAttribute("open") === null) await manualPanel.locator("summary").click();
    await adminPage.getByRole("button",{name:"Generate secure onboarding link"}).click();
    const linkField=adminPage.getByRole("textbox",{name:"Onboarding link for lms-fixture-6@example.invalid"});
    await linkField.waitFor();
    const onboarding=new URL(await linkField.inputValue());
    assert.equal(onboarding.origin,app);
    assert.equal(onboarding.pathname,"/onboarding");
    assert.match(onboarding.searchParams.get("token") ?? "",/^[A-Za-z0-9_-]{43}$/);
    assert.equal((await pending.request.get(app+`/api/lessons/${id(41)}`)).status(),200);
    assert.equal((await fetch(onboarding)).status,200);
    console.log("PASS: separate manual approval, secure invite generation without delivery and approved lesson access");
    const decision=await admin.request.post(rest+"/rpc/lms_dashboard_certificate",{
      headers:{Authorization:`Bearer ${issue(2,"aal2").jwt}`},data:{operation:"issue",target:id(71)},
    });
    assert.equal(decision.status(),200,await decision.text());
    const cert=await decision.json();
    await visit(learnerPage,`/student/certificates/${cert}`);
    const pdf=await learner.request.get(app+`/api/certificates/${cert}`);
    assert.equal(pdf.status(),200);
    assert.equal((await pdf.body()).subarray(0,5).toString(),"%PDF-");
    assert.equal((await other.request.get(app+`/api/certificates/${cert}`)).status(),404);
    const verifyPath=await learnerPage.getByRole("link",{name:"Verify certificate"}).getAttribute("href");
    assert((await (await fetch(app+verifyPath)).text()).includes("Valid certificate"),"Public verification did not show a valid certificate");
    await admin.request.post(rest+"/rpc/lms_dashboard_certificate",{headers:{Authorization:`Bearer ${issue(2,"aal2").jwt}`},data:{operation:"revoke",target:cert}});
    assert((await (await fetch(app+verifyPath)).text()).includes("Certificate revoked"),"Public verification did not show revocation");
    const weak=await open(browser,2,"aal1");
    assert.equal((await weak.request.get(app+"/api/reports/revenue")).status(),403);
    const keeper=await open(browser,1,"aal2",768);
    const keeperPage=await keeper.newPage();
    await visit(keeperPage,"/admin/privacy");
    await keeperPage.getByText("Local cohort learner A",{exact:true}).waitFor();
    await visit(keeperPage,"/admin?section=settings");
    await visit(keeperPage,"/admin?section=audit");
    console.log("PASS: desktop admin routes, MFA, PDF ownership, public verification, revocation and staff privacy review");
  } finally {
    if (browser) await browser.close();
    postgrest.kill();
    website.kill();
    server.closeAllConnections();
    server.close();
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
