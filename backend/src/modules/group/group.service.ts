import { queryTransaction } from "../../lib/sql.js"
import { Message, ServiceResult } from "../../shared/types.js"
import { getFilePermission } from "file"
import { PoolConnection } from "mysql2/promise"
import * as GroupRepo from "./group.repository.js"
import * as GroupSocket from "./group.socket.js"
import { MessageService } from "message"
import { UserService } from "user"

type CreateGroupCode =  
    "GROUP_NAME_TOO_LONG" | "USER_ALREADY_IN_GROUP" | "INVALID_ROLE" |
    "INVALID_GROUP_TYPE" | "USER_OR_GROUP_NOT_FOUND" | "INTERNAL_ERROR"
type GetGroupByIdCode = "GROUP_NOT_FOUND" | "ONLY_MEMBER_CAN_ACCESS" | "INTERNAL_ERROR"
type UpdateGroupCode = 
    "GROUP_NOT_FOUND" | "ONLY_HOST_CAN_UPDATE" | "AVATAR_ACCESS_DENIED" | "AVATAR_NOT_FOUND" | 
    "EMPTY_FIELD" | "INTERNAL_ERROR"
type IsHostCode = "INTERNAL_ERROR"
type IsMemberCode = "INTERNAL_ERROR"
type AddUserToGroupCode = "ONLY_MEMBER_CAN_ADD_MEMBER" | "USER_OR_GROUP_NOT_FOUND" | "USER_ALREADY_IN_GROUP"  | "INTERNAL_ERROR"
type GetMemberListCode = "INTERNAL_ERROR" | "NOT_GROUP_MEMBER" | "GROUP_NOT_FOUND"
type DeleteMemberCode = "ONLY_HOST_CAN_DELETE_MEMBER" | "HOST_CANNOT_DELETE_HOST" | "INTERNAL_ERROR"
type GetGroupListCode = "INTERNAL_ERROR" | "GROUP_LIST_ACCESS_DENIED" | "MESSAGE_ACCESS_DENIED" | "MESSAGE_NOT_FOUND"
type DeleteGroupCode = "ONLY_HOST_CAN_DELETE_GROUP" | "INTERNAL_ERROR"
type JoinGroupSocketCode = "INTERNAL_ERROR"

interface CreateGroupInput {
    name: string,
    hostId : number,
}
interface GetGroupInput {
    groupId : number,
    userId : number,
}
interface UpdateGroupInput{
    groupId : number,
    name? : string,
    userId : number,
    avatarFileId? : number | null
}
interface UpdateLastMessageInput{
    groupId : number,
    lastMessageId : number
}
interface IsHostInput {
    userId: number,
    groupId : number
}
interface IsMemberInput {
    userId: number,
    groupId : number
}
interface AddMemeberToGroupInput {
    groupId : number,
    username: string,
    hostId : number
}
interface GetMemberListInput{
    groupId: number,
    userId: number
}
interface DeleteMemberInput {
    groupId : number,
    memberId : number,
    hostId : number
}
interface GetGroupListInput{
    authUserId: number,
    userId: number
}
interface JoinGroupSocketInput {
    userId: number
}
interface DeleteGroupInput {
    groupId: number,
    userId: number
}

interface CreateGroupData {
    id : number
}
interface MemberData{
    userId : number,
    role : "member" | "host",
}
interface GetMemberListData{
    members: MemberData[]
}
export type GroupData = {
    id: number,
    name: string,
    avatarFileId: number | null,
    lastMessage: Message | null,
    hostId: number,
    members: MemberData[],
    createdAt: Date
}
interface GetGroupListData{
    groups: GroupData[]
}
interface UpdateGroupData{
    id: number,
    name: string,
    avatarFileId: number | null
}


export async function createGroup(
    input: CreateGroupInput
) : Promise<ServiceResult<CreateGroupCode, CreateGroupData>>{
    const {name, hostId} = input

    const transactionResult = await queryTransaction(async (connection)=>{
        const createGroupResult = await GroupRepo.createGroup({name}, connection)
        if(createGroupResult.success){
            const groupId = createGroupResult.data?.id!
            const createUserInGroupResult = await GroupRepo.createUserInGroup({groupId, userId : hostId, role : "host"}, connection)    
            if(createUserInGroupResult.success){
                return {success : true, data : {id : groupId}}
            }
            return createUserInGroupResult
        }
        return createGroupResult
    })
    if(transactionResult.success){
        const data: GroupData = {
            name: input.name,
            hostId: input.hostId,
            lastMessage: null,
            avatarFileId: null,
            id: transactionResult.data.id,
            members: [{userId: input.hostId, role: "host"}],
            createdAt: new Date()
        }
        GroupSocket.joinRoom({roomIds: [data.id], userId: input.hostId})
        return {success: true, data}
    }
    if(transactionResult.code == "TRANSACTION_ERROR")
        return {success: false, code : "INTERNAL_ERROR"}
    return {success: false, code : transactionResult.code}
}

