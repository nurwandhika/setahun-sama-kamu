import { validChapterTwo, type ChapterTwoContent } from './chapter-two-data.ts';

export interface Photo {
  mime: string;
  data: string;
  alt: string;
  caption?: string;
  dateLabel?: string;
  focalPoint?: [number, number];
  url?: string;
  width?: number;
  height?: number;
}
export interface Gift {
  version: number;
  content: { title: string; recipient: string; age: number; closing: string; chapters: string[]; [key: string]: unknown };
  photos: Photo[];
  chapter2?: ChapterTwoContent;
}
export async function unlock(password: string): Promise<Gift> {
  const response = await fetch(`${import.meta.env.BASE_URL}gift.bin`, {cache: 'no-store', credentials: 'omit'});
  if (!response.ok) throw new Error('unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 54 || new TextDecoder().decode(bytes.slice(0, 8)) !== 'GIFTv001') throw new Error('unavailable');
  const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:bytes.slice(9,25), iterations:600000, hash:'SHA-256'}, keyMaterial, {name:'AES-GCM',length:256}, false, ['decrypt']);
  const decoded = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(25,37),additionalData:bytes.slice(0,37)}, key, bytes.slice(37));
  const gift: Gift = JSON.parse(new TextDecoder().decode(decoded));
  if (gift.version !== 1 || gift.photos.length !== 7 || !gift.content?.title || !Array.isArray(gift.content.chapters)) throw new Error('unavailable');
  if (!validChapterTwo(gift.chapter2)) delete gift.chapter2;
  try {for (const photo of gift.photos) {
    if (photo.mime !== 'image/webp') throw new Error('unavailable');
    const binary = atob(photo.data);
    const data = Uint8Array.from(binary, c=>c.charCodeAt(0));
    photo.url = URL.createObjectURL(new Blob([data], {type:photo.mime}));
    photo.data = '';
    const image = new Image();image.src=photo.url;
    await image.decode();photo.width=image.naturalWidth;photo.height=image.naturalHeight;
  }} catch {gift.photos.forEach(photo=>{if(photo.url)URL.revokeObjectURL(photo.url);});throw new Error('unavailable');}
  return gift;
}
