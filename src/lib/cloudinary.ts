import { v2 as cloudinary } from "cloudinary";
import { VIDEO_STEP, type Media } from "./media";

const folder = (shopId: string) => `umusare-shop/${shopId}`;
export const isOwnMedia = (shopId: string, id: string) => id.startsWith(`${folder(shopId)}/`) || /^\/demo\/[\w-]+\.webp$/.test(id);

/** Lets the owner's phone send one file straight to Cloudinary without ever seeing the secret. */
export function signUpload(shopId: string, kind: Media["kind"]) {
  const { NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) return null;
  const params: Record<string, string | number> = {
    folder: folder(shopId), timestamp: Math.floor(Date.now() / 1000),
    // Photos are stored at a sensible size, which also drops hidden data such as where they were taken.
    // Videos are prepared for every phone in the background.
    ...(kind === "image" ? { transformation: "c_limit,w_1800,h_1800" } : { eager: `${VIDEO_STEP}/mp4`, eager_async: "true" }),
  };
  return {
    url: `https://api.cloudinary.com/v1_1/${cloud}/${kind}/upload`,
    fields: { ...params, api_key: key, signature: cloudinary.utils.api_sign_request(params, secret) },
  };
}