export async function getGroup(
    input: GetGroupInput
) : Promise<ServiceResult<GetGroupByIdCode, GroupData>> {
    let code : GetGroupByIdCode | undefined = undefined

    const isMemberResult = await isMember(input)
    if(!isMemberResult.success)
        return {code : "INTERNAL_ERROR", success: false}
    if(!isMemberResult.data?.isMember)
        return {code : "ONLY_MEMBER_CAN_ACCESS" , success: false}
    
    const getGroupByIdResult = await GroupRepo.getGroupById({
        id : input.groupId, 
        field : ["id", "name", "lastMessageId", "avatarFileId", "createdAt"]
    })
    if(!getGroupByIdResult.success)
    {
        if(getGroupByIdResult.code == "GROUP_NOT_FOUND")
            code = "GROUP_NOT_FOUND"
        else
            code = "INTERNAL_ERROR"
        return {code, success: false}
    }

    const getUserInGroupByGroupId = await GroupRepo.getUserListByGroupId({groupId: input.groupId})
    if(!getUserInGroupByGroupId.success){
        return {success : false, code: "INTERNAL_ERROR"}
    }
    const members = getUserInGroupByGroupId.data.members
    let hostId
    for(const member of members)
        if(member.role == "host") hostId = member.userId
    if(typeof hostId != "number")
        return {success : false, code: "INTERNAL_ERROR"}

    let lastMessage = null
    if(getGroupByIdResult.data.lastMessageId){
        const getMessageByIdResult = await MessageService.getMessageById({
            userId: input.userId, 
            messageId: getGroupByIdResult.data.lastMessageId
        })
        if(!getMessageByIdResult.success)
            return {success: false, code: "INTERNAL_ERROR"}
        lastMessage = getMessageByIdResult.data
    }
        
    const data: GroupData = {
        lastMessage, 
        members,
        hostId,
        ...getGroupByIdResult.data
    }

    return {success : true, data}
}

export async function isMember(
    input : IsMemberInput
) : Promise<ServiceResult<IsMemberCode, {isMember : boolean}>> {
    let success = false

    let data = {isMember : false}
    const repoResult = await GroupRepo.getUserInGroupByKey({groupId : input.groupId, userId : input.userId, field: ["role"]})
    if(repoResult.success){
        data.isMember = true
        return {success: true, data}
    } else {
        let code : IsHostCode
        if(repoResult.code == "USER_NOT_IN_GROUP")
            return {success: true, data: {isMember: true}}
        success = false
        code = "INTERNAL_ERROR"
        return {success: false, code}
    }
}

export async function isHost(
    input : IsHostInput
) : Promise<ServiceResult<IsHostCode, {isHost : boolean}>> {
    
    const getUserInGroupByKeyResult = await GroupRepo.getUserInGroupByKey({groupId : input.groupId, userId : input.userId, field: ["role"]})
    if(getUserInGroupByKeyResult.success){
        if(getUserInGroupByKeyResult.data.role == "host")
            return {success: true, data: { isHost : true }}
        return {success: true, data: { isHost : false }}

    } else {
        let code : IsHostCode | undefined = undefined
        if(getUserInGroupByKeyResult.code == "USER_NOT_IN_GROUP"){
            return {success: true, data: { isHost : false }}
        }
        code = "INTERNAL_ERROR"

        return {success: false, code}
    }
}

