import { NextFunction, Request, Response } from "express"
import * as AuthService from "./auth.service.js"
import { ErrorResponse, SocketAuthError } from "../../shared/types.js"
import { Socket } from "socket.io"
import { verify } from "../../lib/jwt.js"
import { parseCookie } from "cookie"

export function verifyUser(req: Request, res: Response, next : NextFunction){
    let errorResponse : ErrorResponse
    let token: string | undefined = undefined
    if(req.headers.authorization){
        token = req.headers.authorization
        token = token?.split(" ")[1]
    } else if(req.cookies.token){
        if(req.method !== "GET" && req.headers.origin != process.env.FRONTEND_ORIGIN){
            errorResponse = {
                error : "INVALID_ORIGIN",
                message : `${req.headers.origin} is not allowed`
            }
            return res.status(401).json(errorResponse)
        }
        token = req.cookies.token
    }


    if(token == undefined){
        errorResponse = {
            error : "TOKEN_NOT_FOUND",
            detail : {token : "Token not found"},
            message : "Token not found"
        }
        return res.status(400).json(errorResponse)
    }
    
    const serviceResult = AuthService.verifyUser(token)
    if(!serviceResult.success){
        if(serviceResult.code == "TOKEN_EXPIRED") {
            errorResponse = {
                error: "TOKEN_EXPIRED",
                detail : {
                    token : ["Token expired"]
                },
                message : "Token expired"
            }
            return res.status(400).json(errorResponse)
        } else {
            errorResponse = {
                error: "INVALID_TOKEN",
                detail : {
                    token : ["Invalid token"]
                },
                message : "Invalid token"
            }
        }
        return res.status(400).json(errorResponse)
    } else {
        req.user = serviceResult.data
        next()
    }
}

export function verifyUserSocket(socket : Socket, next : (err? : Error) => void){
    let token: string = ""
    if(socket.handshake.headers.cookie){
        const cookies = parseCookie(socket.handshake.headers.cookie);
        token = cookies.token ?? ""
    }
    if(typeof socket.handshake.headers.token == "string")
        token = socket.handshake.headers.token.split(" ")[1]
    
    if(socket.handshake.auth.token)
        token = socket.handshake.auth.token.split(" ")[1]
    if(token == undefined) {
        return next(new SocketAuthError("TOKEN_NOT_FOUND", "Token is not found"))
    }

    const res = verify(token)
    if(res == "INVALID_TOKEN")
        return next(new SocketAuthError("INVALID_TOKEN", "Invalid token"))
    else if(res == "TOKEN_EXPIRED")
        return next(new SocketAuthError("TOKEN_EXPIRED", "Token is expired"))
    
    socket.user = res
    next()
}