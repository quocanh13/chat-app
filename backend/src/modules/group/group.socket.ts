import { Socket } from "socket.io";
import { SocketManager } from "socket";
import { getIO } from "../../socket.js";
import { GroupData } from "./group.service.js";

interface JoinRoomInput{
    userId: number
    roomIds: number[]
}
interface LeaveRoomInput{
    userId: number
    roomIds: number[]
}
interface SendNewMemberToGroupInput{
    groupId: number,
    userId: number,
    role: "member" | "host"
}
interface SendNewGroupInput{
    userId: number,
    group: GroupData
}
interface SendDeleteMemberToGroupInput{
    groupId: number,
    memberId: number
}
interface SendDeleteGroupInput{
    groupId: number,
    userId: number
}
interface SendDeleteGroupToRoomInput{
    groupId: number
}
interface SendGroupOnlineToRoomInput{
    groupId: number | string
}
interface SendGroupOfflineToRoomInput{
    groupId: number | string
}

export function joinRoom(input: JoinRoomInput){
    const socket = SocketManager.getSocket(input.userId)
    if(socket == undefined)
        return 
    const io = getIO()
    for(const id of input.roomIds){
        const roomId = id.toString()
        socket.join(roomId)
        const size = io.sockets.adapter.rooms.get(roomId)?.size
        if(size && size >= 2){
            sendGroupOnlineToRoom({groupId: id})
        }
    }
}

export function leaveRoom(input: LeaveRoomInput){
    const socket = SocketManager.getSocket(input.userId)
    if(socket == undefined)
        return 
    const io = getIO()
    for(const id of input.roomIds){
        const roomId = id.toString()
        socket.leave(roomId)
        const size = io.sockets.adapter.rooms.get(roomId)?.size
        if(size && size <= 1){
            sendGroupOfflineToRoom({groupId: id})
        }
    }
}

export function sendNewMemberToGroup(input: SendNewMemberToGroupInput){
    const io = getIO()
    io.to(input.groupId.toString()).emit("group:new-member", input)    
}

export function sendNewGroup(input: SendNewGroupInput){
    const socket = SocketManager.getSocket(input.userId)
    socket?.emit("group:new", input.group)
}

export function sendDeleteMemberToRoom(input: SendDeleteMemberToGroupInput){
    const io = getIO()
    io.to(input.groupId.toString()).emit("group:delete-member", input)  
}

export function sendDeleteGroup(input: SendDeleteGroupInput){
    const socket = SocketManager.getSocket(input.userId)
    socket?.emit("group:delete", {groupId: input.groupId})
}

export function sendDeleteGroupToRoom(input: SendDeleteGroupToRoomInput){
    const io = getIO()
    io.to(input.groupId.toString()).emit("group:delete", {groupId: input.groupId})  
}

export function sendGroupOnlineToRoom(input: SendGroupOnlineToRoomInput){
    const io = getIO()
    io.to(input.groupId.toString()).emit("group:online", {groupId: Number(input.groupId)})  
}

export function sendGroupOfflineToRoom(input: SendGroupOfflineToRoomInput){
    const io = getIO()
    io.to(input.groupId.toString()).emit("group:offline", {groupId: Number(input.groupId)})  
}

export function onDisconnecting(socket: Socket){
    SocketManager.deleteScoket(socket.user!.id, false)
    console.log("Disconnect" + socket.user?.username)
    const io = getIO()
    for(const room of socket.rooms){
        console.log(room)
        const size = io.sockets.adapter.rooms.get(room)?.size
        if(size && size <= 2)
            sendGroupOfflineToRoom({groupId: room})
    }
}