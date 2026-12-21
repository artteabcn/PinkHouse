// Photos of one room category: the cover plus up to two extras uploaded in
// /content/media. Shared by the home page and the booking results.

import { roomFallbackImage } from "@/config/smoobu";
import { getImage, getImageUrl } from "@/lib/content";

export type RoomPhoto = { url: string; alt: string };

export async function getRoomPhotos(roomId: string, name: string): Promise<RoomPhoto[]> {
  const [cover, ...extras] = await Promise.all([
    getImageUrl(`rooms.${roomId}.cover`, roomFallbackImage(roomId)),
    getImage(`rooms.${roomId}.1`),
    getImage(`rooms.${roomId}.2`),
  ]);
  return [
    { url: cover, alt: name },
    ...extras.flatMap((extra, i) =>
      extra ? [{ url: extra.url, alt: `${name} — photo ${i + 2}` }] : []
    ),
  ];
}
