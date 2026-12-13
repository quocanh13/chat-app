import { Router } from "express";
import { getGroupList, getMe, getMyGroupList, getUserById, patchUser, putUser } from "./user.controller.js";
import { verifyUser } from "../auth/index.js"

const router = Router()

router.use("/users", [verifyUser])

router.get("/users/me", [getMe])
router.get("/users/me/groups", [getMyGroupList])
router.get("/users/:id", [getUserById])
router.get("/users/:id/groups", [getGroupList])

router.put("/users/:id", [putUser])

router.patch("/users/:id", [patchUser])

export default router