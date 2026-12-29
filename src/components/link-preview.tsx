/**
 * What WhatsApp shows when a link is shared. React moves these tags into the page's head. They are not in
 * generateMetadata because Next.js may send those later, in the body, where WhatsApp doesn't look. Next.js makes an
 * exception for WhatsApp, but that doesn't work on App Hosting.
 */
export function LinkPreview({ title, description, image }: { title: string; description: string; image?: string | null }) {
  return (
    <>
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      {image && <meta property="og:image" content={image} />}
    </>
  );
}
