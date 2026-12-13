import { Router } from "express"
import { downloadFile, getFileInformation, postFile, viewFile } from "./file.controller.js"
import { uploadFile } from "./file.middleware.js"
import { verifyUser } from "auth"

const router = Router()

router.use("/files", [verifyUser])

router.post("/files", [uploadFile.single("file"), postFile])

router.get("/files/:fileId", [verifyUser, getFileInformation])
router.get("/files/:fileId/view", [viewFile])
router.get("/files/:fileId/download", [downloadFile])

export default router



