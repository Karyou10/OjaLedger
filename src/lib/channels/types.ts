export interface IncomingChannelMessage {
  senderId: string;
  text: string;
  numMedia: number;
  mediaUrl: string | null;
  mediaContentType: string | null;
  rawParams: Record<string, string>;
}

/**
 * Small channel adapter interface so WhatsApp via Twilio can be swapped
 * for another provider later without changing the parser or ledger logic.
 */
export interface MessagingChannelAdapter {
  readonly name: string;
  parseIncoming(request: Request): Promise<IncomingChannelMessage>;
  verifySignature(request: Request, params: Record<string, string>): boolean;
  buildReplyResponse(replyText: string): Response;
  sendReply(to: string, text: string): Promise<void>;
}