export async function updateGroup(
    input: UpdateGroupInput
) : Promise<ServiceResult<UpdateGroupCode, UpdateGroupData>> {
    if(input.avatarFileId){
        const getFilePermissionResult = await getFilePermission({fileId : input.avatarFileId, userId : input.userId})
        if(getFilePermissionResult.success){
            if(!getFilePermissionResult.data?.permission.owner)
                return {success: false, code : "AVATAR_ACCESS_DENIED"}

        } else {
            if(getFilePermissionResult.code == "FILE_NOT_FOUND")
                return {success: false, code : "AVATAR_NOT_FOUND"}
        }
    }

    const isHostResult = await isHost({groupId: input.groupId, userId : input.userId})
    if(!isHostResult.success){
        return {success: false, code : "INTERNAL_ERROR"}
    }
    if(!isHostResult.data?.isHost)
        return {success: false, code : "ONLY_HOST_CAN_UPDATE"}

    const updateGroupResult = await GroupRepo.updateGroupById({
        group : {id : input.groupId, name : input.name, avatarFileId: input.avatarFileId}, 
        fields : ["name", "avatarFileId"]
    })    
    if(updateGroupResult.success){
        const getGroupByIdResult = await GroupRepo.getGroupById({id: input.groupId, field: ["id", "name", "avatarFileId"]})
        if(!getGroupByIdResult.success)
            return {success: false, code: "INTERNAL_ERROR"}
        return {success : true, data: getGroupByIdResult.data}
    }
    
    let code: UpdateGroupCode
    if(updateGroupResult.code == "GROUP_NOT_FOUND")
        code = "GROUP_NOT_FOUND"
    else if(updateGroupResult.code == "EMPTY_FIELD")
        code = "EMPTY_FIELD"
    else 
        code = "INTERNAL_ERROR"
    return {success: false, code}
}

export async function updateLastMessage(
    input : UpdateLastMessageInput,
    connection? : PoolConnection
) {
    let success = false
    let code : UpdateGroupCode | undefined = undefined


    const updateGroupResult = await GroupRepo.updateGroupById({
        group : {id : input.groupId, lastMessageId : input.lastMessageId}, 
        fields : ["lastMessageId"]
    }, connection)
    if(updateGroupResult.success){
        return {success : true}
    }
    
    if(updateGroupResult.code == "GROUP_NOT_FOUND")
        code = "GROUP_NOT_FOUND"
    else 
        code = "INTERNAL_ERROR"
    return {success, code}
}

export async function addUserToGroup(
    input : AddMemeberToGroupInput
) : Promise<ServiceResult<AddUserToGroupCode>> {
    let success = false
    let code : AddUserToGroupCode | undefined = undefined
    const isMemberResult = await isMember({groupId: input.groupId, userId : input.hostId})
    if(!isMemberResult.success){
        return {success, code : "INTERNAL_ERROR"}
    }
    if(!isMemberResult.data.isMember)
        return {success: false, code: "ONLY_MEMBER_CAN_ADD_MEMBER"}
    const getUserByUsernameResult = await UserService.getUserByUsername({username: input.username, fields: ["id"]})
    if(!getUserByUsernameResult.success){
        if(getUserByUsernameResult.code == "USER_NOT_FOUND")
            return {success: false, code: "USER_OR_GROUP_NOT_FOUND"}
        return {success: false, code: "INTERNAL_ERROR"}
    }

    const createUserInGroupResult = await GroupRepo.createUserInGroup({
        groupId : input.groupId, 
        userId : getUserByUsernameResult.data.id, 
        role : "member"
    })

    if(createUserInGroupResult.success){
        GroupSocket.sendNewMemberToGroup({
            groupId: input.groupId,
            role: "member",
            userId: getUserByUsernameResult.data.id
        })
        GroupSocket.joinRoom({
            roomIds: [input.groupId], 
            userId: getUserByUsernameResult.data.id
        })

        const getGroupResult = await getGroup({groupId: input.groupId, userId: getUserByUsernameResult.data.id})
        if(getGroupResult.success)
            GroupSocket.sendNewGroup({
                userId: getUserByUsernameResult.data.id,
                group: getGroupResult.data
            })

        return {success : true, data: undefined}
    }
    if(createUserInGroupResult.code == "USER_ALREADY_IN_GROUP")
        code = "USER_ALREADY_IN_GROUP"
    else if(createUserInGroupResult.code == "USER_OR_GROUP_NOT_FOUND")
        code = "USER_OR_GROUP_NOT_FOUND"
    else
        code = "INTERNAL_ERROR"
    return {success, code}
}

export async function getMemberList(
    input : GetMemberListInput
) : Promise<ServiceResult<GetMemberListCode, GetMemberListData>> {
    const isMemberResult = await isMember(input)
    if(!isMemberResult.success){
        if(isMemberResult.code == "INTERNAL_ERROR")
            return {success : false, code : "INTERNAL_ERROR"}
        return {success : false, code : "INTERNAL_ERROR"}
    }

    if(!isMemberResult.data?.isMember)
        return {success : false, code : "NOT_GROUP_MEMBER"}

    const getUserListByGroupIdResult = await GroupRepo.getUserListByGroupId(input)
    if(getUserListByGroupIdResult.success)
        return {
            success : true, 
            data : getUserListByGroupIdResult.data
        }
    if(getUserListByGroupIdResult.code == "GROUP_NOT_FOUND")
        return {success : false, code : "GROUP_NOT_FOUND"}

    return {success : false, code : "INTERNAL_ERROR"}
}

