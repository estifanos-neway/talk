import "server-only";
import { connection } from "next/server";
import { BUILT_IN_USER_ID } from "./user";

/**
 * Whose data this request reads and writes. Until accounts land it is always the built-in user; accounts replace this
 * with the signed-in person. Awaiting it also marks the request as dynamic, so pages never bake in someone's data.
 * Background work (the worker) can't call this: the job carries the user id from the request instead.
 */
export async function currentUserId(): Promise<string> {
  await connection();
  return BUILT_IN_USER_ID;
}
