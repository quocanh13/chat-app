import { Socket } from "socket.io";
import { getIO } from "../../socket.js";

export function sendMessageToGroup(
    groupId: number,
    message: Record<string, any>
){
    const io = getIO()
    io.to(groupId.toString()).emit("message:new", message)    
}