/* Run from the admin-panel service directory with Node 20. */
const fs = require("node:fs");
const path = require("node:path");
const ui = "public/index.html";
let html = fs.readFileSync(ui, "utf8");
let server = fs.readFileSync("server.js", "utf8");
const anchor = 'require("./features")(app,';
const start = html.indexOf("async function renderChangelog()");
const marker = html.indexOf('<div class="info-card"', start);
if (!server.includes(anchor) || start < 0 || marker < 0 || marker - start > 1000)
  throw new Error("Admin panel layout changed. Review integration points.");
const card = `<div class="info-card" style="margin-bottom:24px" id="policy-editor" hidden>
      <h3>Terms and policy update</h3>
      <p id="last-policy"></p>
      <p>Publish the policy pages first. All existing accounts will be asked to agree when they next open Gangio. Accounts created after publication are excluded.</p>
      <div class="input-group"><label for="policy-version">Unique version</label><input id="policy-version" maxlength="40" placeholder="2026-12-20"></div>
      <div class="input-group"><label for="policy-summary">What changed?</label><textarea id="policy-summary" maxlength="500" rows="3"></textarea></div>
      <button class="btn btn-primary" onclick="publishPolicy(this)">Request agreement</button>
    </div>
    `;
async function loadPolicy(){
  if(!['admin','super_admin'].includes(state.user.role))return;
  try{
    const {latest}=await api('./api/policy');
    const card=document.getElementById('policy-editor');
    if(!card)return;
    card.hidden=false;
    document.getElementById('last-policy').textContent=latest?'Current version '+latest._id+' · '+latest.published:'No active update';
  }catch{showToast('Unable to load policy settings','error')}
}
async function publishPolicy(button){
  const version=document.getElementById('policy-version').value.trim();
  const summary=document.getElementById('policy-summary').value.trim();
  if(!version||!summary)return showToast('Add a version and summary','error');
  if(!confirm('Require agreement from all existing users for '+version+'?'))return;
  button.disabled=true;
  try{
    await api('./api/policy',{method:'POST',body:{version,summary}});
    showToast('Agreement request published','success');
    renderChangelog();
  }catch(error){showToast(error.message,'error')}
  finally{button.disabled=false}
}
if (!html.includes('id="policy-editor"')) {
  html=html.slice(0,marker)+card+html.slice(marker);
  html=html.replace('async function renderChangelog()',loadPolicy.toString()+'\n'+publishPolicy.toString()+'\nasync function renderChangelog()')
    .replace('  loadChangelogList();','  loadChangelogList();\n  loadPolicy();');
}
if(!server.includes('require("./policy")(app,')){
  server=server.replace(anchor,'require("./policy")(app, {getDb: () => db, requireAuth, requireAdmin, verifySessionToken, logAction});\n'+anchor);
}
fs.copyFileSync(path.join(__dirname,'policy.js'),'policy.js');
fs.writeFileSync(ui,html);
fs.writeFileSync('server.js',server);
