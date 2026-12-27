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

/** One JPG that joins the first pictures (up to four), for the WhatsApp preview of several items. */
export function collageUrl(media: Media[]) {
  const pics = media.filter((m) => !m.id.startsWith("/")).slice(0, 4);
  if (pics.length < 2) return previewUrl(pics[0] ?? media[0]);
  // Each place is x, y, width, height on an 800 by 800 picture, with white lines between.
  const places = pics.length === 2 ? [[0, 0, 396, 800], [404, 0, 396, 800]]
    : pics.length === 3 ? [[0, 0, 396, 800], [404, 0, 396, 396], [404, 404, 396, 396]]
      : [[0, 0, 396, 396], [404, 0, 396, 396], [0, 404, 396, 396], [404, 404, 396, 396]];
  // Cloudinary leaves a video out when it is laid on a photo, so its first moment is laid on as a picture instead.
  const layer = (m: Media) => m.kind === "image" ? m.id.replaceAll("/", ":")
    : `fetch:${btoa(`${base("video")}/so_0/${m.id}.jpg`).replaceAll("+", "-").replaceAll("/", "_")}`;
  const size = (i: number) => `w_${places[i][2]},h_${places[i][3]}`;
  const [first, ...rest] = pics;
  return [
    base(first.kind), `${first.kind === "video" ? "so_0,c_fill" : "c_fill,g_auto"},${size(0)}`, "c_lpad,g_north_west,w_800,h_800,b_white",
    ...rest.map((m, i) => `l_${layer(m)},c_fill,g_auto,${size(i + 1)}/fl_layer_apply,g_north_west,x_${places[i + 1][0]},y_${places[i + 1][1]}`),
    "f_jpg,q_auto", first.kind === "video" ? `${first.id}.jpg` : first.id,
  ].join("/");
}
