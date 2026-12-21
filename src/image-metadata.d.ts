export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';
export type Bytes = Uint8Array<ArrayBuffer>;

export function sniffImage(bytes: Uint8Array): ImageType | null;
export function stripImageMetadata(bytes: Uint8Array, type: ImageType): Bytes;
export function hasIdentifyingMetadata(bytes: Uint8Array, type: ImageType): boolean;
export function imageSize(bytes: Uint8Array, type: ImageType): { width: number; height: number } | null;
