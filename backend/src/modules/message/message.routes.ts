import { verifyUser } from "auth";
import { Router } from "express";
import { getMessage, postMessage } from "./message.controller.js";

const router = Router()

router.use("/groups", [verifyUser])
router.post("/groups/:groupId/messages", [postMessage])
router.get("/groups/:groupId/messages", [getMessage])

export default router