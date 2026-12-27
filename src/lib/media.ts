/** id is a Cloudinary public id. Ids starting with "/" are the sample pictures in public/demo. */
export type Media = { kind: "image" | "video"; id: string };

const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
const base = (kind: Media["kind"]) => `https://res.cloudinary.com/${cloud}/${kind}/upload`;
export const VIDEO_STEP = "c_limit,w_720,h_1280,du_60,vc_h264,q_auto";

/** Cloudinary makes each size on first use and keeps it, in the lightest format the phone supports. */
export function thumbUrl(m: Media | null | undefined) {
  if (!m) return null;
  if (m.id.startsWith("/")) return m.id;
  return m.kind === "video"
    ? `${base("video")}/so_0,c_fill,w_480,h_600,f_jpg,q_auto/${m.id}.jpg`
    : `${base("image")}/c_fill,g_auto,w_480,h_600,q_auto,f_auto/${m.id}`;
}
export function fullUrl(m: Media) {
  if (m.id.startsWith("/")) return m.id;
  return m.kind === "video" ? `${base("video")}/${VIDEO_STEP}/${m.id}.mp4` : `${base("image")}/c_limit,w_1200,q_auto,f_auto/${m.id}`;
}
/** Used in WhatsApp previews, which need a plain JPG. */
export function previewUrl(m: Media | null | undefined) {
  if (!m || m.id.startsWith("/")) return m?.id;
  return m.kind === "video"
    ? `${base("video")}/so_0,c_fill,w_800,h_800,f_jpg,q_auto/${m.id}.jpg` : `${base("image")}/c_fill,g_auto,w_800,h_800,q_auto,f_jpg/${m.id}`;
}
/** The whole photo, or the first moment of a video, as a JPG that WhatsApp accepts as a picture. */
export function shareUrl(m: Media) {
  if (m.id.startsWith("/")) return m.id;
  return m.kind === "video"
    ? `${base("video")}/so_0,c_limit,w_1080,h_1920,f_jpg,q_auto/${m.id}.jpg` : `${base("image")}/c_limit,w_1600,h_1600,q_auto,f_jpg/${m.id}`;
}
