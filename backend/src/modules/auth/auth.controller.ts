import {Request, Response} from "express"
import { LoginSchema, RegisterSchema } from "./auth.dto.js"
import { ErrorResponse } from "../../shared/types.js"
import * as authService from "./auth.service.js"

export async function register(req: Request, res: Response){
    const body = req.body
    let errorResponse: ErrorResponse
    const dto = RegisterSchema.safeParse(body)

    if(!dto.success){
        errorResponse = {
            error : "INVALID_DATA",
            detail : {...dto.error.flatten().fieldErrors, ...dto.error.flatten().formErrors}
        }
        return res.status(400).json(errorResponse)
    }

    const registerResult = await authService.register(dto.data)
    if(registerResult.success)
        return res.status(201).json(registerResult.data)

    if(registerResult.code == "USERNAME_EXISTS") {
        errorResponse = {
            error: "USERNAME_EXISTS",
            message: `Username = ${dto.data.username} exists, try another username`
        }
        return res.status(400).json(errorResponse)
    }
    
    errorResponse = {
        error: "SERVER_ERROR",
        message : "Server error"
    }
    return res.status(500).json(errorResponse)
}

export async function login(req: Request, res: Response) {
    const body = req.body
    let errorResponse: ErrorResponse
    const dto = LoginSchema.safeParse(body)

    if(!dto.success){
        errorResponse = {
            error : "INVALID_DATA",
            detail : {...dto.error.flatten().fieldErrors, ...dto.error.flatten().formErrors},
            message : "Invalid data"
        }
        return res.status(400).json(errorResponse)
    }

    const loginResult = await authService.login(dto.data)
    if(loginResult.success)
        return res
                .status(200)
                .cookie("token", loginResult.data!.token, {httpOnly: true, sameSite: "lax", path: "/"})
                .json(loginResult.data)

    if(loginResult.code == "USERNAME_NOT_EXISTS") {
        errorResponse = {
            error: "USERNAME_NOT_EXISTS",
            message : `Username = ${dto.data.username} does not exist`
        }
        return res.status(404).json(errorResponse)
    }
    else if(loginResult.code == "INVALID_PASSWORD"){
        errorResponse = {
            error: "INVALID_PASSWORD",
            message : "Invalid password"
        }
        return res.status(401).json(errorResponse)
    } else {
        errorResponse = {
            error: "INTERNAL_ERROR",
            message : "Server error"
        }
        return res.status(500).json(errorResponse)
    }
}