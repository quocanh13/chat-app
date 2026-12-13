import { Router } from "express";
import { postGroup, postMember, getGroup, deleteMember, putGroup, patchGroup, getMemberList, deleteGroup } from "./group.controller.js";
import { verifyUser } from "auth";

const router = Router()
router.use("/groups", [verifyUser])
router.post("/groups", [postGroup])
router.post("/groups/:groupId/members", [postMember])

router.get("/groups/:groupId", [getGroup])
router.get("/groups/:groupId/members", [getMemberList])

router.put("/groups/:groupId", [putGroup])

router.patch("/groups/:groupId", [patchGroup])

router.delete("/groups/:groupId/members/:memberId", [deleteMember])
router.delete("/groups/:groupId", [deleteGroup])

export default router