import cors from "cors"
import multer from "multer"
import cookieParser from "cookie-parser"
import { multerError } from "./modules/file/file.middleware.js"
import express, { NextFunction, Request, Response } from "express"
import { userRouter } from "user"
import { fileRouter } from "file"
import { authRouter } from "auth"
import { groupRouter } from "group"
import { messageRouter } from "message"

const app = express()

app.use("/", (req, res, next)=>{
    console.log(req.method, req.url)
    next()
})
app.use(cookieParser())
app.use(cors({
    origin: process.env.FRONTEND_ORIGIN,
    credentials: true
}))

app.use(express.json())
app.use(authRouter)
app.use(userRouter)
app.use(groupRouter)
app.use(groupRouter)
app.use(fileRouter)
app.use(messageRouter)

app.use((err: unknown, req : Request, res : Response, next: NextFunction) => {
    if(err instanceof multer.MulterError)
        return multerError(err, req, res, next)
    
    console.log(err)
    return res.sendStatus(500)
})

export default app

