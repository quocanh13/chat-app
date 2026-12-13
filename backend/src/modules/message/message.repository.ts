import { ResultSetHeader } from "mysql2";
import pool from "../../configs/database.js";
import { getGetField, getInsertField } from "../../lib/sql.js";
import { MessageFields, RepoResult, Message } from "../../shared/types.js";
import { PoolConnection, RowDataPacket } from "mysql2/promise";

type CreateMessageCode = "INTERNAL_ERROR" | "INVALID_FIELD" | "REFERENCE_ERROR" | "DATA_TOO_LONG"
type GetMessageByGroupIdCode = "INTERNAL_ERROR" | "SYNTAX_ERROR" | "INVALID_COLUMN"
type GetMessageByIdCode = "INTERNAL_ERROR" | "MESSAGE_NOT_FOUND" | "SYNTAX_ERROR" | "INVALID_COLUMN"
type GetMessageByFileIdCode = "INTERNAL_ERROR" | "MESSAGE_NOT_FOUND" | "SYNTAX_ERROR" | "INVALID_COLUMN"

interface CreateMessageInput{
    userId: number,
    groupId: number,
    fileId?: number | null,
    content: string | null
}
interface GetMessageByGroupIdInput<F extends MessageFields[]>{
    groupId: number,
    offset: number,
    limit: number,
    fields: F
}
interface GetMessageByIdInput<F extends MessageFields[]>{
    id: number,
    fields: F
}
interface GetMessageByFileIdInput<F extends MessageFields[]>{
    fileId: number,
    fields: F
}

interface CreateMessageData{
    id: number
}
type GetMessageData<F extends MessageFields[]> = {
    [K in F[number]]: Message[K]
}

export async function createMessage(
    input: CreateMessageInput,
    connection?: PoolConnection
) : Promise<RepoResult<CreateMessageCode, CreateMessageData>>{
    let success = false
    let code : CreateMessageCode | undefined = undefined
    let closeConnection = false
    if(!connection){
        closeConnection = true
        connection = await pool.getConnection()
    }

    const {field, values, placeholder} = getInsertField(input)
   
    const sql = `INSERT INTO message (${field}) VALUES (${placeholder});`
    try{
        const res = await connection.query<ResultSetHeader>(sql, values)
        return {success : true, data : {id: res[0].insertId}}
    } catch(err) {
        const e = err as any
        if(e.code == "ER_NO_REFERENCED_ROW_2")
            code = "REFERENCE_ERROR"
        else if(e.code == "ER_DATA_TOO_LONG")
            code = "DATA_TOO_LONG"
        else if(e.code == "ER_BAD_FIELD_ERROR")
            code = "INVALID_FIELD"
        else{
            console.log(err)
            code = "INTERNAL_ERROR"
        }
        return {success, code}
    } finally {
        connection.release()
    }
}

export async function getMessageByGroupId<F extends MessageFields[]>(
    input: GetMessageByGroupIdInput<F>
) : Promise<RepoResult<GetMessageByGroupIdCode, GetMessageData<F>[]>>{
    let success = false
    let code: GetMessageByGroupIdCode

    const fields_str = getGetField(input.fields)

    const sql = 
    `
        SELECT ${fields_str} FROM message 
        WHERE group_id = ?
        ORDER BY sent_at DESC
        LIMIT ? OFFSET ?;
    `
    
    try{
        const [rows, fields] = await pool.query<RowDataPacket[]>(sql, [input.groupId, input.limit, input.offset])
        const data = rows as GetMessageData<F>[]
        return {success : true, data}
    } catch(err){
        const e = err as any

        if(e?.code == "ER_PARSE_ERROR")
            code = "SYNTAX_ERROR"
        else if(e?.code == "ER_BAD_FIELD_ERROR")
            code = "INVALID_COLUMN"
        else{
            console.error(err)
            code = "INTERNAL_ERROR"
        }
        return {success, code} 
    }
}

export async function getMessageById<F extends MessageFields[]>(
    input: GetMessageByIdInput<F>
) : Promise<RepoResult<GetMessageByIdCode, GetMessageData<F>>> {
    let success = false
    let code: GetMessageByGroupIdCode

    const fields_str = getGetField(input.fields)

    const sql = `SELECT ${fields_str} FROM message WHERE id = ?`
    
    try{
        const [rows, fields] = await pool.query<RowDataPacket[]>(sql, [input.id])
        if(rows.length == 0)
            return {success : false, code: "MESSAGE_NOT_FOUND"}
        const data = rows[0] as GetMessageData<F>
        return {success : true, data}
    } catch(err){
        const e = err as any

        if(e?.code == "ER_PARSE_ERROR")
            code = "SYNTAX_ERROR"
        else if(e?.code == "ER_BAD_FIELD_ERROR")
            code = "INVALID_COLUMN"
        else{
            console.error(err)
            code = "INTERNAL_ERROR"
        }
        return {success, code} 
    }
}

export async function getMessageByFileId<F extends MessageFields[]>(
    input: GetMessageByFileIdInput<F>
): Promise<RepoResult<GetMessageByFileIdCode, GetMessageData<F>>> {
    let success = false
    let code: GetMessageByGroupIdCode

    const fields_str = getGetField(input.fields)

    const sql = `SELECT ${fields_str} FROM message WHERE file_id = ?`
    
    try{
        const [rows, fields] = await pool.query<RowDataPacket[]>(sql, [input.fileId])
        if(rows.length == 0)
            return {success : false, code: "MESSAGE_NOT_FOUND"}
        const data = rows[0] as GetMessageData<F>
        return {success : true, data}
    } catch(err){
        const e = err as any

        if(e?.code == "ER_PARSE_ERROR")
            code = "SYNTAX_ERROR"
        else if(e?.code == "ER_BAD_FIELD_ERROR")
            code = "INVALID_COLUMN"
        else{
            console.error(err)
            code = "INTERNAL_ERROR"
        }
        return {success, code} 
    }
}