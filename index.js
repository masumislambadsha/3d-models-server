const express = require("express");
const cors = require("cors");
require("dotenv").config();
const app = express();
const port = process.env.PORT || 3000;

const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const admin = require("firebase-admin");
const serviceAccount = require("./3d-model-admin-sdk.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.tadlde2.mongodb.net/?appName=Cluster0`;
const client = new MongoClient(uri, {
  serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
});

const verifyFirebaseToken = async (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  const token = auth.split(" ")[1];
  try {
    await admin.auth().verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

async function run() {
  await client.connect();
  const db = client.db("3dModelHubDb");
  const models = db.collection("models");
  const downloads = db.collection("downloads");

  app.get("/models", async (req, res) => {
    const result = await models.find().toArray();
    res.json(result);
  });

  app.get("/models/:id", verifyFirebaseToken, async (req, res) => {
    const { id } = req.params;
    const result = await models.findOne({ _id: new ObjectId(id) });
    res.json({ result });
  });

  app.get("/latest-models", async (req, res) => {
    const result = await models.find().sort({ created_at: -1 }).limit(6).toArray();
    res.json(result);
  });

  app.post("/models", async (req, res) => {
    const result = await models.insertOne(req.body);
    res.json(result);
  });

  app.put("/models/:id", async (req, res) => {
    const { id } = req.params;
    const update = { $set: req.body };
    const result = await models.updateOne({ _id: new ObjectId(id) }, update);
    res.json({ success: true, result });
  });

  app.delete("/models/:id", async (req, res) => {
    const { id } = req.params;
    const result = await models.deleteOne({ _id: new ObjectId(id) });
    res.json({ success: true, result });
  });

  app.get("/my-models", verifyFirebaseToken, async (req, res) => {
    const { email } = req.query;
    const result = await models.find({ created_by: email }).toArray();
    res.json(result);
  });

  app.post("/downloads/:id", async (req, res) => {
    const { id } = req.params;
    await downloads.insertOne(req.body);
    const result = await models.updateOne(
      { _id: new ObjectId(id) },
      { $inc: { downloads: 1 } }
    );
    res.json(result);
  });

  app.get("/mydownloads", async (req, res) => {
    const { email } = req.query;
    const result = await downloads.find({ downloaded_by: email }).toArray();
    res.json(result);
  });

  app.get("/search", async (req, res) => {
    const { search } = req.query;
    const result = await models
      .find({ name: { $regex: search, $options: "i" } })
      .toArray();
    res.json(result);
  });
}
run()
  .then(() => {
    app.get("/", (req, res) => res.send("3d-models-hub-server running"));
    app.listen(port, () => {
      console.log(`Server running on port ${port}`);
    });
  })
  .catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