export async function getGroupList(
    input: GetGroupListInput
) : Promise<ServiceResult<GetGroupListCode, GetGroupListData>> {

    if(input.authUserId != input.userId)
        return {success : false, code : "GROUP_LIST_ACCESS_DENIED"}

    const getGroupListResult = await GroupRepo.getGroupListByUserId({
        userId : input.userId,
        fields : ["id", "name", "lastMessageId", "avatarFileId", "createdAt"]
    })

    if(!getGroupListResult.success){
        return {success: false, code: "INTERNAL_ERROR"}
    }
    if(!getGroupListResult.data)
        return {success: false, code: "INTERNAL_ERROR"}
    const groups: GroupData[] = []
    for(const group of getGroupListResult.data.groups){
        let lastMessage
        if(group.lastMessageId == null)
            lastMessage = null
        else {
            const getMessageResult = await MessageService.getMessageById({
                userId : input.authUserId,
                messageId : group.lastMessageId
            })

            if(getMessageResult.success)
                lastMessage = getMessageResult.data
            else {
                return {success : false, code : getMessageResult.code}
            }
        }

        const getMemberListResult = await getMemberList({groupId: group.id, userId: input.authUserId})

        if(!getMemberListResult.success){
            return {success : false, code : "INTERNAL_ERROR"}
        }

        let hostId: number = -1
        for(const member of getMemberListResult.data.members)
            if(member.role == "host") {
                hostId = member.userId
                break
            }

        groups.push({
            id: group.id,
            avatarFileId: group.avatarFileId,
            lastMessage,
            name: group.name,
            hostId,
            members: getMemberListResult.data.members,
            createdAt: group.createdAt
        })
    }

    return {success : true, data: {groups}}
}

export async function deleteMember(
    input : DeleteMemberInput
) : Promise<ServiceResult<DeleteMemberCode>> {

    const isHostResult = await isHost({groupId: input.groupId, userId : input.hostId})
    if(!isHostResult.success){
        return {success: false, code : "INTERNAL_ERROR"}
    }
    if(!isHostResult.data?.isHost)
        return {success: false, code : "ONLY_HOST_CAN_DELETE_MEMBER"}
    
    if(input.hostId == input.memberId){
        return {success : false, code : "HOST_CANNOT_DELETE_HOST"}
    }

    const repoResult = await GroupRepo.deleteUserInGroupByKey(input)
    if(repoResult.success){
        GroupSocket.sendDeleteMemberToRoom(input)
        GroupSocket.leaveRoom({roomIds: [input.groupId], userId: input.memberId})
        GroupSocket.sendDeleteGroup({groupId: input.groupId, userId: input.memberId})
        return {success : true, data: undefined}
    }
    return {success: false, code : "INTERNAL_ERROR"}  
}

export async function deleteGroup(
    input: DeleteGroupInput
) : Promise<ServiceResult<DeleteGroupCode>>{
    const isHostResult = await isHost(input)
    if(!isHostResult.success){
        return {success: false, code: "INTERNAL_ERROR"}
    }
    if(!isHostResult.data.isHost)
        return {success: false, code: "ONLY_HOST_CAN_DELETE_GROUP"}

    const getMemberListResult = await getMemberList(input)
    if(!getMemberListResult.success)
        return {success: false, code: "INTERNAL_ERROR"}
    const members = getMemberListResult.data.members

    const deleteGroupResult = await GroupRepo.deleteGroup(input)
    if(deleteGroupResult.success){
        GroupSocket.sendDeleteGroupToRoom(input)
        for(const member of members)
            GroupSocket.leaveRoom({roomIds: [input.groupId], userId: member.userId})
        return {success: true, data: undefined}
    }
    return {success: false, code: "INTERNAL_ERROR"}
}

export async function joinGroupSocket(input: JoinGroupSocketInput) : Promise<ServiceResult<JoinGroupSocketCode>> {
    const getGroupListResult = await getGroupList({
        userId : input.userId,
        authUserId : input.userId
    })

    if(!getGroupListResult.success)
        return {success : false, code: "INTERNAL_ERROR"}

    const groupIds = getGroupListResult.data!.groups.map((group)=>group.id)

    GroupSocket.joinRoom({
        roomIds : groupIds,
        userId : input.userId
    })

    return {success : true, data: undefined}
}