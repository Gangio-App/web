const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function signedUpBefore(id, date) {
  if (typeof id !== "string" || !/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(id)) return false;
  let time = 0;
  for (const c of id.slice(0, 10)) time = 32 * time + alphabet.indexOf(c);
  return time < Date.parse(date);
}
module.exports = function register(app, {getDb, requireAdmin, requireAuth, verifySessionToken, logAction}) {
  const versions = () => getDb().collection("policy_versions");
  const receipts = () => getDb().collection("policy_acceptances");
  const latest = () => versions().findOne({}, {sort: {published: -1}});
  const safe = fn => async (req,res) => {
    res.set("Cache-Control", "no-store");
    try { await fn(req,res); }
    catch (e) { res.status(e.code === 11000 ? 409 : 503).json({error:e.code === 11000 ? "Version already published" : "Policy service unavailable"}); }
  };
  app.get("/api/policy",requireAuth,requireAdmin,safe(async (_,res)=>{
    res.json({latest:await latest()});
  }));
  app.post("/api/policy",requireAuth,requireAdmin,safe(async (req,res)=>{
    const {version,summary}=req.body || {};
    if(!req.is("application/json") || typeof version!=="string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/.test(version) ||
       typeof summary!=="string" || !summary.trim() || summary.length>500)
      return res.status(400).json({error:"Enter a unique version and a short summary."});
    const published=new Date().toISOString();
    await versions().insertOne({_id:version,summary:summary.trim(),published,author:req.session.userId});
    await logAction(req.session.userId,"publish_policy",{version,published});
    res.json({published});
  }));
  app.post("/api/changelog/public/policy",safe(async (req,res)=>{
    if(!req.is("application/json"))return res.sendStatus(415);
    const user=await verifySessionToken(req.body?.token);
    if(!user)return res.sendStatus(401);
    const current=await latest();
    if(!current || !signedUpBefore(user,current.published))return res.json({pending:null});
    const version=current._id;
    const _id=user+":"+version;
    if(req.body.version===version){
      await receipts().updateOne({_id},{$setOnInsert:{user,version,accepted:new Date()}},{upsert:true});
    }
    const accepted=await receipts().findOne({_id});
    res.json({pending:accepted?null:{version,summary:current.summary,published:current.published}});
  }));
};
module.exports.signedUpBefore=signedUpBefore;
