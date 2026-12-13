import { Message, ServiceResult } from "../../shared/types.js"
import { getFilePermission } from "file"
import * as MessageRepo from "./message.repository.js"
import * as MessageSocket from "./message.socket.js"
import { GroupService } from "group"
import { queryTransaction } from "../../lib/sql.js"

type SendMessageCode = "INTERNAL_ERROR" | "USER_NOT_MEMBER" | "FILE_NOT_FOUND" | "FILE_ACCESS_DENIED" | "CONTENT_TOO_LONG"
type GetMessageByGroupIdCode = "INTERNAL_ERROR" | "USER_NOT_MEMBER"
type GetMessageByIdCode = "INTERNAL_ERROR" | "MESSAGE_ACCESS_DENIED" | "MESSAGE_NOT_FOUND"
type GetMessageByFileIdCode = "INTERNAL_ERROR" | "MESSAGE_ACCESS_DENIED" | "MESSAGE_NOT_FOUND"

interface SendMessageInput{
    userId: number,
    groupId: number,
    fileId?: number | null,
    content: string
}
interface GetMessageByGroupIdInput{
    userId: number,
    groupId: number,
    offset: number,
    limit: number,
}
interface GetMessageByIdInput{
    messageId: number,
    userId: number
}
interface GetMessageByFileIdInput{
    fileId: number,
    userId: number
}

interface SendMessageData{
    id: number
}
interface GetMessageData{
    id: number,
    content: string,
    groupId: number,
    userId: number,
    fileId: number | null,
    sentAt: Date
}

export async function sendMessage(
    input : SendMessageInput
) : Promise<ServiceResult<SendMessageCode, SendMessageData>> {

    const isMemberResult = await GroupService.isMember({
        groupId : input.groupId, 
        userId : input.userId
    })

    if(!isMemberResult.success){
        return {success : false, code : "INTERNAL_ERROR"}
    }

    if(!isMemberResult.data?.isMember)
        return {success : false, code : "USER_NOT_MEMBER"}

    if(input.fileId != null && input.fileId != undefined){
        const filePermissionResult = await getFilePermission({
            userId : input.userId,
            fileId : input.fileId,
            fields : ["name"]
        })
        if(!filePermissionResult.success){
            if(filePermissionResult.code == "FILE_NOT_FOUND")
                return {success : false, code : "FILE_NOT_FOUND"}
            return {success : false, code : "INTERNAL_ERROR"}
        }
        if(!filePermissionResult.data?.permission.owner)
            return {success : false, code : "FILE_ACCESS_DENIED"}

        input.content = filePermissionResult.data.file!.name
    }

    const sendMessageResult = await queryTransaction(async (connection)=>{
        const createMessageResult = await MessageRepo.createMessage(input)
        if(!createMessageResult.success) {
            return {success : false, code : createMessageResult.code}
        }

        const updateLastMessageResult = await GroupService.updateLastMessage({
            groupId : input.groupId,
            lastMessageId : createMessageResult.data!.id
        }, connection)

        if(updateLastMessageResult.success)
            return {success : true, data : {id : createMessageResult.data.id}}

        return {success : false, code : updateLastMessageResult.code}
    })

    if(sendMessageResult.success){
        const message: Message = {
            content: input.content,
            fileId: input.fileId ?? null,
            sentAt: new Date(),
            groupId: input.groupId,
            userId: input.userId,
            id: sendMessageResult.data.id
        }
        MessageSocket.sendMessageToGroup(input.groupId, message)
        return {success : true, data : message}
    }

    let code: SendMessageCode
    if(sendMessageResult.code == "DATA_TOO_LONG")
        code = "CONTENT_TOO_LONG"
    else
        code = "INTERNAL_ERROR"

    return {success : false, code}
}
export async function getMessageByGroupId(
    input: GetMessageByGroupIdInput
) : Promise<ServiceResult<GetMessageByGroupIdCode, GetMessageData[]>> {
    const isMemberResult = await GroupService.isMember(input)
    if(isMemberResult.success){
        if(!isMemberResult.data?.isMember)
            return {success : false, code : "USER_NOT_MEMBER"}
    } else {
        return {success : false, code : "INTERNAL_ERROR"}
    }

    const getMessageResult = await MessageRepo.getMessageByGroupId({
        ...input,
        fields : ["id", "userId", "groupId", "content", "fileId", "sentAt"]
    })

    if(getMessageResult.success)
        return {success : true, data: getMessageResult.data}

    return {success : false, code : "INTERNAL_ERROR"}
}
export async function getMessageById(
    input: GetMessageByIdInput
): Promise<ServiceResult<GetMessageByIdCode, GetMessageData>> {
    const getMessageByIdResult = await MessageRepo.getMessageById({
        id: input.messageId,
        fields: ["content", "fileId", "groupId", "id", "sentAt", "userId"]
    })

    if(getMessageByIdResult.success == false){
        if(getMessageByIdResult.code == "MESSAGE_NOT_FOUND")
            return {success : false, code : "MESSAGE_NOT_FOUND"}
        return {success : false, code : "INTERNAL_ERROR"}
    }

    if(input.userId == getMessageByIdResult.data?.userId)
        return {success : true, data: getMessageByIdResult.data}
    if(!getMessageByIdResult.data?.groupId)
        return {success : false, code: "INTERNAL_ERROR"}

    const isMemberResult = await GroupService.isMember({
        groupId: getMessageByIdResult.data?.groupId,
        userId: input.userId
    })

    if(!isMemberResult.success){
        return {success : false, code : "INTERNAL_ERROR"}
    }

    if(!isMemberResult.data.isMember)
        return {success : false, code : "MESSAGE_ACCESS_DENIED"}

    return {success : true, data: getMessageByIdResult.data}
}
export async function getMessageByFileId(
    input: GetMessageByFileIdInput
): Promise<ServiceResult<GetMessageByFileIdCode, GetMessageData>> {
    const getMessageByFileIdResult = await MessageRepo.getMessageByFileId({
        fileId: input.fileId,
        fields: ["content", "fileId", "groupId", "id", "sentAt", "userId"]
    })

    if(getMessageByFileIdResult.success == false){
        if(getMessageByFileIdResult.code == "MESSAGE_NOT_FOUND")
            return {success : false, code : "MESSAGE_NOT_FOUND"}
        return {success : false, code : "INTERNAL_ERROR"}
    }

    if(input.userId == getMessageByFileIdResult.data?.userId)
        return {success : true, data: getMessageByFileIdResult.data}
    if(!getMessageByFileIdResult.data?.groupId)
        return {success : false, code: "INTERNAL_ERROR"}

    const isMemberResult = await GroupService.isMember({
        groupId: getMessageByFileIdResult.data?.groupId,
        userId: input.userId
    })

    if(!isMemberResult.success){
        return {success : false, code : "INTERNAL_ERROR"}
    }

    if(!isMemberResult.data.isMember)
        return {success : false, code : "MESSAGE_ACCESS_DENIED"}

    return {success : true, data: getMessageByFileIdResult.data}
}