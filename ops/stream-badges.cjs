// Register inside registerShop before streamPings with require("./stream-badges.cjs")(app, db, auth).
module.exports = (app, db, auth) => {
  const path = "/api/shop/public/stream-badges";
  const records = () => db().collection("stream_badges");
  app.get(path, async (req, res, next) => {
    try {
      const ids = String(req.query.ids || "").split(",");
      if (ids.length > 50 || ids.some(id => !/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))) return res.sendStatus(400);
      const rows = await records().find({ _id: { $in: ids }, seconds: { $gte: 3600 } }, {projection:{seconds:1}}).toArray();
      res.json(Object.fromEntries(rows.map(row => [row._id, row.seconds])));
    } catch (error) { next(error); }
  });

  // Like streaming quests, client reported. Atomic wall-clock cap across tabs and retries.
  app.post(path, async (req, res, next) => {
    try {
      const id = await auth(req, res);
      if (!id) return;
      const seconds = req.body.seconds;
      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 60) return res.sendStatus(400);
      if (seconds) {
        const now = Date.now();
        const elapsed = { $floor: { $divide: [{ $subtract:[now, { $ifNull:["$last",now-60000] }] },1000] } };
        await records().updateOne({_id:id}, [{ $set:{
          last:now, seconds:{ $add:[{ $ifNull:["$seconds",0] },{ $min:[seconds,{ $max:[0,elapsed] }] }] }
        }}],{upsert:true});
      }
      const row = await records().findOne({_id:id});
      res.json({seconds:row?.seconds || 0});
    } catch (error) { next(error); }
  });
};
