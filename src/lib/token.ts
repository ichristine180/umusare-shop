import { randomBytes } from "node:crypto";

/** Unguessable part of customer and rider links. */
export const newToken = () => randomBytes(18).toString("base64url");
