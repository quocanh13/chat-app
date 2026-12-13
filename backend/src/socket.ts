import { Server, Socket } from 'socket.io';
import http from "http"
import { verifyUserSocket } from './modules/auth/auth.middleware.js';
import { SocketManager } from "socket"
import { InitSocketResult } from './shared/types.js';
import { initGroupSocket } from './modules/group/group.gateway.js';
import { onDisconnecting } from './modules/group/group.socket.js';

let io : Server | undefined = undefined

export function initSocketServer(httpServer : http.Server){
    io = new Server(httpServer, {
        cors : {
            origin:"http://localhost:5000",
            credentials:true
        }
    })

    io.use(verifyUserSocket)
    io.on("connection", handleConnection)
}

export function getIO() : Server{
    if(io)
        return io
    throw new Error("IO is undefined")
}

async function handleConnection(socket: Socket) {
        console.log("Client connected: ", socket.user?.username)
        SocketManager.setSocket(socket.user!.id, socket)

        socket.on("disconnecting", ()=>{ onDisconnecting(socket) })

        const initGroupSocketResult = await initGroupSocket(socket)
        if(!initGroupSocketResult.success)
            return handleInitError(socket, initGroupSocketResult)
}

function handleInitError<T>(socket: Socket, result: InitSocketResult<T>){
    SocketManager.deleteScoket(socket.user!.id)
    socket.emit("init:error", result)
}