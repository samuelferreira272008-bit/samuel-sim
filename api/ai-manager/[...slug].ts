import express from "express";
import { aiManagerRouter } from "../../server/aiManagerRouter.ts";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use("/api", aiManagerRouter);

export default app;
