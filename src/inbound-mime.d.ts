export type InboundMimeOptions = { maxNestingDepth: number; maxHeadersSize: number; maxPartCount: number };
export type ParsedInboundMime = {
  from?: { address?: string };
  subject?: string;
  html?: string;
  text?: string;
  messageId?: string;
  inReplyTo?: string;
  references?: string;
};
export type DecodedInboundMime = {
  sender: string;
  subject: string;
  text: string;
  messageId: string | undefined;
  inReplyTo: string | undefined;
  references: string | undefined;
};

/** Decode raw MIME with the caller's parser. Does not send, route, file, or fetch email. */
export function decodeInboundMime(
  stream: ReadableStream<Uint8Array>,
  parseMime: (raw: Uint8Array<ArrayBuffer>, limits: InboundMimeOptions) => Promise<ParsedInboundMime>,
): Promise<DecodedInboundMime>;
