import { GroupService } from "group"
import { Socket } from "socket.io"
import { InitSocketResult } from "../../shared/types.js"

type InitiGroupSocketCode = "SERVER_ERROR"

export async function initGroupSocket(
    socket: Socket
) : Promise<InitSocketResult<InitiGroupSocketCode>> {
    const joinRoomResult = await GroupService.joinGroupSocket({userId : socket.user!.id})
    if(joinRoomResult.success)
        return {success : true}

    let code : InitiGroupSocketCode
    if(joinRoomResult.code == "INTERNAL_ERROR")
        code = "SERVER_ERROR"
    else
        code = "SERVER_ERROR"
    return {success : false, code}
}

export async function registerGroupSocket(socket: Socket) {

}