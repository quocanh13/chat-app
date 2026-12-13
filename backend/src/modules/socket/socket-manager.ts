import { Socket } from "socket.io"
const socketMap = new Map<number, Socket>()

export function setSocket(userId: number, socket: Socket){
    socketMap.set(userId, socket)
}

export function deleteScoket(userId: number, disconnect = true){
    const socket = getSocket(userId)
    if(socket != undefined && disconnect)
        socket.disconnect(true)
    socketMap.delete(userId)
}

export function isOnline(userId: number) : boolean {
    return socketMap.has(userId)
}

export function getSocket(
    userId: number
) : Socket | undefined {
    return socketMap.get(userId)
}